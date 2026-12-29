#!/usr/bin/env node
/*
 * Asset revision consistency regression test.
 *
 * Run from the repository root:
 *   node scripts/asset-revision-consistency-test.mjs
 *
 * The cache-bust drift class (PR #2561 finding D1) covers every ?v= literal
 * for governed assets across the revision authorities:
 *
 *   - 404.html          — the offline-fallback page (one literal per asset)
 *   - sw.js             — the service-worker precache authority
 *   - src/lib/asset-version.js — the single-source asset registry
 *
 * Each literal must equal the content hash of the underlying file. The
 * browser-side caches (?v=) and the central registry (asset-version.js) must
 * agree with each other and with the actual file bytes.
 *
 * This test is narrow and intentionally explicit: it does NOT re-derive the
 * full governed-asset corpus (that is scripts/cache-bust.js's job). It pins
 * the two assets whose revisions actually drifted in this incident class:
 * js/site.js and js/site-consent.js.
 */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const ROOT = process.cwd();

const ASSET_PATHS = ['js/site.js', 'js/site-consent.js'];
// 404.html is the offline fallback: it legitimately omits the consent runtime
// (the fallback has no network to load one). If it does reference an asset it
// must carry the current content hash, but it is not required to reference it.
// sw.js (the service-worker precache) and src/lib/asset-version.js (the
// single-source registry) are the authorities that MUST reference each
// governed asset.
const MUST_REFERENCE = ['sw.js', 'src/lib/asset-version.js'];
const AUTHORITY_FILES = ['404.html', 'sw.js', 'src/lib/asset-version.js'];

function hashContent(relPath) {
  const bytes = fs.readFileSync(path.join(ROOT, relPath));
  return crypto.createHash('md5').update(bytes).digest('hex').slice(0, 8);
}

function findVersionedLiteral(source, assetPath) {
  // Match every ?v= literal that names this asset (absolute /path, relative
  // path, or asset-version.js object literal). Returns the distinct hashes.
  const escaped = assetPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[\\s'"(=])(?:\\/?|\\.\\.\\/)?${escaped}\\?v=([0-9a-f]{8})`, 'g');
  const matches = new Set();
  let match;
  while ((match = re.exec(source)) !== null) matches.add(match[1]);
  return [...matches];
}

function findVersionedAssetKeyLit(source, assetPath) {
  // Match the asset-version.js object literal: 'js/site.js': '<hash>'.
  const escaped = assetPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`['"]${escaped}['"]\\s*:\\s*['"]([0-9a-f]{8})['"]`, 'g');
  const matches = new Set();
  let match;
  while ((match = re.exec(source)) !== null) matches.add(match[1]);
  return [...matches];
}

const authorities = new Map();
for (const file of AUTHORITY_FILES) {
  authorities.set(file, fs.readFileSync(path.join(ROOT, file), 'utf8'));
}

// Derive the computed content hashes, then verify each authority file.
let anyFailure = false;
for (const assetPath of ASSET_PATHS) {
  const abs = path.join(ROOT, assetPath);
  const exists = fs.existsSync(abs);

  if (!exists) {
    // Asset does not exist yet (e.g. js/site-consent.js at the base commit:
    // it is introduced by PR #2561). No authority file may reference it —
    // a phantom revision is itself a failure.
    for (const [file, source] of authorities) {
      const literals = findVersionedLiteral(source, assetPath);
      const keys = findVersionedAssetKeyLit(source, assetPath);
      assert.deepEqual([...literals, ...keys], [],
        `${file} references missing asset ${assetPath} — phantom revision must not exist`);
    }
    console.log(`SKIP  ${assetPath} — file absent; no authority may reference it (verified)`);
    continue;
  }

  const expected = hashContent(assetPath);
  const failures = [];

  // Collect every mismatch before throwing so a drifted environment reports
  // the full drift (asset-revision drift class D1), not just the first one.
  for (const [file, source] of authorities) {
    const literals = findVersionedLiteral(source, assetPath);
    const keys = findVersionedAssetKeyLit(source, assetPath);
    const found = [...literals, ...keys];

    if (found.length === 0) {
      if (MUST_REFERENCE.includes(file)) {
        failures.push(`${file}: has no reference to asset ${assetPath} — authority missing`);
      }
      continue;
    }

    for (const literal of found) {
      if (literal !== expected) {
        failures.push(`${file}: expected '${expected}' for ${assetPath}, found '${literal}'`);
      }
    }
    if (new Set(found).size > 1) {
      failures.push(`${file}: carries conflicting revisions for ${assetPath}: ${found.join(', ')}`);
    }
  }

  // Final concordance: every authority file, and the computed hash, agree.
  const errorFallbackHashes = findVersionedLiteral(authorities.get('404.html'), assetPath);
  const serviceWorkerHashes = findVersionedLiteral(authorities.get('sw.js'), assetPath);
  const versionRegistryHashes = findVersionedAssetKeyLit(authorities.get('src/lib/asset-version.js'), assetPath);
  for (const hashes of [errorFallbackHashes, serviceWorkerHashes, versionRegistryHashes]) {
    for (const hash of hashes) {
      if (hash !== expected) {
        failures.push(`cross-file authority disagreement for ${assetPath}: found '${hash}', expected '${expected}'`);
      }
    }
  }

  if (failures.length) {
    for (const failure of failures) console.error(`FAIL  ${assetPath}: ${failure}`);
    anyFailure = true;
  } else {
    console.log(`PASS  ${assetPath} → ${expected} (404.html, sw.js, asset-version.js in concordance)`);
  }
}

if (anyFailure) {
  throw new Error('asset revision consistency: see FAIL lines above');
}

console.log('\nAsset revision consistency: PASS (all revision authorities carry content hashes)');
