#!/usr/bin/env node
/**
 * map-capabilities-entry-contract-test.js — порядок вывода мета-входа map-capabilities-contract-test.js.
 *
 * Доказанный дефект (A08): PASS-строка «MAP CAPABILITIES CONTRACT: PASS» печаталась
 * ДО запуска семи под-сьютов (require(...).run...()), поэтому на сломанных данных
 * CI-лог содержал ложный PASS при exit=1 (свидетель: запуск на main без A08-фиксов).
 *
 * Контракт: индекс PASS-строки в источнике должен быть ПОЗЖЕ последнего вызова
 * под-сьюта — мета-PASS заявляет об общем результате только после всех сьютов.
 *
 * Usage: node scripts/map-capabilities-entry-contract-test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'scripts', 'map-capabilities-contract-test.js'), 'utf8');

let passed = 0;
let failed = 0;

function check(desc, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${desc}`);
  } catch (e) {
    failed += 1;
    console.log(`  FAIL  ${desc}`);
    console.log(`        ${e.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

console.log('map capabilities entry order contract');

check('PASS-строка стоит после всех под-сьютов (не раньше)', () => {
  const passIdx = SRC.indexOf('MAP CAPABILITIES CONTRACT: PASS');
  assert(passIdx !== -1, 'PASS marker missing');
  const callMatches = [...SRC.matchAll(/require\('\.\/map-[^']+contract-test\.js'\)\.run[A-Za-z]+\(\);/g)];
  assert(callMatches.length >= 7, `expected >=7 sub-suite calls, found ${callMatches.length}`);
  const lastCall = callMatches[callMatches.length - 1];
  assert(
    passIdx > lastCall.index,
    `PASS marker at ${passIdx} must come AFTER last sub-suite call at ${lastCall.index}`,
  );
});

check('каждый под-сьют вызван ровно один раз', () => {
  const names = [...SRC.matchAll(/require\('\.\/(map-[^']+)' \)/g)];
  void names;
  const calls = [...SRC.matchAll(/require\('\.\/map-[^']+contract-test\.js'\)\.run[A-Za-z]+\(\);/g)].map((m) => m[0]);
  const uniq = new Set(calls);
  assert(uniq.size === calls.length, `duplicate sub-suite calls: ${calls.length - uniq.size}`);
});

console.log(`\npassed=${passed} failed=${failed}`);
if (failed > 0) process.exit(1);
console.log('capabilities entry order: GREEN (мета-PASS только после всех сьютов)');
