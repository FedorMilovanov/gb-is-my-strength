#!/usr/bin/env node
'use strict';

// Synthetic, disposable-origin Service Worker release-transition lab. It serves
// the current main sw.js source (plus a one-token prior-generation transform),
// never touches a real site/profile, and reports observed failures rather than
// silently rewriting the worker under test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const currentVersion = source.match(/const CACHE_VERSION = '([^']+)'/)?.[1];
assert(currentVersion, 'current sw.js CACHE_VERSION must be parseable');
const oldVersion = currentVersion.replace(/v(\d+)/, (_, n) => `v${Math.max(1, Number(n) - 1)}`);
const OLD_ASSET = '/js/site.js?v=old00001';
const NEW_ASSET = source.match(/["'](\/js\/site\.js\?v=[a-f0-9]+)["']/)?.[1];
assert(NEW_ASSET, 'current sw.js must precache a revisioned site.js URL');
const oldWorker = source
  .replace(`const CACHE_VERSION = '${currentVersion}'`, `const CACHE_VERSION = '${oldVersion}'`)
  .replace(NEW_ASSET, OLD_ASSET);
let servedWorker = 'old';
let networkOffline = false;
let failInstallPath = '';
let forcedStatus = 0;
let hits = [];

function html(generation, route, assetGeneration = generation) {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${generation} ${route}</title></head><body>
    <main><h1>${generation} ${route}</h1><p id="generation">${generation}</p><a href="/articles/next/">Следующая статья</a></main>
    <script>window.htmlGeneration=${JSON.stringify(generation)};localStorage.setItem('gb-reader-notes-v1',localStorage.getItem('gb-reader-notes-v1')||'[{"id":"synthetic","text":"Синтетическая заметка"}]');</script>
    <script src="${assetGeneration === 'old' ? OLD_ASSET : NEW_ASSET}"></script>
  </body></html>`;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  hits.push({ path: url.pathname, search: url.search, method: req.method });
  if (url.pathname === '/sw.js') {
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    res.end(servedWorker === 'old' ? oldWorker : source); return;
  }
  if (networkOffline && (url.pathname.startsWith('/js/site.js') || url.pathname.startsWith('/articles/'))) {
    req.socket.destroy(); return;
  }
  if (failInstallPath && url.pathname === failInstallPath) {
    res.writeHead(503, { 'cache-control': 'no-store' }).end('synthetic install failure'); return;
  }
  if (forcedStatus && url.pathname === '/js/site.js') {
    res.writeHead(forcedStatus, { 'cache-control': 'no-store' }).end(`synthetic HTTP ${forcedStatus}`); return;
  }
  if (url.pathname === '/js/site.js') {
    const generation = url.searchParams.get('v') === 'old00001' ? 'old' : 'new';
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(`window.assetGeneration=${JSON.stringify(generation)};`); return;
  }
  if (url.pathname === '/articles/old/' || url.pathname === '/articles/next/' || url.pathname === '/articles/mixed-new-html-old-js/') {
    const generation = servedWorker === 'old' ? 'old' : 'new';
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(html(generation, url.pathname, url.pathname.includes('mixed-new-html-old-js') ? 'old' : generation)); return;
  }
  if (url.pathname === '/404.html') {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><title>GB offline fallback</title><main>Офлайн-копия недоступной страницы</main>'); return;
  }
  // Install precache requests are synthetic local resources. Failures can be
  // injected by exact pathname; no live network is reached.
  res.setHeader('content-type', /\.css(?:$|\?)/.test(url.pathname) ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(`/* synthetic local precache resource: ${url.pathname} */`);
});

(async () => {
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const evidence = { currentVersion, priorSyntheticVersion: oldVersion, browser: 'Chromium', cases: [], findings: [] };
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  await context.addInitScript(() => {
    window.__swEvents = [];
    navigator.serviceWorker?.addEventListener('message', event => window.__swEvents.push(event.data));
  });
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  const record = (name, result, extra = {}) => { evidence.cases.push({ name, result, ...extra }); console.log(result, name, JSON.stringify(extra)); };
  const waitController = async (p, expected) => p.waitForFunction(expected => {
    const controller = navigator.serviceWorker.controller;
    return controller && controller.scriptURL.includes(expected);
  }, expected);
  try {
    await page.goto(base + '/articles/old/', { waitUntil: 'load' });
    await page.evaluate(async () => {
      window.qaRegistration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      await navigator.serviceWorker.ready;
    });
    await waitController(page, '/sw.js');
    await page.waitForFunction(() => window.assetGeneration === 'old');
    const oldCaches = await page.evaluate(() => caches.keys());
    const oldCacheName = oldCaches.find(name => name.startsWith('gb-') && name.endsWith('-static'));
    assert(oldCacheName, `old static cache absent: ${JSON.stringify(oldCaches)}`);
    const oldCacheHasAsset = await page.evaluate(({ cacheName, asset }) => caches.open(cacheName).then(cache => cache.match(asset)).then(Boolean), { cacheName: oldCacheName, asset: new URL(OLD_ASSET, base).href });
    assert(oldCacheHasAsset, 'old generation exact revision should be precached');
    record('generation A install and exact revision precache', 'PASS', { oldCacheName, oldCacheHasAsset });

    // A 500 response is not a rejected fetch. Record whether the worker falls
    // back to the same immutable revision already in its cache.
    forcedStatus = 500;
    const http500 = await page.evaluate(async asset => {
      try { const r = await fetch(asset, { cache: 'no-store' }); return { status: r.status, body: await r.text() }; }
      catch (error) { return { rejected: error.name }; }
    }, OLD_ASSET);
    forcedStatus = 0;
    if (http500.status === 500) evidence.findings.push({ id: 'SW-REVISIONED-HTTP-ERROR-DOES-NOT-FALLBACK', observed: 'exact cached immutable asset was available, but network HTTP 500 was returned instead of cached bytes', response: http500 });
    record('HTTP 500 with exact cached revision', 'OBSERVED', http500);

    // Keep two old-generation clients open across a real update() transaction.
    const second = await context.newPage(); second.setDefaultTimeout(15000);
    await second.goto(base + '/articles/old/', { waitUntil: 'load' });
    await second.waitForFunction(() => window.assetGeneration === 'old');
    await page.evaluate(() => localStorage.setItem('gb-highlights-v1', JSON.stringify([{ id: 'synthetic-quote', text: 'Пользовательская синтетическая цитата' }])));
    servedWorker = 'new';
    await page.evaluate(async () => { await window.qaRegistration.update(); });
    await Promise.all([
      page.waitForFunction(version => window.__swEvents?.some(event => event?.cacheVersion === version), currentVersion),
      second.waitForFunction(version => window.__swEvents?.some(event => event?.cacheVersion === version), currentVersion),
    ]);
    await Promise.all([page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated'), second.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')]);
    // Use the authoritative cache namespace, not user-agent ordering.
    await page.waitForFunction(async ({ currentVersion, oldCacheName }) => {
      const registration = await navigator.serviceWorker.getRegistration('/');
      return registration?.active?.state === 'activated' &&
        (await caches.keys()).includes(`${currentVersion}-static`) &&
        !(await caches.keys()).includes(oldCacheName);
    }, { currentVersion, oldCacheName });
    const afterCaches = await page.evaluate(() => caches.keys());
    const oldCacheRetained = afterCaches.includes(oldCacheName);
    const newCacheName = `${currentVersion}-static`;
    assert(afterCaches.includes(newCacheName), `new generation cache missing: ${JSON.stringify(afterCaches)}`);
    assert.equal(oldCacheRetained, false, `old generation cache unexpectedly retained: ${JSON.stringify(afterCaches)}`);
    await Promise.all([waitController(page, '/sw.js'), waitController(second, '/sw.js')]);
    const userState = await page.evaluate(() => ({ notes: localStorage.getItem('gb-reader-notes-v1'), quotes: localStorage.getItem('gb-highlights-v1') }));
    assert.match(userState.notes, /Синтетическая заметка/); assert.match(userState.quotes, /synthetic-quote/);
    record('generation B activation claims both old tabs and removes old cache, local data survives', 'PASS', { oldCacheRetained, newCacheName, userState });

    const oldDocumentNewScript = await page.evaluate(async asset => {
      const script = document.createElement('script'); script.src = asset;
      await new Promise((resolve, reject) => { script.onload = resolve; script.onerror = reject; document.head.append(script); });
      return { htmlGeneration: window.htmlGeneration, assetGeneration: window.assetGeneration, heading: document.querySelector('h1')?.textContent };
    }, NEW_ASSET);
    assert.equal(oldDocumentNewScript.htmlGeneration, 'old');
    assert.equal(oldDocumentNewScript.assetGeneration, 'new');
    record('old HTML with current-generation JS after activation', 'OBSERVED', oldDocumentNewScript);

    // Demonstrate the exact old-HTML/new-SW offline edge versus a new revision.
    networkOffline = true;
    const offlineAssets = await page.evaluate(async ({ oldAsset, newAsset }) => {
      const attempt = async url => { try { const r = await fetch(url, { cache: 'no-store' }); return { status: r.status, generation: await r.text() }; } catch (error) { return { rejected: error.name, message: error.message }; } };
      return { old: await attempt(oldAsset), current: await attempt(newAsset) };
    }, { oldAsset: OLD_ASSET, newAsset: NEW_ASSET });
    networkOffline = false;
    if (offlineAssets.old.rejected && offlineAssets.current.status === 200) evidence.findings.push({ id: 'SW-OLD-OPEN-TAB-REVISION-LOST-AFTER-ACTIVATION', observed: 'activation deleted generation A cache; old open HTML could not fetch its exact old revision offline while generation B revision remained available' });
    record('offline old/new revisioned resources after activation', 'OBSERVED', offlineAssets);
    assert.equal(offlineAssets.current.status, 200, 'current worker should serve exact precached current revision offline');

    networkOffline = false;
    await second.goto(base + '/articles/mixed-new-html-old-js/', { waitUntil: 'load' });
    const newHtmlOldScript = await second.evaluate(() => ({ htmlGeneration: window.htmlGeneration, assetGeneration: window.assetGeneration, heading: document.querySelector('h1')?.textContent }));
    assert.equal(newHtmlOldScript.htmlGeneration, 'new'); assert.equal(newHtmlOldScript.assetGeneration, 'old');
    record('current HTML with prior-generation JS fixture', 'OBSERVED', newHtmlOldScript);

    // Back/Forward keeps browser history in the same two-generation session.
    await page.goto(base + '/articles/next/', { waitUntil: 'load' });
    await page.goBack({ waitUntil: 'domcontentloaded' });
    const history = await page.evaluate(() => ({ path: location.pathname, html: window.htmlGeneration, controller: navigator.serviceWorker.controller?.scriptURL || null, notes: localStorage.getItem('gb-reader-notes-v1') }));
    assert.equal(history.path, '/articles/old/');
    assert.match(history.notes, /synthetic/);
    record('Back navigation after worker transition', 'PASS', history);

    // A separate clean profile proves failed candidate installation leaves the
    // previous active version and cache generation intact.
    const failedCtx = await browser.newContext({ serviceWorkers: 'allow' });
    try {
      const failedPage = await failedCtx.newPage();
      servedWorker = 'old'; failInstallPath = '';
      await failedPage.goto(base + '/articles/old/', { waitUntil: 'load' });
      await failedPage.evaluate(async () => { window.reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }); await navigator.serviceWorker.ready; });
      await failedPage.waitForFunction(() => navigator.serviceWorker.controller);
      const priorController = await failedPage.evaluate(() => navigator.serviceWorker.controller.scriptURL);
      const priorCaches = await failedPage.evaluate(() => caches.keys());
      failInstallPath = '/css/site.css'; servedWorker = 'new';
      await failedPage.evaluate(async () => { try { await window.reg.update(); } catch {} });
      await failedPage.waitForTimeout(1200);
      const afterFailedInstall = await failedPage.evaluate(() => ({ controller: navigator.serviceWorker.controller?.scriptURL || null, caches: null }));
      const failedCaches = await failedPage.evaluate(() => caches.keys());
      assert.equal(afterFailedInstall.controller, priorController);
      assert.deepEqual(failedCaches, priorCaches);
      assert.equal(failedCaches.includes(`${currentVersion}-static`), false);
      record('failed precache installation preserves active generation', 'PASS', { priorController, afterController: afterFailedInstall.controller, priorCaches, failedCaches });
    } finally { await failedCtx.close(); }

    // A 404 response is also a resolved fetch; characterize rather than assume
    // its cache-fallback policy.
    forcedStatus = 404;
    const http404 = await page.evaluate(async asset => { try { const r = await fetch(asset, { cache: 'no-store' }); return { status: r.status, body: await r.text() }; } catch (error) { return { rejected: error.name }; } }, NEW_ASSET);
    forcedStatus = 0;
    record('HTTP 404 with cached current revision', 'OBSERVED', http404);
    evidence.environment = { origin: base, syntheticOnly: true, realProfilesUsed: false, realSiteNetworkUsed: false, exactWorkerBasis: 'current worktree sw.js; old generation differs only in cache-version and one revisioned asset URL fixture' };
  } finally {
    networkOffline = false; failInstallPath = ''; forcedStatus = 0;
    await context.close(); await browser.close(); server.close();
  }
  console.log(JSON.stringify(evidence, null, 2));
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
