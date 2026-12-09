// A07 SIFT · are the 68 defect destinations fixable by changing the anchor alone?
//
// For every defect destination: is there an id that already exists on the built
// page whose range contains EVERY quotation of that destination? Range = heading ->
// next heading of the same or higher level; subtree for <section>. If yes, the
// anchor can be moved without touching content; if no, the page needs an id (or the
// row needs to be split), which is a content decision.
//
// Each candidate is also marked `admissible` (same rule the contract applies to a
// destination: h1-h6, <section>, a self-named <figure>/container) and `hidden`
// (inside a closed <details>, hidden, aria-hidden="true", inert or <template>), so a
// candidate that would itself be a defect cannot be handed over as "the fix".
//
// Advisory: writes a JSON for the index owner, changes nothing.
// Of the 68 defect destinations, how many can be fixed by pointing the anchor at
// an id that ALREADY exists on the page and contains the quotation, and how many
// need a content edit? Report is per destination, with candidates.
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

const HEAD = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };

const occByKey = new Map();
for (const r of index.references) {
  for (const o of r.occurrences) {
    const k = `${o.url.replace(/\/+$/, '')}#${o.anchor || ''}`;
    if (!occByKey.has(k)) occByKey.set(k, []);
    occByKey.get(k).push(o.raw);
  }
}

const cache = new Map();
function pageFor(route) {
  const key = route.replace(/\/+$/, '') || '/';
  if (cache.has(key)) return cache.get(key);
  const file = path.join(ROOT, 'dist', key.replace(/^\/+/, ''), 'index.html');
  const ranges = new Map(); // id -> normalised text of its range
  const meta = new Map();   // id -> { tag, admissible, hidden }
  const packed = { ranges, meta };
  if (!fs.existsSync(file)) { cache.set(key, packed); return packed; }
  const doc = parse5.parse(fs.readFileSync(file, 'utf8'));

  // linear order of id markers and text, for heading ranges
  const order = [];
  const stack = [];
  const sectionText = new Map();
  const isHiddenChain = () => stack.some((s) => s.hidden);
  const visit = (node) => {
    const tag = (node.nodeName || '').toLowerCase();
    if (tag === 'script' || tag === 'style') return;
    let id = null;
    if (node.attrs) for (const a of node.attrs) if (a.name === 'id' && a.value) id = a.value;
    if (tag === '#text') {
      const t = norm(node.value || '');
      if (t) {
        order.push({ kind: 'text', text: t });
        for (const s of stack) if (s.id) sectionText.set(s.id, `${sectionText.get(s.id) || ''} ${t}`);
      }
      return;
    }
    const attrs = node.attrs || [];
    const named = attrs.some((a) => (a.name === 'aria-label' || a.name === 'aria-labelledby') && String(a.value || '').trim());
    let figcaption = false;
    if (tag === 'figure') {
      const walk = (n) => { for (const c of n.childNodes || []) { if ((c.nodeName || '').toLowerCase() === 'figcaption') { figcaption = true; return; } walk(c); } };
      walk(node);
    }
    const role = (attrs.find((a) => a.name === 'role') || {}).value || '';
    const admissible = Boolean(HEAD[tag]) || tag === 'section'
      || (tag === 'figure' && (named || figcaption))
      || (named && /region|dialog|tabpanel|group/.test(role));
    const hidden = (
      (tag === 'details' && !attrs.some((a) => a.name === 'open'))
      || attrs.some((a) => a.name === 'hidden')
      || attrs.some((a) => a.name === 'aria-hidden' && String(a.value).toLowerCase() === 'true')
      || attrs.some((a) => a.name === 'inert')
      || tag === 'template'
    );
    if (id) {
      order.push({ kind: 'id', id, tag });
      meta.set(id, { tag, admissible, hidden: isHiddenChain() || hidden });
    }
    stack.push({ id, tag, hidden });
    if (id && tag === 'section') stack.push({ id, tag });
    for (const child of node.childNodes || []) visit(child);
    if (id && tag === 'section') stack.pop();
    stack.pop();
  };
  visit(doc);

  for (let i = 0; i < order.length; i += 1) {
    const m = order[i];
    if (m.kind !== 'id') continue;
    if (!HEAD[m.tag]) continue; // headings handled positionally; sections by subtree
    const level = HEAD[m.tag];
    let text = '';
    for (let j = i + 1; j < order.length; j += 1) {
      const n = order[j];
      if (n.kind === 'id') { if (HEAD[n.tag] && HEAD[n.tag] <= level) break; continue; }
      text += ` ${n.text}`;
    }
    ranges.set(m.id, text.trim());
  }
  for (const [id, text] of sectionText) if (!ranges.has(id)) ranges.set(id, text.trim());
  cache.set(key, packed);
  return packed;
}

let fixable = 0, contentEdit = 0;
const rows = [];
for (const d of defects.destinations.filter((x) => x.defect)) {
  const route = d.route.replace(/\/+$/, '');
  const raws = (occByKey.get(`${route}#${d.anchor || ''}`) || []).map(norm).filter(Boolean);
  const packed = pageFor(route);
  const { ranges, meta } = packed;
  const candidates = [];
  for (const [id, text] of ranges) {
    if (!id || id === d.anchor) continue;
    if (!text) continue;
    const covers = raws.filter((raw) => text.includes(raw)).length;
    if (covers === raws.length && raws.length) {
      const m = meta.get(id) || {};
      candidates.push({ id, tag: m.tag || '?', admissible: Boolean(m.admissible), hidden: Boolean(m.hidden), covers, size: text.length });
    }
  }
  candidates.sort((a, b) => a.size - b.size);
  const usable = candidates.filter((c) => c.admissible && !c.hidden);
  if (usable.length) fixable += 1; else {
    contentEdit += 1;
    const best = [...ranges.entries()].filter(([id]) => id && id !== d.anchor).map(([id, text]) => ({ id, covers: raws.filter((raw) => text.includes(raw)).length })).sort((a, b) => b.covers - a.covers)[0];
    console.log(`  [content edit] ${d.route}#${d.anchor} quotes=${raws.length} best=${best ? best.id + ' covers ' + best.covers : 'none'}`);
  }
  rows.push({
    route: d.route,
    anchor: d.anchor,
    kind: d.kind,
    occurrences: raws.length,
    tightestIsAdmissible: Boolean(candidates[0] && candidates[0].admissible && !candidates[0].hidden),
    candidates: candidates.slice(0, 4),
  });
}

console.log('defect destinations        ', fixable + contentEdit);
console.log('  anchor change suffices   ', fixable, '(an existing admissible, visible id contains every quotation)');
console.log('  content edit required    ', contentEdit, '(no admissible id contains them)');
const tightAdmissible = rows.filter((r) => r.candidates.length && r.tightestIsAdmissible).length;
console.log('    of which the TIGHTEST id is admissible', tightAdmissible, '| a wider admissible section is needed for', fixable - tightAdmissible);
const byKind = new Map();
for (const r of rows) {
  if (!byKind.has(r.kind)) byKind.set(r.kind, { fix: 0, edit: 0 });
  const b = byKind.get(r.kind);
  if (r.candidates.length) b.fix += 1; else b.edit += 1;
}
for (const [k, v] of byKind) console.log(`  ${k.padEnd(20)} fixable ${v.fix} / content ${v.edit}`);
console.log('\nno-candidate rows:');
for (const r of rows.filter((x) => !x.candidates.length)) console.log('  ', r.route + '#' + r.anchor, `(${r.kind}, ${r.occurrences} цитат)`);
console.log('\nsample fixable rows (tightest candidate):');
for (const r of rows.filter((x) => x.candidates.length).slice(0, 10)) console.log('  ', r.route + '#' + r.anchor, '→', r.candidates[0].id);

if (true) {
  fs.writeFileSync('audit/arena-cohort/2026-12-05/a07-defects-fixability.json', JSON.stringify({
    generatedBy: 'A07 SIFT · audit/arena-cohort/2026-12-05/a07-defects-fixability.mjs',
    method: 'for each defect destination: does any existing id on the built page have a range (heading -> next heading of same or higher level; subtree for <section>) that contains every quotation of that destination?',
    totals: {
      defects: fixable + contentEdit,
      fixableByAnchor: fixable,
      tightestAdmissible: rows.filter((r) => r.candidates.length && r.tightestIsAdmissible).length,
      needsContentEdit: contentEdit,
    },
    defects: rows,
  }, null, 1) + '\n');
  console.log('\nwritten: audit/arena-cohort/2026-12-05/a07-defects-fixability.json');
}
