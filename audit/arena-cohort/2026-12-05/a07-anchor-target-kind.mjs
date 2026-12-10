#!/usr/bin/env node
// A07 — does "Переход к разделу" actually land on a section?
// For every distinct (route, anchor) pair in the scripture index, find the element that owns the
// id in the route's own sources and classify its tag: text section (h1–h6, section, …), figure or
// image wrapper, interactive control, or a plain container. The card promises a jump to a section,
// so anchors owned by figures/images are the ones worth knowing about.
// Usage: node audit/arena-cohort/2026-12-05/a07-anchor-target-kind.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));

const TEXT = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside', 'summary', 'details', 'blockquote']);
const FIGURE = new Set(['figure', 'picture', 'img', 'svg']);
const CONTROL = new Set(['button', 'input', 'select', 'textarea', 'a', 'label', 'form']);
const classify = tag => TEXT.has(tag) ? 'text' : FIGURE.has(tag) ? 'figure' : CONTROL.has(tag) ? 'control' : 'container';

const walk = dir => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['node_modules', '.git'].includes(entry.name) ? [] : walk(full);
    return entry.isFile() && /\.(astro|mdx|html|js|mjs|tsx|ts)$/.test(entry.name) ? [full] : [];
  });
};
const files = ['src', 'js', 'karty'].flatMap(d => walk(path.join(ROOT, d)));
const texts = new Map(files.map(f => [f, fs.readFileSync(f, 'utf8')]));

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const pairs = new Map();
for (const ref of index.references) {
  for (const occ of ref.occurrences) {
    const anchor = (occ.anchor || '').trim();
    if (!anchor) continue;
    const key = `${occ.url}\u0000${anchor}`;
    if (!pairs.has(key)) pairs.set(key, { url: occ.url, anchor, owners: new Set(), occurrences: 0, refs: new Set() });
    const entry = pairs.get(key);
    entry.owners.add(occ.sourceOwner || '');
    entry.occurrences += 1;
    entry.refs.add(ref.id);
  }
}

const findOwner = (anchor, owners) => {
  const rx = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*?\\bid=["']${escapeRe(anchor)}["']`);
  const ordered = [...owners].filter(Boolean).map(o => path.resolve(ROOT, o));
  for (const file of [...ordered, ...texts.keys()]) {
    const text = texts.get(file);
    if (!text) continue;
    const m = text.match(rx);
    if (m) return { file: path.relative(ROOT, file), tag: m[1].toLowerCase() };
  }
  return null;
};

const rows = [];
for (const entry of pairs.values()) {
  const owner = findOwner(entry.anchor, entry.owners);
  rows.push({
    url: entry.url,
    anchor: entry.anchor,
    occurrences: entry.occurrences,
    references: [...entry.refs],
    tag: owner ? owner.tag : null,
    kind: owner ? classify(owner.tag) : 'unresolved',
    foundIn: owner ? owner.file : null,
  });
}

const byKind = {};
for (const row of rows) {
  byKind[row.kind] = byKind[row.kind] || { pairs: 0, occurrences: 0 };
  byKind[row.kind].pairs += 1;
  byKind[row.kind].occurrences += row.occurrences;
}
const figureAnchors = rows.filter(r => r.kind === 'figure');
const report = {
  generatedFrom: 'data/scripture-search-index.json',
  distinctPairs: rows.length,
  anchoredOccurrences: rows.reduce((n, r) => n + r.occurrences, 0),
  byKind,
  figureAnchors,
  nonTextAnchors: rows.filter(r => r.kind !== 'text'),
  verdict: figureAnchors.length === 0 ? 'every-anchor-textual' : 'figure-anchors-present',
};
fs.writeFileSync(path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-anchor-target-kind.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ verdict: report.verdict, distinctPairs: report.distinctPairs, byKind: report.byKind, figureAnchors: figureAnchors.map(r => `${r.url}#${r.anchor} [${r.tag}] occ=${r.occurrences}`) }, null, 2));
