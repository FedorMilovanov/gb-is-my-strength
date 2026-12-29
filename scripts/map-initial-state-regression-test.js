#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const MapEngine = require('../karty/_engine/map-engine.js');

const root = path.join(__dirname, '..');
const route = {
  meta: { id: 'fixture', viewport_init: { cx: 500, cy: 400, w: 1200 } },
  places: [
    { id: 'a', x: 100, y: 120, stage: 0 },
    { id: 'b', x: 700, y: 620, stage: 1 },
    { id: 'c', x: 900, y: 300, stage: 1 },
  ],
  stages: [{}, {}],
  stories: [
    { id: 'main', label: 'Main', active_by_default: true, places: ['a'] },
    { id: 'sinai', label: 'Sinai', places: ['b', 'c'], viewport: [800, 460, 700] },
  ],
};

function locationFixture({ search = '', hash = '', pathname = '/karty/test/' } = {}) {
  return { origin: 'https://gospod-bog.ru', pathname, search, hash };
}

const query = MapEngine.parseMapStateFromLocation(route, locationFixture({
  search: '?story=sinai&place=b&utm_source=test',
  hash: '#story=main&place=a',
}));
assert.deepStrictEqual(
  { story: query.story, place: query.place, source: query.source, hasExplicit: query.hasExplicit },
  { story: 'sinai', place: 'b', source: 'query', hasExplicit: true },
  'query parameters must win over legacy hash values'
);

const atomicQuery = MapEngine.parseMapStateFromLocation(route, locationFixture({
  search: '?story=sinai',
  hash: '#story=main&place=a',
}));
assert.deepStrictEqual(
  { story: atomicQuery.story, place: atomicQuery.place, source: atomicQuery.source },
  { story: 'sinai', place: null, source: 'query' },
  'query and legacy hash must never be mixed into one state'
);

const legacyHash = MapEngine.parseMapStateFromLocation(route, locationFixture({
  hash: '#story=sinai&place=c',
}));
assert.deepStrictEqual(
  { story: legacyHash.story, place: legacyHash.place, source: legacyHash.source },
  { story: 'sinai', place: 'c', source: 'hash' },
  'legacy hash deep links must remain readable'
);

const inferredStory = MapEngine.parseMapStateFromLocation(route, locationFixture({ search: '?place=b' }));
assert.strictEqual(inferredStory.story, 'sinai', 'a place outside the default story must select a containing story');
assert.strictEqual(inferredStory.place, 'b');

const explicitWins = MapEngine.resolveInitialMapState(
  route,
  locationFixture({ search: '?story=sinai&place=c' }),
  { story: 'main', place: 'a' }
);
assert.strictEqual(explicitWins.source, 'query');
assert.strictEqual(explicitWins.story, 'sinai');
assert.strictEqual(explicitWins.place, 'c');

const savedWins = MapEngine.resolveInitialMapState(route, locationFixture(), { story: 'sinai', place: 'b' });
assert.strictEqual(savedWins.source, 'saved');
assert.strictEqual(savedWins.story, 'sinai');
assert.strictEqual(savedWins.place, 'b');

const defaultState = MapEngine.resolveInitialMapState(route, locationFixture(), null);
assert.strictEqual(defaultState.source, 'default');
assert.strictEqual(defaultState.story, 'main');
assert.deepStrictEqual(defaultState.viewport, [500, 400, 1200], 'viewport_init must be the default camera');

const derivedViewportRoute = {
  ...route,
  stories: [route.stories[0], { id: 'sinai', label: 'Sinai', places: ['b'] }],
};
const bounded = MapEngine.resolveInitialMapState(
  derivedViewportRoute, locationFixture({ search: '?story=sinai' }),
  { story: 'main', place: 'a' }, { W0: 1900, H0: 1400, minW: 960, maxW: 1200 }
);
assert.strictEqual(bounded.source, 'query', 'viewport options must not alter URL precedence');
assert.deepStrictEqual(bounded.viewport, [700, 620, 960], 'derived camera must honor the configured minimum width');

const built = MapEngine.buildMapStateUrl(
  locationFixture({ search: '?utm_source=test&story=main', hash: '#story=main&place=a' }),
  { story: 'sinai', place: 'c' }
);
assert.strictEqual(
  built,
  'https://gospod-bog.ru/karty/test/?utm_source=test&story=sinai&place=c',
  'share/runtime URL must use query parameters, preserve unrelated query data and remove legacy map hash'
);

for (const rel of ['karty/ishod/route.json', 'karty/pavel/route.json']) {
  const actual = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  const stories = actual.stories || [];
  const target = stories.find((story) => story && story.id && story.id !== 'main') || stories[0];
  const resolvedDefault = MapEngine.resolveInitialMapState(actual, locationFixture(), null);
  assert(Array.isArray(resolvedDefault.viewport) && resolvedDefault.viewport.length >= 3, `${rel}: default viewport must resolve`);
  if (target) {
    const parsed = MapEngine.parseMapStateFromLocation(actual, locationFixture({ search: `?story=${encodeURIComponent(target.id)}` }));
    assert.strictEqual(parsed.story, target.id, `${rel}: query story must select a real route story`);
  }
}

const source = fs.readFileSync(path.join(root, 'karty/_engine/map-engine.js'), 'utf8');
assert.match(source, /const initialState\s*=\s*resolveInitialMapState\(route,\s*location,\s*savedInitialState,\s*viewportOptions\);/,
  'initial mount must pass its viewport bounds to the canonical URL/saved-state resolver');
assert(source.includes('let activeStoryId = initialState.story;'));
assert(!source.includes('function loadFromHash()'), 'split hash-only initialization must be removed');
assert(!source.includes('setTimeout(loadSavedState, 1000)'), 'saved state must not race explicit URL state');
assert(!/const first=\(route\.places\|\|\[\]\)\[0\];[\s\S]{0,120}flyTo\(first\.x/.test(source), 'first-place flyTo must not override viewport_init');
assert(source.includes('const url=buildMapStateUrl(location,st);'), 'Share must use the same URL builder as runtime state sync');

const avraamPage = fs.readFileSync(path.join(root, 'src/pages/karty/avraam/index.astro'), 'utf8');
const avraamMap = fs.readFileSync(path.join(root, 'src/components/karty/avraam/AvraamMap.astro'), 'utf8');
assert(
  !/fallbackHeading|removeFallbackHeadingWhenReady/.test(avraamPage),
  'Avraam route must never remove the document heading: the AvraamMap sr-only h1 is the ONLY h1 on the page (the engine owns only #stage inner markup and renders no heading), so removal left the ready page with zero headings (GBS-AVRAAM-MAP-HEADING-LOST-ON-READY, verified in browser 2026-10-23)'
);
assert(
  avraamMap.includes('<h1 class="sr-only" data-pagefind-body>'),
  'AvraamMap must keep the static sr-only document h1 (single-heading contract, persists across all runtime states)'
);

console.log('✅ map initial-state/deep-link/Avraam heading lifecycle regression guard passed');
