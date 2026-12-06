#!/usr/bin/env node
/*
 * map-copy-integrity-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-copy-integrity.js and its wiring into validate-map-routes.js.
 * Zero external dependencies; runs standalone and from map-capabilities-contract-test.js.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT,
  COPY_INTEGRITY_RULES,
  LEGACY_ROUTE_COPY_DEBT,
  scanString,
  scanRouteValue,
  evaluateFindings,
  checkRouteFiles,
} = require('./lib/map-copy-integrity.js');

function listRouteFiles() {
  return fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d.name, 'route.json')))
    .map((d) => `karty/${d.name}/route.json`)
    .sort();
}

function readRoute(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function rulesHit(text) {
  return new Set(scanString(text).map((f) => f.rule));
}

function runMapCopyIntegrityContract() {
  const routeFiles = listRouteFiles();
  assert.equal(routeFiles.length, 11, 'expected 11 governed map routes');

  // 1. Positive control: whole repository passes with zero errors; only avraam carries bounded legacy debt.
  const repoResult = checkRouteFiles(routeFiles);
  assert.deepEqual(repoResult.errors, [], `live routes must pass copy integrity:\n${repoResult.errors.join('\n')}`);
  assert.equal(repoResult.ok, true);

  for (const rel of routeFiles) {
    const findings = scanRouteValue(readRoute(rel));
    if (rel === 'karty/avraam/route.json') {
      const counts = Object.fromEntries(COPY_INTEGRITY_RULES.map((r) => [r.id, findings.filter((f) => f.rule === r.id).length]));
      for (const [ruleId, limit] of Object.entries(LEGACY_ROUTE_COPY_DEBT[rel].maxByRule)) {
        assert(counts[ruleId] <= limit.max, `${rel}: ${ruleId} grew beyond ratchet budget`);
      }
    } else {
      assert.deepEqual(findings, [], `${rel} (unowned/available lane) must have ZERO copy-integrity violations`);
    }
  }

  // 2. Negative control (RED fixtures — every single one passed validate-map-routes.js before this fix).
  const redCases = [
    ['Кенyon (1950-е)', 'mixed-cyrillic-latin'],
    ['Ха-Кармель · Элияhу', 'mixed-cyrillic-latin'],
    ['Дорога Иерусалим–Газa, где Филипп', 'mixed-cyrillic-latin'],
    ['Чекy', 'mixed-cyrillic-latin'],
    ['<em>hе</em>', 'mixed-cyrillic-latin'],
    ['харе́й Арар\u00e1т', 'latin-acute-in-cyrillic'],
    ['(мат\u00f3к, «сладкий»)', 'latin-acute-in-cyrillic'],
    ['соответствует библейскому叙述у о падении стен', 'cjk-ideograph'],
    ['Оазис Гута (河 Барада)', 'cjk-ideograph'],
    ['лицом на восток восток спереди', 'repeated-cyrillic-word'],
    ['Восток   восток', 'repeated-cyrillic-word'],
    ['Для scaffold карты это пограничный узел', 'english-editorial-leak'],
    ['как возможные (possible evidence) следы битвы', 'english-editorial-leak'],
    ['каменные опоры (piers)', 'english-editorial-leak'],
    ['«what we think is the gate»', 'english-editorial-leak'],
    ['против Ainon near Salim (Ин 3:23)', 'english-editorial-leak'],
    ['Традиционная хронология vs Низкая хронология', 'english-editorial-leak'],
    ['Синай (Исход) vs Хорев (Второзаконие)', 'english-editorial-leak'],
    ['Земля Манассиии на востоке простиралась', 'triple-cyrillic-letter'],
    ['длиннный путь', 'triple-cyrillic-letter'],
    ['согласссие', 'triple-cyrillic-letter'],
  ];
  for (const [sample, expectedRule] of redCases) {
    const hit = rulesHit(sample);
    assert(hit.has(expectedRule), `RED fixture must be caught by ${expectedRule}: ${JSON.stringify(sample)} (got ${[...hit]})`);
  }

  // 3. False-positive controls (must remain clean).
  const greenCases = [
    'École Biblique et Archéologique Française', // legitimate French É not adjacent to Cyrillic
    'харе́й Арара́т',                              // Cyrillic base + combining U+0301
    'Ка́лах · Акка́д · Баве́ль · Ре́сен',          // Cyrillic base + combining U+0301
    '(мато́к, «сладкий»)',                        // Cyrillic о + U+0301
    '<b>Ханука:</b> Ханука — «освящение»',       // separate HTML text nodes, not a stutter
    '<span class="he-tr">Пятидесятница</span> Пятидесятница в Иерусалиме',
    '<em>he</em>',                               // pure Latin transliteration inside <em>
    '<span lang="zh">河</span> (кит. цитата)',   // explicitly tagged CJK quotation
    'יְרִיחוֹ · Εὐνοῦχος · pr-Rʿ-ms-sw',          // Hebrew, Greek, transliteration
    'Раскопки Ussishkin & Woodhead (1990-1996)', // Latin surname after parenthesis/space
    'Гипотеза Gordon vs. Saggs о локализации',      // Latin-vs-Latin scholarly contrast, not Russian prose `vs`
    '(N. Szanton, M. Hagbi, J. Uziel & D. T. Ariel, Tel Aviv 46(2), 2019, с. 147–166)',
    'Септуагинта (LXX) · AASOR 34–35 (1960)',       // standard scholarly sigla
    'Эпоха III династии Ура · XVIII в. до н.э. · Тутмоса III', // Roman numerals are Latin, never triple-Cyrillic
    '2½ КОЛЕНА · ГАЛААД, ВАСАН, МИШОР СИГОНА (от Арнона)',
  ];
  for (const sample of greenCases) {
    assert.deepEqual(scanString(sample), [], `GREEN fixture must NOT be flagged: ${JSON.stringify(sample)}`);
  }

  // 4. Ratchet anti-substitution: fixing one avraam token while introducing a NEW corrupted token at the
  //    same total count (22) must still FAIL.
  const avraam = readRoute('karty/avraam/route.json');
  const avraamClone = JSON.parse(JSON.stringify(avraam));
  const mutatedRaw = JSON.stringify(avraamClone)
    .replace('Хар\u00e1н', 'Хара́н')     // legitimately repaired one debt item
    .replace('Мицр\u00e1им', 'Нов\u00e1я'); // swapped in a novel corrupted lexeme (total count unchanged = 22)
  assert.notEqual(mutatedRaw, JSON.stringify(avraamClone), 'anti-substitution fixture must mutate avraam clone');
  const swapRes = evaluateFindings('karty/avraam/route.json', scanRouteValue(JSON.parse(mutatedRaw)));
  assert(swapRes.errors.some((e) => e.includes('novel lexeme «Нов\u00e1я»')),
    `anti-substitution must fail even at equal count: ${swapRes.errors.join(' | ')}`);

  // 4b. Count growth above budget fails.
  const grownRaw = JSON.stringify(avraam).replace('Шал\u00e9м', 'Шал\u00e9м Нов\u00e1я');
  const growRes = evaluateFindings('karty/avraam/route.json', scanRouteValue(JSON.parse(grownRaw)));
  assert(growRes.errors.some((e) => e.includes('exceeds budget')), 'count growth above ratchet must fail');

  // 4c. Cleaning avraam completely (what PR #2445 will do) passes with warnings, never a false CI break.
  const cleanRes = evaluateFindings('karty/avraam/route.json', []);
  assert.deepEqual(cleanRes.errors, [], 'zero avraam debt must never fail after #2445 merges');
  assert(cleanRes.warnings.length >= 3, 'cleaned avraam should prompt ratchet tightening');

  // 4d. Phase 5 avraam `vs` ratchet (#2445): exactly 4 `vs` between Russian words allowed; equal-count
  //     substitution to `vs.` or growth to 5 must fail; non-avraam routes have ZERO budget.
  {
    const avRaw = JSON.stringify(avraam);
    const vsFindings = scanRouteValue(avraam).filter((f) => f.rule === 'english-editorial-leak');
    assert.equal(vsFindings.length, 4, 'avraam must carry exactly 4 pinned `vs` tokens (#2445)');
    const swapVsRaw = avRaw.replace(' vs ', ' vs. ');
    assert.notEqual(swapVsRaw, avRaw, 'avraam vs->vs. fixture must mutate');
    const swapVsRes = evaluateFindings('karty/avraam/route.json', scanRouteValue(JSON.parse(swapVsRaw)));
    assert(swapVsRes.errors.some((e) => e.includes('english-editorial-leak')), `vs -> vs. anti-substitution at equal count must fail: ${swapVsRes.errors.join(' | ')}`);
    // Grow inside an existing dispute string without touching map titles:
    const firstDisputeIdx = avraam.places.findIndex((pl) => typeof pl.dispute === 'string' && pl.dispute.includes(' vs '));
    assert(firstDisputeIdx >= 0, 'avraam must have a dispute with vs');
    const grownAv = JSON.parse(avRaw);
    grownAv.places[firstDisputeIdx].dispute += ' Синай vs Хорев.';
    const growVsRes = evaluateFindings('karty/avraam/route.json', scanRouteValue(grownAv));
    assert(growVsRes.errors.some((e) => e.includes('english-editorial-leak') && e.includes('exceeds budget')), `5th vs must exceed avraam budget: ${growVsRes.errors.join(' | ')}`);
    const shoftimVs = readRoute('karty/shoftim/route.json');
    shoftimVs.scientific_variants.megiddo[1].detail += ' Традиционная хронология vs Низкая хронология.';
    const shRes = evaluateFindings('karty/shoftim/route.json', scanRouteValue(shoftimVs));
    assert(shRes.errors.some((e) => e.includes('english-editorial-leak')), 'unowned shoftim lane must reject `vs` immediately');
  }

  // 5. Pinned editorial/scriptural regressions repaired in this lane (A08 KANON).
  const shvatimRaw = fs.readFileSync(path.join(ROOT, 'karty/shvatim/route.json'), 'utf8');
  for (const gone of ['Кенyon', '叙述', 'проклял rebuilding', 'Авенир убил Асуила']) {
    assert(!shvatimRaw.includes(gone), `shvatim must not regress to «${gone}»`);
  }
  for (const witness of ['2300/2200 до н.э.', 'К. Кеньон (1952–1958)', 'Нав 6:26', '2Цар 2:12–17', 'с ранней датой шкалы карты (~1405 г.)']) {
    assert(shvatimRaw.includes(witness), `shvatim historical witness missing: ${witness}`);
  }

  const melachimRaw = fs.readFileSync(path.join(ROOT, 'karty/melachim/route.json'), 'utf8');
  for (const gone of ['Элияhу', 'слоновья кость', 'во рву рвом', '3ЦАРСТВ 4:26', 'рельефы в Нимруде изображают осаду и падение Самарии', 'Это не легенда, а история.']) {
    assert(!melachimRaw.includes(gone), `melachim must not regress to «${gone}»`);
  }
  for (const witness of ['Элиягу', '3ЦАРСТВ 10:26', 'Хорсабада', '«низкая хронология»']) {
    assert(melachimRaw.includes(witness), `melachim historical witness missing: ${witness}`);
  }

  const ishodRaw = fs.readFileSync(path.join(ROOT, 'karty/ishod/route.json'), 'utf8');
  for (const gone of ['хронологии Ашшера', 'мат\u00f3к', 'Альтернатива: Кантир']) {
    assert(!ishodRaw.includes(gone), `ishod must not regress to «${gone}»`);
  }
  for (const witness of ['Дж. Усшер', '1491 г. до н.э.', 'Царская резиденция Пер-Рамсес = Кантир', 'мато́к']) {
    assert(ishodRaw.includes(witness), `ishod historical witness missing: ${witness}`);
  }

  const nachalo = readRoute('karty/nachalo/route.json');
  const trs = nachalo.places.map((p) => p.lex?.tr).filter(Boolean);
  for (const required of ['харе́й Арара́т', 'Ка́лах', 'Акка́д', 'Баве́ль', 'Ре́сен']) {
    assert(trs.includes(required), `nachalo lex.tr missing canonical «${required}»`);
  }
  assert.equal(trs.filter((tr) => /[ÁÉÍÓÚáéíóú]/.test(tr)).length, 0, 'no nachalo lex.tr may keep precomposed Latin acute vowels');

  const earlyChurchRaw = fs.readFileSync(path.join(ROOT, 'karty/early-church/route.json'), 'utf8');
  assert(earlyChurchRaw.includes('Иерусалим–Газа'), 'early-church Gaza road must use Cyrillic а');

  // 6. Validator integration witness.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-copy-integrity.js')"), 'validate-map-routes.js must import map-copy-integrity');
  assert(validatorSource.includes('checkRouteFiles('), 'validate-map-routes.js must execute checkRouteFiles');
  for (const fx of ['Элияhу', 'Кенyon', '3ЦАРСТВ 4:26', 'Газa']) {
    assert(validatorSource.includes(`wrong: '${fx}'`), `validate-map-routes.js protected fixture missing ${fx}`);
  }

  console.log(`MAP COPY INTEGRITY CONTRACT: PASS — ${routeFiles.length} routes, ${redCases.length} RED mutations killed, ${greenCases.length} GREEN false-positive controls clean, ratchet anti-substitution verified`);
}

if (require.main === module) {
  runMapCopyIntegrityContract();
}

module.exports = { runMapCopyIntegrityContract };
