#!/usr/bin/env node
// Гейт полноты визуальной приёмки (AGENTS.md §4.2).
// Проверяет ЗАПИСЬ: у каждого снимка есть вердикт и наблюдение. Что снимок
// действительно открывали, скрипт доказать не может.
//   node scripts/visual-acceptance-check.mjs --init <dir>   создать/обновить manifest.json
//   node scripts/visual-acceptance-check.mjs <dir>          проверить
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const init = args.includes('--init');
const dir = args.find((a) => !a.startsWith('--'));
if (!dir || !existsSync(dir)) {
  console.error('usage: visual-acceptance-check.mjs [--init] <каталог со снимками>');
  process.exit(2);
}
const manifestPath = path.join(dir, 'manifest.json');
const sha = (file) => createHash('sha256').update(readFileSync(path.join(dir, file))).digest('hex');
const images = readdirSync(dir, { recursive: true })
  .map((f) => f.split(path.sep).join('/'))
  .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
  .sort();
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const old = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { shots: [] };
const byFile = new Map(old.shots.map((s) => [s.file, s]));

if (init) {
  // Переснятый файл (другой sha256) теряет вердикт: его надо открыть заново.
  const shots = images.map((file) => {
    const hash = sha(file);
    const prev = byFile.get(file);
    return prev?.sha256 === hash ? prev : { file, sha256: hash, route: '', viewport: '', state: '', verdict: '', seen: '' };
  });
  writeFileSync(manifestPath, JSON.stringify({ head, shots }, null, 2));
  console.log(`manifest: ${shots.length} снимков`);
  process.exit(0);
}

const errors = [];
const defects = [];
const texts = new Map();
let reviewed = 0;
if (!images.length) errors.push('нет ни одного снимка');
if (old.head !== head) errors.push(`manifest снят для ${old.head || '—'}, а HEAD ${head}: пересними на текущей сборке`);
for (const file of images) {
  const shot = byFile.get(file);
  if (!shot) { errors.push(`${file}: нет записи`); continue; }
  const seen = String(shot.seen || '').trim();
  if (shot.sha256 !== sha(file)) errors.push(`${file}: файл изменился после записи`);
  else if (!['ok', 'intended', 'defect'].includes(shot.verdict) || seen.length < 40) errors.push(`${file}: не просмотрен (verdict + seen от 40 знаков)`);
  else if (texts.has(seen)) errors.push(`${file}: наблюдение скопировано из ${texts.get(seen)}`);
  else {
    texts.set(seen, file);
    reviewed += 1;
    if (!shot.route || !shot.viewport) errors.push(`${file}: не указаны route/viewport`);
    if (shot.verdict === 'defect') defects.push(`${file}: ${seen}`);
  }
}
for (const file of byFile.keys()) if (!images.includes(file)) errors.push(`${file}: запись есть, снимка нет`);

console.log(`Записано наблюдений: ${reviewed} из ${images.length}`);
for (const line of errors) console.error(`✗ ${line}`);
for (const line of defects) console.error(`ДЕФЕКТ ${line}`);
if (errors.length || defects.length) {
  console.error('Приёмка ОТКРЫТА.');
  process.exit(1);
}
console.log('Запись полна, дефектов не отмечено. Нужна ещё независимая приёмка.');
