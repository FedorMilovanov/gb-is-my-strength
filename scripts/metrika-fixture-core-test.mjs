#!/usr/bin/env node
/*
 * Regression test for the strict Metrika fixture contract.
 *
 * Does not require a built dist or a browser. Run with:
 *   node scripts/metrika-fixture-core-test.mjs
 *
 * What it proves (against the consent-gated boundary semantics that PR #2561
 * lands):
 *   1. the current counter's tag URL matches exactly (both domains, query
 *      params, exact-id boundary — and only that boundary);
 *   2. the current counter's pixel URL matches exactly;
 *   3. the retired counter is NEVER an expected fixture (negative control) —
 *      both the pattern matcher and the classifier reject it;
 *   4. URLs for any other counter are rejected (retired and unknown alike);
 *   5. non-Metrika URLs and non-tag/pixel paths are rejected;
 *   6. the local-pixel rewrite maps current-counter pixels only — the retired
 *      counter's pixels are left observable.
 */
'use strict';

import assert from 'node:assert/strict';
import {
  DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER as CURRENT,
  DEFAULT_RETIRED_YANDEX_METRIKA_COUNTER as RETIRED,
  metrikaTagPattern,
  metrikaPixelPattern,
  canonicalTagUrl,
  canonicalPixelUrl,
  classifyMetrikaUrl,
  rewritePixelUrlsForFixture,
} from './lib/metrika-fixture-core.mjs';

// ---------- constants ----------
assert.equal(CURRENT, 108779157, 'current counter must stay the consent-runtime counter');
assert.equal(RETIRED, 108353327, 'retired counter must stay the pre-consent counter');

// ---------- tag URL strict matching ----------
const tag = metrikaTagPattern(CURRENT);
assert.ok(tag.test(canonicalTagUrl(CURRENT, 'ru')), 'current (ru) tag matches');
assert.ok(tag.test(canonicalTagUrl(CURRENT, 'com')), 'current (com) tag matches');
assert.ok(tag.test(`https://mc.yandex.ru/metrika/tag.js?id=${CURRENT}&queue=1`), 'query string after id is accepted');
assert.equal(tag.test(`https://mc.yandex.ru/metrika/tag.js?id=${CURRENT}69`), false, 'extra digits must not match (prefix-extension)');
assert.equal(tag.test(`https://mc.yandex.ru/metrika/tag.js?id=${CURRENT}1`), false, 'id with trailing digit must not match');
assert.equal(tag.test(`https://mc.yandex.ru/metrika/tag.js?id=${RETIRED}`), false, 'retired counter must NEVER match the fixture tag pattern');
assert.equal(tag.test('https://mc.yandex.ru/metrika/tag.js?id=99999999'), false, 'unknown counter must not match');
assert.equal(tag.test('https://mc.yandex.ru/metrika/tag.js'), false, 'tag without id must not match');
assert.equal(tag.test('https://mc.yandex.ru/metrika/tag.js?queue=1'), false, 'tag without id must not match');
assert.equal(tag.test('https://mc.yandex.ru/metrika/tag.js?id=12345'), false, 'unknown counter must not match');
assert.equal(tag.test('https://mc.yandex.ru/metrika/tag.js?id=11111111'), false, 'unknown counter (different digit count) must not match');
assert.equal(tag.test('https://mc.yandex.ru/metrika/tag.js?id=1087791576'), false, 'longer counter must not match');

// ---------- pixel URL strict matching ----------
const pixel = metrikaPixelPattern(CURRENT);
assert.ok(pixel.test(canonicalPixelUrl(CURRENT, 'ru')), 'current (ru) pixel matches');
assert.ok(pixel.test(canonicalPixelUrl(CURRENT, 'com')), 'current (com) pixel matches');
assert.ok(pixel.test(`https://mc.yandex.ru/watch/${CURRENT}?w=400`), 'pixel with query string matches');
assert.equal(pixel.test(canonicalPixelUrl(RETIRED, 'ru')), false, 'retired counter must NEVER match the fixture pixel pattern');
assert.equal(pixel.test(canonicalPixelUrl(RETIRED, 'com')), false, 'retired (com) counter must NEVER match the fixture pixel pattern');
assert.equal(pixel.test(`https://mc.yandex.ru/watch/${CURRENT}9`), false, 'longer watch counter must not match');
assert.equal(pixel.test('https://mc.yandex.ru/watch/'), false, 'bare watch path must not match the fixture pixel pattern');

// ---------- canonical URL builders ----------
assert.equal(canonicalTagUrl(CURRENT, 'ru'), `https://mc.yandex.ru/metrika/tag.js?id=${CURRENT}`);
assert.equal(canonicalTagUrl(CURRENT, 'com'), `https://mc.yandex.com/metrika/tag.js?id=${CURRENT}`);
assert.equal(canonicalPixelUrl(CURRENT, 'ru'), `https://mc.yandex.ru/watch/${CURRENT}`);
assert.equal(canonicalPixelUrl(CURRENT, 'com'), `https://mc.yandex.com/watch/${CURRENT}`);
assert.equal(canonicalPixelUrl(CURRENT, 'fr'), `https://mc.yandex.ru/watch/${CURRENT}`, 'unknown domain falls back to ru');

// ---------- classifier ----------
assert.equal(classifyMetrikaUrl(canonicalTagUrl(CURRENT, 'ru')), 'current-tag');
assert.equal(classifyMetrikaUrl(canonicalTagUrl(CURRENT, 'com')), 'current-tag');
assert.equal(classifyMetrikaUrl(canonicalPixelUrl(CURRENT, 'ru')), 'current-pixel');
assert.equal(classifyMetrikaUrl(canonicalPixelUrl(CURRENT, 'com')), 'current-pixel');
assert.equal(classifyMetrikaUrl(canonicalTagUrl(RETIRED, 'ru')), 'retired-tag', 'retired counter is detected, not treated as expected');
assert.equal(classifyMetrikaUrl(canonicalPixelUrl(RETIRED, 'com')), 'retired-pixel', 'retired counter is detected, not treated as expected');
assert.equal(classifyMetrikaUrl('https://mc.yandex.ru/metrika/tag.js?id=99999999'), null, 'unknown counter is unobservable by classification');
assert.equal(classifyMetrikaUrl('https://example.org/metrika/tag.js?id=108779157'), null, 'non-Metrika domain is rejected');
assert.equal(classifyMetrikaUrl('https://mc.yandex.ru.evil.tld/watch/108779157'), null, 'look-alike domain is rejected');
assert.equal(classifyMetrikaUrl('https://mc.yandex.ru/metrika/tag.js'), null, 'tag without id is rejected');
assert.equal(classifyMetrikaUrl('https://mc.yandex.ru/metrika/other.js?id=108779157'), null, 'unexpected path is rejected');
assert.equal(classifyMetrikaUrl('not-a-url'), null, 'unparseable URL is rejected');

// ---------- local-pixel rewrite ----------
const localPath = '/__fixtures/yandex-metrika-pixel.gif';
assert.equal(
  rewritePixelUrlsForFixture(`<img src="${canonicalPixelUrl(CURRENT, 'ru')}">`),
  `<img src="${localPath}">`,
  'current (ru) pixel is rewritten',
);
assert.equal(
  rewritePixelUrlsForFixture(`<img src="${canonicalPixelUrl(CURRENT, 'com')}">`),
  `<img src="${localPath}">`,
  'current (com) pixel is rewritten',
);
assert.equal(
  rewritePixelUrlsForFixture(`<img src="${canonicalPixelUrl(RETIRED, 'ru')}">`),
  `<img src="${canonicalPixelUrl(RETIRED, 'ru')}">`,
  'retired pixel is NEVER rewritten — it stays observable',
);
assert.equal(
  rewritePixelUrlsForFixture(`<img src="${canonicalPixelUrl(CURRENT, 'ru')}">` + `<img src="${canonicalPixelUrl(RETIRED, 'ru')}">`),
  `<img src="${localPath}">` + `<img src="${canonicalPixelUrl(RETIRED, 'ru')}">`,
  'retired pixel survives in the same document',
);

// ---------- parameterized counters ----------
// Both current and retired must be re-derived correctly when callers pass
// different counters (the fixture flip after the consent projection).
assert.ok(metrikaTagPattern(1111111111).test('https://mc.yandex.ru/metrika/tag.js?id=1111111111'));
assert.equal(metrikaTagPattern(1111111111).test('https://mc.yandex.ru/metrika/tag.js?id=108779157'), false);
assert.ok(metrikaPixelPattern(1111111111).test('https://mc.yandex.com/watch/1111111111'));
assert.equal(metrikaPixelPattern(1111111111).test('https://mc.yandex.com/watch/108779157'), false);
assert.equal(
  classifyMetrikaUrl('https://mc.yandex.ru/metrika/tag.js?id=1111111111', 1111111111, 108779157),
  'current-tag',
  'counters passed explicitly are honored by classification',
);
assert.equal(
  classifyMetrikaUrl('https://mc.yandex.ru/watc/108353327', CURRENT, RETIRED),
  null,
  'misspelled path is not a pixel',
);

console.log('Metrika fixture core: PASS (strict identifier pinning, negative control, local rewrite, explicit-counter contract)');
