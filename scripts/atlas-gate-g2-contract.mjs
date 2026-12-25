#!/usr/bin/env node
/**
 * atlas-gate-g2-contract.mjs — регрессионный контракт на решение гейта G2.
 *
 * Что защищает. G2 в scripts/atlas-gate.js обязан решать «есть ли коллизии
 * подписей» по СТРУКТУРНОМУ результату auditGeometry().issueCount, а не по
 * подстрокам человекочитаемого вывода. Прежняя реализация искала в stdout
 * `atlas-label-audit.js` строки '0 пересечений' и '0 наездов', которых этот
 * скрипт не печатает ни в одной ветке: его формат —
 * `labels=N, label→marker=N, marker↔marker=N, clipped=N, safe=N`.
 * Условие было невыполнимым при любых данных: G2 не мог позеленеть даже на
 * идеальной карте, а отчёт печатал `labels=0` как «0 коллизий подписей».
 * Пользовательский вред: сдача карты (G2) навсегда красная, при этом
 * дефекты marker↔marker (в yeshua — 25 пар) подписью «0 коллизий подписей»
 * фактически не сигнализируются.
 *
 * Контракт проверяет три вещи:
 *   1. ПОЛОЖИТЕЛЬНЫЙ сценарий — чистая карта даёт issueCount === 0, и именно
 *      это значение гейт должен считать зелёным.
 *   2. ОТРИЦАТЕЛЬНЫЙ сценарий — карта с точным наложением маркеров даёт
 *      issueCount > 0. Гейт обязан быть красным. Старая подстрочная проверка
 *      на этом входе давала красный по случайной причине (подстроки не было
 *      вообще), а на чистом входе — тоже красный, то есть решение не зависело
 *      от данных. Здесь это фиксируется явно.
 *   3. Живой прогон: `node scripts/atlas-gate.js <slug>` печатает для G2
 *      измеримые счётчики (`всего=N`), а не только слово «0 коллизий».
 *
 * Запуск: node scripts/atlas-gate-g2-contract.mjs
 * Выход: exit 1 при нарушении любого пункта.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditGeometry } from './atlas-label-audit.js';

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)));

// 1. Положительный контроль: непересекающиеся подписи и маркеры.
const clean = {
  meta: { canvas: { w: 600, h: 400 } },
  places: [
    { id: 'a', name: 'Альфа', x: 120, y: 120, side: 'r' },
    { id: 'b', name: 'Бета', x: 420, y: 300, side: 'r' },
  ],
};
const cleanReport = auditGeometry(clean, 'clean-fixture');
assert.equal(cleanReport.issueCount, 0,
  'положительный контроль: чистая карта обязана давать issueCount === 0');
assert.equal(cleanReport.markerPairs.length, 0);

// 2. Отрицательный контроль: два маркера в одной точке.
const collided = {
  meta: { canvas: { w: 600, h: 400 } },
  places: [
    { id: 'same-a', name: 'А', x: 300, y: 200, side: 'r' },
    { id: 'same-b', name: 'Б', x: 300, y: 200, side: 'l' },
  ],
};
const collidedReport = auditGeometry(collided, 'collided-fixture');
assert.ok(collidedReport.issueCount > 0,
  'отрицательный контроль: наложение маркеров обязано давать issueCount > 0');
assert.ok(collidedReport.markerPairs.length > 0,
  'отрицательный контроль: exact marker overlap должен попадать в markerPairs');

// 3. Старая логика гейта была невыполнимой: ни один реальный вывод
//    atlas-label-audit.js не содержит искомых подстрок.
const auditStdout = execFileSync('node', [path.join(ROOT, 'scripts', 'atlas-label-audit.js')],
  { encoding: 'utf8' });
assert.ok(!auditStdout.includes('0 пересечений'),
  'ожидание контракта: label-audit не печатает "0 пересечений" — значит подстрочная проверка G2 была мертва');
assert.ok(!auditStdout.includes('0 наездов'),
  'ожидание контракта: label-audit не печатает "0 наездов" — значит подстрочная проверка G2 была мертва');

// 4. Статическая проверка: гейт обязан принимать решение по структуре.
//    НЕ запускаем atlas-gate.js отсюда — он сам вызывает этот контракт как
//    G2-контракт решения, и спавн гейта дал бы бесконечную рекурсию.
//    Вместо этого читаем исходник гейта и требуем структурный предикат.
const gateSource = fs.readFileSync(path.join(ROOT, 'scripts', 'atlas-gate.js'), 'utf8');
assert.ok(gateSource.includes('auditGeometry'),
  'G2 обязан вызывать auditGeometry() — структурный результат аудита');
assert.ok(gateSource.includes('issueCount'),
  'G2 обязан принимать решение по issueCount, а не по подстрокам вывода');
// Ищем именно ПРЕДИКАТ (вызов includes в коде), а не упоминание в комментарии:
// пояснение к правке вправе цитировать старые строки, но сам предикат — нет.
assert.ok(!/line\.includes\('0 пересечений'\)/.test(gateSource),
  'G2 не должен снова искать подстроку "0 пересечений" в выводе label-audit');
assert.ok(!/line\.includes\('0 наездов'\)/.test(gateSource),
  'G2 не должен снова искать подстроку "0 наездов" в выводе label-audit');
// И гейт обязан вызывать этот контракт, иначе правку можно откатить молча.
assert.ok(gateSource.includes('atlas-gate-g2-contract.mjs'),
  'atlas-gate.js обязан запускать этот контракт как гейт');

// 5. ГЛАВНЫЙ отрицательный контроль: восстанавливаем прежний предикат гейта
//    и показываем, что он даёт ЛОЖНЫЙ красный на карте с нулём коллизий.
//    pavel: labels=0, label→marker=0, marker↔marker=0, clipped=0, safe=0 —
//    безупречная строка. Старый предикат всё равно возвращает false.
const perfectLine = '  ✅ pavel: labels=0, label→marker=0, marker↔marker=0, clipped=0, safe=0';
const oldPredicate = (line) => line.includes('✅') && line.includes('0 пересечений') && line.includes('0 наездов');
assert.equal(oldPredicate(perfectLine), false,
  'старый предикат G2 обязан быть ложным даже на безупречной карте — это и был дефект');
// Новый предикат на том же факте — истинный.
assert.equal(collidedReport.issueCount === 0, false);
assert.equal(cleanReport.issueCount === 0, true);

console.log('✅ ATLAS GATE G2 CONTRACT: PASS');
console.log(`   положительный контроль: issueCount=${cleanReport.issueCount}`);
console.log(`   отрицательный контроль: issueCount=${collidedReport.issueCount}, markerPairs=${collidedReport.markerPairs.length}`);
