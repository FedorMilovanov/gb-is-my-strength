#!/usr/bin/env node
/*
 * map-reference-bounds-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-reference-bounds.js (A08 KANON, Phase 5 / KANON-SYS-09).
 * Zero external dependencies; runs standalone and from map-capabilities-contract-test.js.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT,
  LEGACY_REF_UNKNOWN_BOOK_DEBT,
  chapterVerseBounds,
  scanRouteReferenceBounds,
  evaluateReferenceBounds,
  checkReferenceBoundsFiles,
} = require('./lib/map-reference-bounds.js');
const { loadCorpus } = require('./lib/map-verse-quotes.js');

function listRouteFiles() {
  return fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d.name, 'route.json')))
    .map((d) => `karty/${d.name}/route.json`)
    .sort();
}

function readRoute(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function runMapReferenceBoundsContract() {
  const routeFiles = listRouteFiles();
  const corpus = loadCorpus(ROOT);
  const repo = checkReferenceBoundsFiles(routeFiles, { corpus });
  assert.deepEqual(repo.errors, [], `live routes must pass reference bounds:\n${repo.errors.join('\n')}`);
  assert.equal(repo.ok, true);
  assert(repo.checkedBooks >= 1500 && repo.checkedRefs >= 2100, `expected full-prose coverage, got ${repo.checkedBooks} books / ${repo.checkedRefs} verse endpoints`);

  // 1. Locked avraam: ZERO RB-1/RB-2 errors; exactly the single pinned #2445 unknown-book token.
  const avraamRel = 'karty/avraam/route.json';
  const avraamScan = scanRouteReferenceBounds(readRoute(avraamRel), corpus);
  assert.deepEqual(avraamScan.findings.filter((f) => f.code !== 'rb3-ref-unknown-book'), [], 'locked avraam must have zero chapter/verse bounds errors');
  assert.deepEqual(avraamScan.findings.filter((f) => f.code === 'rb3-ref-unknown-book').map((f) => f.baseKey), LEGACY_REF_UNKNOWN_BOOK_DEBT[avraamRel].allow);

  // 2. Chapter/verse boundary unit witnesses (printed Russian Synodal vs RUSSYN JSON).
  assert.deepEqual(chapterVerseBounds('ACT', 19, corpus), { maxCh: 28, maxVerse: 40, pinned: true });
  assert.equal(chapterVerseBounds('JOS', 6, corpus).maxVerse, 27, 'printed Synodal Josh 6 has 27 verses (RUSSYN 26 + 1)');
  assert.equal(chapterVerseBounds('NUM', 13, corpus).maxVerse, 33, 'printed Synodal Num 13 has 33 verses (RUSSYN 34 - 1)');
  assert.equal(chapterVerseBounds('PSA', 81, corpus).maxVerse, 8, 'Synodal Ps 81 = «Бог стал в сонме богов» (MT 82, 8 verses)');
  assert.equal(chapterVerseBounds('PSA', 82, corpus).maxVerse, 19, 'Synodal Ps 82 = MT 83 (18 verses + superscription v.1)');
  assert.equal(chapterVerseBounds('PSA', 83, corpus).maxVerse, 13, 'Synodal Ps 83 = «Как вожделенны жилища Твои» (MT 84, 12 verses + superscription v.1)');
  assert.equal(chapterVerseBounds('JUD', 1, corpus).maxVerse, 25);
  assert.equal(chapterVerseBounds('1MACC', 2, corpus).maxVerse, 70);
  assert.equal(chapterVerseBounds('2MACC', 12, corpus).maxVerse, 45);

  // 3. RED + GREEN inline fixtures through the real prose tokenizer.
  const cases = [
    // [text, expectedErrorCode|null, label]
    ['Деян 19:1-41', 'rb2-ref-verse-out-of-bounds', 'real Phase-5 revelation bug: Acts 19 has 40 verses'],
    ['Деян 19:1–40', null, 'repaired Acts 19 upper bound'],
    ['Деян 29:1', 'rb1-ref-chapter-out-of-bounds', 'Acts has 28 chapters'],
    ['Быт 51:1', 'rb1-ref-chapter-out-of-bounds', 'Genesis has 50 chapters'],
    ['2Макк 16:1', 'rb1-ref-chapter-out-of-bounds', '2 Macc has 15 chapters'],
    ['Нав 6:1-27', null, 'printed Synodal Josh 6:27 is valid'],
    ['Нав 6:28', 'rb2-ref-verse-out-of-bounds', 'printed Synodal Josh 6 ends at v.27'],
    ['Числ 13:32', null, 'printed Synodal Num 13:32 valid'],
    ['Числ 13:34', 'rb2-ref-verse-out-of-bounds', 'printed Synodal Num 13 ends at v.33'],
    ['Иуд 7', null, 'single-chapter Jude v.7'],
    ['Иуд 26', 'rb2-ref-verse-out-of-bounds', 'Jude has 25 verses'],
    ['1Макк 2:70', null, 'Synodal 1 Macc 2:70 valid'],
    ['1Макк 2:71', 'rb2-ref-verse-out-of-bounds', 'Synodal 1 Macc 2 has 70 verses'],
    ['2Макк 12:45', null, 'Synodal 2 Macc 12:45 valid'],
    ['2Макк 12:46', 'rb2-ref-verse-out-of-bounds', 'Synodal 2 Macc 12 has 45 verses'],
    ['Деян 6:8–8:13, 26–40', null, 'comma list after cross-chapter range continues in ch.8'],
    ['Деян 6:8–8:13, 26–41', 'rb2-ref-verse-out-of-bounds', 'ch.8 list item 41 exceeds Acts 8:40'],
    ['Быт 16:14 и 20:1', null, 'book inheritance across «и»'],
    ['Быт 16:14 и 20:99', 'rb2-ref-verse-out-of-bounds', 'book inheritance across «и» must bound ch.20'],
    ['Быт 1:1, 2, 31', null, 'multi-element comma verse list'],
    ['Быт 1:1, 2, 999', 'rb2-ref-verse-out-of-bounds', 'last element of multi-element comma list must be checked'],
    ['Деян 9:11, 22:3', null, 'real Tarsus reference: comma introduces a new chapter'],
    ['Деян 9:11, 22:99', 'rb2-ref-verse-out-of-bounds', 'new chapter after comma must not be swallowed as a verse in chapter 9'],
    ['Деян 9:11,22:99', 'rb2-ref-verse-out-of-bounds', 'same inherited chapter without whitespace'],
    ['Суд 4:7, 5:21', null, 'real Kishon reference spans two valid chapters'],
    ['Суд 4:7, 5:99', 'rb2-ref-verse-out-of-bounds', 'new chapter after comma in Judges'],
    ['Деян 6:8–8:13, 26–40, 9:99', 'rb2-ref-verse-out-of-bounds', 'chapter change after a cross-chapter verse list'],
    ['Быт 1:1, 20, 31', null, 'plain comma-separated verses must stay in chapter 1'],
    ['Пс 82:10–11', null, 'Synodal Ps 82 coalition valid'],
    ['храм 11 · Иерусалим 32', null, 'Cyrillic word suffix must never be parsed as a book alias'],
    ['Бытиее 1:1', 'rb3-ref-unknown-book', 'unknown Cyrillic book must fail closed'],
    ['Миддот 2:1', null, 'explicit external witness Mishnah Middot is not a canonical book'],
  ];
  let redCount = 0;
  let greenCount = 0;
  for (const [text, expectedCode, label] of cases) {
    const route = { places: [{ id: 'fixture', story: text }] };
    const scan = scanRouteReferenceBounds(route, corpus);
    const codes = new Set(scan.findings.map((f) => f.code));
    if (expectedCode) {
      assert(codes.has(expectedCode), `RED (${label}) «${text}» must trigger ${expectedCode}, got ${[...codes].join(', ') || 'NONE'}`);
      redCount++;
    } else {
      assert.deepEqual(scan.findings, [], `GREEN (${label}) «${text}» must be clean, got ${JSON.stringify(scan.findings)}`);
      greenCount++;
    }
  }

  // 4. Real-route RED regression: restoring Деян 19:1-41 in revelation.ephesus_rev.he_deep must fail.
  {
    const rel = 'karty/revelation/route.json';
    const r = readRoute(rel);
    const p = r.places.find((x) => x.id === 'ephesus_rev');
    assert(p.he_deep.includes('Деян 19:1–40'), 'revelation must keep repaired Деян 19:1–40');
    p.he_deep = p.he_deep.replace('Деян 19:1–40', 'Деян 19:1-41');
    const res = evaluateReferenceBounds(rel, scanRouteReferenceBounds(r, corpus));
    assert(res.errors.some((e) => e.includes('rb2-ref-verse-out-of-bounds') && e.includes('ACT 19:41')), `RED revelation regression must fail: ${res.errors.join(' | ')}`);
    redCount++;
  }

  // Actual authored loci: changing only the second chapter's verse used to
  // pass with 0 findings because the tokenizer consumed the chapter as a verse.
  for (const [rel, id, original, invalid, missing] of [
    ['karty/early-church/route.json', 'tarsus', 'Деян 9:11, 22:3', 'Деян 9:11, 22:99', 'ACT 22:99'],
    ['karty/shoftim/route.json', 'kishon', 'Суд 4:7, 5:21', 'Суд 4:7, 5:99', 'JDG 5:99'],
  ]) {
    const r = readRoute(rel);
    const place = r.places.find((p) => p.id === id);
    assert(place.arch.includes(original), `fixture must match the live reference in ${rel}`);
    place.arch = place.arch.replace(original, invalid);
    const res = evaluateReferenceBounds(rel, scanRouteReferenceBounds(r, corpus));
    assert(res.errors.some((e) => e.includes('rb2-ref-verse-out-of-bounds') && e.includes(missing)),
      `RED ${rel} comma chapter must detect ${missing}: ${res.errors.join(' | ')}`);
    redCount++;
  }

  // 5. avraam #2445 ratchet anti-substitution & budget growth.
  {
    const r = readRoute(avraamRel);
    const rawSwap = JSON.stringify(r).replace('Иоан 4:5', 'Иоаннн 4:5');
    assert.notEqual(rawSwap, JSON.stringify(r), 'avraam swap fixture must mutate');
    const swapRes = evaluateReferenceBounds(avraamRel, scanRouteReferenceBounds(JSON.parse(rawSwap), corpus));
    assert(swapRes.errors.some((e) => e.includes('novel unknown-book reference')), `anti-substitution at equal count must fail: ${swapRes.errors.join(' | ')}`);

    const rawGrow = JSON.stringify(r).replace('Иоан 4:5', 'Иоан 4:5; Бытиее 1:1');
    const growRes = evaluateReferenceBounds(avraamRel, scanRouteReferenceBounds(JSON.parse(rawGrow), corpus));
    assert(growRes.errors.some((e) => e.includes('exceeds budget 1')), 'unknown-book growth beyond avraam budget 1 must fail');

    const cleanRes = evaluateReferenceBounds(avraamRel, { findings: [], warnings: [] });
    assert.deepEqual(cleanRes.errors, [], 'cleaned avraam unknown-book debt must pass with tighten warning');
    assert(cleanRes.warnings.some((w) => w.includes('debt reduced 1 → 0')), 'cleaned avraam must emit tighten warning');
  }

  // 6. Validator & CI trigger integration witnesses.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-reference-bounds.js')"), 'validate-map-routes.js must import map-reference-bounds');
  assert(validatorSource.includes('checkReferenceBoundsFiles('), 'validate-map-routes.js must execute checkReferenceBoundsFiles');

  console.log(`MAP REFERENCE BOUNDS CONTRACT: PASS — ${repo.files} routes (${repo.checkedBooks} book citations / ${repo.checkedRefs} verse endpoints), ${redCount} RED mutations killed, ${greenCount} GREEN controls clean, avraam #2445 ratchet anti-substitution verified`);
}

if (require.main === module) {
  runMapReferenceBoundsContract();
}

module.exports = { runMapReferenceBoundsContract };
