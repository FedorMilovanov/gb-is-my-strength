#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { installHomeScrollTopDiagnostic } = require('./lib/home-scroll-top-diagnostic');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const REPORT_DIR = path.join(ROOT, 'reports', 'visual-parity', 'home-progressive-enhancement');
const REPORT_FILE = path.join(REPORT_DIR, 'report.json');
const PROGRESSIVE_SOURCE = fs.readFileSync(path.join(ROOT, 'src/components/home/HomeProgressiveEnhancementHead.astro'), 'utf8');
const PAGE_SOURCE = fs.readFileSync(path.join(ROOT, 'src/pages/index.astro'), 'utf8');
const WORKFLOW_SOURCE = fs.readFileSync(path.join(ROOT, '.github/workflows/visual-parity.yml'), 'utf8');

fs.mkdirSync(REPORT_DIR, { recursive: true });

assert.match(PROGRESSIVE_SOURCE, /<noscript>[\s\S]*?\.home-page \.h-reveal[\s\S]*?opacity:\s*1\s*!important/, 'no-JS source must force home reveal content visible');
assert.match(PROGRESSIVE_SOURCE, /@media print[\s\S]*?\.home-page \.h-reveal[\s\S]*?opacity:\s*1\s*!important/, 'print source must force home reveal content visible');
assert.match(PAGE_SOURCE, /<HomeProgressiveEnhancementHead\s*\/>/, 'native homepage must mount progressive rendering guarantees');
assert.match(WORKFLOW_SOURCE, /node scripts\/home-progressive-enhancement-browser-test\.js/, 'Visual Parity workflow must run the home progressive-enhancement browser contract');

function contentType(filePath) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.xml': 'application/xml; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
  };
  return types[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function startServer() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist/index.html is missing — run npm run strangler:build:production-like first');
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        let requestPath = decodeURIComponent((req.url || '/').split('?')[0]);
        if (requestPath.endsWith('/')) requestPath += 'index.html';
        const filePath = path.normalize(path.join(DIST, requestPath));
        if (!filePath.startsWith(DIST)) {
          res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('forbidden');
          return;
        }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('not found');
          return;
        }
        res.writeHead(200, {
          'content-type': contentType(filePath),
          'cache-control': 'no-store',
        });
        fs.createReadStream(filePath).pipe(res);
      } catch (error) {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
        res.end(String(error));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function revealSnapshot(page) {
  return page.locator('.h-reveal').evaluateAll((elements) => elements.map((element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const heading = element.querySelector('h2, h3, [aria-labelledby]')?.textContent?.trim() || element.id || element.className;
    return {
      heading: String(heading).replace(/\s+/g, ' ').slice(0, 100),
      opacity: Number.parseFloat(style.opacity || '1'),
      visibility: style.visibility,
      display: style.display,
      contentVisibility: style.contentVisibility,
      width: rect.width,
      height: rect.height,
    };
  }));
}

function assertRevealVisible(snapshot, label) {
  assert.ok(snapshot.length >= 6, `${label}: expected at least 6 home reveal sections, got ${snapshot.length}`);
  const hidden = snapshot.filter((item) => (
    item.opacity < 0.98
    || item.visibility === 'hidden'
    || item.display === 'none'
    || item.contentVisibility === 'hidden'
    || item.width <= 0
    || item.height <= 0
  ));
  assert.deepEqual(hidden, [], `${label}: hidden reveal sections: ${JSON.stringify(hidden, null, 2)}`);
}

async function collectPageHealth(page) {
  return page.evaluate(() => ({
    viewport: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    title: document.title,
    bodyTextLength: document.body.innerText.length,
  }));
}

async function warmScroll(page) {
  await page.evaluate(async () => {
    const height = document.documentElement.scrollHeight;
    for (let y = 0; y <= height; y += Math.max(320, Math.floor(innerHeight * 0.72))) {
      scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 45));
    }
    scrollTo(0, 0);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForTimeout(250);
}

async function settleRevealAnimations(page) {
  await page.evaluate(async () => {
    const reveals = Array.from(document.querySelectorAll('.h-reveal'));
    const animations = reveals.flatMap((element) => (
      typeof element.getAnimations === 'function' ? element.getAnimations() : []
    ));
    await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

function isExternalTelemetryNetworkNoise(text) {
  const value = String(text || '');
  const yandexTelemetryHost = /(?:https?|wss):\/\/(?:(?:[^/\s'"]+\.)?mc\.yandex\.(?:com|ru)|(?:hdrc|mdd)\.yandex\.net)(?:[/:]|$)/i.test(value);
  const networkFailure = /(?:WebSocket connection|Failed to load resource|net::ERR_|handshake|response code:\s*[45]\d\d|status(?: code)?[=:]?\s*[45]\d\d|HTTP\s+[45]\d\d|REQUEST\s+)/i.test(value);
  return yandexTelemetryHost && networkFailure;
}

function isGenericResourceConsoleError(text) {
  return /^Failed to load resource:/i.test(String(text || '').trim());
}

assert.equal(
  isExternalTelemetryNetworkNoise('HTTP 500 image https://mc.yandex.ru/watch/123'),
  true,
  'structured Yandex HTTP failures must be classified as external telemetry noise',
);
assert.equal(
  isExternalTelemetryNetworkNoise('HTTP 500 script http://127.0.0.1:4321/js/app.js'),
  false,
  'same-origin HTTP failures must remain fatal',
);
assert.equal(
  isExternalTelemetryNetworkNoise('Uncaught TypeError: application crashed at https://mc.yandex.com/runtime.js'),
  false,
  'application errors must remain fatal even when text mentions Yandex',
);
assert.equal(
  isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID xhr https://hdrc.yandex.net/'),
  true,
  'Yandex Metrica hdrc transport failures must be classified as external telemetry noise',
);
assert.equal(
  isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID xhr https://mdd.yandex.net/'),
  true,
  'Yandex Metrica mdd transport failures must be classified as external telemetry noise',
);
assert.equal(
  isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID xhr https://api.yandex.net/'),
  false,
  'unrelated yandex.net application requests must remain fatal',
);
assert.equal(
  isGenericResourceConsoleError('Failed to load resource: the server responded with a status of 500 ()'),
  true,
  'anonymous resource console failures must be delegated to structured network events',
);

function monitorRuntime(page, bucket) {
  page.on('pageerror', (error) => bucket.push(`pageerror: ${error.message}`));
  page.on('response', (response) => {
    if (response.status() < 400) return;
    const request = response.request();
    const detail = `HTTP ${response.status()} ${request.resourceType()} ${response.url()}`;
    if (!isExternalTelemetryNetworkNoise(detail)) bucket.push(`response: ${detail}`);
  });
  page.on('requestfailed', (request) => {
    const detail = `REQUEST ${request.failure()?.errorText || 'failed'} ${request.resourceType()} ${request.url()}`;
    if (!isExternalTelemetryNetworkNoise(detail)) bucket.push(`requestfailed: ${detail}`);
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (isGenericResourceConsoleError(text)) return;
    if (isExternalTelemetryNetworkNoise(text)) return;
    bucket.push(`console: ${text}`);
  });
}

async function runNormal(browser, origin, report) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const runtimeErrors = [];
  monitorRuntime(page, runtimeErrors);
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await warmScroll(page);
  await settleRevealAnimations(page);
  const reveals = await revealSnapshot(page);
  const health = await collectPageHealth(page);
  const screenshot = path.join(REPORT_DIR, 'normal-mobile-full.png');
  await page.screenshot({ path: screenshot, fullPage: true });
  report.normal = { reveals, health, runtimeErrors, screenshot: path.relative(ROOT, screenshot) };

  assertRevealVisible(reveals, 'normal JS after full warm scroll');
  assert.ok(health.scrollWidth <= health.viewport, `normal JS horizontal overflow: ${health.scrollWidth} > ${health.viewport}`);
  assert.ok(health.bodyTextLength > 4000, `normal JS body text unexpectedly short: ${health.bodyTextLength}`);
  assert.deepEqual(runtimeErrors, [], `normal JS runtime errors: ${runtimeErrors.join('\n')}`);
  await context.close();
}

async function runScrollTopOcclusion(browser, origin, report) {
  const results = [];
  for (const viewport of [
    { name: 'mobile-320', width: 320, height: 720, expectOccluded: true },
    { name: 'mobile-390', width: 390, height: 844, expectOccluded: true },
    { name: 'desktop-1440', width: 1440, height: 900, expectOccluded: false },
  ]) {
    const mobile = viewport.width <= 760;
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    const runtimeErrors = [];
    monitorRuntime(page, runtimeErrors);
    await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
    await page.evaluate(installHomeScrollTopDiagnostic);

    const aligned = await page.evaluate(async () => {
      const button = document.getElementById('hScrollTop');
      const cards = Array.from(document.querySelectorAll('#razbor .h-refutation-card'));
      const target = cards[1]?.querySelector('.h-article-meta');
      if (!button || !target) throw new Error('scroll-top occlusion fixture is missing its button or second Refutations card metadata');

      const probe = document.createElement('div');
      probe.className = button.className;
      probe.setAttribute('aria-hidden', 'true');
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      document.body.appendChild(probe);
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const buttonRect = probe.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const desiredCenter = buttonRect.top + buttonRect.height / 2;
      const targetDocumentCenter = window.scrollY + targetRect.top + targetRect.height / 2;
      const rootScrollBehavior = document.documentElement.style.scrollBehavior;
      const bodyScrollBehavior = document.body.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      document.body.style.scrollBehavior = 'auto';
      window.scrollTo(0, Math.max(0, targetDocumentCenter - desiredCenter));
      document.documentElement.style.scrollBehavior = rootScrollBehavior;
      document.body.style.scrollBehavior = bodyScrollBehavior;
      await nextFrame();
      await nextFrame();
      probe.remove();

      return {
        buttonRect: {
          left: buttonRect.left,
          top: buttonRect.top,
          right: buttonRect.right,
          bottom: buttonRect.bottom,
        },
        targetRect: (() => {
          const rect = target.getBoundingClientRect();
          return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
        })(),
      };
    });

    report.scrollTopOcclusion = [...results, { viewport, aligned, status: 'awaiting-occlusion-state' }];

    await page.waitForFunction((expectedOccluded) => {
      const button = document.getElementById('hScrollTop');
      return button?.classList.contains('visible') && button.hidden === expectedOccluded;
    }, viewport.expectOccluded, { timeout: 5000 });

    const state = await page.evaluate(() => {
      const button = document.getElementById('hScrollTop');
      const target = document.querySelectorAll('#razbor .h-refutation-card')[1]?.querySelector('.h-article-meta');
      const targetRect = target.getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      return {
        hidden: button.hidden,
        visibleClass: button.classList.contains('visible'),
        targetRect: { left: targetRect.left, top: targetRect.top, right: targetRect.right, bottom: targetRect.bottom },
        hiddenButtonRect: { width: rect.width, height: rect.height },
      };
    });
    const focusProtection = await page.evaluate(async () => {
      const button = document.getElementById('hScrollTop');
      button.hidden = false;
      button.focus();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const retained = document.activeElement === button && !button.hidden;
      button.blur();
      return { retained };
    });
    await page.waitForFunction((expectedOccluded) => document.getElementById('hScrollTop')?.hidden === expectedOccluded, viewport.expectOccluded, { timeout: 5000 });

    const screenshot = path.join(REPORT_DIR, `scroll-top-viewport-${viewport.width}.png`);
    await page.screenshot({ path: screenshot, fullPage: false });
    const result = { viewport, aligned, state, focusProtection, runtimeErrors, screenshot: path.relative(ROOT, screenshot) };
    results.push(result);
    report.scrollTopOcclusion = results;

    const overlaps = aligned.buttonRect.left < state.targetRect.right
      && aligned.buttonRect.right > state.targetRect.left
      && aligned.buttonRect.top < state.targetRect.bottom
      && aligned.buttonRect.bottom > state.targetRect.top;
    assert.equal(overlaps, viewport.expectOccluded, `${viewport.name}: fixed-control/card overlap did not match the viewport fixture`);
    assert.equal(state.visibleClass, true, `${viewport.name}: normal scroll threshold must still activate the back-to-top control`);
    assert.equal(state.hidden, viewport.expectOccluded, `${viewport.name}: back-to-top visibility does not match the actual content collision`);
    assert.equal(focusProtection.retained, true, `${viewport.name}: focused back-to-top control must remain available until blur`);
    assert.deepEqual(runtimeErrors, [], `${viewport.name}: runtime errors: ${runtimeErrors.join('\\n')}`);

    // Re-enter the clear position used by the existing two-engine Home
    // browser contract. A block heading can overlap without painting text
    // in the button footprint; the old broad hit test hid it at 390px.
    const scrollInstantly = (y) => page.evaluate((target) => {
      const rootBehavior = document.documentElement.style.scrollBehavior;
      const bodyBehavior = document.body.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      document.body.style.scrollBehavior = 'auto';
      window.scrollTo(0, target);
      document.documentElement.style.scrollBehavior = rootBehavior;
      document.body.style.scrollBehavior = bodyBehavior;
    }, y);
    await page.evaluate(() => document.fonts.ready);
    const clearance = await page.evaluate(async () => {
      const button = document.getElementById('hScrollTop');
      const heading = document.querySelector('.ed-archive-head h2');
      if (!button || !heading) throw new Error('scroll-top clearance fixture is missing');
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const rootBehavior = document.documentElement.style.scrollBehavior;
      const bodyBehavior = document.body.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      document.body.style.scrollBehavior = 'auto';
      // A hidden, detached-from-accessibility geometry probe mirrors the fixed
      // control without unhiding or force-showing the real product control.
      const probe = button.cloneNode(false);
      probe.removeAttribute('id');
      probe.hidden = false;
      probe.setAttribute('aria-hidden', 'true');
      probe.tabIndex = -1;
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      document.body.appendChild(probe);
      const intersects = (a, b) => a.left < b.right && a.right > b.left
        && a.top < b.bottom && a.bottom > b.top;
      const range = document.createRange();
      range.selectNodeContents(heading);
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      let evidence = null;
      for (let y = Math.min(900, maxScroll); y <= maxScroll; y += 48) {
        window.scrollTo(0, y);
        await frame(); await frame(); await frame(); await frame();
        const buttonRect = probe.getBoundingClientRect();
        const headingRect = heading.getBoundingClientRect();
        const textRects = Array.from(range.getClientRects());
        const blockOverlap = intersects(buttonRect, headingRect);
        const textOverlap = textRects.some((fragment) => intersects(buttonRect, fragment));
        const diagnostic = window.__captureHomeScrollTopDiagnostic();
        // The same geometry oracle is shared with the Home lifecycle contract:
        // solid controls that are mid-reveal remain blockers until their layout
        // settles, while inert/hidden/disabled targets are classified separately.
        const blockingTargets = diagnostic.candidates.filter((candidate) => candidate.blocksClearPosition);
        evidence = {
          scrollY: Math.round(window.scrollY), blockOverlap, textOverlap,
          buttonRect: { x: buttonRect.x, y: buttonRect.y, width: buttonRect.width, height: buttonRect.height },
          headingRect: { x: headingRect.x, y: headingRect.y, width: headingRect.width, height: headingRect.height },
          textRects: textRects.map(rect => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })),
          protectedTargets: diagnostic.candidates, blockingTargets,
          realButton: { hidden: button.hidden, visibleClass: button.classList.contains('visible'), visibility: getComputedStyle(button).visibility },
        };
        if (!textOverlap && blockingTargets.length === 0) { evidence.foundClearPosition = true; break; }
      }
      probe.remove();
      document.documentElement.style.scrollBehavior = rootBehavior;
      document.body.style.scrollBehavior = bodyBehavior;
      return evidence && { ...evidence, foundClearPosition: evidence.foundClearPosition === true };
    });
    result.clearance = clearance;
    assert.ok(clearance?.foundClearPosition, `${viewport.name}: no geometry-derived clear position; evidence=${JSON.stringify(clearance)}`);
    await page.waitForFunction((expected) => Math.round(window.scrollY) === expected, clearance.scrollY);
    assert.equal(clearance.textOverlap, false, `${viewport.name}: selected clear position covers actual heading text; ${JSON.stringify(clearance)}`);
    const scrollTop = page.locator('#hScrollTop');
    await scrollTop.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await scrollTop.count(), 1, 'back-to-top control was duplicated');
    assert.equal(await scrollTop.evaluate((element) => element.classList.contains('visible') && !element.hidden), true,
      `${viewport.name}: button did not reappear after real occlusion`);
    const firstClearTrace = await page.evaluate(() => window.__captureHomeScrollTopDiagnostic());
    const centerHitTargetsButton = await page.evaluate(() => {
      const button = document.getElementById('hScrollTop');
      const rect = button.getBoundingClientRect();
      return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('#hScrollTop') === button;
    });
    assert.equal(centerHitTargetsButton, true,
      `${viewport.name}: clear-state center hit test does not reach the back-to-top control; ${JSON.stringify(firstClearTrace)}`);
    const clearScreenshot = path.join(REPORT_DIR, `scroll-top-clear-${viewport.width}.png`);
    await page.screenshot({ path: clearScreenshot, fullPage: false });
    const scrollTopHitBox = await scrollTop.boundingBox();
    assert.ok(scrollTopHitBox, `${viewport.name}: back-to-top control has no hit box at the clear position`);
    await page.mouse.click(scrollTopHitBox.x + scrollTopHitBox.width / 2, scrollTopHitBox.y + scrollTopHitBox.height / 2);
    await page.waitForFunction(() => Math.round(window.scrollY) === 0);
    result.clearance = { ...clearance, firstSuccessfulClearCycle: firstClearTrace, pointerScrollToZero: true, screenshot: path.relative(ROOT, clearScreenshot) };

    // The outgoing smooth-scroll/opacity transition can still be active at
    // rounded scrollY=0. Wait for the canonical control to finish hiding
    // before starting a separate keyboard activation.
    await page.waitForFunction(() => {
      const button = document.getElementById('hScrollTop');
      return Math.round(window.scrollY) === 0 && button
        && !button.classList.contains('visible')
        && getComputedStyle(button).visibility === 'hidden';
    });
    const secondCycleTrace = await page.evaluate(async (targetY) => {
      const button = document.getElementById('hScrollTop');
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const rootBehavior = document.documentElement.style.scrollBehavior;
      const bodyBehavior = document.body.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      document.body.style.scrollBehavior = 'auto';
      window.scrollTo(0, targetY);
      const samples = [];
      let found = false;
      for (let attempt = 0; attempt < 16; attempt++) {
        for (let paint = 0; paint < 6; paint++) await frame();
        const snapshot = window.__captureHomeScrollTopDiagnostic();
        samples.push(snapshot);
        const style = getComputedStyle(button);
        if (!button.hidden && button.classList.contains('visible')
          && style.visibility === 'visible' && Number(style.opacity) > 0.95) {
          found = true;
          break;
        }
      }
      document.documentElement.style.scrollBehavior = rootBehavior;
      document.body.style.scrollBehavior = bodyBehavior;
      return { found, expectedScrollY: targetY, actualScrollY: Math.round(window.scrollY), samples };
    }, clearance.scrollY);
    const keyboardReadyPosition = secondCycleTrace.found ? secondCycleTrace.actualScrollY : null;
    assert.notEqual(keyboardReadyPosition, null,
      `${viewport.name}: second hide→show cycle failed at the first geometry-proven clear position; trace=${JSON.stringify(secondCycleTrace)}`);
    await scrollTop.focus();
    await page.waitForFunction(() => document.activeElement === document.getElementById('hScrollTop'));
    const keyboardReady = await page.evaluate(() => ({
      ...window.__captureHomeScrollTopDiagnostic(),
      focused: document.getElementById('hScrollTop') === document.activeElement,
    }));
    result.clearance.secondCycle = secondCycleTrace;
    result.clearance.keyboardReady = keyboardReady;
    assert.equal(keyboardReady.focused && keyboardReady.button.visibleClass && !keyboardReady.button.hidden
      && keyboardReady.button.visibility === 'visible' && Number(keyboardReady.button.opacity) > 0.95, true,
      `${viewport.name}: keyboard activation attempted before the back-to-top control was ready; ${JSON.stringify(keyboardReady)}`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => Math.round(window.scrollY) === 0);
    result.clearance.keyboardScrollToZero = true;
    assert.deepEqual(runtimeErrors, [], `${viewport.name}: runtime errors after clearance and activation`);

    await context.close();
  }
  report.scrollTopOcclusion = results;
}

async function runNoJavaScript(browser, origin, report) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  await page.goto(`${origin}/`, { waitUntil: 'load' });

  const reveals = await revealSnapshot(page);
  const controls = await page.evaluate(() => {
    const display = (selector) => {
      const element = document.querySelector(selector);
      return element ? getComputedStyle(element).display : null;
    };
    const menu = document.querySelector('.h-nojs-nav');
    const links = Array.from(document.querySelectorAll('.h-nojs-nav__links a'));
    return {
      search: display('#gbSearchBtn'),
      theme: display('#themeToggle'),
      burger: display('#hMobileMenuBtn'),
      fallback: menu ? getComputedStyle(menu).display : null,
      linkCount: links.length,
      linkHrefs: links.map((link) => link.getAttribute('href')),
      linkHeights: links.map((link) => link.getBoundingClientRect().height),
    };
  });

  await page.locator('.h-nojs-nav > summary').click();
  const openAttribute = await page.locator('.h-nojs-nav').getAttribute('open');
  const sheetVisible = await page.locator('.h-nojs-nav__sheet').isVisible();
  await page.locator('.h-nojs-nav > summary').click();

  const health = await collectPageHealth(page);
  const screenshot = path.join(REPORT_DIR, 'no-js-mobile-full.png');
  await page.screenshot({ path: screenshot, fullPage: true });
  report.noJavaScript = {
    reveals,
    controls,
    openAttribute,
    sheetVisible,
    health,
    screenshot: path.relative(ROOT, screenshot),
  };

  assertRevealVisible(reveals, 'no-JS');
  assert.equal(controls.search, 'none', 'no-JS search control must be hidden');
  assert.equal(controls.theme, 'none', 'no-JS theme control must be hidden');
  assert.equal(controls.burger, 'none', 'no-JS burger control must be hidden');
  assert.notEqual(controls.fallback, 'none', 'native no-JS navigation must be visible');
  assert.deepEqual(controls.linkHrefs, [
    '/app/', '/articles/', '/nagornaya/', '/biografii/', '/karty/', '/rodosloviye/',
    '/updates/', '#razbor', '/konfessii/', '/izbrannoe/', '#about',
  ], 'native no-JS navigation must expose the complete ordered Home menu');
  assert.ok(controls.linkHrefs.includes('/app/'), 'native no-JS navigation must expose the Bible app route');
  assert.ok(controls.linkHeights.every((height) => height >= 44), `no-JS link targets below 44px: ${controls.linkHeights.join(', ')}`);
  assert.equal(openAttribute, '', 'native details menu must open without JavaScript');
  assert.equal(sheetVisible, true, 'no-JS navigation sheet must become visible');
  assert.ok(health.scrollWidth <= health.viewport, `no-JS horizontal overflow: ${health.scrollWidth} > ${health.viewport}`);
  assert.ok(health.bodyTextLength > 4000, `no-JS body text unexpectedly short: ${health.bodyTextLength}`);
  await context.close();
}

async function runPrint(browser, origin, report) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const runtimeErrors = [];
  monitorRuntime(page, runtimeErrors);
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(100);
  const reveals = await revealSnapshot(page);
  const health = await collectPageHealth(page);
  const screenshot = path.join(REPORT_DIR, 'print-desktop-full.png');
  await page.screenshot({ path: screenshot, fullPage: true });
  report.print = { reveals, health, runtimeErrors, screenshot: path.relative(ROOT, screenshot) };

  assertRevealVisible(reveals, 'print media before scrolling');
  assert.deepEqual(runtimeErrors, [], `print runtime errors: ${runtimeErrors.join('\n')}`);
  await context.close();
}

async function runWithoutIntersectionObserver(browser, origin, report) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    delete window.IntersectionObserver;
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  monitorRuntime(page, runtimeErrors);
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  const support = await page.evaluate(() => typeof window.IntersectionObserver);
  const reveals = await revealSnapshot(page);
  const health = await collectPageHealth(page);
  const screenshot = path.join(REPORT_DIR, 'no-intersection-observer-mobile-full.png');
  await page.screenshot({ path: screenshot, fullPage: true });
  report.noIntersectionObserver = {
    support,
    reveals,
    health,
    runtimeErrors,
    screenshot: path.relative(ROOT, screenshot),
  };

  assert.equal(support, 'undefined', 'IntersectionObserver fallback fixture must remove the API entirely');
  assertRevealVisible(reveals, 'IntersectionObserver unavailable');
  assert.deepEqual(runtimeErrors, [], `observer fallback runtime errors: ${runtimeErrors.join('\n')}`);
  await context.close();
}

(async () => {
  const { server, origin } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const report = { generatedAt: new Date().toISOString(), origin, status: 'running' };
  try {
    await runNormal(browser, origin, report);
    await runScrollTopOcclusion(browser, origin, report);
    await runNoJavaScript(browser, origin, report);
    await runPrint(browser, origin, report);
    await runWithoutIntersectionObserver(browser, origin, report);
    report.status = 'pass';
    console.log('Home progressive-enhancement browser contract: PASS (normal, scroll-top occlusion/focus at 320/390/1440px, no-JS, print, no IntersectionObserver).');
  } catch (error) {
    report.status = 'failure';
    report.failure = {
      name: error?.name || 'Error',
      message: error?.message || String(error),
      stack: error?.stack || '',
    };
    throw error;
  } finally {
    fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
