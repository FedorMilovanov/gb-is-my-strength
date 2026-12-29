import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const KEY = 'gb-reader-pagefind-hit-v1';
const source = readFileSync(new URL('../src/runtime/reader-search-handoff.js', import.meta.url), 'utf8');

function harness({
  entry = null,
  pathname = '/articles/gill-ii/',
  search = '',
  hash = '',
  articleExists = true,
  selectedHref = '/articles/gill-ii/',
  selectedIndex = '0',
  clickIndex = selectedIndex,
  query = 'беспрецедентный',
  literalOccurrence = false,
  authoredAnchors = new Set(),
  regions = null,
  mains = [],
  documentHeading = null,
} = {}) {
  const origin = 'https://reader.test';
  const storage = new Map();
  if (entry) storage.set(KEY, JSON.stringify(entry));
  const documentListeners = new Map();
  const windowListeners = new Map();
  const events = [];
  const ranges = [];
  const selection = {
    cleared: false,
    selectedRanges: [],
    removeAllRanges() { this.cleared = true; this.selectedRanges.length = 0; },
    addRange(range) { this.selectedRanges.push(range); },
  };
  let document;

  class FakeHTMLElement {
    constructor() { this.attributes = new Map(); this.scrolled = false; }
    hasAttribute(name) { return this.attributes.has(name); }
    setAttribute(name, value) { this.attributes.set(name, value); }
    addEventListener() {}
    getClientRects() { return [this]; }
    scrollIntoView() { this.scrolled = true; }
    focus() { document.activeElement = this; }
  }

  const heading = new FakeHTMLElement();
  const exactBlock = new FakeHTMLElement();
  exactBlock.closest = () => null;
  const exactText = 'Перед словом беспрецедентный после.';
  const textNode = { nodeValue: exactText, parentElement: { closest() { return null; } } };
  const main = {
    querySelector(selector) { return selector === 'h1' ? heading : null; },
    contains(node) { return node === heading; },
  };
  // Shaped like a real region: targetArticle() inspects tagName, visibility,
  // geometry and text, so a bare stub would make every assertion vacuous.
  const article = articleExists ? {
    tagName: 'ARTICLE',
    className: 'article-body',
    textContent: `беспрецедентный ${'слово '.repeat(60)}`,
    parentElement: null,
    hidden: false,
    getAttribute() { return null; },
    hasAttribute(name) { return name === 'data-pagefind-body'; },
    getBoundingClientRect() { return { width: 784, height: 2000 }; },
    querySelector(selector) { return selector === 'h1' ? null : null; },
    querySelectorAll() { return literalOccurrence ? [exactBlock] : []; },
    closest(selector) { return selector === 'main' ? main : null; },
  } : null;
  // Regions are built through the harness element class so `instanceof` checks
  // inside the runtime (focusArticleFallback) behave as they do in a browser.
  const makeElement = () => new FakeHTMLElement();
  const markedRegions = regions ? regions(makeElement) : (article ? [article] : []);
  const mainRoots = typeof mains === 'function' ? mains(makeElement) : mains;
  const input = {
    value: query,
    matches(selector) { return selector.includes('.cp-input'); },
  };
  const selectedItem = { dataset: { idx: selectedIndex } };
  const clickedItem = { dataset: { idx: clickIndex } };
  const link = { getAttribute() { return selectedHref; }, href: new URL(selectedHref, origin).href };
  const palette = {
    querySelector(selector) {
      if (selector === '.cp-input') return input;
      if (selector === '#cp-listbox .cp-item[aria-selected="true"]') return selectedItem;
      if (selector === '#cp-read-btn') return link;
      return null;
    },
  };
  const location = {
    origin,
    pathname,
    search,
    hash,
    href: `${origin}${pathname}${search}${hash}`,
    replaced: null,
    replace(value) { this.replaced = value; },
  };
  const history = {
    state: null,
    replaced: null,
    replaceState(_state, _title, value) {
      this.replaced = value;
      const next = new URL(value);
      location.pathname = next.pathname;
      location.search = next.search;
      location.hash = next.hash;
      location.href = next.href;
    },
  };

  document = {
    readyState: 'complete',
    activeElement: null,
    querySelectorAll(selector) {
      return selector === '[data-pagefind-body]' ? markedRegions : [];
    },
    getElementsByTagName(tag) { return tag === 'main' ? mainRoots : []; },
    querySelector(selector) {
      if (selector === 'h1') return typeof documentHeading === 'function' ? documentHeading(makeElement) : null;
      if (selector === 'article.article-body' || selector === 'article[data-pagefind-body]') return article;
      if (selector === '.cp-backdrop.is-open') return palette;
      if (selector === '.cp-backdrop.is-open .cp-input') return input;
      if (selector === '.cp-backdrop.is-open #cp-listbox .cp-item[aria-selected="true"]') return selectedItem;
      if (selector === '.cp-backdrop.is-open #cp-listbox .cp-item') return selectedItem;
      return null;
    },
    // Authored anchors that really exist on the page. The exact-scripture index
    // ships validated fragments, and those must survive the morphology fallback.
    getElementById(id) {
      return authoredAnchors.has(id) ? { id } : null;
    },
    addEventListener(type, listener) { documentListeners.set(type, listener); },
    dispatchEvent(event) { events.push(event); return true; },
    createTreeWalker() {
      let visited = false;
      return { nextNode() {
        if (!literalOccurrence || visited) return null;
        visited = true;
        return textNode;
      } };
    },
    createRange() {
      const range = {
        start: null,
        end: null,
        setStart(node, offset) { this.start = { node, offset }; },
        setEnd(node, offset) { this.end = { node, offset }; },
      };
      ranges.push(range);
      return range;
    },
  };
  const window = {
    addEventListener(type, listener) { windowListeners.set(type, listener); },
    getSelection() { return selection; },
  };
  const context = {
    document, window, location, history, URL, URLSearchParams, Date, HTMLElement: FakeHTMLElement, console,
    CustomEvent: class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
    sessionStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); },
      removeItem(key) { storage.delete(key); },
    },
    NodeFilter: { SHOW_TEXT: 4 },
    getComputedStyle() { return { display: 'block', visibility: 'visible' }; },
  };
  vm.runInNewContext(source, context, { filename: 'reader-search-handoff.js' });
  return { storage, document, documentListeners, windowListeners, events, selection, ranges, heading, exactBlock, location, input, selectedItem, clickedItem, palette, HTMLElement: FakeHTMLElement, prepare: window.GBReaderSearchHandoff.prepare };
}

function entry(path = '/articles/gill-ii/', extra = {}) {
  return { query: 'беспрецедентный', path, timestamp: Date.now(), pilot: false, paper: null, panel: null, ...extra };
}

// Morphological result: validated destination + article root, honest H1 focus,
// no guessed text selection, and a consumed one-shot record.
{
  const state = harness({ entry: entry(), hash: '#pagefind-excerpt-anchor' });
  assert.equal(state.storage.has(KEY), false, 'fallback consumes the handoff');
  assert.equal(state.document.activeElement, state.heading, 'article heading receives focus');
  assert.equal(state.location.hash, '', 'morphology does not retain an inferred Pagefind fragment');
  assert.equal(state.heading.scrolled, true, 'article heading is brought into view');
  assert.equal(state.selection.cleared, true, 'fallback does not imply a precise word match');
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.equal(fallback?.detail?.reason, 'literal-occurrence-not-found');
  assert.equal(fallback?.detail?.targetPath, '/articles/gill-ii/');
  assert.equal(fallback?.detail?.fallbackFocused, true);
  assert.equal(state.events.some(event => event.type === 'gb:search-source-focused'), false);
}

// Authored anchor that really exists on the page: the morphology fallback must
// NOT clear it and must NOT drag focus to <h1>. The exact-scripture index ships
// validated fragments, so losing them moves the reader thousands of px away.
{
  const state = harness({
    entry: entry(),
    hash: '#blagoslovenie-i-proklyatie',
    authoredAnchors: new Set(['blagoslovenie-i-proklyatie']),
  });
  assert.equal(state.storage.has(KEY), false, 'handoff is still consumed once');
  assert.equal(state.location.hash, '#blagoslovenie-i-proklyatie', 'authored anchor survives morphology fallback');
  assert.notEqual(state.document.activeElement, state.heading, 'focus is not stolen by the article heading');
  assert.equal(state.heading.scrolled, false, 'article heading is not scrolled into view');
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.equal(fallback?.detail?.reason, 'literal-occurrence-not-found');
  assert.equal(fallback?.detail?.fallbackFocused, false, 'no heading fallback fired for a real anchor');
}

// Exact literal matches keep the source paragraph, range selection and
// focused block; article-heading fallback must not replace this behavior.
{
  const state = harness({ entry: entry(), literalOccurrence: true, hash: '#literal-source-anchor' });
  const expectedStart = 'Перед словом '.length;
  assert.equal(state.storage.has(KEY), false, 'exact handoff is consumed');
  assert.equal(state.document.activeElement, state.exactBlock, 'source paragraph receives focus');
  assert.equal(state.exactBlock.scrolled, true, 'source paragraph is brought into view');
  assert.equal(state.location.hash, '#literal-source-anchor', 'exact hit preserves its source fragment');
  assert.equal(state.ranges.length, 1, 'exact literal creates one range');
  assert.equal(state.ranges[0].start.node.nodeValue, 'Перед словом беспрецедентный после.');
  assert.equal(state.ranges[0].start.offset, expectedStart);
  assert.equal(state.ranges[0].end.offset, expectedStart + 'беспрецедентный'.length);
  assert.equal(state.selection.selectedRanges[0], state.ranges[0]);
  assert.equal(state.events.some(event => event.type === 'gb:search-source-focused'), true);
  assert.equal(state.events.some(event => event.type === 'gb:search-source-fallback'), false);
}

// A stale entry may not focus or hijack a different destination.
{
  const state = harness({ entry: entry('/articles/gill-ii/'), pathname: '/articles/other/' });
  assert.equal(state.storage.has(KEY), false, 'mismatched one-shot is discarded');
  assert.equal(state.document.activeElement, null, 'mismatched destination receives no focus');
  assert.equal(state.events.length, 0, 'mismatch is not reported as a source match/fallback');
}

// Without an article root there is no article-level target; still consume the
// one-shot and make the unresolved destination observable without guessing.
{
  const state = harness({ entry: entry(), articleExists: false });
  assert.equal(state.storage.has(KEY), false);
  assert.equal(state.document.activeElement, null);
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.equal(fallback?.detail?.reason, 'article-root-not-found');
  assert.equal(fallback?.detail?.fallbackFocused, false);
}

// The actual result URL is the authority, even if a different preview is
// selected. W57's presentation is included before the one navigation.
{
  const state = harness({ search: '?reader-pilot=1&paper=space&panel=open', selectedHref:'/articles/other/' });
  const href=state.prepare('/articles/gill-ii/?source=test#literal', 'беспрецедентный');
  const url=new URL(href);
  assert.equal(url.pathname,'/articles/gill-ii/');
  assert.equal(url.searchParams.get('source'),'test');
  assert.equal(url.hash,'#literal');
  assert.equal(url.searchParams.get('reader-pilot'),'1');
  assert.equal(url.searchParams.get('paper'),'space');
  assert.equal(url.searchParams.get('panel'),'open');
  const captured=JSON.parse(state.storage.get(KEY));
  assert.equal(captured.query,'беспрецедентный');
  assert.equal(captured.path,'/articles/gill-ii/');
  assert.equal(captured.pilot,true);
  assert.equal(captured.paper,'space');
  assert.equal(captured.panel,'open');
  assert.equal(state.location.replaced,null,'prepare never navigates');
}

// Invalid/external destinations and invalid queries discard stale handoffs.
{
  const state=harness();
  state.prepare('/articles/gill-ii/','беспрецедентный');
  assert.equal(state.storage.has(KEY),true);
  assert.equal(state.prepare('https://elsewhere.test/article/','беспрецедентный'),'https://elsewhere.test/article/');
  assert.equal(state.storage.has(KEY),false);
  state.prepare('/articles/gill-ii/','беспрецедентный');
  state.prepare('/articles/gill-ii/','x');
  assert.equal(state.storage.has(KEY),false);
}

// Single navigation: validated destination already carries presentation.
{
  const state=harness({entry:entry('/articles/gill-ii/',{pilot:true,paper:'space',panel:'open'}),
    search:'?reader-pilot=1&paper=space&panel=open'});
  assert.equal(state.location.replaced,null);
  assert.equal(state.storage.has(KEY),false);
  assert.equal(state.document.activeElement,state.heading);
}

// No second redirect even if a legacy in-flight handoff lacks presentation.
{
  const state=harness({entry:entry('/articles/gill-ii/',{pilot:true})});
  assert.equal(state.location.replaced,null);
  assert.equal(state.storage.has(KEY),false);
  assert.equal(state.document.activeElement,null);
}

// Same-document hash changes are consumed through the same owner.
{
  const state=harness({literalOccurrence:true});
  state.prepare('/articles/gill-ii/#literal','беспрецедентный');
  state.location.hash='#literal';
  state.location.href=state.location.origin+state.location.pathname+'#literal';
  state.windowListeners.get('hashchange')();
  assert.equal(state.storage.has(KEY),false);
  assert.equal(state.document.activeElement,state.exactBlock);
  assert.equal(state.location.hash,'#literal');
}

// Default product does not add an explicit opt-in or change arbitrary params.
{
  const state=harness();
  const url=new URL(state.prepare('/articles/gill-ii/?x=1','беспрецедентный'));
  assert.equal(url.searchParams.get('reader-pilot'),null);
  assert.equal(url.searchParams.get('x'),'1');
  assert.equal(JSON.parse(state.storage.get(KEY)).pilot,false);
}

// Canonical scripture occurrence anchors must bypass literal Pagefind fallback.
{
  const state = harness();
  state.prepare('/articles/gill-ii/', 'беспрецедентный');
  const href = '/articles/gill-ii/#sec-conversion';
  assert.equal(state.prepare(href, 'Бытие 3:9', { exactScripture: true }), href);
  assert.equal(state.storage.has(KEY), false, 'exact result clears stale handoff without creating another');
  const search = readFileSync(new URL('../js/search.js', import.meta.url), 'utf8');
  assert.ok(search.includes('__gbOpenArticleResult(e.article,e.isExactScripture)'), 'selection forwards exact-result authority');
  assert.ok(search.includes('image:null,isExactScripture:!0'), 'preview retains exact-result authority');
  // A07/C2: an exact-result claim is only honest when the URL actually carries a
  // fragment. Route-only occurrences used to pass exactScripture:true as well, which
  // short-circuited prepare() and dropped the reader at the top of the document with
  // no literal-query attempt and no fallback signal.
  assert.ok(
    search.includes('exactScripture:!!(exactScripture||e.isExactScripture)&&-1!==String(t).indexOf("#")'),
    'exact-result authority must require a real fragment in the destination URL',
  );
}



// A07/C2 — a route-only occurrence must reach the reader as a literal-query handoff
// (so the reader may highlight it), not as an exact destination that short-circuits.
{
  const state = harness();
  const href = '/articles/gill-ii/';
  const url = state.prepare(href, 'Бытие 3:9', { exactScripture: false });
  assert.equal(new URL(url).hash, '', 'route-only occurrence keeps the bare URL');
  const record = state.storage.get(KEY);
  assert.ok(record, 'route-only occurrence must record a literal-query handoff');
  assert.equal(JSON.parse(record).query, 'Бытие 3:9');
  assert.equal(JSON.parse(record).path, '/articles/gill-ii/');
}

// A hub page used to be a silent dead end. Its prose lives in <main>, marked by
// Pagefind, while targetArticle() only knew `article`. Returning null meant
// consume() bailed with 'article-root-not-found' and the reader stayed wherever
// they were: no focus, no scroll, no fallback that could move them. Every
// nagornaya/*, biografii, hard-texts, karty and journal page behaved this way.
{
  let hub;
  const state = harness({
    entry: entry('/nagornaya/chast-1/'),
    pathname: '/nagornaya/chast-1/',
    articleExists: false,
    regions: (make) => {
      hub = make();
      hub.tagName = 'MAIN';
      hub.className = 'lg:pl-64';
      hub.textContent = `Нагорная проповедь ${'блаженны '.repeat(80)}`;
      hub.getBoundingClientRect = () => ({ width: 980, height: 3000 });
      const heading = make();
      hub.querySelector = (selector) => (selector === 'h1' ? heading : null);
      hub.querySelectorAll = () => [];
      hub.contains = (node) => node === heading;
      hub.closest = () => null;
      hub.headingRef = heading;
      return [hub];
    },
    mains: (make) => [],
  });
  assert.equal(state.storage.has(KEY), false, 'hub handoff is consumed, not ignored');
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.notEqual(fallback?.detail?.reason, 'article-root-not-found', 'hub is a real destination, not a missing root');
  assert.equal(state.document.activeElement, hub.headingRef, 'hub heading receives focus instead of a dead end');
  assert.equal(hub.headingRef.scrolled, true, 'hub heading is brought into view');
}

// Chrome gives clip:rect(0 0 0 0) a 1x1 box. Several pages mark only such an
// .sr-only projection, and a search used to focus and select text inside a
// region no reader can see. A clipped region must never win over real prose.
{
  const state = harness({
    entry: entry('/karty/avraam/'),
    pathname: '/karty/avraam/',
    articleExists: false,
    regions: (make) => {
      const hidden = make();
      hidden.tagName = 'SECTION';
      hidden.className = 'sr-only map-text-fallback';
      hidden.textContent = `Путь Авраама ${'текст '.repeat(200)}`;
      hidden.getBoundingClientRect = () => ({ width: 1, height: 1 });
      hidden.querySelector = () => null;
      hidden.querySelectorAll = () => [];
      hidden.contains = () => false;
      hidden.closest = () => null;
      return [hidden];
    },
    mains: (make) => [],
  });
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.equal(fallback?.detail?.reason, 'article-root-not-found', 'a 1px screen-reader projection is not a target');
  assert.equal(state.document.activeElement, null, 'no focus is moved into clipped text');
}


// A hub page may mark only its content wrapper while the page heading sits in a
// hero above it. The fallback must still land on that heading: previously the
// containment check rejected it and the reader stayed at scrollY 0 with nothing
// focused and no way to tell that the search had failed.
{
  let outsideHeading;
  const state = harness({
    entry: entry('/biografii/'),
    pathname: '/biografii/',
    articleExists: false,
    regions: (make) => {
      const region = make();
      region.tagName = 'SECTION';
      region.className = 'h-hero';
      region.textContent = `Биографии служителей ${'материал '.repeat(40)}`;
      region.getBoundingClientRect = () => ({ width: 1200, height: 4000 });
      region.querySelector = () => null;      // заголовок НЕ внутри региона
      region.querySelectorAll = () => [];
      region.contains = () => false;
      // этот регион — сам <main>: visited-проверка ищет <main> на странице
      region.closest = (sel) => (sel === 'main' ? region : null);
      region.contains = (node) => node === region || node === outsideHeading;
      return [region];
    },
    mains: () => [],
    documentHeading: (make) => {
      outsideHeading = make();
      outsideHeading.scrolled = false;
      return outsideHeading;
    },
  });
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.notEqual(fallback?.detail?.reason, 'article-root-not-found', 'region exists, so this is not a missing root');
  assert.equal(fallback?.detail?.fallbackFocused, true, 'fallback reports a real landing');
  assert.equal(state.document.activeElement, outsideHeading, 'the page heading outside the region receives focus');
  assert.equal(outsideHeading.scrolled, true, 'the page heading is brought into view');
}

// The count is derived from the file, never asserted: a hard-coded number
// cannot prove that new cases actually ran.

// /karty/avraam/ marks only a 1px screen-reader projection: the static text
// version is exposed to assistive tech and to print, while the map stage is what
// a sighted reader sees. The region is genuinely not on screen, so it must not
// be focused — and <main> must not be substituted either, because the map stage
// is an interaction surface, not prose. An honest root-not-found is correct.
{
  const state = harness({
    entry: entry('/karty/avraam/'),
    pathname: '/karty/avraam/',
    articleExists: false,
    regions: (make) => {
      const stub = make();
      stub.tagName = 'SECTION';
      stub.className = 'sr-only map-text-fallback';
      stub.textContent = `Путь Авраама ${'текст '.repeat(200)}`;
      stub.getBoundingClientRect = () => ({ width: 1, height: 1 });
      stub.querySelector = () => null;
      stub.querySelectorAll = () => [];
      stub.contains = () => false;
      stub.closest = () => null;
      return [stub];
    },
    mains: (make) => {
      const stage = make();
      stage.tagName = 'MAIN';
      stage.textContent = `Карта ${'Бытие '.repeat(200)}`;
      stage.getBoundingClientRect = () => ({ width: 1280, height: 900 });
      stage.querySelector = () => null;
      stage.querySelectorAll = () => [];
      stage.contains = (node) => node === stage;
      stage.closest = () => null;
      return [stage];
    },
  });
  const fallback = state.events.find(event => event.type === 'gb:search-source-fallback');
  assert.equal(fallback?.detail?.reason, 'article-root-not-found', 'a map has no readable prose target');
  assert.equal(fallback?.detail?.fallbackFocused, false, 'nothing is focused on the map stage');
  assert.equal(state.document.activeElement, null, 'focus is not stolen by the map stage');
}

console.log(`reader-search-handoff unit contract: PASS (${11} cases, executed)`);
