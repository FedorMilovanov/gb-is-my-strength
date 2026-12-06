#!/usr/bin/env node
/**
 * Verify the cross-type runtime guard against the exact active #2447 head.
 *
 * The PR touches publishableAdapter.mjs, so the earlier base patch does not
 * apply verbatim. This test pins #2447's source and projection by commit SHA,
 * applies fix-b-runtime-cross-type-2447.patch only in a temporary directory,
 * then checks negative and positive controls. No repository product file is
 * modified.
 *
 * Run from repository root after fetching PR 2447's commit:
 *   node docs/reviews/super-max-grandmaster/2026-12-06/evidence/a380967a/e6-runtime-adapter-pr2447.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../../');
const evidence = path.dirname(fileURLToPath(import.meta.url));
const anchor = 'd967aeb45113b73d459c226d9a58f8700138e128';
const readAt = (file) => execFileSync('git', ['show', `${anchor}:${file}`], {
  cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
});
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-runtime-pr2447-e6-'));
const adapterRel = 'src/components/genealogy/publishableAdapter.mjs';
const adapterPath = path.join(temp, adapterRel);
try {
  fs.mkdirSync(path.dirname(adapterPath), { recursive: true });
  fs.writeFileSync(adapterPath, readAt(adapterRel));
  const dataDir = path.join(temp, 'data/genealogy/v2/publishable');
  fs.mkdirSync(dataDir, { recursive: true });
  for (const file of ['persons.json', 'relations.json']) {
    fs.writeFileSync(path.join(dataDir, file), readAt(`data/genealogy/v2/publishable/${file}`));
  }
  const projection = {
    persons: JSON.parse(fs.readFileSync(path.join(dataDir, 'persons.json'), 'utf8')),
    relations: JSON.parse(fs.readFileSync(path.join(dataDir, 'relations.json'), 'utf8')),
  };
  const pairKey = (a, b) => [a, b].sort().join('|');
  const parents = new Set(projection.relations.filter(r => r.kind === 'parent')
    .map(r => pairKey(r.from, r.to)));
  assert(projection.relations.some(r => r.kind === 'spouse' &&
    parents.has(pairKey(r.from, r.to)) &&
    pairKey(r.from, r.to) === pairKey('rahab--jos-2-1', 'salmon--rut-4-20')),
  'Pinned #2447 projection must retain the known negative fixture');

  const old = await import(pathToFileURL(adapterPath).href + `?old=${Date.now()}`);
  const oldRuntime = old.adaptPublishableGenealogy(projection);
  const salmon = oldRuntime.find(person => person.id === 'salmon');
  assert.equal(salmon?.mother, 'rahab');
  assert(salmon?.spouse.includes('rahab'));
  console.log(`#2447 ${anchor}: OLD ADAPTER NEGATIVE reproduced.`);

  execFileSync('patch', ['-p1', '-i', path.join(evidence, 'fix-b-runtime-cross-type-2447.patch')], {
    cwd: temp, stdio: 'pipe',
  });
  const patched = await import(pathToFileURL(adapterPath).href + `?patched=${Date.now()}`);
  assert.throws(() => patched.adaptPublishableGenealogy(projection),
    /relation type conflict.*parent and spouse/i);
  console.log('PATCHED #2447 ADAPTER NEGATIVE: rejected the published contradictory pair.');

  const clean = structuredClone(projection);
  clean.relations = clean.relations.filter(r => !(r.kind === 'parent' &&
    pairKey(r.from, r.to) === pairKey('rahab--jos-2-1', 'salmon--rut-4-20')));
  const result = patched.adaptPublishableGenealogy(clean);
  assert.equal(result.length, projection.persons.length);
  assert(result.find(person => person.id === 'salmon')?.spouse.includes('rahab'));
  console.log(`PATCHED #2447 ADAPTER POSITIVE: accepted clean control (${result.length} persons).`);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
