#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertGenerationTransition,
  createLiveReader,
  readLiveWorker,
  workerGeneration,
} from './sw-release-generation-preflight.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Keep the source gate executable against an explicit root and reader. This is
// not a second transition policy: the live CLI still uses the same pointer,
// immutable manifest and worker parser as the deploy gate, while deterministic
// tests can supply their own reader without network access.
export async function auditSource({ root = ROOT, read = createLiveReader() } = {}) {
  const bytes = fs.readFileSync(path.join(root, 'sw.js'));
  const baseline = JSON.parse(fs.readFileSync(path.join(root, 'migration/sw-cache-version-baseline.json'), 'utf8'));
  const matrix = JSON.parse(fs.readFileSync(path.join(root, 'data/offline-route-matrix.json'), 'utf8'));
  const sha256 = 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex');
  const next = workerGeneration(bytes, { path: '/sw.js', bytes: bytes.length, sha256 });
  assert.equal(next.version, baseline.currentExpectedCacheVersion, 'CACHE_VERSION must match currentExpectedCacheVersion');
  assert.equal(matrix.cacheVersion, next.version, 'offline matrix cacheVersion must match CACHE_VERSION');

  // Unlike a historical rollback, source candidates are current-work candidates;
  // the deploy gate retains its stricter release/control SHA policy.
  const { pointer, previousBytes, previous } = await readLiveWorker({ read });
  const unchanged = previousBytes.equals(bytes);
  const transition = assertGenerationTransition({ next, previous, unchanged });
  return {
    result: 'PASS',
    transition,
    liveRelease: pointer.releaseSha,
    liveGeneration: previous.version,
    candidateGeneration: next.version,
    candidateWorkerDigest: sha256,
    candidateWorkerBytes: bytes.length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await auditSource();
  console.log('SW SOURCE GENERATION: ' + JSON.stringify(report));
}
