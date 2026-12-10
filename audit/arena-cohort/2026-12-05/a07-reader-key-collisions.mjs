#!/usr/bin/env node
// A07 — which index labels can a reader actually reach through exact-reference search?
// Reproduces the reader's own key normalisation from js/search.js (N, $, __gbScriptureKey),
// groups the index labels by that key, and reports every group where two references collapse
// to one key. For those, js/search.js returns the first match in references order, so the
// others are unreachable and the card shown carries the wrong label.
// Also simulates a strict tie-break (keep ':' and '-') to show what the reader should get.
// Usage: node audit/arena-cohort/2026-12-05/a07-reader-key-collisions.mjs [repoRoot]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const searchSource = fs.readFileSync(path.join(ROOT, 'js/search.js'), 'utf8');

// Book alias map as shipped (object literal without nested braces).
const aliasMap = JSON.parse('{' + searchSource.match(/BK=\{([^}]*)\}/)[1] + '}');

// Transcribed verbatim from js/search.js: N, $, __gbScriptureKey.
const N = value => String(value || '')
  .toLowerCase()
  .replace(/ё/g, 'е')
  .replace(/[«»"'.,;!?:()\[\]{}–—-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const looseKey = value => N(value)
  .replace(/[:.–—-]/g, ' ')
  .split(/\s+/)
  .map(token => aliasMap[token] || token)
  .join(' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/(^|\s)(иисус|иеремии|евангелие|от)(?=\s|$)/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// Tie-break key: identical, except a verse colon and a range dash stay distinct.
const strictKey = value => String(value || '')
  .toLowerCase()
  .replace(/ё/g, 'е')
  .replace(/[«»"'.,;!?()\[\]{}]/g, ' ')
  .replace(/[–—−]/g, '-')
  .replace(/\s*:\s*/g, ':')
  .split(/\s+/)
  .map(token => aliasMap[token] || token)
  .join(' ')
  .trim();

const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scripture-search-index.json'), 'utf8'));
const groups = new Map();
index.references.forEach((reference, position) => {
  const key = looseKey(reference.label);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push({
    position,
    id: reference.id,
    label: reference.label,
    strict: strictKey(reference.label),
    occurrences: reference.occurrences.length,
    urls: [...new Set(reference.occurrences.map(o => o.url))].slice(0, 4),
  });
});

const collisions = [...groups.entries()]
  .filter(([, members]) => members.length > 1)
  .map(([key, members]) => ({
    key,
    winner: members[0].id,
    colliding: members.map(m => ({
      id: m.id,
      label: m.label,
      indexPosition: m.position,
      occurrences: m.occurrences,
      urls: m.urls,
      reachable: m.id === members[0].id,
      resolvedByStrictKey: new Set(members.map(x => x.strict)).size === members.length,
    })),
  }));

const report = {
  generatedFrom: ['js/search.js', 'data/scripture-search-index.json'],
  aliasesInReaderMap: Object.keys(aliasMap).length,
  references: index.references.length,
  distinctLooseKeys: groups.size,
  collisions,
  verdict: collisions.length === 0 ? 'every-label-reachable' : 'collisions-found',
};
fs.writeFileSync(path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-reader-key-collisions.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  verdict: report.verdict,
  references: report.references,
  distinctLooseKeys: report.distinctLooseKeys,
  collisions: report.collisions.map(c => ({
    key: c.key,
    winner: c.winner,
    rows: c.colliding.map(r => `${r.id} "${r.label}" occ=${r.occurrences} pos=${r.indexPosition} reachable=${r.reachable} strictSplits=${r.resolvedByStrictKey}`),
  })),
}, null, 2));
