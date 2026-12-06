#!/usr/bin/env node
/**
 * Isolated negative/positive verification for the runtime cross-type guard.
 *
 * It does not modify repository sources. It copies the current adapter into a
 * temporary directory and applies the candidate patch preserved next to this
 * script. The old adapter must materialize the known conflict; the patched
 * adapter must reject it and accept a conflict-free control projection.
 *
 * Run from repository root:
 *   node docs/reviews/super-max-grandmaster/2026-12-06/evidence/a380967a/e5-runtime-adapter-guard.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../../');
const evidence = path.dirname(fileURLToPath(import.meta.url));
const projectionDir = path.join(repo, 'data/genealogy/v2/publishable');
const projection = {
  persons: JSON.parse(fs.readFileSync(path.join(projectionDir, 'persons.json'), 'utf8')),
  relations: JSON.parse(fs.readFileSync(path.join(projectionDir, 'relations.json'), 'utf8')),
};
const pairKey = (from, to) => [from, to].sort().join('|');
const parentPairs = new Set(projection.relations
  .filter(relation => relation.kind === 'parent')
  .map(relation => pairKey(relation.from, relation.to)));
const conflicts = projection.relations.filter(relation =>
  relation.kind === 'spouse' && parentPairs.has(pairKey(relation.from, relation.to)));
assert(conflicts.some(relation => pairKey(relation.from, relation.to) ===
  pairKey('rahab--jos-2-1', 'salmon--rut-4-20')),
'Negative fixture must include the published Rahab/Salmon parent+spouse conflict');

const currentAdapterUrl = pathToFileURL(path.join(repo, 'src/components/genealogy/publishableAdapter.mjs'));
const currentAdapter = await import(currentAdapterUrl.href + `?e5=${Date.now()}`);
const oldRuntime = currentAdapter.adaptPublishableGenealogy(projection);
const oldSalmon = oldRuntime.find(person => person.id === 'salmon');
assert.equal(oldSalmon?.mother, 'rahab', 'Unpatched adapter must expose mother edge');
assert(oldSalmon?.spouse.includes('rahab'), 'Unpatched adapter must expose spouse edge');
console.log('OLD ADAPTER / NEGATIVE: reproduced Rahab as Salmon mother and spouse.');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-runtime-adapter-e5-'));
try {
  const tempAdapter = path.join(temp, 'src/components/genealogy/publishableAdapter.mjs');
  fs.mkdirSync(path.dirname(tempAdapter), { recursive: true });
  fs.copyFileSync(path.join(repo, 'src/components/genealogy/publishableAdapter.mjs'), tempAdapter);
  const patchPath = path.join(evidence, 'fix-a-runtime-cross-type.patch');
  execFileSync('git', ['apply', patchPath], { cwd: temp, stdio: 'pipe' });
  const patched = await import(pathToFileURL(tempAdapter).href + `?e5=${Date.now()}`);

  assert.throws(
    () => patched.adaptPublishableGenealogy(projection),
    /relation type conflict.*parent and spouse/i,
    'Patched adapter must reject the real contradictory published projection',
  );
  console.log('PATCHED ADAPTER / NEGATIVE: rejected real parent+spouse conflict.');

  const cleanProjection = structuredClone(projection);
  cleanProjection.relations = cleanProjection.relations.filter(relation =>
    !(relation.kind === 'parent' && pairKey(relation.from, relation.to) ===
      pairKey('rahab--jos-2-1', 'salmon--rut-4-20')));
  const adapted = patched.adaptPublishableGenealogy(cleanProjection);
  assert.equal(adapted.length, projection.persons.length,
    'Patched adapter must accept a projection after the conflicting parent assertion is removed');
  assert(adapted.find(person => person.id === 'salmon')?.spouse.includes('rahab'),
    'Positive control must retain the spouse relation');
  console.log(`PATCHED ADAPTER / POSITIVE: accepted conflict-free control (${adapted.length} persons).`);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
