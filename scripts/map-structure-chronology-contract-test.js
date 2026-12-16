#!/usr/bin/env node
/*
 * map-structure-chronology-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-structure-chronology.js (KANON-SYS-07).
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const MapEngine = require('../karty/_engine/map-engine.js');
const {
  ROOT,
  parseSubtitleSpan,
  defaultBceForRoute,
  eraYears,
  stageYearRange,
  EXODUS_PERIOD_REL,
  loadExodusPeriod,
  checkRouteStructureChronology,
  checkStructureChronologyFiles,
} = require('./lib/map-structure-chronology.js');

function listRouteFiles() {
  return fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d.name, 'route.json')))
    .map((d) => `karty/${d.name}/route.json`)
    .sort();
}

function readRoute(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function codesOf(rel, route) {
  return new Set(checkRouteStructureChronology(rel, route).map((f) => f.code));
}

function runMapStructureChronologyContract() {
  const routeFiles = listRouteFiles();
  const repo = checkStructureChronologyFiles(routeFiles);
  assert.deepEqual(repo.errors, [], `live routes must pass structure/chronology wiring:\n${repo.errors.join('\n')}`);
  assert.equal(repo.ok, true);

  // Locked lane #2445 must satisfy every rule without edits.
  const avraam = readRoute('karty/avraam/route.json');
  assert.deepEqual(checkRouteStructureChronology('karty/avraam/route.json', avraam), [], 'locked avraam must have 0 structure findings');

  // Parser unit controls (incl. anti-false-positive guards discovered on avraam).
  assert.deepEqual(parseSubtitleSpan('1–4 Царств · ~1050–516 гг. до н.э.'), { start: -1050, end: -516, years: 534, kind: 'bce' });
  assert.equal(parseSubtitleSpan('Евангелия · ~4 г. до н.э. – ~30 г. н.э.').years, 33, 'no year 0 between 4 BCE and 30 CE');
  const crossBce = defaultBceForRoute({ meta: { subtitle: 'Евангелия · ~4 г. до н.э. – ~30 г. н.э.' } });
  assert.equal(crossBce, false, 'cross-era subtitle: unmarked timeline years are CE');
  assert.deepEqual(eraYears('~4 до н.э.', crossBce), [-4]);
  assert.deepEqual(eraYears('~30 г.', crossBce), [30]);
  assert.equal(stageYearRange('318 ВОИНОВ · НОЧНОЙ МАРШ ~200 КМ', true), null, 'troop/km counters are not year ranges');
  assert.deepEqual(stageYearRange('~1200–1140', true), { min: -1200, max: -1140, raw: '~1200–1140' });
  assert.deepEqual(stageYearRange('53–63 гг. н.э.', false), { min: 53, max: 63, raw: '53–63 гг.' });
  assert.deepEqual(stageYearRange('~34–44 ГГ. · ДАМАСК · АНТИОХИЯ', false), { min: 34, max: 44, raw: '34–44 ГГ.' });
  // Phase 5 fix: «ДО Н.Э.» contains «н.э.»; explicit BCE stages (4-digit & 3-digit) must never return null.
  assert.deepEqual(stageYearRange('~1050–1010 ДО Н.Э. · 40 ЛЕТ ПРАВЛЕНИЯ', true), { min: -1050, max: -1010, raw: '~1050–1010' });
  assert.deepEqual(stageYearRange('~586–516 ДО Н.Э.', true), { min: -586, max: -516, raw: '~586–516' });
  assert.deepEqual(stageYearRange('332–323 ДО Н.Э.', true), { min: -332, max: -323, raw: '332–323' });
  assert.deepEqual(stageYearRange('166–160 ДО Н.Э.', true), { min: -166, max: -160, raw: '166–160' });
  assert.equal(stageYearRange('30–35 ДО Н.Э.', false)?.min, -35, 'BCE explicit marker wins even when defaultBce=false');

  // RED 1: shoftim pre-fix — all 12 places on stage 0 + stories shifted by +1 + Deborah/Gideon range drift.
  const S = 'karty/shoftim/route.json';
  {
    const r = readRoute(S);
    r.places.forEach((p) => { p.stage = 0; });
    r.stories.find((s) => s.id === 'early').stage_ids = [0, 1];
    r.stories.find((s) => s.id === 'deborah').stage_ids = [2];
    r.stories.find((s) => s.id === 'gideon').stage_ids = [3];
    r.stories.find((s) => s.id === 'jephthah').stage_ids = [4];
    r.stories.find((s) => s.id === 'samson').stage_ids = [5];
    r.stages[1].km = '~1200–1140';
    r.stages[2].km = '~1190–1140';
    const codes = codesOf(S, r);
    for (const c of ['sc1-empty-stage', 'sc2b-story-stage-disconnected', 'sc2c-title-stage-mismatch', 'sc3-place-stage-conflict', 'sc4c-timeline-outside-stage', 'sc4d-timeline-dead-stage']) {
      assert(codes.has(c), `RED shoftim pre-fix must trigger ${c}, got ${[...codes].join(', ')}`);
    }
  }
  // RED 2: shvatim pre-fix — Judah placed in Northern tribes stage 0.
  {
    const rel = 'karty/shvatim/route.json';
    const r = readRoute(rel);
    r.places.find((p) => p.id === 'judah').stage = 0;
    assert(codesOf(rel, r).has('sc3-place-stage-conflict'), 'RED: judah.stage=0 must fail SC-3');
  }
  // RED 3: melachim pre-fix — subtitle stops at 586 while timeline goes to 516 and stats.years=464.
  {
    const rel = 'karty/melachim/route.json';
    const r = readRoute(rel);
    r.meta.subtitle = '1-2 Царств · 1-2 Паралипоменон · ~1050–586 гг. до н.э.';
    r.meta.stats.years = 464;
    assert(codesOf(rel, r).has('sc4b-timeline-outside-subtitle'), 'RED: 516 Second Temple outside ~1050–586 subtitle must fail');
  }
  // RED 4: pavel pre-fix — subtitle & stage III end at 60 while timeline runs to 63.
  {
    const rel = 'karty/pavel/route.json';
    const r = readRoute(rel);
    r.meta.subtitle = 'Деяния 13–28 · 45–60 гг. н.э.';
    r.meta.stats.years = 15;
    r.stages[2].age = '53–60 гг. н.э.';
    const codes = codesOf(rel, r);
    assert(codes.has('sc4b-timeline-outside-subtitle') && codes.has('sc4c-timeline-outside-stage'), 'RED: 61–63 Rome outside 45–60 must fail SC-4b & SC-4c');
  }
  // RED 5: yeshua pre-fix — subtitle says 33 CE while timeline ends 30 CE and stats.years=33.
  {
    const rel = 'karty/yeshua/route.json';
    const r = readRoute(rel);
    r.meta.subtitle = 'Евангелия · ~4 г. до н.э. – 33 г. н.э.';
    assert(codesOf(rel, r).has('sc4a-stats-years-mismatch'), 'RED: 4 BCE–33 CE span (36) != stats.years 33 must fail');
  }
  // RED 6: early-church pre-fix — Saul conversion 35 outside stage IV 37–47.
  {
    const rel = 'karty/early-church/route.json';
    const r = readRoute(rel);
    r.stages[3].age = '37–47 ГГ. · ДАМАСК · АНТИОХИЯ';
    assert(codesOf(rel, r).has('sc4c-timeline-outside-stage'), 'RED: 35 CE conversion outside 37–47 stage must fail');
  }
  // RED 7: novel out-of-range story stage index.
  {
    const rel = 'karty/yeshua/route.json';
    const r = readRoute(rel);
    r.stories.find((s) => s.id === 'passion').stage_ids = [99];
    assert(codesOf(rel, r).has('sc2a-stage-out-of-range'), 'RED: stage index 99 must fail');
  }

  // RED 8 (Phase 5 / SC-5a): pre-fix melachim & shoftim stored BCE years inside stages[].km.
  for (const [rel, km] of [['karty/melachim/route.json', '~1050–1010'], ['karty/shoftim/route.json', '~1380–1250']]) {
    const r = readRoute(rel);
    r.stages[0].km = km;
    const codes = codesOf(rel, r);
    assert(codes.has('sc5a-stage-km-year-misplacement'), `RED SC-5a ${rel}: years in km must fail, got ${[...codes].join(', ')}`);
  }
  // RED 9 (Phase 5 / SC-5b): numeric km without explicit «км» unit.
  {
    const rel = 'karty/pavel/route.json';
    const r = readRoute(rel);
    r.stages[0].km = '~2000';
    assert(codesOf(rel, r).has('sc5b-stage-km-unit-missing'), 'RED SC-5b: «~2000» without км unit must fail');
  }
  // RED 10 (Phase 5 / SC-5c): unmarked year range in stages[].age; GREEN: day-of-month ranges are not years.
  {
    const rel = 'karty/early-church/route.json';
    const r = readRoute(rel);
    r.stages[0].age = '30–35 · РОЖДЕНИЕ ЦЕРКВИ';
    assert(codesOf(rel, r).has('sc5c-stage-age-unmarked-years'), 'RED SC-5c: unmarked 30–35 in age must fail');
    const ok = readRoute(rel);
    ok.stages[0].age = '15–17 НИСАНА · ПРАЗДНИК';
    assert(!codesOf(rel, ok).has('sc5c-stage-age-unmarked-years'), 'GREEN SC-5c: calendar day range 15–17 НИСАНА is not a year range');
  }
  // RED 11 (Phase 5 regression): maccabim «332–323 ДО Н.Э.» previously parsed as null, silently disabling SC-4c.
  {
    const rel = 'karty/maccabim/route.json';
    const r = readRoute(rel);
    assert.equal(r.stages[0].age, '332–323 ДО Н.Э.');
    r.timeline.push({ era: '164', label: 'Очищение храма', stage: 0 });
    const codes = codesOf(rel, r);
    assert(codes.has('sc4c-timeline-outside-stage'), `RED: 164 BCE on stage 0 (332–323 ДО Н.Э.) must fail SC-4c, got ${[...codes].join(', ')}`);
  }

  // RED 12 (Phase 6 / SC-6a): shvatim shipped meta.stats.years = -1 (undated subtitle).
  {
    const rel = 'karty/shvatim/route.json';
    assert.equal(readRoute(rel).meta.stats.years, 31, 'shvatim must declare 1406-1375 = 31 years');
    for (const bad of [-1, 0, 1.5]) {
      const r = readRoute(rel);
      r.meta.stats.years = bad;
      assert(codesOf(rel, r).has('sc6a-stats-years-nonpositive'), `RED SC-6a: years=${bad} must fail`);
    }
    // Subtitle now carries ~1406–1375 so SC-4a & SC-4b actively bind timeline to stats.years:
    const drift = readRoute(rel);
    drift.meta.stats.years = 30;
    assert(codesOf(rel, drift).has('sc4a-stats-years-mismatch'), 'shvatim years drift must now be caught by SC-4a');
  }
  // RED 13 (Phase 6 / SC-6b & SC-6c): fabricated/estimated meta.stats.verses on free maps.
  for (const [rel, preFix] of [
    ['karty/ishod/route.json', 80],
    ['karty/early-church/route.json', 350],
    ['karty/melachim/route.json', 3000],
    ['karty/pavel/route.json', 200],
    ['karty/revelation/route.json', 150],
    ['karty/shvatim/route.json', 400],
  ]) {
    const r = readRoute(rel);
    r.meta.stats.verses = preFix;
    assert(codesOf(rel, r).has('sc6b-stats-verses-mismatch'), `RED SC-6b ${rel}: pre-fix verses=${preFix} must fail`);
  }
  {
    const rel = 'karty/nachalo/route.json';
    const r = readRoute(rel);
    delete r.meta.stats;
    assert(codesOf(rel, r).has('sc6b-stats-verses-mismatch'), 'RED SC-6b: missing nachalo meta.stats must fail');
  }
  {
    const rel = 'karty/maccabim/route.json';
    const r = readRoute(rel);
    r.meta.stats.verses = 150;
    assert(codesOf(rel, r).has('sc6c-stats-verses-undefined-scope'), 'RED SC-6c: composite-scope maccabim verses=150 must fail');
  }

  // Ishod follow-up: MapEngine navigation actually follows places[], not the
  // already-correct order in story.place_ids. Check the real public helper too.
  const I = 'karty/ishod/route.json';
  const ishod = readRoute(I);
  assert.deepEqual(MapEngine.getPlaceOrder(ishod, 'departure').ids,
    ['rameses', 'succoth', 'etham', 'pihahiroth'], 'GREEN departure navigation must follow Ex 13:20–14:2');
  assert.equal(ishod.places.find((p) => p.id === 'etham').stage, 0);
  assert.equal(ishod.places.find((p) => p.id === 'pihahiroth').stage, 1);
  const model = loadExodusPeriod();
  assert(model && model.approx && model.maps.includes('ishod'), 'Ishod must use the approximate atlas chronology');
  const eventYear = (label) => eraYears(ishod.timeline.find((r) => r.label === label)?.era, true);
  assert.deepEqual(eventYear('Пасха · Раамсес'), [model.start]);
  assert.deepEqual(eventYear('Синай · Завет'), [model.start]);
  assert.deepEqual(eventYear('Скиния'), [model.start + 1], 'Ex 40:17 is the second year');
  assert.deepEqual(eventYear('Странствия 40 лет'), [model.start, model.start + 40]);
  assert.deepEqual(eventYear('Смерть Аарона'), [model.start + 39], 'Num 33:38 is the 40th, not the 41st year');
  assert.deepEqual(eventYear('Равнины Моава'), [model.start + 39, model.start + 40]);

  let ishodFollowupRed = 0;
  function expectIshodRed(mutate, code, label) {
    const r = clone(ishod);
    mutate(r);
    assert.notDeepEqual(r, ishod, `fixture must change the route: ${label}`);
    assert(codesOf(I, r).has(code), `RED Ishod ${label}: expected ${code}`);
    ishodFollowupRed++;
  }
  expectIshodRed((r) => {
    const a = r.places.findIndex((p) => p.id === 'etham');
    const b = r.places.findIndex((p) => p.id === 'pihahiroth');
    [r.places[a], r.places[b]] = [r.places[b], r.places[a]];
    assert.deepEqual(MapEngine.getPlaceOrder(r, 'departure').ids,
      ['rameses', 'succoth', 'pihahiroth', 'etham'], 'RED engine must expose the original navigation order');
  }, 'sc7-exodus-station-order', 'old reversed navigation');
  expectIshodRed((r) => { r.places.find((p) => p.id === 'etham').stage = 1; }, 'sc7-exodus-stage-boundary', 'Etham moved into crossing stage');
  for (const field of ['story', 'dispute']) {
    expectIshodRed((r) => {
      const p = r.places.find((x) => x.id === 'rameses');
      p[field] = p[field].replace(String(-model.start), String(-model.start + 1));
    }, 'sc8-exodus-text-year', `${field} drift from atlas period`);
  }
  for (const [label, era] of [
    ['Пасха · Раамсес', `~${-model.start + 1}`],
    ['Скиния', `~${-model.start}`],
    ['Странствия 40 лет', `~${-model.start}–${-model.start - 39}`],
    ['Смерть Аарона', `~${-model.start - 40}`],
    ['Равнины Моава', `~${-model.start - 39}`],
  ]) {
    expectIshodRed((r) => { r.timeline.find((x) => x.label === label).era = era; }, 'sc8-exodus-timeline-year', `${label} incorrect year`);
  }
  expectIshodRed((r) => { r.timeline[0].era = String(-model.start); }, 'sc8-exodus-year-not-approximate', 'model date presented as exact');

  // A changed or missing period is read from the supplied root, not silently
  // replaced with a hard-coded 1446. Temporary files never alter the repo.
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ishod-model-contract-'));
  try {
    assert(codesOf(I, ishod).size === 0);
    assert(checkRouteStructureChronology(I, ishod, { root: temp }).some((f) => f.code === 'sc8-exodus-period-missing'), 'missing model must fail closed');
    const alt = { ...model, start: model.start - 4 };
    const dest = path.join(temp, EXODUS_PERIOD_REL);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(alt));
    assert(checkRouteStructureChronology(I, ishod, { root: temp }).some((f) => f.code === 'sc8-exodus-timeline-year'), 'changed model must expose the old timeline');
    const shifted = clone(ishod);
    const p = shifted.places.find((x) => x.id === 'rameses');
    for (const field of ['story', 'dispute']) p[field] = p[field].replace(String(-model.start), String(-alt.start));
    for (const row of shifted.timeline) row.era = row.era.replace(/\d{4}/g, (n) => String(Number(n) + 4));
    assert(!checkRouteStructureChronology(I, shifted, { root: temp }).some((f) => f.code.startsWith('sc8-')), 'GREEN shifted route must follow a shifted atlas model');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  assert.equal(ishodFollowupRed, 10);

  // Integration witnesses.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-structure-chronology.js')"), 'validate-map-routes.js must import map-structure-chronology');
  assert(validatorSource.includes('checkStructureChronologyFiles('), 'validate-map-routes.js must execute checkStructureChronologyFiles');

  console.log(`MAP STRUCTURE CHRONOLOGY CONTRACT: PASS — ${repo.files} routes, locked avraam 0 findings, 13 existing + ${ishodFollowupRed} Ishod RED mutation groups killed (SC-1..SC-8)`);
}

if (require.main === module) {
  runMapStructureChronologyContract();
}

module.exports = { runMapStructureChronologyContract };
