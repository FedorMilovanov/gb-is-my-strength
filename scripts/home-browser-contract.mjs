#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium, webkit } from 'playwright';
import browserRuntimeNoise from './lib/browser-runtime-noise.js';
import { runResponsiveEvidence, runResponsiveNoJavaScript } from './home-responsive-evidence-contract.mjs';

const { monitorRuntime } = browserRuntimeNoise;

const ROOT = path.resolve(process.cwd());
const DIST = path.join(ROOT, 'dist');
const REPORT_DIR = path.join(ROOT, 'reports', 'home-browser-contract');
const BROWSERS = { chromium, webkit };
const browserNames = String(process.env.HOME_BROWSERS || 'chromium,webkit')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

function isKnownBrowserDiagnostic(browserName, text) {
  return browserName === 'webkit'
    && text === 'Viewport argument key "interactive-widget" not recognized and ignored.';
}

function contentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
  }[extension] || 'application/octet-stream';
}

function resolveRequestPath(urlValue) {
  const url = new URL(urlValue || '/', 'http://127.0.0.1');
  const decoded = decodeURIComponent(url.pathname);
  const relative = decoded.endsWith('/') ? `${decoded}index.html` : decoded;
  const candidate = path.resolve(DIST, `.${relative}`);
  assert.ok(candidate === DIST || candidate.startsWith(`${DIST}${path.sep}`), 'request escaped dist root');
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  const indexCandidate = path.join(candidate, 'index.html');
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) return indexCandidate;
  return null;
}

async function startServer() {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')), 'dist/index.html is missing; build production-like dist first');
  const server = http.createServer((request, response) => {
    try {
      const filePath = resolveRequestPath(request.url);
      response.setHeader('Cache-Control', 'no-store');
      if (!filePath) {
        response.statusCode = 404;
        response.end('Not found');
        return;
      }
      response.setHeader('Content-Type', contentType(filePath));
      // js/search.js проверяет доступность Pagefind запросом HEAD к
      // /pagefind/pagefind.js: тело у HEAD быть не должно, иначе живой проз
      // перестаёт соответствовать реальному хостингу.
      if (request.method === 'HEAD') {
        response.setHeader('Content-Length', fs.statSync(filePath).size);
        response.end();
        return;
      }
      fs.createReadStream(filePath).pipe(response);
    } catch (error) {
      response.statusCode = 400;
      response.end(error.message);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function waitForMenuState(page, open) {
  await page.waitForFunction((expected) => {
    const trigger = document.getElementById('hMobileMenuBtn');
    const panel = document.getElementById('hMobileNav');
    if (!trigger || !panel) return false;
    const actual = trigger.getAttribute('aria-expanded') === 'true' && panel.classList.contains('open');
    return actual === expected;
  }, open);
}

async function assertScrollUnlocked(page, label) {
  const state = await page.evaluate(() => ({
    bodyPosition: getComputedStyle(document.body).position,
    bodyOverflow: getComputedStyle(document.body).overflow,
    bodyOverflowY: getComputedStyle(document.body).overflowY,
    lockCount: Number(window.SiteUtils?._scrollLockCount || 0),
  }));
  assert.notEqual(state.bodyPosition, 'fixed', `${label}: body position remained fixed`);
  assert.notEqual(state.bodyOverflow, 'hidden', `${label}: body overflow remained hidden`);
  assert.notEqual(state.bodyOverflowY, 'hidden', `${label}: body overflow-y remained hidden`);
  assert.equal(state.lockCount, 0, `${label}: SiteUtils lock count remained non-zero`);
}

async function scrollToUnoccludedBackToTop(page, startY = 900) {
  return page.evaluate(async (start) => {
    const button = document.getElementById('hScrollTop');
    if (!button) return null;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const rootBehavior = document.documentElement.style.scrollBehavior;
    const bodyBehavior = document.body.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    document.body.style.scrollBehavior = 'auto';
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    for (let y = Math.min(start, maxScroll); y <= maxScroll; y += 64) {
      window.scrollTo(0, y);
      await frame(); await frame(); await frame(); await frame();
      const style = getComputedStyle(button);
      if (!button.hidden && button.classList.contains('visible')
        && style.visibility === 'visible' && Number(style.opacity) > 0.95) {
        const rect = button.getBoundingClientRect();
        await frame();
        if (!button.hidden && button.classList.contains('visible')) {
          document.documentElement.style.scrollBehavior = rootBehavior;
          document.body.style.scrollBehavior = bodyBehavior;
          return { y: Math.round(window.scrollY), x: rect.x, top: rect.y, width: rect.width, height: rect.height };
        }
      }
    }
    document.documentElement.style.scrollBehavior = rootBehavior;
    document.body.style.scrollBehavior = bodyBehavior;
    return null;
  }, startY);
}

async function assertSearchClosed(page, label) {
  const visible = await page.locator('.cp-backdrop').isVisible().catch(() => false);
  assert.equal(visible, false, `${label}: search overlay opened unexpectedly`);
}

async function clickExposedBackdrop(page) {
  const point = await page.evaluate(() => {
    const backdrop = document.getElementById('hMobileBackdrop');
    if (!backdrop) return null;
    const rect = backdrop.getBoundingClientRect();
    const left = Math.max(2, Math.ceil(rect.left) + 2);
    const right = Math.min(innerWidth - 2, Math.floor(rect.right) - 2);
    const top = Math.max(2, Math.ceil(rect.top) + 2);
    const bottom = Math.min(innerHeight - 2, Math.floor(rect.bottom) - 2);
    for (let y = bottom; y >= top; y -= 24) {
      for (const x of [left, right, Math.round((left + right) / 2)]) {
        const hit = document.elementFromPoint(x, y);
        if (hit === backdrop || backdrop.contains(hit)) return { x, y };
      }
    }
    return null;
  });
  assert.ok(point, 'mobile backdrop has no exposed clickable pixel');
  await page.mouse.click(point.x, point.y);
}

async function runInteractiveBrowser(browserName, browserType, baseUrl) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    locale: 'ru-RU',
    colorScheme: 'light',
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  const clientAborts = [];
  // Общий классификатор шума (scripts/lib/browser-runtime-noise.js): анонимные
  // «Failed to load resource» передаются структурным событиям, где виден URL, и
  // отсеивается только внешняя телеметрия (Метрика) — именно её egress-фильтр
  // раннера CI ломал этот гейт. Same-origin и ошибки приложения фатальны.
  monitorRuntime(page, runtimeErrors, {
    isIgnoredConsole: (text, message) => message.type() !== 'error' || isKnownBrowserDiagnostic(browserName, text),
    clientAborts,
  });

  try {
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#hMobileMenuBtn');
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, 'home has horizontal overflow');
    assert.equal(await page.locator('#hScriptureBg').count(), 0, 'legacy ambient hook remains');
    assert.equal(await page.locator('#heroSearchBar').getAttribute('href'), '/articles/', 'hero search fallback missing');
    assert.equal(await page.locator('a[href="/articles/krajne-li-isporcheno-serdce/"]').count(), 1, 'Jeremiah card route is wrong');
    assert.equal(await page.locator('#publikacii[data-pagefind-ignore]').count(), 1, 'publication catalogue is not ignored by Pagefind');
    const sacredMirror = page.locator('.h-sacred-block--mirror');
    assert.equal(await sacredMirror.count(), 1, 'decorative Hebrew mirror is missing');
    assert.equal(await sacredMirror.locator('.h-sacred-mirror-word').count(), 9, 'decorative Hebrew mirror word count changed');
    assert.equal(await page.locator('.hb-w, .hb-front, .hb-back, .h-tetra').count(), 0, 'legacy sacred owner remains in Home DOM');
    assert.equal(await sacredMirror.evaluate((element) => getComputedStyle(element).pointerEvents), 'none', 'decorative Hebrew mirror accepts pointer events');

    const themeToggle = page.locator('#themeToggle');
    await themeToggle.click();
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    assert.equal(await themeToggle.getAttribute('aria-pressed'), 'true', 'visible theme control did not enter dark state');
    await themeToggle.click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
    assert.equal(await themeToggle.getAttribute('aria-pressed'), 'false', 'visible theme control did not return to light state');

    const menuButton = page.locator('#hMobileMenuBtn');
    const menuPanel = page.locator('#hMobileNav');
    const menuControls = menuPanel.locator('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    const menuControlCount = await menuControls.count();
    assert.ok(menuControlCount >= 6, `mobile menu exposes too few controls (${menuControlCount})`);

    await menuButton.click();
    await waitForMenuState(page, true);
    await page.waitForFunction(() => document.getElementById('hMobileNav')?.contains(document.activeElement));
    assert.equal(await menuButton.getAttribute('aria-expanded'), 'true');
    // A translucent light sheet superimposed the hero text on the menu labels.
    // Read the alpha channel independently of CSS color serialization.
    const sheetAlpha = await menuPanel.evaluate((panel) => {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.fillStyle = getComputedStyle(panel).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data[3];
    });
    assert.equal(sheetAlpha, 255, 'light mobile menu must obscure the page underneath');
    for (const href of ['/rodosloviye/', '/updates/']) {
      const shortcut = menuPanel.locator('a[data-close-nav][href="' + href + '"]');
      assert.equal(await shortcut.count(), 1, 'unique mobile shortcut ' + href);
      assert.ok(await shortcut.evaluate(a => a.getBoundingClientRect().height >= 44 &&
        a.scrollWidth <= a.clientWidth + 1), 'readable 44px mobile shortcut ' + href);
    }
    const tree = page.locator('#issledovat a[href="/rodosloviye/"]');
    assert.equal(await tree.count(), 1, 'library gateway links directly to the genealogy');
    assert.notEqual(await menuPanel.getAttribute('aria-hidden'), 'true', 'visible mobile menu remained hidden from assistive technology');
    assert.equal(await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      return body.position === 'fixed' || body.overflow === 'hidden' || body.overflowY === 'hidden' || Number(window.SiteUtils?._scrollLockCount || 0) > 0;
    }), true, 'mobile menu did not lock page scroll');

    const firstControl = menuControls.first();
    const lastControl = menuControls.last();
    await lastControl.focus();
    await page.keyboard.press('Tab');
    assert.equal(await firstControl.evaluate((element) => element === document.activeElement), true, 'Tab escaped mobile menu');
    await firstControl.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await lastControl.evaluate((element) => element === document.activeElement), true, 'Shift+Tab escaped mobile menu');

    await page.keyboard.press('Escape');
    await waitForMenuState(page, false);
    assert.equal(await menuButton.evaluate((element) => element === document.activeElement), true, 'Escape did not restore menu opener focus');
    await assertScrollUnlocked(page, 'Escape close');

    await menuButton.click();
    await waitForMenuState(page, true);
    await clickExposedBackdrop(page);
    await waitForMenuState(page, false);
    await assertScrollUnlocked(page, 'backdrop close');

    await menuButton.click();
    await waitForMenuState(page, true);
    await page.setViewportSize({ width: 1024, height: 844 });
    await waitForMenuState(page, false);
    await assertScrollUnlocked(page, 'mobile-to-desktop resize');
    assert.equal(await page.evaluate(() => document.activeElement?.matches('.h-nav-links a') || document.activeElement === document.body), true, 'resize left focus in hidden mobile UI');

    await page.setViewportSize({ width: 390, height: 844 });
    await menuButton.click();
    await waitForMenuState(page, true);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await waitForMenuState(page, false);
    await assertScrollUnlocked(page, 'BFCache pageshow');

    await page.keyboard.press('Alt+Control+K');
    await page.waitForTimeout(120);
    await assertSearchClosed(page, 'Alt+Ctrl+K');
    await page.keyboard.press('Control+Meta+K');
    await page.waitForTimeout(120);
    await assertSearchClosed(page, 'Ctrl+Meta+K');

    const scrollYBeforeEditable = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => {
      const editable = document.createElement('div');
      editable.id = 'home-contract-editable';
      editable.contentEditable = 'true';
      editable.textContent = 'editable';
      editable.style.position = 'fixed';
      editable.style.top = '0';
      editable.style.left = '0';
      editable.style.width = '1px';
      editable.style.height = '1px';
      editable.style.opacity = '0.01';
      document.body.appendChild(editable);
      editable.focus({ preventScroll: true });
    });
    await page.keyboard.press('Control+K');
    await page.waitForTimeout(120);
    await assertSearchClosed(page, 'editable Ctrl+K');
    assert.equal(await page.evaluate(() => window.scrollY), scrollYBeforeEditable, 'editable shortcut fixture changed scroll position');
    await page.evaluate(() => document.getElementById('home-contract-editable')?.remove());

    await menuButton.click();
    await waitForMenuState(page, true);
    await page.keyboard.press('Control+K');
    await waitForMenuState(page, false);
    const searchInput = page.locator('.cp-input');
    await searchInput.waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const input = document.querySelector('.cp-input');
      return input !== null && input === document.activeElement;
    });
    const searchLockState = await page.evaluate(() => ({
      bodyPosition: getComputedStyle(document.body).position,
      bodyOverflow: getComputedStyle(document.body).overflow,
      lockCount: Number(window.SiteUtils?._scrollLockCount || 0),
      sources: Object.keys(window.SiteUtils?._scrollLockSources || {}).sort(),
    }));
    assert.deepEqual(searchLockState.sources, ['overlay:search:command-palette'], 'canonical Search handoff did not retain exactly one shared OverlayRuntime scroll-lock owner');
    assert.equal(searchLockState.lockCount, 1, 'canonical Search handoff did not leave exactly one scroll-lock owner');
    assert.equal(searchLockState.bodyPosition, 'fixed', 'open Search did not keep body position locked');
    assert.equal(searchLockState.bodyOverflow, 'hidden', 'open Search did not keep body overflow locked');
    assert.equal(await searchInput.evaluate((element) => element === document.activeElement), true, 'canonical Ctrl+K did not focus search input');
    assert.equal(await page.locator('.cp-backdrop').count(), 1, 'search initialized more than once');
    await page.keyboard.press('Control+K');
    await page.waitForTimeout(80);
    assert.equal(await page.locator('.cp-backdrop.is-open').count(), 1, 'canonical Ctrl+K toggled an already-open Search closed');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const overlay = document.querySelector('.cp-backdrop');
      return !overlay || getComputedStyle(overlay).display === 'none' || !overlay.classList.contains('open');
    });
    await assertScrollUnlocked(page, 'canonical Search close after mobile-menu handoff');

    const hebrew = page.locator('.h-sacred-block--hero button.h-sacred-word').first();
    const hebrewCountBefore = await page.locator('.h-sacred-block--hero button.h-sacred-word').count();
    await hebrew.click();
    await page.waitForFunction(() => document.querySelector('.h-sacred-block--hero button.h-sacred-word')?.getAttribute('aria-pressed') === 'true');
    assert.ok((await hebrew.locator('.h-sacred-face--back').textContent())?.trim(), 'Hebrew translation is empty');
    const rect = await hebrew.boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 390 && rect.y + rect.height <= 844, 'Hebrew interaction escaped visual viewport');
    await hebrew.focus();
    await page.keyboard.press('Enter');
    assert.equal(await hebrew.getAttribute('aria-pressed'), 'false', 'Enter did not toggle Hebrew word');
    await page.keyboard.press('Space');
    assert.equal(await hebrew.getAttribute('aria-pressed'), 'true', 'Space did not toggle Hebrew word');
    assert.equal(await page.locator('.h-sacred-block--hero button.h-sacred-word').count(), hebrewCountBefore, 'Hebrew interaction cloned controls');

    const scrollTop = page.locator('#hScrollTop');
    const clearControl = await scrollToUnoccludedBackToTop(page);
    assert.ok(clearControl, `${browserName}: could not find an unoccluded back-to-top hit target`);
    await page.waitForFunction((expected) => {
      const button = document.getElementById('hScrollTop');
      return button && !button.hidden && button.classList.contains('visible')
        && Math.round(window.scrollY) === expected.y;
    }, clearControl);
    const progress = await page.locator('#hProgressCircle').evaluate((element) => {
      const raw = element.style.strokeDashoffset || getComputedStyle(element).strokeDashoffset;
      return { raw, value: Number.parseFloat(raw) };
    });
    assert.ok(Number.isFinite(progress.value), `progress offset is not numeric: ${progress.raw}`);
    assert.ok(progress.value < 138.23, `reading progress did not advance (${progress.raw})`);
    const clearHitBox = await scrollTop.boundingBox();
    assert.ok(clearHitBox, `${browserName}: back-to-top hit target disappeared before pointer activation`);
    await page.mouse.click(clearHitBox.x + clearHitBox.width / 2, clearHitBox.y + clearHitBox.height / 2);
    await page.waitForFunction(() => Math.round(window.scrollY) === 0);

    if (clientAborts.length) console.log(`ℹ ${browserName}: отменено клиентом ${clientAborts.length} запрос(ов): ${clientAborts.join(' | ')}`);
    assert.deepEqual(runtimeErrors, [], `runtime errors: ${runtimeErrors.join(' | ')}`);
    return { browser: browserName, result: 'PASS' };
  } catch (error) {
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    await page.screenshot({ path: path.join(REPORT_DIR, `${browserName}-failure.png`), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

async function runNoJavaScript(browserName, browserType, baseUrl) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    javaScriptEnabled: false,
    locale: 'ru-RU',
  });
  const page = await context.newPage();
  try {
    await page.goto(`${baseUrl}/`, { waitUntil: 'load' });
    await page.locator('#main-content').waitFor({ state: 'visible' });
    await page.locator('h1').waitFor({ state: 'visible' });
    const noJsNavigation = page.locator('.h-nojs-nav');
    await noJsNavigation.waitFor({ state: 'visible' });
    assert.ok(await noJsNavigation.locator('a[href]').count() >= 6, 'no-JS navigation is incomplete');
    assert.equal(await page.locator('#heroSearchBar').getAttribute('href'), '/articles/', 'no-JS search fallback missing');
    const sacred = page.locator('.h-sacred-block--hero button.h-sacred-word');
    assert.equal(await sacred.count(), 9, 'no-JS Habakkuk control count changed');
    for (let index = 0; index < await sacred.count(); index += 1) {
      assert.equal(await sacred.nth(index).isDisabled(), true, `no-JS Habakkuk control ${index + 1} is enabled`);
    }
    return { browser: `${browserName}-no-js`, result: 'PASS' };
  } finally {
    await context.close();
    await browser.close();
  }
}

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const server = await startServer();
  const results = [];
  try {
    for (const browserName of browserNames) {
      const browserType = BROWSERS[browserName];
      assert.ok(browserType, `unsupported browser: ${browserName}`);
      results.push(await runInteractiveBrowser(browserName, browserType, server.baseUrl));
      results.push(await runNoJavaScript(browserName, browserType, server.baseUrl));
      results.push(await runResponsiveEvidence(browserName, browserType, server.baseUrl));
      results.push(await runResponsiveNoJavaScript(browserName, browserType, server.baseUrl));
    }
    fs.writeFileSync(path.join(REPORT_DIR, 'result.json'), `${JSON.stringify({ result: 'PASS', results }, null, 2)}\n`);
    console.log(`Home browser contract: PASS (${results.length} browser modes)`);
  } catch (error) {
    fs.writeFileSync(path.join(REPORT_DIR, 'result.json'), `${JSON.stringify({ result: 'FAIL', results, error: error.stack || error.message }, null, 2)}\n`);
    throw error;
  } finally {
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
