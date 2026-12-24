#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.join('=') || true];
}));
const dist = path.resolve(String(args.dist || 'dist'));
const reportDir = path.resolve(String(args.report || 'reports/search-modal-contract/header-cluster'));

function mime(file) {
  return ({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
  })[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function staticServer(root) {
  return http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    let file = path.join(root, pathname.replace(/^\/+/, ''));
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    if (!path.extname(file) && !fs.existsSync(file)) file = path.join(file, 'index.html');
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, { 'content-type': mime(file), 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(response);
  });
}

const routeMatrix = [
  { path: '/izbrannoe/', widths: [320, 360, 390, 414, 768] },
  { path: '/updates/', widths: [320, 390, 768] },
  { path: '/hard-texts/genesis-6/', widths: [320, 360, 390, 414, 768] },
  { path: '/', widths: [768] },
];
const contexts = [
  { id: 'plain', extra: {} },
  { id: 'mobile-touch', extra: { isMobile: true, hasTouch: true } },
];

function boxInsideViewport(box, width, label) {
  assert.ok(box, `${label}: missing box`);
  assert.ok(box.width >= 44 && box.height >= 44, `${label}: target smaller than 44x44 (${box.width}x${box.height})`);
  assert.ok(box.left >= -0.5, `${label}: left clipped (${box.left})`);
  assert.ok(box.right <= width + 0.5, `${label}: right clipped (${box.right} > ${width})`);
  assert.ok(box.top >= -0.5, `${label}: top clipped (${box.top})`);
}

async function geometryCase(browser, base, route, width, contextSpec) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, ...contextSpec.extra });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  try {
    const response = await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    assert.ok(response && response.status() < 400, `${route} returned ${response?.status() ?? 'no response'}`);
    await page.evaluate(async () => { if (document.fonts?.ready) await document.fonts.ready; }).catch(() => {});

    const metrics = await page.evaluate(() => {
      const box = (element) => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      const search = document.querySelector('#hCpBtnNav, #gbSearchBtn');
      const theme = document.getElementById('themeToggle');
      const menu = document.getElementById('astroNavToggle');
      const appLink = document.querySelector('.astro-header__controls .gb-nav-action-icon[href="/app/"]');
      const favLink = document.querySelector('.astro-header__controls .gb-nav-action-icon[href="/izbrannoe/"]');
      const searchBox = box(search);
      const themeBox = box(theme);
      const menuBox = menu && getComputedStyle(menu).display !== 'none' ? box(menu) : null;
      const appBox = appLink && getComputedStyle(appLink).display !== 'none' ? box(appLink) : null;
      const favBox = favLink && getComputedStyle(favLink).display !== 'none' ? box(favLink) : null;
      const centerOwner = (element, rect) => {
        if (!element || !rect) return false;
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return hit === element || Boolean(element.contains(hit)) || (element.id ? Boolean(hit?.closest(`#${element.id}`)) : false);
      };
      const pairOverlap = (a, b) => (a && b
        ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
          * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        : 0);
      const boxes = [appBox, favBox, searchBox, themeBox, menuBox].filter(Boolean);
      let overlap = searchBox && themeBox ? 0 : Number.POSITIVE_INFINITY;
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) overlap += pairOverlap(boxes[i], boxes[j]);
      }
      return {
        searchBox,
        themeBox,
        menuBox,
        appBox,
        favBox,
        searchHit: centerOwner(search, searchBox),
        themeHit: centerOwner(theme, themeBox),
        menuHit: menuBox ? centerOwner(menu, menuBox) : null,
        overlap,
        rootOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });

    const label = `${contextSpec.id}:${route}:${width}`;
    boxInsideViewport(metrics.searchBox, width, `${label}:search`);
    boxInsideViewport(metrics.themeBox, width, `${label}:theme`);
    if (route !== '/') {
      boxInsideViewport(metrics.menuBox, width, `${label}:menu`);
      assert.equal(metrics.menuHit, true, `${label}: menu centre does not hit menu control`);
      if (width <= 460) {
        assert.equal(metrics.appBox, null, `${label}: duplicate /app/ quick action must stay hidden when working drawer is present`);
        assert.equal(metrics.favBox, null, `${label}: duplicate /izbrannoe/ quick action must stay hidden when working drawer is present`);
      }
    }
    assert.equal(metrics.searchHit, true, `${label}: search centre does not hit search control`);
    assert.equal(metrics.themeHit, true, `${label}: theme centre does not hit theme control`);
    assert.equal(metrics.overlap, 0, `${label}: header control target overlap area ${metrics.overlap}`);
    assert.ok(metrics.rootOverflow <= 1, `${label}: root horizontal overflow ${metrics.rootOverflow}px`);
    assert.deepEqual(pageErrors, [], `${label}: page errors`);

    return { context: contextSpec.id, route, width, ...metrics };
  } finally {
    await context.close();
  }
}

// Desktop chrome parity: the shared header must stay one row with the brand on
// the same baseline as the nav. /izbrannoe/ used to load the legacy home.css
// bundle, whose .h-navbar rules matched this header and wrapped the nav onto a
// second row 14px above the brand (and left the brand in dark-band ink on a
// cream page) at >=1280px.
async function desktopHeaderCase(browser, base, route, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.evaluate(async () => { if (document.fonts?.ready) await document.fonts.ready; }).catch(() => {});
    const metrics = await page.evaluate(() => {
      const header = document.querySelector('header.astro-header');
      const brand = document.querySelector('.astro-header__brand');
      const links = [...document.querySelectorAll('.astro-header__nav .h-nav-links a')];
      const box = (element) => {
        const rect = element.getBoundingClientRect();
        return { top: Math.round(rect.top), left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), height: Math.round(rect.height) };
      };
      return {
        headerHeight: header ? Math.round(header.getBoundingClientRect().height) : null,
        brand: brand ? box(brand) : null,
        navTop: links.length ? Math.round(Math.min(...links.map((link) => link.getBoundingClientRect().top))) : null,
        linkRows: [...new Set(links.map((link) => Math.round(link.getBoundingClientRect().top)))],
        brandColor: brand ? getComputedStyle(brand).color : null,
        navColor: links.length ? getComputedStyle(links[0]).color : null,
        brandClipped: brand ? brand.scrollWidth > brand.clientWidth + 1 : null,
      };
    });
    const label = `desktop:${route}:${width}`;
    // The current shared header is 84px tall at desktop widths; 58px was the
    // legacy home.css bar that used to reshape this page.
    assert.ok(metrics.headerHeight && metrics.headerHeight >= 70 && metrics.headerHeight <= 110, `${label}: header height ${metrics.headerHeight}`);
    assert.ok(metrics.brand, `${label}: missing brand`);
    assert.equal(metrics.linkRows.length, 1, `${label}: nav must stay on one row, got ${metrics.linkRows.length} rows at y=${metrics.linkRows.join(',')}`);
    assert.ok(Math.abs(metrics.brand.top - metrics.navTop) <= 4, `${label}: brand (y=${metrics.brand.top}) and nav (y=${metrics.navTop}) must share a baseline`);
    assert.equal(metrics.brandColor, metrics.navColor, `${label}: brand ink ${metrics.brandColor} must match nav ink ${metrics.navColor}`);
    assert.equal(metrics.brandClipped, false, `${label}: brand text is clipped`);
    assert.ok(metrics.brand.right < 1000 || metrics.brand.right <= 1000, `${label}: brand must stay in the centred shell`);
    return { route, width, ...metrics };
  } finally {
    await context.close();
  }
}

async function interactionCase(browser, base, contextSpec) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 }, ...contextSpec.extra });
  const page = await context.newPage();
  try {
    await page.goto(`${base}/izbrannoe/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.evaluate(() => {
      window.__gbHeaderOpenEvents = 0;
      window.addEventListener('gb:openSearch', () => { window.__gbHeaderOpenEvents += 1; });
    });

    const focusEvidence = [];
    const collectFocusEvidence = async (target, label, selectors) => {
      for (const dark of [false, true]) {
        await target.evaluate((enabled) => document.documentElement.classList.toggle('dark', enabled), dark);
        for (const selector of selectors) {
          const control = target.locator(selector);
          if ((await control.count()) === 0) continue;
          await control.focus();
          // Sample the rendered focus state instead of the frame the focus was
          // set in: a focus ring that only appears part-way through a
          // transition is still reported at its real (thin) width, because two
          // frames cover ~32ms of the 300ms the legacy sheet would animate.
          await target.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const style = await control.evaluate((node) => {
            const computed = getComputedStyle(node);
            return {
              outlineStyle: computed.outlineStyle,
              outlineWidth: computed.outlineWidth,
              outlineOffset: computed.outlineOffset,
              borderRadius: computed.borderRadius,
            };
          });
          assert.notEqual(style.outlineStyle, 'none', `${label}:${selector}:${dark ? 'dark' : 'light'} focus outline missing`);
          assert.ok(Number.parseFloat(style.outlineWidth) >= 2, `${label}:${selector}:${dark ? 'dark' : 'light'} focus outline too thin (${style.outlineWidth})`);
          focusEvidence.push({ label, dark, selector, style });
        }
      }
      await target.evaluate(() => document.documentElement.classList.remove('dark'));
    };

    await collectFocusEvidence(page, `${contextSpec.id}:/izbrannoe/`, ['#hCpBtnNav', '#themeToggle', '#astroNavToggle']);

    // Verify accessible mobile navigation drawer on <=900px: keyboard open,
    // focus inside dialog, Tab trap + background modality, Escape close, and
    // focus + background modality restoration.
    await page.locator('#astroNavToggle').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const toggle = document.getElementById('astroNavToggle');
      const drawer = document.getElementById('astroNavDrawer');
      return toggle?.getAttribute('aria-expanded') === 'true'
        && drawer && !drawer.hidden && !drawer.inert
        && drawer.contains(document.activeElement);
    }, null, { timeout: 5_000 });
    const modalState = await page.evaluate(() => ({
      mainInert: Boolean(document.querySelector('main')?.inert),
      headerInert: Boolean(document.querySelector('.astro-header')?.inert),
      footerInert: Boolean(document.querySelector('footer')?.inert),
    }));
    assert.equal(modalState.mainInert, true, `${contextSpec.id}: <main> must be inert while drawer is open`);
    assert.equal(modalState.headerInert, true, `${contextSpec.id}: <header> must be inert while drawer is open`);
    await page.keyboard.press('Shift+Tab');
    assert.equal(
      await page.evaluate(() => document.getElementById('astroNavDrawer')?.contains(document.activeElement)),
      true,
      `${contextSpec.id}: Shift+Tab escaped drawer`,
    );
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const toggle = document.getElementById('astroNavToggle');
      const drawer = document.getElementById('astroNavDrawer');
      const main = document.querySelector('main');
      const header = document.querySelector('.astro-header');
      return toggle?.getAttribute('aria-expanded') === 'false'
        && drawer?.hidden === true && drawer?.inert === true
        && main?.inert === false && header?.inert === false
        && document.activeElement === toggle;
    }, null, { timeout: 5_000 });

    // Home renders its own control cluster (HomePageChrome.astro). The theme
    // toggle focus indicator was reported missing site-wide, so the same
    // requirement is measured against the home cluster too — on its own page,
    // so the non-home activation flow below keeps its loaded state.
    const homePage = await context.newPage();
    try {
      await homePage.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await collectFocusEvidence(homePage, `${contextSpec.id}:/`, ['#gbSearchBtn', '#themeToggle']);
    } finally {
      await homePage.close();
    }

    await page.locator('#hCpBtnNav').click();
    await page.waitForFunction(() => window.GBSearch?.__ready === true && document.querySelectorAll('.cp-backdrop.is-open[role="dialog"]').length === 1, null, { timeout: 30_000 });
    // The shared document-capture owner may open directly before this button's
    // fallback gb:openSearch bridge runs. Require one usable modal and at most
    // one transport event, without requiring a particular transport path.
    const clickOpenEvents = await page.evaluate(() => window.__gbHeaderOpenEvents);
    assert.ok(clickOpenEvents <= 1, `${contextSpec.id}: first click dispatched search more than once`);
    assert.equal(await page.evaluate(() => window.GBSearchBootstrap?.getState().phase), 'ready', `${contextSpec.id}: first click did not settle the bootstrap`);
    assert.equal(await page.evaluate(() => window.GBSearchBootstrap?.getState().pendingOpen), false, `${contextSpec.id}: first click left an open request pending`);
    assert.equal(await page.locator('.cp-backdrop.is-open[role="dialog"]').count(), 1, `${contextSpec.id}: first click opened duplicate dialogs`);
    await page.locator('.cp-close').click();
    await page.waitForFunction(() => document.querySelectorAll('.cp-backdrop.is-open').length === 0);

    await page.evaluate(() => { window.__gbHeaderOpenEvents = 0; });
    await page.keyboard.press('Control+K');
    await page.waitForFunction(() => document.querySelectorAll('.cp-backdrop.is-open[role="dialog"]').length === 1, null, { timeout: 30_000 });
    assert.equal(await page.evaluate(() => window.__gbHeaderOpenEvents), 1, `${contextSpec.id}: Ctrl+K dispatched search more than once`);
    assert.equal(await page.locator('.cp-backdrop.is-open[role="dialog"]').count(), 1, `${contextSpec.id}: Ctrl+K opened duplicate dialogs`);

    return { context: contextSpec.id, clickOpenEvents, shortcutOpenEvents: 1, focusEvidence };
  } finally {
    await context.close();
  }
}

async function fallbackNavigationCase(browser, base, route, width, mode) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    javaScriptEnabled: mode !== 'js-disabled',
  });
  if (mode === 'blocked-init') {
    await context.addInitScript(() => {
      const orig = Document.prototype.getElementById;
      Document.prototype.getElementById = function (id) {
        if (id === 'astroNavDrawer') return null;
        return orig.call(this, id);
      };
    });
  }
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  try {
    const response = await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 60_000 });
    assert.ok(response && response.status() < 400, `${mode}:${route}:${width} returned ${response?.status() ?? 'no response'}`);

    const snap = await page.evaluate(() => {
      const box = (el) => {
        if (!el || getComputedStyle(el).display === 'none') return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const centerOwner = (el, rect) => {
        if (!el || !rect) return false;
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return hit === el || el.contains(hit);
      };
      const pairOverlap = (a, b) => (a && b
        ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
          * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        : 0);
      const toggle = document.getElementById('astroNavToggle');
      const app = document.querySelector('.astro-header__controls .gb-nav-action-icon[href="/app/"]');
      const fav = document.querySelector('.astro-header__controls .gb-nav-action-icon[href="/izbrannoe/"]');
      const search = document.getElementById('hCpBtnNav');
      const theme = document.getElementById('themeToggle');
      const toggleBox = box(toggle);
      const appBox = box(app);
      const favBox = box(fav);
      const searchBox = box(search);
      const themeBox = box(theme);
      const boxes = [appBox, favBox, searchBox, themeBox, toggleBox].filter(Boolean);
      let overlap = 0;
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) overlap += pairOverlap(boxes[i], boxes[j]);
      }
      return {
        bound: toggle?.dataset.astroNavBound || null,
        toggleBox,
        appBox,
        favBox,
        searchBox,
        themeBox,
        appHit: centerOwner(app, appBox),
        favHit: centerOwner(fav, favBox),
        searchHit: centerOwner(search, searchBox),
        themeHit: centerOwner(theme, themeBox),
        overlap,
        rootOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });

    const label = `${mode}:${route}:${width}`;
    assert.equal(snap.bound, null, `${label}: drawer unexpectedly bound`);
    assert.equal(snap.toggleBox, null, `${label}: inert drawer toggle must stay hidden when drawer is unavailable`);
    boxInsideViewport(snap.appBox, width, `${label}:app`);
    boxInsideViewport(snap.favBox, width, `${label}:izbrannoe`);
    boxInsideViewport(snap.searchBox, width, `${label}:search`);
    boxInsideViewport(snap.themeBox, width, `${label}:theme`);
    assert.equal(snap.appHit, true, `${label}: /app/ centre not hittable`);
    assert.equal(snap.favHit, true, `${label}: /izbrannoe/ centre not hittable`);
    assert.equal(snap.searchHit, true, `${label}: search centre not hittable`);
    assert.equal(snap.themeHit, true, `${label}: theme centre not hittable`);
    assert.equal(snap.overlap, 0, `${label}: control overlap ${snap.overlap}`);
    assert.ok(snap.rootOverflow <= 1, `${label}: horizontal overflow ${snap.rootOverflow}`);
    assert.deepEqual(pageErrors, [], `${label}: page errors`);

    // Keyboard reachability via real Tab traversal from brand link to /app/ and /izbrannoe/
    await page.locator('.astro-header__brand').focus();
    const tabHrefs = [];
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      const active = await page.evaluate(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement)) return null;
        const cs = getComputedStyle(el);
        return {
          tag: el.tagName,
          href: el.getAttribute('href'),
          outlineStyle: cs.outlineStyle,
          outlineWidth: Number.parseFloat(cs.outlineWidth) || 0,
        };
      });
      if (active?.href) {
        tabHrefs.push(active.href);
        assert.notEqual(active.outlineStyle, 'none', `${label}: focus outline missing on ${active.href}`);
        assert.ok(active.outlineWidth >= 2, `${label}: focus outline too thin on ${active.href}`);
      }
    }
    assert.ok(tabHrefs.includes('/app/'), `${label}: Tab did not reach /app/ (${tabHrefs.join(',')})`);
    assert.ok(tabHrefs.includes('/izbrannoe/'), `${label}: Tab did not reach /izbrannoe/ (${tabHrefs.join(',')})`);

    if (mode === 'blocked-init') {
      // Theme toggle and search trigger remain functional even if drawer init failed.
      const beforeDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      await page.locator('#themeToggle').click();
      const afterDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      assert.notEqual(afterDark, beforeDark, `${label}: theme toggle failed when drawer init was blocked`);

      await page.locator('#hCpBtnNav').click();
      await page.waitForFunction(() => document.querySelectorAll('.cp-backdrop.is-open[role="dialog"]').length === 1, null, { timeout: 30_000 });
      await page.locator('.cp-close').click();
    }

    return { mode, route, width, ...snap, tabHrefs };
  } finally {
    await context.close();
  }
}

async function alternateChromeCase(browser, base) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(`${base}/hard-texts/genesis-6/`, { waitUntil: 'load', timeout: 60_000 });
    await page.locator('#astroNavToggle').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const toggle = document.getElementById('astroNavToggle');
      const drawer = document.getElementById('astroNavDrawer');
      return toggle?.getAttribute('aria-expanded') === 'true'
        && drawer && !drawer.hidden && !drawer.inert
        && document.querySelector('main')?.inert === true;
    }, null, { timeout: 5_000 });

    // Scrolling into MobileChromePage's sticky top bar must suppress the shared header
    // and automatically release drawer state and <main> inertness.
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForFunction(() => {
      const mcp = document.querySelector('.mobile-chrome');
      const header = document.querySelector('.astro-header');
      const drawer = document.getElementById('astroNavDrawer');
      const toggle = document.getElementById('astroNavToggle');
      const main = document.querySelector('main');
      return mcp?.classList.contains('is-shown')
        && header && getComputedStyle(header).display === 'none'
        && drawer?.hidden === true
        && toggle?.getAttribute('aria-expanded') === 'false'
        && main?.inert === false;
    }, null, { timeout: 5_000 });

    return { route: '/hard-texts/genesis-6/', alternateChromeTakeoverClean: true };
  } finally {
    await context.close();
  }
}

assert.ok(fs.existsSync(path.join(dist, 'index.html')), `missing dist/index.html: ${dist}`);
fs.mkdirSync(reportDir, { recursive: true });
const server = staticServer(dist);
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const address = server.address();
const port = typeof address === 'object' && address ? address.port : 0;
assert.ok(port > 0, 'failed to bind static server');
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ headless: true });
const geometry = [];
const desktopHeader = [];
const interactions = [];
const fallbackNavigation = [];
let alternateChrome = null;
try {
  for (const contextSpec of contexts) {
    for (const route of routeMatrix) {
      for (const width of route.widths) geometry.push(await geometryCase(browser, base, route.path, width, contextSpec));
    }
    interactions.push(await interactionCase(browser, base, contextSpec));
  }
  for (const route of ['/izbrannoe/', '/updates/']) {
    for (const width of [1280, 1440]) desktopHeader.push(await desktopHeaderCase(browser, base, route, width));
  }
  for (const mode of ['js-disabled', 'blocked-init']) {
    for (const route of ['/izbrannoe/', '/updates/']) {
      for (const width of [320, 390]) {
        fallbackNavigation.push(await fallbackNavigationCase(browser, base, route, width, mode));
      }
    }
  }
  alternateChrome = await alternateChromeCase(browser, base);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

const report = {
  schemaVersion: 1,
  source: 'actual Astro Header.astro in production-like dist',
  assertions: {
    widths: [320, 360, 390, 414, 768],
    routes: ['/izbrannoe/', '/updates/', '/hard-texts/genesis-6/', '/'],
    plainAndMobileTouchContexts: true,
    targets44px: true,
    insideViewport: true,
    centreHitTest: true,
    zeroSearchThemeOverlap: true,
    focusVisibleLightDark: true,
    homeClusterFocusVisibleLightDark: true,
    firstClickOpensExactlyOnce: true,
    ctrlKOpensExactlyOnce: true,
    noJsAndBlockedInitFallbackLinks: true,
    drawerBackgroundModalityAndTabTrap: true,
    alternateMobileChromeCoordination: true,
  },
  geometry,
  desktopHeader,
  interactions,
  fallbackNavigation,
  alternateChrome,
};
fs.writeFileSync(path.join(reportDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`HEADER CLUSTER BROWSER CONTRACT: PASS (${geometry.length} geometry cases, ${desktopHeader.length} desktop header cases, ${interactions.length} interaction contexts, ${fallbackNavigation.length} fallback cases, alternateChrome=true)`);
