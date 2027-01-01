#!/usr/bin/env node
/**
 * visual-parity-screenshots.js — pixel-level Astro→legacy visual parity gate.
 *
 * The ownership registry determines whether legacy pixels are authoritative.
 * --warn-only records the first valid comparison. Capture errors always block.
 *
 * What it does:
 *  1. Spawns two static HTTP servers — one for the legacy artifact (default `.`)
 *     and one for the dist artifact (default `dist/`).
 *  2. For every requested route renders desktop (1280×900) + mobile (390×844)
 *     screenshots in both servers using Playwright.
 *  3. Diffs each pair via pixelmatch with a configurable diffPct threshold
 *     (default 1%). Above threshold => hard fail.
 *  4. Writes screenshots + diff PNGs to `reports/visual-parity/<route>/...`.
 *  5. Emits `reports/visual-parity/summary.json` for downstream tools.
 *
 * Usage:
 *   node scripts/visual-parity-screenshots.js                  # all baseline routes
 *   node scripts/visual-parity-screenshots.js --routes /about/ # pilot subset
 *   node scripts/visual-parity-screenshots.js --threshold 0.5  # stricter (0.5%)
 *   node scripts/visual-parity-screenshots.js --warn-only      # diagnostic pixels
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { PNG } = require('pngjs');
// Pixelmatch 6+ is ESM; load it once inside the existing async main.
let pixelmatch;

process.env.PLAYWRIGHT_BROWSERS_PATH =
  process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.HOME || process.cwd(), '.cache', 'ms-playwright');

const { chromium } = require('playwright');

// ---------- args ----------
const ARGS = process.argv.slice(2);
function arg(name, def) {
  const i = ARGS.indexOf(name);
  if (i === -1) return def;
  return ARGS[i + 1];
}
function flag(name) { return ARGS.includes(name); }

const ROOT = path.resolve(__dirname, '..');
const LEGACY_DIR = path.resolve(ROOT, arg('--legacy', '.'));
const DIST_DIR = path.resolve(ROOT, arg('--dist', 'dist'));
const OUT_DIR = path.resolve(ROOT, arg('--out', 'reports/visual-parity'));
// Ensure report dir exists before any async work so writeSummary() never fails.
if (require.main === module) fs.mkdirSync(OUT_DIR, { recursive: true });
const THRESHOLD_PCT = Number(arg('--threshold', '1.0'));
const PIXEL_THRESHOLD = Number(arg('--pixel-threshold', '0.1'));
const WARN_ONLY = flag('--warn-only');
const FULL_PAGE = !flag('--first-fold-only');
const ROUTES_ARG = arg('--routes', '');
const HEAD = flag('--head');
const QUIET = flag('--quiet');

// ---------- routes ----------
const BASELINE = path.join(ROOT, 'data/public-content-baseline.json');
function loadDefaultRoutes() {
  if (!fs.existsSync(BASELINE)) return ['/'];
  const data = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const list = Array.isArray(data.pages) ? data.pages : Array.isArray(data) ? data : [];
  const routes = new Set();
  for (const entry of list) {
    const url = entry.url || entry.canonical || entry.path;
    if (!url) continue;
    let route = url.replace(/^https?:\/\/[^/]+/, '');
    if (!route.startsWith('/')) route = '/' + route;
    if (!route.endsWith('/') && !/\.[a-z0-9]+$/i.test(route)) route += '/';
    routes.add(route);
  }
  if (routes.size === 0) routes.add('/');
  return Array.from(routes).sort();
}
function parseRoutesArg(s) {
  return s.split(/[,\s]+/).map((r) => r.trim()).filter(Boolean).map((r) => {
    if (!r.startsWith('/')) r = '/' + r;
    if (!r.endsWith('/') && !/\.[a-z0-9]+$/i.test(r)) r += '/';
    return r;
  });
}
const ROUTES = ROUTES_ARG ? parseRoutesArg(ROUTES_ARG) : loadDefaultRoutes();

// ---------- static server ----------
function createServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        if (urlPath.endsWith('/')) urlPath += 'index.html';
        const filePath = path.normalize(path.join(rootDir, urlPath));
        if (!filePath.startsWith(rootDir)) { res.statusCode = 403; res.end('forbidden'); return; }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><html><body>404</body></html>');
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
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
        res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(filePath).pipe(res);
      } catch (e) { res.statusCode = 500; res.end(String(e)); }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}
function port(server) { return server.address().port; }

// ---------- viewport ----------
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

function routeSlug(route) {
  return route.replace(/^\//, '').replace(/\/$/, '').replace(/[^a-z0-9\-_]+/gi, '_') || 'root';
}

// Prime the actual product observer on every route that has reveal sections.
async function primeRevealObservers(page, route) {
  return page.evaluate(async (strictHome) => {
    const reveals = Array.from(document.querySelectorAll('.h-reveal'));
    for (const element of reveals) {
      const rect = element.getBoundingClientRect();
      if (!strictHome && (rect.width <= 0 || rect.height <= 0)) continue;
      // 'auto' can inherit CSS smooth scrolling and skip observer delivery.
      element.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, route === '/');
}

function revealCaptureProbe({ strictHome, report }) {
  const snapshots = Array.from(document.querySelectorAll('.h-reveal')).flatMap((element, index) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    // Outside Home, responsive/closed descendants with no layout are optional.
    if (!strictHome && (rect.width <= 0 || rect.height <= 0)) return [];
    return [{
      index,
      id: String(element.id || element.getAttribute('aria-labelledby') || element.className).slice(0, 120),
      opacity: Number.parseFloat(style.opacity || '1'),
      transform: style.transform,
      pending: element.getAnimations().some(animation => ['opacity', 'transform'].includes(animation.transitionProperty) && animation.playState !== 'finished'),
      visibility: style.visibility,
      display: style.display,
      contentVisibility: style.contentVisibility,
      width: rect.width,
      height: rect.height,
    }];
  });
  const hidden = snapshots.filter(item => (
    item.pending || item.opacity < 0.98 || item.visibility !== 'visible' || item.display === 'none'
    || item.contentVisibility === 'hidden' || item.width <= 0 || item.height <= 0
  ));
  if (!report) return hidden.length === 0;
  return {
    total: snapshots.length,
    snapshots,
    hidden,
    bodyTextLength: document.body.innerText.length,
    scrollWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  };
}

async function settleRevealState(page, route, timeout = 5000) {
  const strictHome = route === '/';
  // Wait for actual observer/transition convergence, not an arbitrary sleep.
  await page.waitForFunction(revealCaptureProbe, { strictHome, report: false }, { timeout }).catch(() => {});
  const state = await page.evaluate(revealCaptureProbe, { strictHome, report: true });
  if (strictHome && state.total < 6) {
    throw new Error('home reveal inventory incomplete before capture: ' + state.total + ' (expected at least 6)');
  }
  if (state.hidden.length) {
    throw new Error('reveal content hidden before animation freeze: ' + route + ' ' + JSON.stringify(state.hidden));
  }
  if (strictHome && state.bodyTextLength < 4000) {
    throw new Error('home body text unexpectedly short before capture: ' + state.bodyTextLength);
  }
  if (strictHome && state.scrollWidth > state.viewportWidth) {
    throw new Error('home horizontal overflow before capture: ' + state.scrollWidth + ' > ' + state.viewportWidth);
  }
  return state;
}

async function validateRevealCaptureState(page, route, before) {
  const after = await page.evaluate(revealCaptureProbe, { strictHome: route === '/', report: true });
  if (after.total !== before.total || after.hidden.length || after.snapshots.some((item, index) => {
    const original = before.snapshots[index];
    return item.index !== original.index || item.id !== original.id
      || item.transform !== original.transform || Math.abs(item.opacity - original.opacity) > 0.005;
  })) {
    throw new Error('reveal capture state lost after animation freeze: ' + route + ' ' + JSON.stringify({ before, after }));
  }
  return after;
}

// Measure real authored entry effects; never manufacture visibility for a hero.
function heroCaptureProbe(report) {
  const selector = '.h-hero-title, .h-hero-tagline, .h-sacred-block, .h-hero-desc, .h-hero-search-wrap, .h-rule';
  const state = Array.from(document.querySelectorAll(selector)).flatMap((element, index) => {
    const rect = element.getBoundingClientRect();
    const title = element.matches('.h-hero-title');
    const decorative = element.matches('.h-rule');
    // Optional responsive decorations may legitimately have no layout box.
    if (!title && (rect.width <= 0 || rect.height <= 0)) return [];
    let opacity = 1;
    let rendered = rect.width > 0 && rect.height > 0;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      opacity *= Number.parseFloat(style.opacity || '1');
      if (style.display === 'none' || style.visibility !== 'visible' || style.contentVisibility === 'hidden') rendered = false;
    }
    const pending = element.getAnimations().some(animation => {
      if (!['h-fade-up', 'h-fade-in'].includes(animation.animationName)) return false;
      const end = animation.effect.getComputedTiming().endTime;
      return animation.playState !== 'finished' && !(typeof animation.currentTime === 'number' && animation.currentTime >= end - 1);
    });
    // Rules can be intentionally translucent (e.g. the biography divider at .3).
    // Their authored state must survive the capture, not meet a text-opacity rule.
    const visible = rendered && opacity > 0;
    const ready = !pending && (decorative || (rendered && opacity >= 0.98));
    return [{ index, element: element.className, decorative, opacity, rendered, pending, visible, ready }];
  });
  return report ? state : state.every(item => item.ready);
}

async function settleHeroCaptureState(page, route, timeout = 5000) {
  try {
    await page.waitForFunction(heroCaptureProbe, false, { timeout });
  } catch (error) {
    throw new Error('hero capture content hidden or unsettled before animation freeze: ' + route + ' ' + JSON.stringify(await page.evaluate(heroCaptureProbe, true)));
  }
  return page.evaluate(heroCaptureProbe, true);
}

async function freezeCaptureAnimations(page) {
  // Pausing preserves forward-filled final keyframes; animation:none cancels them.
  // Observer-driven reveal classes already reached their natural visible state.
  await page.addStyleTag({ content: `
    *, *::before, *::after { animation-play-state: paused !important; transition: none !important; caret-color: transparent !important; }
  ` });
}

async function validateHeroCaptureState(page, route, before) {
  const after = await page.evaluate(heroCaptureProbe, true);
  if (after.length !== before.length || after.some((item, index) => {
    const original = before[index];
    return !item.ready || item.index !== original.index || item.element !== original.element
      || item.rendered !== original.rendered || item.decorative !== original.decorative
      || Math.abs(item.opacity - original.opacity) > 0.005;
  })) {
    throw new Error('hero capture state lost after animation freeze: ' + route + ' ' + JSON.stringify({ before, after }));
  }
  return after;
}

// Image readiness belongs to the actual captured surface, not a successful HTTP
// request or an elapsed sleep. Closed/hidden optional images are not required;
// an image in a displayed editorial cover must actually be rendered.
function mediaCaptureProbe({ report, fullPage }) {
  const covers = '.h-featured-img-wrap, .h-article-thumb:not(.h-article-thumb--planned)';
  function surface(node) {
    const rect = node.getBoundingClientRect();
    let opacity = 1, visible = rect.width > 0 && rect.height > 0;
    for (let e = node; e; e = e.parentElement) {
      const css = getComputedStyle(e);
      opacity *= Number(css.opacity);
      if (css.display === 'none' || css.visibility !== 'visible' || css.contentVisibility === 'hidden') visible = false;
    }
    const inScope = fullPage || (rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth);
    return { visible: visible && opacity > 0.01 && inScope, opacity };
  }
  const images = Array.from(document.images).flatMap((img, index) => {
    const cover = img.closest(covers);
    const requiredCover = cover && surface(cover).visible;
    const rendered = surface(img);
    if (!requiredCover && !rendered.visible) return [];
    const src = img.currentSrc || img.getAttribute('src') || '';
    const allowedBroken = !requiredCover && img.dataset.brokenOk === '1';
    const ready = Boolean(src && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
    return [{ index, src, cover: Boolean(requiredCover), rendered: rendered.visible, opacity: rendered.opacity,
      complete: img.complete, width: img.naturalWidth, height: img.naturalHeight,
      allowedBroken, ready: rendered.visible && (ready || allowedBroken), decodedRequired: ready }];
  });
  const errors = images.filter(item => !item.ready);
  return report ? { images, errors } : errors.length === 0;
}

async function settleMediaCaptureState(page, route, fullPage = FULL_PAGE, timeout = 15000) {
  try {
    await page.waitForFunction(mediaCaptureProbe, { report: false, fullPage }, { timeout });
  } catch (error) {
    throw new Error('media not ready before capture: ' + route + ' ' + JSON.stringify(await page.evaluate(mediaCaptureProbe, { report: true, fullPage })), { cause: error });
  }
  const state = await page.evaluate(mediaCaptureProbe, { report: true, fullPage });
  if (state.errors.length) throw new Error('media not ready before capture: ' + route + ' ' + JSON.stringify(state.errors));
  const decoded = await page.evaluate(async ({ indexes, timeout }) => {
    const images = Array.from(document.images);
    let timer;
    try {
      return await Promise.race([
        Promise.all(indexes.map(async index => {
          try { await images[index].decode(); return null; }
          catch (error) { return { index, error: String(error) }; }
        })),
        new Promise(resolve => { timer = setTimeout(() => resolve([{ error: 'image decode timeout' }]), timeout); }),
      ]);
    } finally { clearTimeout(timer); }
  }, { indexes: state.images.filter(item => item.decodedRequired).map(item => item.index), timeout });
  if (decoded.some(Boolean)) throw new Error('media decode failed before capture: ' + route + ' ' + JSON.stringify(decoded.filter(Boolean)));
  const after = await page.evaluate(mediaCaptureProbe, { report: true, fullPage });
  assertMediaCaptureState(route, state, after);
  return after;
}

function assertMediaCaptureState(route, before, after) {
  if (after.errors.length || after.images.length !== before.images.length || after.images.some((item, index) => {
    const original = before.images[index];
    return item.index !== original.index || item.src !== original.src || item.width !== original.width ||
      item.height !== original.height || item.cover !== original.cover || item.decodedRequired !== original.decodedRequired ||
      (item.cover && Math.abs(item.opacity - original.opacity) > 0.005);
  })) throw new Error('media capture state changed: ' + route + ' ' + JSON.stringify({ before, after }));
}

async function validateMediaCaptureState(page, route, before, fullPage = FULL_PAGE) {
  const after = await page.evaluate(mediaCaptureProbe, { report: true, fullPage });
  assertMediaCaptureState(route, before, after);
  return after;
}

async function screenshot(page, baseUrl, route, viewport, outFile) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  const url = baseUrl.replace(/\/$/, '') + route;
  const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 }).catch((e) => {
    throw new Error(`goto ${url} failed: ${e.message}`);
  });
  if (response?.status() !== 200) {
    throw new Error(`${path.basename(outFile)}: HTTP ${response?.status() ?? 'no response'} at ${url}`);
  }
  // Eager scheduling is capture setup, not a repair of missing product URLs.
  // Never synthesize src/srcset from data attributes: the real runtime owns them.
  await page.evaluate(() => {
    for (const img of document.images) img.loading = 'eager';
  });
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    // Warm up long pages twice: lazy media/intersection observers and sticky rails
    // can settle one frame later on GitHub runners, causing false pixel diffs.
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y <= h; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 35)); }
      for (let y = h; y >= 0; y -= 900) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 20)); }
    }
    window.scrollTo(0, 0);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await new Promise((r) => setTimeout(r, 500));
  }).catch(() => {});

  // A coarse scroll can skip IntersectionObserver delivery on long mobile pages.
  // Visit every applicable reveal section like a real reader before proving visibility.
  await primeRevealObservers(page, route);

  // Fail closed if product content has not naturally appeared.
  const revealsBefore = await settleRevealState(page, route);
  const heroBefore = await settleHeroCaptureState(page, route);
  const mediaBefore = await settleMediaCaptureState(page, route);

  // Freeze only after observers, lazy media and reveal animations have reached
  // their final state. Never add reveal classes or force visibility for capture.
  await freezeCaptureAnimations(page);

  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(400);
  await validateRevealCaptureState(page, route, revealsBefore);
  await validateHeroCaptureState(page, route, heroBefore);
  await validateMediaCaptureState(page, route, mediaBefore);
  // Always ensure outFile dir exists (defensive for retry)
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await page.screenshot({ path: outFile, fullPage: FULL_PAGE });
}

// Select first; publish once. A failed publication must never retain a best verdict.
async function captureBestPair(files, maxAttempts, threshold, captureAttempt, io = fs, diagnostic = false) {
  let scratch;
  try {
    for (const file of files) io.rmSync(file, { force: true });
    scratch = io.mkdtempSync(path.join(path.dirname(files[0]), '.capture-'));
    let best = null;
    let chosenFiles = null;
    let lastError = null;
    let attempts = 0;
    const attemptFailures = [];
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attempts++;
      const attemptDir = path.join(scratch, String(attempt));
      io.mkdirSync(attemptDir);
      const candidateFiles = files.map(file => path.join(attemptDir, path.basename(file)));
      try {
        const d = await captureAttempt(candidateFiles, attempt);
        if (!Number.isFinite(d.diffPct) || d.diffPct < 0 || d.diffPct > 100) {
          throw new Error('invalid capture diff percentage');
        }
        if (!best || d.diffPct < best.diffPct) {
          best = { ...d, selectedAttempt: attempt };
          chosenFiles = candidateFiles;
        }
        if (diagnostic || d.diffPct <= threshold) break;
      } catch (error) {
        lastError = error;
        if (diagnostic) attemptFailures.push({
          attempt,
          message: String(error?.message || error).split('\n', 1)[0].slice(0, 300),
        });
      }
    }
    if (!best) throw lastError || new Error('screenshot failed');
    for (const [index, file] of files.entries()) io.copyFileSync(chosenFiles[index], file);
    io.rmSync(scratch, { recursive: true, force: true });
    return { ...best, attempts, ...(attemptFailures.length ? { attemptFailures } : {}) };
  } catch (error) {
    const cleanupErrors = [];
    for (const file of files) {
      try { io.rmSync(file, { force: true }); }
      catch (cleanupError) { cleanupErrors.push(cleanupError.message); }
    }
    if (scratch) {
      try { io.rmSync(scratch, { recursive: true, force: true }); }
      catch (cleanupError) { cleanupErrors.push(cleanupError.message); }
    }
    const detail = cleanupErrors.length ? '; cleanup: ' + cleanupErrors.join('; ') : '';
    throw new Error('capture pair failed: ' + error.message + detail, { cause: error });
  }
}

function diffPng(aFile, bFile, diffFile) {
  const a = PNG.sync.read(fs.readFileSync(aFile));
  const b = PNG.sync.read(fs.readFileSync(bFile));
  const width = Math.min(a.width, b.width);
  const height = Math.min(a.height, b.height);
  function crop(img) {
    if (img.width === width && img.height === height) return img;
    const out = new PNG({ width, height });
    PNG.bitblt(img, out, 0, 0, width, height, 0, 0);
    return out;
  }
  const ca = crop(a); const cb = crop(b);
  const diff = new PNG({ width, height });
  const mismatched = pixelmatch(ca.data, cb.data, diff.data, width, height, {
    threshold: PIXEL_THRESHOLD,
    includeAA: false,
    diffMask: false,
    // Preserve the v5 white-background alpha semantics for existing baselines.
    checkerboard: false,
  });
  fs.writeFileSync(diffFile, PNG.sync.write(diff));
  const pct = (mismatched / (width * height)) * 100;
  return {
    width, height,
    legacyWidth: a.width, legacyHeight: a.height,
    distWidth: b.width, distHeight: b.height,
    distCoveragePct: 100 * width * height / (b.width * b.height),
    mismatchedPixels: mismatched,
    diffPct: pct,
  };
}


/**
 * Read-only production home snapshots for visual review.
 * Runs on manual Visual Parity workflow dispatch from main.
 * Does not change local baseline, production, or the owner's interactive browser.
 */
async function captureLiveHomeMatrix(browser) {
  const crypto = require('node:crypto');
  const target = 'https://gospod-bog.ru/';
  const cases = [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ];
  const receipts = [];
  for (const viewport of cases) {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        colorScheme: theme,
        reducedMotion: 'reduce',
        locale: 'ru-RU',
        serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message || e)));
      const file = path.join(OUT_DIR, 'live-home-' + viewport.name + '-' + theme + '.png');
      const receipt = { target, viewport, theme, file: path.basename(file), errors };
      try {
        const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45000 });
        receipt.status = response ? response.status() : null;
        if (!response || response.status() >= 400) throw new Error('HTTP ' + receipt.status);
        const toggle = page.locator('#themeToggle');
        await toggle.waitFor({ state: 'visible', timeout: 12000 });
        let isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        if (isDark !== (theme === 'dark')) {
          await toggle.click();
          await page.waitForFunction(
            (wantDark) => document.documentElement.classList.contains('dark') === wantDark,
            theme === 'dark',
            { timeout: 10000 },
          );
          isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        }
        if (isDark !== (theme === 'dark')) throw new Error('Theme mismatch');
        receipt.metrics = await page.evaluate(async () => {
          await document.fonts.ready;
          const height = document.documentElement.scrollHeight;
          // Trigger real IntersectionObserver reveals/lazy media by progressive scrolling.
          for (let y = 0; y <= height; y += 500) {
            window.scrollTo(0, y);
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          }
          window.scrollTo(0, 0);
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const images = [...document.images];
          await Promise.allSettled(images.map((img) => img.decode()));
          return {
            documentHeight: document.documentElement.scrollHeight,
            scrollWidth: document.documentElement.scrollWidth,
            viewportWidth: document.documentElement.clientWidth,
            imageCount: images.length,
            brokenImages: images.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.currentSrc || img.src),
            h1: [...document.querySelectorAll('h1')].map((el) => el.innerText.trim()),
            hiddenRevealCount: [...document.querySelectorAll('.h-reveal, [data-reveal]')]
              .filter((el) => {
                const s = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                return s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.98 || r.width === 0 || r.height === 0;
              }).length,
            dark: document.documentElement.classList.contains('dark'),
          };
        });
        await page.screenshot({ path: file, fullPage: true, animations: 'disabled', timeout: 60000 });
        receipt.sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
        console.log('[live-home] ' + receipt.file + ': ' + receipt.metrics.viewportWidth + 'x' + receipt.metrics.documentHeight + ' ' + receipt.sha256.slice(0, 12));
      } catch (error) {
        receipt.error = String(error.message || error);
        console.error('[live-home] FAIL ' + receipt.file + ': ' + receipt.error);
      } finally {
        receipts.push(receipt);
        await ctx.close();
      }
    }
  }
  fs.writeFileSync(path.join(OUT_DIR, 'live-home-matrix.json'), JSON.stringify({
    capturedAt: new Date().toISOString(),
    source: 'production',
    sourceUrl: target,
    cases: receipts,
  }, null, 2) + '\n');
  if (receipts.some((item) => item.error)) {
    throw new Error('Live home capture incomplete: see live-home-matrix.json');
  }
}

// ---------- ensure summary written even on fatal ----------
function writeSummary(OUT_DIR, summary) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
}

module.exports = { captureBestPair, primeRevealObservers, settleRevealState, validateRevealCaptureState, settleHeroCaptureState, freezeCaptureAnimations, validateHeroCaptureState, settleMediaCaptureState, validateMediaCaptureState };

// ---------- main ----------
if (require.main === module) (async () => {
  if (!(THRESHOLD_PCT >= 0 && THRESHOLD_PCT <= 100 && PIXEL_THRESHOLD >= 0 && PIXEL_THRESHOLD <= 1)) {
    throw new Error('Invalid diff threshold (0–100%) or pixel threshold (0–1)');
  }
  if (!ROUTES.length || new Set(ROUTES.map(routeSlug)).size !== ROUTES.length) {
    throw new Error('Expected non-empty routes with unique screenshot directories');
  }
  ({ default: pixelmatch } = await import('pixelmatch'));
  console.log(`[visual-parity] Starting at ${new Date().toISOString()}`);
  console.log(`[visual-parity] Node ${process.version}, cwd ${process.cwd()}`);
  console.log(`[visual-parity] PLAYWRIGHT_BROWSERS_PATH=${process.env.PLAYWRIGHT_BROWSERS_PATH}`);

  if (!fs.existsSync(LEGACY_DIR)) {
    const msg = `❌ legacy dir missing: ${LEGACY_DIR}`;
    console.error(msg);
    writeSummary(OUT_DIR, { error: msg, startedAt: new Date().toISOString(), routes: [] });
    process.exit(2);
  }
  if (!fs.existsSync(DIST_DIR)) {
    const msg = `❌ dist dir missing: ${DIST_DIR}`;
    console.error(msg);
    writeSummary(OUT_DIR, { error: msg, startedAt: new Date().toISOString(), routes: [] });
    process.exit(2);
  }

  // CRITICAL: create out dir BEFORE anything else so CI upload always finds it
  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (!QUIET) {
    console.log(`legacy:    ${LEGACY_DIR}`);
    console.log(`dist:      ${DIST_DIR}`);
    console.log(`out:       ${OUT_DIR}`);
    console.log(`routes:    ${ROUTES.length}`);
    console.log(`threshold: ${THRESHOLD_PCT}% diff per viewport`);
  }

  let legacyServer, distServer, browser;
  let chromiumFailed = false;
  let chromiumError = '';

  try {
    legacyServer = await createServer(LEGACY_DIR);
    distServer = await createServer(DIST_DIR);
    const legacyUrl = `http://127.0.0.1:${port(legacyServer)}`;
    const distUrl = `http://127.0.0.1:${port(distServer)}`;

    console.log('[visual-parity] Launching Chromium...');
    browser = await chromium.launch({ headless: !HEAD });
    console.log('[visual-parity] Chromium launched OK');
  } catch (e) {
    chromiumFailed = true;
    chromiumError = e.message || String(e);
    console.error(`❌ Chromium launch failed: ${chromiumError}`);
    console.error('[visual-parity] HINT: Run `npx playwright install --with-deps chromium` first.');
  }

  const summary = { startedAt: new Date().toISOString(), threshold: THRESHOLD_PCT, requestedRoutes: ROUTES, routes: [] };
  let aboveThreshold = 0;
  let captureFailed = 0;

  if (chromiumFailed) {
    summary.error = `chromium-launch-failed: ${chromiumError}`;
    summary.finishedAt = new Date().toISOString();
    summary.failed = -1; // sentinel: chromium failure, not visual diff
    writeSummary(OUT_DIR, summary);
    console.error('❌ Cannot continue without Chromium. Summary written to reports/visual-parity/.');
    process.exit(2);
  }

  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const legacyServer2 = legacyServer;
  const distServer2 = distServer;
  const legacyUrl = `http://127.0.0.1:${port(legacyServer2)}`;
  const distUrl = `http://127.0.0.1:${port(distServer2)}`;

  for (const route of ROUTES) {
    const slug = routeSlug(route);
    const routeDir = path.join(OUT_DIR, slug);
    fs.mkdirSync(routeDir, { recursive: true });
    const routeResult = { route, viewports: {} };
    for (const vp of VIEWPORTS) {
      const legacyFile = path.join(routeDir, `legacy-${vp.name}.png`);
      const distFile = path.join(routeDir, `dist-${vp.name}.png`);
      const diffFile = path.join(routeDir, `diff-${vp.name}.png`);
      let best;
      try {
        best = await captureBestPair([legacyFile, distFile, diffFile], 3, THRESHOLD_PCT, async candidateFiles => {
          let legacyPage, distPage;
          try {
            legacyPage = await context.newPage();
            distPage = await context.newPage();
            await screenshot(legacyPage, legacyUrl, route, vp, candidateFiles[0]);
            await screenshot(distPage, distUrl, route, vp, candidateFiles[1]);
            return diffPng(...candidateFiles);
          } finally {
            if (legacyPage) await legacyPage.close().catch(() => {});
            if (distPage) await distPage.close().catch(() => {});
          }
        }, fs, WARN_ONLY);
      } catch (error) {
        captureFailed++;
        const errMsg = `ERROR: ${error.message}`;
        if (!QUIET) console.log(`❌ ${route} ${vp.name}: ${errMsg}`);
        routeResult.viewports[vp.name] = { pass: false, error: errMsg };
        continue;
      }
      const withinThreshold = best.diffPct <= THRESHOLD_PCT;
      if (!withinThreshold) aboveThreshold++;
      if (!QUIET) {
        const icon = WARN_ONLY ? 'ℹ️' : withinThreshold ? '✅' : '❌';
        const att = best.attempts > 1 ? ` (selected ${best.selectedAttempt} of ${best.attempts} attempts)` : '';
        console.log(`${icon} ${route} ${vp.name}: diff=${best.diffPct.toFixed(3)}% (legacy ${best.legacyWidth}x${best.legacyHeight} vs dist ${best.distWidth}x${best.distHeight})${att}`);
      }
      routeResult.viewports[vp.name] = { pass: WARN_ONLY || withinThreshold, withinThreshold, ...best };
    }
    summary.routes.push(routeResult);
  }

  // GitHub-hosted CI only. Manual dispatch remains opt-in; regular PRs do no live capture.
  if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.GITHUB_REF === 'refs/heads/main') {
    await captureLiveHomeMatrix(browser);
  }

  await browser.close().catch(() => {});
  legacyServer2.close(); distServer2.close();

  summary.finishedAt = new Date().toISOString();
  summary.diagnostic = WARN_ONLY;
  summary.aboveThreshold = aboveThreshold;
  summary.failed = captureFailed + (WARN_ONLY ? 0 : aboveThreshold);
  summary.captureFailed = captureFailed;
  writeSummary(OUT_DIR, summary);

  if (!QUIET) {
    console.log('');
    console.log(`Legacy vs dist (${WARN_ONLY ? 'diagnostic' : 'strict'}): ${aboveThreshold} pair(s) above ${THRESHOLD_PCT}%, ${captureFailed} capture error(s). See ${path.relative(ROOT, OUT_DIR)}/`);
  }

  // Diagnostic pixel differences may warn; missing/invalid capture evidence may not.
  if (captureFailed > 0) process.exit(2);
  if (aboveThreshold > 0 && !WARN_ONLY) process.exit(1);
})().catch((e) => {
  console.error('FATAL', e);
  try { writeSummary(OUT_DIR, { error: String(e), startedAt: new Date().toISOString(), routes: [] }); } catch (_) {}
  process.exit(2);
});
