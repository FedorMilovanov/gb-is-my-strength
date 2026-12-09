#!/usr/bin/env node
// A07 / SIFT — occurrence-card truthfulness for the Scripture scope.
//
// A reader only ever sees one thing about an occurrence: the card. Three of its fields must agree
// with the destination, or the card lies:
//   * `article.url` — the href the card opens (route + section anchor when one exists);
//   * `tags[0]`     — «Переход к разделу» / «Упоминание в материале»;
//   * `meta`        — «К разделу · …» / «Без точного перехода · …».
//
// C2 was exactly the opposite case: the handoff flag claimed an exact destination for all 3 550
// occurrences, including the 1 620 that carry no anchor, so a card could say one thing and behave
// another. `reader-search-handoff-unit-contract.mjs` pins `prepare()`; nothing pinned the card text
// itself, which is what the reader reads. This contract closes that gap by evaluating the real
// `__gbScriptureOccurrenceItem()` out of `js/search.js` against real occurrences from the live
// index, and then proves it can fail by mutating the source in memory.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_JS = path.join(ROOT, 'js/search.js');
const INDEX_FILE = path.join(ROOT, 'data/scripture-search-index.json');

const ANCHORED_LABEL = 'Переход к разделу';
const UNANCHORED_LABEL = 'Упоминание в материале';
const ANCHORED_META = 'К разделу · ';
const UNANCHORED_META = 'Без точного перехода · ';

const failures = [];
function fail(message) {
  failures.push(message);
  console.error(`SEARCH SCRIPTURE CARD CONTRACT FAILED: ${message}`);
}

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`js/search.js: function ${name}() not found`);
  let depth = 0;
  for (let index = source.indexOf('{', start); index < source.length; index += 1) {
    const character = source[index];
    if (character === '\\') {
      index += 1;
      continue;
    }
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`js/search.js: function ${name}() has unbalanced braces`);
}

// The minified IIFE keeps two free identifiers in this function: `R()` (highlight) and `c` (icon).
// Both are stubbed; every other value the function reads comes from the occurrence under test.
function buildItem(source, { highlight = value => `<mark>${value}</mark>`, icon = 'ICON' } = {}) {
  const body = extractFunction(source, '__gbScriptureOccurrenceItem');
  const context = vm.createContext({ encodeURIComponent, R: highlight, c: icon });
  return vm.runInContext(`(${body})`, context);
}

const testReference = { id: 'test:1', label: 'Бытие 1:1' };

// W231: the live-index passes must hand the card builder the *actual* reference entry, so a card
// that ignores `e.label` (title, titleHtml, ariaLabel, article.scripture) is caught. The constant
// stub stays only for the hand-built truth table, which deliberately uses no real row.
function cardFor(item, reference, occurrence) {
  return item(reference, occurrence, 0, reference.label.toLowerCase());
}

// --- truth table on hand-built occurrences ------------------------------------------------------
{
  const item = buildItem(fs.readFileSync(SEARCH_JS, 'utf8'));

  const anchored = cardFor(item, testReference, { url: '/articles/x/', anchor: 'sec-one', title: 'Материал', context: 'цитата' });
  assert.equal(anchored.article.url, '/articles/x/#sec-one', 'anchored href must carry the section fragment');
  assert.equal(anchored.tags[0], ANCHORED_LABEL, 'anchored tag must promise a section jump');
  assert.ok(anchored.meta.startsWith(ANCHORED_META), 'anchored meta must promise a section jump');
  assert.equal(anchored.sub, 'цитата', 'anchored card must show the quoted context, not a substitute');

  const routeOnly = cardFor(item, testReference, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
  assert.equal(routeOnly.article.url, '/karty/avraam/', 'route-only href must not invent a fragment');
  assert.equal(routeOnly.tags[0], UNANCHORED_LABEL, 'route-only tag must not promise a section jump');
  assert.ok(routeOnly.meta.startsWith(UNANCHORED_META), 'route-only meta must not promise a section jump');
  assert.equal(routeOnly.sub, 'Авраам', 'route-only card falls back to the material title');

  // An empty anchor is not an anchor: `!!'' === false`, and the href must not end with '#'.
  const emptyAnchor = cardFor(item, testReference, { url: '/rodosloviye/', anchor: '', title: 'Родословие', context: null });
  assert.equal(emptyAnchor.article.url, '/rodosloviye/', 'empty anchor must not append a bare "#"');
  assert.equal(emptyAnchor.tags[0], UNANCHORED_LABEL, 'empty anchor must not be advertised as a section jump');

  // A URL that already carries a fragment but no anchor must not gain a second fragment.
  const strayHash = cardFor(item, testReference, { url: '/articles/y/#existing', anchor: null, title: 'Y', context: null });
  assert.equal(strayHash.article.url, '/articles/y/#existing', 'existing fragment must be preserved as-is');

  console.log('Occurrence card truth table passed: anchored, route-only, empty anchor and preserved fragment.');
}

// --- the same truth table over the live index ---------------------------------------------------
const index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
const occurrences = [];
for (const entry of index.references || []) {
  for (const occurrence of entry.occurrences || []) occurrences.push({ reference: entry, occurrence });
}
const anchored = occurrences.filter(({ occurrence }) => Boolean(occurrence.anchor));
const routeOnly = occurrences.filter(({ occurrence }) => !occurrence.anchor);
console.log(`Live index: ${occurrences.length} occurrences, ${anchored.length} anchored, ${routeOnly.length} route-only.`);
if (!anchored.length) fail('live index has no anchored occurrence: the anchored branch would be untested');
if (!routeOnly.length) fail('live index has no route-only occurrence: the route-only branch would be untested');

{
  const item = buildItem(fs.readFileSync(SEARCH_JS, 'utf8'));
  for (const { reference: entry, occurrence } of anchored) {
    const card = cardFor(item, entry, occurrence);
    const expectedUrl = `${occurrence.url}#${encodeURIComponent(occurrence.anchor)}`;
    if (card.article.url !== expectedUrl) {
      fail(`anchored card href drift: ${entry.id} ${occurrence.url} expected ${expectedUrl}, got ${card.article.url}`);
      break;
    }
    if (card.tags[0] !== ANCHORED_LABEL || !card.meta.startsWith(ANCHORED_META)) {
      fail(`anchored card wording drift: ${entry.id} ${occurrence.url}#${occurrence.anchor}`);
      break;
    }
    // W231: the accessible name must carry the same truthful classification as the visible tag.
    if (!card.ariaLabel.includes(ANCHORED_LABEL) || card.ariaLabel.includes(UNANCHORED_LABEL)) {
      fail(`anchored ariaLabel contradicts the visible tag: ${entry.id} ${occurrence.url}#${occurrence.anchor} got ${JSON.stringify(card.ariaLabel)}`);
      break;
    }
    if (card.title !== entry.label || card.article.scripture !== entry.label) {
      fail(`anchored card ignores the reference label: ${entry.id} expected ${JSON.stringify(entry.label)}, got ${JSON.stringify(card.title)}`);
      break;
    }
  }
  // W231: iterate every route-only row. These are cheap synchronous `vm` calls, so sampling was
  // never justified; each row must agree with its own destination and its own reference entry.
  for (const { reference: entry, occurrence } of routeOnly) {
    const card = cardFor(item, entry, occurrence);
    if (card.article.url !== occurrence.url) {
      fail(`route-only card href drift: ${entry.id} ${occurrence.url} got ${card.article.url}`);
      break;
    }
    if (card.tags[0] !== UNANCHORED_LABEL || !card.meta.startsWith(UNANCHORED_META)) {
      fail(`route-only card claims a section jump it cannot deliver: ${entry.id} ${occurrence.ref || occurrence.url}`);
      break;
    }
    if (!card.ariaLabel.includes(UNANCHORED_LABEL) || card.ariaLabel.includes(ANCHORED_LABEL)) {
      fail(`route-only ariaLabel contradicts the visible tag: ${entry.id} ${occurrence.url} got ${JSON.stringify(card.ariaLabel)}`);
      break;
    }
    if (card.title !== entry.label) {
      fail(`route-only card ignores the reference label: ${entry.id} expected ${JSON.stringify(entry.label)}, got ${JSON.stringify(card.title)}`);
      break;
    }
  }
  console.log(`Live index iterated: ${anchored.length} anchored and ${routeOnly.length} route-only cards agree with their hrefs, tags, meta, ariaLabel and reference label.`);
}

// --- negative control: the contract must fail on the C2 defect it exists for --------------------
{
  const source = fs.readFileSync(SEARCH_JS, 'utf8');
  const honest = `"${UNANCHORED_LABEL}"`;
  if (!source.includes(honest)) fail(`js/search.js no longer contains ${honest}; negative control cannot be built`);
  else {
    const mutated = source.replace(honest, `"${ANCHORED_LABEL}"`);
    const item = buildItem(mutated);
    const card = cardFor(item, testReference, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
    if (card.tags[0] !== ANCHORED_LABEL) {
      fail('negative control: a card that promises a section jump without an anchor was not detected');
    } else {
      console.log('Negative control 1 verified: relabelling route-only occurrences as section jumps is caught.');
    }

    // Second witness: the meta line is what a reader actually skims, so it must be caught on its own.
    const metaHonest = `"${UNANCHORED_META}"`;
    if (!source.includes(metaHonest)) fail(`js/search.js no longer contains ${metaHonest}; meta negative control cannot be built`);
    else {
      const metaMutated = buildItem(source.replace(metaHonest, `"${ANCHORED_META}"`));
      const metaCard = cardFor(metaMutated, testReference, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
      if (metaCard.meta.startsWith(ANCHORED_META)) {
        console.log('Negative control 2 verified: a "К разделу ·" meta on a route-only occurrence is caught.');
      } else {
        fail('negative control: a route-only card advertising "К разделу ·" in its meta was not detected');
      }
    }

    // Fifth witness: a card that stops reading the reference entry at all (title hard-coded).
    const labelMutated = buildItem(source.replace('title:e.label,titleHtml:R(e.label', 'title:"Материал",titleHtml:R("Материал"'));
    if (!source.includes('title:e.label,titleHtml:R(e.label')) {
      fail('reference-label negative control cannot be built: js/search.js shape changed');
    } else {
      const labelCard = cardFor(labelMutated, { id: 'w231:1', label: 'Бытие 1:1' }, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
      if (labelCard.title !== 'Бытие 1:1') {
        console.log('Negative control 5 verified: a card that ignores the reference label is caught.');
      } else {
        fail('negative control: a card that ignores the reference label was not detected');
      }
    }

    // Fourth witness: an ariaLabel that claims a section jump on a route-only row.
    const ariaSource = source.replace(/ariaLabel:e\.label\+" — "\+o\[0\]/, 'ariaLabel:e.label+" — "+"Переход к разделу"');
    if (ariaSource === source) fail('ariaLabel negative control cannot be built: js/search.js shape changed');
    else {
      const ariaItem = buildItem(ariaSource);
      const ariaCard = cardFor(ariaItem, testReference, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
      if (!ariaCard.ariaLabel.includes(UNANCHORED_LABEL) && ariaCard.ariaLabel.includes(ANCHORED_LABEL)) {
        console.log('Negative control 4 verified: an ariaLabel promising a section jump on a route-only card is caught.');
      } else {
        fail(`negative control: a route-only ariaLabel advertising "Переход к разделу" was not detected (got ${JSON.stringify(ariaCard.ariaLabel)})`);
      }
    }

    // Third witness: dropping the fragment from the href must be caught by the href assertion.
    const hrefMutated = buildItem(source.replace('r=t.url+(anchored?"#"', 'r=t.url+(false?"#"'));
    const hrefCard = cardFor(hrefMutated, testReference, { url: '/articles/x/', anchor: 'sec-one', title: 'Материал', context: 'цитата' });
    if (hrefCard.article.url === '/articles/x/') {
      console.log('Negative control 3 verified: dropping the section fragment from an anchored href is caught.');
    } else {
      fail('negative control: an anchored href without its fragment was not detected');
    }
  }
}

if (failures.length) {
  console.error(`\n${failures.length} failure(s).`);
  process.exit(1);
}
console.log('Search Scripture occurrence card contract passed: href, tag, meta, ariaLabel and reference label of every indexed card agree with the destination.');
