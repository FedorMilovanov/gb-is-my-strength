// E3 — text search drops ~half of Scripture deep links through a constant mismatch.
// Run: node docs/reviews/super-max-grandmaster/2026-12-06/evidence/e3-anchor-cutoff.mjs
import fs from 'node:fs';
import path from 'node:path';
const ROOT = new URL('../../../../../../', import.meta.url).pathname;

const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));
let occ = 0, nul = 0;
for (const r of idx.references) for (const o of r.occurrences || []) { occ++; if (!o.anchor) nul++; }
console.log(`index: ${idx.references.length} references, ${occ} occurrences, ${nul} anchor:null (${((nul / occ) * 100).toFixed(1)}%)`);

// reproduce the mismatch offline with the same predicate the generator uses
function nearest(src, offset, scanBack, accept) {
  const w = src.slice(Math.max(0, offset - scanBack), offset);
  const tag = /<[a-zA-Z][^<>]*>/g;
  let m, last = null;
  if (/^<[A-Z]/.test(w.slice(-40))) return null;
  while ((m = tag.exec(w))) {
    if (/^<[A-Z]/.test(m[0])) continue;
    const a = /\sid\s*=\s*("([^"]*)"|'([^']*)')/.exec(m[0]);
    if (!a) continue;
    last = { id: a[2] ?? a[3], end: m.index + m[0].length };
  }
  if (!last) return null;
  return w.length - last.end > accept ? null : last.id;
}

const file = path.join(ROOT, 'src/components/article-pilots/lot/LotSectionChoiceAndRescue.astro');
const src = fs.readFileSync(file, 'utf8');
const idPos = src.indexOf('sec-choice');
const refPos = src.search(/Быт\.?\s*14:12/);
console.log(`\n${path.relative(ROOT, file)}`);
console.log(`  id "sec-choice" @${idPos}  ref "Быт 14:12" @${refPos}  gap=${refPos - idPos}`);
for (const [scan, accept] of [[1800, 1200], [1800, 1800], [1800, 2400]]) {
  console.log(`  scanBack=${scan} accept=${accept} -> ${JSON.stringify(nearest(src, refPos, scan, accept))}`);
}
console.log('\n=> generator scans 1800 chars but accepts only 1200: lines 252 and 270 of scripts/build-scripture-occurrence-index.mjs');
