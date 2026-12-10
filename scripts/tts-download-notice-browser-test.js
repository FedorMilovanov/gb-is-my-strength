#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const ENGINE = fs.readFileSync(path.join(ROOT, 'js/vosk-tts-engine.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'css/tts-download-notice.css'), 'utf8');
const REPORTS = path.join(ROOT, 'reports');
fs.mkdirSync(REPORTS, { recursive: true });

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url && req.url.startsWith('/css/tts-download-notice.css')) {
        res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' });
        res.end(CSS);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>TTS notice fixture</title></head><body><main>Fixture</main></body></html>');
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function installFixture(page, dark) {
  await page.goto(page.__origin, { waitUntil: 'domcontentloaded' });
  await page.evaluate((darkMode) => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.removeItem('gbx-vosk-warmup');

    window.__workerCreated = 0;
    window.__workerEnsureCount = 0;
    window.__workerCancelPosted = false;
    window.__workerTerminated = false;
    window.__engineError = null;
    window.__workerSrc = '';
    window.__workerName = '';

    class FakeWorker {
      constructor(src, options) {
        window.__workerCreated += 1;
        window.__workerSrc = String(src || '');
        window.__workerName = options && options.name ? String(options.name) : '';
        this.onmessage = null;
        this.onerror = null;
        this.onmessageerror = null;
      }

      postMessage(message) {
        if (message && message.type === 'ensure') {
          window.__workerEnsureCount += 1;
          const id = message.id;
          queueMicrotask(() => {
            if (this.onmessage) this.onmessage({ data: { type: 'status', phase: 'loading', id } });
          });
          return;
        }
        if (message && message.type === 'cancel-load') {
          window.__workerCancelPosted = true;
        }
      }

      terminate() {
        window.__workerTerminated = true;
      }
    }

    // This fixture exercises the dedicated Worker cancellation path. Chromium
    // now exposes SharedWorker by default; disable it explicitly here so the
    // test does not accidentally use an unmocked production SharedWorker.
    Object.defineProperty(window, 'SharedWorker', { value: undefined, configurable: true });
    Object.defineProperty(window, 'Worker', { value: FakeWorker, configurable: true });
  }, dark);

  await page.addScriptTag({ content: ENGINE });
  await page.evaluate(() => {
    window.__loadPromise = window.VoskTTSEngine.ensureLoaded().catch((error) => {
      window.__engineError = {
        name: error && error.name,
        userCancelled: !!(error && error.userCancelled),
      };
    });
  });
  await page.waitForFunction(() => {
    const notice = document.querySelector('.gb-tts-download-notice.is-visible');
    return notice && notice.dataset.state === 'loading';
  });
}

async function verifyCard(page, expectedWidth) {
  const snapshot = await page.locator('.gb-tts-download-notice').evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const action = el.querySelector('.gb-tts-download-notice__action');
    return {
      state: el.dataset.state,
      nativeState: el.dataset.nativeState,
      title: el.querySelector('.gb-tts-download-notice__title').textContent.trim(),
      meta: el.querySelector('.gb-tts-download-notice__meta').textContent.trim(),
      action: action.textContent.trim(),
      actionLabel: action.getAttribute('aria-label'),
      ariaLive: el.getAttribute('aria-live'),
      width: rect.width,
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      actionHeight: action.getBoundingClientRect().height,
    };
  });
  assert.equal(snapshot.state, 'loading');
  assert.notEqual(snapshot.nativeState, 'active');
  assert.equal(snapshot.title, 'Улучшенный голос загружается');
  assert.doesNotMatch(snapshot.meta, /Системный голос уже работает/);
  assert.match(snapshot.meta, /Локальная модель · около 280 МБ/);
  assert.equal(snapshot.action, 'Не загружать');
  assert.match(snapshot.actionLabel, /Остановить загрузку/);
  assert.equal(snapshot.ariaLive, 'polite');
  assert.ok(snapshot.width <= expectedWidth, `notice width ${snapshot.width} exceeds ${expectedWidth}`);
  assert.ok(snapshot.scrollWidth <= snapshot.viewport, `horizontal overflow ${snapshot.scrollWidth} > ${snapshot.viewport}`);
  return snapshot;
}

async function cancellationSnapshot(page) {
  return page.evaluate(() => ({
    created: window.__workerCreated,
    ensureCount: window.__workerEnsureCount,
    cancelPosted: window.__workerCancelPosted,
    terminated: window.__workerTerminated,
    workerSrc: window.__workerSrc,
    workerName: window.__workerName,
    error: window.__engineError,
    optout: localStorage.getItem('gbx-vosk-warmup'),
  }));
}

async function runDesktop(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  page.__origin = origin;
  await installFixture(page, false);
  const snapshot = await verifyCard(page, 430.5);
  assert.ok(snapshot.actionHeight >= 38, 'desktop cancel target must be at least 38px high');
  await page.screenshot({ path: path.join(REPORTS, 'tts-download-notice-desktop.png') });

  await page.locator('.gb-tts-download-notice__action').click();
  await page.waitForFunction(() => window.__workerCancelPosted && window.__workerTerminated);
  await page.waitForFunction(() => localStorage.getItem('gbx-vosk-warmup') === 'off');
  await page.waitForFunction(() => {
    const notice = document.querySelector('.gb-tts-download-notice');
    return notice && notice.dataset.state === 'cancelled';
  });
  await page.evaluate(() => window.__loadPromise);

  const state = await cancellationSnapshot(page);
  assert.equal(state.created, 1);
  assert.equal(state.ensureCount, 1);
  assert.equal(state.cancelPosted, true);
  assert.equal(state.terminated, true);
  assert.match(state.workerSrc, /^\/js\/vosk-tts-worker\.js(?:\?v=[a-f0-9]{8})?$/);
  assert.equal(state.workerName, 'gb-vosk-tts');
  assert.deepEqual(state.error, { name: 'AbortError', userCancelled: true });
  assert.equal(state.optout, 'off');

  await page.evaluate(async () => {
    window.__secondError = null;
    await window.VoskTTSEngine.ensureLoaded().catch((error) => {
      window.__secondError = {
        name: error && error.name,
        userCancelled: !!(error && error.userCancelled),
      };
    });
  });
  const retry = await page.evaluate(() => ({
    created: window.__workerCreated,
    ensureCount: window.__workerEnsureCount,
    error: window.__secondError,
  }));
  assert.equal(retry.created, 1, 'opted-out retry must not create another worker');
  assert.equal(retry.ensureCount, 1, 'opted-out retry must not post another ensure');
  assert.deepEqual(retry.error, { name: 'AbortError', userCancelled: true });
  await page.close();
}

async function runMobileDark(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
  });
  page.__origin = origin;
  await installFixture(page, true);
  const snapshot = await verifyCard(page, 340.5);
  assert.ok(snapshot.actionHeight >= 44, `coarse-pointer target is ${snapshot.actionHeight}px`);
  await page.screenshot({ path: path.join(REPORTS, 'tts-download-notice-mobile-dark.png') });

  await page.locator('.gb-tts-download-notice__action').focus();
  assert.match(String(await page.evaluate(() => document.activeElement && document.activeElement.className)), /gb-tts-download-notice__action/);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__workerCancelPosted && window.__workerTerminated);
  const hiddenFocusAfter = await page.evaluate(() => !!(document.activeElement && document.activeElement.hidden));
  assert.equal(hiddenFocusAfter, false, 'keyboard cancellation must not trap focus on a hidden control');
  await page.close();
}

async function runManualDismiss(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  page.__origin = origin;
  try {
    await installFixture(page, false);
    const close = page.locator('.gb-tts-download-notice__dismiss');
    assert.equal(await close.count(), 1, 'one dismiss control only');
    assert.equal(await close.getAttribute('aria-label'), 'Закрыть уведомление');
    await close.click();
    await page.waitForFunction(() => !document.querySelector('.gb-tts-download-notice.is-visible'));
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.gb-tts-download-notice').count(), 0,
      'dismissed notice must be removed from DOM');
    const state = await cancellationSnapshot(page);
    assert.equal(state.cancelPosted, false,
      'closing a progress notice must never cancel the model download');
    assert.equal(state.terminated, false,
      'dismissing the notice must not terminate the worker');
    assert.notEqual(state.optout, 'off',
      'manual dismissal must not set the model download opt-out flag');
  } finally {
    await page.close();
  }
}

async function runPlaybackTruthControls(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  page.__origin = origin;
  try {
    await installFixture(page, false);
    const results = await page.evaluate(() => {
      let state = {
        engine: 'webspeech',
        phase: 'starting',
        nativePlaybackStarted: false,
        nativePlaybackError: null,
        voskPlaybackStarted: false,
        speechAvailability: 'available',
      };
      window.GBReaderTTS = { getState: () => state };
      const read = () => {
        const el = document.querySelector('.gb-tts-download-notice');
        return {
          state: el && el.dataset.state,
          nativeState: el && el.dataset.nativeState,
          title: el && el.querySelector('.gb-tts-download-notice__title').textContent.trim(),
          meta: el && el.querySelector('.gb-tts-download-notice__meta').textContent.trim(),
        };
      };
      window.VoskTTSEngine.showStatus('loading');
      const beforeStart = read();
      state = { ...state, phase: 'playing', nativePlaybackStarted: true };
      window.dispatchEvent(new CustomEvent('gb:tts-playback-truth', { detail: state }));
      const afterStart = read();
      window.VoskTTSEngine.showStatus('selected');
      const selectedBeforeVosk = read();
      state = { engine: 'vosk', phase: 'playing', nativePlaybackStarted: false, nativePlaybackError: null, voskPlaybackStarted: true, speechAvailability: 'available' };
      window.dispatchEvent(new CustomEvent('gb:tts-playback-truth', { detail: state }));
      window.VoskTTSEngine.showStatus('selected');
      const selectedAfterVosk = read();
      state = { engine: 'webspeech', phase: 'idle', nativePlaybackStarted: false, nativePlaybackError: 'not-allowed', voskPlaybackStarted: false, speechAvailability: 'available' };
      window.dispatchEvent(new CustomEvent('gb:tts-playback-truth', { detail: state }));
      window.VoskTTSEngine.showStatus('error');
      const onError = read();
      return { beforeStart, afterStart, selectedBeforeVosk, selectedAfterVosk, onError };
    });
    assert.equal(results.beforeStart.nativeState, 'unstarted');
    assert.equal(results.beforeStart.meta, 'Локальная модель · около 280 МБ');
    assert.equal(results.afterStart.nativeState, 'active');
    assert.equal(results.afterStart.meta, 'Системный голос уже работает · около 280 МБ');
    assert.equal(results.selectedBeforeVosk.state, 'ready');
    assert.equal(results.selectedBeforeVosk.title, 'Улучшенный голос выбран');
    assert.equal(results.selectedAfterVosk.state, 'selected');
    assert.equal(results.selectedAfterVosk.title, 'Работает улучшенный голос');
    assert.equal(results.onError.nativeState, 'error');
    assert.equal(results.onError.meta, 'Системный голос также завершился ошибкой');
  } finally {
    await page.close();
  }
}

(async () => {
  const { server, origin } = await startServer();
  const browser = await chromium.launch({ headless: true });
  try {
    await runDesktop(browser, origin);
    await runMobileDark(browser, origin);
    await runManualDismiss(browser, origin);
    await runPlaybackTruthControls(browser, origin);
    console.log('TTS download notice browser contract: PASS (persistent Worker, desktop + mobile dark, pointer + keyboard cancellation, playback truth controls).');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
