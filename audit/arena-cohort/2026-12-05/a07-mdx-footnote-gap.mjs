#!/usr/bin/env node
// A07 — measure the MDX footnote-definition gap with explicit rules.
// 1. A reference is TAKEN FROM a footnote definition: a line matching `[ \t]{0,3}[^id]: ...`
//    in an .mdx file (exactly the shape the index builder masks).
// 2. A definition is RENDERED iff the body (all non-definition lines) contains a
//    `[^id]` marker, because GFM only emits a footnote when it is referenced.
// 3. A (route, ref) pair is COVERED iff the index already attributes that route to
//    that verse, or to a range containing it, or to its chapter.
// 4. Non-canonical works (1 Енох, Юбилеи, «Сопоставление», …) are excluded by
//    resolving the abbreviation against data/bible/books.json aliases only.
// Usage: node audit/arena-cohort/2026-12-05/a07-mdx-footnote-gap.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const readJson = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return walk(full);
  return entry.isFile() ? [full] : [];
});

const booksMeta = readJson('data/bible/books.json').books;
const aliasToBook = new Map();
for (const [bookId, meta] of Object.entries(booksMeta)) {
  for (const alias of meta.aliases ?? []) aliasToBook.set(alias.replace(/\.$/, '').replace(/\s+/g, ''), bookId);
}
const index = readJson('data/scripture-search-index.json');
const idsByRoute = new Map();
for (const ref of index.references) {
  for (const occ of ref.occurrences) {
    if (!idsByRoute.has(occ.url)) idsByRoute.set(occ.url, new Set());
    idsByRoute.get(occ.url).add(ref.id);
  }
}

// Route of an MDX article = the page that imports it.
const pages = walk(path.join(ROOT, 'src/pages')).filter(f => f.endsWith('.astro'));
const routeByMdx = new Map();
for (const page of pages) {
  const source = fs.readFileSync(page, 'utf8');
  for (const m of source.matchAll(/@\/content\/articles\/([^'"]+)\.mdx/g)) {
    let route = '/' + path.relative(path.join(ROOT, 'src/pages'), page).replace(/\\/g, '/');
    route = route.replace(/\/index\.astro$/, '/');
    if (!routeByMdx.has(m[1])) routeByMdx.set(m[1], route);
  }
}

function spanCovers(id, bookId, chapter, verse) {
  const [book, ...rest] = id.split(':');
  if (book !== bookId) return false;
  const key = rest.join(':').replace('–', '-');
  if (key.includes('-')) {
    const [a, b] = key.split('-');
    const parse = t => {
      const nums = t.match(/\d+/g)?.map(Number) ?? [];
      return nums.length > 1 ? { c: nums[0], v: nums[1] } : { c: chapter, v: nums[0] };
    };
    const from = a.includes(':') ? parse(a) : { c: Number(a), v: 0 };
    const to = b.includes(':') ? parse(b) : { c: Number(a), v: Number(b) };
    return (chapter > from.c || (chapter === from.c && verse >= from.v)) &&
           (chapter < to.c || (chapter === to.c && verse <= to.v));
  }
  if (key.includes(':')) {
    const [c, v] = key.split(':');
    return Number(c) === chapter && v === String(verse);
  }
  return Number(key) === chapter;
}

const refPattern = /([1-3]?\s?[А-ЯЁ][а-яё]+)\.?\s*(\d+)[:,]\s*(\d+)/g;
const mdxFiles = walk(path.join(ROOT, 'src/content/articles')).filter(f => f.endsWith('.mdx'));

const files = [];
const newPairs = new Set();
const coveredPairs = new Set();
const unresolved = new Set();
for (const file of mdxFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const definitions = new Map();
  const body = [];
  for (const line of text.split('\n')) {
    const def = line.match(/^[ \t]{0,3}\[\^([^\]]+)\]:\s*(.*)$/);
    if (def) definitions.set(def[1], def[2]);
    else body.push(line);
  }
  if (!definitions.size) continue;
  const bodyText = body.join('\n');
  const used = new Set([...bodyText.matchAll(/\[\^([^\]]+)\](?!:)/g)].map(m => m[1]));
  const slug = path.basename(file, '.mdx');
  const route = routeByMdx.get(slug) ?? null;
  const refs = new Map();
  for (const [id, definition] of definitions) {
    for (const m of definition.matchAll(refPattern)) {
      const book = aliasToBook.get(m[1].replace(/\s+/g, ''));
      if (!book) { unresolved.add(m[1].trim()); continue; }
      const key = `${book}:${m.group?.(0) ?? ''}`; // unused placeholder, kept explicit below
      const refId = `${book}:${m[2]}:${m[3]}`;
      refs.set(refId, {
        refId,
        definitionId: id,
        rendered: used.has(id),
        chapter: Number(m[2]),
        verse: Number(m[3]),
        book,
      });
    }
  }
  const routeIds = route ? (idsByRoute.get(route) ?? new Set()) : new Set();
  const entries = [...refs.values()].map(ref => {
    const covered = [...routeIds].some(id => spanCovers(id, ref.book, ref.chapter, ref.verse));
    const pairKey = `${route}\u0000${ref.refId}`;
    if (route) (covered ? coveredPairs : newPairs).add(pairKey);
    return { ...ref, covered };
  });
  files.push({
    file: path.relative(ROOT, file),
    route,
    definitions: definitions.size,
    renderedDefinitions: [...definitions.keys()].filter(id => used.has(id)).length,
    canonicalRefs: entries.length,
    renderedRefs: entries.filter(e => e.rendered).length,
    coveredRefs: entries.filter(e => e.covered).length,
    newRefs: entries.filter(e => !e.covered).length,
    entries,
  });
}

const report = {
  rules: [
    'reference taken from a footnote definition line masked by the index builder',
    'definition rendered iff its marker appears in body prose (GFM emits only referenced notes)',
    'pair covered iff the route already has that verse, a containing range, or the chapter',
    'abbreviations resolved only through data/bible/books.json aliases (non-canonical works excluded)',
  ],
  files,
  totals: {
    filesWithFootnoteDefinitions: files.length,
    definitions: files.reduce((n, f) => n + f.definitions, 0),
    canonicalRefs: files.reduce((n, f) => n + f.canonicalRefs, 0),
    refsInRenderedDefinitions: files.reduce((n, f) => n + f.renderedRefs, 0),
    coveredPairs: coveredPairs.size,
    newPairs: newPairs.size,
  },
  newPairs: [...newPairs].map(key => {
    const [route, refId] = key.split('\u0000');
    return { route, refId };
  }).sort((a, b) => a.route.localeCompare(b.route) || a.refId.localeCompare(b.refId)),
  unresolvedAbbreviations: [...unresolved].sort(),
};
const out = path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-mdx-footnote-gap.json');
fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ totals: report.totals, byFile: files.map(f => ({ file: f.file, route: f.route, defs: f.definitions, rendered: f.renderedDefinitions, refs: f.canonicalRefs, covered: f.coveredRefs, new: f.newRefs })) }, null, 2));
