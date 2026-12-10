#!/usr/bin/env node
// A07 — do the index's anchors still exist somewhere renderable?
// For every distinct (route, anchor) pair: look for id="anchor" (or id='anchor') in
//   (1) the file the index attributes as sourceOwner,
//   (2) any other source file under src/, js/, karty/ (renderable surfaces).
// An anchor that exists nowhere is a broken jump; an anchor that exists outside its
// owner file is reported separately (hub cards are fed by data files whose id lives in
// the destination component).
// Usage: node audit/arena-cohort/2026-12-05/a07-anchor-resolution.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));

const pairs = new Map();
for (const ref of index.references) {
  for (const occ of ref.occurrences) {
    const anchor = (occ.anchor || '').trim();
    if (!anchor) continue;
    const key = `${occ.url}\u0000${anchor}`;
    if (!pairs.has(key)) pairs.set(key, { url: occ.url, anchor, owners: new Set(), occurrences: 0 });
    const entry = pairs.get(key);
    entry.owners.add(occ.sourceOwner || '');
    entry.occurrences += 1;
  }
}

const walk = dir => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === '.git' ? [] : walk(full);
    return entry.isFile() && /\.(astro|mdx|html|js|mjs|tsx|ts)$/.test(entry.name) ? [full] : [];
  });
};

const searchRoots = ['src', 'js', 'karty'].map(d => path.join(ROOT, d));
const files = searchRoots.flatMap(walk);
const texts = new Map(files.map(f => [f, fs.readFileSync(f, 'utf8')]));

const hasId = (file, anchor) => {
  const text = texts.get(path.resolve(file));
  if (!text) return null;
  return text.includes(`id="${anchor}"`) || text.includes(`id='${anchor}'`);
};

const inOwner = [];
const elsewhere = [];
const nowhere = [];
for (const entry of pairs.values()) {
  const owners = [...entry.owners].filter(Boolean);
  const ownerHit = owners.some(o => hasId(o, entry.anchor) === true);
  if (ownerHit) { inOwner.push(entry); continue; }
  const anyHit = [...texts.entries()].find(([, text]) =>
    text.includes(`id="${entry.anchor}"`) || text.includes(`id='${entry.anchor}'`));
  if (anyHit) elsewhere.push({ ...entry, foundIn: path.relative(ROOT, anyHit[0]) });
  else nowhere.push(entry);
}

const report = {
  generatedFrom: 'data/scripture-search-index.json',
  counts: {
    anchoredOccurrences: index.stats.occurrences && [...index.references].reduce((n, r) =>
      n + r.occurrences.filter(o => (o.anchor || '').trim()).length, 0),
    distinctRouteAnchorPairs: pairs.size,
    resolvedInOwnerFile: inOwner.length,
    resolvedOutsideOwner: elsewhere.length,
    unresolved: nowhere.length,
  },
  outsideOwner: elsewhere.map(e => ({ url: e.url, anchor: e.anchor, owners: [...e.owners], foundIn: e.foundIn })),
  unresolved: nowhere.map(e => ({ url: e.url, anchor: e.anchor, owners: [...e.owners] })),
  verdict: nowhere.length === 0 ? 'anchors-resolve' : 'broken-anchors-found',
};
fs.writeFileSync(path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-anchor-resolution.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ verdict: report.verdict, counts: report.counts, outsideOwner: report.outsideOwner }, null, 2));
