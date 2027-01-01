#!/usr/bin/env node
/*
 * dist-smoke-audit.js — local smoke test for build-time strangler dist.
 *
 * It builds dist via `npm run strangler:build`, serves dist from a local static
 * server, and checks representative URLs for status/canonical/H1/overflow/pageerrors.
 * This is intentionally not a production deploy switch.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.DIST_SMOKE_PORT || 8146);
const LOCAL = `http://127.0.0.1:${PORT}`;
// Resolve the document and its absolute first-party assets to the same origin.
// Only the test's loopback server supplies bytes, including on the 404 page.
const BASE = 'https://gospod-bog.ru';
const WRITE_SHOTS = process.argv.includes('--write-shots');
const NO_BUILD = process.argv.includes('--no-build');
const PRODUCTION_LIKE = process.argv.includes('--production-like') || process.argv.includes('--forbid-dev');

const BASE_ROUTES = [
  { path: '/', kind: 'legacy', canonical: 'https://gospod-bog.ru/', h1: 'Господь Бог — Сила Моя' },
  { path: '/about/', kind: 'astro', canonical: 'https://gospod-bog.ru/about/', h1: 'Фёдор Милованов', forbidText: /Astro scaffold|production switch|Технический прототип/i },
  { path: '/', kind: 'astro', canonical: 'https://gospod-bog.ru/', h1: 'Господь Бог — Сила Моя' },
  { path: '/articles/', kind: 'legacy', canonical: 'https://gospod-bog.ru/articles/' },
  { path: '/articles/kod-da-vinchi/', kind: 'legacy', canonical: 'https://gospod-bog.ru/articles/kod-da-vinchi/' },
  { path: '/baptisty-rossii/', kind: 'astro', canonical: 'https://gospod-bog.ru/baptisty-rossii/', h1: 'Баптисты России' },
  { path: '/baptisty-rossii/noch-na-kure/', kind: 'astro', canonical: 'https://gospod-bog.ru/baptisty-rossii/noch-na-kure/', h1: 'Воронин и ночь на Куре' },
  { path: '/karty/', kind: 'legacy', canonical: 'https://gospod-bog.ru/karty/' },
  { path: '/karty/avraam/', kind: 'legacy-map', canonical: 'https://gospod-bog.ru/karty/avraam/' },
  { path: '/konfessii/', kind: 'legacy', canonical: 'https://gospod-bog.ru/konfessii/' },
  { path: '/konfessii/russkij-baptizm/', kind: 'iframe-app-wrapper', canonical: 'https://gospod-bog.ru/konfessii/russkij-baptizm/' },
  { path: '/map/', kind: 'legacy-map', canonical: 'https://gospod-bog.ru/map/' },
  { path: '/rodosloviye/', kind: 'astro-interactive', canonical: 'https://gospod-bog.ru/rodosloviye/', h1: 'От Адама до Христа' },
  { path: '/404.html', kind: 'system', canonical: 'https://gospod-bog.ru/404.html', allowNoindex: true },
  { path: '/dev/astro-test/', kind: 'astro-dev', canonical: 'https://gospod-bog.ru/dev/astro-test/', mustNoindex: true, h1: 'Astro test', buildOnly: true },
];
const ROUTES = PRODUCTION_LIKE ? BASE_ROUTES.filter(route => !route.buildOnly) : BASE_ROUTES;

function run(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (res.status !== 0) process.exit(res.status || 1);
}
function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf'
  }[ext] || 'application/octet-stream';
}
function createServer() {
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    const file = path.normalize(path.join(DIST, urlPath.replace(/^\//, '')));
    if (!file.startsWith(DIST)) { res.writeHead(403); res.end('Forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
      res.writeHead(200, { 'content-type': contentType(file) });
      res.end(data);
    });
  });
  return new Promise(resolve => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}
// Smoke visits never grant analytics consent. A provider request is a product
// error even when it would be a valid fixture in the explicit opt-in suite.
// Route before navigation so the result cannot depend on provider availability.
function smokeBoundary({ DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER: counter, metrikaTagPattern, metrikaPixelPattern }) {
  const tag = metrikaTagPattern(counter);
  const pixel = metrikaPixelPattern(counter);
  return raw => {
    const url = new URL(raw);
    if (url.origin === BASE) return null;
    if (tag.test(raw) && url.pathname === '/metrika/tag.js' &&
        url.searchParams.get('id') === String(counter) &&
        [...url.searchParams.keys()].filter(key => key.toLowerCase() === 'id').length === 1) {
      return 'Metrika tag before consent';
    }
    if (pixel.test(raw) && url.pathname === '/watch/' + counter) return 'Metrika pixel before consent';
    return 'unexpected external request';
  };
}

async function isolateSmoke(context, classify, report) {
  // HTTP routing cannot intercept a WebSocket handshake.
  await context.routeWebSocket('**/*', socket => {
    const url = new URL(socket.url());
    report('unexpected WebSocket: ' + url.origin + url.pathname);
    return socket.close();
  });
  const pending = new Set();
  async function handle(route) {
    const raw = route.request().url();
    const problem = classify(raw);
    const url = new URL(raw);
    if (problem) {
      report(problem + ': ' + url.origin + url.pathname);
      return route.abort('blockedbyclient');
    }
    // Never resolve an arbitrary path as a URL and never follow a redirect
    // out of the stub. An accidental mutation is not a static asset request.
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD') {
      report('unexpected ' + method + ': ' + url.pathname);
      return route.abort('blockedbyclient');
    }
    // The local read must outlive a navigation or browser context teardown.
    // An APIResponse owned by the context can no longer be disposed after close.
    const response = await fetch(LOCAL + url.pathname + url.search, {
      method, redirect: 'manual', signal: AbortSignal.timeout(15000),
    });
    const body = Buffer.from(await response.arrayBuffer());
    if (!response.ok) {
      report('HTTP ' + response.status + ': ' + url.pathname);
      return route.abort('failed');
    }
    await route.fulfill({ status: response.status, contentType: response.headers.get('content-type'), body });
  }
  await context.route('**/*', async route => {
    const task = handle(route).catch(async error => {
      const url = new URL(route.request().url());
      report('local response failed: ' + url.pathname + ' ' + error.message.split('\n')[0]);
      await route.abort('failed').catch(() => {});
    });
    pending.add(task);
    try { await task; } finally { pending.delete(task); }
  });
  return async () => {
    while (pending.size) await Promise.all(pending);
  };
}

function captureDiagnostics(page) {
  const errors = [];
  page.on('pageerror', error => errors.push('pageerror: ' + String(error.message || error)));
  page.on('requestfailed', request => {
    const errorText = request.failure()?.errorText || 'unknown network error';
    errors.push('resource request failed: ' + request.url().split('?')[0] + ' (' + errorText + ')');
  });
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 180));
  });
  return () => ({ errors });
}

function verifyBoundary(classify, fixture) {
  const current = fixture.DEFAULT_CURRENT_YANDEX_METRIKA_COUNTER;
  const retired = fixture.DEFAULT_RETIRED_YANDEX_METRIKA_COUNTER;
  const tag = fixture.canonicalTagUrl(current);
  const pixel = fixture.canonicalPixelUrl(current, 'com');
  const external = 'unexpected external request';
  const cases = [
    [BASE + '/js/site.js', null],
    [tag, 'Metrika tag before consent'],
    [pixel + '?page-url=test', 'Metrika pixel before consent'],
    [fixture.canonicalTagUrl(retired), external],
    [fixture.canonicalPixelUrl(retired), external],
    [tag + '&id=' + retired, external],
    [tag.replace('?id=', '?ID=') + '&id=' + retired, external],
    [tag + '&Id=' + retired, external],
    [tag + '&%49D=' + current, external],
    [tag.replace('https:', 'http:'), external],
    [tag.replace('.ru/', '.ru.example.org/'), external],
    [tag.replace('.ru/', '.ru:8443/'), external],
    [tag.replace('mc.', 'user@mc.'), external],
    [pixel + '0', external],
    [pixel + '/other', external],
    [tag.replace('tag.js', 'TAG.js'), external],
  ];
  for (const [url, expected] of cases) {
    if (classify(url) !== expected) throw new Error('Dist smoke boundary mismatch: ' + url);
  }
  console.log('Dist smoke request boundary: ' + cases.length + '/' + cases.length + ' controls PASS');
}

function verifyDiagnosticCapture() {
  const tracker = 'https://mc.yandex.ru/metrika/tag.js?id=108353327'; // Retired, including connection failures.
  const load404 = 'Failed to load resource: the server responded with a status of 404 (Not Found)';
  const closed = 'Failed to load resource: net::ERR_CONNECTION_CLOSED';
  const csp = "Framing 'https://gospod-bog.ru/' violates the following Content Security Policy directive";
  const consoleEvent = (text, source, type = 'error') => ({ type: () => type, text: () => text, location: () => ({ url: source }) });
  const request = (url, errorText = 'net::ERR_CONNECTION_CLOSED') => ({ url: () => url, failure: () => ({ errorText }) });
  const fixtures = [
    { events: [['pageerror', new Error('TypeError: favicon controller is undefined')]], errors: 1 },
    { events: [['pageerror', new Error(csp)]], errors: 1 },
    { events: [['console', consoleEvent('TypeError: favicon controller is undefined', BASE + '/js/site.js')]], errors: 1 },
    { events: [['console', consoleEvent(load404, BASE + '/favicon.ico')]], errors: 1 },
    { events: [['console', consoleEvent(load404, BASE + '/js/favicon-controller.js')]], errors: 1 },
    { events: [['console', consoleEvent(load404, '')]], errors: 1 },
    { events: [['console', consoleEvent(csp, BASE)]], errors: 1 },
    { events: [['console', consoleEvent(csp.replace('Framing', 'Loading the script'), BASE)]], errors: 1 },
    { events: [['requestfailed', request(tracker)], ['console', consoleEvent(closed, tracker)]], errors: 2 },
    { events: [['requestfailed', request(tracker)], ['console', consoleEvent(closed, '')]], errors: 2 },
    { events: [['requestfailed', request(tracker)], ['console', consoleEvent(closed, BASE + '/js/site.js')]], errors: 2 },
    { events: [['requestfailed', request(BASE + '/js/site.js')]], errors: 1 },
    { events: [['requestfailed', request('https://mc.yandex.ru.example.org/metrika/tag.js?id=108353327')]], errors: 1 },
    { events: [['requestfailed', request(tracker)], ['pageerror', new Error(closed)], ['console', consoleEvent(closed, tracker)]], errors: 3 },
    { events: [['console', consoleEvent('favicon warning', BASE, 'warning')]], errors: 0 },
  ];
  for (const [index, fixture] of fixtures.entries()) {
    const handlers = new Map();
    const finish = captureDiagnostics({ on: (kind, handler) => handlers.set(kind, handler) });
    for (const [kind, event] of fixture.events) handlers.get(kind)(event);
    const actual = finish();
    if (actual.errors.length !== fixture.errors) {
      throw new Error('Dist smoke diagnostic capture fixture failed: ' + (index + 1) + ' ' + JSON.stringify(actual));
    }
  }
  console.log('Dist smoke diagnostic capture: ' + fixtures.length + '/' + fixtures.length + ' controls PASS');
}
verifyDiagnosticCapture();
function safeName(routePath) {
  return routePath === '/' ? 'root' : routePath.replace(/^\//, '').replace(/\/$/, '').replace(/[^a-z0-9_-]+/gi, '-');
}
async function inspect(page, route, viewportName) {
  const response = await page.goto(BASE + route.path, { waitUntil: 'load', timeout: 45000 });
  await page.waitForTimeout(route.kind.includes('map') ? 900 : 350);
  const data = await page.evaluate(() => ({
    title: document.title,
    canonical: document.querySelector('link[rel="canonical"]')?.href || '',
    robots: document.querySelector('meta[name="robots"]')?.content || '',
    h1: [...document.querySelectorAll('h1')].map(h => h.innerText.trim()).filter(Boolean),
    text: document.body.innerText || '',
    overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    iframeCount: document.querySelectorAll('iframe').length,
    canvasCount: document.querySelectorAll('canvas').length,
  }));
  if (WRITE_SHOTS) {
    fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
    await page.screenshot({ path: path.join(ROOT, 'reports', `dist-${viewportName}-${safeName(route.path)}.png`), fullPage: false });
  }
  return {
    status: response ? response.status() : 0,
    ...data,
  };
}

async function visit(page, route, viewport, drain) {
  const finish = captureDiagnostics(page);
  let result;
  try {
    result = await inspect(page, route, viewport);
  } catch (error) {
    // Preserve events observed before goto/evaluate failed. Without a DOM
    // snapshot we cannot make any claims about the canonical, H1 or layout.
    result = { failure: error.message || String(error) };
  } finally {
    await drain();
  }
  return { ...finish(), ...result };
}

async function verifyInterruptedVisit() {
  const handlers = new Map();
  const page = {
    on: (name, handler) => handlers.set(name, handler),
    goto: async () => {
      handlers.get('pageerror')(new Error('early exception'));
      handlers.get('requestfailed')({ url: () => BASE + '/app.js', failure: () => ({ errorText: 'aborted' }) });
      throw new Error('interrupted');
    },
  };
  let drained = false;
  const r = await visit(page, ROUTES[0], 'test', async () => { drained = true; });
  if (!drained || r.failure !== 'interrupted' || r.errors.length !== 2 ||
      !r.errors[0].includes('early exception') || !r.errors[1].includes('/app.js') || 'canonical' in r) {
    throw new Error('Dist smoke lost evidence from interrupted visit');
  }
  console.log('Dist smoke interrupted visit: PASS');
}

(async () => {
  if (!NO_BUILD) {
    console.log(`▶ Building ${PRODUCTION_LIKE ? 'production-like ' : ''}strangler dist…`);
    run('npm', ['run', PRODUCTION_LIKE ? 'strangler:build:production-like' : 'strangler:build']);
  }
  if (!fs.existsSync(DIST)) {
    console.error('❌ dist/ does not exist. Run npm run strangler:build first.');
    process.exit(1);
  }
  if (PRODUCTION_LIKE && fs.existsSync(path.join(DIST, 'dev/astro-test/index.html'))) {
    console.error('❌ production-like dist smoke found build-only route: /dev/astro-test/');
    process.exit(1);
  }
  const fixture = await import('./lib/metrika-fixture-core.mjs');
  const classify = smokeBoundary(fixture);
  verifyBoundary(classify, fixture);
  await verifyInterruptedVisit();
  let chromium;
  try { ({ chromium } = require('playwright')); }
  catch (error) { console.error('❌ Playwright import failed; dist smoke cannot run.', error); process.exit(1); }

  const server = await createServer();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const viewports = [
    { name: 'desktop', options: { viewport: { width: 1366, height: 900 } } },
    { name: 'mobile', options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ];
  const problems = [];
  try {
    for (const vp of viewports) {
      // Fresh context, no stored consent. A service worker must not be able to
      // answer a request ahead of the test route. Offline behavior has its own suite.
      const context = await browser.newContext({ ...vp.options, serviceWorkers: 'block' });
      let label = `[${vp.name}]`;
      const drain = await isolateSmoke(context, classify, problem => problems.push(`${label} ${problem}`));
      for (const route of ROUTES) {
        const before = problems.length;
        const page = await context.newPage();
        label = `[${vp.name}] ${route.path}`;
        const r = await visit(page, route, vp.name, drain);
        await page.close();
        await drain();
        if (r.failure) {
          problems.push(`${label}: inspection failed: ${r.failure}`);
        } else {
          if (r.status !== 200) problems.push(`${label}: status ${r.status}`);
          if (route.canonical && r.canonical !== route.canonical) problems.push(`${label}: canonical ${JSON.stringify(r.canonical)} != ${route.canonical}`);
          if (route.h1 && !r.h1.includes(route.h1)) problems.push(`${label}: expected h1 ${JSON.stringify(route.h1)}, got ${JSON.stringify(r.h1)}`);
          if (r.overflow !== 0) problems.push(`${label}: horizontal overflow ${r.overflow}`);
          if (route.forbidText && route.forbidText.test(r.text)) problems.push(`${label}: forbidden technical text present`);
          if (route.mustNoindex && !/\bnoindex\b/i.test(r.robots)) problems.push(`${label}: expected noindex robots, got ${JSON.stringify(r.robots)}`);
          if (!route.allowNoindex && !route.mustNoindex && /\bnoindex\b/i.test(r.robots)) problems.push(`${label}: unexpected noindex`);
          if (route.kind === 'iframe-app-wrapper' && r.iframeCount < 1) problems.push(`${label}: iframe missing`);
        }
        if (r.errors.length) problems.push(`${label}: page/console errors: ${r.errors.join(' | ')}`);
        if (problems.length === before) {
          console.log(`✔ ${label} status=${r.status} h1=${r.h1[0] || '-'} overflow=${r.overflow}`);
        } else {
          console.error(`✘ ${label} ${problems.slice(before).join(' | ')}`);
        }
      }
      await context.unrouteAll({ behavior: 'wait' });
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log('');
  if (problems.length) {
    console.error(`❌ dist smoke failed: ${problems.length} issue(s)`);
    problems.slice(0, 40).forEach(p => console.error('  - ' + p));
    if (problems.length > 40) console.error(`  …and ${problems.length - 40} more`);
    process.exit(1);
  }
  console.log(`✅ dist smoke passed — representative ${PRODUCTION_LIKE ? 'production-like ' : ''}strangler output is healthy`);
})().catch(e => { console.error(e); process.exit(1); });
