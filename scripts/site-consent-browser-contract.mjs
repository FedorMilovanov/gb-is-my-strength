#!/usr/bin/env node
'use strict';
// Isolated Playwright network contract for the generated production-like dist.
// Provider requests are observed then aborted locally; no data reaches Yandex.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.CONSENT_TEST_PORT || 8158);
const BASE = `http://127.0.0.1:${PORT}`;
const hits = [];
const YANDEX_ROUTES = ['https://mc.yandex.ru/**', 'https://mc.yandex.com/**', 'https://mc.webvisor.com/**', 'https://mc.webvisor.org/**'];
async function interceptProvider(context) {
  for (const pattern of YANDEX_ROUTES) await context.route(pattern, async route => {
    hits.push(route.request().url());
    if (route.request().url().startsWith('https://mc.yandex.ru/metrika/tag.js?id=108779157')) {
      await route.fulfill({ status: 200, contentType: 'application/javascript', body: "window.__gbMetrikaQueue=window.ym&&window.ym.a||[];window.__gbMetrikaInit=window.__gbMetrikaQueue.find(function(args){return args[0]===108779157&&args[1]==='init'})?.[2]||null;" });
    } else await route.abort('blockedbyclient');
  });
}
function mime(file) {
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' })[path.extname(file)] || 'application/octet-stream';
}
const server = http.createServer((req, res) => {
  let route = decodeURIComponent((req.url || '/').split('?')[0]);
  if (route.endsWith('/')) route += 'index.html';
  const file = path.resolve(DIST, '.' + route);
  if (!file.startsWith(DIST + path.sep) && file !== path.join(DIST, 'index.html')) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': mime(file) }); res.end(data);
  });
});

(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')), 'build dist first');
  const contentRoutes = [
    ['articles/steven-lawson-samoobman-i-publichnyy-golos/index.html', 'Стивен Лоусон годами предупреждал'],
    ['hard-texts/otstuplenie-ot-very-iuda-evreyam-6/index.html', 'Отступление — одна из тем'],
  ];
  for (const [relative, marker] of contentRoutes) {
    const html = fs.readFileSync(path.join(DIST, relative), 'utf8');
    assert.match(html, /<h1\b[^>]*>[\s\S]*?<\/h1>/i, `${relative}: production page must preserve its H1`);
    assert.match(html, /data-pagefind-body/, `${relative}: production page must remain indexed`);
    assert.match(html, /data-gb-site-menu-nojs/, `${relative}: unrelated no-JS navigation must survive consent projection`);
    assert.ok(html.includes(marker), `${relative}: substantive article body must survive consent projection`);
    assert.doesNotMatch(html, /mc\.yandex\.(?:ru|com)\/watch\/108353327/, `${relative}: tracker pixel must be removed`);
  }
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    const context = await browser.newContext();
    await interceptProvider(context);
    const page = await context.newPage();
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.locator('.gb-consent__card').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.gb-consent').getAttribute('aria-modal'), null, 'consent is a non-blocking banner, not a forced modal');
    await page.waitForTimeout(150);
    assert.equal(hits.length, 0, 'no tracker request before a choice');
    await page.getByRole('button', { name: 'Отклонить' }).click();
    assert.deepEqual(await page.evaluate(() => window.GBConsent.get()), { analytics: false, webvisor: false });
    assert.equal(await page.evaluate(() => localStorage.getItem('gb.analytics-consent.v1')), '{"version":1,"analytics":false,"webvisor":false}');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.gb-consent').isVisible(), false, 'refusal persists');
    assert.equal(hits.length, 0, 'refusal blocks requests across reload');

    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.locator('#gb-consent-analytics').check();
    assert.equal(await page.locator('#gb-consent-webvisor').isChecked(), false, 'Webvisor is off by default');
    await page.getByRole('button', { name: 'Сохранить выбор' }).click();
    await page.waitForTimeout(250);
    assert.equal(hits.length, 1, 'grant loads exactly one Metrika SDK');
    assert.match(hits[0], /^https:\/\/mc\.yandex\.ru\/metrika\/tag\.js\?id=108779157$/);
    assert.equal(await page.evaluate(() => window.__gbMetrikaInit?.webvisor), false, 'Webvisor disabled in the Metrika init queue');
    assert.equal((await page.locator('script[data-gb-metrika]').count()), 1);
    const pageviewCount = () => page.evaluate(() => (window.__gbMetrikaQueue || []).filter(args => args[0] === 108779157 && args[1] === 'hit').length);
    await page.waitForFunction(() => (window.__gbMetrikaQueue || []).some(args => args[0] === 108779157 && args[1] === 'hit'));
    assert.equal(await pageviewCount(), 1, 'initial grant sends one pageview');
    for (let i = 0; i < 3; i++) await page.evaluate(() => window.GBConsent.set(true, false));
    assert.equal((await page.locator('script[data-gb-metrika]').count()), 1, 'repeat consent init must not insert a duplicate SDK');
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'init').length), 1, 'repeat consent init must not duplicate provider initialization');
    assert.equal(await pageviewCount(), 1, 'repeat consent init must not duplicate pageviews');
    await page.evaluate(() => {
      document.dispatchEvent(new Event('astro:page-load'));
      document.dispatchEvent(new Event('astro:page-load'));
      history.pushState({}, '', '/about/');
      document.dispatchEvent(new Event('astro:page-load'));
      document.dispatchEvent(new Event('astro:page-load'));
    });
    assert.equal(await pageviewCount(), 2, 'same-document navigation emits one pageview and duplicate lifecycle events are deduplicated');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__gbMetrikaQueue && window.__gbMetrikaQueue.some(args => args[0] === 108779157 && args[1] === 'hit'));
    assert.equal(hits.length, 2, 'granted consent reload loads one SDK for the new document');
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'reload sends exactly one pageview in the new document');

    const secondTab = await context.newPage();
    await secondTab.goto(BASE + '/about/', { waitUntil: 'domcontentloaded' });
    await secondTab.waitForTimeout(100);
    assert.equal(await secondTab.evaluate(() => window.GBConsent.get().analytics), true, 'consent shared between tabs');
    assert.equal(hits.length, 3, 'a consented second tab loads one page-local SDK');
    assert.equal(await secondTab.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'new tab receives exactly one initial pageview');
    await secondTab.getByRole('button', { name: 'Настройки приватности' }).click();
    await secondTab.getByRole('button', { name: 'Отклонить' }).click();
    await page.waitForFunction(() => window.GBConsent.get().analytics === false);
    assert.equal((await page.locator('script[data-gb-metrika]').count()), 0, 'revocation unloads tag element');
    assert.deepEqual(await page.evaluate(() => window.GBConsent.get()), { analytics: false, webvisor: false });
    assert.equal(hits.length, 3, 'revocation does not start another provider request');
    await page.evaluate(() => {
      history.pushState({}, '', location.pathname + '#revoked');
      dispatchEvent(new PopStateEvent('popstate'));
      dispatchEvent(new HashChangeEvent('hashchange'));
      document.dispatchEvent(new Event('astro:page-load'));
      window.ym(108779157, 'hit', location.href, { title: document.title });
    });
    await page.waitForTimeout(80);
    assert.equal(hits.length, 3, 'navigation lifecycle and explicit calls after cross-tab revocation create no requests');
    assert.equal(await page.evaluate(() => (window.__gbMetrikaQueue || []).filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'no extra pageview command is queued after cross-tab revocation');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(120);
    assert.equal(await page.locator('script[data-gb-metrika]').count(), 0, 'revocation remains effective after reload');
    assert.equal(hits.length, 3, 'refusal on reload sends no analytics request');

    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.locator('#gb-consent-analytics').check();
    await page.locator('#gb-consent-webvisor').check();
    await page.getByRole('button', { name: 'Сохранить выбор' }).click();
    await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === true);
    assert.equal(hits.length, 4, 'Webvisor opt-in loads only after separate affirmative choice');
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'Webvisor opt-in document sends one pageview');
    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.getByRole('button', { name: 'Отклонить' }).click();
    await page.evaluate(() => {
      dispatchEvent(new PopStateEvent('popstate'));
      dispatchEvent(new HashChangeEvent('hashchange'));
      document.dispatchEvent(new Event('astro:page-load'));
      window.ym(108779157, 'hit', location.href, { title: document.title });
    });
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'no pageview commands after explicit revocation');
    assert.equal(hits.length, 4, 'no provider requests after explicit revocation');

    const blockedStorage = await browser.newContext();
    await blockedStorage.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('storage blocked'); } }));
    await interceptProvider(blockedStorage);
    const privatePage = await blockedStorage.newPage();
    await privatePage.goto(BASE + '/articles/kod-da-vinchi/', { waitUntil: 'domcontentloaded' });
    await privatePage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    assert.equal(await privatePage.evaluate(() => window.GBConsent.get().analytics), false, 'storage failure defaults closed');
    assert.equal((await privatePage.locator('script[data-gb-metrika]').count()), 0);
    assert.equal(hits.length, 4, 'storage failure causes no provider request');

    const mobileHitBaseline = hits.length;
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
      const mobileContext = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
      await interceptProvider(mobileContext);
      const mobilePage = await mobileContext.newPage();
      await mobilePage.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await mobilePage.locator('.gb-consent__card').waitFor({ state: 'visible' });
      const geometry = await mobilePage.evaluate(() => {
        const card = document.querySelector('.gb-consent__card').getBoundingClientRect();
        const decline = [...document.querySelectorAll('.gb-consent__actions button')].find(button => button.textContent.trim() === 'Отклонить').getBoundingClientRect();
        return { cardLeft: card.left, cardRight: card.right, cardWidth: card.width, declineHeight: decline.height, innerWidth, scrollWidth: document.documentElement.scrollWidth };
      });
      assert.ok(geometry.cardWidth > 0 && geometry.cardLeft >= 0 && geometry.cardRight <= viewport.width, 'consent banner fits mobile viewport: ' + viewport.width);
      assert.ok(geometry.declineHeight >= 44, 'decline target remains at least 44px high: ' + viewport.width);
      assert.equal(geometry.scrollWidth, geometry.innerWidth, 'consent UI introduces no horizontal overflow: ' + viewport.width);
      assert.equal(hits.length, mobileHitBaseline, 'no provider transport before mobile choice: ' + viewport.width);
      await mobilePage.getByRole('button', { name: 'Отклонить' }).click();
      await mobilePage.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(await mobilePage.evaluate(() => window.GBConsent.get().analytics), false, 'mobile refusal persists: ' + viewport.width);
      assert.equal(hits.length, mobileHitBaseline, 'mobile refusal and reload stay network-silent: ' + viewport.width);
      await mobileContext.close();
    }
    console.log('SITE CONSENT BROWSER CONTRACT: PASS (desktop + 320/390px mobile; pre-consent, refusal persistence, reload/navigation, exact SDK/pageview deduplication, Webvisor opt-in, cross-tab revocation, storage failure; provider requests intercepted)');
    await context.close(); await blockedStorage.close();
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
