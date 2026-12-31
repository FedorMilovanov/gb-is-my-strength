#!/usr/bin/env node
'use strict';

// Synthetic interaction churn against the current production-like dist.
// Instrumentation is test-only and the BrowserContext is disposable.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.resolve(process.env.GB_STRESS_DIST || path.join(ROOT, 'dist'));
const REPORT = path.resolve(process.env.GB_STRESS_REPORT || path.join('/tmp', 'gb-core-runtime-stress.json'));
const ACTIONS = [10, 30, 50, 100];
const QUERIES = [
  'Иеремия 17:9?!',
  'Елена, Ёлка — е/ё',
  '  Иеремия   17:9  ',
  'Иеремия 17:9, Елена?',
];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

function startServer() {
  assert(fs.existsSync(path.join(DIST, 'index.html')), `missing production-like dist: ${DIST}`);
  assert(fs.existsSync(path.join(DIST, 'pagefind', 'pagefind.js')), 'Pagefind dist is required');
  const server = http.createServer((request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url || '/', 'http://local.test').pathname);
      let target = path.resolve(DIST, `.${pathname}`);
      assert(target === DIST || target.startsWith(`${DIST}${path.sep}`), 'request escaped dist root');
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
      if (!fs.existsSync(target) && !path.extname(target)) target = path.join(target, 'index.html');
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        response.writeHead(404).end('not found'); return;
      }
      response.writeHead(200, { 'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(target).pipe(response);
    } catch (error) { response.writeHead(400).end(String(error.message || error)); }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

const instrumentation = () => {
  const stats = window.__coreStress = {
    listenerAdds: 0, listenerRemoves: 0,
    documentListenerAdds: 0, documentListenerRemoves: 0,
    windowListenerAdds: 0, windowListenerRemoves: 0,
    elementListenerAdds: 0, elementListenerRemoves: 0,
    mutationObserversCreated: 0, mutationObserversActive: 0,
    resizeObserversCreated: 0, resizeObserversActive: 0,
    intersectionObserversCreated: 0, intersectionObserversActive: 0,
    timeoutsCreated: 0, timeoutsActive: 0, intervalsCreated: 0, intervalsActive: 0,
    longTasks: 0, longTaskMs: 0,
  };
  const listenerMap = new WeakMap();
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const capture = options => typeof options === 'boolean' ? options : !!options?.capture;
  const dropTrackedListener = (target, type, listener, cap, abortHandler = null, signal = null) => {
    const byListener = listenerMap.get(target)?.get(type)?.get(listener);
    const tracked = byListener?.get(cap);
    if (!tracked) return false;
    byListener.delete(cap);
    stats.listenerRemoves++;
    const kind = target === document ? 'document' : target === window ? 'window' : 'element';
    stats[`${kind}ListenerRemoves`]++;
    if (tracked.abortHandler && tracked.signal && !tracked.signal.aborted) {
      remove.call(tracked.signal, 'abort', tracked.abortHandler);
    }
    return true;
  };
  EventTarget.prototype.addEventListener = function(type, listener, options) {
    const signal = typeof options === 'object' && options ? options.signal : null;
    if (listener && !signal?.aborted) {
      let byType = listenerMap.get(this);
      if (!byType) listenerMap.set(this, byType = new Map());
      let byListener = byType.get(type);
      if (!byListener) byType.set(type, byListener = new Map());
      let byCapture = byListener.get(listener);
      if (!byCapture) byListener.set(listener, byCapture = new Map());
      const cap = capture(options);
      if (!byCapture.has(cap)) {
        const target = this;
        let abortHandler = null;
        if (signal) {
          abortHandler = () => dropTrackedListener(target, type, listener, cap, abortHandler, signal);
        }
        byCapture.set(cap, { abortHandler, signal });
        stats.listenerAdds++;
        const kind = this === document ? 'document' : this === window ? 'window' : 'element';
        stats[`${kind}ListenerAdds`]++;
        if (signal && abortHandler) add.call(signal, 'abort', abortHandler, { once: true });
      }
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function(type, listener, options) {
    if (listener) dropTrackedListener(this, type, listener, capture(options));
    return remove.call(this, type, listener, options);
  };
  const wrapObserver = (name, key) => {
    const Original = window[name]; if (!Original) return;
    window[name] = class extends Original {
      constructor(callback) { super(callback); stats[`${key}Created`]++; this.__stressObserving = false; }
      observe(...args) { if (!this.__stressObserving) { this.__stressObserving = true; stats[`${key}Active`]++; } return super.observe(...args); }
      disconnect(...args) { if (this.__stressObserving) { this.__stressObserving = false; stats[`${key}Active`]--; } return super.disconnect(...args); }
    };
  };
  wrapObserver('MutationObserver', 'mutationObservers');
  wrapObserver('ResizeObserver', 'resizeObservers');
  wrapObserver('IntersectionObserver', 'intersectionObservers');
  const originalTimeout = window.setTimeout.bind(window), originalClearTimeout = window.clearTimeout.bind(window);
  const originalInterval = window.setInterval.bind(window), originalClearInterval = window.clearInterval.bind(window);
  const timeoutIds = new Set(), intervalIds = new Set();
  window.setTimeout = (callback, delay, ...args) => {
    stats.timeoutsCreated++;
    let id;
    id = originalTimeout((...cbArgs) => { if (timeoutIds.delete(id)) stats.timeoutsActive--; callback(...cbArgs); }, delay, ...args);
    timeoutIds.add(id); stats.timeoutsActive++; return id;
  };
  window.clearTimeout = id => { if (timeoutIds.delete(id)) stats.timeoutsActive--; return originalClearTimeout(id); };
  window.setInterval = (callback, delay, ...args) => { const id = originalInterval(callback, delay, ...args); intervalIds.add(id); stats.intervalsCreated++; stats.intervalsActive++; return id; };
  window.clearInterval = id => { if (intervalIds.delete(id)) stats.intervalsActive--; return originalClearInterval(id); };
  if (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    const observer = new PerformanceObserver(entries => entries.getEntries().forEach(entry => { stats.longTasks++; stats.longTaskMs += entry.duration; }));
    observer.observe({ type: 'longtask', buffered: true });
  }
};

async function main() {
  const { server, origin } = await startServer();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(instrumentation);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const pageErrors = [], consoleErrors = [], failedRequests = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
    await page.route('**/*', route => {
      if (route.request().url().startsWith(`${origin}/`)) return route.continue();
      return route.abort();
    });
    await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('#gbSearchBtn').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    const cdp = await context.newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const samples = [];
    const latencies = [];
    const sample = async actionCount => {
      await page.waitForTimeout(100);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      const state = await page.evaluate(() => ({
        actionCounters: { ...window.__coreStress },
        domNodes: document.querySelectorAll('*').length,
        modalCount: document.querySelectorAll('.cp-backdrop').length,
        openModalCount: document.querySelectorAll('.cp-backdrop.is-open[role="dialog"]').length,
        resources: performance.getEntriesByType('resource').length,
        documentHeight: document.documentElement.scrollHeight,
      }));
      samples.push({ actions: actionCount, heapUsedBytes: heap.usedSize, ...state });
    };
    await sample(0);
    for (let cycle = 0; cycle < 20; cycle++) {
      const trigger = page.locator('#gbSearchBtn');
      let start = performance.now(); await trigger.click(); latencies.push({ action: 'open', ms: performance.now() - start });
      const input = page.locator('.cp-backdrop.is-open .cp-input');
      await input.waitFor({ state: 'visible' });
      await page.waitForFunction(() => window.GBSearch?.__ready === true);
      start = performance.now(); await input.fill(QUERIES[cycle % QUERIES.length]); latencies.push({ action: 'query', ms: performance.now() - start });
      start = performance.now(); await input.fill(QUERIES[(cycle + 1) % QUERIES.length]); latencies.push({ action: 'rapid-replacement', ms: performance.now() - start });
      start = performance.now(); await page.locator('.cp-backdrop.is-open .cp-scope-chip[data-scope="scripture"]').click(); latencies.push({ action: 'scope', ms: performance.now() - start });
      start = performance.now(); await page.keyboard.press('Escape'); latencies.push({ action: 'close', ms: performance.now() - start });
      await page.waitForFunction(() => !document.querySelector('.cp-backdrop')?.classList.contains('is-open'));
      const count = (cycle + 1) * 5;
      if (ACTIONS.includes(count)) await sample(count);
    }
    const finalState = await page.evaluate(() => ({
      openModalCount: document.querySelectorAll('.cp-backdrop.is-open').length,
      modalCount: document.querySelectorAll('.cp-backdrop').length,
      activeSearchQuery: document.querySelector('.cp-input')?.value || '',
    }));
    assert.equal(finalState.openModalCount, 0, 'search modal remained open after churn');
    assert.equal(finalState.modalCount, 1, 'search created duplicate modal DOM');
    assert.deepEqual(pageErrors, [], 'uncaught page errors during interaction churn');
    const sorted = latencies.map(row => row.ms).sort((a, b) => a - b);
    const report = {
      browser: `Chromium ${browser.version()}`, viewport: '390x844', actions: 100,
      actionPlan: '20 repetitions: open, query, rapid query replacement, switch to Scripture scope, Escape close',
      samples, latencyMs: {
        p50: Number(sorted[Math.floor(sorted.length * 0.50)].toFixed(2)),
        p95: Number(sorted[Math.floor(sorted.length * 0.95)].toFixed(2)),
        max: Number(Math.max(...sorted).toFixed(2)),
        byAction: Object.fromEntries(['open', 'query', 'rapid-replacement', 'scope', 'close'].map(kind => [kind, latencies.filter(row => row.action === kind).map(row => Number(row.ms.toFixed(2)))])),
      },
      finalState, pageErrors, consoleErrors: consoleErrors.slice(0, 20), failedRequests: failedRequests.slice(0, 20),
      limitations: ['Chromium only; service workers blocked; third-party requests aborted.', 'Listener add/remove totals do not identify detached or collected elements; document/window listener deltas are the more relevant global signal, and once-listener expiry is not decremented.', 'Heap measurements are forced-GC snapshots, not a full retained-object analysis.'],
      syntheticOnly: true, realProfilesUsed: false,
    };
    fs.mkdirSync(path.dirname(REPORT), { recursive: true });
    fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify({ report: REPORT, ...report }, null, 2));
    await context.close();
  } finally { if (browser) await browser.close(); server.close(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
