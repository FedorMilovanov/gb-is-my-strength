#!/usr/bin/env node
/*
 * map-verse-quotes-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-verse-quotes.js and its wiring into validate-map-routes.js.
 * Zero external dependencies; runs standalone and from map-capabilities-contract-test.js.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT,
  USFM_BOOK_NAMES,
  LEGACY_VERSE_QUOTE_DEBT,
  LEGACY_INLINE_QUOTE_DEBT,
  loadCorpus,
  parseVerseRef,
  getCorpusVerses,
  checkVerseQuote,
  scanRouteVerseQuotes,
  evaluateVerseFindings,
  scanRouteInlineVerseQuotes,
  evaluateInlineFindings,
  checkRouteVerseFiles,
} = require('./lib/map-verse-quotes.js');

function listRouteFiles() {
  return fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d.name, 'route.json')))
    .map((d) => `karty/${d.name}/route.json`)
    .sort();
}

function readRoute(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function runMapVerseQuotesContract() {
  const routeFiles = listRouteFiles();
  const corpus = loadCorpus();
  assert.equal(routeFiles.length, 11, 'expected 11 governed map routes');

  // 1. Positive control: 10 unlocked routes have ZERO verse-quote defects; only avraam has bounded debt.
  const repoResult = checkRouteVerseFiles(routeFiles, { corpus });
  assert.deepEqual(repoResult.errors, [], `live routes must pass verse-quote contract:\n${repoResult.errors.join('\n')}`);
  assert.equal(repoResult.ok, true);
  assert.equal(repoResult.deuterocanonical, 3, 'all 3 deuterocanonical 1 Maccabees blocks must be verified verbatim against pinned Synodal witness');
  assert.equal(repoResult.proseWithoutRef, 2, '2 prose div.verse notes without <span> ref are not quotations');
  assert.equal(repoResult.totalFindings, LEGACY_VERSE_QUOTE_DEBT['karty/avraam/route.json'].max);
  assert(repoResult.inlineChecked >= 140, 'all inline «…» (ref) quotes (incl. short aliases, prefix refs, lex.note) must be scanned');
  assert.equal(repoResult.inlineFindings, LEGACY_INLINE_QUOTE_DEBT['karty/avraam/route.json'].max, 'only the 14 fingerprinted avraam inline defects are budgeted');

  // KANON-SYS-06: all 66 canonical USFM codes exist in RUSSYN; short aliases resolve (Phase 3 skipped them).
  const canonicalUsfms = Object.keys(USFM_BOOK_NAMES).filter((u) => !u.endsWith('MACC'));
  assert.equal(canonicalUsfms.length, 66, 'all 66 canonical books must have aliases');
  for (const u of canonicalUsfms) assert(corpus[u] && typeof corpus[u] === 'object', `USFM ${u} missing from RUSSYN`);
  for (const [shortRef, usfm] of [['Флп 4:1', 'PHP'], ['1Фес 1:3', '1TH'], ['Евр 11:1', 'HEB'], ['Ис 9:2', 'ISA'], ['Иона 3:3', 'JON'], ['3 Цар 8:6', '1KI'], ['1Кор 10:4', '1CO']]) {
    assert.equal(parseVerseRef(shortRef).usfm, usfm, `short alias ${shortRef} must resolve to ${usfm}`);
  }
  assert.equal(parseVerseRef('1Макк 3:23').deuterocanonical, '1MACC', 'short 1Макк must resolve to deuterocanonical witness');

  for (const rel of routeFiles) {
    const scan = scanRouteVerseQuotes(readRoute(rel), corpus);
    if (rel !== 'karty/avraam/route.json') {
      assert.deepEqual(scan.findings, [], `${rel} (unlocked lane) must have ZERO paraphrased/mismatched verse quotes`);
    }
  }

  // 2. RED controls: real historical paraphrases, reference omissions, ordering, partial words, fail-closed refs.
  const redCases = [
    ['«Не отойдёт скипетр от Иуды и законодатель от чресл его, доколе не придёт Примиритель»', 'БЫТИЕ 49:10', 'word-mismatch'],
    ['«Вот распоряжение о налоге, который наложил царь Соломон, чтобы построить храм Господень… и Асор, и Мегиддо, и Газер»', '3ЦАРСТВ 9:15', 'word-mismatch'],
    ['«Я построил Тебе дом для обитания, место для вечного пребывания Твоего»', '3ЦАРСТВ 8:13', 'word-mismatch'],
    ['«Поток Киссон увлёк их, поток древний, поток Киссон. Попирай, душа моя, силу!»', 'СУДЕЙ 5:21', 'word-mismatch'],
    ['«И не было более у Израиля пророка такого, как Моисей, которого Господь знал лицом к лицу»', 'ВТОРОЗАКОНИЕ 34:10', 'word-mismatch'],
    ['«Сыны же Израилевы сорок лет ходили по пустыне, доколе не погиб весь народ»', 'ИИСУС НАВИН 5:6', 'word-mismatch'],
    ['«И возроптал народ на Моисея, говоря: что нам пить?»', 'ИСХОД 15:23,25', 'word-mismatch'],
    ['«…пришли к Годолию в Массифу»', '4ЦАРСТВ 25:23-24', 'word-mismatch'],
    ['«До шестисот тысяч пеших мужчин… И отправились сыны Израилевы из Раамсеса»', 'ИСХОД 12:37', 'fragment-order'],
    ['«И вознес его во всесож»', '4ЦАРСТВ 3:27', 'word-mismatch'],
    ['«И взял он сына своего первенца»', '4ЦАРСТВ 3:999', 'missing-verse'],
    ['«И взял он сына своего первенца»', 'НЕСУЩЕСТВУЮЩАЯ 1:1', 'unknown-book'],
    ['И взял он сына своего первенца', '4ЦАРСТВ 3:27', 'unquoted-verse'],
  ];
  for (const [quote, ref, expectedCode] of redCases) {
    const res = checkVerseQuote(quote, ref, corpus);
    assert.equal(res.ok, false, `RED quote must fail: ${ref} ${quote}`);
    assert.equal(res.code, expectedCode, `RED code mismatch for ${ref}: got ${res.code}, expected ${expectedCode}`);
  }

  // 3. GREEN false-positive controls: ё/е, leading capitalization, dash style, JOS 6 shift, comma lists, ranges.
  const greenCases = [
    ['«Не отойдет скипетр от Иуды и законодатель от чресл его, доколе не приидет Примиритель»', 'БЫТИЕ 49:10'],
    ['«Не отойдёт скипетр от Иуды и законодатель от чресл его, доколе не приидёт Примиритель»', 'БЫТИЕ 49:10'],
    ['«Но Давид взял крепость Сион: это — город Давидов»', '2ЦАРСТВ 5:7'],
    ['«Я построил храм в жилище Тебе, место, чтобы пребывать Тебе вовеки»', '3ЦАРСТВ 8:13'],
    ['«…и обрушилась вся стена города до своего основания, и весь народ пошел в город, каждый с своей стороны, и взяли город»', 'ИИСУС НАВИН 6:20'],
    ['«…ибо тут оба они клялись… И насадил Авраам при Вирсавии рощу и призвал там имя Господа, Бога вечного»', 'БЫТИЕ 21:31,33'],
    ['«…почему и наречено тому месту имя: Мерра… И возроптал народ на Моисея, говоря: что нам пить? … Моисей возопил к Господу»', 'ИСХОД 15:23–25'],
    ['«Савл, Савл! что ты гонишь Меня? … Трудно тебе идти против рожна»', 'ДЕЯНИЯ 9:4-5'],
  ];
  for (const [quote, ref] of greenCases) {
    const res = checkVerseQuote(quote, ref, corpus);
    assert.equal(res.ok, true, `GREEN quote must pass: ${ref} — ${res.message}`);
  }
  // 3b. Deuterocanonical Phase-3 contract: the 3 historical 1 Maccabees paraphrases must FAIL verbatim check.
  const deutRedCases = [
    ['«И возревновал Маттафия о законе… и воскликнул громким голосом: всякий, кто ревнует о законе, выходи за мною!»', '1МАККАВЕЙСКАЯ 2:27'],
    ['«И напал на них Иуда, и убито было много, а остальные разбежались».', '1МАККАВЕЙСКАЯ 3:24'],
    ['«И обратились в бегство язычники… Иуда же сказал: не желайте добычи, ибо война ещё предстоит нам».', '1МАККАВЕЙСКАЯ 4:16-17'],
  ];
  for (const [quote, ref] of deutRedCases) {
    const res = checkVerseQuote(quote, ref, corpus);
    assert.equal(res.ok, false, `RED deuterocanonical paraphrase must fail: ${ref}`);
    assert.equal(res.code, 'word-mismatch', `RED deuterocanonical code for ${ref}`);
    assert.equal(res.deuterocanonical, true);
  }
  const deutGreen = checkVerseQuote('«Перестав говорить, он внезапно бросился на них… и пало из них до восьмисот мужей, прочие же убежали в землю Филистимскую»', '1МАККАВЕЙСКАЯ 3:23–24', corpus);
  assert.equal(deutGreen.ok, true, `GREEN deuterocanonical ellipsis: ${deutGreen.message}`);
  assert.equal(deutGreen.deuterocanonical, true);
  const unwitnessed = checkVerseQuote('«И произошло сражение»', '1МАККАВЕЙСКАЯ 6:1', corpus);
  assert.equal(unwitnessed.ok, false);
  assert.equal(unwitnessed.code, 'unverified-deuterocanonical', 'deuterocanonical verses outside pinned witness must fail closed');

  // 4. Ratchet anti-substitution on locked avraam: same count, different place|ref key must FAIL.
  const avraamFindings = scanRouteVerseQuotes(readRoute('karty/avraam/route.json'), corpus).findings;
  assert.equal(avraamFindings.length, 11);
  const swapped = [
    ...avraamFindings.slice(1),
    { baseKey: 'bethel|БЫТИЕ 13:9', placeId: 'bethel', ref: 'БЫТИЕ 13:9', code: 'word-mismatch', message: 'novel injected defect' },
  ];
  const swapEv = evaluateVerseFindings('karty/avraam/route.json', swapped);
  assert.equal(swapEv.ok, false, 'anti-substitution must fail at equal total count');
  assert(swapEv.errors.some((e) => e.includes('novel verse-quote defect «bethel|БЫТИЕ 13:9»')));

  const growEv = evaluateVerseFindings('karty/avraam/route.json', [...avraamFindings, swapped[swapped.length - 1]]);
  assert(growEv.errors.some((e) => e.includes('exceeds budget')), 'count growth above ratchet must fail');

  const cleanEv = evaluateVerseFindings('karty/avraam/route.json', []);
  assert.deepEqual(cleanEv.errors, [], 'fully cleaned avraam after #2445 must pass');
  assert(cleanEv.warnings.length >= 1, 'cleaned avraam must prompt ratchet tightening');

  // 4b. Phase 3 inline-quote contract & NUM 13 corpus shift (JSON 13:1 == printed Synodal 12:16).
  const num1332 = getCorpusVerses(parseVerseRef('Числ 13:32'), corpus);
  assert.equal(num1332.ok, true);
  assert(num1332.text.includes('худую молву о земле'), 'NUM 13 shift: printed Synodal 13:32 must resolve to JSON 13:33');
  assert.equal(checkVerseQuote('«распускали худую молву о земле»', 'Числ 13:32', corpus).ok, true);
  assert.equal(checkVerseQuote('«это ли не величественный Вавилон, который построил я»', 'Дан 4:27', corpus).ok, true, 'Synodal Дан 4:27 verbatim');
  const shvatimRoute = readRoute('karty/shvatim/route.json');
  assert.deepEqual(scanRouteInlineVerseQuotes(shvatimRoute, corpus).findings, [], 'GREEN: shvatim inline quotes verbatim');
  shvatimRoute.places.find((p) => p.id === 'asher').story = '<p>Благословение: «окунет в масло ногу свою» (Втор 33:24).</p>';
  const inlineRed = scanRouteInlineVerseQuotes(shvatimRoute, corpus).findings;
  assert.equal(inlineRed.length, 1, 'RED: pre-fix «в масло» inline paraphrase must fail');
  assert.equal(evaluateInlineFindings('karty/shvatim/route.json', inlineRed).errors.length, 1);

  const avInline = scanRouteInlineVerseQuotes(readRoute('karty/avraam/route.json'), corpus).findings;
  assert.equal(avInline.length, 14);
  assert.deepEqual(evaluateInlineFindings('karty/avraam/route.json', avInline).errors, []);
  const swappedInline = [
    ...avInline.slice(1),
    { baseKey: 'places.bethel.arch|GEN:28:19', where: 'places.bethel.arch', ref: 'Быт 28:19', code: 'word-mismatch', message: 'injected' },
  ];
  const swapInlineEv = evaluateInlineFindings('karty/avraam/route.json', swappedInline);
  assert(swapInlineEv.errors.some((e) => e.includes('novel inline verse-quote defect')), 'inline anti-substitution must fail at equal count');
  assert(evaluateInlineFindings('karty/avraam/route.json', [...avInline, swappedInline[swappedInline.length - 1]]).errors.some((e) => e.includes('exceeds budget')));

  // Phase 4 RED: short-alias misquote in lex.note, prefix-ref misquote, and fail-closed unknown book.
  {
    const pavelRoute = readRoute('karty/pavel/route.json');
    pavelRoute.places.find((p) => p.id === 'philippi').bible_extra = '<p>«радость моя и венец мой» (Флп 4:1).</p>';
    assert.equal(scanRouteInlineVerseQuotes(pavelRoute, corpus).findings.length, 1, 'RED: short-alias Флп 4:1 extra «моя» must fail');
    const tarsusRoute = readRoute('karty/early-church/route.json');
    tarsusRoute.places.find((p) => p.id === 'tarsus').bible_extra = '<p>Гал 1:17-18: «Я пошёл в Аравию, и опять возвратился в Дамаск. Потом, спустя три года, ходил я в Иерусалим».</p>';
    assert.equal(scanRouteInlineVerseQuotes(tarsusRoute, corpus).findings.length, 1, 'RED: prefix-ref Гал 1:17–18 misquote must fail');
    const unknownRoute = readRoute('karty/pavel/route.json');
    unknownRoute.places.find((p) => p.id === 'corinth').story = '<p>«неизвестная прямая цитата из четырёх слов» (Фейк 9:9).</p>';
    const unk = scanRouteInlineVerseQuotes(unknownRoute, corpus).findings;
    assert.equal(unk.length, 1, 'RED: unknown book abbreviation must fail closed, never skip');
    assert.equal(unk[0].code, 'unknown-book');
  }

  // 5. Pinned repair witnesses.
  const ishodRaw = fs.readFileSync(path.join(ROOT, 'karty/ishod/route.json'), 'utf8');
  for (const w of ['ИСХОД 15:23–25', 'ВТОРОЗАКОНИЕ 2:14', 'лицем к лицу']) assert(ishodRaw.includes(w), `ishod missing ${w}`);
  const melachimRaw = fs.readFileSync(path.join(ROOT, 'karty/melachim/route.json'), 'utf8');
  for (const w of ['о подати', 'Гацор, и Мегиддо', 'к Годолии в Массифу']) assert(melachimRaw.includes(w), `melachim missing ${w}`);
  const shvatimRaw = fs.readFileSync(path.join(ROOT, 'karty/shvatim/route.json'), 'utf8');
  assert(shvatimRaw.includes('доколе не приидет Примиритель'));

  // 6. Validator integration witness.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-verse-quotes.js')"), 'validate-map-routes.js must import map-verse-quotes');
  assert(validatorSource.includes('checkRouteVerseFiles('), 'validate-map-routes.js must execute checkRouteVerseFiles');

  console.log(`MAP VERSE QUOTES CONTRACT: PASS — ${routeFiles.length} routes, ${repoResult.checked} canonical block quotes vs RUSSYN + ${repoResult.deuterocanonical} deuterocanonical vs pinned Synodal witness + ${repoResult.inlineChecked} inline quotes checked, ${redCases.length + deutRedCases.length + 4} RED mutations killed (incl. short-alias, prefix-ref, unknown-book fail-closed), ${greenCases.length} GREEN controls clean, avraam ratchets (${repoResult.totalFindings} block + ${repoResult.inlineFindings} inline) anti-substitution verified`);
}

if (require.main === module) {
  runMapVerseQuotesContract();
}

module.exports = { runMapVerseQuotesContract };
