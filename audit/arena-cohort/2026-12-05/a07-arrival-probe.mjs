/**
 * a07-arrival-probe.mjs — what is actually on screen when one of these anchors is
 * followed?
 *
 * §AR measured whether an anchor can be replaced; §AU/§AV measured the accordion
 * class; this probe covers the remaining 15 non-root destinations (11 inline,
 * 1 container, 3 control). The contract calls them defects because the target is
 * not a section-like host. That is a statement about the promise, not about
 * whether the quoted text is readable on arrival — those are different questions
 * and the answer differs per row.
 *
 * For each row, on the built page:
 *   - the target element and its own visible text;
 *   - the nearest block ancestor that carries text (the paragraph/list item the
 *     reader would be looking at) and its first 100 characters;
 *   - the nearest preceding heading (how far inside a section the target sits);
 *   - hidden/inert/closed-details ancestry;
 *   - for control rows, the state after installing the shipped FAQ runtime, since
 *     landing on a FAQ question button is not the same as landing in its answer.
 *
 * Limits: jsdom has no layout, no CSS cascade and no scrolling. "Text present in
 * the ancestor" is not "text visible on screen"; nothing here measures pixels.
 *
 * Run: PATH=<node>=24 node audit/arena-cohort/2026-12-05/a07-arrival-probe.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const defects = JSON.parse(fs.readFileSync(path.join(here, 'a07-host-defects.json'), 'utf8'));
const rows = (defects.destinations ?? defects).filter(r => ['inline', 'container', 'control'].includes(r.kind));
const modulePath = path.join(root, 'src/runtime/article-faq-accordion.js');
const BLOCK = new Set(['P', 'LI', 'FIGURE', 'DIV', 'SECTION', 'ARTICLE', 'UL', 'OL', 'TD', 'BLOCKQUOTE', 'MAIN']);
const text = el => (el?.textContent ?? '').replace(/\s+/gu, ' ').trim();
const clip = (s, n = 100) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

const results = [];
for (const [index, row] of rows.entries()) {
  const file = path.join(root, 'dist', row.route.replace(/^\//, ''), 'index.html');
  const dom = new JSDOM(fs.readFileSync(file, 'utf8'), {
    url: `https://example.test${row.route}#${row.anchor}`, pretendToBeVisual: true, runScripts: 'outside-only',
  });
  const { window } = dom;
  const doc = window.document;
  const target = doc.getElementById(row.anchor);

  // Nearest ancestor that itself carries readable prose (>= 40 chars). Walk up
  // from the target; stop at <body>. The reader landing here looks at this block.
  let block = target;
  while (block && block !== doc.body && text(block).length < 40) block = block.parentElement;
  if (!block || block === doc.body) block = null;
  const blockText = text(block ?? target);

  // Nearest preceding heading in document order (not "inside the same parent"),
  // which is what a reader would scroll past on the way in.
  let heading = null;
  for (const candidate of doc.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    if (candidate === target) continue;
    const position = target.compareDocumentPosition(candidate);
    if (position & window.Node.DOCUMENT_POSITION_PRECEDING) heading = candidate;
    else if (position & window.Node.DOCUMENT_POSITION_FOLLOWING) break;
  }

  const ancestry = [];
  for (let node = target; node && node !== doc.documentElement; node = node.parentElement) {
    if (node.hasAttribute?.('hidden')) ancestry.push('hidden');
    if (node.getAttribute?.('aria-hidden') === 'true') ancestry.push('aria-hidden=true');
    if (node.hasAttribute?.('inert')) ancestry.push('inert');
    if (node.tagName === 'DETAILS' && !node.hasAttribute('open')) ancestry.push('details-closed');
  }

  let faqAfter = null;
  if (row.kind === 'control') {
    const g = globalThis;
    const saved = Object.fromEntries(['window', 'document', 'location', 'requestAnimationFrame', 'cancelAnimationFrame']
      .map(k => [k, Object.getOwnPropertyDescriptor(g, k)]));
    g.window = window; g.document = doc; g.location = window.location;
    g.requestAnimationFrame = window.requestAnimationFrame?.bind(window) ?? (cb => setTimeout(cb, 0));
    g.cancelAnimationFrame = window.cancelAnimationFrame?.bind(window) ?? clearTimeout;
    const mod = await import(pathToFileURL(modulePath).href + `?arrival=${index}`);
    try { mod.installArticleFaqAccordions(); } catch (_) { /* state below still readable */ }
    const item = target.closest('.faq-accordion__item');
    const controls = target.getAttribute('aria-controls');
    const body = controls ? doc.getElementById(controls) : null;
    faqAfter = {
      itemIsOpen: Boolean(item?.classList.contains('is-open')),
      targetDisabled: target.hasAttribute('disabled') || target.disabled,
      answerInert: body ? body.hasAttribute('inert') : null,
      answerTextLength: body ? text(body).length : null,
    };
    for (const [k, d] of Object.entries(saved)) {
      if (d) Object.defineProperty(g, k, d); else delete g[k];
    }
  }

  results.push({
    route: row.route, anchor: row.anchor, kind: row.kind, occurrences: row.occurrences,
    targetFound: Boolean(target),
    targetTag: target?.tagName ?? null,
    targetClass: target?.getAttribute('class') ?? null,
    targetTextLength: target ? text(target).length : null,
    targetText: target ? clip(text(target), 80) : null,
    blockTag: block?.tagName ?? null,
    blockClass: block?.getAttribute('class') ?? null,
    blockTextLength: blockText.length,
    blockText: clip(blockText),
    targetTextEmpty: target ? text(target).length === 0 : null,
    nextElementTag: target?.nextElementSibling?.tagName?.toLowerCase() ?? null,
    nextElementIsHeading: Boolean(target?.nextElementSibling?.matches?.('h1,h2,h3,h4,h5,h6')),
    nextElementText: target?.nextElementSibling ? clip(text(target.nextElementSibling), 80) : null,
    targetClassList: target?.getAttribute('class') ?? null,
    nearestHeadingId: heading?.id ?? null,
    nearestHeadingText: heading ? clip(text(heading), 60) : null,
    hiddenAncestry: ancestry,
    faqAfter,
  });
  dom.window.close();
}

const summary = {
  rows: results.length,
  targetMissing: results.filter(r => !r.targetFound).length,
  hiddenAncestry: results.filter(r => r.hiddenAncestry.length).length,
  textAtTarget: results.filter(r => (r.targetTextLength ?? 0) > 0).length,
  blockBearingText: results.filter(r => r.blockTextLength >= 40).length,
  emptyMarkers: results.filter(r => r.targetTextEmpty).length,
  emptyMarkerBeforeHeading: results.filter(r => r.targetTextEmpty && r.nextElementIsHeading).length,
};
const out = {
  generatedAt: new Date().toISOString(),
  method: 'jsdom over dist/<route>/index.html; text presence only, no layout, no CSS cascade, no scrolling',
  summary,
  byKind: Object.fromEntries([...new Set(results.map(r => r.kind))].map(kind => [kind, results.filter(r => r.kind === kind).length])),
  results,
};
fs.writeFileSync(path.join(here, 'a07-arrival-probe.json'), JSON.stringify(out, null, 2) + '\n');

console.log(`rows ${summary.rows} | target missing ${summary.targetMissing} | hidden ancestry ${summary.hiddenAncestry} | target has text ${summary.textAtTarget} | block >= 40 chars ${summary.blockBearingText} | empty markers ${summary.emptyMarkers} (before a heading ${summary.emptyMarkerBeforeHeading})`);
for (const r of results) {
  const faq = r.faqAfter ? ` | after runtime: open=${r.faqAfter.itemIsOpen} disabled=${r.faqAfter.targetDisabled} answerInert=${r.faqAfter.answerInert}` : '';
  console.log(`  ${r.kind.padEnd(9)} ${r.targetTag?.toLowerCase().padEnd(10)} ${r.anchor.padEnd(34)} block ${String(r.blockTextLength).padStart(5)} | under «${r.nearestHeadingText ?? '—'}»${faq}`);
}
