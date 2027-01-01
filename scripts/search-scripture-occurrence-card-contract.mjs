#!/usr/bin/env node
// A07 / SIFT — occurrence-card truthfulness for the Scripture scope.
//
// A reader only ever sees one thing about an occurrence: the card. Three of its fields must agree
// with the destination, or the card lies:
//   * `article.url` — the href the card opens (route + section anchor when one exists);
//   * `tags[0]`     — «Переход к разделу» / «Упоминание в материале»;
//   * `meta`        — «К разделу · …» / «Без точного перехода · …»;
//   * `ariaLabel`   — the accessible name, which announces the same promise to a screen reader.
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
const ANCHORED_ARIA = 'Переход к разделу';
const UNANCHORED_ARIA = 'Упоминание в материале';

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

const reference = { id: 'test:1', label: 'Бытие 1:1' };

function cardFor(item, occurrence, entry = reference) {
  return item(entry, occurrence, 0, 'бытие');
}

function referenceFieldsMatch(card, entry, occurrence) {
  return card.title === entry.label
    && card.article.scripture === entry.label
    && card.article.title === (occurrence.title || entry.label);
}

// --- truth table on hand-built occurrences ------------------------------------------------------
{
  const item = buildItem(fs.readFileSync(SEARCH_JS, 'utf8'));

  const anchored = cardFor(item, { url: '/articles/x/', anchor: 'sec-one', title: 'Материал', context: 'цитата' });
  assert.equal(anchored.article.url, '/articles/x/#sec-one', 'anchored href must carry the section fragment');
  assert.equal(anchored.tags[0], ANCHORED_LABEL, 'anchored tag must promise a section jump');
  assert.ok(anchored.meta.startsWith(ANCHORED_META), 'anchored meta must promise a section jump');
  assert.equal(anchored.sub, 'цитата', 'anchored card must show the quoted context, not a substitute');
  assert.ok(anchored.ariaLabel.includes(ANCHORED_ARIA) && !anchored.ariaLabel.includes(UNANCHORED_ARIA),
    'anchored accessible name must promise a section jump');

  const routeOnly = cardFor(item, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
  assert.equal(routeOnly.article.url, '/karty/avraam/', 'route-only href must not invent a fragment');
  assert.equal(routeOnly.tags[0], UNANCHORED_LABEL, 'route-only tag must not promise a section jump');
  assert.ok(routeOnly.meta.startsWith(UNANCHORED_META), 'route-only meta must not promise a section jump');
  assert.equal(routeOnly.sub, 'Авраам', 'route-only card falls back to the material title');
  assert.ok(routeOnly.ariaLabel.includes(UNANCHORED_ARIA) && !routeOnly.ariaLabel.includes(ANCHORED_ARIA),
    'route-only accessible name must not promise a section jump');

  // An empty anchor is not an anchor: `!!'' === false`, and the href must not end with '#'.
  const emptyAnchor = cardFor(item, { url: '/rodosloviye/', anchor: '', title: 'Родословие', context: null });
  assert.equal(emptyAnchor.article.url, '/rodosloviye/', 'empty anchor must not append a bare "#"');
  assert.equal(emptyAnchor.tags[0], UNANCHORED_LABEL, 'empty anchor must not be advertised as a section jump');

  // A URL that already carries a fragment but no anchor must not gain a second fragment.
  const strayHash = cardFor(item, { url: '/articles/y/#existing', anchor: null, title: 'Y', context: null });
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
  // Every occurrence is checked, not a sample: the card text is cheap to evaluate, and a sample is
  // exactly how the C2 class of defect survives a green gate.
  for (const { reference: entry, occurrence } of anchored) {
    const card = cardFor(item, occurrence, entry);
    if (!referenceFieldsMatch(card, entry, occurrence)) {
      fail(`anchored card reference/title drift: ${entry.id} ${occurrence.url}#${occurrence.anchor}`);
      break;
    }
    const expectedUrl = `${occurrence.url}#${encodeURIComponent(occurrence.anchor)}`;
    if (card.article.url !== expectedUrl) {
      fail(`anchored card href drift: ${entry.id} ${occurrence.url} expected ${expectedUrl}, got ${card.article.url}`);
      break;
    }
    if (card.tags[0] !== ANCHORED_LABEL || !card.meta.startsWith(ANCHORED_META)) {
      fail(`anchored card wording drift: ${entry.id} ${occurrence.url}#${occurrence.anchor}`);
      break;
    }
    if (!card.ariaLabel.includes(ANCHORED_ARIA) || card.ariaLabel.includes(UNANCHORED_ARIA)) {
      fail(`anchored card accessible name drift: ${entry.id} ${occurrence.url}#${occurrence.anchor}`);
      break;
    }
  }
  for (const { reference: entry, occurrence } of routeOnly) {
    const card = cardFor(item, occurrence, entry);
    if (!referenceFieldsMatch(card, entry, occurrence)) {
      fail(`route-only card reference/title drift: ${entry.id} ${occurrence.ref || occurrence.url}`);
      break;
    }
    if (card.article.url !== occurrence.url) {
      fail(`route-only card href drift: ${entry.id} ${occurrence.url} got ${card.article.url}`);
      break;
    }
    if (card.tags[0] !== UNANCHORED_LABEL || !card.meta.startsWith(UNANCHORED_META)) {
      fail(`route-only card claims a section jump it cannot deliver: ${entry.id} ${occurrence.ref || occurrence.url}`);
      break;
    }
    if (!card.ariaLabel.includes(UNANCHORED_ARIA)) {
      fail(`route-only card accessible name claims a section jump: ${entry.id} ${occurrence.ref || occurrence.url}`);
      break;
    }
  }
    console.log(`Live index verified: ${anchored.length} anchored and ${routeOnly.length} route-only cards agree with their reference/title, href, tag, meta and accessible name.`);
}

// --- negative controls: entry-specific title and Scripture fields must be bound to the live entry -
{
  const source = fs.readFileSync(SEARCH_JS, 'utf8');
  const { reference: entry, occurrence } = occurrences[0] || {};
  if (!entry || !occurrence) fail('live index has no occurrence for reference-field negative controls');
  else {
    const titleNeedle = 'title:e.label,titleHtml:';
    if (!source.includes(titleNeedle)) fail('js/search.js no longer builds card title from the reference; title negative control cannot be built');
    else {
      const titleMutated = buildItem(source.replace(titleNeedle, 'title:"BROKEN_REFERENCE",titleHtml:'));
      if (referenceFieldsMatch(cardFor(titleMutated, occurrence, entry), entry, occurrence)) {
        fail('negative control: a card title detached from its live Scripture reference was not detected');
      } else console.log('Negative control 5 verified: a reference-independent card title is caught.');
    }

    const scriptureNeedle = 'scripture:e.label,excerpt:';
    if (!source.includes(scriptureNeedle)) fail('js/search.js no longer builds the card Scripture label from the reference; Scripture negative control cannot be built');
    else {
      const scriptureMutated = buildItem(source.replace(scriptureNeedle, 'scripture:"BROKEN_REFERENCE",excerpt:'));
      if (referenceFieldsMatch(cardFor(scriptureMutated, occurrence, entry), entry, occurrence)) {
        fail('negative control: a card Scripture label detached from its live reference was not detected');
      } else console.log('Negative control 6 verified: a reference-independent Scripture label is caught.');
    }
  }
}

// --- negative control: the contract must fail on the C2 defect it exists for --------------------
{
  const source = fs.readFileSync(SEARCH_JS, 'utf8');
  const honest = `"${UNANCHORED_LABEL}"`;
  if (!source.includes(honest)) fail(`js/search.js no longer contains ${honest}; negative control cannot be built`);
  else {
    const mutated = source.replace(honest, `"${ANCHORED_LABEL}"`);
    const item = buildItem(mutated);
    const card = cardFor(item, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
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
      const metaCard = cardFor(metaMutated, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
      if (metaCard.meta.startsWith(ANCHORED_META)) {
        console.log('Negative control 2 verified: a "К разделу ·" meta on a route-only occurrence is caught.');
      } else {
        fail('negative control: a route-only card advertising "К разделу ·" in its meta was not detected');
      }
    }

    // Third witness: dropping the fragment from the href must be caught by the href assertion.
    const hrefMutated = buildItem(source.replace('r=t.url+(anchored?"#"', 'r=t.url+(false?"#"'));
    const hrefCard = cardFor(hrefMutated, { url: '/articles/x/', anchor: 'sec-one', title: 'Материал', context: 'цитата' });
    if (hrefCard.article.url === '/articles/x/') {
      console.log('Negative control 3 verified: dropping the section fragment from an anchored href is caught.');
    } else {
      fail('negative control: an anchored href without its fragment was not detected');
    }

    // Fourth witness: the accessible name is what a screen reader announces, so a card that keeps
    // the honest tag/meta but promises a section jump in `ariaLabel` must still be caught.
    const ariaHonest = `e.label+" — "+o[0]+" — "`;
    if (!source.includes(ariaHonest)) fail('js/search.js no longer builds ariaLabel from the tag; aria negative control cannot be built');
    else {
      const ariaMutated = buildItem(source.replace(ariaHonest, `e.label+" — Переход к разделу — "`));
      const ariaCard = cardFor(ariaMutated, { url: '/karty/avraam/', anchor: null, title: 'Авраам', context: null });
      const lies = ariaCard.ariaLabel.includes(ANCHORED_ARIA) && ariaCard.tags[0] === UNANCHORED_LABEL;
      if (!lies) fail('negative control: an ariaLabel that promises a section jump while the tag does not was not produced');
      else if (ariaCard.ariaLabel.includes(UNANCHORED_ARIA) && !ariaCard.ariaLabel.includes(ANCHORED_ARIA)) {
        fail('negative control: aria mutation did not change the accessible name');
      } else console.log('Negative control 4 verified: a route-only card whose accessible name promises a section jump is caught.');
    }

  }
}

if (failures.length) {
  console.error(`\n${failures.length} failure(s).`);
  process.exit(1);
}
console.log('Search Scripture occurrence card contract passed: reference/title, href, tag, meta and accessible name of every card agree with the destination.');
