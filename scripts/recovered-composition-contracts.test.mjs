import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function fixture(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-composition-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of files) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(path.join(root, file), target, { recursive: true });
  }
  return {
    run(script) {
      const result = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8', timeout: 10_000 });
      if (result.error) throw result.error;
      assert.equal(result.signal, null);
      return { status: result.status, output: result.stdout + result.stderr };
    },
    mutate(file, from, to) {
      const target = path.join(dir, file);
      const before = fs.readFileSync(target, 'utf8');
      const after = before.replace(from, to);
      assert.notEqual(after, before, `mutation must change ${file}`);
      fs.writeFileSync(target, after);
      return () => fs.writeFileSync(target, before);
    },
  };
}

function expectFailure(result, diagnostic) {
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, diagnostic);
}

test('MapEngine rejects a stale patch and an incorrect release line', (t) => {
  const script = 'scripts/map-engine-version-sync-contract.mjs';
  const engine = 'karty/_engine/map-engine.js';
  const consumer = 'scripts/map-archaeology-projection-contract-test.mjs';
  const box = fixture(t, [script, engine, consumer,
    'scripts/map-capabilities-contract-test.js', 'scripts/map-layers-theme-regression-test.js',
    'scripts/map-authored-paths-browser-test.js', 'scripts/avraam-map-audit.js',
    '.github/workflows/map-keyboard-contract.yml']);
  const baseline = box.run(script);
  assert.equal(baseline.status, 0, baseline.output);
  const { 1: major, 2: minor, 3: patch } = fs.readFileSync(path.join(root, engine), 'utf8')
    .match(/version:'(\d+)\.(\d+)\.(\d+)',buildDate:/);
  const stale = `${major}.${minor}.${Number(patch) + 1}`;
  const undo = box.mutate(consumer, `'${major}.${minor}.${patch}'`, `'${stale}'`);
  expectFailure(box.run(script), /map-archaeology-projection-contract-test\.mjs: pins engine/);
  undo();
  box.mutate(engine, /map-engine\.js v\d+\.\d+(?:\.\d+)?/, `map-engine.js v${major}.${Number(minor) + 1}`);
  expectFailure(box.run(script), /engine self-declarations disagree/);
});

test('genealogy requires the owning count and the reviewed maternal role', (t) => {
  const script = 'scripts/genealogy-g01-g02-composition-contract.mjs';
  const owner = 'scripts/genealogy-publishable-runtime-contract.mjs';
  const adapter = 'src/components/genealogy/publishableAdapter.mjs';
  const box = fixture(t, [script, owner, 'src/components/genealogy', 'data/genealogy/v2/publishable']);
  const baseline = box.run(script);
  assert.equal(baseline.status, 0, baseline.output);
  const undo = box.mutate(owner, /Runtime must materialize exactly/, 'Runtime expects exactly');
  expectFailure(box.run(script), /Expected exactly one parent-link count assertion/);
  undo();
  box.mutate(adapter, /^  return adapted;$/m, `  const cain = adapted.find(p => p.id === 'cain');
  cain.father = cain.mother;
  cain.mother = null;
  return adapted;`);
  expectFailure(box.run(script), /Reviewed maternal link not materialized: .*cain/);
});
