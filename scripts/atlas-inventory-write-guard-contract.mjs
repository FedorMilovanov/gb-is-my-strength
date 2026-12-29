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

// 1. Статически: свойство, а не форма записи. Раньше здесь требовался литерал
// `else if (WRITE_MODE) {`, но скрипт использует ранний выход
// `if (WRITE_MODE) { ... return; }` (2026-12-28: контракт краснел при рабочем
// инварианте — ложный FAIL). Форма может меняться; инвариант — нет:
// единственная запись эталона обязана стоять ПОД `if (WRITE_MODE)`.
assert.ok(/const WRITE_MODE = process\.argv\.includes\('--write'\)/.test(source),
  'должен существовать явный флаг --write');
// Единственная запись эталона — writeFileAtomic под `if (WRITE_MODE)`.
// Прямой writeFileSync эталона запрещён (H4 атомарной записи, 2026-12-28):
// упавший процесс не должен оставлять урезанный baseline.
assert.ok(source.includes('const writeFileAtomic'), 'должен существовать атомарный помощник записи');
assert.ok(/fs\.renameSync\(tmp, file\)/.test(source), 'атомарная запись обязана идти через rename в той же директории');
assert.equal((source.match(/writeFileSync\(REPORT_JSON/g) || []).length, 0,
  'прямая запись эталона запрещена — только writeFileAtomic');
const writeSite = source.indexOf('writeFileAtomic(REPORT_JSON');
assert.notEqual(writeSite, -1, 'запись baseline обязана существовать под явным флагом --write');
assert.notEqual(source.lastIndexOf('if (WRITE_MODE) {', writeSite), -1,
  'единственная запись baseline обязана стоять под if (WRITE_MODE), а не в общем потоке');
assert.equal(source.split('writeFileAtomic(REPORT_JSON').length - 1, 1,
  'вызовов записи baseline должно быть ровно один — под WRITE_MODE');
assert.ok(/режим: read-only/.test(source), 'read-only путь должен существовать в скрипте');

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
  // Эталон сейчас НАМЕРЕННО испорчен (999): read-only режим не имеет права его
  // «лечить». Значит запуск без флагов обязан краснеть, как и --check,
  // и при этом не менять байты эталона.
  assert.notEqual(run([]), 0, 'режим только чтения не должен «лечить» красный G6');
  const afterRun = fs.readFileSync(baselinePath, 'utf8');
  assert.equal(afterRun, beforeRun,
    'запуск без флагов обязан НЕ трогать baseline (иначе G6 лечится сам собой)');

  assert.notEqual(run(['--check']), 0,
    'G6 не должен зеленеть от обычного запуска без флагов');

  // Ошибка целостности должна остановить --write до изменения обоих файлов.
  const routePath = path.join(copy, 'karty', 'avraam', 'route.json');
  const originalRoute = fs.readFileSync(routePath, 'utf8');
  const invalidRoute = JSON.parse(originalRoute);
  invalidRoute.places[1].id = invalidRoute.places[0].id;
  fs.writeFileSync(routePath, JSON.stringify(invalidRoute));
  const reportPath = path.join(copy, 'reports', 'atlas-inventory.md');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  const reportSentinel = 'предыдущий отчёт\n';
  fs.writeFileSync(reportPath, reportSentinel);
  const invalidWrite = spawnSync(process.execPath, [path.join(copy, 'scripts', 'atlas-inventory.js'), '--write'],
    { cwd: copy, encoding: 'utf8' });
  assert.equal(invalidWrite.status, 1, '--write с невалидными данными обязан завершаться ошибкой');
  assert.match(invalidWrite.stderr, /duplicate place id/, 'должна сообщаться конкретная ошибка целостности');
  assert.equal(fs.readFileSync(baselinePath, 'utf8'), beforeRun,
    'невалидный --write не должен изменять baseline');
  assert.equal(fs.readFileSync(reportPath, 'utf8'), reportSentinel,
    'невалидный --write не должен изменять отчёт');
  fs.rmSync(baselinePath);
  fs.rmSync(reportPath);
  assert.equal(run(['--write']), 1, 'невалидный --write без эталона тоже обязан падать');
  assert.equal(fs.existsSync(baselinePath), false, 'невалидный --write не должен создавать baseline');
  assert.equal(fs.existsSync(reportPath), false, 'невалидный --write не должен создавать отчёт');
  fs.writeFileSync(baselinePath, beforeRun);
  fs.writeFileSync(routePath, originalRoute);

  // И положительный контроль: --write пишет.
  assert.equal(run(['--write']), 0, '--write обязан завершаться успешно');
  assert.notEqual(fs.readFileSync(baselinePath, 'utf8'), beforeRun,
    '--write обязан перезаписать baseline');
  assert.match(fs.readFileSync(path.join(copy, 'reports', 'atlas-inventory.md'), 'utf8'),
    /Источник: `node scripts\/atlas-inventory\.js --write`/,
    'отчёт обязан указывать команду, которая его создала');
  assert.equal(run(['--check']), 0, 'после --write база совпадает и --check зелёный');

  // Новая карта допустима политикой G6, но её нельзя выдавать за проверенную.
  const fullBaseline = fs.readFileSync(baselinePath, 'utf8');
  const incompleteBaseline = JSON.parse(fullBaseline);
  const fullCount = incompleteBaseline.maps.length;
  assert.ok(incompleteBaseline.maps.some((m) => m.slug === 'nachalo'), 'в фикстуре нужна карта nachalo');
  incompleteBaseline.maps = incompleteBaseline.maps.filter((m) => m.slug !== 'nachalo');
  fs.writeFileSync(baselinePath, JSON.stringify(incompleteBaseline));
  const partial = spawnSync(process.execPath, [path.join(copy, 'scripts', 'atlas-inventory.js'), '--check'],
    { cwd: copy, encoding: 'utf8' });
  assert.equal(partial.status, 0, 'новая карта не должна нарушать существующую политику гейта');
  assert.ok(partial.stdout.includes(`${fullCount - 1}/${fullCount}`), 'охват должен считать только карты с эталоном');
  assert.match(partial.stdout, /без эталона: nachalo/, 'непроверенная карта должна быть названа');
  const failingBaseline = JSON.parse(JSON.stringify(incompleteBaseline));
  failingBaseline.maps.find((m) => m.slug === 'avraam').counts.places = 999;
  fs.writeFileSync(baselinePath, JSON.stringify(failingBaseline));
  const partialFailure = spawnSync(process.execPath, [path.join(copy, 'scripts', 'atlas-inventory.js'), '--check'],
    { cwd: copy, encoding: 'utf8' });
  assert.equal(partialFailure.status, 1, 'реальное уменьшение должно остаться ошибкой');
  assert.match(partialFailure.stderr, /вне сравнения: nachalo/, 'предупреждение нужно и при красном G6');
  fs.writeFileSync(baselinePath, JSON.stringify(incompleteBaseline));

  // При добавлении той же карты в эталон удаление содержания становится видимым.
  const nachaloPath = path.join(copy, 'karty', 'nachalo', 'route.json');
  const nachalo = JSON.parse(fs.readFileSync(nachaloPath, 'utf8'));
  const fields = ['story', 'bible', 'bible_extra', 'arch', 'dispute', 'he', 'he_deep', 'kick', 'tr'];
  let removed = false;
  for (const place of nachalo.places) {
    for (const field of fields) {
      if (typeof place[field] === 'string' && place[field].length) {
        place[field] = '';
        removed = true;
        break;
      }
    }
    if (removed) break;
  }
  assert.ok(removed, 'в фикстуре должен быть непустой текст');
  fs.writeFileSync(nachaloPath, JSON.stringify(nachalo));
  assert.equal(run(['--check']), 0, 'неучтённая карта по-прежнему вне сравнения');
  fs.writeFileSync(baselinePath, fullBaseline);
  const covered = spawnSync(process.execPath, [path.join(copy, 'scripts', 'atlas-inventory.js'), '--check'],
    { cwd: copy, encoding: 'utf8' });
  assert.equal(covered.status, 1, 'с эталоном уменьшение содержания должно обнаруживаться');
  assert.match(covered.stderr, /nachalo: content_chars уменьшился/);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('✅ ATLAS INVENTORY WRITE GUARD CONTRACT: PASS');
console.log('   запись только с --write; прогон без флагов эталон не меняет');
console.log('   и не может «вылечить» красный G6');
