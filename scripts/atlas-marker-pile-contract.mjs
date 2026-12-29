#!/usr/bin/env node
/**
 * atlas-marker-pile-contract.mjs — контракт на РАЗЛИЧЕНИЕ осознанной и
 * неосознанной кучи маркеров (`scripts/atlas-marker-pile-audit.mjs`).
 *
 * ПОЧЕМУ ЭТО НУЖНО. `atlas-label-audit` считает любую пару маркеров ближе
 * 2*MARKER_R дефектом. Но у движка есть штатный сценарий «несколько мест в одной
 * точке»: `resolveTapTarget` (map-engine.js:2279) собирает кучу в радиусе
 * `MARKER_TAP_RADIUS` и циклически переключает её по повторному тапу в течение
 * 4 секунд. Если автор развёл ПОДПИСИ (`labelAnchor` + `leader`), куча читаема и
 * кликабельна — требовать «развести точки» значит уничтожить историческую
 * точность (Голгофа и Гробница стоят рядом по тексту, а не по ошибке).
 *
 * ЧТО ПРОВЕРЯЕТСЯ.
 *   1. Движок действительно умеет cycle-tap (pileTapState + MARKER_TAP_RADIUS):
 *      иначе «куча» — всегда дефект и весь класс «осознанных» фиктивен.
 *   2b. Невалидные координаты отчитываются отдельно и не проходят как INTENTIONAL (NaN-контроль).
 *   2. Четыре синтетических сценария классифицируются правильно, включая
 *      ПОЛОЖИТЕЛЬНЫЙ (осознанная) и ОТРИЦАТЕЛЬНЫЙ (неосознанная) контроль.
 *   3. Граница: ровно 2*MARKER_R не считается кучей.
 *   4. На реальных данных число пар совпадает с числом пар аудита — то есть
 *      инструменты судят с одинаковой гранулярностью (прямые пары, а не
 *      транзитивные компоненты) и один не может «потерять» находки другого.
 *   5. Живая проверка: в репозитории нет НЕОСОЗНАННЫХ куч.
 *
 * Запуск: node scripts/atlas-marker-pile-contract.mjs
 * Выход: exit 1 при любом нарушении.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditPiles, invalidCoordinates } from './atlas-marker-pile-audit.mjs';
import { auditGeometry, MARKER_R } from './atlas-label-audit.js';

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)));
const engine = fs.readFileSync(path.join(ROOT, 'karty', '_engine', 'map-engine.js'), 'utf8');
// MARKER_R импортируется из atlas-label-audit.js — единственного места, где эта
// константа живёт. Хардкод «8» здесь разошёлся бы с аудитом при первой же правке.

// 1. Движок умеет кучу и cycle-tap.
// Проверяем СТРУКТУРУ, а не номера строк: два активных PR (#2454, #2458) правят
// map-engine.js и сдвигают всё на сотни строк. Контракт, привязанный к :2279,
// после их мёржа дал бы ложное падение и был бы отключён — это хуже, чем его нет.
const pileFnLine = engine.split('\n').findIndex((l) => /function resolveTapTarget/.test(l)) + 1;
assert.ok(pileFnLine > 0, 'движок обязан иметь resolveTapTarget');
const decl = /const\s+MARKER_TAP_RADIUS\s*=\s*(\d+)/.exec(engine);
assert.ok(decl, 'движок обязан объявлять MARKER_TAP_RADIUS числом');
const PILE_R = Number(decl[1]);
// Куча собирается этим же радиусом — иначе классификация и рантайм живут в разных мирах.
assert.ok(new RegExp(`d<=MARKER_TAP_RADIUS`).test(engine),
  'сравнение d<=MARKER_TAP_RADIUS обязано существовать');
// Радиус кучи не может быть меньше 2*MARKER_R, иначе места «в куче» физически
// не перекрываются и понятие кучи теряет смысл.
assert.ok(PILE_R >= 2 * MARKER_R, `MARKER_TAP_RADIUS=${PILE_R} обязан быть >= 2*MARKER_R=${2 * MARKER_R}`);
assert.ok(/pileTapState/.test(engine), 'движок обязан иметь pileTapState для cycle-tap');
assert.ok(/\(pileTapState\.index\+1\)%grouped\.length/.test(engine),
  'cycle-tap обязан переключать индекс по кругу — иначе второе место в куче недостижимо');

// 2b. Невалидные координаты — отдельный класс дефекта, не «INTENTIONAL» и не
// молчание (H1, 2026-12-28). NaN-место обязано быть отчитано по id,
// не образовывать пар и краснеть в --check.
{
  const bad = { places: [
    { id: 'ok', x: 100, y: 100, labelAnchor: 'e' },
    { id: 'broken', x: Number.NaN, y: 100, labelAnchor: 'e' },
    { id: 'broken2', x: 100, y: 'сто' },
  ] };
  assert.deepEqual(invalidCoordinates(bad), ['broken', 'broken2'],
    'места с невалидными координатами обязаны быть отчитаны');
  assert.equal(auditPiles(bad, 'fixture').length, 0,
    'невалидные места не должны образовывать пары и не должны проходить как INTENTIONAL');
}

// 2. Классификация на синтетике (положительный и отрицательный контроль).
const pair = (a, b) => ({ places: [{ id: 'a', x: 100, y: 100, ...a }, { id: 'b', x: 101, y: 100, ...b }] });
const unintentional = auditPiles(pair({ labelAnchor: 'nw', leader: { dx: -8, dy: -8 } },
  { labelAnchor: 'nw', leader: { dx: -8, dy: -8 } }), 'fixture');
assert.equal(unintentional.length, 1);
assert.equal(unintentional[0].verdict, 'UNINTENTIONAL',
  'одинаковые anchor+leader обязаны давать UNINTENTIONAL — иначе подписи наложатся');

assert.equal(auditPiles(pair({ labelAnchor: 'nw', leader: { dx: -8, dy: -8 } },
  { labelAnchor: 'se', leader: { dx: 8, dy: 8 } }), 'fixture')[0].verdict, 'INTENTIONAL',
  'разные anchor обязаны давать INTENTIONAL');

assert.equal(auditPiles(pair({ labelAnchor: 'nw', leader: { dx: -8, dy: -8 } },
  { labelAnchor: 'nw', leader: { dx: 8, dy: 8 } }), 'fixture')[0].verdict, 'INTENTIONAL',
  'разный leader обязан давать INTENTIONAL');

assert.equal(auditPiles(pair({}, {}), 'fixture')[0].verdict, 'UNINTENTIONAL',
  'два голых места в одной точке обязаны давать UNINTENTIONAL');

// Косвенное правило («совпал anchor|leader|side») пропускало этот случай:
// якоря РАЗНЫЕ (n и ne), но плашка шире смещения якоря, и подписи реально
// пересекаются на 10x10. Геометрическое правило его ловит — это и есть причина
// отказа от slug-эвристики.
{
  const nne = { meta: { canvas: { w: 400, h: 300 } }, places: [
    { id: 'a', name: 'Альфа', x: 100, y: 100, labelAnchor: 'n' },
    { id: 'b', name: 'Бета', x: 101, y: 100, labelAnchor: 'ne' },
  ] };
  const r = auditPiles(nne, 'fixture')[0];
  assert.equal(r.verdict, 'UNINTENTIONAL',
    'разные, но соседние якоря (n/ne) обязаны ловиться: плашка шире смещения якоря');
  assert.ok(r.overlap, 'у неосознанной кучи обязан быть измеренный прямоугольник перекрытия');
}

// И наоборот: e/w при той же тесноте подписи не пересекают — INTENTIONAL.
{
  const ew = { meta: { canvas: { w: 400, h: 300 } }, places: [
    { id: 'a', name: 'Альфа', x: 100, y: 100, labelAnchor: 'e' },
    { id: 'b', name: 'Бета', x: 101, y: 100, labelAnchor: 'w' },
  ] };
  assert.equal(auditPiles(ew, 'fixture')[0].verdict, 'INTENTIONAL',
    'e/w разводят подписи по разные стороны — это осознанная декластеризация');
}

// 3. Граница обоих аудитов зависит от одной модели, а не от литерала 16.
for (const [distance, expected] of [[2 * MARKER_R - 0.1, 1], [2 * MARKER_R, 0], [2 * MARKER_R + 0.1, 0]]) {
  const route = { places: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: distance, y: 0 }] };
  assert.equal(auditGeometry(route, 'boundary').markerPairs.length, expected,
    `геометрический аудит: расстояние ${distance}, радиус ${MARKER_R}`);
  assert.equal(auditPiles(route, 'boundary').length, expected,
    `аудит куч: расстояние ${distance}, радиус ${MARKER_R}`);
}

// 4 + 5. Паритет с аудитом и живая проверка по всем картам.
const KARTY = path.join(ROOT, 'karty');
const slugs = fs.readdirSync(KARTY)
  .filter((d) => !d.startsWith('_') && fs.existsSync(path.join(KARTY, d, 'route.json')))
  .sort();

let auditPairs = 0;
let pilePairs = 0;
const unintentionalReal = [];
for (const slug of slugs) {
  const route = JSON.parse(fs.readFileSync(path.join(KARTY, slug, 'route.json'), 'utf8'));
  auditPairs += auditGeometry(route, slug).markerPairs.length;
  const piles = auditPiles(route, slug);
  pilePairs += piles.length;
  for (const p of piles) if (p.verdict === 'UNINTENTIONAL') unintentionalReal.push(`${slug}:${p.places.join('×')}`);
}

assert.ok(auditPairs > 0, 'аудит обязан находить пары — иначе проверка вырождена');
assert.equal(pilePairs, auditPairs,
  `паритет гранулярности: pile-audit ${pilePairs} пар против label-audit ${auditPairs}`);
assert.deepEqual(unintentionalReal, [],
  `неосознанные кучи в репозитории: ${unintentionalReal.slice(0, 5).join('; ')}`);

console.log('✅ ATLAS MARKER PILE CONTRACT: PASS');
console.log(`   пар проверено: ${pilePairs}; все INTENTIONAL (прямоугольники подписей не пересекаются)`);
console.log(`   движок: resolveTapTarget:${pileFnLine} + pileTapState cycle-tap, MARKER_TAP_RADIUS=${PILE_R}`);
