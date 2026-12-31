#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decide, herm, homeOnly, matches, runtime } from './interactive-audit-scope.mjs';

const browser = fs.readFileSync('scripts/public-surface-cross-browser-matrix.mjs', 'utf8');
assert.match(browser, /interaction:\$\{name\}:preflight-clean/);
assert.match(browser, /interaction:\$\{name\}:closes/);
assert.match(browser, /\.mso-backdrop/);
assert.match(browser, /page\.reload\(\{ waitUntil: 'domcontentloaded' \}\)/);
assert.doesNotMatch(browser, /force:\s*true/);

const print = fs.readFileSync('scripts/print-pagination-contract.mjs', 'utf8');
assert.match(print, /image\.loading = 'eager'/);
assert.match(print, /image\.decode\(\)/);
assert.match(print, /PRINT IMAGE READINESS failed/);
assert.match(print, /naturalWidth === 0/);

// Both filters must reach every audit, including changes to the probes themselves.
const workflow = fs.readFileSync('.github/workflows/interactive-audit.yml', 'utf8');
const filters = [...workflow.matchAll(/^    paths:\r?\n((?:      - '[^'\n]+'\r?\n)+)/gm)];
assert.equal(filters.length, 2, 'expected PR and push paths');
const all = [...new Set([...runtime, ...homeOnly, ...herm])];
const triggers = all.filter(p => !matches(all.filter(other => other !== p), p)).sort();
for (const [, block] of filters) {
  const paths = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(paths.sort(), triggers, 'interactive triggers must agree with job scopes');
}
for (const [id, scope] of [['herm-scope', 'herm'], ['audit-scope', 'runtime']]) {
  const step = workflow.split('id: ' + id)[1]?.split('\n      - name:')[0];
  assert.ok(step?.includes('run: node scripts/interactive-audit-scope.mjs ' + scope));
}
const runner = fs.readFileSync('scripts/interactive-audit-runner.js', 'utf8');
const probes = [...runner.matchAll(/path\.join\(__dirname, ['"]([^'"]+)['"]\)/g)];
assert.ok(probes.length, 'no runtime probes detected');
for (const [, file] of probes) assert.ok(matches(runtime, 'scripts/' + file), 'uncovered probe ' + file);
assert.ok(matches(runtime, 'research/reader-w57-pilot/preview.py'));
assert.ok(matches(herm, 'src/lib/asset-version.js'));
assert.ok(!matches(herm, 'src/lib/asset-version.js.bak'));
assert.ok(!matches(runtime, 'src/styles-old/foo.css'));
for (const file of homeOnly) assert.ok(!matches(runtime, file) && !matches(herm, file));
for (const paths of [herm, runtime]) {
  for (const EVENT_NAME of ['schedule', 'workflow_dispatch']) assert.ok(decide(paths, { EVENT_NAME }).run);
  const push = { EVENT_NAME: 'push', HEAD_SHA: '1'.repeat(40) };
  assert.ok(decide(paths, { ...push, BEFORE_SHA: '0'.repeat(40) }).run);
  assert.throws(() => decide(paths, push), /full before/);
  assert.throws(() => decide(paths, { EVENT_NAME: 'pull_request' }), /SHA/);
  assert.throws(() => decide(paths, { ...push, BEFORE_SHA: '2'.repeat(40) }), /locally available commit/);
}
console.log('CI BROWSER/PRINT STABILITY CONTRACT: PASS (' + probes.length + ' runtime probes)');
