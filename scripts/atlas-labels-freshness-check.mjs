#!/usr/bin/env node
/**
 * Проверка свежести labels-levant для прототипа atlas-build-shell-preview.
 * Генератор работает только во временной копии; файлы репозитория не меняются.
 * Это сравнение производной, а не проверка визуального качества или production.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-label-freshness-'));
try {
  fs.mkdirSync(path.join(temp, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'data', 'atlas'), { recursive: true });
  for (const dir of ['places', 'routes']) {
    fs.cpSync(path.join(root, 'data', 'atlas', dir), path.join(temp, 'data', 'atlas', dir), { recursive: true });
  }
  fs.copyFileSync(path.join(root, 'scripts', 'atlas-labels.js'), path.join(temp, 'scripts', 'atlas-labels.js'));
  const result = spawnSync(process.execPath, [path.join(temp, 'scripts', 'atlas-labels.js'), '--gate'], { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    console.error(`❌ ATLAS LABELS FRESHNESS: генератор не прошёл (${result.error?.message || `exit ${result.status}`}):\n${result.stderr || result.stdout}`);
    process.exitCode = 1;
  } else {
    const file = path.join('data', 'atlas', 'generated', 'labels-levant.json');
    const actual = fs.readFileSync(path.join(root, file));
    const expected = fs.readFileSync(path.join(temp, file));
    if (!actual.equals(expected)) {
      console.error('❌ ATLAS LABELS FRESHNESS: labels-levant.json отличается от результата генератора для текущих данных. Файл не изменён; согласуйте обновление с владельцем.');
      process.exitCode = 1;
    } else {
      console.log('✅ ATLAS LABELS FRESHNESS: производная совпадает с генератором; визуальное качество не проверялось');
    }
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
