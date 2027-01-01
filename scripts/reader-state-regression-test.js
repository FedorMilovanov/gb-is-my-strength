#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'js/reader-state.js'), 'utf8');

function loadApi() {
  const storage = new Map();
  const session = new Map();
  const listeners = new Map();
  const documentListeners = new Map();
  const documentElement = {
    clientHeight: 800,
    getAttribute() { return null; },
  };
  const document = {
    readyState: 'complete',
    title: 'Reader test',
    documentElement,
    body: { getAttribute() { return null; } },
    fonts: null,
    visibilityState: 'visible',
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getElementById() { return null; },
    addEventListener(type, fn) {
      if (!documentListeners.has(type)) documentListeners.set(type, []);
      documentListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      documentListeners.set(type, (documentListeners.get(type) || []).filter((item) => item !== fn));
    },
  };
  const makeStore = (map) => ({
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  });
  const window = {
    document,
    SITE_CONFIG: { site: { id: 'reader-test' } },
    location: { pathname: '/article/', hash: '' },
    scrollY: 0,
    pageYOffset: 0,
    innerHeight: 800,
    localStorage: makeStore(storage),
    sessionStorage: makeStore(session),
    matchMedia() { return { matches: false }; },
    getComputedStyle() { return { getPropertyValue() { return '0'; } }; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) || []).filter((item) => item !== fn));
    },
    dispatchEvent() { return true; },
    setTimeout,
    clearTimeout,
    scrollTo() {},
  };
  class CustomEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  }
  const context = vm.createContext({
    window,
    document,
    CustomEvent,
    console,
    Date,
    JSON,
    Object,
    Number,
    Math,
    String,
    Array,
    Map,
    Set,
    Promise,
    setTimeout,
    clearTimeout,
    requestAnimationFrame(fn) { return setTimeout(fn, 0); },
    cancelAnimationFrame(id) { clearTimeout(id); },
    ResizeObserver: undefined,
  });
  vm.runInContext(source, context, { filename: 'js/reader-state.js' });
  return { api: window.GBReaderState, storage, listeners };
}


function loadMeasuredApi(seed = {}) {
  const storage = new Map(Object.entries(seed));
  const session = new Map();
  const windowListeners = new Map();
  const documentListeners = new Map();
  const attrs = new Map();
  const window = {
    scrollY: 0,
    pageYOffset: 0,
    innerHeight: 800,
    location: { pathname: '/series/part-one/', hash: '' },
    SITE_CONFIG: { site: { id: 'gb-strength' } },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      windowListeners.set(type, (windowListeners.get(type) || []).filter((item) => item !== fn));
    },
    dispatchEvent() { return true; },
    matchMedia() { return { matches: false }; },
    getComputedStyle() { return { getPropertyValue() { return '0'; } }; },
    scrollTo(options) { this.scrollY = Number(options && options.top) || 0; this.pageYOffset = this.scrollY; },
    setTimeout,
    clearTimeout,
  };
  const makeStore = (map) => ({
    get length() { return map.size; },
    key(index) { return [...map.keys()][index] || null; },
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  });
  window.localStorage = makeStore(storage);
  window.sessionStorage = makeStore(session);

  const heading = (id, title, absoluteTop) => ({
    id,
    textContent: title,
    hasAttribute() { return false; },
    getAttribute() { return null; },
    getBoundingClientRect() { return { top: absoluteTop - window.scrollY, height: 40 }; },
    scrollIntoView() { window.scrollY = absoluteTop; window.pageYOffset = absoluteTop; },
  });
  const headings = [heading('section-one', 'Section one', 700), heading('section-two', 'Section two', 1500)];
  const root = {
    textContent: Array(2000).fill('word').join(' '),
    offsetHeight: 2400,
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    getBoundingClientRect() { return { top: 400 - window.scrollY, height: 2400 }; },
    querySelectorAll(selector) { return selector === 'img' ? [] : headings; },
    contains(node) { return headings.includes(node); },
  };
  const body = {
    getAttribute(name) {
      if (name === 'data-gbs2-series') return 'test-series';
      return null;
    },
  };
  const document = {
    readyState: 'complete',
    title: 'Measured Reader',
    body,
    documentElement: { clientHeight: 800, getAttribute(name) { return attrs.get(name) || null; } },
    visibilityState: 'visible',
    fonts: null,
    querySelector(selector) {
      if (selector === '[data-gill-v16]') return null;
      if (selector === '[data-reading-minutes]') return null;
      return root;
    },
    querySelectorAll() { return []; },
    getElementById(id) { return headings.find((item) => item.id === id) || null; },
    addEventListener(type, fn) {
      if (!documentListeners.has(type)) documentListeners.set(type, []);
      documentListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      documentListeners.set(type, (documentListeners.get(type) || []).filter((item) => item !== fn));
    },
  };
  window.document = document;
  class CustomEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  }
  const context = vm.createContext({
    window,
    document,
    CustomEvent,
    console,
    Date,
    JSON,
    Object,
    Number,
    Math,
    String,
    Array,
    Map,
    Set,
    Promise,
    setTimeout,
    clearTimeout,
    requestAnimationFrame(fn) { fn(); return 1; },
    cancelAnimationFrame() {},
  });
  vm.runInContext(source, context, { filename: 'js/reader-state.js' });
  return { api: window.GBReaderState, window, storage, session, windowListeners, documentListeners, document, attrs, root, headings };
}

const { api, listeners } = loadApi();
assert(api && api.version === 1, 'GBReaderState v1 API must mount even before a reading root exists');
assert.strictEqual(api.eventName, 'gb:reader-state-change');
const test = api.__test;

assert.strictEqual(test.normalizePath('/a/index.html?x=1#y'), '/a');
assert.strictEqual(test.normalizePath('/'), '/');
assert.strictEqual(test.normalizePath('/a///'), '/a');

const range = test.computeRangeFromBox({ top: 100, height: 2400 }, 400, 800, 80, 0);
assert.deepStrictEqual(JSON.parse(JSON.stringify(range)), { start: 420, end: 2100, height: 1680 });
assert.strictEqual(test.computeProgress(420, range).percent, 0);
assert.strictEqual(test.computeProgress(1260, range).percent, 50);
assert.strictEqual(test.computeProgress(2100, range).percent, 100);
assert.strictEqual(test.computeProgress(99999, range).percent, 100);

const sections = [
  { id: 'one', title: 'One', top: 600 },
  { id: 'two', title: 'Two', top: 1100 },
];
assert.deepStrictEqual(
  JSON.parse(JSON.stringify(test.chooseActiveSection(sections, 500, 2200, 'before-content'))),
  { id: '', title: 'Введение', index: -1, count: 2 },
);
assert.strictEqual(test.chooseActiveSection(sections, 800, 2200, 'active-section').id, 'one');
assert.strictEqual(test.chooseActiveSection(sections, 1300, 2200, 'active-section').id, 'two');
assert.deepStrictEqual(
  JSON.parse(JSON.stringify(test.chooseActiveSection(sections, 2400, 2200, 'after-content'))),
  { id: '', title: 'Завершено', index: 2, count: 2 },
);

const oldBookmark = { version: 4, progress: 42, scrollY: 900, sectionId: 's1', sectionTitle: 'Section', savedAt: 1000 };
const oldSeries = { pc: 55, y: 1200, t: 2000, dismissedAt: 1500 };
const migrated = test.migrateLegacyValues(oldBookmark, oldSeries);
assert.strictEqual(migrated.source, 'series-position');
assert.strictEqual(migrated.progress, 55);
assert.strictEqual(migrated.scrollY, 1200);
assert.strictEqual(migrated.dismissedAt, 1500);
assert.strictEqual(test.migrateLegacyValues(oldBookmark, null).source, 'bookmark-v4');

assert.strictEqual((source.match(/addEventListener\(['"]scroll['"]/g) || []).length, 1, 'ReaderState must own exactly one scroll listener');
assert(!source.includes('document.documentElement.scrollHeight - window.innerHeight'), 'ReaderState must never use whole-document progress');
assert(source.includes("'[data-reader-root] article.article-body'"), 'explicit standalone reading range must be supported');
assert(source.includes("'[data-gill-v16] article.article-body'"), 'series/book reading range must be supported');
assert(source.includes("'before-content'"));
assert(source.includes("'after-content'"));
assert(source.includes("'gb:reader-state-change'"));
assert(source.includes("'gb:reader-state:v1:'"));
assert(source.includes("style.setProperty('--gb-read-pct', String(ratio))"), 'ReaderState must publish the shared CSS progress contract');
assert.strictEqual((listeners.get('scroll') || []).length, 0, 'no root means no runtime scroll owner');



const measured = loadMeasuredApi({
  'gb-series-pos:test-series:part-one': JSON.stringify({ y: 1200, pc: 44, t: 2000 }),
});
assert.strictEqual((measured.windowListeners.get('scroll') || []).length, 1, 'measured ReaderState must install exactly one scroll listener');

const restricted = loadMeasuredApi();
for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(restricted.window, name, { get() { throw new Error('Storage denied'); } });
}
restricted.window.scrollY = restricted.window.pageYOffset = 900;
restricted.api.measure();
assert.ok(restricted.api.getProgress() > 0, 'progress remains live when storage is denied');
assert.strictEqual(restricted.api.getSaved(), null);
assert.doesNotThrow(() => restricted.api.saveSnapshot(true));
assert.doesNotThrow(() => restricted.api.markResumeAcknowledged());
assert.equal(restricted.api.isResumeAcknowledged(), false);
assert.equal(restricted.storage.size + restricted.session.size, 0);
restricted.api.destroy();

const forcedAtTop = loadMeasuredApi();
forcedAtTop.api.saveSnapshot(true);
assert.strictEqual(
  forcedAtTop.storage.has('gb:reader-state:v1:gb-strength:/series/part-one'),
  false,
  'forced lifecycle save must not create a passive top-of-article snapshot',
);

const forcedDeep = loadMeasuredApi();
forcedDeep.window.scrollY = 900;
forcedDeep.window.pageYOffset = 900;
forcedDeep.api.measure();
forcedDeep.api.saveSnapshot(true);
assert.strictEqual(
  forcedDeep.storage.has('gb:reader-state:v1:gb-strength:/series/part-one'),
  true,
  'forced lifecycle save must preserve a meaningful deep position without a prior pointer event',
);

const firstMigrated = measured.api.getSaved();
assert.strictEqual(firstMigrated.progress, 44, 'legacy series progress must migrate through the route slug key');
assert.strictEqual(firstMigrated.source, 'series-position');
assert.strictEqual(measured.api.getSnapshot().phase, 'before-content');
assert.strictEqual(measured.api.getSnapshot().sectionTitle, 'Введение');
measured.window.scrollY = 900;
measured.window.pageYOffset = 900;
measured.api.measure();
assert.strictEqual(measured.api.getSnapshot().phase, 'active-section');
assert.strictEqual(measured.api.getSnapshot().sectionId, 'section-one');
assert(measured.api.getProgress() > 0 && measured.api.getProgress() < 100);
assert.strictEqual(measured.storage.has('gb:reader-state:v1:gb-strength:/series/part-one'), true, 'legacy migration must materialize canonical storage');
(measured.windowListeners.get('pointerdown') || []).forEach((fn) => fn({ type: 'pointerdown' }));
measured.api.saveSnapshot(true);
const persisted = JSON.parse(measured.storage.get('gb:reader-state:v1:gb-strength:/series/part-one'));
assert.strictEqual(persisted.sectionId, 'section-one');
assert.strictEqual(persisted.source, 'reader-state-v1');
measured.window.scrollY = 2100;
measured.window.pageYOffset = 2100;
measured.api.measure();
assert.strictEqual(measured.api.getSnapshot().progress, 100);
assert.strictEqual(measured.api.getSnapshot().phase, 'after-content');
assert.strictEqual(measured.api.getSnapshot().sectionId, '');
assert.strictEqual(measured.api.getSnapshot().sectionTitle, 'Завершено');

// Continue within a heading instead of jumping to its start.
const resume = loadMeasuredApi();
position(resume, 900);
resume.api.measure();
resume.api.saveSnapshot(true);
position(resume, 0);
resume.api.restoreSnapshot();
assert.strictEqual(resume.window.scrollY, 900, 'resume within a long section after reading stored JSON');
const mark = resume.api.getSaved();
assert.strictEqual(mark.sectionRatio, 0.55, 'reading line at 1140 inside 700–1500');
resume.headings[1].getBoundingClientRect = () => ({ top: 1900 - resume.window.scrollY, height: 40 });
resume.window.innerHeight = 600;
resume.api.restoreSnapshot(mark);
assert.strictEqual(resume.window.scrollY, 1180, 'same section fraction after reflow and a new reading line');
resume.window.location.hash = '#other';
assert.strictEqual(resume.api.restoreSnapshot(mark), false, 'a direct link takes priority over resume');
assert.strictEqual(resume.window.scrollY, 1180);
resume.window.location.hash = '';
for (const sectionRatio of [undefined, null, NaN, -0.5, 1, '0.5']) {
  resume.api.restoreSnapshot({ ...mark, sectionRatio });
  assert.strictEqual(resume.window.scrollY, 700, 'old bookmarks and invalid fractions retain the heading fallback');
}
resume.api.restoreSnapshot({ ...mark, sectionId: 'old-id' });
assert.strictEqual(resume.window.scrollY, 700, 'title fallback never reuses a fraction from a different ID');
position(resume, 2000);
resume.api.measure();
resume.api.saveSnapshot(true);
position(resume, 0);
resume.api.restoreSnapshot();
assert.strictEqual(resume.window.scrollY, 2000, 'last section ends at the reading root');
resume.api.destroy();

// Lifecycle persistence must not depend on the next animation frame.
const lifecycleKey = 'gb:reader-state:v1:gb-strength:/series/part-one';
function position(h, y) { h.window.scrollY = y; h.window.pageYOffset = y; }
function fireLifecycle(h, type) {
  const listeners = type === 'visibilitychange' ? h.documentListeners : h.windowListeners;
  if (type === 'visibilitychange') h.document.visibilityState = 'hidden';
  (listeners.get(type) || []).forEach(fn => fn({ type }));
}
for (const event of ['pagehide', 'beforeunload', 'visibilitychange']) {
  const h = loadMeasuredApi();
  position(h, 900);
  h.api.measure();
  position(h, 1600); // no measurement/frame between final scroll and exit
  fireLifecycle(h, event);
  const saved = JSON.parse(h.storage.get(lifecycleKey));
  assert.strictEqual(saved.scrollY, 1600, event + ' saves the latest unlocked position');
  assert.strictEqual(saved.sectionId, 'section-two', event + ' saves the latest section');
  h.api.destroy();
}
const lockedExit = loadMeasuredApi();
position(lockedExit, 900);
lockedExit.api.measure();
lockedExit.attrs.set('data-scroll-locked', '1');
position(lockedExit, 0);
fireLifecycle(lockedExit, 'visibilitychange');
fireLifecycle(lockedExit, 'pagehide');
assert.strictEqual(JSON.parse(lockedExit.storage.get(lifecycleKey)).scrollY, 900, 'nested lock retains last truthful position during lifecycle save');
lockedExit.attrs.delete('data-scroll-locked');
position(lockedExit, 1600);
fireLifecycle(lockedExit, 'pagehide');
assert.strictEqual(JSON.parse(lockedExit.storage.get(lifecycleKey)).scrollY, 1600, 'last unlock followed by immediate exit flushes actual restored geometry');
lockedExit.api.destroy();

const bookmarkSource = fs.readFileSync(path.join(ROOT, 'js/bookmark-engine.js'), 'utf8');
const mobileBarSource = fs.readFileSync(path.join(ROOT, 'src/components/article-pilots/hermenevtika/HermenevtikaMobileBar.astro'), 'utf8');
const railSource = fs.readFileSync(path.join(ROOT, 'src/components/article-pilots/_shared/ReaderRail.astro'), 'utf8');
const seriesControllerSource = fs.readFileSync(path.join(ROOT, 'js/floating-cluster-controller.js'), 'utf8');
const headSource = fs.readFileSync(path.join(ROOT, 'src/components/reader-platform/ReaderPreferencesHead.astro'), 'utf8');
const cacheAssetsSource = fs.readFileSync(path.join(ROOT, 'scripts/cache-bust-assets.js'), 'utf8');
const auditSource = fs.readFileSync(path.join(ROOT, 'scripts/audit-pro.js'), 'utf8');
const assetVersionSource = fs.readFileSync(path.join(ROOT, 'src/lib/asset-version.js'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const swBaseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'migration/sw-cache-version-baseline.json'), 'utf8'));
const swVersion = swSource.match(/\bCACHE_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];

for (const [name, consumer] of [
  ['BookmarkEngine', bookmarkSource],
  ['HermenevtikaMobileBar', mobileBarSource],
  ['ReaderRail', railSource],
  ['floating-cluster-controller', seriesControllerSource],
]) {
  assert(consumer.includes('GBReaderState'), `${name} must consume GBReaderState`);
  assert(!consumer.includes('document.documentElement.scrollHeight - window.innerHeight'), `${name} must not calculate whole-document progress`);
}
assert(!/addEventListener\(['"]scroll['"]/.test(bookmarkSource), 'BookmarkEngine must not install a scroll owner');
assert(!/addEventListener\(['"]scroll['"]/.test(mobileBarSource), 'mobile bar must not install a scroll owner');
assert(!/addEventListener\(['"]scroll['"]/.test(railSource), 'desktop rail must not install a scroll owner');
assert(!seriesControllerSource.includes("addCleanListener(window, 'scroll'"), 'series/book chrome must not install a scroll owner');
assert(!seriesControllerSource.includes('gb-series-pos:'), 'series/book chrome must not write legacy position keys');
assert(!seriesControllerSource.includes('gb-resume-offered:'), 'series/book chrome must not own a legacy resume-session key');
assert(!seriesControllerSource.includes("style.setProperty('--gb-read-pct'"), 'series/book chrome must not own the shared CSS progress contract');
assert(headSource.includes("assetUrl('js/reader-state.js')"), 'shared reader head must load ReaderState');
assert(cacheAssetsSource.includes("'js/reader-state.js'"), 'ReaderState must be cache-bust managed');
assert(auditSource.includes("'js/reader-state.js'"), 'ReaderState must be in the central JS allowlist');
const readerStateRevision = assetVersionSource.match(/'js\/reader-state\.js'\s*:\s*'([0-9a-f]{6,12})'/)?.[1];
assert(readerStateRevision, 'ReaderState must have an authoritative ASSET_VERSIONS revision');
const readerStatePrecacheUrl = `/js/reader-state.js?v=${readerStateRevision}`;
assert(
  swSource.includes(`'${readerStatePrecacheUrl}'`) || swSource.includes(`"${readerStatePrecacheUrl}"`),
  'ReaderState must be precached at its exact authoritative revision',
);
assert(!/['"]\/js\/reader-state\.js['"]/.test(swSource), 'ReaderState precache must not fall back to a queryless identity');
assert(swVersion, 'service worker must expose CACHE_VERSION');
assert.strictEqual(swVersion, swBaseline.currentExpectedCacheVersion, 'service worker cache version must match the governed baseline');
assert.notStrictEqual(swVersion, swBaseline.lastReviewedDistProductionCacheVersion, 'offline contract rollout must advance beyond the prior reviewed cache version');

console.log('ReaderState regression: core geometry, phases, migration and single-owner contracts passed.');
