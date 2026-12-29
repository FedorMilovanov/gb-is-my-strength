#!/usr/bin/env node
/**
 * Shared responsive contract across every built series family and all book
 * landings. Run only after a production-like build. Does not rewrite source.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium, firefox, webkit } from 'playwright';
import readerDesktop from './lib/reader-desktop-contract.js';
const desktopRoutes = new Set(readerDesktop.buildDesktopReaderContract().routes);

// CSS relative colors serialize as color(srgb ... / alpha) in modern engines.
// Check both syntaxes so opacity regressions cannot hide behind serialization.
function computedColorAlpha(color) {
  const rgba = /^rgba\([^)]*,\s*([\d.]+)\s*\)$/i.exec(color);
  const modern = /^color\([^)]*\/\s*([\d.]+)\s*\)$/i.exec(color);
  return Number((rgba || modern)?.[1] ?? 1);
}

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
assert.ok(fs.existsSync(dist), 'Build dist first');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css',
  '.js': 'text/javascript', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.json': 'application/json',
};
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name);
    return e.isDirectory() ? walk(f) : e.name === 'index.html' ? [f] : [];
  });
}
function routeFor(file) {
  const rel = path.relative(dist, file).replaceAll('\\', '/');
  return '/' + rel.replace(/(?:^|\/)index\.html$/, '').replace(/^\/|\/$/g, '') + (rel === 'index.html' ? '' : '/');
}
const readerBySeries = new Map(), discoveredLandings = new Set();
const missingSemanticOwners = [];
let readerPages = 0;
for (const file of walk(dist)) {
  const html = fs.readFileSync(file, 'utf8'), route = routeFor(file);
  if (html.includes('data-reader-landing="book"')) discoveredLandings.add(route);
  if (!html.includes('data-gill-v16=')) continue;
  readerPages++;
  if (!html.includes('data-reader-engine="series"') ||
      !/data-reader-shape="(?:flat|book)"/.test(html)) missingSemanticOwners.push(route);
  const series = html.match(/<body[^>]*\bdata-gbs2-series="([^"]+)"/)?.[1];
  if (series && !readerBySeries.has(series)) readerBySeries.set(series, route);
}
assert.ok(readerPages >= 68, 'Expected full shared series corpus; found ' + readerPages);
assert.deepEqual(missingSemanticOwners, [], 'Every shared series reader needs semantic owner/shape');
assert.ok(readerBySeries.size >= 7, 'Expected all seven shared series families; found ' + readerBySeries.size);
// Existing public book landings remain mandatory fixtures. New landing routes
// join the same contract automatically through data-reader-landing="book".
const landingRoutes = [...new Set(['/hard-texts/', '/baptisty-rossii/', ...discoveredLandings])];
const routes = [
  ...[...readerBySeries].map(([series, route]) => ({ kind: 'reader', series, route })),
  ...landingRoutes.map((route) => ({ kind: 'landing', route })),
];
const gillPart2Route = '/articles/dzhon-gill-chast-2-uchenyi/';
if (!routes.some((item) => item.route === gillPart2Route)) {
  routes.push({ kind: 'reader', series: 'gill-part2', route: gillPart2Route });
}
const server = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const file = path.resolve(dist, '.' + (url.endsWith('/') ? url + 'index.html' : url));
    const rel = path.relative(dist, file);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end(); return;
    }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (error) { res.writeHead(500).end(String(error)); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const drivers = { chromium, firefox, webkit };
const selectedEngines = (process.env.GB_LAYOUT_ENGINES || 'chromium,firefox,webkit').split(',').map((name) => name.trim());
assert.ok(selectedEngines.length > 0 && selectedEngines.every((name) => name in drivers),
  'GB_LAYOUT_ENGINES must list chromium, firefox and/or webkit');
let passed = 0, covers = 0, defaultCases = 0;
const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1120, 1121, 1199, 1200, 1280, 1359, 1360, 1440, 1600, 1920];
const failures = [];
try {
  for (const engine of selectedEngines) {
    const driver = drivers[engine];
    const localChromium = engine === 'chromium' && process.env.GB_CHROMIUM_EXECUTABLE_PATH;
    const browser = await driver.launch({
      headless: true,
      ...(localChromium ? {
        executablePath: process.env.GB_CHROMIUM_EXECUTABLE_PATH,
        args: ['--no-sandbox', '--no-zygote'],
      } : {}),
    });
    try {
      for (const width of widths) {
        const context = await browser.newContext({
          viewport: { width, height: width <= 768 ? 844 : 900 }, isMobile: width <= 768,
          hasTouch: width <= 768, serviceWorkers: 'block', reducedMotion: 'reduce',
        });
        const page = await context.newPage();
        await page.route('**/*', (r) =>
          r.request().url().startsWith(origin) ? r.continue() : r.abort());
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        for (const candidate of routes) {
          try {
            const url = new URL(candidate.route, origin);
            if (candidate.kind === 'reader' && width >= 1121 && desktopRoutes.has(candidate.route)) {
              const defaultResponse = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 13000 });
              assert.equal(defaultResponse?.status(), 200, 'default reader HTTP status');
              await page.waitForFunction(() => document.body.classList.contains('np-w57-ready') &&
                window.__NP_UNIVERSAL_PREVIEW__?.ready && window.__NP_W57_ANNOTATIONS__?.ready,
                null, { timeout: 15000 });
              const owner = await page.evaluate(() => {
                const visible = el => !!el && el.getBoundingClientRect().width > 2 &&
                  el.getBoundingClientRect().height > 2 && getComputedStyle(el).visibility !== 'hidden';
                return {
                  explicit: new URLSearchParams(location.search).has('reader-pilot'),
                  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                  rails: [...document.querySelectorAll('[data-gill-v16] .gbs-rail')].filter(visible)
                    .map(el => el.dataset.readerIntegratedRail),
                  outline: visible(document.querySelector('#npUOutline')),
                  top: visible(document.querySelector('.mobile-top-bar')),
                  bottom: visible(document.querySelector('.mobile-bottom-bar')),
                };
              });
              assert.equal(owner.explicit, false, 'default ARGON must not fall back');
              assert.ok(owner.overflow <= 2, 'default ARGON horizontal overflow');
              assert.deepEqual(owner.rails, width >= 1121 ? ['series'] : [],
                'one integrated W57 series rail only from the owner-approved 1121px desktop breakpoint');
              assert.equal(owner.outline, width < 1121,
                'the outline remains only below the owner-approved 1121px W57 desktop breakpoint');
               assert.equal(await page.locator('.np-u-narrow-series-actions').count(), 0,
                 'W57 must never create a second midrange action slot');
              assert.deepEqual([owner.top, owner.bottom], [false, false], 'no duplicate native mobile bars in desktop ARGON');
              defaultCases++;
              // The established native breakpoint assertions below are a
              // separate Classic comparison, not an expectation of ARGON.
              url.searchParams.set('reader-pilot', '0');
            }
            const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 13000 });
            assert.equal(response?.status(), 200, 'HTTP status');
            await page.waitForTimeout(50);
            const state = await page.evaluate(() => {
              const visible = (el) => {
                if (!el) return false;
                const style = getComputedStyle(el), rect = el.getBoundingClientRect();
                return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 2 && rect.height > 2;
              };
              const rail = document.querySelector('[data-gill-v16] .gbs-rail, .gbs2-world:not([data-gill-v16]) .gbs2-rail');
              const art = document.querySelector('.gbs2-hero[data-reader-cover-fit="contain"]');
              const img = art?.querySelector('img'), style = img ? getComputedStyle(img) : null;
              return {
                argonRuntime: !!window.__NP_UNIVERSAL_PREVIEW__ || !!window.__NP_W57_ANNOTATIONS__,
                docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                railVisible: visible(rail),
                topVisible: visible(document.querySelector('.mobile-top-bar')),
                bottomVisible: visible(document.querySelector('.mobile-bottom-bar')),
                landingRail: !!document.querySelector('.gbs2-rail'),
                compactLandingHeader: visible(document.querySelector('.gbs2-mobile-head')),
                landingShape: document.body.dataset.readerShape,
                landingRole: document.body.dataset.readerLanding,
                media: style ? {
                  fit: style.objectFit, height: img.getBoundingClientRect().height,
                  frameHeight: art.getBoundingClientRect().height, transform: style.transform,
                } : null,
              };
            });
            assert.ok(state.docOverflow <= 2, 'horizontal overflow ' + state.docOverflow + 'px');
            const desktop = width >= 1360;
            if (candidate.kind === 'reader') {
              assert.equal(state.argonRuntime, false, 'native layout comparison must not contain ARGON');
              assert.equal(state.railVisible, desktop, 'shared series rail breakpoint');
              assert.equal(state.topVisible, !desktop, 'shared series top-bar breakpoint');
              assert.equal(state.bottomVisible, !desktop, 'shared series bottom-bar breakpoint');
              if (width <= 480) {
                // Shared series hit targets must not overlap Play or shrink the
                // choices into the narrow Learning slot at 320px. Real browser
                // geometry + a touchscreen gesture exercise each theme/series.
                await page.waitForFunction(() => {
                  const root = document.querySelector('[data-reader-mobile-speed][data-gill-mobile-bar]');
                  const badge = document.getElementById('mobSpdBadge');
                  const rail = document.getElementById('mobileSpeedrail');
                  return root?.dataset.readerSpeedBound === '1' && badge?.getAttribute('aria-controls') === rail?.id;
                }, null, { timeout: 8000 });
                const hit = await page.evaluate(() => {
                  const play = document.querySelector('.mobile-playwrap .gb-ember');
                  const badge = document.getElementById('mobSpdBadge');
                  const learning = document.querySelector('.reader-mobile-menu-trigger');
                  const r = (el) => el?.getBoundingClientRect();
                  const isHit = (el) => {
                    const rect = r(el);
                    if (!rect) return false;
                    const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
                    return at === el || el.contains(at);
                  };
                  const p = r(play), b = r(badge), l = r(learning);
                  const overlap = p && b ?
                    Math.max(0, Math.min(p.right, b.right) - Math.max(p.left, b.left)) *
                    Math.max(0, Math.min(p.bottom, b.bottom) - Math.max(p.top, b.top)) : -1;
                  return {
                    play: p ? { w: p.width, h: p.height, hit: isHit(play) } : null,
                    badge: b ? { w: b.width, h: b.height, hit: isHit(badge) } : null,
                    learning: l ? { w: l.width, h: l.height, hit: isHit(learning) } : null,
                    overlap,
                  };
                });
                assert.ok(hit.play && hit.badge && hit.learning, 'missing shared speed/Play/Learning controls');
                assert.ok(hit.play.w >= 43 && hit.play.h >= 43 && hit.play.hit, 'Play hit target lost');
                const rateMin = 43.5;
                assert.ok(hit.badge.w >= rateMin && hit.badge.h >= 43 && hit.badge.hit, 'speed hit target too small');
                assert.ok(hit.learning.w >= 43.5 && hit.learning.h >= 43.5, 'Learning/Help touch target is below 44px');
                if (candidate.route === gillPart2Route && width <= 430) {
                  const shelf = page.locator('.gill-series-shelf');
                  assert.equal(await shelf.count(), 1, 'Gill Part II must contain one canonical series shelf');
                  assert.ok(await shelf.isVisible(), 'Gill series shelf must be visible at every mobile width');
                  const shelfBox = await shelf.boundingBox();
                  assert.ok(shelfBox && shelfBox.y < 844 && shelfBox.y + shelfBox.height > 0,
                    'Gill series shelf must enter the initial 320–430px viewport');
                  assert.equal(await shelf.locator('.shelf-card').count(), 4, 'Gill shelf must retain all four authored parts');
                  const controls = shelf.locator('.shelf-controls');
                  await controls.waitFor({state:'visible',timeout:8000});
                  assert.equal(await controls.locator('button').count(), 2, 'Gill mobile shelf must retain both navigation controls');
                  const bottom = page.locator('.mobile-bottom-bar');
                  assert.ok(await bottom.isVisible(), 'Gill Part II bottom bar must remain visible');
                  const currentPart = bottom.locator('.mobile-btoc-section__main');
                  assert.ok(await currentPart.isVisible(), 'Gill bottom bar must retain the current-part title');
                  assert.match(await currentPart.innerText(), /Часть II/i, 'Gill bottom bar must identify Part II');
                  if (width === 320) {
                    const analytics = page.locator('.mobile-top-bar [data-gill-marginalia-open]');
                    const analyticsState = await analytics.evaluate(el => {
                      const label = el.querySelector('span');
                      const style = label ? getComputedStyle(label) : null;
                      const rect = label?.getBoundingClientRect();
                      const buttonRect = el.getBoundingClientRect();
                      return { text: label?.textContent?.trim() || '', display: style?.display || '',
                        visibility: style?.visibility || '', fontSize: style ? parseFloat(style.fontSize) : 0,
                        width: rect?.width || 0, height: rect?.height || 0,
                        buttonWidth: buttonRect.width, buttonHeight: buttonRect.height,
                        scrollWidth: label?.scrollWidth || 0, clientWidth: label?.clientWidth || 0,
                        scrollHeight: label?.scrollHeight || 0, clientHeight: label?.clientHeight || 0,
                        ariaLabel: el.getAttribute('aria-label') || '' };
                    });
                    assert.match(analyticsState.text, /Аналитика/i, 'Gill Analytics label text is missing at 320px');
                    assert.notEqual(analyticsState.display, 'none', 'Gill Analytics label is hidden at 320px');
                    assert.notEqual(analyticsState.visibility, 'hidden', 'Gill Analytics label is invisible at 320px');
                    assert.ok(analyticsState.fontSize >= 10.5, 'Gill Analytics label is too small at 320px: ' + analyticsState.fontSize + 'px');
                    assert.ok(analyticsState.buttonWidth >= 44 && analyticsState.buttonHeight >= 44, 'Gill Analytics hit target is smaller than 44×44 at 320px');
                    assert.ok(analyticsState.width > 0 && analyticsState.height >= 10, 'Gill Analytics label has no readable geometry at 320px');
                    assert.ok(analyticsState.scrollWidth <= analyticsState.clientWidth + 1 &&
                      analyticsState.scrollHeight <= analyticsState.clientHeight + 1, 'Gill Analytics label is clipped at 320px');
                    assert.match(analyticsState.ariaLabel, /аналит/i, 'Gill Analytics accessible name missing at 320px');
                  }
                  if (width <= 360) {
                    const kicker = bottom.locator('.mobile-btoc-section__label');
                    const kickerState = await kicker.evaluate(el => {
                      const style = getComputedStyle(el), rect = el.getBoundingClientRect();
                      return { text: el.textContent?.trim() || '', display: style.display,
                        visibility: style.visibility, fontSize: parseFloat(style.fontSize),
                        width: rect.width, height: rect.height, scrollWidth: el.scrollWidth,
                        clientWidth: el.clientWidth, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
                    });
                    assert.match(kickerState.text, /Сейчас читаете/i, 'Gill bottom-bar kicker text is missing');
                    assert.notEqual(kickerState.display, 'none', 'Gill bottom-bar kicker is hidden');
                    assert.notEqual(kickerState.visibility, 'hidden', 'Gill bottom-bar kicker is invisible');
                    assert.ok(kickerState.fontSize >= 9, 'Gill bottom-bar kicker is too small');
                    assert.ok(kickerState.width > 30 && kickerState.height >= 9, 'Gill bottom-bar kicker was reduced to a 1px screen-reader target');
                    assert.ok(kickerState.scrollWidth <= kickerState.clientWidth + 1 &&
                      kickerState.scrollHeight <= kickerState.clientHeight + 1, 'Gill bottom-bar kicker is clipped');
                  }

                }
                assert.ok(hit.overlap <= .5, 'speed target overlaps Play by ' + hit.overlap + 'px²');
                await page.locator('#mobSpdBadge').tap();
                await page.waitForTimeout(80);
                const chooser = await page.evaluate(() => {
                  const badge = document.getElementById('mobSpdBadge');
                  const rail = document.getElementById('mobileSpeedrail');
                  const rect = rail?.getBoundingClientRect();
                  const header = document.querySelector('.mobile-top-bar')?.getBoundingClientRect();
                  const choices = [...(rail?.querySelectorAll('[data-speed]') || [])].map((el) => {
                    const r = el.getBoundingClientRect();
                    return { w: r.width, h: r.height, x: r.x, right: r.right, y: r.y };
                  });
                  return {
                    expanded: badge?.getAttribute('aria-expanded'),
                    controls: badge?.getAttribute('aria-controls'),
                    hidden: rail?.hidden, ariaHidden: rail?.getAttribute('aria-hidden'),
                    panel: rect ? { x: rect.x, right: rect.right, y: rect.y, width: rect.width } : null,
                    headerBottom: header?.bottom,
                    headerTop: header?.top,
                    horizontalScroll: rail?.scrollWidth > rail?.clientWidth,
                    railScrollWidth: rail?.scrollWidth,
                    railClientWidth: rail?.clientWidth,
                    learningAccessible: (() => {
                      const el = document.querySelector('.reader-mobile-menu-trigger');
                      return Boolean(el && el.getAttribute('aria-hidden') !== 'true' && !el.inert);
                    })(),
                    background: getComputedStyle(rail).backgroundColor, choices,
                  };
                });
                assert.equal(chooser.expanded, 'true', 'speed trigger ARIA did not open');
                assert.equal(chooser.controls, 'mobileSpeedrail', 'speed trigger has no owned picker');
                assert.equal(chooser.hidden, false, 'speed picker remains hidden');
                assert.equal(chooser.ariaHidden, 'false', 'speed picker remains inert to a11y');
                assert.equal(chooser.learningAccessible, false,
                  'displaced Learning button must become inert while inline speed choices occupy its slot');
                assert.ok(chooser.panel && chooser.panel.x >= 0 &&
                  chooser.panel.right <= width + 1 &&
                  chooser.panel.y >= chooser.headerTop - 1 && chooser.panel.y + 44 <= chooser.headerBottom + 2,
                  'canonical speed picker must remain inside the same 44px mobile top bar');
                assert.ok(computedColorAlpha(chooser.background) >= .98,
                  'speed popover must have opaque theme background: ' + chooser.background);
                const darkSurface = await page.evaluate(() => {
                  const html = document.documentElement, before = html.classList.contains('dark');
                  html.classList.add('dark');
                  const bg = getComputedStyle(document.getElementById('mobileSpeedrail')).backgroundColor;
                  html.classList.toggle('dark', before);
                  return bg;
                });
                assert.ok(computedColorAlpha(darkSurface) >= .98,
                  'dark speed popover must be opaque: ' + darkSurface);
                assert.equal(chooser.choices.length, 6, 'speed choices lost');
                assert.ok(chooser.choices.every((x) => x.w >= 43 && x.h >= 43),
                  'inline speed choices lost their 44px touch targets');
                assert.ok(chooser.railScrollWidth >= chooser.railClientWidth &&
                  (width > 430 || chooser.horizontalScroll),
                  'narrow inline rail should scroll horizontally when six choices do not fit');
                const uniqueY = new Set(chooser.choices.map((x) => Math.round(x.y)));
                assert.equal(uniqueY.size, 1,
                  'all six canonical speed choices must remain on one line');
                await page.keyboard.press('Escape');
                await page.waitForFunction(() => {
                  const rail = document.getElementById('mobileSpeedrail');
                  const learning = document.querySelector('.reader-mobile-menu-trigger');
                  return !!rail && rail.inert && rail.getAttribute('aria-hidden') === 'true' && !!learning && !learning.inert;
                }, null, { timeout: 1800 });
                const escaped = await page.evaluate(() => ({
                  expanded: document.getElementById('mobSpdBadge')?.getAttribute('aria-expanded'),
                  ariaHidden: document.getElementById('mobileSpeedrail')?.getAttribute('aria-hidden'),
                  focus: document.activeElement?.id,
                }));
                assert.deepEqual(escaped, { expanded: 'false', ariaHidden: 'true', focus: 'mobSpdBadge' },
                  'Escape did not close speed chooser and restore trigger focus');
              }
            } else {
              // Check the visual invariant first, before semantic metadata, so
              // the red regression names the actual breakpoint divergence.
              if (state.landingRail) {
                assert.equal(state.railVisible, desktop, 'book landing / reader rail breakpoint mismatch');
                assert.equal(state.compactLandingHeader, !desktop, 'book landing compact header mismatch');
              }
              assert.equal(state.landingRole, 'book', 'book landing semantic owner');
              assert.equal(state.landingShape, 'book', 'book landing canonical shape');
            }
            if (state.media) {
              covers++;
              assert.equal(state.media.fit, 'contain', 'lettered artwork is cropped');
              assert.ok(Math.abs(state.media.height - state.media.frameHeight) <= 2, 'artwork frame is clipped');
              assert.equal(state.media.transform, 'none', 'parallax crops lettered artwork');
            }
            assert.deepEqual(pageErrors, [], 'browser errors');
            passed++;
          } catch (error) {
            failures.push({ engine, width, ...candidate, error: String(error.message || error).slice(0, 230) });
          }
          pageErrors.length = 0;
        }
        await context.close();
      }
      // #2554: verify the actual Heart neighbour-card projection, not merely
      // source strings or the hero artwork, in Chromium and WebKit.
      const heartRoutes = [
        { route: '/articles/krajne-li-isporcheno-serdce/', cardCount: 1 },
        { route: '/articles/rimlyanam-7-veruyushchiy-ili-neveruyushchiy/', cardCount: 2 },
        { route: '/articles/novoe-serdce/', cardCount: 2 },
        { route: '/articles/serdce-i-duh/', cardCount: 1 },
      ];
      const expectedCoverBySlug = new Map([
        ['krajne-li-isporcheno-serdce', 'og-krajne-isporcheno-600w.webp'],
        ['rimlyanam-7-veruyushchiy-ili-neveruyushchiy', 'og-rimlyanam-7-600w.webp'],
        ['novoe-serdce', 'III'],
        ['serdce-i-duh', 'IV'],
      ]);
      for (const width of [320, 1440]) {
        const context = await browser.newContext({
          viewport: { width, height: 880 }, isMobile: width <= 768,
          hasTouch: width <= 768, serviceWorkers: 'block',
        });
        const page = await context.newPage();
        await page.route('**/*', (r) =>
          r.request().url().startsWith(origin) ? r.continue() : r.abort());
        for (const { route, cardCount } of heartRoutes) {
          try {
          const response = await page.goto(new URL(route, origin).href, {
            waitUntil: 'domcontentloaded', timeout: 13000,
          });
          assert.equal(response?.status(), 200, 'Heart route HTTP status: ' + route);
          const nav = page.getByRole('navigation', { name: 'Соседние части серии' });
          await nav.waitFor({ state: 'visible' });
          const cards = nav.locator('a.gbs2-next-card');
          assert.equal(await cards.count(), cardCount, 'Heart page neighbour-card count: ' + route);
          for (let i = 0; i < await cards.count(); i++) {
            const card = cards.nth(i), href = await card.getAttribute('href');
            const target = new URL(href, page.url());
            const slug = target.pathname.split('/').filter(Boolean).at(-1);
            const expected = expectedCoverBySlug.get(slug);
            assert.ok(expected, 'unexpected Heart neighbour target: ' + target.pathname);
            const cover = card.locator('.gbs2-next-cover');
            const actual = await cover.evaluate(async (el) => {
              const background = getComputedStyle(el).backgroundImage;
              const match = /^url\((.*)\)$/.exec(background);
              const url = match?.[1].replace(/^['"]|['"]$/g, '');
              if (!url) return { background, loaded: false, label: el.textContent.trim() };
              const image = new Image();
              image.src = url;
              try { await image.decode(); } catch {}
              return { background, loaded: image.naturalWidth > 0, label: el.textContent.trim() };
            });
            if (expected === 'III' || expected === 'IV') {
              assert.equal(actual.loaded, false, 'unapproved Heart cover must remain a numeral fallback');
              assert.equal(actual.label, expected, 'Roman fallback must be visible: ' + slug);
            } else {
              assert.ok(actual.background.includes(expected), 'wrong neighbour-card cover for ' + slug + ': ' + actual.background);
              assert.equal(actual.loaded, true, 'neighbour-card cover failed to decode: ' + expected);
              assert.equal(actual.label, '', 'image-backed card must not show fallback text');
            }
            await card.scrollIntoViewIfNeeded();
            const hit = await card.evaluate((el) => {
              const r = el.getBoundingClientRect();
              const x = r.left + r.width / 2, y = r.top + r.height / 2;
              return r.width > 0 && r.height > 0 && x >= 0 && x <= innerWidth &&
                y >= 0 && y <= innerHeight && (el === document.elementFromPoint(x, y) || el.contains(document.elementFromPoint(x, y)));
            });
            assert.equal(hit, true, 'neighbour card must be visible and center-hit-testable at ' + width + 'px');
          }
          await page.evaluate(() => document.documentElement.classList.add('dark'));
          const darkCover = await cards.locator('.gbs2-next-cover').first().evaluate((el) => getComputedStyle(el).backgroundImage);
          assert.ok(darkCover && darkCover !== 'none', 'dark theme must retain neighbour cover: ' + route);
          await page.emulateMedia({ media: 'print' });
          assert.equal(await page.locator('nav.gbs2-next[aria-label="Соседние части серии"]').evaluate((el) => getComputedStyle(el).display), 'none', 'neighbour navigation must remain excluded from print');
          await page.emulateMedia({ media: 'screen' });
          await page.evaluate(() => document.documentElement.classList.remove('dark'));
          const first = cards.first(), targetPath = new URL(await first.getAttribute('href'), page.url()).pathname;
          await Promise.all([page.waitForURL((url) => url.pathname === targetPath), first.click()]);
          assert.equal(new URL(page.url()).pathname, targetPath, 'neighbour-card navigation must reach its linked Heart part');
          passed++;
          } catch (error) {
            const detail = String(error?.stack || error).replace(/\s+/g, ' ').slice(0, 900);
            console.error(`::error title=Heart neighbour browser contract::${engine} ${width}px ${route}: ${detail}`);
            throw error;
          }
        }
        await context.close();
      }
      console.log(engine + ': 8 Heart neighbour-card route/profile cases complete');
    } finally { await browser.close(); }
    console.log(engine + ': ' + routes.length * widths.length + ' native/landing cases complete');
  }
} finally { await new Promise((resolve) => server.close(resolve)); }
if (covers === 0) failures.push({ error: 'No lettered artwork cover tested (data-reader-cover-fit=contain)' });
console.log(JSON.stringify({
  total: passed + failures.length, passed, failed: failures.length,
  series: [...readerBySeries.keys()], landings: landingRoutes,
  coverCases: covers, defaultArgonCases: defaultCases, failures,
}, null, 2));
if (failures.length) process.exitCode = 1;
