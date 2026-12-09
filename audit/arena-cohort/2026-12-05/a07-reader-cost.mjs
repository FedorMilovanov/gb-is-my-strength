/**
 * a07-reader-cost.mjs — separate "the contract is unhappy" from "the reader pays".
 *
 * §AR answered "can this anchor be fixed by changing the anchor". It did not
 * answer "what does the reader actually experience today", and after §AU the two
 * questions stopped being the same: the 20 accordion rows are readable in both
 * states, so a defect count alone overstates the cost.
 *
 * For every defect row this measures, on the built page:
 *   - the tightest candidate id that is admissible AND covers every quotation;
 *   - its rank among section-like ids (<h1..h6>, <section>) in document order,
 *     which is the proxy for "how many sections the reader has to scan" when the
 *     anchor lands on the page root;
 *   - that section's size in characters.
 *
 * Inputs : a07-defects-fixability.json, dist/<route>/index.html
 * Output : a07-reader-cost.json + a table on stdout
 *
 * Run: PATH=<node>=24 node audit/arena-cohort/2026-12-05/a07-reader-cost.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const defects = JSON.parse(fs.readFileSync(path.join(here, 'a07-defects-fixability.json'), 'utf8')).defects;

const median = values => {
  const s = [...values].sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const sectionIds = html => [...html.matchAll(/<(h[1-6]|section)\b[^>]*\bid="([^"]+)"/gi)].map(m => m[2]);
const pageCache = new Map();
const pageSections = route => {
  if (!pageCache.has(route)) {
    const file = path.join(root, 'dist', route.replace(/^\//, ''), 'index.html');
    pageCache.set(route, sectionIds(fs.readFileSync(file, 'utf8')));
  }
  return pageCache.get(route);
};

const rows = [];
for (const defect of defects) {
  const covering = defect.candidates.find(c => c.admissible && c.covers === defect.occurrences) ?? null;
  const order = pageSections(defect.route);
  const rank = covering && order.includes(covering.id) ? order.indexOf(covering.id) + 1 : null;
  rows.push({
    route: defect.route,
    anchor: defect.anchor,
    kind: defect.kind,
    occurrences: defect.occurrences,
    coveringId: covering?.id ?? null,
    coveringTag: covering?.tag ?? null,
    coveringSize: covering?.size ?? null,
    rank,
    sectionsOnPage: order.length,
  });
}

const kinds = [...new Set(rows.map(r => r.kind))];
const byKind = Object.fromEntries(kinds.map(kind => {
  const subset = rows.filter(r => r.kind === kind);
  const ranks = subset.map(r => r.rank).filter(Boolean);
  return [kind, {
    rows: subset.length,
    withCoveringSection: subset.filter(r => r.coveringId).length,
    rankMedian: median(ranks),
    rankMax: ranks.length ? Math.max(...ranks) : null,
    coveringSizeMedian: median(subset.map(r => r.coveringSize).filter(Boolean)),
  }];
}));

const documentRoot = rows.filter(r => r.kind === 'document-root');
const out = {
  generatedAt: new Date().toISOString(),
  method: 'rank = position of the tightest covering admissible id among <h1..h6|section id> in document order; a proxy for reader scanning cost, not a layout measurement',
  rows: rows.length,
  byKind,
  documentRootBeyondFirstScreen: documentRoot
    .filter(r => r.rank && r.rank >= 5)
    .map(r => ({ route: r.route, coveringId: r.coveringId, rank: r.rank, sectionsOnPage: r.sectionsOnPage })),
  details: rows,
};
fs.writeFileSync(path.join(here, 'a07-reader-cost.json'), JSON.stringify(out, null, 2) + '\n');

console.log(`rows ${out.rows}`);
for (const [kind, v] of Object.entries(byKind)) {
  console.log(`  ${kind.padEnd(22)} ${String(v.rows).padStart(2)} rows | covering section ${String(v.withCoveringSection).padStart(2)} | rank median ${v.rankMedian ?? '-'} max ${v.rankMax ?? '-'} | size median ${v.coveringSizeMedian ?? '-'}`);
}
console.log(`document-root with rank >= 5: ${out.documentRootBeyondFirstScreen.length}`);
for (const r of out.documentRootBeyondFirstScreen) console.log(`  ${r.route} ${r.coveringId} ${r.rank}/${r.sectionsOnPage}`);
