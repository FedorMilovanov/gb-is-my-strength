#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;
const countMatches = (text, pattern) => [...text.matchAll(pattern)].length;

const COMPOSER = 'src/runtime/article-interactions.js';
const READER = 'src/components/reader-platform/ReaderActionsRuntime.astro';
const SERIES_CHROME = 'src/components/article-pilots/_shared/series/SeriesReaderChrome.astro';
const ANTISOVETOV = 'src/components/article-pilots/antisovetov/AntisovetovBody.astro';
const KRAJNE = 'src/components/article-pilots/krajne/KrajneBody.astro';

const families = [
  {
    id: 'strategic-map',
    module: 'src/runtime/article-strategic-map.js',
    importPath: './article-strategic-map.js',
    install: 'installArticleStrategicMap()',
    selector: ".map-trigger[data-tip]",
  },
  {
    id: 'faq-accordion',
    module: 'src/runtime/article-faq-accordion.js',
    importPath: './article-faq-accordion.js',
    install: 'installArticleFaqAccordions()',
    selector: '.faq-accordion__q',
  },
  {
    id: 'heading-anchors',
    module: 'src/runtime/article-heading-anchors.js',
    importPath: './article-heading-anchors.js',
    install: 'installArticleHeadingAnchors()',
    selector: 'h2[id], h3[id], h4[id]',
  },
  {
    id: 'reversible-cards',
    module: 'src/runtime/article-reversible-cards.js',
    importPath: './article-reversible-cards.js',
    install: 'installArticleReversibleCards()',
    selector: '.flip-card, .error-flip-card, .heart-flip-card',
  },
  {
    id: 'scrollable-regions',
    module: 'src/runtime/article-scrollable-regions.js',
    importPath: './article-scrollable-regions.js',
    install: 'installArticleScrollableRegions()',
    selector: 'article table, main table, main .overflow-x-auto, #canonTimeline .ctw-body',
  },
];

const composer = read(COMPOSER);
const reader = read(READER);
const seriesChrome = read(SERIES_CHROME);
const antisovetov = read(ANTISOVETOV);
const krajne = read(KRAJNE);

assert.match(composer, /const VERSION = 3;/, 'article interaction composer must advertise capability-complete version 3');
assert.equal(count(reader, "../../runtime/article-interactions.js"), 1, 'ReaderActionsRuntime must own exactly one article-interactions transport');
assert.equal(
  countMatches(seriesChrome, /^import\s+ReaderActionsRuntime\s+from\s+['"][^'"]+ReaderActionsRuntime\.astro['"];?\s*$/gm),
  1,
  'Gill series chrome must import exactly one ReaderActionsRuntime owner',
);
assert.equal(
  countMatches(seriesChrome, /<ReaderActionsRuntime\s*\/>/g),
  1,
  'Gill series chrome must mount exactly one ReaderActionsRuntime component',
);
assert.equal(/(?:src=|import\s+[^;]*from\s+)["'][^"']*(?:enhancements|site)\.js(?:\?[^"']*)?["']/.test(seriesChrome), false, 'Gill series chrome must not restore legacy enhancements/site transport');
assert.equal(/(?:^|\n)\s*import\s+[^;]*from\s+["'][^"']*(?:enhancements|site)\.js["']/.test(composer), false, 'native article composer must not import legacy enhancements/site monoliths');

for (const family of families) {
  const source = read(family.module);
  assert.equal(count(composer, `from '${family.importPath}'`), 1, `${family.id}: exactly one native module import required`);
  assert.equal(count(composer, family.install), 1, `${family.id}: exactly one install call required`);
  assert.equal(count(source, "const OWNER = 'native-v1';"), 1, `${family.id}: one explicit native owner marker required`);
  assert.ok(source.includes(family.selector), `${family.id}: module must own its retained capability selector`);
}

assert.ok(antisovetov.includes('id="strategicMapData"'), 'Antisovetov strategic map data authority disappeared');
assert.ok(antisovetov.includes('map-trigger'), 'Antisovetov retained strategic-map triggers disappeared');
assert.ok(antisovetov.includes('faq-accordion__q'), 'Antisovetov retained FAQ capability disappeared');
assert.ok(krajne.includes('faq-accordion__q'), 'Krajne retained FAQ capability disappeared');
assert.ok(krajne.includes('heart-flip-card'), 'Krajne retained reversible-card capability disappeared');
const headingAnchorOwner = read('src/runtime/article-heading-anchors.js');
assert.match(headingAnchorOwner, /const CLIPBOARD_TIMEOUT_MS = \d+;/, 'heading-anchor clipboard timeout guard disappeared');
assert.match(headingAnchorOwner, /clipboard write timed out/, 'heading-anchor stalled clipboard fallback disappeared');
assert.match(
  headingAnchorOwner,
  /document\.addEventListener\('click', handleHeadingAnchorClick, true\)/,
  'heading-anchor delegated capture owner disappeared',
);
assert.equal(
  headingAnchorOwner.includes("anchor.addEventListener('click'"),
  false,
  'heading-anchor must not regress to per-node click binding',
);
assert.match(headingAnchorOwner, /\.summary-card, \.author-card, \.gb-consent, \[data-gb-no-heading-anchor\]/, 'runtime consent UI titles must not receive editorial heading permalinks');

const legacyEnhancements = read('js/enhancements.js');
const legacySite = read('js/site.js');
assert.ok(legacyEnhancements.includes('strategicMapData'), 'historical strategic-map comparison owner unexpectedly absent');
assert.ok(legacySite.includes('heading-anchor'), 'historical heading-anchor comparison owner unexpectedly absent');
assert.ok(legacySite.includes('flip-card'), 'historical reversible-card comparison owner unexpectedly absent');

// Regression witnesses for #2476: per-attribute ownership of scrollable regions across overflow -> fit -> overflow.
{
  class FakeHTMLElement {
    constructor(tagName = 'DIV', attrs = {}) {
      this.tagName = tagName.toUpperCase();
      this._attrs = new Map(Object.entries(attrs));
      this._dataset = {};
      const self = this;
      this.dataset = new Proxy(this._dataset, {
        set(target, prop, value) {
          target[prop] = String(value);
          return true;
        },
        deleteProperty(target, prop) {
          delete target[prop];
          return true;
        },
      });
      this.clientWidth = 300;
      this.scrollWidth = 300;
      this._overflowX = 'auto';
      this._hasTableChild = false;
      this._caption = null;
      this.hasAttribute = (name) => self._attrs.has(name);
      this.getAttribute = (name) => (self._attrs.has(name) ? self._attrs.get(name) : null);
      this.setAttribute = (name, value) => self._attrs.set(name, String(value));
      this.removeAttribute = (name) => self._attrs.delete(name);
      this.querySelector = (sel) => {
        if (sel === 'caption') return self._caption ? { textContent: self._caption } : null;
        if (sel === 'table') return self._hasTableChild ? {} : null;
        return null;
      };
    }
  }
  const prevHTMLElement = globalThis.HTMLElement;
  const prevGetComputedStyle = globalThis.getComputedStyle;
  globalThis.HTMLElement = FakeHTMLElement;
  globalThis.getComputedStyle = (el) => ({ overflowX: el._overflowX });
  try {
    const { syncElement } = await import('../src/runtime/article-scrollable-regions.js');

    // 1. Authored aria-label survives overflow -> fit -> overflow while generated tabindex/role clean up & recreate.
    const authoredLabelEl = new FakeHTMLElement('div', { 'aria-label': 'Сравнение переводов' });
    authoredLabelEl.scrollWidth = 520;
    syncElement(authoredLabelEl);
    assert.equal(authoredLabelEl.getAttribute('tabindex'), '0');
    assert.equal(authoredLabelEl.getAttribute('role'), 'region');
    assert.equal(authoredLabelEl.getAttribute('aria-label'), 'Сравнение переводов');
    authoredLabelEl.scrollWidth = 300;
    syncElement(authoredLabelEl);
    assert.equal(authoredLabelEl.hasAttribute('tabindex'), false);
    assert.equal(authoredLabelEl.hasAttribute('role'), false);
    assert.equal(authoredLabelEl.getAttribute('aria-label'), 'Сравнение переводов');
    authoredLabelEl.scrollWidth = 520;
    syncElement(authoredLabelEl);
    assert.equal(authoredLabelEl.getAttribute('tabindex'), '0');
    assert.equal(authoredLabelEl.getAttribute('role'), 'region');
    assert.equal(authoredLabelEl.getAttribute('aria-label'), 'Сравнение переводов');

    // 2. Externally mutated attributes after runtime injection survive fit and subsequent overflow.
    const externalEl = new FakeHTMLElement('div');
    externalEl.scrollWidth = 520;
    syncElement(externalEl);
    assert.equal(externalEl.getAttribute('tabindex'), '0');
    assert.equal(externalEl.getAttribute('role'), 'region');
    assert.equal(externalEl.getAttribute('aria-label'), 'Прокручиваемая область');
    externalEl.setAttribute('role', 'group');
    externalEl.setAttribute('aria-label', 'Новая подпись');
    externalEl.setAttribute('tabindex', '-1');
    externalEl.scrollWidth = 300;
    syncElement(externalEl);
    assert.equal(externalEl.getAttribute('role'), 'group');
    assert.equal(externalEl.getAttribute('aria-label'), 'Новая подпись');
    assert.equal(externalEl.getAttribute('tabindex'), '-1');
    externalEl.scrollWidth = 520;
    syncElement(externalEl);
    assert.equal(externalEl.getAttribute('role'), 'group');
    assert.equal(externalEl.getAttribute('aria-label'), 'Новая подпись');
    assert.equal(externalEl.getAttribute('tabindex'), '-1');

    // 3. Partial external mutation (aria-label only) preserves mutated label while generated tabindex/role clean up & recreate.
    const partialEl = new FakeHTMLElement('div');
    partialEl.scrollWidth = 520;
    syncElement(partialEl);
    partialEl.setAttribute('aria-label', 'Пользовательская подпись');
    partialEl.scrollWidth = 300;
    syncElement(partialEl);
    assert.equal(partialEl.hasAttribute('tabindex'), false);
    assert.equal(partialEl.hasAttribute('role'), false);
    assert.equal(partialEl.getAttribute('aria-label'), 'Пользовательская подпись');
    partialEl.scrollWidth = 520;
    syncElement(partialEl);
    assert.equal(partialEl.getAttribute('tabindex'), '0');
    assert.equal(partialEl.getAttribute('role'), 'region');
    assert.equal(partialEl.getAttribute('aria-label'), 'Пользовательская подпись');

    // 4. Positive control: runtime-generated attributes clean up on fit and recreate on next overflow.
    const plainEl = new FakeHTMLElement('div');
    plainEl.scrollWidth = 520;
    syncElement(plainEl);
    assert.equal(plainEl.getAttribute('tabindex'), '0');
    assert.equal(plainEl.getAttribute('role'), 'region');
    assert.equal(plainEl.getAttribute('aria-label'), 'Прокручиваемая область');
    plainEl.scrollWidth = 300;
    syncElement(plainEl);
    assert.equal(plainEl.hasAttribute('tabindex'), false);
    assert.equal(plainEl.hasAttribute('role'), false);
    assert.equal(plainEl.hasAttribute('aria-label'), false);
    plainEl.scrollWidth = 520;
    syncElement(plainEl);
    assert.equal(plainEl.getAttribute('tabindex'), '0');
    assert.equal(plainEl.getAttribute('role'), 'region');
    assert.equal(plainEl.getAttribute('aria-label'), 'Прокручиваемая область');

    // 5. Positive control: authored aria-labelledby survives overflow -> fit -> overflow.
    const labelledByEl = new FakeHTMLElement('div', { 'aria-labelledby': 'tbl-heading' });
    labelledByEl.scrollWidth = 520;
    syncElement(labelledByEl);
    assert.equal(labelledByEl.hasAttribute('aria-label'), false);
    assert.equal(labelledByEl.getAttribute('aria-labelledby'), 'tbl-heading');
    labelledByEl.scrollWidth = 300;
    syncElement(labelledByEl);
    assert.equal(labelledByEl.getAttribute('aria-labelledby'), 'tbl-heading');
    assert.equal(labelledByEl.hasAttribute('role'), false);

    // 6. Positive control: native TABLE receives only tabindex.
    const tableEl = new FakeHTMLElement('table');
    tableEl.scrollWidth = 520;
    syncElement(tableEl);
    assert.equal(tableEl.getAttribute('tabindex'), '0');
    assert.equal(tableEl.hasAttribute('role'), false);
    assert.equal(tableEl.hasAttribute('aria-label'), false);
    tableEl.scrollWidth = 300;
    syncElement(tableEl);
    assert.equal(tableEl.hasAttribute('tabindex'), false);

    // 7. Positive control: initial authored tabindex="-1" survives without forced role/aria-label.
    const negativeTabEl = new FakeHTMLElement('div', { tabindex: '-1' });
    negativeTabEl.scrollWidth = 520;
    syncElement(negativeTabEl);
    assert.equal(negativeTabEl.getAttribute('tabindex'), '-1');
    assert.equal(negativeTabEl.hasAttribute('role'), false);
    assert.equal(negativeTabEl.hasAttribute('aria-label'), false);
    negativeTabEl.scrollWidth = 300;
    syncElement(negativeTabEl);
    assert.equal(negativeTabEl.getAttribute('tabindex'), '-1');
  } finally {
    if (prevHTMLElement === undefined) delete globalThis.HTMLElement;
    else globalThis.HTMLElement = prevHTMLElement;
    if (prevGetComputedStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = prevGetComputedStyle;
  }
}

console.log(`Article capability owner contract: PASS (${families.length} retained families, one native owner each)`);
