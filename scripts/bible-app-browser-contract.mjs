#!/usr/bin/env node
/**
 * Deep Playwright contract for the Bible App integration.
 * Complements the broad public-surface smoke matrix with real navigation,
 * outbound launch clicks (intercepted locally), keyboard/focus geometry and
 * durable route/component screenshots.
 */
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile, stat, mkdir, writeFile, realpath, mkdtemp, rm, symlink, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const REPORTS = join(ROOT, 'reports', 'bible-app-browser');
const ENGINE = String(process.env.GB_APP_BROWSER || 'chromium').toLowerCase();
const browserType = playwright[ENGINE];
if (!['chromium', 'webkit'].includes(ENGINE) || !browserType) {
  throw new Error(`GB_APP_BROWSER must be chromium or webkit; got ${ENGINE}`);
}

function reportIdentity(engine) {
  const checkoutSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const runId = process.env.GITHUB_RUN_ID || null;
  const runAttempt = process.env.GITHUB_RUN_ATTEMPT || null;
  if (!/^[0-9a-f]{40}$/.test(checkoutSha) ||
      (process.env.GITHUB_ACTIONS === 'true' &&
        (!/^[1-9][0-9]*$/.test(runId || '') || !/^[1-9][0-9]*$/.test(runAttempt || '')))) {
    throw new Error('Bible App report identity unavailable');
  }
  return { checkoutSha, runId, runAttempt, engine };
}

const identity = reportIdentity(ENGINE);

const VIEWPORTS = [
  { id: 'mobile-320', width: 320, height: 760, mobile: true },
  { id: 'mobile-390', width: 390, height: 844, mobile: true },
  { id: 'desktop-1440', width: 1440, height: 900, mobile: false },
];
const ROUTES = {
  home: '/',
  app: '/app/',
  ch3: '/hard-texts/duhi-v-temnice-noi-kreshchenie-pobeda/',
  ch4: '/hard-texts/blagovestie-mertvym-1-petra-4-5-6/',
};
const TELEGRAM = {
  home: 'https://t.me/milovanovaibot?startapp=v1_site_app__home',
  ch3: 'https://t.me/milovanovaibot?startapp=v1_site_ch3__chapter3',
  ch4: 'https://t.me/milovanovaibot?startapp=v1_site_ch4__chapter4',
};
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
};
const results = [];

function rec(vp, route, contract, ok, detail = '', diagnostics) {
  const result = { engine: ENGINE, viewport: vp.id, route, contract, ok: Boolean(ok), detail: String(detail || '') };
  if (Array.isArray(diagnostics)) result.diagnostics = [...diagnostics];
  results.push(result);
}
function slug(route) {
  return route === '/' ? 'home' : route.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9а-яё_-]+/gi, '-').slice(0, 80);
}
function inside(root, file) {
  const rel = relative(root, file);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep));
}

// The browser must see the certified output, never a source-tree fallback.
async function serve(dist = DIST) {
  const root = await realpath(dist);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
      if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').includes('..')) throw new Error('invalid path');
      let file = resolve(root, '.' + pathname);
      if (!inside(root, file)) throw new Error('outside dist');
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      file = await realpath(file);
      if (!inside(root, file) || !(await stat(file)).isFile()) throw new Error('outside dist or not a file');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function verifyDistServer() {
  const fixture = await mkdtemp(join(tmpdir(), 'gb-bible-dist-'));
  const dist = join(fixture, 'dist');
  const write = async (file, value) => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, value);
  };
  let server;
  try {
    await write(join(fixture, 'js/site.js'), 'root source only');
    await write(join(fixture, 'index.html'), 'root html only');
    await write(join(dist, 'index.html'), 'dist home');
    await write(join(dist, 'app/index.html'), 'dist app');
    await write(join(dist, 'js/ok.js'), 'dist JS');
    await write(join(dist, 'a.b/index.html'), 'dist dotted directory');
    const cases = [
      ['/', 200, 'dist home'], ['/app/', 200, 'dist app'], ['/app', 200, 'dist app'],
      ['/js/ok.js?v=abcd', 200, 'dist JS'], ['/a.b/', 200, 'dist dotted directory'],
      ['/js/site.js?v=abcd', 404, 'not found'], ['/missing/', 404, 'not found'],
      ['/%2e%2e%2fjs/site.js', 404, 'not found'], ['/%2e%2e%5cjs/site.js', 404, 'not found'],
      ['/%00', 404, 'not found'],
    ];
    // Windows may require developer mode/admin privileges for file symlinks.
    // The hosted Linux contract always exercises this negative control.
    if (process.platform !== 'win32') {
      await symlink(join(fixture, 'js/site.js'), join(dist, 'leak.js'));
      cases.push(['/leak.js', 404, 'not found']);
    }
    const running = await serve(dist);
    server = running.server;
    for (const [url, status, body] of cases) {
      const response = await fetch(running.base + url);
      assert.equal(response.status, status, 'dist server status: ' + url);
      assert.equal(await response.text(), body, 'dist server bytes: ' + url);
    }
    console.log(`Bible App dist-only HTTP server: ${cases.length}/${cases.length} controls PASS`);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await rm(fixture, { recursive: true, force: true });
  }
}

async function launchBrowser() {
  const explicit = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (ENGINE === 'chromium' && explicit && existsSync(explicit)) return browserType.launch({ executablePath: explicit });
  return browserType.launch();
}

async function mkdirFor(vp) {
  const dir = join(REPORTS, ENGINE, vp.id);
  await mkdir(dir, { recursive: true });
  return dir;
}
async function fullShot(page, vp, route, suffix = '') {
  const dir = await mkdirFor(vp);
  await page.screenshot({ path: join(dir, `${slug(route)}${suffix}.png`), fullPage: true, animations: 'disabled' });
}
async function elementShot(locator, vp, route, suffix) {
  const dir = await mkdirFor(vp);
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await locator.screenshot({ path: join(dir, `${slug(route)}-${suffix}.png`), animations: 'disabled' }).catch(() => {});
}

// The deep product contract is not a live analytics integration test. Isolate
// only the exact third-party script referenced by the Home build; keep all
// application-side errors, unknown destinations and same-origin assets visible.
const METRIKA_SCRIPT = 'https://mc.yandex.ru/metrika/tag.js?id=108353327';
const isOfflineMetrikaScript = (url) => url.href === METRIKA_SCRIPT;

const CRITICAL_RESOURCE_TYPES = new Set(['document', 'script', 'stylesheet', 'xhr', 'fetch']);

function isKnownTelemetryLoadError(message, source) {
  if (message !== 'Failed to load resource: net::ERR_FAILED') return false;
  try {
    const url = new URL(source);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      ['mc.yandex.ru', 'mc.yandex.com'].includes(url.hostname) && /^\/watch\/\d+$/.test(url.pathname);
  } catch { return false; }
}

function isCriticalSameOriginAsset(base, url, kind) {
  return CRITICAL_RESOURCE_TYPES.has(kind) && new URL(url).origin === new URL(base).origin;
}

const DIAGNOSTIC_CONTRACTS = ['runtime:pageerror', 'runtime:console-error', 'assets:same-origin'];

function diagnosticRoute(base, documentUrl) {
  try {
    const url = new URL(documentUrl);
    return url.origin === new URL(base).origin ? url.pathname : url.href;
  } catch { return '<unknown>'; }
}

function diagnosticRows(vp, base, events) {
  const groups = new Map();
  for (const route of Object.values(ROUTES)) {
    for (const contract of DIAGNOSTIC_CONTRACTS) groups.set(JSON.stringify([route, contract]), []);
  }
  for (const event of events) {
    const route = diagnosticRoute(base, event.documentUrl);
    const contract = Object.values(ROUTES).includes(route) ? event.contract : 'unmapped:' + event.contract;
    const key = JSON.stringify([route, contract]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(event);
  }
  return [...groups].map(([key, captured]) => {
    const [route, contract] = JSON.parse(key);
    const diagnostics = captured.map((event) => event.message);
    return { engine: ENGINE, viewport: vp.id, route, contract, ok: !captured.length,
      detail: diagnostics.join(' | '), diagnostics, events: captured };
  });
}

function attachDiagnosticCapture(context, base, state) {
  const requestOrigins = new WeakMap();
  const attached = new WeakSet();
  const record = (contract, message, documentUrl, sourceUrl, startedPhase = state.phase) => {
    state.events.push({ contract, message, documentUrl: documentUrl || '<unknown>',
      sourceUrl: sourceUrl || '', startedPhase, observedPhase: state.phase });
  };
  const pageUrl = (page) => page.url() || '<unknown>';
  const requestDocument = (request) => {
    if (request.isNavigationRequest()) return request.url();
    try { return request.frame().url() || '<unknown>'; } catch { return '<unknown>'; }
  };
  const requestOrigin = (request) => requestOrigins.get(request) ||
    { documentUrl: requestDocument(request), phase: state.phase };
  context.on('request', (request) => {
    requestOrigins.set(request, { documentUrl: requestDocument(request), phase: state.phase });
  });
  const assetFailure = (request, message) => {
    if (!isCriticalSameOriginAsset(base, request.url(), request.resourceType())) return;
    const origin = requestOrigin(request);
    record('assets:same-origin', message + ' ' + new URL(request.url()).pathname,
      origin.documentUrl, request.url(), origin.phase);
  };
  context.on('response', (response) => {
    if (response.status() >= 400) assetFailure(response.request(), String(response.status()));
  });
  context.on('requestfailed', (request) => {
    assetFailure(request, request.failure()?.errorText || '<missing failure detail>');
  });
  const attachPage = (page) => {
    if (attached.has(page)) return;
    attached.add(page);
    page.on('pageerror', (error) => record('runtime:pageerror', String(error), pageUrl(page), ''));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const message = m.text();
      const source = m.location().url;
      if (isKnownTelemetryLoadError(message, source)) {
        const url = new URL(source);
        console.log('Known external telemetry load failure: ' + url.origin + url.pathname);
        return;
      }
      record('runtime:console-error', message, pageUrl(page), source);
    });
  };
  context.on('page', attachPage);
  return attachPage;
}

async function setupContext(browser, vp, base) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height }, locale: 'ru-RU', reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  // Keep Telegram offline in CI, but fulfill a real document navigation.
  // HTTP 204 suppresses document creation and cannot witness a new tab.
  await context.route('https://t.me/**', (route) => route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><html lang="en"><title>Telegram navigation fixture</title><body>Offline navigation fixture</body></html>',
  }));
  const state = { events: [], phase: 'setup', metrikaFixtureHits: 0 };
  await context.route(isOfflineMetrikaScript, async (route) => {
    state.metrikaFixtureHits++;
    await route.fulfill({
      status: 200, contentType: 'application/javascript; charset=utf-8',
      body: 'globalThis.__gbBibleOfflineMetrika = true;',
    });
  });
  const attachPage = attachDiagnosticCapture(context, base, state);
  const page = await context.newPage();
  attachPage(page);
  return { context, page, state };
}

async function verifyDiagnosticCapture(browser, base) {
  const message = 'Failed to load resource: net::ERR_FAILED';
  const telemetry = 'https://mc.yandex.ru/watch/108353327';
  const fixtures = [
    [message, telemetry, true],
    [message, 'https://mc.yandex.com/watch/108353327?wmode=7', true],
    [message, base + '/js/site.js', false],
    [message, '', false],
    ['TypeError: ' + message, telemetry, false],
    [message, 'https://mc.yandex.ru.example.org/watch/108353327', false],
    [message, telemetry + 'evil', false],
  ];
  for (const [index, [text, source, expected]] of fixtures.entries()) {
    if (isKnownTelemetryLoadError(text, source) !== expected) {
      throw new Error('Bible App capture allowlist fixture failed: ' + (index + 1));
    }
  }
  const { context, page, state } = await setupContext(browser, VIEWPORTS[0], base);
  const probeUrl = base + '/__gb-bible-diagnostic-probe__';
  const goodUrl = base + '/__gb-bible-diagnostic-good__.js';
  const badUrl = base + '/__gb-bible-diagnostic-failed__.js';
  const mixed = 'TypeError: ' + message;
  try {
    await context.route(probeUrl, (route) => route.fulfill({
      status: 200, contentType: 'text/html',
      body: '<!doctype html><script src="' + goodUrl + '"></script><script src="' + badUrl +
        '"></script><script>console.error(' + JSON.stringify(mixed) + ')</script>',
    }));
    await context.route(goodUrl, (route) => route.fulfill({
      status: 200, contentType: 'application/javascript', body: 'globalThis.__gbCaptureGood = true;',
    }));
    await context.route(badUrl, (route) => route.abort('failed'));
    await Promise.all([
      page.waitForEvent('requestfailed', { predicate: (request) => request.url() === badUrl }),
      page.goto(probeUrl, { waitUntil: 'load' }),
    ]);
    if (!(await page.evaluate(() => globalThis.__gbCaptureGood === true))) {
      throw new Error('Bible App capture positive script control failed');
    }
    // Prove the exact vendor-script fixture actually executes in both engines.
    // Nearby hosts, paths and IDs must not match this route.
    for (const [url, expected] of [
      [METRIKA_SCRIPT, true],
      [METRIKA_SCRIPT.replace('108353327', '108353328'), false],
      [METRIKA_SCRIPT.replace('mc.yandex.ru', 'mc.yandex.ru.example.org'), false],
      [METRIKA_SCRIPT.replace('metrika/tag.js', 'watch/108353327'), false],
      [METRIKA_SCRIPT + '&extra=1', false],
      ['https://mdd.yandex.net/', false],
      [base + '/metrika/tag.js?id=108353327', false],
    ]) assert.equal(isOfflineMetrikaScript(new URL(url)), expected, 'Metrika fixture scope: ' + url);
    await page.evaluate((src) => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.onload = resolve;
      script.onerror = () => reject(new Error('offline Metrika fixture failed'));
      script.src = src;
      document.head.append(script);
    }), METRIKA_SCRIPT);
    assert.equal(state.metrikaFixtureHits, 1, 'Metrika exact script interception');
    assert.equal(await page.evaluate(() => globalThis.__gbBibleOfflineMetrika), true);
    console.log('Bible App offline Metrika script: 7/7 scope controls; exact script fulfilled and executed.');
    const assets = state.events.filter((event) => event.contract === 'assets:same-origin');
    if (assets.length !== 1 || !assets[0].message.endsWith(' /__gb-bible-diagnostic-failed__.js')) {
      throw new Error('Bible App same-origin request failure not isolated: ' + JSON.stringify(assets));
    }
    if (!state.events.some((event) => event.contract === 'runtime:console-error' && event.message === mixed)) {
      throw new Error('Bible App mixed application console error was discarded');
    }
    console.log('Bible App diagnostic capture: 7/7 allowlist controls PASS; real same-origin failed request and mixed console retained; successful script unaffected.');
    const late404 = base + '/__gb-bible-late-404__.js';
    const lateFailed = base + '/__gb-bible-late-failed__.js';
    const nextUrl = base + '/__gb-bible-next__';
    await context.route(late404, (route) => route.fulfill({ status: 404, body: 'missing' }));
    await context.route(lateFailed, (route) => route.abort('failed'));
    await context.route(nextUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Next</title>' }));
    await page.evaluate(({ late404, lateFailed }) => {
      const button = document.createElement('button');
      button.id = 'late-probe';
      button.textContent = 'Diagnostic probe';
      button.addEventListener('click', () => {
        for (const src of [late404, lateFailed]) {
          const script = document.createElement('script');
          script.src = src;
          document.head.append(script);
        }
        throw new Error('GB_BIBLE_LATE_PAGEERROR');
      });
      document.body.append(button);
    }, { late404, lateFailed });
    state.phase = 'fixture:after-click';
    await Promise.all([
      page.waitForEvent('pageerror', { predicate: (error) => String(error).includes('GB_BIBLE_LATE_PAGEERROR') }),
      page.waitForEvent('response', { predicate: (response) => response.url() === late404 && response.status() === 404 }),
      page.waitForEvent('requestfailed', { predicate: (request) => request.url() === lateFailed }),
      page.locator('#late-probe').click(),
    ]);
    await page.goto(nextUrl, { waitUntil: 'domcontentloaded' });
    const recorded = state.events.filter((event) => event.observedPhase === 'fixture:after-click');
    for (const [contract, token] of [
      ['runtime:pageerror', 'GB_BIBLE_LATE_PAGEERROR'],
      ['assets:same-origin', '404 /__gb-bible-late-404__.js'],
      ['assets:same-origin', '/__gb-bible-late-failed__.js'],
    ]) {
      if (!recorded.some((event) => event.contract === contract && event.message.includes(token) && event.documentUrl === probeUrl)) {
        throw new Error('Bible App late diagnostic lost or misattributed: ' + token);
      }
    }
    const rows = diagnosticRows(VIEWPORTS[0], base, state.events);
    const probeRows = rows.filter((row) => row.route === new URL(probeUrl).pathname && !row.ok);
    if (!probeRows.some((row) => row.contract === 'unmapped:runtime:pageerror') ||
        !probeRows.some((row) => row.contract === 'unmapped:assets:same-origin' && row.diagnostics.some((message) => message.includes(lateFailed.split('/').pop())))) {
      throw new Error('Bible App late diagnostics lost in final aggregation');
    }
    console.log('Bible App late diagnostic capture: pageerror, HTTP 404, failed request retained across navigation.');
  } finally { await context.close(); }
}

async function go(page, state, base, route, vp) {
  state.phase = 'navigate:' + route;
  const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(500);
  rec(vp, route, 'document:status', response?.status() === 200, response?.status() ?? 'no response');
}

async function generic(page, state, route, vp) {
  const facts = await page.evaluate(() => {
    const root = document.scrollingElement || document.documentElement;
    const h1 = [...document.querySelectorAll('h1')].find((n) => {
      const r = n.getBoundingClientRect(), s = getComputedStyle(n);
      return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
    });
    return { overflow: Math.max(0, root.scrollWidth - root.clientWidth), title: document.title.trim(), h1: h1?.textContent?.trim() || '' };
  });
  state.phase = 'interact:' + route;
  rec(vp, route, 'layout:no-horizontal-overflow', facts.overflow <= 1, `${facts.overflow}px`);
  rec(vp, route, 'document:title', facts.title.length >= 4, facts.title);
  rec(vp, route, 'document:h1', Boolean(facts.h1), facts.h1 || 'no visible h1');
}

async function targetFacts(locator) {
  return locator.evaluate((node) => {
    const r = node.getBoundingClientRect(), s = getComputedStyle(node);
    return {
      href: node.getAttribute('href') || '', target: node.getAttribute('target') || '',
      rel: (node.getAttribute('rel') || '').split(/\s+/).filter(Boolean),
      visible: r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity || 1) > .05,
      rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
      viewport: { width: innerWidth, height: innerHeight },
    };
  });
}

async function verifyLaunch(page, selector, expected, vp, route, name) {
  const loc = page.locator(selector).first();
  if (!(await loc.count())) { rec(vp, route, `${name}:exists`, false, selector); return; }
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const f = await targetFacts(loc);
  rec(vp, route, `${name}:visible`, f.visible, JSON.stringify(f.rect));
  rec(vp, route, `${name}:href`, f.href === expected, f.href);
  rec(vp, route, `${name}:target-blank`, f.target === '_blank', f.target);
  rec(vp, route, `${name}:noopener`, f.rel.includes('noopener'), f.rel.join(' '));
  rec(vp, route, `${name}:noreferrer`, f.rel.includes('noreferrer'), f.rel.join(' '));
  rec(vp, route, `${name}:touch-target`, f.rect.height >= 44, `${f.rect.width}×${f.rect.height}`);
  rec(vp, route, `${name}:inside-viewport`, f.rect.left >= -2 && f.rect.right <= f.viewport.width + 2, JSON.stringify(f.rect));

  await loc.focus();
  const focus = await loc.evaluate((node) => {
    const s = getComputedStyle(node); return { active: document.activeElement === node, outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, boxShadow: s.boxShadow };
  });
  const outlinePx = Number.parseFloat(focus.outlineWidth) || 0;
  rec(vp, route, `${name}:focusable`, focus.active, JSON.stringify(focus));
  rec(vp, route, `${name}:visible-focus`, (focus.outlineStyle !== 'none' && outlinePx >= 2) || (focus.boxShadow && focus.boxShadow !== 'none'), JSON.stringify(focus));

  // Real click contract, but outbound response is intercepted locally above.
  const popupPromise = page.waitForEvent('popup', { timeout: 5000 }).catch(() => null);
  await loc.click({ timeout: 5000 }).catch((e) => rec(vp, route, `${name}:click`, false, e.message));
  const popup = await popupPromise;
  rec(vp, route, `${name}:popup`, Boolean(popup), popup?.url() || 'no popup');
  if (popup) {
    await popup.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
  }
  rec(vp, route, `${name}:popup-url`, popup?.url() === expected, popup?.url() || 'no popup');
  await popup?.close().catch(() => {});
}

// A document visit must let its actual glossary initialization settle before
// the harness immediately leaves it. A fast Back is not a network-health test.
// Do not waive cancellations or errors: failed readiness and captured requests
// remain actionable. Only documents with the existing loader and a prose root
// have this readiness obligation.
async function settleVisitedGlossary(page, timeout = 10000) {
  await page.waitForLoadState('load', { timeout });
  const expected = await page.evaluate(() => {
    const paths = [...document.scripts].map((script) => {
      try { return new URL(script.src, location.href).pathname; } catch { return ''; }
    });
    return Boolean(document.querySelector('article,main[data-pagefind-body]') &&
      (paths.includes('/js/glossary.js') ||
       (paths.includes('/js/site.js') && document.querySelector('article'))));
  });
  if (!expected) return;
  await page.waitForFunction(() => {
    const r = window.__gbGlossaryRuntime;
    return Boolean(r?.dict && r.policy && r.aliasToCanonical && r.regex);
  }, undefined, { timeout });
}

// Exercise the production Home loader with controlled response completion,
// not a mocked glossary runtime. A broken response must still fail closed.
async function verifyVisitedGlossary(browser, base) {
  for (const broken of [false, true]) {
    const { context, page, state } = await setupContext(browser, VIEWPORTS[0], base);
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    const jobs = [];
    try {
      await context.route((url) => url.origin === base &&
        ['/data/glossary.json', '/data/glossary-policy.json'].includes(url.pathname), (route) => {
        const job = (async () => {
          await pending;
          if (broken && new URL(route.request().url()).pathname === '/data/glossary.json') {
            await route.fulfill({ status: 404, body: 'missing glossary fixture' });
          } else {
            await route.fulfill({ response: await route.fetch() });
          }
        })();
        jobs.push(job);
        return job;
      });
      await page.goto(base + ROUTES.app, { waitUntil: 'load' });
      await Promise.all([
        ...['/data/glossary.json', '/data/glossary-policy.json'].map((path) =>
          page.waitForRequest((request) => request.url() === base + path)),
        page.locator('.app-brand[href="/"]').click(),
      ]);
      await page.waitForLoadState('load');
      assert.equal(await page.evaluate(() => Boolean(window.__gbGlossaryRuntime?.dict)), false,
        'glossary fixture must hold the actual dictionary request');
      // Both requests have started and are held at the transport boundary.
      // Observe the bounded readiness result after releasing actual responses.
      const readiness = settleVisitedGlossary(page, broken ? 2000 : 10000);
      release();
      await Promise.all(jobs);
      if (broken) {
        await assert.rejects(readiness, { name: 'TimeoutError' });
        assert(state.events.some((event) => event.contract === 'assets:same-origin' &&
          event.message === '404 /data/glossary.json'), 'broken dictionary diagnostic missing');
      } else {
        await readiness;
        assert.equal(await page.evaluate(() => Boolean(window.__gbGlossaryRuntime?.dict)), true);
        await page.goBack({ waitUntil: 'domcontentloaded' });
        assert.equal(state.events.filter((event) => event.contract === 'assets:same-origin').length, 0,
          'completed glossary requests must not be cancelled on Back');
      }
    } finally {
      release();
      await Promise.allSettled(jobs);
      await context.close();
    }
  }
  console.log('Bible App visited glossary: actual delayed data completes before Back; 404 fails readiness and remains captured.');
}

async function clickInternal(page, base, selector, expectedRoute, vp, source, name) {
  const loc = page.locator(selector).first();
  const visible = (await loc.count()) > 0 && await loc.isVisible().catch(() => false);
  rec(vp, source, `${name}:visible`, visible, selector);
  if (!visible) return;
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  await loc.click({ timeout: 5000 }).catch((e) => rec(vp, source, `${name}:click`, false, e.message));
  await page.waitForURL((u) => u.origin === new URL(base).origin && u.pathname === expectedRoute, { timeout: 8000 }).catch(() => {});
  rec(vp, source, `${name}:route`, new URL(page.url()).pathname === expectedRoute, page.url());
  if (new URL(page.url()).pathname === expectedRoute) await settleVisitedGlossary(page);
  await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForTimeout(300);
}

async function auditHome(page, state, base, vp) {
  const route = ROUTES.home;
  await go(page, state, base, route, vp); await generic(page, state, route, vp);
  if (vp.mobile) {
    const trigger = page.locator('#hMobileMenuBtn');
    rec(vp, route, 'home:mobile-menu-trigger', (await trigger.count()) > 0 && await trigger.isVisible().catch(() => false));
    await trigger.click({ timeout: 5000 }).catch((e) => rec(vp, route, 'home:mobile-menu-click', false, e.message));
    await page.waitForTimeout(450);
    const menuState = await page.locator('#hMobileNav').evaluate((node) => ({
      ariaHidden: node.getAttribute('aria-hidden'), open: node.classList.contains('open'), inert: node.hasAttribute('inert'),
      rect: node.getBoundingClientRect().toJSON(),
    })).catch(() => null);
    const expanded = await trigger.getAttribute('aria-expanded').catch(() => null);
    rec(vp, route, 'home:mobile-menu-open', expanded === 'true' && Boolean(menuState?.open), JSON.stringify({ expanded, ...menuState }));
    await fullShot(page, vp, route, '-menu-open');
  }
  const selector = vp.mobile ? '.h-mobile-nav__primary a[href="/app/"]' : '.h-nav-links a[href="/app/"]';
  const link = page.locator(selector).first();
  const visible = (await link.count()) > 0 && await link.isVisible().catch(() => false);
  rec(vp, route, 'home:app-entry-visible', visible, selector);
  if (visible) {
    await settleVisitedGlossary(page);
    const r = await link.boundingBox();
    const minHeight = vp.mobile ? 44 : 24;
    rec(vp, route, 'home:app-entry-target-height', Boolean(r && r.height >= minHeight), r ? `${r.width}×${r.height}; minimum=${minHeight}` : 'no rect');
    await elementShot(link, vp, route, 'app-entry');
    await link.click({ timeout: 5000 }).catch(() => {});
    await page.waitForURL((u) => u.origin === new URL(base).origin && u.pathname === ROUTES.app, { timeout: 8000 }).catch(() => {});
    rec(vp, route, 'home:app-entry-route', new URL(page.url()).pathname === ROUTES.app, page.url());
  }
  if (new URL(page.url()).pathname !== ROUTES.home) await page.goto(base + route, { waitUntil: 'domcontentloaded' });
  await settleVisitedGlossary(page);
  await fullShot(page, vp, route);
}

async function auditApp(page, state, base, vp) {
  const route = ROUTES.app;
  await go(page, state, base, route, vp); await generic(page, state, route, vp);
  const stage = page.locator('.app-stage');
  rec(vp, route, 'app:preview-visible', (await stage.count()) > 0 && await stage.isVisible().catch(() => false));
  rec(vp, route, 'app:preview-three-modes', await page.locator('.app-mode-row .app-mode').count() === 3, String(await page.locator('.app-mode-row .app-mode').count()));
  await fullShot(page, vp, route);
  if (await stage.count()) await elementShot(stage, vp, route, 'product-preview');
  const bridge = page.locator('.app-bridge'); if (await bridge.count()) await elementShot(bridge, vp, route, 'study-bridge');

  await verifyLaunch(page, '.app-hero .app-primary', TELEGRAM.home, vp, route, 'app:hero-launch');
  await verifyLaunch(page, `.app-study-card a[href="${TELEGRAM.ch3}"]`, TELEGRAM.ch3, vp, route, 'app:chapter3-launch');
  await verifyLaunch(page, `.app-study-card a[href="${TELEGRAM.ch4}"]`, TELEGRAM.ch4, vp, route, 'app:chapter4-launch');
  await clickInternal(page, base, '.app-brand[href="/"]', ROUTES.home, vp, route, 'app:brand-home');
  await clickInternal(page, base, `.app-study-card a[href="${ROUTES.ch3}"]`, ROUTES.ch3, vp, route, 'app:chapter3-research');
  await clickInternal(page, base, `.app-study-card a[href="${ROUTES.ch4}"]`, ROUTES.ch4, vp, route, 'app:chapter4-research');
}

async function auditChapter(page, state, base, vp, chapter) {
  const route = chapter === 3 ? ROUTES.ch3 : ROUTES.ch4;
  const launch = chapter === 3 ? TELEGRAM.ch3 : TELEGRAM.ch4;
  const expectedParam = chapter === 3 ? 'v1_site_ch3__chapter3' : 'v1_site_ch4__chapter4';
  await go(page, state, base, route, vp); await generic(page, state, route, vp);
  const ctas = page.locator(`.genesis6-app-cta[data-bible-app-chapter="${chapter}"]`);
  const count = await ctas.count();
  rec(vp, route, 'chapter:cta-count', count === 2, String(count));
  rec(vp, route, 'chapter:compact-after-header', await page.locator(`.article-header + .genesis6-app-cta[data-bible-app-chapter="${chapter}"][data-bible-app-variant="compact"]`).count() === 1);
  rec(vp, route, 'chapter:full-after-prose', await page.locator(`.genesis6-prose + .genesis6-app-cta[data-bible-app-chapter="${chapter}"][data-bible-app-variant="full"]`).count() === 1);

  const aside = ctas.first();
  const visible = count > 0 && await aside.isVisible().catch(() => false);
  rec(vp, route, 'chapter:cta-visible', visible, `chapter=${chapter}`);
  rec(vp, route, 'chapter:first-variant-compact', await aside.getAttribute('data-bible-app-variant') === 'compact', await aside.getAttribute('data-bible-app-variant') || '<missing>');
  if (visible) {
    await aside.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    const start = await aside.getAttribute('data-bible-app-start-param');
    rec(vp, route, 'chapter:start-param', start === expectedParam, start || '<missing>');
    const flow = (await aside.locator('.genesis6-app-cta__flow').innerText().catch(() => '')).toLocaleLowerCase('ru-RU');
    rec(vp, route, 'chapter:study-flow-copy', /статья[\s\S]*проверка[\s\S]*возврат к тексту/i.test(flow), flow);
    await elementShot(aside, vp, route, `chapter-${chapter}-cta`);
    await page.screenshot({ path: join(await mkdirFor(vp), `${slug(route)}-chapter-${chapter}-cta-viewport.png`), animations: 'disabled' });
  }
  await verifyLaunch(page, '[data-bible-app-launch]', launch, vp, route, 'chapter:launch');
}

async function runViewport(browser, base, vp) {
  const { context, page, state } = await setupContext(browser, vp, base);
  const tasks = [
    () => auditHome(page, state, base, vp),
    () => auditApp(page, state, base, vp),
    () => auditChapter(page, state, base, vp, 3),
    () => auditChapter(page, state, base, vp, 4),
  ];
  for (const task of tasks) {
    try { await task(); }
    catch (e) { rec(vp, page.url() || '<unknown>', 'audit:uncaught', false, e?.stack || e); }
  }
  state.phase = 'close-context';
  await context.close();
  results.push(...diagnosticRows(vp, base, state.events));
  console.log(`Bible App ${vp.id}: offline Metrika script hits=${state.metrikaFixtureHits}`);
}

if (!existsSync(DIST)) throw new Error('dist/ missing; build production-like dist first');
await verifyDistServer();
await mkdir(REPORTS, { recursive: true });
const { server, base } = await serve();
let browser;
try {
  browser = await launchBrowser();
  await verifyDiagnosticCapture(browser, base);
  await verifyVisitedGlossary(browser, base);
  for (const vp of VIEWPORTS) await runViewport(browser, base, vp);
} finally {
  await browser?.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}

const failures = results.filter((r) => !r.ok);
const passed = results.length - failures.length;
const producerExit = failures.length ? 42 : 0;
const summary = { schemaVersion: 3, identity, completed: true, producerExit, generatedAt: new Date().toISOString(), engine: ENGINE, routes: Object.values(ROUTES), viewports: VIEWPORTS, contracts: results.length, passed, failed: failures.length, failures, results };
await writeFile(join(REPORTS, `bible-app-browser-${ENGINE}.md`), [
  `# Bible App deep browser contract — ${ENGINE}`, '',
  `- Contracts: **${passed}/${results.length} PASS**`, `- Failures: **${failures.length}**`, '',
  ...(failures.length ? ['## Failures', '', ...failures.map((r) => `- \`${r.viewport}\` · \`${r.route}\` · **${r.contract}** — ${r.detail || 'failed'}`)] : ['✅ Deep navigation, launch, focus and screenshot contract passed.']), '',
].join('\n'));
for (const f of failures) console.error(`FAIL [${f.viewport}] ${f.route} ${f.contract} :: ${f.detail}`);
console.log(`BIBLE APP BROWSER ${ENGINE.toUpperCase()}: ${passed}/${results.length} PASS`);
const finalPath = join(REPORTS, `bible-app-browser-${ENGINE}.json`);
const temporaryPath = `${finalPath}.${process.pid}.tmp`;
await writeFile(temporaryPath, `${JSON.stringify(summary, null, 2)}\n`, { flag: 'wx' });
await rename(temporaryPath, finalPath);
process.exitCode = producerExit;