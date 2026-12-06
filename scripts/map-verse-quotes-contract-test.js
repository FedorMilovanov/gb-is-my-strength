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
  LEGACY_VERSE_QUOTE_DEBT,
  loadCorpus,
  checkVerseQuote,
  scanRouteVerseQuotes,
  evaluateVerseFindings,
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
  assert.equal(repoResult.deuterocanonical, 3, 'all 3 deuterocanonical 1 Maccabees blocks must be counted explicitly');
  assert.equal(repoResult.proseWithoutRef, 2, '2 prose div.verse notes without <span> ref are not quotations');
  assert.equal(repoResult.totalFindings, LEGACY_VERSE_QUOTE_DEBT['karty/avraam/route.json'].max);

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
  const deut = checkVerseQuote('«Всякий муж и воин…»', '1МАККАВЕЙСКАЯ 2:27', corpus);
  assert.equal(deut.ok, true);
  assert.equal(deut.skipped, 'deuterocanonical', 'deuterocanonical books absent from RUSSYN are explicitly accounted');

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

  console.log(`MAP VERSE QUOTES CONTRACT: PASS — ${routeFiles.length} routes, ${repoResult.checked} canonical quotes verbatim vs RUSSYN, ${redCases.length} RED mutations killed, ${greenCases.length} GREEN controls clean, avraam ratchet (${repoResult.totalFindings}) anti-substitution verified`);
}

if (require.main === module) {
  runMapVerseQuotesContract();
}

module.exports = { runMapVerseQuotesContract };
