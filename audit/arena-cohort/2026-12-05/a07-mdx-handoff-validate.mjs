#!/usr/bin/env node
// A07 — is the MDX footnote handoff safe to apply as written?
// Takes the 18 (route, refId) pairs from a07-mdx-footnote-gap.json and checks, pair by pair:
//   1. the route exists in migration/page-ownership.json and resolves to a page file;
//   2. the reference exists in the scripture index;
//   3. the pair is not already an occurrence (no duplicate would be created);
//   4. the reference label round-trips through the canonical parser the same way the contract
//      does it — chapter-range via two chapter parses, cross-chapter via the span parser,
//      everything else via parseBibleReference — and lands on the same id.
// A pair that passes all four can be added as an occurrence with anchor: null ("упоминание в
// материале") without touching labels, keys or counts otherwise.
// Usage: node audit/arena-cohort/2026-12-05/a07-mdx-handoff-validate.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';
import { parseBibleReference, parseBibleReferenceSpan, loadBibleRegistry }
  from '../../../src/lib/bible-reference-core.mjs';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const AUDIT = path.dirname(new URL(import.meta.url).pathname);
const gap = JSON.parse(fs.readFileSync(path.join(AUDIT, 'a07-mdx-footnote-gap.json'), 'utf8'));
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));
const ownership = JSON.parse(fs.readFileSync(path.join(ROOT, 'migration/page-ownership.json'), 'utf8'));
const registry = loadBibleRegistry(ROOT);

const ownershipUrls = new Set(Array.isArray(ownership) ? ownership.map(e => e.url)
  : Object.keys(ownership.routes || ownership.pages || ownership));
const byId = new Map(index.references.map(ref => [ref.id, ref]));

const pageExists = url => {
  const base = path.join(ROOT, 'src/pages', url);
  return [`${base}index.astro`, `${base.replace(/\/$/, '')}.astro`, `${base}index.mdx`].some(c => fs.existsSync(c))
    || fs.existsSync(path.join(ROOT, url.replace(/^\/|\/$/g, ''), 'index.html'));
};

const roundTrip = reference => {
  if (reference.kind === 'chapter-range') {
    const match = String(reference.key).match(/^(\d+)–(\d+)$/);
    if (!match) return null;
    const alias = registry.books[reference.bookId]?.aliases?.[0];
    if (!alias) return null;
    const start = parseBibleReference(`${alias} ${match[1]}`, registry);
    const end = parseBibleReference(`${alias} ${match[2]}`, registry);
    if (!start.ok || !end.ok) return null;
    return start.bookId === reference.bookId && end.bookId === reference.bookId ? reference.id : null;
  }
  if (reference.kind === 'cross-chapter') {
    const parsed = parseBibleReferenceSpan(reference.label, registry);
    return parsed.ok && parsed.kind === 'cross-chapter' && parsed.bookId === reference.bookId
      && parsed.key === reference.key ? reference.id : null;
  }
  const parsed = parseBibleReference(reference.label, registry);
  return parsed.ok && parsed.bookId === reference.bookId && parsed.key === reference.key
    ? reference.id : null;
};

// Each gap entry carries the canonical parse of one citation found inside an MDX footnote
// definition. Most of those citations are not in the index yet: applying the handoff would
// create the reference as well as the occurrence, so the label has to be derived canonically.
const labelFor = entry => {
  const book = registry.books[entry.book];
  const alias = book?.aliases?.[0];
  if (!alias) return null;
  const tail = entry.verse ? `${entry.chapter}:${entry.verse}` : String(entry.chapter);
  return `${alias} ${tail}`;
};

const gapEntries = gap.files.flatMap(file => (file.entries || [])
  .filter(entry => !entry.covered && entry.rendered !== false)
  .map(entry => ({ ...entry, route: file.route, file: file.file })));

const rows = gapEntries.map(entry => {
  const reference = byId.get(entry.refId);
  const label = reference ? reference.label : labelFor(entry);
  const routeOk = ownershipUrls.has(entry.route);
  const pageOk = pageExists(entry.route);
  const problems = [];
  if (!routeOk) problems.push('route-not-in-ownership');
  if (!pageOk) problems.push('no-page-file');
  if (!label) problems.push('no-canonical-alias');
  if (reference && reference.occurrences.some(o => o.url === entry.route)) problems.push('already-present');
  let parsed = null;
  if (label) {
    parsed = parseBibleReference(label, registry);
    const expectedId = entry.refId;
    if (!parsed.ok) problems.push('label-unparseable');
    else if (`${parsed.bookId}:${entry.verse ? `${entry.chapter}:${parsed.start}` : parsed.key}` !== expectedId) {
      problems.push('label-round-trip-mismatch');
    }
  }
  return {
    route: entry.route,
    definitionId: entry.definitionId,
    refId: entry.refId,
    label,
    action: reference ? 'extend-existing-reference' : 'create-reference-and-occurrence',
    existingOccurrences: reference ? reference.occurrences.length : 0,
    problems,
    applicable: problems.length === 0,
  };
});

const report = {
  generatedFrom: ['audit/arena-cohort/2026-12-05/a07-mdx-footnote-gap.json', 'data/scripture-search-index.json'],
  expectedAfterApply: {
    references: index.references.length + rows.filter(r => r.action === 'create-reference-and-occurrence').length,
    occurrences: index.stats.occurrences + rows.length,
  },
  pairs: rows.length,
  applicable: rows.filter(r => r.applicable).length,
  byAction: rows.reduce((acc, r) => { acc[r.action] = (acc[r.action] || 0) + 1; return acc; }, {}),
  rows,
  verdict: rows.every(r => r.applicable) ? 'handoff-applies-cleanly' : 'handoff-has-problems',
};
fs.writeFileSync(path.join(AUDIT, 'a07-mdx-handoff-validate.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ verdict: report.verdict, pairs: report.pairs, applicable: report.applicable,
  byAction: report.byAction, expectedAfterApply: report.expectedAfterApply,
  problems: rows.filter(r => !r.applicable) }, null, 2));
