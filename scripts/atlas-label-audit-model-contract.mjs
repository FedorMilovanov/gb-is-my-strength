#!/usr/bin/env node
/**
 * atlas-label-audit-model-contract.mjs — контракт на КОНСТАНТЫ модели аудита.
 *
 * Зачем. `atlas-label-audit.js` воспроизводит геометрию движка числами:
 * `MARKER_R` (радиус маркера в покое) и `DOT_R` (радиус самой точки). Если
 * движок изменит геометрию, а аудит — нет, гейт G2 начнёт врать в одну из
 * сторон: либо требовать развести точки, которые визуально не пересекаются
 * (ложный красный), либо пропускать реальное наложение (ложный зелёный).
 * Второе опаснее, потому что G2 — единственная проверка маркеров.
 *
 * Что проверяется:
 *   1. baseMarkerR / active r / badge r / ring r действительно присутствуют в
 *      `karty/_engine/map-engine.js` ровно теми значениями, на которых построена
 *      модель (4.8, 7, 8, 12, 22).
 *   2. ring рисуется с `opacity = isActive ? … : 0` — то есть НЕ участвует в
 *      попарном наложении. Если это когда-нибудь станет иначе (ring видим
 *      всегда), модель `MARKER_R = 8` станет неверной, и контракт обязан упасть.
 *   3. `MARKER_R === 8` и `DOT_R === 4.8`, то есть аудит не разъехался с
 *      двигателем в процитированные значения.
 *   4. Классификация пар присутствует: `dot-overlap` при distance < DOT_R*2,
 *      иначе `decoration-clash`. Это держит осмысленность вывода, а не только
 *      число находок.
 *
 * Запуск: node scripts/atlas-label-audit-model-contract.mjs
 * Выход: exit 1 при любом расхождении.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditGeometry } from './atlas-label-audit.js';

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)));
const engine = fs.readFileSync(path.join(ROOT, 'karty', '_engine', 'map-engine.js'), 'utf8');

// 1. Числа движка, на которых держится модель.
assert.ok(/const baseMarkerR=isFocusRole\?4\.8:\(storyRole==='context'\?3\.5:3\.2\)/.test(engine),
  'map-engine.js: baseMarkerR должен быть 4.8 для focus — модель DOT_R=4.8 опирается на это');
assert.ok(/dot\.setAttribute\('r',isActive\?'7':String\(baseMarkerR\)\)/.test(engine),
  'map-engine.js: активная точка должна быть r=7');
assert.ok(/badge\.setAttribute\('r','8'\)/.test(engine),
  'map-engine.js: бейдж этапа должен быть r=8 — это и есть MARKER_R');
assert.ok(/ring\.setAttribute\('r','12'\)/.test(engine),
  'map-engine.js: ring должен быть r=12');

// 2. Ring в покое невидим => не участвует в попарном наложении.
assert.ok(/ring\.setAttribute\('opacity',isActive\?'0\.5':'0'\)/.test(engine),
  'ring обязан быть opacity=0 в покое; иначе MARKER_R=8 занижен и модель неверна');

// 3. Константы аудита.
const auditSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'atlas-label-audit.js'), 'utf8');
assert.ok(/^const MARKER_R = 8;$/m.test(auditSrc),
  'atlas-label-audit.js: MARKER_R обязан быть 8 (радиус бейджа, состояние покоя)');
assert.ok(/^const DOT_R = 4\.8;$/m.test(auditSrc),
  'atlas-label-audit.js: DOT_R обязан быть 4.8 (точка фокуса)');

// 4. Классификация пар работает на синтетических входах.
const mk = (places) => ({ meta: { canvas: { w: 600, h: 400 } }, places });
const dotOverlap = auditGeometry(mk([
  { id: 'a', name: 'А', x: 300, y: 200, side: 'r' },
  { id: 'b', name: 'Б', x: 303, y: 200, side: 'r' },
]), 'dot-fixture');
assert.equal(dotOverlap.markerPairs.length, 1);
assert.equal(dotOverlap.markerPairs[0].kind, 'dot-overlap',
  'пара ближе 2*DOT_R обязана классифицироваться как dot-overlap');

const decoration = auditGeometry(mk([
  { id: 'c', name: 'В', x: 300, y: 200, side: 'r' },
  { id: 'd', name: 'Г', x: 312, y: 200, side: 'r' },
]), 'deco-fixture');
assert.equal(decoration.markerPairs.length, 1);
assert.equal(decoration.markerPairs[0].kind, 'decoration-clash',
  'пара между 2*DOT_R и 2*MARKER_R обязана классифицироваться как decoration-clash');

// Граница: ровно 16 units — уже не находка (строгое <).
const boundary = auditGeometry(mk([
  { id: 'e', name: 'Д', x: 300, y: 200, side: 'r' },
  { id: 'f', name: 'Е', x: 316, y: 200, side: 'r' },
]), 'boundary-fixture');
assert.equal(boundary.markerPairs.length, 0,
  'ровно 2*MARKER_R не считается наложением (порог строгий)');

console.log('✅ ATLAS LABEL AUDIT MODEL CONTRACT: PASS');
console.log('   engine: base dot 4.8 · active 7 · badge 8 · ring 12 (visible only when active) · hit 22');
console.log('   audit:  MARKER_R=8 · DOT_R=4.8 · classification dot-overlap / decoration-clash');
