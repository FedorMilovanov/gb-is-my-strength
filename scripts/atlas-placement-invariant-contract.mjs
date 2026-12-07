#!/usr/bin/env node
/**
 * atlas-placement-invariant-contract.mjs — контракт на СМЫСЛ сверки координат.
 *
 * Защищает не числа, а рассуждение, на котором держится
 * `scripts/atlas-placement-consistency.js`. Если конвейер реестра изменят так,
 * что инвариант «single-map placement = копия route» перестанет быть верным,
 * этот контракт обязан упасть — иначе гейт G5a начнёт требовать неверного.
 *
 * Проверяется:
 *   1. Экстрактор действительно копирует координату вербатим
 *      (`x: p.x, y: p.y` в atlas-extract-places.js).
 *   2. Экстрактор действительно берёт ПЕРВОЕ вхождение семейства как placement
 *      (`if (!placements[fam]) placements[fam] = { x: o.x, y: o.y }`).
 *   3. Живая проверка деривации: для каждого single-map места в текущем
 *      репозитории `placements[family]` совпадает с `route.places[].x/y`.
 *      Это ловит дрейф даже если скрипты формально на месте.
 *   4. Мульти-картные места в текущем репозитории не обязаны совпадать со
 *      ВСЕМИ картами, но обязаны совпадать хотя бы с одной — иначе инвариант
 *      «первое вхождение» тоже нарушен.
 *   5. Скрипт сверки существует и имеет режим --check (иначе гейт G5a пуст).
 *   6. Непроверяемые или частично отсутствующие источники не считаются PASS;
 *      изолированные фикстуры проверяют реальные exit-коды CLI.
 *
 * Запуск: node scripts/atlas-placement-invariant-contract.mjs
 * Выход: exit 1 при нарушении любого пункта.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)));
const KARTY = path.join(ROOT, 'karty');
const PLACES = path.join(ROOT, 'data', 'atlas', 'places');

// 1 + 2. Конвейер: экстрактор копирует координату вербатим и фиксирует первое вхождение.
const extract = fs.readFileSync(path.join(ROOT, 'scripts', 'atlas-extract-places.js'), 'utf8');
assert.ok(/x:\s*p\.x,\s*y:\s*p\.y/.test(extract),
  'atlas-extract-places.js обязан копировать route x/y вербатим (x: p.x, y: p.y)');
assert.ok(/if\s*\(!placements\[fam\]\)\s*placements\[fam\]\s*=\s*\{\s*x:\s*o\.x,\s*y:\s*o\.y\s*\}/.test(extract),
  'atlas-extract-places.js обязан брать ПЕРВОЕ вхождение семейства как placement');

// 5. Скрипт сверки на месте и умеет --check.
const consistencyPath = path.join(ROOT, 'scripts', 'atlas-placement-consistency.js');
assert.ok(fs.existsSync(consistencyPath), 'scripts/atlas-placement-consistency.js обязан существовать');
assert.ok(fs.readFileSync(consistencyPath, 'utf8').includes("'--check'"),
  'atlas-placement-consistency.js обязан поддерживать --check для гейта');

// 3 + 4. Живая проверка деривации на реальных данных.
const spaces = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'atlas', 'coordinate-spaces.json'), 'utf8')).spaces;
const familyOf = {};
for (const [fam, sp] of Object.entries(spaces)) for (const slug of sp.maps || []) familyOf[slug] = fam;

const occ = new Map();
for (const slug of fs.readdirSync(KARTY)) {
  if (slug.startsWith('_')) continue;
  const f = path.join(KARTY, slug, 'route.json');
  if (!fs.existsSync(f)) continue;
  for (const p of JSON.parse(fs.readFileSync(f, 'utf8')).places || []) {
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) occ.set(`${slug}:${p.id}`, { x: p.x, y: p.y });
  }
}

let singleMap = 0;
let multiMap = 0;
const hardFailures = [];
const softFailures = [];
const unverifiableFailures = [];

for (const file of fs.readdirSync(PLACES)) {
  if (!file.endsWith('.json') || file.startsWith('_')) continue;
  const place = JSON.parse(fs.readFileSync(path.join(PLACES, file), 'utf8'));
  for (const [fam, placement] of Object.entries(place.placements || {})) {
    const mine = (place.maps || []).filter((m) => familyOf[m.slug] === fam);
    const missing = mine.filter((m) => !occ.has(`${m.slug}:${m.localId}`));
    if (!mine.length || missing.length) {
      unverifiableFailures.push(`${place.id}[${fam}]: ${missing.length ? missing.map((m) => `${m.slug}:${m.localId}`).join(', ') : 'нет карты семейства'}`);
      continue;
    }
    const hits = mine.filter((m) => {
      const o = occ.get(`${m.slug}:${m.localId}`);
      return o.x === placement.x && o.y === placement.y;
    });
    if (mine.length === 1) {
      singleMap++;
      if (!hits.length) hardFailures.push(`${place.id}[${fam}] placement=${placement.x},${placement.y} route=${occ.get(`${mine[0].slug}:${mine[0].localId}`).x},${occ.get(`${mine[0].slug}:${mine[0].localId}`).y}`);
    } else {
      multiMap++;
      if (!hits.length) softFailures.push(`${place.id}[${fam}] не совпал ни с одной из ${mine.length} карт`);
    }
  }
}

assert.deepEqual(unverifiableFailures, [],
  `размещения без проверяемых источников: ${unverifiableFailures.slice(0, 5).join('; ')}`);
assert.ok(singleMap > 0, 'в репозитории должны быть single-map места — иначе проверка вырождена');
assert.deepEqual(hardFailures, [],
  `single-map placement обязан совпадать с route: ${hardFailures.slice(0, 5).join('; ')}`);
assert.deepEqual(softFailures, [],
  `multi-map placement обязан совпасть хотя бы с одной картой: ${softFailures.slice(0, 5).join('; ')}`);

// 6. Проверяем реальное решение CLI на изолированных данных, не только модель.
// Multi-map может совпадать с любой одной картой; если не совпадает ни с одной,
// инвариант нарушен, даже когда различия маршрутов между собой допустимы.
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-placement-contract-'));
try {
  for (const dir of ['scripts', 'data/atlas/places', 'karty/one', 'karty/two']) {
    fs.mkdirSync(path.join(temp, dir), { recursive: true });
  }
  fs.copyFileSync(consistencyPath, path.join(temp, 'scripts', 'atlas-placement-consistency.js'));
  const writeJson = (file, value) => fs.writeFileSync(path.join(temp, file), JSON.stringify(value));
  writeJson('data/atlas/coordinate-spaces.json', { spaces: { family: { maps: ['one', 'two'] } } });
  writeJson('karty/one/route.json', { places: [{ id: 'point', x: 10, y: 20 }] });
  writeJson('karty/two/route.json', { places: [{ id: 'point', x: 30, y: 40 }] });
  const writePlace = (maps, x, y) => writeJson('data/atlas/places/point.json', {
    id: 'point', maps: maps.map((slug) => ({ slug, localId: 'point' })), placements: { family: { x, y } },
  });
  const check = (...args) => spawnSync(process.execPath, [path.join(temp, 'scripts', 'atlas-placement-consistency.js'), ...args], { encoding: 'utf8' });

  writePlace(['one'], 10, 20);
  assert.equal(check('--check').status, 0, 'совпадение single-map должно проходить');
  writePlace(['one'], 11, 20);
  const hard = check('--check');
  assert.equal(hard.status, 1, 'дрейф single-map должен приводить к exit 1');
  assert.match(hard.stdout, /1 HARD/);
  assert.match(hard.stdout, /проверьте входы конвейера/, 'рекомендация должна предупреждать о проверке входов');
  assert.doesNotMatch(hard.stdout, /Починка: node scripts\/atlas-extract-places\.js/, 'нельзя обещать, что слепая пересборка исправит дрейф');

  writePlace(['one', 'two'], 30, 40);
  assert.equal(check('--check').status, 0, 'совпадение со второй картой допустимо, хотя первая отличается');
  writePlace(['one', 'two'], 99, 40);
  const soft = check('--check');
  assert.equal(soft.status, 1, 'multi-map без совпадений должен приводить к exit 1');
  assert.match(soft.stdout, /1 SOFT/);
  assert.doesNotMatch(soft.stdout, /дрейфа нет/, 'ошибочный результат нельзя называть отсутствием дрейфа');
  assert.equal(check().status, 0, 'отчёт без --check остаётся не блокирующим');

  // Отсутствующая координата не может считаться ни проверкой, ни дрейфом.
  writeJson('karty/two/route.json', { places: [{ id: 'point', x: null, y: 40 }] });
  writePlace(['two'], 30, 40);
  const absent = check('--check');
  assert.equal(absent.status, 1, 'полностью непроверяемое размещение не может проходить --check');
  assert.match(absent.stdout, /не проверено/);
  assert.match(absent.stdout, /two:point/);
  assert.doesNotMatch(absent.stdout, /дрейфа нет/);

  writePlace(['one', 'two'], 10, 20);
  const partial = check('--check');
  assert.equal(partial.status, 1, 'отсутствующая координата второй карты должна быть видна');
  assert.match(partial.stdout, /two:point/);
  assert.match(partial.stdout, /0 HARD \+ 0 SOFT/, 'непроверенное значение нельзя объявлять дрейфом');
  assert.equal(check().status, 0, 'неполный отчёт без --check остаётся не блокирующим');

  // Неконечные числа, допускаемые JSON.parse как результат большого экспонента,
  // тоже не являются валидными координатами маршрута.
  fs.writeFileSync(path.join(temp, 'karty/two/route.json'), '{"places":[{"id":"point","x":1e999,"y":40}]}');
  assert.equal(check('--check').status, 1, 'неконечная координата должна блокировать --check');
  writeJson('karty/two/route.json', { places: [{ id: 'point', x: 30, y: 40 }] });
  assert.equal(check('--check').status, 0, 'восстановление координаты должно вернуть зелёный результат');
  writePlace([], 10, 20);
  const noMap = check('--check');
  assert.equal(noMap.status, 1, 'размещение без ссылки на карту не может считаться проверенным');
  assert.match(noMap.stdout, /нет ссылки на карту этого семейства/);
  writeJson('data/atlas/places/point.json', { id: 'point', maps: [], placements: {} });
  const empty = check('--check');
  assert.equal(empty.status, 1, 'пустую выборку нельзя считать успешно проверенной');
  assert.doesNotMatch(empty.stdout, /дрейфа нет/);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

console.log('✅ ATLAS PLACEMENT INVARIANT CONTRACT: PASS');
console.log(`   single-map размещений проверено: ${singleMap} (жёсткий инвариант)`);
console.log(`   multi-map размещений проверено:  ${multiMap} (мягкий инвариант)`);
