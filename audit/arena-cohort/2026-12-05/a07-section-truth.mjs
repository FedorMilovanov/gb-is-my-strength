import fs from 'node:fs';
import path from 'node:path';
import * as parse5 from '/home/user/gb-is-my-strength/node_modules/parse5/dist/index.js';

const ROOT = '/home/user/gb-is-my-strength';
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));
const file = (r) => path.join(ROOT, 'dist', r.replace(/^\/+/, ''), 'index.html');

const decode = (s) => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)));
const norm = (s) => decode(s).toLowerCase().replace(/ё/g, 'е').replace(/[«»"'.,;!?:()[\]{}–—-]/g, ' ').replace(/\s+/g, ' ').trim();

const HEAD_LEVEL = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };

function buildPage(route) {
  const f = file(route);
  if (!fs.existsSync(f)) return null;
  const doc = parse5.parse(fs.readFileSync(f, 'utf8'));

  // linear text with per-heading offsets
  let text = '';
  const headings = []; // { level, offset }
  const byId = new Map(); // id -> { tag, offset, subtreeText, insideFaqClosed }

  const textOf = (node) => {
    let out = '';
    const walk = (n) => {
      if (n.nodeName === '#text') { out += n.value; return; }
      if (n.nodeName === 'script' || n.nodeName === 'style') return;
      for (const c of n.childNodes || []) walk(c);
    };
    walk(node);
    return out;
  };

  const visit = (node, ancestors) => {
    const tag = String(node.nodeName || '').toLowerCase();
    const attrs = node.attrs || [];
    const idAttr = attrs.find((a) => a.name === 'id');
    const level = HEAD_LEVEL[tag] || null;
    if (level) headings.push({ level, offset: text.length });
    if (idAttr) {
      const cls = String((attrs.find((a) => a.name === 'class') || {}).value || '');
      const parentClasses = ancestors.map((a) => String(((a.attrs || []).find((x) => x.name === 'class') || {}).value || ''));
      byId.set(idAttr.value, {
        tag,
        offset: text.length,
        subtreeText: textOf(node),
        inClosedFaq: parentClasses.some((c) => /(?:^|\s)faq-accordion__body(?:\s|$)/u.test(c)),
        isHeading: Boolean(level),
      });
    }
    const next = [...ancestors, node];
    for (const child of node.childNodes || []) {
      if (child.nodeName === '#text') { text += child.value; continue; }
      if (child.nodeName === 'script' || child.nodeName === 'style') continue;
      visit(child, next);
    }
  };
  visit(doc, []);

  // section span for a heading: until next heading of level <= level
  const sectionText = (offset, level) => {
    let end = text.length;
    for (const h of headings) {
      if (h.offset > offset && h.level <= level) { end = h.offset; break; }
    }
    return text.slice(offset, end);
  };

  return { text, byId, sectionText };
}

const dests = new Map();
for (const ref of index.references) {
  for (const occ of ref.occurrences) {
    if (!occ.anchor) continue;
    const key = occ.url + '#' + occ.anchor;
    if (!dests.has(key)) dests.set(key, { url: occ.url, anchor: occ.anchor, w: 0, raws: new Set(), nonMeta: false });
    const d = dests.get(key);
    d.w += 1;
    if (norm(occ.raw)) d.raws.add(norm(occ.raw));
    if (occ.sourceKind !== 'manifest-metadata') d.nonMeta = true;
  }
}

const SECTION_LIKE = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'figure']);
const cache = new Map();
const page = (r) => { if (!cache.has(r)) cache.set(r, buildPage(r)); return cache.get(r); };

const stats = { sectionDests: 0, sectionW: 0, metaOnly: 0, allRaws: 0, someRaws: 0, noRaws: 0, missingHost: 0 };
const failures = [];

for (const [key, d] of dests) {
  const p = page(d.url);
  if (!p) continue;
  const host = p.byId.get(d.anchor);
  if (!host) { stats.missingHost += 1; continue; }
  if (!SECTION_LIKE.has(host.tag)) continue;
  if (!d.nonMeta) { stats.metaOnly += 1; continue; }

  stats.sectionDests += 1;
  stats.sectionW += d.w;

  const haystack = norm(host.isHeading ? p.sectionText(host.offset, HEAD_LEVEL[host.tag]) : host.subtreeText);
  const raws = [...d.raws].filter(Boolean);
  const found = raws.filter((r) => haystack.includes(r)).length;
  if (found === raws.length) stats.allRaws += 1;
  else if (found > 0) stats.someRaws += 1;
  else { stats.noRaws += 1; if (failures.length < 12) failures.push({ key, tag: host.tag, raws: raws.slice(0, 2) }); }
}

const pct = (n) => ((n / stats.sectionDests) * 100).toFixed(1) + ' %';
console.log(JSON.stringify({
  section_like_destinations: stats.sectionDests,
  weight: stats.sectionW,
  excluded_manifest_only: stats.metaOnly,
  all_raws_inside_section: `${stats.allRaws} (${pct(stats.allRaws)})`,
  some_raws_inside_section: `${stats.someRaws} (${pct(stats.someRaws)})`,
  no_raw_inside_section: `${stats.noRaws} (${pct(stats.noRaws)})`,
  host_missing: stats.missingHost,
  examples_without_raw: failures,
}, null, 1));
