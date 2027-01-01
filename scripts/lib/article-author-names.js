'use strict';

// S15. Inspect authored prose and display labels, never rewrite a path, id or quote.
const { parseFragment } = require('parse5');
const fields = new Set(['alt', 'title', 'aria-label', 'data-tip', 'data-term', 'data-label', 'caption', 'description']);
const ignored = new Set(['script', 'style', 'code', 'pre', 'svg']);
const inline = new Set(['b', 'i', 'em', 'strong', 'span', 'wbr', 'small', 'a', 'abbr', 'mark', 'sup', 'sub']);
const spelling = /(?<![\p{L}\p{N}_])мак[\s\p{Pd}\u00ad\u200b\u2060\ufeff\u2212]*артур(ом|[аеу])?(?![\p{L}\p{N}_])/giu;
function authorNameFindings(source) {
  const clean = source
    .replace(/^\s*\x60\x60\x60[^\n]*\n[\s\S]*?^\s*\x60\x60\x60\s*$/gm, ' ')
    .replace(/\x60[^\x60\n]*\x60/g, ' ')
    .replace(/(!?\[[^\]\n]*\])\([^\n)]*\)/gu, '$1')
    .replace(/https?:\/\/[^\s"'<>]+/gu, ' ');
  const root = parseFragment(clean);
  const chunks = [], labels = [];
  function visit(node) {
    if (ignored.has(node.tagName)) return;
    if (node.nodeName === '#text') { chunks.push(node.value); return; }
    for (const { name, value } of node.attrs || []) if (fields.has(name)) labels.push(value);
    const boundary = !inline.has(node.tagName);
    if (boundary) chunks.push('\0');
    for (const child of node.childNodes || []) visit(child);
    if (boundary) chunks.push('\0');
  }
  visit(root);
  const text = [chunks.join(''), ...labels].join('\0');
  const output = [];
  for (const match of text.matchAll(spelling)) {
    const expected = 'МакАртур' + (match[1] || '').toLowerCase();
    if (match[0] === expected) continue;
    const prefix = text.slice(0, match.index);
    // S15 concerns the theologian. Do not silently normalize a named namesake.
    if (/(?:Дуглас(?:ом|[аеу])?|Роберт(?:ом|[аеу])?\s+Стюарт(?:ом|[аеу])?)\s+$/iu.test(prefix)) continue;
    const context = text.slice(Math.max(0, match.index - 36), match.index + match[0].length + 33)
      .replace(/[\s\0]+/gu, ' ').trim();
    output.push({ found: match[0], expected, context });
  }
  return output;
}
module.exports = { authorNameFindings };
