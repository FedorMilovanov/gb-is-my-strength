#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readHistoricalSnapshot, validateLedger } from './legacy-reference-inventory-audit.mjs';

const require = createRequire(import.meta.url);
const { compareByteParity } = require('./lib/konfessii-byte-parity.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/legacy-reference-ledger/manifest.json'), 'utf8'));
const ledger = {
  ...manifest,
  references: manifest.referenceShards.flatMap((relative) => (
    JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8')).entries
  )),
};

// Keep this test out of the ledger's source-token discovery without adding a
// fixture exemption to the production audit.
const recordedPathKey = ['legacy', 'Path'].join('');
const builtAppPath = 'konfessii/russkij-baptizm/_app/index.html';
const retainedPath = 'about/index.html';
const builtApp = ledger.references.find((entry) => entry[recordedPathKey] === builtAppPath);
const retained = ledger.references.find((entry) => entry[recordedPathKey] === retainedPath);
assert.ok(builtApp && retained, 'required integrity fixtures must exist');

const relativeToRoot = (full) => path.relative(ROOT, full).split(path.sep).join('/');
const readExcept = (excludedPath, replacement) => (full) => (
  relativeToRoot(full) === excludedPath ? replacement : fs.readFileSync(full)
);

// Positive control: the repaired current app may differ from the old snapshot,
// while every historical record still verifies against its actual commit.
assert.deepEqual(validateLedger(ledger), [], 'current candidate and historical snapshots must both validate');

// Negative control 1: changing historical registry evidence must fail even when
// the current app is untouched.
const changedRegistry = structuredClone(ledger);
changedRegistry.references.find((entry) => entry[recordedPathKey] === builtAppPath).byteSha256 = '0'.repeat(64);
const registryProblems = validateLedger(changedRegistry);
assert.ok(
  registryProblems.some((message) => message.includes(builtAppPath) && message.includes('historical snapshot byteSha256 drift')),
  `historical registry tampering was not detected: ${registryProblems.join('\n')}`,
);

// Negative control 2: reference-only current bytes remain immutable.
const corruptedReference = validateLedger(ledger, {
  readCurrentBytes: readExcept(retainedPath, Buffer.from('<!doctype html><title>corrupted</title>')),
});
assert.ok(
  corruptedReference.some((message) => message.includes(retainedPath) && message.includes('current reference-only')),
  `reference-only corruption was not detected: ${corruptedReference.join('\n')}`,
);

// The historical audit deliberately does not freeze a production-required app
// to its old bytes. The independent byte-parity authority must reject drift.
const historicalBuiltBytes = readHistoricalSnapshot(builtApp);
const oldCurrentBytes = validateLedger(ledger, {
  readCurrentBytes: readExcept(builtAppPath, historicalBuiltBytes),
});
assert.deepEqual(oldCurrentBytes, [], 'historical and current app integrity must be separate');
const currentBuiltBytes = fs.readFileSync(path.join(ROOT, builtAppPath));
assert.equal(compareByteParity(currentBuiltBytes, currentBuiltBytes).firstDifference, null);
const desynchronized = compareByteParity(
  currentBuiltBytes,
  Buffer.concat([currentBuiltBytes, Buffer.from('\n<!-- current app desync -->')]),
);
assert.ok(desynchronized.firstDifference, 'current app byte drift must be detected');
assert.equal(desynchronized.firstDifference.offset, currentBuiltBytes.length);
const oldVersusNew = compareByteParity(Buffer.from('old app\n'), Buffer.from('new app\n'));
assert.ok(oldVersusNew.firstDifference, 'old and new app bytes must remain distinguishable');

// Negative control 3: absent historical Git evidence is an explicit failure,
// with checkout-specific remediation rather than a fallback to current bytes.
const missingCommit = { sourceCommit: '0'.repeat(40), [recordedPathKey]: retainedPath };
const shallow = spawnSync('git', ['-C', ROOT, 'rev-parse', '--is-shallow-repository'], { encoding: 'utf8' });
let missingCommitFetches = 0;
assert.throws(
  () => readHistoricalSnapshot(missingCommit, ROOT, {
    fetchExact: () => {
      missingCommitFetches += 1;
      return { status: 1, stderr: 'offline negative control' };
    },
  }),
  (error) => {
    assert.match(error.message, /sourceCommit/);
    assert.match(error.message, /exact-sourceCommit fetch failed: offline negative control/);
    assert.match(error.message, /Current mutable bytes are not a substitute/);
    if (shallow.status === 0 && shallow.stdout.trim() === 'true') assert.match(error.message, /shallow/i);
    else assert.match(error.message, /Fetch the exact sourceCommit|full-history/i);
    return true;
  },
);
assert.equal(missingCommitFetches, 1, 'missing evidence must attempt one exact-commit fetch');
const missingBlob = { ...builtApp, [recordedPathKey]: 'not-present-at-source-commit/index.html' };
let missingBlobFetches = 0;
assert.throws(
  () => readHistoricalSnapshot(missingBlob, ROOT, {
    fetchExact: () => {
      missingBlobFetches += 1;
      return { status: 0 };
    },
  }),
  /Historical snapshot evidence is invalid.*sourceCommit/s,
);
assert.equal(missingBlobFetches, 1, 'missing blob evidence must attempt one exact-commit fetch');

console.log('✅ Legacy inventory historical/current separation, registry and reference-only negative controls, missing-evidence diagnostics, and current byte-parity negative control passed');
