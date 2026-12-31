#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolveSourceSha } from './lib/source-identity.mjs';

const SOURCE_SHA = resolveSourceSha();
import { chromium, webkit } from 'playwright';

const require = createRequire(import.meta.url);
const { buildPublicSurfaceRegistry } = require('./lib/public-surface-registry.js');
const { isDesktopReaderRoute } = require('./lib/reader-desktop-contract.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const REPORTS = path.join(ROOT, 'reports');
const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const BROWSER_MATRIX = String(process.env.READER_CONTROLS_BROWSERS || 'chromium,webkit')
  .split(',').map((value) => value.trim()).filter(Boolean);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};

fs.mkdirSync(REPORTS, { recursive: true });
assert.ok(fs.existsSync(DIST), 'production-like dist is required');

const registry = buildPublicSurfaceRegistry();
assert.deepEqual(registry.errors, [], `public surface registry must be green: ${registry.errors.join('; ')}`);
const reading = registry.entries.filter((entry) => entry.routeRole === 'reading');
const articleRoutes = reading.filter((entry) => entry.surface === 'article').map((entry) => entry.route);
const desktopReaderRoutes = new Set(reading.filter(isDesktopReaderRoute).map(entry => entry.route));
const flatSeries = reading.find((entry) => entry.surface === 'series' && entry.seriesShape === 'flat');
const bookSeries = reading.find((entry) => entry.surface === 'series' && entry.seriesShape === 'book');
assert.ok(articleRoutes.length > 0, 'public authority must expose standalone reading articles');
assert.ok(flatSeries, 'public authority must expose a flat reading series representative');
assert.ok(bookSeries, 'public authority must expose a book reading series representative');

function distHtmlPath(route) {
  if (route === '/') return path.join(DIST, 'index.html');
  return path.join(DIST, route.replace(/^\/+|\/+$/g, ''), 'index.html');
}

const menuEntries = registry.entries.filter((entry) => {
  if (entry.status !== 'production-dist') return false;
  const file = distHtmlPath(entry.route);
  if (!fs.existsSync(file)) return false;
  const html = fs.readFileSync(file, 'utf8');
  return html.includes('id="hMobileMenuBtn"') && html.includes('id="hMobileNav"');
});
const menuRoutes = menuEntries.map((entry) => entry.route);
assert.ok(menuRoutes.length > 0, 'public authority must expose site-menu routes');
for (const entry of menuEntries) {
  const html = fs.readFileSync(distHtmlPath(entry.route), 'utf8');
  const hasNoJsFallback = entry.route === '/'
    ? html.includes('class="h-nojs-nav"')
    : html.includes('data-gb-site-menu-nojs');
  assert.ok(hasNoJsFallback, `${entry.route}: site menu has no truthful no-JS fallback`);
}

const longLockRoutes = new Set([
  '/', '/articles/', '/biografii/', '/hard-texts/', '/pastor-series/',
  articleRoutes[0], '/articles/dzhon-gill-chast-1-chelovek/', flatSeries.route, bookSeries.route,
].filter(Boolean));
const screenshotRoutes = new Map([
  ['/', 'home'],
  ['/articles/', 'articles-landing'],
  ['/biografii/', 'biografii-landing'],
  ['/hard-texts/', 'hard-texts-landing'],
  ['/pastor-series/', 'pastor-series-landing'],
  ['/nagornaya/seriya/', 'nagornaya-series-landing'],
  ['/baptisty-rossii/', 'baptisty-landing'],
  ['/articles/dzhon-gill-chast-1-chelovek/', 'gill-reader'],
  [articleRoutes[0], 'standalone-reader'],
  [flatSeries.route, 'flat-series-reader'],
  [bookSeries.route, 'book-series-reader'],
].filter(([route]) => Boolean(route)));

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      let target = path.join(DIST, pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/')) target = path.join(target, 'index.html');
      if (!path.extname(target)) target = path.join(target, 'index.html');
      if (!target.startsWith(DIST) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(target)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

const checks = [];
function check(engine, viewport, route, id, pass, evidence = null) {
  checks.push({ engine, viewport, route, id, pass: Boolean(pass), evidence });
  assert.ok(pass, `${engine}/${viewport} ${route}: ${id}${evidence ? ` :: ${JSON.stringify(evidence)}` : ''}`);
}

// Loopback Reader contracts exercise first-party assets, not live analytics.
// Fulfill only the telemetry origins to prevent delayed cross-document CORS
// errors; all first-party delivery and pageerror assertions remain intact.
async function isolateTelemetry(context) {
  await context.route(/^https:\/\/(?:mc\.yandex\.(?:ru|com)|mdd\.yandex\.net)\//i, route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '', headers: { 'access-control-allow-origin': '*' } }));
}

async function waitForReader(page) {
  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(() => !document.readyState || document.readyState !== 'loading');
  await page.waitForTimeout(180);
}

async function relationAudit(page) {
  return page.evaluate(() => {
    const missing = [];
    for (const attr of ['aria-controls', 'aria-labelledby', 'aria-describedby']) {
      document.querySelectorAll(`[${attr}]`).forEach((node) => {
        const ids = String(node.getAttribute(attr) || '').trim().split(/\s+/).filter(Boolean);
        ids.forEach((id) => { if (!document.getElementById(id)) missing.push({ attr, id, owner: node.id || node.className || node.tagName }); });
      });
    }
    return missing;
  });
}

async function menuSnapshot(page) {
  return page.evaluate(() => {
    const trigger = document.getElementById('hMobileMenuBtn');
    const panel = document.getElementById('hMobileNav');
    const html = document.documentElement;
    const body = document.body;
    const searchOpen = Boolean(
      document.querySelector('.cp-backdrop.is-open, .cp-panel[aria-hidden="false"], #gbCommandPalette.is-open, #gbCommandPalette[aria-hidden="false"]')
    );
    return {
      owner: trigger?.getAttribute('data-gb-site-menu-owner') || null,
      controls: trigger?.getAttribute('aria-controls') || null,
      expanded: trigger?.getAttribute('aria-expanded') || null,
      label: trigger?.getAttribute('aria-label') || null,
      panelHidden: panel?.getAttribute('aria-hidden') || null,
      panelOpen: Boolean(panel?.classList.contains('open')),
      panelInert: Boolean(panel?.hasAttribute('inert') || panel?.inert),
      focusInside: Boolean(panel?.contains(document.activeElement)),
      focusReturned: document.activeElement === trigger,
      overlayTop: html.getAttribute('data-overlay-top'),
      overlayCount: html.getAttribute('data-overlay-count'),
      scrollLocked: html.getAttribute('data-scroll-locked') === '1'
        && body.style.position === 'fixed'
        && body.style.overflow === 'hidden',
      searchOpen,
    };
  });
}

async function waitForSiteMenuOwner(page) {
  await page.waitForFunction(()=>{
    const trigger=document.getElementById('hMobileMenuBtn');
    return trigger?.getAttribute('data-gb-site-menu-owner')==='canonical-runtime'&&trigger.getAttribute('aria-controls')==='hMobileNav';
  });
  const expected=await page.evaluate(()=>!!document.querySelector('[data-gb-reader-desktop-bootstrap]')&&matchMedia('(min-width:1121px)').matches);
  if(expected)await page.waitForFunction(()=>document.body?.classList.contains('np-w57-ready')&&!!window.__NP_UNIVERSAL_PREVIEW__?.ready&&!!window.__NP_W57_ANNOTATIONS__?.ready);
}
async function assertMenuStack(page, owners, label) {
  const state = await page.evaluate(() => ({
    owners: window.OverlayRuntime.snapshot().map(layer => layer.ownerId),
    sources: Object.keys(window.SiteUtils._scrollLockSources),
    locked: document.documentElement.getAttribute('data-scroll-locked'),
  }));
  assert.deepEqual(state, {
    owners,
    sources: owners.length ? ['overlay:' + owners[0]] : [],
    locked: owners.length ? '1' : null,
  }, label);
}

// The inline command menu is a separate dismissal layer, but the sheet keeps
// the only scroll lock. Test real key delivery rather than calling close().
async function auditNestedExport(browser, origin, slug) {
  const page = await browser.newPage({ viewport: MOBILE, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const button = '#hmSheet [data-action="print"]';
  const owner = 'hermenevtika-toc';
  const menu = page.locator('#gbReaderExportMenu');
  const opener = page.locator(button);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await isolateTelemetry(page.context());
    const response = await page.goto(origin + '/articles/' + slug + '/');
    assert.equal(response.status(), 200, slug);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#hmSectionBtn').click();
    for (const [key, target] of [
      ['Tab', '#hmSheetClose'], ['Shift+Tab', '#hmSheetShareBtn'], ['Escape', button],
    ]) {
      const label = slug + ' ' + key;
      await opener.click();
      await page.waitForFunction(() => document.activeElement?.dataset.readerExportCommand === 'print');
      await assertMenuStack(page, [owner, 'reader-export-menu'], label + ' open');
      assert.equal(await opener.getAttribute('aria-expanded'), 'true');
      if (key === 'Escape') {
        await menu.evaluate(async el => {
          await Promise.allSettled(el.getAnimations({ subtree: true })
            .filter(a => Number.isFinite(a.effect?.getTiming().iterations)).map(a => a.finished));
        });
        const targets = await menu.locator('[data-reader-export-command]').evaluateAll(nodes => nodes.map(el => {
          const r = el.getBoundingClientRect();
          return [el.dataset.readerExportCommand, el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))];
        }));
        assert.deepEqual(targets, [['download', true], ['print', true]], label + ' hit targets');
        for (const [arrow, command] of [['ArrowUp', 'download'], ['ArrowDown', 'print']]) {
          await page.keyboard.press(arrow);
          assert.equal(await page.evaluate(() => document.activeElement.dataset.readerExportCommand), command, label);
        }
      }
      await page.keyboard.press(key);
      await page.waitForFunction(sel => document.activeElement === document.querySelector(sel), target);
      assert.equal(await menu.count(), 0, label);
      assert.equal(await opener.getAttribute('aria-expanded'), 'false');
      assert.equal(await opener.getAttribute('aria-controls'), null);
      await assertMenuStack(page, [owner], label + ' return to sheet');
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.id === 'hmSectionBtn');
    await assertMenuStack(page, [], slug + ' dismiss sheet');
    assert.deepEqual(errors, [], slug);
  } finally {
    await page.close();
  }
}

async function auditMenuTabCycle(browser, origin, route) {
  const nagornaya = route === '/nagornaya/';
  const trigger = nagornaya ? '#menuBtn' : '#hMobileMenuBtn';
  const panel = nagornaya ? '#mobileMenu' : '#hMobileNav';
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, serviceWorkers: 'block' });
  try {
    await isolateTelemetry(page.context());
    assert.equal((await page.goto(origin + route)).status(), 200);
    await page.locator(trigger).click();
    await page.waitForFunction(sel => document.querySelector(sel).getAttribute('aria-expanded') === 'true', trigger);
    if (nagornaya) await assertMenuStack(page, ['nagornaya-menu'], route);
    const count = await page.locator(panel + ' :is(a[href],button,input,summary,[tabindex]):visible').count();
    assert(count > 1, route);
    const visited = new Set();
    const trace = [];
    for (let i = 0; i < count + 8; i++) {
      await page.keyboard.press(i < count + 4 ? 'Tab' : 'Shift+Tab');
      const index = await page.locator(panel).evaluate(el => Array.from(el.querySelectorAll('*')).indexOf(document.activeElement));
      assert(index >= 0, route + ' menu lost focus at step ' + i);
      visited.add(index);
      trace.push(index);
    }
    assert.equal(visited.size, count, route + ' Tab must reach every menu control, sequence ' + trace.join(', '));
    await page.keyboard.press('Escape');
    await page.waitForFunction(sel => {
      const button = document.querySelector(sel);
      return document.activeElement === button && button.getAttribute('aria-expanded') === 'false'
        && !document.documentElement.hasAttribute('data-scroll-locked');
    }, trigger);
    if (nagornaya) await assertMenuStack(page, [], route + ' close');
    if (route === '/biografii/') {
      const kept = await page.evaluate(async () => {
        document.querySelector('#hMobileMenuBtn').click();
        const link = document.querySelectorAll('#hMobileNav a[href]')[1];
        link.focus();
        const focused = document.activeElement === link;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return focused && document.activeElement === link;
      });
      assert.ok(kept, 'Opening frame must not steal focus from the second link');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement?.id === 'hMobileMenuBtn');
    }
    if (route === '/') {
      // Search must release only the isolation it acquired. The closed
      // menu and a previously inert sibling must stay out of the tab order.
      await page.evaluate(() => {
        const sentinel = document.createElement('div');
        sentinel.id = 'inert-before-search';
        sentinel.inert = true;
        document.body.append(sentinel);
      });
      await page.locator(trigger).click();
      await page.locator('#hMobileNav [data-action="open-search"]').click();
      await page.locator('.cp-backdrop.is-open').waitFor();
      assert.equal(await page.evaluate(() => document.activeElement?.matches('.cp-input')), true, 'search owns focus');
      await page.keyboard.press('Escape');
      await page.locator('.cp-backdrop.is-open').waitFor({ state: 'detached' });
      await assertMenuStack(page, [], 'search close');
      assert.deepEqual(await page.evaluate(() => [
        document.getElementById('inert-before-search').inert,
        document.getElementById('hMobileNav').inert,
      ]), [true, true], 'search removed unrelated inert state');
    }
  } finally {
    await page.close();
  }
}

async function auditSiteMenuRoute(browser, engine, origin, entry) {
  const route = entry.route;
  // Independent documents: a previous Reader must not reload or deliver
  // scripts into the next route/viewport witness. Keep context preferences.
  let page, context;
  const errors = [], failed = [], navigations = [];
  const open = async size => {
    if (context) await context.close();
    // Set viewport before creating the first document: WebKit can deliver
    // deferred resize events when a mobile context page is resized to desktop.
    context = await browser.newContext({ viewport:size, serviceWorkers:'block' });
    await isolateTelemetry(context);
    page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && m.text().startsWith('Reader desktop:')) errors.push(m.text()); });
    page.on('requestfailed', r => { if (r.url().startsWith(origin + '/')) failed.push({url:r.url(),error:r.failure()?.errorText}); });
    page.on('framenavigated', f => { if(f===page.mainFrame()) navigations.push(f.url()); });
    const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    assert.ok(response?.ok(), 'site-menu route HTTP response');
    await waitForReader(page);
    await waitForSiteMenuOwner(page);
    assert.equal(new URL(page.url()).pathname, route, 'site-menu route identity');
  };
  try {
  await open(MOBILE);

  let trigger = page.locator('#hMobileMenuBtn');
  let viewport = 'mobile';
  if (!(await trigger.isVisible().catch(() => false))) {
    await open(DESKTOP);
    trigger = page.locator('#hMobileMenuBtn');
    viewport = 'desktop';
  }
  check(engine, viewport, route, 'site-menu trigger visible in a supported viewport', await trigger.isVisible().catch(() => false));

  const closedBefore = await menuSnapshot(page);
  check(engine, viewport, route, 'site-menu uses canonical shared runtime owner', closedBefore.owner === 'canonical-runtime', closedBefore);
  check(engine, viewport, route, 'site-menu controls canonical panel', closedBefore.controls === 'hMobileNav', closedBefore);
  check(engine, viewport, route, 'site-menu starts closed and Search stays separate', closedBefore.expanded === 'false' && closedBefore.panelHidden === 'true' && !closedBefore.panelOpen && !closedBefore.searchOpen, closedBefore);

  await trigger.focus();
  await trigger.click();
  await page.waitForTimeout(150);
  const opened = await menuSnapshot(page);
  check(engine, viewport, route, 'site-menu opens exact sections panel', opened.expanded === 'true' && opened.panelHidden !== 'true' && opened.panelOpen && !opened.panelInert, opened);
  check(engine, viewport, route, 'site-menu enters canonical overlay stack and locks scroll', opened.overlayTop === 'site-sections-menu' && opened.scrollLocked, opened);
  check(engine, viewport, route, 'site-menu moves focus into panel', opened.focusInside, opened);
  check(engine, viewport, route, 'hamburger never opens Search', !opened.searchOpen, opened);

  if (engine === 'chromium' && screenshotRoutes.has(route)) {
    const safe = screenshotRoutes.get(route);
    await page.screenshot({
      path: path.join(REPORTS, `reader-controls-a11y-menu-${safe}.png`),
      fullPage: false,
    });
  }

  if (longLockRoutes.has(route)) {
    await page.waitForTimeout(3350);
    const held = await menuSnapshot(page);
    check(engine, viewport, route, 'site-menu keeps lock beyond emergency cycle', held.panelOpen && held.expanded === 'true' && held.overlayTop === 'site-sections-menu' && held.scrollLocked, held);
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const closed = await menuSnapshot(page);
  check(engine, viewport, route, 'Escape closes menu, unlocks and restores opener focus', closed.expanded === 'false' && closed.panelHidden === 'true' && !closed.panelOpen && closed.panelInert && !closed.scrollLocked && closed.focusReturned, closed);
  } catch (error) {
    const state = await page?.evaluate(() => ({url:location.href,width:innerWidth,ready:document.readyState,body:document.body?.className,bootstrap:!!document.querySelector('[data-gb-reader-desktop-bootstrap]'),preview:!!window.__NP_UNIVERSAL_PREVIEW__?.ready,annotations:!!window.__NP_W57_ANNOTATIONS__?.ready})).catch(()=>null);
    throw new Error('Site menu navigation/readiness failed: '+JSON.stringify({engine,route,state,errors,failed,navigations}), {cause:error});
  } finally { if(context) await context.close(); }
}

async function auditNoJsFallback(browser, engine, origin, routes) {
  const context = await browser.newContext({ viewport: MOBILE, javaScriptEnabled: false, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    for (const route of routes) {
      await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
      const state = await page.evaluate(() => {
        const fallback = document.querySelector('[data-gb-site-menu-nojs], .h-nojs-nav');
        if (fallback instanceof HTMLDetailsElement) fallback.open = true;
        const links = fallback ? Array.from(fallback.querySelectorAll('a[href]')) : [];
        const visible = (node) => {
          if (!node) return false;
          const style = getComputedStyle(node); const rect = node.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
        };
        return { exists: Boolean(fallback), visible: visible(fallback), links: links.length, visibleLinks: links.filter(visible).length };
      });
      check(engine, 'mobile-nojs', route, 'primary navigation survives without JavaScript', state.exists && state.visible && state.links >= 5 && state.visibleLinks >= 5, state);
    }
  } finally {
    await context.close();
  }
}

async function gotoClassic(page, engine, origin, route){
  const url=new URL(route,origin);
  url.searchParams.set('reader-pilot','0');
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await waitForReader(page);
  const owner=await page.evaluate(()=>({
    explicit:new URLSearchParams(location.search).get('reader-pilot')==='0',
    ready:document.body?.classList.contains('np-w57-ready'),
    runtime:!!window.__NP_UNIVERSAL_PREVIEW__||!!window.__NP_W57_ANNOTATIONS__
  }));
  check(engine,'desktop-classic',route,'explicit Classic comparison, no W57 owner',response?.status()===200&&owner.explicit&&!owner.ready&&!owner.runtime,owner);
}

async function auditStandaloneClassic(page, engine, origin, route) {
  await gotoClassic(page,engine,origin,route);
  const snap = await page.evaluate(() => {
    const visible = (node) => {
      if (!node) return false;
      const s = getComputedStyle(node); const r = node.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity || 1) > 0.01 && r.width > 0 && r.height > 0;
    };
    const menu = document.getElementById('hMobileMenuBtn');
    const nav = document.getElementById('hMobileNav');
    const search = Array.from(document.querySelectorAll('[data-fc-action="search"], #gbSearchBtn, [data-gbs2-search]')).find(visible) || null;
    const settings = Array.from(document.querySelectorAll('#hrailSettingsBtn, #gbFcSettings, [data-gill-settings-open]')).filter(visible);
    const listChildren = Array.from(document.querySelectorAll('ul.hrail-toc')).flatMap((list) => Array.from(list.children).map((node) => node.tagName));
    return {
      railVisible: visible(document.querySelector('.hrail')),
      menuExists: Boolean(menu), navExists: Boolean(nav), searchExists: Boolean(search),
      menuAction: menu?.getAttribute('data-fc-action') || null,
      menuLabel: menu?.getAttribute('aria-label') || null,
      menuControls: menu?.getAttribute('aria-controls') || null,
      settingsCount: settings.length,
      listChildren,
    };
  });
  check(engine, 'desktop', route, 'standalone rail rendered', snap.railVisible, snap);
  check(engine, 'desktop', route, 'hamburger is truthful Menu action with real target', snap.menuExists && snap.navExists && snap.menuAction !== 'search' && /меню/i.test(snap.menuLabel || '') && snap.menuControls === 'hMobileNav', snap);
  check(engine, 'desktop', route, 'Search remains a separate action', snap.searchExists, snap);
  check(engine, 'desktop', route, 'exactly one standalone desktop Settings action', snap.settingsCount === 1, snap);
  check(engine, 'desktop', route, 'standalone TOC direct children are list items', snap.listChildren.length > 0 && snap.listChildren.every((tag) => tag === 'LI'), snap.listChildren);
  const missing = await relationAudit(page);
  check(engine, 'desktop', route, 'ARIA references resolve', missing.length === 0, missing.slice(0, 10));

  await auditDesktopMenu(page,engine,route,'desktop-classic');
}

const sharedControlShapes = new Map();

async function sharedFrame(page, engine, route) {
  const snapshot = await page.evaluate(() => {
    const rail = document.querySelector('[data-reader-integrated-rail="article"],[data-reader-integrated-rail="series"]');
    const nodes = [...rail.querySelectorAll('[data-reader-rail-bar] > :is(button,a)')].filter(el => el.offsetWidth);
    const count = selector => rail.querySelectorAll(selector).length;
    const signatures = nodes.map(el => [...el.querySelectorAll('svg :is(path,circle,line,rect,polyline)')].map(shape =>
      ['d','x','y','x1','y1','x2','y2','cx','cy','r','points'].map(key => shape.getAttribute(key)).join(':')).join('|'));
    return {
      signatures,
      controls: nodes.map(el => [el.getAttribute('aria-label'), el.offsetWidth, el.offsetHeight]),
      counts: ['[data-reader-rail-settings]', '#hMobileMenuBtn', '[data-action="print"]', '[data-action="share"]'].map(count),
      background: getComputedStyle(rail).backgroundColor,
    };
  });
  assert.equal(snapshot.controls.length, 7, route);
  assert.deepEqual(snapshot.counts, [1,1,1,1], route);
  assert.ok(snapshot.controls.every(([label,w,h]) => label && w >= 44 && h >= 44), JSON.stringify(snapshot.controls));
  assert.ok(snapshot.signatures.every(Boolean), route);
  if (!sharedControlShapes.has(engine)) sharedControlShapes.set(engine, snapshot.signatures);
  assert.deepEqual(snapshot.signatures, sharedControlShapes.get(engine), 'Shared SVG control paths on ' + route);
  if (route.includes('/hermenevticheskaya-')) assert.equal(snapshot.background, 'rgb(255, 255, 255)');
}

async function auditEditorNotes(page) {
  const notes = await page.evaluate(() => {
    const markers = [...document.querySelectorAll('.fn-marker[data-note-id]')];
    const doves = markers.filter(el => el.matches('.fn-marker--dove'));
    return {
      lifted: doves.every(el => parseFloat(getComputedStyle(el).verticalAlign) > 0),
      descriptions: doves.map(el => el.getAttribute('aria-label')),
      numbers: markers.filter(el => !doves.includes(el)).map(el => Number(el.firstChild.textContent.trim())),
    };
  });
  assert.ok(notes.lifted);
  assert.deepEqual(notes.descriptions, ['Пояснение переводчика к выражению «верно преподавали»', 'Пояснение переводчика к термину «импликация»']);
  assert.ok(notes.numbers.length > 100);
  assert.deepEqual(notes.numbers, notes.numbers.map((_, i) => i + 1));
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('article p')].find(el =>
      el.firstChild?.nodeType === 3 && el.firstChild.length > 180 && el.getBoundingClientRect().width > 250);
    p.scrollIntoView({ block: 'center', behavior: 'instant' });
    const range = document.createRange();
    range.setStart(p.firstChild,11);
    range.setEnd(p.firstChild,111);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  const bar = page.locator('#npW57SelectionToolbar');
  await bar.waitFor({state:'visible', timeout:5000});
  const read = () => bar.evaluate(el => {
    const selection = getSelection().getRangeAt(0);
    const rect = el.getBoundingClientRect();
    const column = selection.startContainer.parentElement.closest('article').getBoundingClientRect();
    const last = Math.max(...[...selection.getClientRects()].filter(r => r.width > 0).map(r => r.bottom));
    return {
      left:rect.left, gap:rect.top-last, bottom:rect.bottom, height:innerHeight,
      within:rect.left >= column.left - 1 && rect.right <= column.right + 1,
      actions:[...el.querySelectorAll('button')].map(b => Math.min(b.offsetHeight,b.offsetWidth)),
    };
  });
  const first = await read();
  assert.ok(first.within && first.gap >= 9 && first.bottom < first.height, JSON.stringify(first));
  assert.ok(first.actions.length === 4 && first.actions.every(target => target >= 44));
  await page.evaluate(() => window.scrollBy({top:36,behavior:'instant'}));
  await page.waitForFunction(y => Math.abs(document.getElementById('npW57SelectionToolbar').getBoundingClientRect().bottom - y) < 1,
    first.bottom-36, {timeout:3000});
  const second = await read();
  assert.ok(Math.abs(second.left-first.left) < 1 && Math.abs(second.gap-first.gap) < 1);
  await page.keyboard.press('Escape');
  await bar.waitFor({state:'hidden',timeout:3000});
  await page.evaluate(() => getSelection().removeAllRanges());
}

async function auditStandaloneDesktop(page,engine,origin,route){
  // Classic is exercised independently before the default-owner witness.
  const response=await page.goto(origin+route,{waitUntil:'domcontentloaded'});
  await waitForReader(page);
  if(!desktopReaderRoutes.has(route)){
    const owner=await page.evaluate(()=>({
      explicit:new URLSearchParams(location.search).has('reader-pilot'),
      ready:document.body?.classList.contains('np-w57-ready'),
      visible:!!document.querySelector('.hrail')?.getClientRects().length
    }));
    check(engine,'desktop',route,'ineligible default route retains native rail',
      response?.status()===200&&!owner.explicit&&!owner.ready&&owner.visible,owner);
    await auditDesktopMenu(page,engine,route,'desktop');
    return;
  }
  try {
    await page.waitForFunction(()=>document.body?.classList.contains('np-w57-ready')&&
      window.__NP_UNIVERSAL_PREVIEW__?.ready===true&&window.__NP_W57_ANNOTATIONS__?.ready===true,
      null,{timeout:15000});
  } catch(error) {
    const state=await page.evaluate(()=>({url:location.href,viewport:innerWidth,body:document.body?.className,styles:[...document.querySelectorAll('link[data-gb-reader-desktop-css]')].map(l=>({href:l.href,media:l.media,sheet:!!l.sheet})),scripts:[...document.scripts].filter(s=>s.src.includes('/reader-desktop/')).map(s=>s.src),state:!!window.ReaderState,preview:!!window.__NP_UNIVERSAL_PREVIEW__?.ready,annotations:!!window.__NP_W57_ANNOTATIONS__?.ready})).catch(()=>null);
    throw new Error('Standalone default Reader did not mount: '+JSON.stringify({engine,route,state}),{cause:error});
  }
  const snap=await page.evaluate(()=>{
    const visible=node=>{
      if(!node||node.closest('[inert],[hidden],[aria-hidden="true"]'))return false;
      const s=getComputedStyle(node),r=node.getBoundingClientRect();
      return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>0.01&&r.width>0&&r.height>0;
    };
    const outline=document.querySelector('#npUOutline');
    const native=document.querySelector('.hrail');
    const menu=document.getElementById('hMobileMenuBtn'),nav=document.getElementById('hMobileNav');
    const settings=[...document.querySelectorAll('[aria-controls="npUFontPanel"]')].filter(visible);
    const search=[...document.querySelectorAll('[data-fc-action="search"],#gbSearchBtn,[data-gbs2-search]')].filter(visible);
    const links=[...outline?.querySelectorAll('.np-u-major-link,.np-u-child')||[]];
    const article=document.querySelector('article[data-reader-projection]');
    const groups=window.__NP_UNIVERSAL_PREVIEW__.groups;
    const invalid=links.filter(a=>{
      const id=a.dataset.npUGoto,target=document.getElementById(id);
      return !id||!target||!article?.contains(target)||a.getAttribute('href')!=='#'+id;
    }).map(a=>a.dataset.npUGoto);
    return {explicit:new URLSearchParams(location.search).has('reader-pilot'),outline:visible(outline),
      nativeHidden:!visible(native),nativeInert:!native||(native.inert&&native.getAttribute('aria-hidden')==='true'),
      menuExists:!!menu,navExists:!!nav,menuVisible:visible(menu),menuAction:menu?.getAttribute('data-fc-action'),
      menuLabel:menu?.getAttribute('aria-label'),menuControls:menu?.getAttribute('aria-controls'),
      searchCount:search.length,settingsCount:settings.length,groups:groups.map(g=>g.id),
      major:[...outline?.querySelectorAll('.np-u-major-link')||[]].map(a=>a.dataset.npUGoto),links:links.length,invalid};
  });
  check(engine,'desktop',route,'default W57 standalone outline is sole visible owner',
    response?.status()===200&&!snap.explicit&&snap.outline&&snap.nativeHidden&&snap.nativeInert,snap);
  check(engine,'desktop',route,'hamburger is truthful Menu action with real target',
    snap.menuExists&&snap.navExists&&snap.menuVisible&&snap.menuAction!=='search'&&/меню/i.test(snap.menuLabel||'')&&snap.menuControls==='hMobileNav',snap);
  check(engine,'desktop',route,'Search remains a separate action',snap.searchCount===1,snap);
  check(engine,'desktop',route,'exactly one standalone desktop Settings action',snap.settingsCount===1,snap);
  check(engine,'desktop',route,'W57 outline uses actual authored group and child anchors',
    snap.groups.length>0&&JSON.stringify(snap.major)===JSON.stringify(snap.groups)&&snap.links>=snap.groups.length&&!snap.invalid.length,snap);
  const missing=await relationAudit(page);
  check(engine,'desktop',route,'ARIA references resolve',missing.length===0,missing.slice(0,10));
  await sharedFrame(page,engine,route);
  if (route.includes('/hermenevticheskaya-')) await auditEditorNotes(page);
  const trigger=page.locator('[aria-controls="npUFontPanel"]:visible');
  await trigger.click();
  await page.locator('#npUFontPanel').waitFor({state:'visible'});
  check(engine,'desktop',route,'default Settings opens its actual panel',await trigger.getAttribute('aria-expanded')==='true');
  await page.keyboard.press('Escape');
  await page.locator('#npUFontPanel').waitFor({state:'hidden'});
  check(engine,'desktop',route,'default Settings Escape restores opener',await trigger.evaluate(el=>document.activeElement===el));
  await auditDesktopMenu(page,engine,route,'desktop');
}

async function auditDesktopMenu(page,engine,route,viewport){
  await page.locator('#hMobileMenuBtn').click();
  await page.waitForFunction(()=>document.getElementById('hMobileMenuBtn')?.getAttribute('aria-expanded')==='true'&&
    document.getElementById('hMobileNav')?.classList.contains('open'),null,{timeout:5000});
  const opened = await page.evaluate(() => ({
    expanded: document.getElementById('hMobileMenuBtn')?.getAttribute('aria-expanded'),
    hidden: document.getElementById('hMobileNav')?.getAttribute('aria-hidden'),
    open: document.getElementById('hMobileNav')?.classList.contains('open'),
  }));
  check(engine, viewport, route, 'Menu opens exact site-sections surface', opened.expanded === 'true' && opened.hidden !== 'true' && opened.open, opened);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.getElementById('hMobileMenuBtn')?.getAttribute('aria-expanded')==='false'&&
    !document.getElementById('hMobileNav')?.classList.contains('open'),null,{timeout:5000});
  const closed = await page.evaluate(() => ({
    expanded: document.getElementById('hMobileMenuBtn')?.getAttribute('aria-expanded'),
    hidden: document.getElementById('hMobileNav')?.getAttribute('aria-hidden'),
    open: document.getElementById('hMobileNav')?.classList.contains('open'),
  }));
  check(engine, viewport, route, 'Escape closes Menu and synchronizes trigger', closed.expanded === 'false' && closed.hidden === 'true' && !closed.open, closed);
}

async function auditGillTableKeyboardScroll(page, engine, origin, { theme, reducedMotion }) {
  const route = '/articles/dzhon-gill-chast-1-chelovek/';
  const accessibleName = 'Дети Джона и Элизабет Гилл: судьба и примечания';
  await page.emulateMedia({ colorScheme: theme, reducedMotion });
  await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
  await waitForReader(page);
  await page.evaluate((isDark) => document.documentElement.classList.toggle('dark', isDark), theme === 'dark');

  const table = page.getByRole('table', { name: accessibleName, exact: true });
  const tableCount = await table.count();
  const tableSemantics = tableCount === 1 ? await table.evaluate((node) => ({
    caption: node.querySelector('caption')?.textContent.trim() || '',
    captionClass: node.querySelector('caption')?.className || '',
    tabindex: node.getAttribute('tabindex'),
  })) : null;
  check(engine, 'mobile', route, `scrolling table has a native named keyboard target (${theme}/${reducedMotion})`,
    tableCount === 1 && tableSemantics.tabindex === '0' &&
      tableSemantics.caption === accessibleName && tableSemantics.captionClass.split(/\s+/).includes('sr-only'),
    tableSemantics);
  const dimensions = await table.evaluate((node) => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
    scrollLeft: node.scrollLeft,
    pathname: location.pathname,
  }));
  check(engine, 'mobile', route, `table overflow is real (${theme}/${reducedMotion})`,
    dimensions.scrollWidth > dimensions.clientWidth + 1, dimensions);

  await table.focus();
  check(engine, 'mobile', route, `table enters keyboard focus (${theme}/${reducedMotion})`,
    await table.evaluate((node) => document.activeElement === node));
  const outline = await table.evaluate((node) => ({
    visible: node.matches(':focus-visible'),
    style: getComputedStyle(node).outlineStyle,
    width: getComputedStyle(node).outlineWidth,
  }));
  check(engine, 'mobile', route, `keyboard focus has a visible indicator (${theme}/${reducedMotion})`,
    outline.visible && outline.style !== 'none' && outline.width !== '0px', outline);
  const visualMode = reducedMotion === 'reduce' ? 'reduced-motion' : 'motion';
  const screenshotPath = path.join(REPORTS, `reader-controls-a11y-gill-table-${engine}-${theme}-${visualMode}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: false });
  check(engine, 'mobile', route, `focused table screenshot captured (${theme}/${reducedMotion})`,
    fs.existsSync(screenshotPath) && fs.statSync(screenshotPath).size > 0, screenshotPath);

  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() =>
    (document.querySelector('.manuscript-table--keyboard-scroll')?.scrollLeft || 0) > 0,
  { timeout: 1200 });
  const moved = await table.evaluate((node) => ({ scrollLeft: node.scrollLeft, focused: document.activeElement === node, pathname: location.pathname }));
  check(engine, 'mobile', route, `ArrowRight scrolls the table, not the series (${theme}/${reducedMotion})`,
    moved.scrollLeft > 0 && moved.focused && moved.pathname === route, moved);

  // At both scroll boundaries, the same arrows must remain inside this region
  // rather than becoming the reader's previous/next-series shortcuts.
  await table.evaluate((node) => { node.scrollLeft = node.scrollWidth; });
  await page.waitForFunction(() => {
    const node = document.querySelector('.manuscript-table--keyboard-scroll');
    return node && node.scrollLeft >= node.scrollWidth - node.clientWidth - 1;
  }, { timeout: 1200 });
  for (let index = 0; index < 3; index += 1) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const rightBoundary = await page.evaluate(() => ({ pathname: location.pathname, scrollLeft: document.querySelector('.manuscript-table--keyboard-scroll')?.scrollLeft, max: (document.querySelector('.manuscript-table--keyboard-scroll')?.scrollWidth || 0) - (document.querySelector('.manuscript-table--keyboard-scroll')?.clientWidth || 0) }));
  check(engine, 'mobile', route, `right boundary does not navigate away (${theme}/${reducedMotion})`,
    rightBoundary.pathname === route && rightBoundary.scrollLeft >= rightBoundary.max - 1, rightBoundary);

  await table.evaluate((node) => { node.scrollLeft = 0; });
  await page.waitForFunction(() => (document.querySelector('.manuscript-table--keyboard-scroll')?.scrollLeft || 0) <= 1,
    { timeout: 1200 });
  for (let index = 0; index < 3; index += 1) await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(150);
  const leftBoundary = await page.evaluate(() => ({ pathname: location.pathname, scrollLeft: document.querySelector('.manuscript-table--keyboard-scroll')?.scrollLeft }));
  check(engine, 'mobile', route, `left boundary does not navigate away (${theme}/${reducedMotion})`,
    leftBoundary.pathname === route && leftBoundary.scrollLeft === 0, leftBoundary);

  // Negative control: the reader's previous/next shortcut remains active
  // outside a scrollable region. A regression that globally disables arrows
  // would make the keyboard affordance disappear for ordinary article focus.
  await page.locator('.skip-link').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => location.pathname === '/articles/dzhon-gill-chast-2-uchenyi/', { timeout: 4000 });
  // The pathname changes before the next route's deferred keyboard owner is
  // guaranteed to be ready; wait for the same reader settle used after goto.
  await waitForReader(page);
  const outsideRegion = await page.evaluate(() => ({ pathname: location.pathname, active: document.activeElement?.className }));
  check(engine, 'mobile', route, `series ArrowRight remains active outside scroll regions (${theme}/${reducedMotion})`,
    outsideRegion.pathname === '/articles/dzhon-gill-chast-2-uchenyi/', outsideRegion);
  await page.locator('.skip-link').focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => location.pathname === '/articles/dzhon-gill-chast-1-chelovek/', { timeout: 4000 });
  check(engine, 'mobile', route, `series ArrowLeft remains active outside scroll regions (${theme}/${reducedMotion})`,
    await page.evaluate(() => location.pathname) === route);
}

async function auditStandaloneMobile(page, engine, origin, route) {
  await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
  await waitForReader(page);
  const missing = await relationAudit(page);
  check(engine, 'mobile', route, 'ARIA references resolve', missing.length === 0, missing.slice(0, 10));
}

async function openPartToc(page) {
  const trigger = page.locator('#mobPartTocBtn');
  if (await trigger.isVisible().catch(() => false)) {
    await trigger.click();
    await page.waitForTimeout(140);
  }
}

async function auditSeries(page, engine, origin, entry, viewport) {
  const route = entry.route;
  const deliveryErrors = [];
  const onConsole = message => {
    if (message.type() === 'error' && message.text().startsWith('Reader desktop:'))
      deliveryErrors.push({ text: message.text(), url: message.location().url, page: page.url() });
  };
  const onPageError = error => deliveryErrors.push({ error: String(error), page: page.url() });
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  try {
    const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    await waitForReader(page);
    if (viewport === 'desktop' && desktopReaderRoutes.has(route)) {
      // Do not leave a newly admitted route with required delivery scripts
      // still loading. An aborted outgoing script can otherwise race the
      // next goto through the real Classic rollback path.
      await page.waitForFunction(() => document.body?.classList.contains('np-w57-ready') &&
        window.__NP_UNIVERSAL_PREVIEW__?.ready === true &&
        window.__NP_W57_ANNOTATIONS__?.ready === true, null, { timeout: 15000 });
      await sharedFrame(page,engine,route);
      const owner = await page.evaluate(() => ({
        explicit: new URLSearchParams(location.search).has('reader-pilot'),
        ready: document.body?.classList.contains('np-w57-ready'),
        state: Boolean(window.ReaderState?.getSnapshot?.()),
        path: location.pathname
      }));
      check(engine, viewport, route, 'default series Reader fully mounted before traversal',
        response?.status() === 200 && owner.path === route && !owner.explicit && owner.ready && owner.state &&
        deliveryErrors.length === 0, { owner, deliveryErrors });
    }
  } catch (error) {
    throw new Error('Series navigation or Reader delivery failed: ' +
      JSON.stringify({ engine, viewport, route, actual: page.url(), deliveryErrors }), { cause: error });
  } finally {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
  }
  const listChildren = await page.evaluate(() => Array.from(document.querySelectorAll('ul.gbs2-toc')).flatMap((list) => Array.from(list.children).map((node) => node.tagName)));
  check(engine, viewport, route, 'series TOC direct children are list items', listChildren.length > 0 && listChildren.every((tag) => tag === 'LI'), listChildren);
  const missingBefore = await relationAudit(page);
  check(engine, viewport, route, 'ARIA references resolve', missingBefore.length === 0, missingBefore.slice(0, 10));

  if (viewport === 'desktop') {
    const menu = await page.evaluate(() => ({
      controls: document.getElementById('hMobileMenuBtn')?.getAttribute('aria-controls') || null,
      target: Boolean(document.getElementById('hMobileNav')),
    }));
    check(engine, viewport, route, 'series Menu relation remains intact', menu.controls === 'hMobileNav' && menu.target, menu);
    return;
  }

  await openPartToc(page);
  const partRelations = await page.evaluate(() => Array.from(document.querySelectorAll('.gbat-hd')).map((button) => ({
    controls: button.getAttribute('aria-controls'),
    target: Boolean(button.getAttribute('aria-controls') && document.getElementById(button.getAttribute('aria-controls'))),
  })));
  check(engine, viewport, route, 'Part-TOC headers expose controlled regions', partRelations.length > 0 && partRelations.every((row) => row.controls && row.target), partRelations.slice(0, 8));
  const partButton = page.locator('.gbat-hd').first();
  const before = await partButton.getAttribute('aria-expanded');
  await partButton.click();
  await page.waitForTimeout(90);
  const after = await partButton.getAttribute('aria-expanded');
  check(engine, viewport, route, 'Part-TOC header expanded state changes on activation', before !== after, { before, after });

  if (entry.seriesShape === 'book') {
    const articleRelations = await page.evaluate(() => Array.from(document.querySelectorAll('.gbat-art-chev')).map((button) => ({
      controls: button.getAttribute('aria-controls'),
      target: Boolean(button.getAttribute('aria-controls') && document.getElementById(button.getAttribute('aria-controls'))),
    })));
    check(engine, viewport, route, 'book article chevrons expose controlled regions', articleRelations.length > 0 && articleRelations.every((row) => row.controls && row.target), articleRelations.slice(0, 8));

    const chevronParent = await page.evaluate(() => {
      for (const button of document.querySelectorAll('.gbat-hd')) {
        const controls = button.getAttribute('aria-controls');
        const region = controls ? document.getElementById(controls) : null;
        if (region?.querySelector('.gbat-art-chev')) return { controls, expanded: button.getAttribute('aria-expanded') };
      }
      return null;
    });
    check(engine, viewport, route, 'book chevron belongs to a declared part region', Boolean(chevronParent?.controls), chevronParent);

    const chevronPartButton = page.locator(`.gbat-hd[aria-controls="${chevronParent.controls}"]`);
    if ((await chevronPartButton.getAttribute('aria-expanded')) !== 'true') {
      await chevronPartButton.click();
      await page.waitForTimeout(90);
    }
    const reopened = await chevronPartButton.getAttribute('aria-expanded');
    check(engine, viewport, route, 'book article chevron parent part is expanded before pointer activation', reopened === 'true', { before: chevronParent.expanded, reopened });

    const chev = page.locator(`[id="${chevronParent.controls}"] .gbat-art-chev`).first();
    await chev.waitFor({ state: 'visible' });
    const artBefore = await chev.getAttribute('aria-expanded');
    await chev.click();
    await page.waitForTimeout(90);
    const artAfter = await chev.getAttribute('aria-expanded');
    check(engine, viewport, route, 'book article chevron expanded state changes on activation', artBefore !== artAfter, { artBefore, artAfter });
  }
}

async function auditReaderMeasureCapacity(page, engine, origin, route) {
  const widths = [1024, 1280, 1359, 1360, 1440, 1599, 1600, 1920];
  const modes = [['narrow', 36], ['normal', 46], ['wide', 53]];
  // Switch the outgoing document to explicit Classic before resizing. ARGON
  // intentionally reloads on a real 1121px crossing; issuing goto immediately
  // after resizing that document races its legitimate mode-change navigation.
  await gotoClassic(page,engine,origin,route);

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    // This native capacity contract measures the Classic shell and controls.
    // Default W57 geometry is separately mandatory in reader-w57-browser-visual-qa.
    await gotoClassic(page,engine,origin,route);

    const mode = width < 1360 ? 'compact/tablet' : 'full rail';
    const triggerSelector = width < 1360 ? '#mobSettingsBtn' : '#railSettingsBtn';
    const trigger = page.locator(triggerSelector);
    const triggerVisible = await trigger.isVisible().catch(() => false);
    check(engine, `${width}px`, route, `${mode} settings trigger is visible`, triggerVisible, { triggerSelector, triggerVisible });
    await trigger.click();
    await page.waitForFunction(() => {
      const overlay = document.getElementById('gillSettingsOverlay');
      return overlay && overlay.getAttribute('aria-hidden') === 'false';
    }, null, { timeout: 5000 });

    const measured = {};
    let lastMetrics = null;
    for (const [measure, rem] of modes) {
      await page.locator(`#gillSettingsOverlay #gillMeasureGroup [data-measure="${measure}"]`).click();
      await page.waitForFunction((expected) => {
        const state = window.GBReaderPreferences?.get?.();
        let stored = null;
        try { stored = JSON.parse(localStorage.getItem('gb:reader-preferences:v1') || 'null'); } catch {}
        return document.documentElement.getAttribute('data-reader-measure') === expected
          && state?.measure === expected && stored?.measure === expected;
      }, measure, { timeout: 5000 });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        const world = document.querySelector('.gbs2-world[data-gill-v16]');
        const shell = world?.querySelector(':scope > .page-wrap');
        const prose = world?.querySelector('.article-body') || world?.querySelector('main.article-main');
        const rail = world?.querySelector('.gbs-rail');
        const bar = world?.querySelector('.mobile-bottom-bar');
        const rect = (element) => {
          if (!(element instanceof Element)) return null;
          const box = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            left: box.left, right: box.right, width: box.width, height: box.height,
            visible: style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0,
          };
        };
        let stored = null;
        try { stored = JSON.parse(localStorage.getItem('gb:reader-preferences:v1') || 'null'); } catch {}
        return {
          measure: root.getAttribute('data-reader-measure'),
          measureToken: getComputedStyle(root).getPropertyValue('--gb-reader-measure').trim(),
          rootFont: Number.parseFloat(getComputedStyle(root).fontSize) || 16,
          shell: rect(shell), prose: rect(prose), rail: rect(rail), mobileBar: rect(bar),
          overflow: Math.max(root.scrollWidth, document.body?.scrollWidth || 0) - root.clientWidth,
          storedMeasure: stored?.measure || null,
          clientWidth: root.clientWidth,
        };
      });
      const expectedReadable = rem * metrics.rootFont;
      const expectedShell = Math.min(expectedReadable + 48, 900, metrics.clientWidth - 48);
      measured[measure] = metrics.prose?.width || 0;
      check(engine, `${width}px`, route, `${measure} uses the canonical ${rem}rem CSS token`,
        metrics.measureToken === `${rem}rem` && metrics.measure === measure,
        { rem, metrics });
      check(engine, `${width}px`, route, `${measure} shell matches the selected measure without a second cap`,
        Boolean(metrics.shell?.visible && Math.abs(metrics.shell.width - expectedShell) <= 2),
        { expectedShell, metrics });
      check(engine, `${width}px`, route, `${measure} prose equals the canonical readable width (shell inset is separate)`,
        Boolean(metrics.prose?.visible && Math.abs(metrics.prose.width - Math.min(expectedReadable, expectedShell - 48)) <= 2),
        { expectedReadable, expectedShell, metrics });
      check(engine, `${width}px`, route, `${measure} preference introduces no page-level horizontal overflow`,
        metrics.overflow <= 1 && Boolean(metrics.shell && metrics.shell.left >= -1 && metrics.shell.right <= metrics.clientWidth + 1),
        metrics);
      const desktop = width >= 1360;
      check(engine, `${width}px`, route, `reader chrome owner is correct at the 1360px capacity boundary`,
        Boolean(metrics.rail?.visible) === desktop && Boolean(metrics.mobileBar?.visible) === !desktop,
        { desktop, rail: metrics.rail, mobileBar: metrics.mobileBar });
      if (desktop) {
        check(engine, `${width}px`, route, `${measure} shell clears the rail with a real gutter`,
          Boolean(metrics.rail?.visible && metrics.shell.left >= metrics.rail.right + 16),
          { shell: metrics.shell, rail: metrics.rail });
      }
      lastMetrics = metrics;
    }

    check(engine, `${width}px`, route, 'all three measure modes remain strictly ordered and observably distinct',
      measured.narrow + 24 < measured.normal && measured.normal + 16 < measured.wide,
      { measured });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForReader(page);
    const persisted = await page.evaluate(() => {
      const root = document.documentElement;
      const shell = document.querySelector('.gbs2-world[data-gill-v16] > .page-wrap')?.getBoundingClientRect();
      const prose = (document.querySelector('.gbs2-world[data-gill-v16] .article-body') || document.querySelector('.gbs2-world[data-gill-v16] main.article-main'))?.getBoundingClientRect();
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem('gb:reader-preferences:v1') || 'null'); } catch {}
      return {
        measure: root.getAttribute('data-reader-measure'), storedMeasure: stored?.measure || null,
        token: getComputedStyle(root).getPropertyValue('--gb-reader-measure').trim(),
        shellWidth: shell?.width || 0, proseWidth: prose?.width || 0,
        overflow: Math.max(root.scrollWidth, document.body?.scrollWidth || 0) - root.clientWidth,
      };
    });
    check(engine, `${width}px`, route, 'wide choice survives real reload with the same geometry',
      persisted.measure === 'wide' && persisted.storedMeasure === 'wide' && persisted.token === '53rem'
        && Math.abs(persisted.shellWidth - lastMetrics.shell.width) <= 2
        && Math.abs(persisted.proseWidth - lastMetrics.prose.width) <= 2 && persisted.overflow <= 1,
      { beforeReload: lastMetrics, persisted });
  }
}

const { server, origin } = await startServer();
try {
  const browserLaunchers = { chromium, webkit };
  assert.ok(BROWSER_MATRIX.length > 0 && BROWSER_MATRIX.every((engine) => browserLaunchers[engine]),
    `Invalid READER_CONTROLS_BROWSERS: ${BROWSER_MATRIX.join(',')}`);
  for (const engine of BROWSER_MATRIX) {
    const launcher = browserLaunchers[engine];
    const browser = await launcher.launch({ headless: true });
    try {
      for (const route of ['/biografii/', '/pastor-series/', '/hard-texts/', '/nagornaya/', '/']) {
        await auditMenuTabCycle(browser, origin, route);
      }
      for (const slug of ['kod-da-vinchi', 'hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki']) {
        await auditNestedExport(browser, origin, slug);
      }
      console.log(engine + ' menu focus and nested export PASS');
      for (const entry of menuEntries) await auditSiteMenuRoute(browser, engine, origin, entry);

      await auditNoJsFallback(browser, engine, origin, [
        '/', '/articles/', '/biografii/', '/hard-texts/', '/pastor-series/',
        articleRoutes[0], '/articles/dzhon-gill-chast-1-chelovek/', flatSeries.route, bookSeries.route,
      ].filter((route, index, all) => route && menuRoutes.includes(route) && all.indexOf(route) === index));

      const desktop = await browser.newContext({ viewport: DESKTOP, serviceWorkers: 'block' });
      await isolateTelemetry(desktop);
      for (const route of articleRoutes) {
        // Independent cold documents, fixed viewport, no retry or fallback.
        const classicPage = await desktop.newPage();
        try { await auditStandaloneClassic(classicPage, engine, origin, route); }
        finally { await classicPage.close(); }
        const defaultPage = await desktop.newPage();
        const errors = [], failed = [], navigations = [];
        defaultPage.on('pageerror', e => errors.push(String(e)));
        defaultPage.on('console', m => { if(m.type()==='error' && m.text().startsWith('Reader desktop:')) errors.push(m.text()); });
        defaultPage.on('requestfailed', r => { if(r.url().startsWith(origin+'/')) failed.push({url:r.url(),error:r.failure()?.errorText}); });
        defaultPage.on('framenavigated', f => { if(f===defaultPage.mainFrame()) navigations.push(f.url()); });
        try { await auditStandaloneDesktop(defaultPage, engine, origin, route); }
        catch(error) { throw new Error('Standalone Reader witness failed: '+JSON.stringify({engine,route,errors,failed,navigations}),{cause:error}); }
        finally { await defaultPage.close(); }
      }
      const desktopPage = await desktop.newPage();
      await auditSeries(desktopPage, engine, origin, flatSeries, 'desktop');
      await auditSeries(desktopPage, engine, origin, bookSeries, 'desktop');
      for (const route of [
        '/articles/dzhon-gill-chast-1-chelovek/',
        '/articles/podrostok-za-kadrom-dvoynaya-zhizn/',
        flatSeries.route,
        bookSeries.route,
      ].filter((route, index, all) => route && all.indexOf(route) === index)) {
        await auditReaderMeasureCapacity(desktopPage, engine, origin, route);
      }
      await desktop.close();

      const mobile = await browser.newContext({ viewport: MOBILE, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      await isolateTelemetry(mobile);
      const mobilePage = await mobile.newPage();
      for (const route of articleRoutes) await auditStandaloneMobile(mobilePage, engine, origin, route);
      await auditSeries(mobilePage, engine, origin, flatSeries, 'mobile');
      await auditSeries(mobilePage, engine, origin, bookSeries, 'mobile');
      await auditGillTableKeyboardScroll(mobilePage, engine, origin, { theme: 'light', reducedMotion: 'no-preference' });
      await auditGillTableKeyboardScroll(mobilePage, engine, origin, { theme: 'dark', reducedMotion: 'reduce' });
      await mobile.close();
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
}

const report = {
  sha: SOURCE_SHA,
  routeAuthority: 'scripts/lib/public-surface-registry.js#buildPublicSurfaceRegistry',
  browsers: BROWSER_MATRIX,
  articleRoutes,
  flatSeries: flatSeries.route,
  bookSeries: bookSeries.route,
  menuRoutes,
  menuRouteCount: menuRoutes.length,
  checks,
  passed: checks.filter((item) => item.pass).length,
  failed: checks.filter((item) => !item.pass).length,
};
fs.writeFileSync(path.join(REPORTS, 'reader-controls-residual-browser-contract.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(REPORTS, 'reader-controls-residual-browser-contract.md'), [
  '# Reader controls residual browser contract', '',
  `- SHA: ${report.sha || 'local'}`,
  `- Route authority: ${report.routeAuthority}`,
  `- Browsers: ${report.browsers.join(', ')}`,
  `- Standalone reading routes: ${articleRoutes.length}`,
  `- Flat series representative: ${flatSeries.route}`,
  `- Book series representative: ${bookSeries.route}`,
  `- Canonical site-menu routes: ${report.menuRouteCount}`,
  `- Site-menu authority: SiteSectionsMenuRuntime -> OverlayRuntime`,
  `- Checks: ${report.passed}/${checks.length} PASS`,
  `- Failures: ${report.failed}`,
].join('\n') + '\n');
console.log(`Reader controls residual browser contract: PASS (${report.passed}/${checks.length}; ${report.browsers.join(' + ')}; mobile + desktop)`);
