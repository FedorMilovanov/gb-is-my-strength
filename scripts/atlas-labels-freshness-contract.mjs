#!/usr/bin/env node
/** Изолированные позитивный и негативные контроли проверки свежести labels-levant. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-label-freshness-contract-'));
const run = (file) => spawnSync(process.execPath, [path.join(temp, 'scripts', file)], { encoding: 'utf8' });
try {
  fs.mkdirSync(path.join(temp, 'scripts'), { recursive: true });
  fs.cpSync(path.join(root, 'data', 'atlas'), path.join(temp, 'data', 'atlas'), { recursive: true });
  for (const name of ['atlas-labels.js', 'atlas-labels-freshness-check.mjs']) {
    fs.copyFileSync(path.join(root, 'scripts', name), path.join(temp, 'scripts', name));
  }
  const generated = path.join(temp, 'data/atlas/generated/labels-levant.json');
  const gen = run('atlas-labels.js');
  assert.equal(gen.status, 0, `генерация фикстуры должна пройти: ${gen.stderr}`);
  const baseline = fs.readFileSync(generated);
  const good = run('atlas-labels-freshness-check.mjs');
  assert.equal(good.status, 0, `свежая производная должна проходить: ${good.stderr}`);
  assert.deepEqual(fs.readFileSync(generated), baseline, 'проверка не должна менять производную');

  const stale = JSON.parse(baseline);
  stale.labels[0].x += 1;
  fs.writeFileSync(generated, JSON.stringify(stale, null, 2) + '\n');
  const staleBytes = fs.readFileSync(generated);
  const badProjection = run('atlas-labels-freshness-check.mjs');
  assert.equal(badProjection.status, 1, 'изменённая производная должна блокироваться');
  assert.deepEqual(fs.readFileSync(generated), staleBytes, 'проверка не должна исправлять производную');

  fs.writeFileSync(generated, baseline);
  const source = path.join(temp, 'data/atlas/places/sodom.json');
  const sodom = JSON.parse(fs.readFileSync(source, 'utf8'));
  sodom.placements.levant.x += 1;
  fs.writeFileSync(source, JSON.stringify(sodom, null, 2) + '\n');
  const badSource = run('atlas-labels-freshness-check.mjs');
  assert.equal(badSource.status, 1, 'изменённый источник должен сделать прежнюю производную устаревшей');
  assert.deepEqual(fs.readFileSync(generated), baseline, 'проверка не должна перезаписывать производную');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('✅ ATLAS LABELS FRESHNESS CONTRACT: свежая производная проходит; устаревшая и изменённый источник блокируются; исходные файлы не меняются');
