#!/usr/bin/env node
/**
 * atlas-inventory-write-guard-contract.mjs — эталон контент-паритета нельзя
 * перезаписать случайной командой.
 *
 * ЧТО БЫЛО СЛОМАНО. `scripts/atlas-inventory.js` без флагов перезаписывал
 * `data/atlas-inventory-baseline.json` текущим состоянием. А `--check` при
 * расхождении советовал ровно это: «обнови базовую линию
 * (node scripts/atlas-inventory.js)». То есть гейт G6 предлагал команду,
 * которая уничтожает его собственное доказательство: после неё база совпадает
 * с реальностью по определению, и `--check` зеленеет навсегда.
 *
 * Наблюдалось экспериментально на чистом дереве: до запуска `--check` красный
 * по двум метрикам `avraam`, после одного запуска без флагов — зелёный.
 *
 * ЧТО ТЕПЕРЬ. Запись требует явного `--write`. Без флагов — только чтение.
 *
 * Запуск: node scripts/atlas-inventory-write-guard-contract.mjs
 * Выход: exit 1 при нарушении.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)));
const SCRIPT = path.join(ROOT, 'scripts', 'atlas-inventory.js');
const source = fs.readFileSync(SCRIPT, 'utf8');

// 1. Статически: запись стоит под WRITE_MODE, а не в общем else.
assert.ok(/const WRITE_MODE = process\.argv\.includes\('--write'\)/.test(source),
  'должен существовать явный флаг --write');
assert.ok(/else if \(WRITE_MODE\) \{/.test(source),
  'запись baseline обязана быть под else-if WRITE_MODE, а не в общем else');

// 2. Подсказка самого гейта обязана указывать на безопасную команду.
const hintLine = source.split('\n').find((l) => l.includes('Если удаление намеренное')) || '';
assert.ok(hintLine.includes('--write'),
  'подсказка --check обязана называть --write, иначе она снова ведёт к стиранию эталона');

// 3. Живьём на копии: запуск без флагов не меняет baseline и не лечит G6.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-guard-'));
try {
  const copy = path.join(tmp, 'repo');
  fs.mkdirSync(path.join(copy, 'data'), { recursive: true });
  fs.mkdirSync(path.join(copy, 'scripts'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'karty'), path.join(copy, 'karty'), { recursive: true });
  fs.copyFileSync(SCRIPT, path.join(copy, 'scripts', 'atlas-inventory.js'));

  const baselinePath = path.join(copy, 'data', 'atlas-inventory-baseline.json');
  // Если база отсутствует, подсказка должна называть команду, которая её создаёт.
  const absent = spawnSync(process.execPath, [path.join(copy, 'scripts', 'atlas-inventory.js'), '--check'],
    { cwd: copy, encoding: 'utf8' });
  assert.equal(absent.status, 1, '--check без эталона обязан завершаться с ошибкой');
  assert.match(absent.stderr, /node scripts\/atlas-inventory\.js --write/,
    'подсказка при отсутствии эталона обязана называть --write');
  assert.equal(fs.existsSync(baselinePath), false, '--check не должен создавать эталон');

  // Нарочно испорченная база: гейт обязан краснеть.
  fs.writeFileSync(baselinePath, JSON.stringify({ maps: [{ slug: 'avraam', counts: { places: 999 } }] }, null, 2));

  const run = (args) => {
    try {
      execFileSync(process.execPath, [path.join(copy, 'scripts', 'atlas-inventory.js'), ...args],
        { cwd: copy, stdio: 'pipe' });
      return 0;
    } catch (e) {
      return e.status ?? 1;
    }
  };

  assert.notEqual(run(['--check']), 0, '--check обязан падать на испорченной базе');

  const beforeRun = fs.readFileSync(baselinePath, 'utf8');
  run([]);
  const afterRun = fs.readFileSync(baselinePath, 'utf8');
  assert.equal(afterRun, beforeRun,
    'запуск без флагов обязан НЕ трогать baseline (иначе G6 лечится сам собой)');

  assert.notEqual(run(['--check']), 0,
    'G6 не должен зеленеть от обычного запуска без флагов');

  // И положительный контроль: --write пишет.
  assert.equal(run(['--write']), 0, '--write обязан завершаться успешно');
  assert.notEqual(fs.readFileSync(baselinePath, 'utf8'), beforeRun,
    '--write обязан перезаписать baseline');
  assert.match(fs.readFileSync(path.join(copy, 'reports', 'atlas-inventory.md'), 'utf8'),
    /Источник: `node scripts\/atlas-inventory\.js --write`/,
    'отчёт обязан указывать команду, которая его создала');
  assert.equal(run(['--check']), 0, 'после --write база совпадает и --check зелёный');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('✅ ATLAS INVENTORY WRITE GUARD CONTRACT: PASS');
console.log('   запись только с --write; прогон без флагов эталон не меняет');
console.log('   и не может «вылечить» красный G6');
