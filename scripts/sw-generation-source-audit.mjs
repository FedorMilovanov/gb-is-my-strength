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
const bytes = fs.readFileSync(path.join(ROOT, 'sw.js'));
const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'migration/sw-cache-version-baseline.json'), 'utf8'));
const matrix = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/offline-route-matrix.json'), 'utf8'));
const sha256 = 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex');
const next = workerGeneration(bytes, { path: '/sw.js', bytes: bytes.length, sha256 });
assert.equal(next.version, baseline.currentExpectedCacheVersion, 'CACHE_VERSION must match currentExpectedCacheVersion');
assert.equal(matrix.cacheVersion, next.version, 'offline matrix cacheVersion must match CACHE_VERSION');

// PR/source gates use the same live pointer, immutable manifest and worker
// parser as the deploy gate. Unlike a historical rollback, source candidates
// are current-work candidates; the deploy gate retains its stricter SHA policy.
const { pointer, previousBytes, previous } = await readLiveWorker({ read: createLiveReader() });
const unchanged = previousBytes.equals(bytes);
const transition = assertGenerationTransition({ next, previous, unchanged });
console.log('SW SOURCE GENERATION: ' + JSON.stringify({
  result: 'PASS',
  transition,
  liveRelease: pointer.releaseSha,
  liveGeneration: previous.version,
  candidateGeneration: next.version,
  candidateWorkerDigest: sha256,
  candidateWorkerBytes: bytes.length,
}));
