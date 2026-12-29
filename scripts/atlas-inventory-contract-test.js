#!/usr/bin/env node
/**
 * atlas-inventory-contract-test.js — контракт-тест гейта G6 (scripts/atlas-inventory.js).
 *
 * Negative witnesses из координатного аудита #7481139716 (обе стороны обязательны):
 *   W-write    запись только через явный `--write`; запуск без флагов read-only
 *              (раньше bare-запуск перезаписывал эталон и прятал потерю контента);
 *   W-counter  числовой счётчик эталона, отсутствующий в текущем счёте,
 *              блокируется («не может быть проверен»), а не молча пропускается;
 *   W-check    уменьшение счётчика → exit 1 (существующая защита, контроль);
 *   W-rows     уменьшение scientific_variants_rows → exit 1 (моя сторона, контроль);
 *   W-integrity ошибки целостности раньше сравнения счётчиков (контрабор);
 *   W-write-ok `--write` действительно обновляет эталон (контрабор контракта записи).
 *
 * Изоляция: копия скрипта во временный ROOT — реальный репозиторий не трогается.
 *
 * Usage: node scripts/atlas-inventory-contract-test.js
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'scripts', 'atlas-inventory.js');

let passed = 0;
let failed = 0;
const failures = [];

function check(desc, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${desc}`);
  } catch (e) {
    failed += 1;
    failures.push(`${desc}: ${e.message}`);
    console.log(`  FAIL  ${desc}`);
    console.log(`        ${e.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// ── Временный ROOT с копией скрипта и фикстурой карты ──
function makeFixtureRoot() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-inv-'));
  fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
  fs.copyFileSync(SRC, path.join(tmp, 'scripts', 'atlas-inventory.js'));
  fs.mkdirSync(path.join(tmp, 'karty', 'alpha'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
  writeRoute(tmp, routeFixture());
  return tmp;
}

function routeFixture() {
  return {
    publication: { status: 'published' },
    stages: [{ id: 's0', name: 'Stage 0' }],
    places: [
      { id: 'p1', name: 'Place One', stage: 0, story: 'story text alpha', bible: 'ACT 1:1' },
      { id: 'p2', name: 'Place Two', stage: 0, story: 'story text beta' },
    ],
    stories: [{ id: 'st1', place_ids: ['p1'], stage_ids: [0] }],
    ctx: [],
    layers: [],
    timeline: [],
    verified_waypoints: [],
    scientific_variants: { p1: [{ status: 'reviewed', uri: 'u1', quote: 'q1' }] },
  };
}

function writeRoute(tmp, route) {
  fs.writeFileSync(path.join(tmp, 'karty', 'alpha', 'route.json'), JSON.stringify(route, null, 2) + '\n');
}

function run(tmp, args) {
  const r = spawnSync(process.execPath, [path.join(tmp, 'scripts', 'atlas-inventory.js'), ...args], {
    encoding: 'utf8',
    cwd: tmp,
  });
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

const baselinePath = (tmp) => path.join(tmp, 'data', 'atlas-inventory-baseline.json');

console.log('atlas-inventory G6 contract test (negative witnesses #7481139716)');

// ── W-write: запуск без флагов read-only ──
{
  const tmp = makeFixtureRoot();
  let w = run(tmp, ['--write']);
  assert(w.status === 0, `--write setup failed: ${w.out}`);
  const before = fs.readFileSync(baselinePath(tmp), 'utf8');

  const route = routeFixture();
  route.places[0].story = ''; // потеря контента: story 1 → 0
  writeRoute(tmp, route);

  const bare = run(tmp, []);
  const after = fs.readFileSync(baselinePath(tmp), 'utf8');
  check('W-write: bare-запуск не перезаписывает эталон (read-only default)', () => {
    assert(after === before, 'baseline bytes changed by bare run');
  });
  check('W-write: bare-запуск не молча зелёный при потере контента', () => {
    assert(bare.status === 1, `expected exit 1, got ${bare.status}: ${bare.out}`);
    assert(/уменьшился|не может быть проверен/.test(bare.out), `expected decrease report, got: ${bare.out}`);
  });
  check('W-check: --check ловит потерю (контроль)', () => {
    const r = run(tmp, ['--check']);
    assert(r.status === 1, `expected exit 1, got ${r.status}`);
    assert(/places_with_story уменьшился 2 → 1/.test(r.out), r.out);
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ── W-counter: отсутствующий числовой счётчик эталона блокируется ──
{
  const tmp = makeFixtureRoot();
  run(tmp, ['--write']);
  const b = JSON.parse(fs.readFileSync(baselinePath(tmp), 'utf8'));
  b.maps[0].counts.ghost_counter = 5; // счётчик есть в эталоне, но не в текущем счёте
  fs.writeFileSync(baselinePath(tmp), JSON.stringify(b, null, 2) + '\n');

  const r = run(tmp, ['--check']);
  check('W-counter: числовой счётчик эталона без текущего значения → exit 1', () => {
    assert(r.status === 1, `expected exit 1, got ${r.status}: ${r.out}`);
    assert(/ghost_counter из эталона не может быть проверен/.test(r.out), r.out);
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ── W-rows: научные варианты ──
{
  const tmp = makeFixtureRoot();
  run(tmp, ['--write']);
  const route = routeFixture();
  route.scientific_variants.p1 = []; // удалена строка варианта
  writeRoute(tmp, route);
  const r = run(tmp, ['--check']);
  check('W-rows: удаление строки scientific_variants → exit 1 (rows 1 → 0)', () => {
    assert(r.status === 1, `expected exit 1, got ${r.status}`);
    assert(/scientific_variants_rows уменьшился 1 → 0/.test(r.out), r.out);
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ── W-integrity: ошибки целостности раньше сравнения ──
{
  const tmp = makeFixtureRoot();
  run(tmp, ['--write']);
  const route = routeFixture();
  route.stories[0].place_ids = ['ghost']; // битая ссылка
  route.places[0].story = ''; // и одновременно потеря счётчика
  writeRoute(tmp, route);
  const r = run(tmp, ['--check']);
  check('W-integrity: битая ссылка важнее сравнения счётчиков', () => {
    assert(r.status === 1, `expected exit 1, got ${r.status}`);
    assert(/references missing place "ghost"/.test(r.out), r.out);
    assert(!/уменьшился/.test(r.out), `integrity must mask count comparison: ${r.out}`);
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ── W-write-ok: явный --write обновляет эталон → снова зелёный ──
{
  const tmp = makeFixtureRoot();
  run(tmp, ['--write']);
  const route = routeFixture();
  route.places[0].story = '';
  writeRoute(tmp, route);

  const w = run(tmp, ['--write']);
  check('W-write-ok: --write фиксирует новую линию, --check снова PASS', () => {
    assert(w.status === 0, `--write failed: ${w.out}`);
    const r = run(tmp, ['--check']);
    assert(r.status === 0, `--check after --write failed: ${r.out}`);
  });
  check('W-write: --check и --write вместе отклоняются', () => {
    const r = run(tmp, ['--check', '--write']);
    assert(r.status !== 0, `expected rejection, got ${r.status}`);
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\npassed=${passed} failed=${failed}`);
if (failed > 0) {
  for (const f of failures) console.error(`RED: ${f}`);
  process.exit(1);
}
console.log('G6 contract test: GREEN (read-only default + --write + обе защиты)');
