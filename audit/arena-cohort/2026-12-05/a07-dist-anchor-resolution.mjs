#!/usr/bin/env node
/**
 * a07-dist-anchor-resolution.mjs — round 69.
 *
 * a07-anchor-resolution.mjs proved that all 622 (route, anchor) pairs exist in
 * SOURCE. Source is not what the reader downloads. This checks the built tree:
 * for every pair, does dist/<route>/index.html actually carry id="anchor"?
 *
 * Post-build steps rewrite ids (pastor-series-heading-id-hygiene strips
 * non-latin auto ids, heading-name-hygiene injects aria-labels), so source
 * presence is not evidence of arrival. Anchors that live only in a JS bundle
 * are reported separately as runtime-generated.
 *
 * Usage: node audit/arena-cohort/2026-12-05/a07-dist-anchor-resolution.mjs [--dist=DIR] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const ROOT = path.resolve(argOf('root', path.resolve(HERE, '..', '..', '..')));
const DIST = path.resolve(argOf('dist', path.join(ROOT, 'dist')));
const AS_JSON = args.includes('--json');

const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));

const pairs = new Map();
for (const ref of index.references) {
  for (const occ of ref.occurrences || []) {
    const anchor = (occ.anchor || '').trim();
    if (!anchor) continue;
    const key = `${occ.url}\u0000${anchor}`;
    if (!pairs.has(key)) pairs.set(key, { url: occ.url, anchor, owners: new Set(), occurrences: 0 });
    const entry = pairs.get(key);
    entry.owners.add(occ.sourceOwner || '');
    entry.occurrences += 1;
  }
}

const distFile = (url) =>
  url === '/' ? path.join(DIST, 'index.html') : path.join(DIST, url.replace(/^\//, '').replace(/\/$/, ''), 'index.html');

const readCache = new Map();
const readIf = (file) => {
  if (readCache.has(file)) return readCache.get(file);
  const value = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  readCache.set(file, value);
  return value;
};

// collect every JS bundle once, for the runtime-generated classification
const walk = (dir) => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.isFile() && /\.(js|mjs)$/.test(entry.name) ? [full] : [];
  });
};
const jsText = walk(DIST).map((f) => readIf(f)).filter(Boolean).join('\n');

const resolved = [];
const runtimeOnly = [];
const missingPage = [];
const broken = [];
for (const entry of pairs.values()) {
  const file = distFile(entry.url);
  const html = readIf(file);
  if (html === null) {
    missingPage.push({ url: entry.url, anchor: entry.anchor });
    continue;
  }
  if (html.includes(`id="${entry.anchor}"`) || html.includes(`id='${entry.anchor}'`)) {
    resolved.push(entry);
    continue;
  }
  if (jsText.includes(entry.anchor)) {
    runtimeOnly.push({ url: entry.url, anchor: entry.anchor, occurrences: entry.occurrences });
    continue;
  }
  broken.push({ url: entry.url, anchor: entry.anchor, occurrences: entry.occurrences, owners: [...entry.owners].filter(Boolean) });
}

const report = {
  generatedFrom: 'data/scripture-search-index.json',
  dist: path.relative(ROOT, DIST) || '.',
  counts: {
    distinctRouteAnchorPairs: pairs.size,
    resolvedInDistHtml: resolved.length,
    runtimeOnly: runtimeOnly.length,
    missingPage: missingPage.length,
    broken: broken.length,
  },
  runtimeOnly,
  missingPage,
  broken,
  verdict: broken.length === 0 && missingPage.length === 0 ? 'all-anchors-arrive' : 'anchors-lost-in-dist',
};

if (AS_JSON) console.log(JSON.stringify(report, null, 2));
else {
  console.log(JSON.stringify(report.counts, null, 2));
  if (runtimeOnly.length) {
    console.log('\n== runtime-only anchors (present in a JS bundle, not in the HTML) ==');
    for (const r of runtimeOnly) console.log(`${r.url.padEnd(34)} ${r.anchor}  (${r.occurrences})`);
  }
  if (missingPage.length) {
    console.log('\n== pages missing from dist ==');
    for (const r of missingPage) console.log(`${r.url}  ${r.anchor}`);
  }
  if (broken.length) {
    console.log('\n== anchors lost ==');
    for (const r of broken) console.log(`${r.url.padEnd(34)} ${r.anchor.padEnd(40)} ${r.owners.join(',')}`);
  }
  console.log(`\nverdict: ${report.verdict}`);
}
