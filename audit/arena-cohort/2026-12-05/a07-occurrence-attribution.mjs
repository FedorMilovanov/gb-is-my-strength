#!/usr/bin/env node
// A07 — is every indexed occurrence really in the file the index blames?
// For each occurrence with a textual sourceOwner (.astro/.mdx/.html) check that `raw` appears in
// that file: first literally, then after the light normalisation the builder itself applies
// (tags stripped, entities decoded, emphasis and backticks removed, dashes unified, whitespace
// collapsed, lowercased — masked footnote-definition lines stay masked, see §BB).
// Occurrences whose owner is a data file (manifest, route.json) are counted separately: their
// context is "материал помечен ссылкой", i.e. metadata by design, not text.
// Usage: node audit/arena-cohort/2026-12-05/a07-occurrence-attribution.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));

const decode = s => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»')
  .replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&amp;/g, '&');

const normalise = s => decode(s)
  .replace(/<[^>]+>/g, ' ')
  .replace(/[*_`]/g, '')
  .replace(/[‐‑‒–—−-]/g, '-')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const cache = new Map();
const textOf = file => {
  if (!cache.has(file)) {
    const full = path.join(ROOT, file);
    cache.set(file, fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null);
  }
  return cache.get(file);
};

const TEXTUAL = /\.(astro|mdx|html)$/;
let literal = 0;
let afterNormalisation = 0;
const metadataOwned = [];
const missingOwnerFile = [];
const notFound = [];

for (const ref of index.references) {
  for (const occ of ref.occurrences) {
    const owner = occ.sourceOwner || '';
    const raw = occ.raw || '';
    if (!TEXTUAL.test(owner)) { metadataOwned.push({ reference: ref.id, url: occ.url, owner, kind: occ.sourceKind }); continue; }
    const text = textOf(owner);
    if (text === null) { missingOwnerFile.push({ reference: ref.id, url: occ.url, owner }); continue; }
    if (raw && text.includes(raw)) { literal += 1; continue; }
    if (raw && normalise(text).includes(normalise(raw))) { afterNormalisation += 1; continue; }
    notFound.push({ reference: ref.id, url: occ.url, owner, raw: raw.slice(0, 60) });
  }
}

const report = {
  generatedFrom: 'data/scripture-search-index.json',
  counts: {
    occurrences: index.stats.occurrences,
    literalMatch: literal,
    matchAfterNormalisation: afterNormalisation,
    metadataOwned: metadataOwned.length,
    missingOwnerFile: missingOwnerFile.length,
    notFound: notFound.length,
  },
  metadataOwnedKinds: metadataOwned.reduce((acc, row) => { acc[row.kind] = (acc[row.kind] || 0) + 1; return acc; }, {}),
  missingOwnerFile,
  notFound,
  verdict: notFound.length === 0 && missingOwnerFile.length === 0 ? 'attribution-traces' : 'attribution-gaps',
};
fs.writeFileSync(path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-occurrence-attribution.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ verdict: report.verdict, counts: report.counts, metadataOwnedKinds: report.metadataOwnedKinds }, null, 2));
