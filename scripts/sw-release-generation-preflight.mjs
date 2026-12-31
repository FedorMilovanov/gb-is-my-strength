#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { verifyReleaseCandidate, TREE_ALGORITHM } from './release-candidate-lib.mjs';

const REPOSITORY = 'FedorMilovanov/gb-is-my-strength';
const LIVE_ORIGIN = 'https://gospod-bog.ru';
const POINTER = '/deployments/current.json';
const SW = '/sw.js';
const MAX_BYTES = 2 * 1024 * 1024;
const sha = (x) => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const digest = (x) => typeof x === 'string' && /^sha256:[a-f0-9]{64}$/.test(x);
const positive = (x) => Number.isSafeInteger(x) && x > 0;
const hash = (b) => 'sha256:' + crypto.createHash('sha256').update(b).digest('hex');
const decode = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);

function readPointer(bytes) {
  const p = JSON.parse(decode(bytes));
  assert.equal(p.schemaVersion, 3, 'live pointer schema');
  assert.equal(p.repository, REPOSITORY, 'live pointer repository');
  assert.ok(sha(p.releaseSha) && sha(p.controlPlaneSha), 'live pointer SHA');
  const w = p.workflow;
  assert.ok(w && positive(w.runId) && positive(w.runAttempt), 'live producer identity');
  assert.equal(w.name, 'Deploy to GitHub Pages', 'live workflow name');
  assert.equal(w.stage, 'readiness', 'live workflow stage');
  assert.equal(w.controlPlaneSha, p.controlPlaneSha, 'live workflow control SHA');
  assert.ok(w.eventName === 'push' || w.eventName === 'workflow_dispatch', 'live workflow event');
  if (w.eventName === 'push') assert.equal(p.releaseSha, p.controlPlaneSha, 'live automatic release/control SHA');
  assert.equal(p.immutablePath, '/deployments/' + p.releaseSha + '/' + w.runId + '-' + w.runAttempt + '.json', 'live immutable path');
  assert.equal(p.artifact?.candidateId, p.releaseSha + ':' + w.runId + '-' + w.runAttempt, 'live candidate ID');
  assert.ok(digest(p.artifact?.digest), 'live candidate digest');
  return p;
}

function readManifest(bytes, p) {
  const m = JSON.parse(decode(bytes));
  assert.equal(m.schemaVersion, 4, 'live manifest schema');
  for (const key of ['repository', 'releaseSha', 'controlPlaneSha', 'immutablePath']) {
    assert.equal(m[key], p[key], 'live manifest/pointer ' + key);
  }
  assert.deepEqual(m.workflow, p.workflow, 'live manifest/pointer workflow');
  assert.equal(m.artifact?.candidateId, p.artifact.candidateId, 'live manifest/pointer candidate ID');
  assert.equal(m.artifact?.digest, p.artifact.digest, 'live manifest/pointer digest');
  assert.equal(m.artifact?.algorithm, TREE_ALGORITHM, 'live tree algorithm');
  assert.ok(positive(m.artifact?.bytes) && positive(m.artifact?.files), 'live tree inventory');
  return m;
}

// The root worker has an existing governed canonical header. Reject comments,
// strings, duplicate declarations and malformed JS rather than guessing a version.
export function workerGeneration(bytes, record) {
  assert.ok(Buffer.isBuffer(bytes), 'worker bytes missing');
  assert.ok(record?.path === SW && positive(record.bytes) && digest(record.sha256), 'invalid worker record');
  assert.equal(bytes.length, record.bytes, 'worker length mismatch');
  assert.equal(hash(bytes), record.sha256, 'worker SHA256 mismatch');
  const source = decode(bytes);
  new vm.Script(source, { filename: 'sw.js' }); // syntax only; never execute a live worker
  const match = source.match(/^(?:\uFEFF)?'use strict';\r?\n\r?\nconst CACHE_VERSION = '(gb-v([1-9]\d*)-[A-Za-z0-9_-]+\d{8})';(?:\r?\n|$)/);
  assert.ok(match, 'invalid canonical CACHE_VERSION header');
  assert.equal([...source.matchAll(/\b(?:const|let|var)\s+CACHE_VERSION\b/g)].length, 1, 'ambiguous CACHE_VERSION declaration');
  const ordinal = Number(match[2]);
  assert.ok(positive(ordinal), 'invalid generation ordinal');
  return { version: match[1], ordinal };
}

// Read and re-read the live pointer so a publication cannot change underneath
// the worker comparison. Exported for the source audit and deterministic tests.
export async function readLiveWorker({ read }) {
  const first = await read(POINTER);
  const pointer = readPointer(first);
  const manifest = readManifest(await read(pointer.immutablePath), pointer);
  const previousBytes = await read(SW);
  const previous = workerGeneration(previousBytes, manifest.criticalAssets?.serviceWorker);
  const second = await read(POINTER);
  assert.deepEqual(first, second, 'live pointer changed during preflight');
  readPointer(second);
  return { pointer, manifest, previousBytes, previous };
}

// This is the single generation rule shared by source and immutable-release
// gates. Byte identity is the only exception to a forward generation.
export function assertGenerationTransition({ next, previous, unchanged }) {
  if (!unchanged) {
    assert.notEqual(next.version, previous.version, 'changed worker reuses live generation');
    assert.ok(next.ordinal > previous.ordinal, 'changed worker requires increasing generation ordinal');
  }
  return unchanged ? 'unchanged' : 'forward';
}

// Exported for deterministic negative controls; the CLI always uses fixed live origin.
export async function inspectTransition({ read, candidateBytes, candidateManifest }) {
  assert.equal(candidateManifest.repository, REPOSITORY, 'candidate repository');
  assert.ok(sha(candidateManifest.releaseSha) && sha(candidateManifest.controlPlaneSha), 'candidate SHA');
  const next = workerGeneration(candidateBytes, candidateManifest.criticalAssets?.serviceWorker);
  const { pointer, previousBytes, previous } = await readLiveWorker({ read });

  const unchanged = previousBytes.equals(candidateBytes);
  if (!unchanged) {
    // Historical releases are deliberately fail-closed when their worker differs.
    // A forward ordinal is necessary, not proof of all historic dormant caches.
    assert.equal(candidateManifest.releaseSha, candidateManifest.controlPlaneSha, 'changed-worker historical recovery requires separate reviewed policy');
  }
  const transition = assertGenerationTransition({ next, previous, unchanged });
  return {
    result: 'PASS',
    transition,
    liveRelease: pointer.releaseSha,
    liveCandidate: pointer.artifact.candidateId,
    liveGeneration: previous.version,
    liveWorkerDigest: hash(previousBytes),
    liveWorkerBytes: previousBytes.length,
    candidateRelease: candidateManifest.releaseSha,
    candidateGeneration: next.version,
    candidateWorkerDigest: hash(candidateBytes),
    candidateWorkerBytes: candidateBytes.length,
  };
}

export function createLiveReader(fetchImpl = fetch) {
  let sequence = 0;
  const nonce = crypto.randomUUID();
  return async (relative) => {
    assert.ok(relative === POINTER || relative === SW || /^\/deployments\/[a-f0-9]{40}\/[1-9]\d*-[1-9]\d*\.json$/.test(relative), 'invalid live path');
    const url = new URL(relative, LIVE_ORIGIN);
    url.searchParams.set('sw_release_preflight', nonce + '-' + (++sequence));
    const response = await fetchImpl(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: { 'cache-control': 'no-cache, no-store, max-age=0', pragma: 'no-cache', 'user-agent': 'gb-sw-release-preflight/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200, relative + ': HTTP ' + response.status);
    assert.equal(response.url, url.href, 'unexpected live response URL');
    assert.ok(response.body, 'live response body missing');
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      assert.ok(size <= MAX_BYTES, 'live response exceeds size limit');
      chunks.push(Buffer.from(chunk));
    }
    assert.ok(size > 0, 'empty live response');
    return Buffer.concat(chunks, size);
  };
}

export async function runPreflight({ dist, env = process.env, read = createLiveReader() }) {
  const expectedRepository = env.EXPECTED_REPOSITORY;
  const expectedReleaseSha = env.EXPECTED_RELEASE_SHA;
  const expectedControlPlaneSha = env.EXPECTED_CONTROL_PLANE_SHA;
  const expectedRunId = Number(env.EXPECTED_RUN_ID);
  const expectedRunAttempt = Number(env.EXPECTED_RUN_ATTEMPT);
  assert.equal(expectedRepository, REPOSITORY, 'expected repository required');
  assert.ok(sha(expectedReleaseSha) && sha(expectedControlPlaneSha), 'exact candidate SHAs required');
  assert.ok(positive(expectedRunId) && positive(expectedRunAttempt), 'exact producer identity required');
  assert.ok(digest(env.EXPECTED_CANDIDATE_DIGEST), 'exact candidate digest required');
  const { manifest } = verifyReleaseCandidate({ dist, expectedRepository, expectedReleaseSha, expectedControlPlaneSha, expectedRunId, expectedRunAttempt });
  assert.equal(manifest.artifact.digest, env.EXPECTED_CANDIDATE_DIGEST, 'candidate digest mismatch');
  return inspectTransition({ read, candidateBytes: fs.readFileSync(path.join(dist, 'sw.js')), candidateManifest: manifest });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
    console.log('SW RELEASE GENERATION PREFLIGHT: ' + JSON.stringify(await runPreflight({ dist })));
  } catch (error) {
    console.error('SW RELEASE GENERATION PREFLIGHT: FAIL: ' + error.message);
    process.exitCode = 1;
  }
}
