#!/usr/bin/env node
// A07 — what a reader actually sees from the index: route targets, excerpt text, duplicates.
// 1. every indexed url must exist in migration/page-ownership.json AND resolve to a page file
//    (src/pages<url>index.astro | .astro | .mdx, or a legacy <url>/index.html);
// 2. every occurrence.context must be free of markdown / HTML / Astro / footnote syntax;
// 3. no reference may carry two identical occurrences (url, anchor, raw, context).
// Usage: node audit/arena-cohort/2026-12-05/a07-index-text-integrity.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));
const ownership = JSON.parse(fs.readFileSync(path.join(ROOT, 'migration/page-ownership.json'), 'utf8'));

const ownershipUrls = new Set(Array.isArray(ownership)
  ? ownership.map(entry => entry.url)
  : Object.keys(ownership.routes || ownership.pages || ownership));

const exists = url => {
  const base = path.join(ROOT, 'src/pages', url);
  const candidates = [`${base}index.astro`, `${base.replace(/\/$/, '')}.astro`, `${base}index.mdx`];
  if (candidates.some(c => fs.existsSync(c))) return 'astro';
  const legacy = path.join(ROOT, url.replace(/^\/|\/$/g, ''), 'index.html');
  if (url.replace(/^\/|\/$/g, '') && fs.existsSync(legacy)) return 'static-html';
  return null;
};

const CHECKERS = {
  'markdown-bold': s => /\*\*|__/.test(s),
  'footnote-marker': s => s.includes('[^'),
  'footnote-definition': s => /\[\^\w+\]:/.test(s),
  'markdown-link': s => /\]\(/.test(s),
  'html-tag': s => /<[a-zA-Z/][^>]{0,40}>/.test(s),
  'astro-expression': s => /\{[a-zA-Z$_][^}]{0,40}\}/.test(s),
  'replacement-char': s => s.includes('\uFFFD'),
  'html-entity': s => /&[a-z]{2,8};/.test(s),
  'control-char': s => /[\n\t\r]/.test(s),
  'double-space': s => s.includes('  '),
  'heading-marker': s => /(^|\s)#{1,6}\s/.test(s),
};

const urls = new Set();
const leaks = {};
for (const key of Object.keys(CHECKERS)) leaks[key] = [];
let occurrences = 0;
let anchored = 0;
let exactDuplicates = 0;
const duplicates = [];

for (const ref of index.references) {
  const seen = new Map();
  for (const occ of ref.occurrences) {
    occurrences += 1;
    urls.add(occ.url);
    if ((occ.anchor || '').trim()) anchored += 1;
    const context = occ.context || '';
    for (const [key, test] of Object.entries(CHECKERS)) {
      if (test(context)) leaks[key].push({ reference: ref.id, url: occ.url, context: context.slice(0, 140) });
    }
    const fingerprint = [occ.url, occ.anchor || '', occ.raw || '', context].join('\u0000');
    if (seen.has(fingerprint)) {
      exactDuplicates += 1;
      duplicates.push({ reference: ref.id, url: occ.url, anchor: occ.anchor || null });
    }
    seen.set(fingerprint, true);
  }
}

const missingOwnership = [...urls].filter(url => !ownershipUrls.has(url));
const missingPage = [...urls].filter(url => !exists(url));
const hardLeaks = Object.entries(leaks).filter(([key, list]) => key !== 'heading-marker' && list.length > 0);

const report = {
  generatedFrom: 'data/scripture-search-index.json',
  counts: { occurrences, anchored, distinctUrls: urls.size },
  urls: {
    absentFromOwnership: missingOwnership,
    withoutPageFile: missingPage,
    verdict: missingOwnership.length === 0 && missingPage.length === 0 ? 'all-urls-resolve' : 'dead-urls-found',
  },
  textLeaks: Object.fromEntries(Object.entries(leaks).map(([k, v]) => [k, v.length])),
  textLeakSamples: Object.fromEntries(Object.entries(leaks).filter(([, v]) => v.length).map(([k, v]) => [k, v.slice(0, 3)])),
  duplicates: { exactDuplicates, samples: duplicates.slice(0, 5) },
  verdict: hardLeaks.length === 0 && exactDuplicates === 0 && missingOwnership.length === 0 && missingPage.length === 0
    ? 'index-text-integrity-ok' : 'issues-found',
};
fs.writeFileSync(path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-index-text-integrity.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
