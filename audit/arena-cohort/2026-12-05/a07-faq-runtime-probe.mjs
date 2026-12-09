/**
 * a07-faq-runtime-probe.mjs — does the reader actually see the FAQ answer a
 * search anchor points at?
 *
 * The occurrence contract judges static HTML: a destination inside a
 * `.faq-accordion__item` without `.is-open`/`.open` is classified
 * `closed-accordion-body`. That is true of the file. The question this probe
 * answers is what happens after hydration, because the answer decides whether
 * those 20 rows are defects a reader can feel or only a static-state artefact.
 *
 * It is NOT a browser. jsdom has no layout, no CSS cascade and no scroll: it
 * cannot prove that text is visible on screen. What it can prove is that the
 * shipped runtime, given the shipped built markup and the shipped fragment,
 * does run and does put the target's accordion item into the open state
 * (`.is-open`, `aria-expanded="true"`, `inert` lifted, inline `max-height`).
 * Everything the claim rests on is state the CSS keys off, so this is the
 * closest honest witness available without a browser.
 *
 * Inputs : audit/arena-cohort/2026-12-05/a07-host-defects.json (kind filter),
 *          dist/<route>/index.html
 * Output : a07-faq-runtime-probe.json + a text table on stdout.
 *
 * Run: PATH=<node>=24 node audit/arena-cohort/2026-12-05/a07-faq-runtime-probe.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const defects = JSON.parse(fs.readFileSync(path.join(here, 'a07-host-defects.json'), 'utf8'));
const rows = (defects.destinations ?? defects).filter(r => r.kind === 'closed-accordion-body');
const modulePath = path.join(root, 'src/runtime/article-faq-accordion.js');

const results = [];
for (const [index, row] of rows.entries()) {
  const file = path.join(root, 'dist', row.route.replace(/^\//, ''), 'index.html');
  const url = `https://example.test${row.url ?? row.route + '#' + row.anchor}`;
  const dom = new JSDOM(fs.readFileSync(file, 'utf8'), {
    url, pretendToBeVisual: true, runScripts: 'outside-only',
  });
  const { window } = dom;
  const g = globalThis;
  const saved = Object.fromEntries(['window', 'document', 'location', 'requestAnimationFrame', 'cancelAnimationFrame', 'HTMLElement', 'Element', 'Node', 'getComputedStyle']
    .map(k => [k, Object.getOwnPropertyDescriptor(g, k)]));
  g.window = window;
  g.document = window.document;
  g.location = window.location;
  g.requestAnimationFrame = window.requestAnimationFrame?.bind(window) ?? (cb => setTimeout(cb, 0));
  g.cancelAnimationFrame = window.cancelAnimationFrame?.bind(window) ?? clearTimeout;
  g.HTMLElement = window.HTMLElement;
  g.Element = window.Element;
  g.Node = window.Node;
  g.getComputedStyle = window.getComputedStyle.bind(window);

  // Fresh module instance per row: `fragmentListenerBound` is module state, and
  // the reveal runs once per install.
  const mod = await import(pathToFileURL(modulePath).href + `?row=${index}`);
  const before = state(window, row.anchor);
  let error = null;
  try { mod.installArticleFaqAccordions(); } catch (e) { error = String(e && e.message || e); }
  const after = state(window, row.anchor);

  for (const [k, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(g, k, d); else delete g[k];
  }
  dom.window.close();

  results.push({
    route: row.route, anchor: row.anchor, occurrences: row.occurrences,
    ready: window.__readyFlag, before, after, error,
    revealed: after.isOpen && after.ariaExpanded === 'true' && after.inert === false,
  });
}

function state(window, anchor) {
  const doc = window.document;
  const target = doc.getElementById(anchor);
  const item = target?.closest('.faq-accordion__item') ?? null;
  const button = item?.querySelector('.faq-accordion__q') ?? null;
  const body = button ? doc.getElementById(button.getAttribute('aria-controls')) ?? button.nextElementSibling : null;
  return {
    targetFound: Boolean(target),
    itemFound: Boolean(item),
    isOpen: Boolean(item?.classList.contains('is-open')),
    ariaExpanded: button?.getAttribute('aria-expanded') ?? null,
    buttonDisabled: button ? button.hasAttribute('disabled') || button.disabled : null,
    inert: body ? body.hasAttribute('inert') : null,
    maxHeight: body ? (body.style?.maxHeight || '') : null,
    readyFlag: doc.documentElement.dataset.gbArticleFaqReady ?? null,
  };
}

const revealed = results.filter(r => r.revealed).length;
const out = {
  generatedAt: new Date().toISOString(),
  runner: 'jsdom (no layout, no CSS cascade, no scroll) — a state witness, not a screenshot',
  module: 'src/runtime/article-faq-accordion.js',
  rows: results.length,
  revealedAfterHydration: revealed,
  notRevealed: results.length - revealed,
  perRoute: Object.fromEntries([...new Set(results.map(r => r.route))]
    .map(route => [route, {
      rows: results.filter(r => r.route === route).length,
      revealed: results.filter(r => r.route === route && r.revealed).length,
    }])),
  results,
};
fs.writeFileSync(path.join(here, 'a07-faq-runtime-probe.json'), JSON.stringify(out, null, 2) + '\n');

console.log(`rows ${out.rows} | revealed ${revealed} | not revealed ${out.notRevealed}`);
for (const [route, v] of Object.entries(out.perRoute)) console.log(`  ${route} ${v.revealed}/${v.rows}`);
const bad = results.filter(r => !r.revealed);
for (const r of bad.slice(0, 8)) console.log('  NOT REVEALED', r.anchor, JSON.stringify(r.after), r.error ?? '');
const ready = results.map(r => r.after.readyFlag);
console.log('gbArticleFaqReady values:', JSON.stringify([...new Set(ready)]));
