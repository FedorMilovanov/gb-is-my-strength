// A07 SIFT · advisory verification of the 68 mechanical destination suggestions.
//
// For every defect destination in a07-host-defects.json the contract proposes a
// jump target. Those targets are chosen by a structural rule (preceding/following
// section), so nothing guarantees that the proposed section actually contains the
// quotation. This script checks that against the built pages and writes
// a07-defect-suggestions-verified.json, which the index owner can use instead of
// applying the 68 suggestions blindly.
//
// Section range = heading -> next heading of the same or higher level (subtree for
// `section`); everything is compared on normalised visible text, `script`/`style`
// excluded. Advisory only: no index, route or asset file is touched.
import fs from 'node:fs';
import path from 'node:path';
import * as parse5 from 'parse5';

const ROOT = process.cwd();
const defects = JSON.parse(fs.readFileSync('audit/arena-cohort/2026-12-05/a07-host-defects.json', 'utf8'));
const index = JSON.parse(fs.readFileSync('data/scripture-search-index.json', 'utf8'));
const decode = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)));
const norm = (s) => decode(s).toLowerCase().replace(/ё/g, 'е')
  .replace(/[«»"'.,;!?:()[\]{}–—-]/g, ' ').replace(/\s+/g, ' ').trim();

const SECTION = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section']);
const HEAD = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };

const occByKey = new Map();
for (const r of index.references) {
  for (const o of r.occurrences) {
    const k = `${o.url.replace(/\/+$/, '')}#${o.anchor || ''}`;
    if (!occByKey.has(k)) occByKey.set(k, []);
    occByKey.get(k).push(o.raw);
  }
}

const lead = new Map();
const pages = new Map();
function page(route) {
  const key = route.replace(/\/+$/, '') || '/';
  if (pages.has(key)) return pages.get(key);
  const file = path.join(ROOT, 'dist', key.replace(/^\/+/, ''), 'index.html');
  const map = new Map(); // id -> { tag, text } (text = section range or subtree)
  if (!fs.existsSync(file)) { pages.set(key, map); return map; }
  const doc = parse5.parse(fs.readFileSync(file, 'utf8'));

  // flatten to a linear list with an id marker, so a heading's range is easy
  const order = []; // { kind: 'id'|'text', id?, tag?, text? }
  const visit = (node, parentIdStack) => {
    const tag = (node.nodeName || '').toLowerCase();
    if (tag === 'script' || tag === 'style') return;
    if (tag === '#text') {
      const t = norm(node.value || '');
      if (t) order.push({ kind: 'text', text: t });
      return;
    }
    let id = null;
    if (node.attrs) for (const a of node.attrs) if (a.name === 'id' && a.value) { id = a.value; order.push({ kind: 'id', id, tag }); }
    for (const child of node.childNodes || []) visit(child, id ? [...parentIdStack, id] : parentIdStack);
  };
  visit(doc, []);

  let seenSection = false;
  const leadText = [];
  for (const n of order) {
    if (n.kind === 'id' && SECTION.has(n.tag)) seenSection = true;
    if (n.kind === 'text' && !seenSection) leadText.push(n.text);
  }
  lead.set(key, leadText.join(' '));

  // build section ranges: for each id marker, collect text until the next id
  // marker whose heading level is <= this one (or end); for non-heading section
  // elements the same rule is a safe over-approximation.
  for (let i = 0; i < order.length; i += 1) {
    const mark = order[i];
    if (mark.kind !== 'id') continue;
    const level = HEAD[mark.tag] || 6;
    let text = '';
    for (let j = i + 1; j < order.length; j += 1) {
      const n = order[j];
      if (n.kind === 'id') {
        const nextLevel = HEAD[n.tag] || 6;
        if (nextLevel <= level) break;
        continue;
      }
      text += ` ${n.text}`;
    }
    if (!map.has(mark.id)) map.set(mark.id, { tag: mark.tag, text: text.trim() });
  }
  pages.set(key, map);
  return map;
}

let occTotal = 0, occOk = 0;
let defectsFull = 0, defectsPartial = 0, defectsNone = 0;
const problems = [];
const perKind = new Map();

for (const d of defects.destinations.filter((x) => x.defect)) {
  const route = d.route.replace(/\/+$/, '');
  const raws = occByKey.get(`${route}#${d.anchor || ''}`) || [];
  const map = page(route);
  const sug = d.suggestion || {};
  const target = map.get(sug.anchor || '');
  let ok = 0, bad = [];
  for (const raw of raws) {
    occTotal += 1;
    const nr = norm(raw);
    if (target && nr && target.text.includes(nr)) { ok += 1; occOk += 1; } else bad.push(raw);
  }
  const k = d.kind;
  if (!perKind.has(k)) perKind.set(k, { full: 0, partial: 0, none: 0, occ: 0, occOk: 0 });
  const bucket = perKind.get(k);
  bucket.occ += raws.length; bucket.occOk += ok;
  if (raws.length && ok === raws.length) { defectsFull += 1; bucket.full += 1; }
  else if (ok > 0) { defectsPartial += 1; bucket.partial += 1; }
  else { defectsNone += 1; bucket.none += 1; }
  if (ok !== raws.length) problems.push({ route: d.route, anchor: d.anchor, kind: d.kind, sug: sug.anchor, sugTag: sug.tag, ok, total: raws.length, missed: bad.slice(0, 3) });
}

console.log('defect destinations            ', defectsFull + defectsPartial + defectsNone);
console.log('  suggestion contains every quote', defectsFull);
console.log('  contains some                    ', defectsPartial);
console.log('  contains none                    ', defectsNone);
console.log('occurrences checked            ', occTotal, '| inside suggested section', occOk, `(${(100 * occOk / occTotal).toFixed(1)} %)`);
console.log('by defect kind:');
for (const [k, v] of perKind) console.log(`  ${k.padEnd(20)} destinations ${v.full}/${v.partial}/${v.none}  occurrences ${v.occOk}/${v.occ}`);
console.log('problems (first 12):');
for (const p of problems.slice(0, 12)) console.log(' ', p.route + '#' + p.anchor, `(${p.kind})`, '→ sug', p.sug, `(${p.sugTag})`, `${p.ok}/${p.total}`, JSON.stringify(p.missed));

// ---- second pass: for suggestions that do not contain the quotation, is there a
// section that does? Report the tightest candidates so the owner is not handed a
// suggestion that is known to be wrong.
const report = [];
for (const d of defects.destinations.filter((x) => x.defect)) {
  const route = d.route.replace(/\/+$/, '');
  const raws = occByKey.get(`${route}#${d.anchor || ''}`) || [];
  const map = page(route);
  const sug = d.suggestion || {};
  const target = map.get(sug.anchor || '');
  const verifiedOcc = raws.filter((raw) => target && target.text.includes(norm(raw))).length;
  const entry = {
    route: d.route,
    anchor: d.anchor,
    kind: d.kind,
    occurrences: raws.length,
    suggestion: { anchor: sug.anchor, tag: sug.tag, rule: sug.rule },
    verified: verifiedOcc === raws.length,
    verifiedOccurrences: verifiedOcc,
  };
  if (!entry.verified) {
    const candidates = [];
    for (const [id, info] of map) {
      if (!id || id === sug.anchor) continue;
      if (!SECTION.has(info.tag)) continue;              // only real sections can be anchors
      const covers = raws.filter((raw) => info.text.includes(norm(raw))).length;
      if (covers) candidates.push({ id, tag: info.tag, covers, size: info.text.length });
    }
    candidates.sort((a, b) => b.covers - a.covers || a.size - b.size);
    entry.sectionCandidates = candidates.slice(0, 4);
    entry.position = candidates.length ? 'inside-some-section' : (lead.has(route) && raws.some((raw) => lead.get(route).includes(norm(raw))) ? 'before-first-section' : 'not-found-as-section-text');
  }
  report.push(entry);
}

if (true) {
  fs.writeFileSync(
    'audit/arena-cohort/2026-12-05/a07-defect-suggestions-verified.json',
    JSON.stringify({
      generatedBy: 'A07 SIFT · audit/arena-cohort/2026-12-05/a07-verify-suggestions.mjs',
      method: 'suggestion section range = heading -> next heading of same or higher level; verified = every quotation of the destination is inside that range',
      base: 'main 3ac3f5f33 + lane commits, dist 114 pages',
      totals: {
        defects: report.length,
        verified: report.filter((r) => r.verified).length,
        unverified: report.filter((r) => !r.verified).length,
        occurrences: report.reduce((a, r) => a + r.occurrences, 0),
        occurrencesVerified: report.reduce((a, r) => a + r.verifiedOccurrences, 0),
      },
      defects: report,
    }, null, 1) + '\n',
  );
  console.log('written: audit/arena-cohort/2026-12-05/a07-defect-suggestions-verified.json');
}

const unverified = report.filter((r) => !r.verified);
console.log('\nunverified suggestions:', unverified.length);
for (const u of unverified) {
  console.log(' ', u.route + '#' + u.anchor, `[${u.kind}]`, `sug ${u.suggestion.anchor}`, `${u.verifiedOccurrences}/${u.occurrences}`,
    '→', u.position, u.sectionCandidates && u.sectionCandidates.length ? u.sectionCandidates.map((c) => `${c.id}(${c.tag},${c.covers}/${u.occurrences})`).join(', ') : '');
}
