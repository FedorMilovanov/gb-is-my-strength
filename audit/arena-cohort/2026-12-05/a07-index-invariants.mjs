#!/usr/bin/env node
// A07 — independent internal-consistency audit of the published scripture index.
// Reads only artifacts that already exist in the repo; no build, no network.
// Usage: node audit/arena-cohort/2026-12-05/a07-index-invariants.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const readJson = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const index = readJson('data/scripture-search-index.json');
const books = readJson('data/bible/books.json').books;
const ownership = readJson('migration/page-ownership.json').routes;

const refs = index.references;
const bookList = Array.isArray(books) ? books : Object.entries(books).map(([id, b]) => ({ id, ...b }));
const bookIds = new Set(bookList.map(b => b.id ?? b.bookId));
const ownerRoutes = new Set(
  Array.isArray(ownership)
    ? ownership.map(r => r.path ?? r.route ?? r.url).filter(Boolean)
    : Object.keys(ownership),
);

const problems = [];
const occ = [];
for (const ref of refs) {
  if (ref.id !== `${ref.bookId}:${ref.key}`) problems.push(`id != bookId:key: ${ref.id}`);
  if (!bookIds.has(ref.bookId)) problems.push(`bookId not in data/bible/books.json: ${ref.bookId}`);
  if (ref.key.includes('-')) problems.push(`hyphen in key (en dash expected): ${ref.id}`);
  if (!ref.occurrences.length) problems.push(`reference without occurrences: ${ref.id}`);
  for (const o of ref.occurrences) {
    if (!o.url.startsWith('/')) problems.push(`non-absolute url on ${ref.id}: ${o.url}`);
    if (!ownerRoutes.has(o.url)) problems.push(`route missing from page-ownership: ${o.url}`);
    if (o.anchor != null && typeof o.anchor !== 'string') problems.push(`anchor is not a string or null: ${ref.id} ${o.url}`);
    occ.push({ refId: ref.id, url: o.url, anchor: o.anchor || '' });
  }
}

const uniqueUrlRef = new Set(occ.map(o => `${o.url}\u0000${o.refId}`)).size;
const cards = refs.reduce((n, r) => {
  const perRef = new Set(r.occurrences.map(o => `${o.url}\u0000${o.anchor || ''}`));
  return n + perRef.size;
}, 0);
const anchored = occ.filter(o => o.anchor).length;
const urls = new Set(occ.map(o => o.url));
// Admissible key shapes, one per `kind`:
//   chapter        "16"             chapter-range  "36–48"
//   verse          "3:26"/"6:21а"   verse-range    "3:26–30"
//   cross-chapter  "18:33–19:8"
const KEY_SHAPES = /^(\d+|\d+–\d+|\d+:\d+[а-яa-z]?(?:–(?:\d+:)?\d+[а-яa-z]?)?)$/;
const oddKeys = refs
  .filter(r => !KEY_SHAPES.test(r.key))
  .map(r => ({ id: r.id, label: r.label, key: r.key }));
const verseSuffixAlphabet = {
  cyrillic: refs.filter(r => /[а-я]/.test(r.key)).map(r => ({ id: r.id, label: r.label })),
  latin: refs.filter(r => /[a-z]/.test(r.key)).map(r => ({ id: r.id, label: r.label })),
};

const report = {
  generatedFrom: {
    index: 'data/scripture-search-index.json',
    indexContract: index.contract,
    indexSchemaVersion: index.schemaVersion,
  },
  counts: {
    references: refs.length,
    occurrences: occ.length,
    uniqueUrlRef,
    cardsByUrlAnchor: cards,
    anchoredOccurrences: anchored,
    unanchoredOccurrences: occ.length - anchored,
    distinctUrls: urls.size,
    distinctBookIds: new Set(refs.map(r => r.bookId)).size,
    canonicalTextRecords: refs.filter(r => r.canonicalText).length,
  },
  bookCoverage: {
    registryBooks: bookList.length,
    indexBookIdsNotInRegistry: [...new Set(refs.map(r => r.bookId))].filter(b => !bookIds.has(b)),
  },
  routes: {
    ownershipRoutes: ownerRoutes.size,
    indexUrlsMissingFromOwnership: [...urls].filter(u => !ownerRoutes.has(u)),
  },
  unexpectedKeyShapes: oddKeys,
  verseSuffixAlphabet,
  invariantProblems: problems,
  verdict: problems.length === 0 ? 'internal-consistency-ok' : 'problems-found',
};

const outPath = path.join(ROOT, 'audit', 'arena-cohort', '2026-12-05', 'a07-index-invariants.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ verdict: report.verdict, problems: problems.length, counts: report.counts }, null, 2));
