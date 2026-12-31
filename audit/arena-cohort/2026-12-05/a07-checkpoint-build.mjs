#!/usr/bin/env node
/**
 * a07-checkpoint-build.mjs — round 78 (A07-SIFT §CH).
 *
 * Read-only verification of a BUILD TREE (dist) plus the W57 pilot manifest.
 * It answers one question only, on evidence: does every version token that a
 * page references still describe the bytes that page will receive?
 *
 *   node a07-checkpoint-build.mjs --dist <dir> [--json] [--self-test]
 *
 * Token families (established in §CG, not assumed here):
 *   - 64 hex chars  -> sha256 of the served file  (`reader-desktop/*`, projected
 *                      at build time from research/reader-w57-pilot/assets)
 *   - 8 hex chars   -> md5-8 of the served file   (governed `css/*`, `js/*`,
 *                      registered in src/lib/asset-version.js + sw.js)
 * Anything else is reported as `unknownFamily` and fails closed.
 *
 * Manifest check: research/reader-w57-pilot/MANIFEST.json declares sha256+bytes
 * for the 12 pilot sources; the build copies those bytes verbatim, so a manifest
 * mismatch means the served CSS/JS is not the reviewed one.
 *
 * Exit codes: 0 clean, 1 class failure (skew / missing / manifest / unknown).
 * --self-test mutates a throwaway copy and fails if the checker stays silent.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REF = /(?:src|href)="(\/[^"?#]*\.(?:css|js))\?v=([A-Za-z0-9_-]+)"/g;
const HASH = {
  md5_8: (buf) => crypto.createHash('md5').update(buf).digest('hex').slice(0, 8),
  sha256: (buf) => crypto.createHash('sha256').update(buf).digest('hex'),
};

function htmlFiles(dir) {
  const out = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name === 'pagefind') continue; walk(p); }
      else if (e.name.endsWith('.html')) out.push(p);
    }
  })(dir);
  return out;
}

export function analyzeTokens(distDir) {
  const pages = htmlFiles(distDir);
  const refs = new Map();
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    for (const m of html.matchAll(REF)) {
      const [, url, token] = m;
      if (!refs.has(url)) refs.set(url, new Map());
      const perToken = refs.get(url);
      perToken.set(token, (perToken.get(token) || 0) + 1);
    }
  }
  const result = {
    dist: distDir, pages: pages.length, versionedPaths: refs.size,
    families: { md5_8: 0, sha256: 0 }, okTokens: 0,
    skew: [], missing: [], unknownFamily: [], multiTokenPaths: [],
  };
  for (const [url, tokens] of [...refs].sort()) {
    const file = path.join(distDir, url.replace(/^\//, ''));
    if (!fs.existsSync(file)) { result.missing.push(url); continue; }
    if (tokens.size > 1) result.multiTokenPaths.push({ url, tokens: [...tokens.keys()] });
    const buf = fs.readFileSync(file);
    for (const token of tokens.keys()) {
      const family = token.length === 64 ? 'sha256' : token.length === 8 ? 'md5_8' : null;
      if (!family) { result.unknownFamily.push({ url, token }); continue; }
      result.families[family] += 1;
      const actual = HASH[family](buf);
      if (token === actual) result.okTokens += 1;
      else result.skew.push({ url, family, token, actual, bytes: buf.length });
    }
  }
  result.clean = result.skew.length === 0 && result.missing.length === 0 &&
    result.unknownFamily.length === 0 && result.multiTokenPaths.length === 0;
  return result;
}

export function analyzeManifest(manifestPath, assetDir) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const out = { manifest: manifestPath, declared: manifest.files.length, ok: 0, bad: [] };
  for (const entry of manifest.files) {
    const file = path.join(assetDir, entry.name);
    if (!fs.existsSync(file)) { out.bad.push({ name: entry.name, reason: 'missing' }); continue; }
    const buf = fs.readFileSync(file);
    const sha256 = HASH.sha256(buf);
    if (sha256 === entry.sha256 && buf.length === entry.bytes) out.ok += 1;
    else out.bad.push({ name: entry.name, reason: 'sha256/bytes', actualSha256: sha256,
      actualBytes: buf.length, declaredSha256: entry.sha256, declaredBytes: entry.bytes });
  }
  out.clean = out.bad.length === 0;
  return out;
}

function selfTest(distDir) {
  const base = analyzeTokens(distDir);
  if (!base.clean) return { ran: false, reason: 'baseline not clean; mutation is meaningless' };
  const victim = [...new Set(htmlFiles(distDir).flatMap((f) =>
    [...fs.readFileSync(f, 'utf8').matchAll(REF)].map((m) => m[1])))][0];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'a07-ck-'));
  const copy = path.join(tmp, 'dist');
  fs.cpSync(distDir, copy, { recursive: true });
  const target = path.join(copy, victim.replace(/^\//, ''));
  const bytes = fs.readFileSync(target);
  bytes[0] = bytes[0] === 0x20 ? 0x21 : 0x20; // one-byte content mutation
  fs.writeFileSync(target, bytes);
  const mutated = analyzeTokens(copy);
  fs.rmSync(tmp, { recursive: true, force: true });
  return {
    ran: true, victim,
    detected: mutated.skew.length > 0 || mutated.unknownFamily.length > 0,
    skewAfterMutation: mutated.skew.length,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const get = (flag, fallback) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const dist = get('--dist');
  const manifest = get('--manifest', 'research/reader-w57-pilot/MANIFEST.json');
  const assetDir = get('--assets', 'research/reader-w57-pilot/assets');
  const asJson = args.includes('--json');
  const head = get('--head', null);
  if (!dist || !fs.existsSync(dist)) {
    console.error('usage: a07-checkpoint-build.mjs --dist <built tree> [--manifest <json>] [--assets <dir>] [--json] [--self-test]');
    process.exit(2);
  }
  const tokens = analyzeTokens(dist);
  const manifestResult = fs.existsSync(manifest) ? analyzeManifest(manifest, assetDir)
    : { manifest, skipped: true, clean: true };
  const self = args.includes('--self-test') ? selfTest(dist) : { ran: false };
  const report = {
    generatedAt: new Date().toISOString(),
    head: head || null,
    tokens, manifest: manifestResult, selfTest: self,
    clean: tokens.clean && manifestResult.clean && (!self.ran || self.detected),
  };
  if (asJson) {
    console.log(JSON.stringify(report, null, 1));
  } else {
    if (head) console.log(`head ${head}`);
    console.log(`pages ${tokens.pages} · versioned paths ${tokens.versionedPaths} · ` +
      `tokens ok ${tokens.okTokens} (md5-8 ${tokens.families.md5_8}, sha256 ${tokens.families.sha256})`);
    console.log(`skew ${tokens.skew.length} · missing ${tokens.missing.length} · ` +
      `unknown family ${tokens.unknownFamily.length} · multi-token paths ${tokens.multiTokenPaths.length}`);
    console.log(`manifest ${manifestResult.skipped ? 'skipped' : `${manifestResult.ok}/${manifestResult.declared}`}`);
    if (self.ran) console.log(`self-test: mutated ${self.victim} -> detected=${self.detected}`);
    for (const s of tokens.skew.slice(0, 10)) console.log(`SKEW ${s.url} token=${s.token} actual=${s.actual} (${s.family})`);
    for (const m of tokens.missing.slice(0, 10)) console.log(`MISSING ${m}`);
    for (const b of (manifestResult.bad || []).slice(0, 10)) console.log(`MANIFEST ${b.name} ${b.reason}`);
    console.log(report.clean ? 'CLEAN' : 'FAILED');
  }
  process.exit(report.clean ? 0 : 1);
}
