#!/usr/bin/env node
/*
 * Metrika fixture contract — strictly-scoped, counter-derived URL matching.
 *
 * Why this exists
 * ---------------
 * The home-lifecycle / consent browser contracts intercept the third-party
 * Metrika provider requests so the synthetic acceptance environment never
 * reaches a real analytics provider. Two properties must hold at the exact
 * URL shape:
 *
 *   1. The identifier (counter number) must be pinned exactly. A tag.js or
 *      watch/ URL identifying a different counter is NOT an expected provider
 *      fixture. It is a negative control — any such request must fail the
 *      audit instead of being fulfilled.
 *   2. The URL shape must match the production runtime:
 *        tag   = https://mc.yandex.<ru|com>/metrika/tag.js?id=<counter>
 *        pixel = https://mc.yandex.<ru|com>/watch/<counter>
 *      (js/site-consent.js line 80 builds the tag URL with the counter; the
 *      emitted noscript pixel uses the watch URL.)
 *
 * The caller passes the two counters the site declares:
 *   currentCounter — the counter the site is allowed to emit (strict).
 *   retiredCounter — the counter that was deliberately retired by the consent
 *                    rollout; never an expected fixture.
 *
 * Defaults describe the consent-gated boundary that PR #2561 lands
 * (js/site-consent.js: `var COUNTER = 108779157;`). Callers must pass these
 * two counters explicitly once the consent runtime is wired in — do NOT loosen
 * the patterns to accept "any counter": that defeats the strict identifier
 * check and leaves the retired counter unobservable.
 *
 * Integration status — read before editing
 * ----------------------------------------
 * The browser fixture implementation (scripts/home-browser-lifecycle-contract.mjs)
 * is shared with PR #2561 (exclusive-file collision with the consent lane) and
 * is therefore out of scope for this session. This module carries the strict
 * contract as a tested library; the mechanical swap — importing this module and
 * deleting the inline regex block — must happen on the consent lane, once its
 * lane owns the file, not in a separate PR against a shared path.
 */
'use strict';

export const DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER = 108779157;
export const DEFAULT_RETIRED_YANDEX_METRIKA_COUNTER = 108353327;

export const LOCAL_YANDEX_METRIKA_PIXEL_PATH = '/__fixtures/yandex-metrika-pixel.gif';

/**
 * One exact tag-URL match, anchored to the id parameter of the CURRENT counter.
 * Matches the production runtime's tag URL only. Rejects any other counter and
 * any over- or under-specific shape.
 */
export function metrikaTagPattern(counter = DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER) {
  return new RegExp(`^https:\\/\\/mc\\.yandex\\.(?:ru|com)\\/metrika\\/tag\\.js\\?id=${counter}(?:&|$)`, 'i');
}

/**
 * One exact pixel-URL match, anchored to the counter in /watch/<counter>.
 * Rejects every other counter.
 */
export function metrikaPixelPattern(counter = DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER) {
  return new RegExp(`^https:\\/\\/mc\\.yandex\\.(?:ru|com)\\/watch\\/${counter}(?:[?#]|$)`, 'i');
}

/**
 * Canonical tag URL for a counter (used by tests and documentation).
 */
export function canonicalTagUrl(counter, domain = 'ru') {
  const normalized = String(domain).toLowerCase() === 'com' ? 'com' : 'ru';
  return `https://mc.yandex.${normalized}/metrika/tag.js?id=${counter}`;
}

/**
 * Canonical pixel URL for a counter (used by the fixture rewrite harness).
 */
export function canonicalPixelUrl(counter, domain = 'ru') {
  const normalized = String(domain).toLowerCase() === 'com' ? 'com' : 'ru';
  return `https://mc.yandex.${normalized}/watch/${counter}`;
}

function parseTagCounter(url) {
  const id = url.searchParams.get('id');
  return /^\d{4,12}$/.test(id || '') ? Number(id) : null;
}

function parsePixelCounter(url) {
  const match = /^\/watch\/(\d{4,12})$/.exec(url.pathname);
  if (!match) return null;
  const counter = Number(match[1]);
  return Number.isFinite(counter) ? counter : null;
}

/**
 * Classify a URL against the current and retired counters.
 * Returns 'current-tag' | 'current-pixel' | 'retired-tag' | 'retired-pixel'
 * | null (unrelated or unknown counter).
 */
export function classifyMetrikaUrl(
  url,
  currentCounter = DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER,
  retiredCounter = DEFAULT_RETIRED_YANDEX_METRIKA_COUNTER,
) {
  if (typeof url !== 'string' || !url) return null;
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  const isMetrikaDomain = /^mc\.yandex\.(?:ru|com)$/i.test(parsed.hostname);
  if (!isMetrikaDomain) return null;
  let counter = null;
  let kind = null;
  if (/^\/metrika\/tag\.js$/i.test(parsed.pathname)) {
    counter = parseTagCounter(parsed);
    kind = 'tag';
  } else if (/^\/watch\/\d/.test(parsed.pathname)) {
    counter = parsePixelCounter(parsed);
    kind = 'pixel';
  }
  if (counter == null || kind == null) return null;
  if (counter === currentCounter) return `current-${kind}`;
  if (counter === retiredCounter) return `retired-${kind}`;
  return null;
}

/**
 * Rewrite the exact CURRENT-counter pixel URLs in HTML to the local fixture
 * path. The retired counter's pixel URLs are deliberately NOT rewritten —
 * they remain observable so a leaked legacy pixel fails the audit.
 */
export function rewritePixelUrlsForFixture(
  html,
  currentCounter = DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER,
  localPath = LOCAL_YANDEX_METRIKA_PIXEL_PATH,
) {
  let out = String(html ?? '');
  for (const pixel of [canonicalPixelUrl(currentCounter, 'ru'), canonicalPixelUrl(currentCounter, 'com')]) {
    out = out.split(pixel).join(localPath);
  }
  return out;
}

// Serve the real build under its production origin without contacting the site.
// Install provider fixtures afterwards, so unhandled external requests stay blocked.
export const SITE_ORIGIN = 'https://gospod-bog.ru';
export async function serveLocalBuild(context, localBase, origin = SITE_ORIGIN) {
  const local = new URL(localBase);
  if (local.protocol !== 'http:' || local.hostname !== '127.0.0.1') {
    throw new Error('Expected a loopback dist server');
  }
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    // Keep file I/O independent of the browser context. A navigation can close
    // it with subresources still in flight, invalidating APIResponse.dispose().
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD') return route.abort('blockedbyclient');
    const response = await fetch(local.origin + url.pathname + url.search, {
      method, redirect: 'manual',
    });
    const headers = Object.fromEntries(response.headers);
    delete headers['transfer-encoding'];
    delete headers['content-encoding'];
    delete headers['content-length'];
    await route.fulfill({
      status: response.status, headers, body: Buffer.from(await response.arrayBuffer()),
    });
  });
}
