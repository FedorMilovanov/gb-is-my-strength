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
import { SITE_ORIGIN as BASE, serveLocalBuild } from './lib/metrika-fixture-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.CONSENT_TEST_PORT || 8158);
const LOCAL = `http://127.0.0.1:${PORT}`;
const hits = [];
const YANDEX_ROUTES = ['https://mc.yandex.ru/**', 'https://mc.yandex.com/**', 'https://mc.webvisor.com/**', 'https://mc.webvisor.org/**'];
async function interceptProvider(context, origin = BASE) {
  await serveLocalBuild(context, LOCAL, origin);
  for (const pattern of YANDEX_ROUTES) await context.route(pattern, async route => {
    hits.push(route.request().url());
    if (route.request().url() === 'https://mc.yandex.ru/metrika/tag.js?id=108779157') {
      await route.fulfill({ status: 200, contentType: 'application/javascript', body: "(function(){var queue=window.ym&&window.ym.a||[];window.__gbMetrikaQueue=queue;window.__gbMetrikaInit=queue.find(function(args){return args[0]===108779157&&args[1]==='init'})?.[2]||null;var lifecycle=window.__gbProviderLifecycle={active:false,initCount:0,destructCount:0,autonomousEvents:0};queue.forEach(function(args){if(args[0]===108779157&&args[1]==='init'){lifecycle.active=true;lifecycle.initCount++;}});function provider(id,command){var args=Array.prototype.slice.call(arguments);if(id!==108779157)return;if(command==='destruct'){queue.push(args);if(lifecycle.active){lifecycle.destructCount++;if(typeof window.ym==='function')window.ym(108779157,'hit','during-destruct',{});lifecycle.active=false;}return;}if(lifecycle.active)queue.push(args);}window.ym=provider;window.__gbProviderEmit=function(){if(lifecycle.active){lifecycle.autonomousEvents++;return true;}return false;};})();" });
    } else await route.abort('blockedbyclient');
  });
}
function pdfPageCount(pdf) {
  return (pdf.toString('latin1').match(/\/Type\s+\/Page\b/g) || []).length;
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
  const standaloneAppPath = path.join(DIST, 'konfessii/russkij-baptizm/_app/index.html');
  const standaloneAppHtml = fs.readFileSync(standaloneAppPath, 'utf8');
  const embeddedHostHtml = fs.readFileSync(path.join(DIST, 'konfessii/russkij-baptizm/index.html'), 'utf8');
  assert.match(standaloneAppHtml, /Content-Security-Policy/i, 'standalone 3D app keeps its restrictive CSP');
  assert.doesNotMatch(standaloneAppHtml, /data-gb-consent-runtime|108353327|108779157|mc\.yandex\.(?:ru|com)/i, 'standalone app has neither an unusable consent prompt nor a tracker');
  assert.match(embeddedHostHtml, /data-gb-consent-runtime/, 'the site-owned embedding page retains the normal consent runtime');
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CONSENT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.CONSENT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    // A previous grant must never turn a preview or a legacy mirror into production traffic.
    for (const origin of [LOCAL, 'https://fedormilovanov.github.io', 'https://preview.gospod-bog.ru', 'https://gospod-bog.ru.example.org', 'https://gospod-bog.ru:8443']) {
      const preview = await browser.newContext({ serviceWorkers: 'block' });
      await interceptProvider(preview, origin);
      await preview.addInitScript(() => localStorage.setItem('gb.analytics-consent.v1',
        JSON.stringify({ version: 1, analytics: true, webvisor: true })));
      const page = await preview.newPage();
      const [response, runtime] = await Promise.all([
        page.goto(origin + '/about/', { waitUntil: 'load' }),
        page.waitForResponse(r => new URL(r.url()).pathname === '/js/site-consent.js'),
      ]);
      assert.equal(runtime.status(), 200);
      assert.equal(response.status(), 200);
      assert.equal(await page.locator('script[data-gb-consent-runtime]').count(), 1);
      assert.equal(await page.evaluate(() => typeof window.GBConsent), 'undefined', origin);
      assert.equal(await page.locator('.gb-consent, .gb-consent__manage, script[data-gb-metrika]').count(), 0, origin);
      assert.equal(hits.length, 0, origin + ' must not start a provider');
      await preview.close();
    }

    const appContext = await browser.newContext({ serviceWorkers: 'block' });
    await interceptProvider(appContext);
    const appPage = await appContext.newPage();
    await appPage.goto(BASE + '/konfessii/russkij-baptizm/_app/', { waitUntil: 'domcontentloaded' });
    assert.equal(await appPage.locator('.gb-consent, .gb-consent__manage').count(), 0, 'standalone CSP-restricted 3D app does not promise unavailable analytics consent');
    assert.equal(hits.length, 0, 'standalone app makes no provider request');
    await appPage.goto(BASE + '/konfessii/russkij-baptizm/', { waitUntil: 'domcontentloaded' });
    await appPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    const embeddedApp = appPage.frameLocator('#appframe');
    await embeddedApp.locator('body').waitFor({ state: 'visible' });
    assert.equal(await embeddedApp.locator('.gb-consent, .gb-consent__manage').count(), 0, 'embedded 3D app does not duplicate the parent consent UI');
    assert.equal(await appPage.locator('.gb-consent').isVisible(), true, 'embedding host retains its own site consent UI');
    assert.equal(hits.length, 0, 'standalone and embedded app remain provider-silent before consent');
    await appContext.close();

    // Atlas regression: the first-visit consent region must stay at the page
    // level, not become an implicit child track inside its CSS Grid workspace.
    const atlasContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 950 } });
    await interceptProvider(atlasContext);
    const atlasPage = await atlasContext.newPage();
    await atlasPage.goto(BASE + '/map/', { waitUntil: 'domcontentloaded' });
    await atlasPage.waitForSelector('#atlasApp[data-runtime-ready="1"][data-layout-profile="desktop"]', { timeout: 20_000 });
    await atlasPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    const atlasBefore = await atlasPage.evaluate(() => {
      const workspace = document.querySelector('.atlas-workspace');
      const main = document.querySelector('.atlas-main');
      const zoom = document.querySelector('#atlasZoomIn');
      const rect = zoom.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        consentInsideWorkspace: Boolean(workspace?.contains(document.querySelector('.gb-consent'))),
        mainWidth: main?.getBoundingClientRect().width || 0,
        zoomHit: Boolean(hit && (hit === zoom || zoom.contains(hit))),
        viewBox: document.querySelector('#atlasCanvas')?.getAttribute('viewBox') || '',
      };
    });
    assert.equal(atlasBefore.consentInsideWorkspace, false, 'page-level consent must not create an Atlas workspace grid item');
    assert.ok(atlasBefore.mainWidth > 1100, 'Atlas desktop main retains its real grid width with undecided consent');
    assert.equal(atlasBefore.zoomHit, true, 'Atlas zoom target remains hit-testable with undecided consent');
    await atlasPage.locator('#atlasZoomIn').click();
    await atlasPage.waitForFunction(before => document.querySelector('#atlasCanvas')?.getAttribute('viewBox') !== before, atlasBefore.viewBox);
    const atlasNode = atlasPage.locator('.atlas-node:not(.is-filtered-out)').first();
    await atlasNode.click();
    await atlasPage.waitForSelector('#atlasApp.has-detail #atlasDetail.is-open .atlas-detail__content:not([hidden])', { timeout: 10_000 });
    await atlasContext.close();

    // The runtime's fail-closed SSR recovery must also retain usable geometry
    // when the page-level banner is present on a compact viewport.
    const atlasRecoveryContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await interceptProvider(atlasRecoveryContext);
    const atlasRecoveryPage = await atlasRecoveryContext.newPage();
    await atlasRecoveryPage.route('**/data/relations.compiled.json', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"forced compiled relation failure"}' }));
    await atlasRecoveryPage.goto(BASE + '/map/', { waitUntil: 'domcontentloaded' });
    await atlasRecoveryPage.waitForSelector('#atlasApp[data-runtime-error="1"][data-view="list"]', { timeout: 20_000 });
    const atlasRecovery = await atlasRecoveryPage.evaluate(() => {
      const list = document.querySelector('#atlasListView');
      const rect = list?.getBoundingClientRect();
      return {
        consentOutsideWorkspace: !document.querySelector('.atlas-workspace')?.contains(document.querySelector('.gb-consent')),
        listVisible: Boolean(list && !list.hidden && getComputedStyle(list).display !== 'none'),
        listHeight: rect?.height || 0,
        listLinks: list?.querySelectorAll('[data-list-node] a[href]').length || 0,
      };
    });
    assert.equal(atlasRecovery.consentOutsideWorkspace, true, 'mobile recovery consent remains outside the Atlas grid');
    assert.equal(atlasRecovery.listVisible, true, 'Atlas recovery list remains rendered with undecided consent');
    assert.ok(atlasRecovery.listHeight > 300, 'Atlas mobile recovery list retains its usable rendered height');
    assert.ok(atlasRecovery.listLinks > 0, 'Atlas recovery keeps compiled-content links');
    await atlasRecoveryContext.close();

    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      window.__gbNativeConsentSetItem = (key, value) => setItem.call(localStorage, key, value);
    });
    await interceptProvider(context);
    const page = await context.newPage();
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.locator('.gb-consent__card').waitFor({ state: 'visible' });
    const consentTitle = page.locator('#gb-consent-title');
    assert.equal(await consentTitle.evaluate(node => node.tagName), 'H2', 'consent title retains its semantic heading level');
    assert.equal(await page.locator('.gb-consent').getAttribute('aria-labelledby'), 'gb-consent-title', 'consent region is programmatically named by its title');
    assert.equal(await consentTitle.locator('.heading-anchor').count(), 0, 'consent runtime heading is not given an editorial permalink');
    assert.equal(await page.locator('.gb-consent__manage').isVisible(), false, 'saved-choice management control is truly hidden before an initial decision');
    assert.equal(await page.locator('.gb-consent').getAttribute('aria-modal'), null, 'consent is a non-blocking banner, not a forced modal');
    assert.equal(await page.locator('.gb-consent').evaluate(node => getComputedStyle(node).position), 'relative', 'first-visit consent stays in document flow instead of covering page controls');
    await page.evaluate(() => {
      const probe = document.createElement('button');
      probe.id = 'consent-underlay-probe';
      probe.textContent = 'Underlying page control';
      probe.style.cssText = 'position:fixed;left:50%;bottom:16px;z-index:10;min-height:44px;transform:translateX(-50%)';
      probe.addEventListener('click', () => { window.__consentUnderlayClicked = true; });
      document.body.appendChild(probe);
    });
    await page.getByRole('button', { name: 'Underlying page control' }).click();
    assert.equal(await page.evaluate(() => window.__consentUnderlayClicked), true, 'page control at the former fixed-banner hit area remains clickable while consent is visible');

    const quizContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await interceptProvider(quizContext);
    const quizPage = await quizContext.newPage();
    await quizPage.goto(BASE + '/articles/dzhon-gill-chast-1-chelovek/', { waitUntil: 'domcontentloaded' });
    const quizSurface = quizPage.locator('#gbAnalyticsStudy');
    await quizSurface.waitFor({ state: 'visible' });
    await quizPage.waitForFunction(() => document.querySelector('#gbAnalyticsStudy')?.dataset.gbStudyReady === '1');
    await quizSurface.locator(':scope > summary').click();
    assert.equal(await quizSurface.evaluate(node => node.open), true, 'quiz disclosure opens through its native summary control');
    await quizPage.waitForTimeout(100);
    const quizInitialState = await quizPage.evaluate(() => {
      const root = document.querySelector('#gbAnalyticsStudy');
      const screen = root?.querySelector('#gbAnalyticsQuiz');
      const answer = screen?.querySelector('.gb-study-options button');
      const rect = answer?.getBoundingClientRect();
      return {
        open: root?.open, hidden: root?.hidden, ready: root?.dataset.gbStudyReady,
        parent: root?.parentElement?.id || root?.parentElement?.className || root?.parentElement?.tagName,
        screenHtml: screen?.innerHTML.slice(0, 700),
        answerVisible: Boolean(answer && rect?.width && rect?.height && getComputedStyle(answer).visibility !== 'hidden'),
      };
    });
    assert.equal(quizInitialState.answerVisible, true, `quiz answer controls did not render visibly: ${JSON.stringify(quizInitialState)}`);
    const quizProviderBaseline = hits.length;
    const chooseQuizAnswer = async (method, index) => {
      const answer = quizPage.locator('.gb-study-options button').first();
      await answer.waitFor({ state: 'visible' });
      if (method === 'mouse') await answer.click();
      else {
        await answer.focus();
        await quizPage.keyboard.press(method);
      }
      await quizPage.locator('.gb-study-feedback').waitFor({ state: 'visible' });
      assert.equal(hits.length, quizProviderBaseline, `quiz ${method} answer ${index} before grant makes no provider request`);
      if (index < 3) {
        await quizPage.locator('.gb-study-next').first().click();
        await quizPage.locator('.gb-study-options button').first().waitFor({ state: 'visible' });
      }
    };
    await chooseQuizAnswer('mouse', 1);
    await chooseQuizAnswer('Enter', 2);
    await chooseQuizAnswer('Space', 3);

    await quizPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    await quizPage.getByRole('button', { name: 'Разрешить аналитику' }).click();
    await quizPage.waitForFunction(() => window.GBConsent.get().analytics === true
      && document.querySelector('script[data-gb-metrika]')
      && window.__gbProviderLifecycle?.active === true);
    assert.ok(hits.length > quizProviderBaseline, 'explicit grant loads the consent-gated provider fixture');
    const grantedProviderBaseline = hits.length;
    await quizPage.locator('.gb-study-next').first().click();
    await quizPage.locator('.gb-study-options button').first().waitFor({ state: 'visible' });
    const grantedAnswer = quizPage.locator('.gb-study-options button').first();
    await grantedAnswer.focus();
    await quizPage.keyboard.press('Enter');
    await quizPage.locator('.gb-study-feedback').waitFor({ state: 'visible' });
    assert.equal(hits.length, grantedProviderBaseline, 'quiz interaction after grant emits no event-specific duplicate provider request');

    await quizPage.locator('.gb-consent__manage').click();
    await quizPage.getByRole('button', { name: 'Отклонить' }).click();
    await quizPage.waitForFunction(() => window.GBConsent.get().analytics === false);
    const revokedProviderBaseline = hits.length;
    await quizPage.locator('.gb-study-next').first().click();
    await quizPage.getByRole('button', { name: 'Пройти по статье ещё раз' }).click();
    await quizPage.locator('.gb-study-options button').first().waitFor({ state: 'visible' });
    const revokedAnswer = quizPage.locator('.gb-study-options button').first();
    await revokedAnswer.focus();
    await quizPage.keyboard.press('Space');
    await quizPage.locator('.gb-study-feedback').waitFor({ state: 'visible' });
    assert.equal(hits.length, revokedProviderBaseline, 'quiz mouse/keyboard interactions after revoke issue no provider requests');
    await quizContext.close();
    // Isolate the following fresh-profile consent lifecycle assertions from the
    // intentional SDK load measured in the quiz grant/revoke scenario above.
    hits.splice(0, hits.length);
    await page.locator('#gb-consent-analytics').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'gb-consent-webvisor', 'keyboard Tab traverses the consent choices in order');
    await page.keyboard.press('Tab');
    assert.equal((await page.locator('.gb-consent__actions button').first().evaluate(node => node === document.activeElement)), true, 'keyboard focus proceeds to refusal before acceptance');
    await page.getByRole('button', { name: 'Underlying page control' }).focus();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.gb-consent').isVisible(), true, 'Escape owned by an independent page control leaves first-visit consent visible');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'consent-underlay-probe', 'independent Escape does not steal page-control focus');
    await page.locator('#consent-underlay-probe').evaluate(node => node.remove());

    const printPage = await context.newPage();
    await printPage.goto(BASE + '/articles/kod-da-vinchi/', { waitUntil: 'domcontentloaded' });
    await printPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    await printPage.emulateMedia({ media: 'print' });
    const printControls = await printPage.evaluate(() => ['.gb-consent', '.gb-consent__manage'].map(selector => {
      const node = document.querySelector(selector);
      return { selector, display: getComputedStyle(node).display, rects: node.getClientRects().length };
    }));
    assert.deepEqual(printControls.map(item => item.display), ['none', 'none'], 'fresh-profile consent UI is excluded from print media');
    assert.deepEqual(printControls.map(item => item.rects), [0, 0], 'fresh-profile consent UI has no printed layout boxes');
    const textWithConsent = await printPage.locator('body').innerText();
    assert.doesNotMatch(textWithConsent, /Настройки аналитики|Разрешить Яндекс Метрику|Настройки приватности/, 'consent labels are absent from print-visible text');
    const printCounts = {};
    for (const format of ['A4', 'Letter']) {
      const pdf = await printPage.pdf({ format, printBackground: true });
      printCounts[format] = pdfPageCount(pdf);
      assert.ok(printCounts[format] > 0, format + ' fresh-profile print produced no pages');
    }
    await printPage.locator('.gb-consent, .gb-consent__manage').evaluateAll(nodes => nodes.forEach(node => node.remove()));
    assert.equal(await printPage.locator('body').innerText(), textWithConsent, 'print-visible text is unchanged when consent UI is absent');
    for (const format of ['A4', 'Letter']) {
      const pdf = await printPage.pdf({ format, printBackground: true });
      assert.equal(pdfPageCount(pdf), printCounts[format], format + ' page count is unchanged without consent UI');
    }
    await printPage.close();

    const appShellContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await interceptProvider(appShellContext);
    const appShellPage = await appShellContext.newPage();
    const appShellHitBaseline = hits.length;
    await appShellPage.goto(BASE + '/konfessii/russkij-baptizm/', { waitUntil: 'domcontentloaded' });
    await appShellPage.locator('#appframe').waitFor({ state: 'attached' });
    await appShellPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    await appShellPage.frameLocator('#appframe').locator('body').waitFor({ state: 'attached' });
    const appShellBefore = await appShellPage.evaluate(() => ({ stageHeight: document.querySelector('.stage').getBoundingClientRect().height, uiPosition: getComputedStyle(document.querySelector('.gb-consent')).position, viewportHeight: innerHeight }));
    assert.equal(appShellBefore.uiPosition, 'fixed', 'compact consent controls stay out of flex sizing in the full-viewport map shell');
    assert.ok(appShellBefore.stageHeight >= appShellBefore.viewportHeight - 100, 'interactive map stage retains almost the full viewport: ' + JSON.stringify(appShellBefore));
    assert.deepEqual(await appShellPage.frameLocator('#appframe').locator('body').evaluate(node => ({ consent: typeof window.GBConsent, panelCount: document.querySelectorAll('.gb-consent').length, trackerScripts: document.querySelectorAll('script[data-gb-metrika]').length })), { consent: 'undefined', panelCount: 0, trackerScripts: 0 }, 'nested app frame defers global consent ownership to its top-level shell');
    await appShellPage.getByRole('button', { name: 'Отклонить' }).click();
    const appShellAfter = await appShellPage.evaluate(() => document.querySelector('.stage').getBoundingClientRect().height);
    assert.ok(Math.abs(appShellAfter - appShellBefore.stageHeight) < 1, 'accept/refusal changes cannot resize the 3D map stage');
    assert.equal(hits.length, appShellHitBaseline, 'first-visit app-shell refusal sends no tracker request from parent or frame');
    await appShellContext.close();

    await page.waitForTimeout(150);
    assert.equal(hits.length, 0, 'no tracker request before a choice');
    await page.getByRole('button', { name: 'Отклонить' }).click();
    assert.equal(await page.locator('.gb-consent__manage').evaluate(node => node === document.activeElement), true, 'successful first-visit refusal restores focus to the visible privacy control');
    assert.deepEqual(await page.evaluate(() => window.GBConsent.get()), { analytics: false, webvisor: false });
    assert.equal(await page.evaluate(() => localStorage.getItem('gb.analytics-consent.v1')), '{"version":1,"analytics":false,"webvisor":false}');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.gb-consent').isVisible(), false, 'refusal persists');
    assert.equal(await page.locator('.gb-consent__manage').evaluate(node => getComputedStyle(node).position), 'static', 'privacy settings stay in page flow and cannot occlude fixed route controls');
    assert.equal(hits.length, 0, 'refusal blocks requests across reload');

    const privacyButtonHit = await page.getByRole('button', { name: 'Настройки приватности' }).evaluate(node => {
      const rect = node.getBoundingClientRect(); const x = rect.left + rect.width / 2; const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, hit: hit && hit.outerHTML.slice(0, 240), rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } };
    });
    assert.match(privacyButtonHit.hit || '', /gb-consent__manage/, 'privacy settings control is not occluded: ' + JSON.stringify(privacyButtonHit));
    const privacyOpener = page.getByRole('button', { name: 'Настройки приватности' });
    await privacyOpener.click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.gb-consent').isVisible(), false, 'Escape closes settings when focus is inside the consent panel');
    assert.equal(await privacyOpener.evaluate(node => node === document.activeElement), true, 'closing settings restores focus to the exact opener');
    await privacyOpener.click();
    await page.locator('#gb-consent-analytics').check();
    assert.equal(await page.locator('#gb-consent-webvisor').isChecked(), false, 'Webvisor is off by default');
    await page.getByRole('button', { name: 'Сохранить выбор' }).click();
    await page.waitForTimeout(250);
    assert.equal(await privacyOpener.evaluate(node => node === document.activeElement), true, 'successful settings save restores focus to the exact opener');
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
    assert.deepEqual(await page.evaluate(() => ({ active: window.__gbProviderLifecycle.active, destructCount: window.__gbProviderLifecycle.destructCount })), { active: false, destructCount: 1 }, 'cross-tab revoke directly destructs the already-running provider once');
    assert.equal(await page.evaluate(() => window.__gbProviderEmit()), false, 'an already-running provider cannot emit autonomous activity after cross-tab revoke');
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

    const webvisorBaseline = hits.length;
    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.locator('#gb-consent-analytics').check();
    await page.locator('#gb-consent-webvisor').check();
    await page.getByRole('button', { name: 'Сохранить выбор' }).click();
    try {
      await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === true, undefined, { timeout: 5000 });
    } catch (error) {
      const state = await page.evaluate(() => ({ consent: window.GBConsent.get(), stored: localStorage.getItem('gb.analytics-consent.v1'), init: window.__gbMetrikaInit, queue: window.__gbMetrikaQueue, scriptCount: document.querySelectorAll('script[data-gb-metrika]').length }));
      throw new Error('Webvisor opt-in did not initialize: ' + JSON.stringify({ state, hits: hits.slice(webvisorBaseline) }) + '; ' + error.message);
    }
    await secondTab.waitForFunction(() => window.__gbMetrikaInit?.webvisor === true);
    assert.equal(hits.length, webvisorBaseline + 2, 'Webvisor opt-in loads only after separate affirmative choice in each active tab');
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'first affirmative choice sends one pageview');
    assert.equal(await secondTab.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'second tab sends one pageview after grant');
    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.locator('#gb-consent-webvisor').uncheck();
    await page.getByRole('button', { name: 'Сохранить выбор' }).click();
    await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    await secondTab.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    assert.equal(hits.length, webvisorBaseline + 4, 'Webvisor opt-out after SDK readiness reloads effective config in both tabs');
    assert.deepEqual(await page.evaluate(() => window.GBConsent.get()), { analytics: true, webvisor: false });
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 0, 'Webvisor reconfiguration does not duplicate pageviews');
    assert.equal(await secondTab.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 0, 'cross-tab Webvisor update does not duplicate pageviews');
    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.locator('#gb-consent-webvisor').check();
    await page.getByRole('button', { name: 'Сохранить выбор' }).click();
    await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === true);
    await secondTab.waitForFunction(() => window.__gbMetrikaInit?.webvisor === true);
    assert.equal(hits.length, webvisorBaseline + 6, 'Webvisor opt-in after SDK readiness reloads effective config in both tabs');
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 0, 'second Webvisor reconfiguration remains pageview-deduplicated');
    assert.equal(await secondTab.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 0, 'cross-tab Webvisor reconfiguration remains pageview-deduplicated');
    await page.getByRole('button', { name: 'Настройки приватности' }).click();
    await page.getByRole('button', { name: 'Отклонить' }).click();
    await page.evaluate(() => {
      dispatchEvent(new PopStateEvent('popstate'));
      dispatchEvent(new HashChangeEvent('hashchange'));
      document.dispatchEvent(new Event('astro:page-load'));
      window.ym(108779157, 'hit', location.href, { title: document.title });
    });
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 0, 'no pageview commands after explicit revocation');
    assert.equal(hits.length, webvisorBaseline + 6, 'no provider requests after explicit revocation');

    const regrantBaseline = hits.length;
    await page.evaluate(() => window.GBConsent.set(true, false));
    await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    assert.equal(await page.evaluate(() => window.__gbMetrikaQueue.filter(args => args[0] === 108779157 && args[1] === 'hit').length), 1, 'regrant on the same URL sends exactly one fresh pageview');
    assert.equal(await page.evaluate(() => window.__gbProviderLifecycle.active && window.__gbProviderLifecycle.initCount), 1, 'regrant creates one fresh active provider generation');
    assert.equal(hits.length, regrantBaseline + 2, 'regrant loads one SDK in each of two already-open tabs');
    const sessionStorageBaseline = hits.length;
    console.log('CONSENT_PHASE: sessionStorage iframe clear setup');
    // Stage 1 — install listeners and flags synchronously, with no iframe yet.
    // Keeping this evaluate free of `await` avoids closing the page execution
    // context (an async evaluate that awaits a promise inside the browser
    // tears down the context and yields "Target page, context or browser has
    // been closed").
    await page.evaluate(() => {
      window.__gbSessionStorageEvents = [];
      window.__gbSessionStorageClearCompleted = false;
      window.__gbSessionStorageWasCleared = false;
      window.addEventListener('storage', event => {
        if (event.storageArea === sessionStorage) window.__gbSessionStorageEvents.push({ key: event.key, newValue: event.newValue });
      });
      window.addEventListener('message', event => {
        if (event.origin === location.origin && event.data?.type === 'consent-session-storage-clear-complete') {
          window.__gbSessionStorageClearCompleted = true;
          window.__gbSessionStorageWasCleared = event.data.cleared === true;
        }
      });
    });
    // Stage 2 — create the same-origin about:blank iframe synchronously.
    // about:blank inherits the parent origin, so the parent may read its
    // sessionStorage without a SecurityError. No await here: awaiting a load
    // promise inside page.evaluate is what closed the execution context.
    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      frame.id = 'gb-session-storage-negative-control';
      frame.style.position = 'fixed';
      frame.style.width = '0';
      frame.style.height = '0';
      frame.style.border = '0';
      frame.src = 'about:blank';
      document.body.appendChild(frame);
    });
    // Stage 3 — wait (from Node) for the frame storage to be reachable, then run
    // the clear inside a separate synchronous evaluate. Splitting the wait out
    // of the evaluate is the whole fix.
    await page.waitForFunction(() => {
      const frame = document.getElementById('gb-session-storage-negative-control');
      return !!(frame && frame.contentWindow && frame.contentWindow.sessionStorage);
    }, undefined, { timeout: 5000 }).catch(error => { throw new Error(`sessionStorage negative-control iframe never exposed storage: ${error.message}`); });
    await page.evaluate(() => {
      const frame = document.getElementById('gb-session-storage-negative-control');
      const win = frame.contentWindow;
      win.sessionStorage.setItem('consent-negative-control', 'present');
      win.sessionStorage.clear();
      win.parent.postMessage({
        type: 'consent-session-storage-clear-complete',
        cleared: win.sessionStorage.length === 0,
      }, location.origin);
      frame.remove();
    });
    console.log('CONSENT_PHASE: sessionStorage iframe clear observed');
    // Chromium does not necessarily dispatch sessionStorage events from a
    // nested browsing context to its parent. The postMessage handshake proves
    // the real clear ran; if a browser does deliver a storage event, the grant
    // and active SDK must still survive it.
    await page.waitForFunction(() => window.__gbSessionStorageClearCompleted === true);
    await page.waitForTimeout(50);
    assert.equal(await page.evaluate(() => window.__gbSessionStorageWasCleared), true, 'same-origin iframe confirmed its sessionStorage is empty');
    assert.deepEqual(await page.evaluate(() => window.GBConsent.get()), { analytics: true, webvisor: false }, 'same-origin iframe sessionStorage.clear does not revoke localStorage consent');
    assert.equal(await page.evaluate(() => window.__gbProviderLifecycle.active), true, 'sessionStorage.clear leaves the granted analytics provider active');
    assert.equal(hits.length, sessionStorageBaseline, 'sessionStorage.clear causes no provider reload or request');
    await page.evaluate(() => window.GBConsent.set(false, false));
    assert.deepEqual(await page.evaluate(() => ({ active: window.__gbProviderLifecycle.active, destructCount: window.__gbProviderLifecycle.destructCount })), { active: false, destructCount: 1 }, 'same-tab refusal destructs the fresh provider generation exactly once');

    await page.evaluate(() => window.GBConsent.set(true, false));
    await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    await secondTab.waitForFunction(() => window.GBConsent.get().analytics === true);
    const removeGrantedHits = hits.length;
    await secondTab.evaluate(() => localStorage.removeItem('gb.analytics-consent.v1'));
    await page.waitForFunction(() => window.GBConsent.get().analytics === false);
    assert.equal(await secondTab.evaluate(() => window.GBConsent.get().analytics), false, 'removeItem revokes every live tab');
    await page.evaluate(() => { history.pushState({}, '', '/about/'); document.dispatchEvent(new Event('astro:page-load')); });
    await secondTab.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await secondTab.evaluate(() => window.GBConsent.get().analytics), false, 'removeItem remains denied after reload');
    assert.equal(hits.length, removeGrantedHits, 'removeItem, SPA navigation and reload send no additional provider requests');

    await page.evaluate(() => window.GBConsent.set(true, false));
    await page.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    await secondTab.waitForFunction(() => window.GBConsent.get().analytics === true);
    const clearGrantedHits = hits.length;
    await secondTab.evaluate(() => localStorage.clear());
    await page.waitForFunction(() => window.GBConsent.get().analytics === false);
    assert.equal(await secondTab.evaluate(() => window.GBConsent.get().analytics), false, 'clear revokes every live tab');
    await page.evaluate(() => { history.pushState({}, '', '/articles/kod-da-vinchi/'); document.dispatchEvent(new Event('astro:page-load')); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await page.evaluate(() => window.GBConsent.get().analytics), false, 'clear remains denied after reload');
    assert.equal(hits.length, clearGrantedHits, 'clear, SPA navigation and reload send no additional provider requests');

    for (const malformed of ['{}', JSON.stringify({ version: 2, analytics: true }), JSON.stringify({ version: 1, analytics: 'true' })]) {
      await page.evaluate(() => window.GBConsent.set(true, false));
      await page.waitForFunction(() => window.GBConsent.get().analytics === true);
      await secondTab.waitForFunction(() => window.GBConsent.get().analytics === true);
      const malformedBaseline = hits.length;
      await secondTab.evaluate(serialized => {
        // A real localStorage write in this tab must notify the other document
        // through the browser-generated cross-document StorageEvent. Never
        // fabricate a same-document event: browsers do not do that in reality.
        window.__gbNativeConsentSetItem('gb.analytics-consent.v1', serialized);
      }, malformed);
      await page.waitForFunction(() => window.GBConsent.get().analytics === false);
      assert.equal(await secondTab.evaluate(() => window.GBConsent.get().analytics), true, 'writer tab keeps its in-memory decision until reload; the other tab fails closed on the real storage event');
      await page.evaluate(() => { history.pushState({}, '', '/about/'); document.dispatchEvent(new Event('astro:page-load')); });
      await secondTab.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(await secondTab.evaluate(() => window.GBConsent.get().analytics), false, 'invalid stored schema denies the writer tab after a document reload');
      assert.equal(hits.length, malformedBaseline, 'malformed consent record and later navigation cause no provider request');
    }

    const acceptHitBaseline = hits.length;
    const acceptContext = await browser.newContext({ serviceWorkers: 'block' });
    await interceptProvider(acceptContext);
    const acceptPage = await acceptContext.newPage();
    await acceptPage.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await acceptPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    await acceptPage.locator('#gb-consent-webvisor').check();
    await acceptPage.getByRole('button', { name: 'Разрешить аналитику' }).click();
    await acceptPage.waitForFunction(() => window.__gbMetrikaInit?.webvisor === true);
    assert.deepEqual(await acceptPage.evaluate(() => window.GBConsent.get()), { analytics: true, webvisor: true }, 'Accept preserves the independent Webvisor checkbox choice');
    assert.equal(hits.length, acceptHitBaseline + 1, 'accept opt-in makes one provider request');
    await acceptContext.close();

    const storageFailureBaseline = hits.length;
    const blockedStorage = await browser.newContext({ serviceWorkers: 'block' });
    await blockedStorage.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('storage blocked'); } }));
    await interceptProvider(blockedStorage);
    const privatePage = await blockedStorage.newPage();
    await privatePage.goto(BASE + '/articles/kod-da-vinchi/', { waitUntil: 'domcontentloaded' });
    await privatePage.locator('.gb-consent__card').waitFor({ state: 'visible' });
    assert.equal(await privatePage.evaluate(() => window.GBConsent.get().analytics), false, 'storage failure defaults closed');
    assert.equal((await privatePage.locator('script[data-gb-metrika]').count()), 0);
    await privatePage.getByRole('button', { name: 'Разрешить аналитику' }).click();
    assert.equal(await privatePage.locator('.gb-consent').isVisible(), true, 'failed durable save does not dismiss the decision UI');
    assert.match(await privatePage.locator('.gb-consent__status').textContent(), /не удалось надёжно сохранить|не сохранён/i, 'user is told the consent choice was not persisted');
    assert.equal(await privatePage.evaluate(() => window.GBConsent.get().analytics), false, 'failed storage write remains denied in memory');
    assert.equal(hits.length, storageFailureBaseline, 'storage failure causes no provider request');

    const throwingStorage = await browser.newContext({ serviceWorkers: 'block' });
    await throwingStorage.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      const removeItem = Storage.prototype.removeItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'gb.analytics-consent.v1') throw new Error('storage write blocked');
        return setItem.call(this, key, value);
      };
      Storage.prototype.removeItem = function (key) {
        if (key === 'gb.analytics-consent.v1') throw new Error('storage remove blocked');
        return removeItem.call(this, key);
      };
    });
    await interceptProvider(throwingStorage);
    const throwingPage = await throwingStorage.newPage();
    await throwingPage.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const throwingResult = await throwingPage.evaluate(() => ({ saved: window.GBConsent.set(true, false), consent: window.GBConsent.get(), sdk: document.querySelectorAll('script[data-gb-metrika]').length }));
    assert.equal(throwingResult.saved, false, 'storage exception is reported as non-durable');
    assert.deepEqual(throwingResult.consent, { analytics: false, webvisor: false }, 'storage exception keeps current tab denied');
    assert.equal(throwingResult.sdk, 0, 'storage exception cannot start analytics');
    await throwingPage.getByRole('button', { name: 'Отклонить' }).click();
    assert.equal(await throwingPage.locator('.gb-consent').isVisible(), true, 'failed durable refusal does not dismiss the consent UI');
    assert.match(await throwingPage.locator('.gb-consent__status').textContent(), /отказ действует в этой вкладке, но не сохранён/i, 'user is told that refusal is not durable');

    const noOpStorage = await browser.newContext({ serviceWorkers: 'block' });
    await noOpStorage.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'gb.analytics-consent.v1') return;
        return setItem.call(this, key, value);
      };
    });
    await interceptProvider(noOpStorage);
    const noOpPage = await noOpStorage.newPage();
    await noOpPage.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const noOpResult = await noOpPage.evaluate(() => ({ saved: window.GBConsent.set(true, false), consent: window.GBConsent.get(), sdk: document.querySelectorAll('script[data-gb-metrika]').length }));
    assert.equal(noOpResult.saved, false, 'silent storage no-op is detected by read-back');
    assert.deepEqual(noOpResult.consent, { analytics: false, webvisor: false }, 'silent storage no-op keeps current tab denied');
    assert.equal(noOpResult.sdk, 0, 'silent storage no-op cannot start analytics');
    assert.equal(hits.length, storageFailureBaseline, 'storage write failures cause no provider request');

    const silentRevokeContext = await browser.newContext({ serviceWorkers: 'block' });
    await silentRevokeContext.addInitScript(() => {
      const key = 'gb.analytics-consent.v1';
      const nativeSetItem = Storage.prototype.setItem;
      const nativeRemoveItem = Storage.prototype.removeItem;
      nativeSetItem.call(localStorage, key, JSON.stringify({ version: 1, analytics: true, webvisor: false }));
      Storage.prototype.setItem = function (name, value) {
        if (name === key) return;
        return nativeSetItem.call(this, name, value);
      };
      Storage.prototype.removeItem = function (name) {
        if (name === key) return;
        return nativeRemoveItem.call(this, name);
      };
    });
    await interceptProvider(silentRevokeContext);
    const revokePage = await silentRevokeContext.newPage();
    await revokePage.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await revokePage.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    await revokePage.waitForFunction(() => (window.__gbMetrikaQueue || []).some(args => args[1] === 'hit'));
    const revokePeer = await silentRevokeContext.newPage();
    await revokePeer.goto(BASE + '/about/', { waitUntil: 'domcontentloaded' });
    await revokePeer.waitForFunction(() => window.__gbMetrikaInit?.webvisor === false);
    await revokePeer.waitForFunction(() => (window.__gbMetrikaQueue || []).some(args => args[1] === 'hit'));
    assert.equal(await revokePage.evaluate(() => window.__gbProviderLifecycle?.active), true, 'provider double models an active initialized SDK before revocation');
    assert.equal(await revokePeer.evaluate(() => window.__gbProviderLifecycle?.active), true, 'peer tab has an active provider before revocation');
    const silentRevokeBaseline = hits.length;
    await revokePage.getByRole('button', { name: 'Настройки приватности' }).click();
    await revokePage.getByRole('button', { name: 'Отклонить' }).click();
    await revokePage.waitForFunction(() => window.GBConsent.get().analytics === false);
    await revokePeer.waitForFunction(() => window.GBConsent.get().analytics === false);
    assert.deepEqual(await revokePage.evaluate(() => ({ active: window.__gbProviderLifecycle.active, destructCount: window.__gbProviderLifecycle.destructCount })), { active: false, destructCount: 1 }, 'writer tab directly destructs its active provider exactly once on revoke');
    assert.deepEqual(await revokePeer.evaluate(() => ({ active: window.__gbProviderLifecycle.active, destructCount: window.__gbProviderLifecycle.destructCount })), { active: false, destructCount: 1 }, 'peer tab directly destructs its active provider exactly once on revoke');
    assert.equal(await revokePage.evaluate(() => window.__gbProviderEmit()), false, 'revoked provider emits no autonomous activity');
    assert.equal(await revokePeer.evaluate(() => window.__gbProviderEmit()), false, 'peer revoked provider emits no autonomous activity');
    assert.equal(await revokePage.evaluate(() => window.__gbMetrikaQueue.filter(args => args[1] === 'hit').length), 1, 'provider teardown cannot forward an event through the still-open facade');
    assert.equal(await revokePeer.evaluate(() => window.__gbMetrikaQueue.filter(args => args[1] === 'hit').length), 1, 'peer provider teardown cannot forward an event through its facade');
    assert.match(await revokePage.locator('.gb-consent__status').textContent(), /отказ действует в этой вкладке, но не сохранён/i, 'silent write/remove failure is disclosed as non-durable');
    await revokePage.evaluate(() => { history.pushState({}, '', '/articles/kod-da-vinchi/'); document.dispatchEvent(new Event('astro:page-load')); });
    await revokePeer.evaluate(() => { history.pushState({}, '', '/articles/kod-da-vinchi/'); document.dispatchEvent(new Event('astro:page-load')); });
    assert.equal(hits.length, silentRevokeBaseline, 'best-effort channel revocation silences both tabs despite silent storage failure');
    await silentRevokeContext.close();

    const mobileHitBaseline = hits.length;
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
      const mobileContext = await browser.newContext({ serviceWorkers: 'block', viewport, isMobile: true, hasTouch: true });
      await interceptProvider(mobileContext);
      const mobilePage = await mobileContext.newPage();
      await mobilePage.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await mobilePage.locator('.gb-consent__card').waitFor({ state: 'visible' });
      const geometry = await mobilePage.evaluate(() => {
        const card = document.querySelector('.gb-consent__card').getBoundingClientRect();
        const actions = [...document.querySelectorAll('.gb-consent__actions button')].map(button => {
          const { left, top, width, height } = button.getBoundingClientRect();
          const target = document.elementFromPoint(left + width / 2, top + height / 2);
          return {
            width, height,
            reachable: button.contains(target) && !button.disabled,
            fits: button.scrollWidth <= button.clientWidth && button.scrollHeight <= button.clientHeight,
          };
        });
        return { cardLeft: card.left, cardRight: card.right, cardWidth: card.width, cardHeight: card.height,
          actions, innerWidth, scrollWidth: document.documentElement.scrollWidth };
      });
      assert.ok(geometry.cardWidth > 0 && geometry.cardLeft >= 0 && geometry.cardRight <= viewport.width, 'consent banner fits mobile viewport: ' + viewport.width);
      assert.ok(geometry.cardHeight <= viewport.height / 2, 'consent card takes at most half the viewport: ' + geometry.cardHeight + 'px at ' + viewport.width);
      assert.equal(geometry.actions.length, 3, 'all consent choices remain available');
      for (const action of geometry.actions) {
        assert.ok(action.height >= 44 && action.width >= 44 && action.reachable && action.fits, 'visible, unclipped mobile action: ' + JSON.stringify(action));
        assert.ok(Math.abs(action.width - geometry.actions[0].width) < 1, 'equal width for refusal and consent');
      }
      assert.equal(geometry.scrollWidth, geometry.innerWidth, 'consent UI introduces no horizontal overflow: ' + viewport.width);
      assert.equal(hits.length, mobileHitBaseline, 'no provider transport before mobile choice: ' + viewport.width);
      await mobilePage.getByRole('button', { name: 'Отклонить' }).click();
      await mobilePage.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(await mobilePage.evaluate(() => window.GBConsent.get().analytics), false, 'mobile refusal persists: ' + viewport.width);
      assert.equal(hits.length, mobileHitBaseline, 'mobile refusal and reload stay network-silent: ' + viewport.width);
      await mobileContext.close();
    }
    const routeCases = [
      { path: '/hard-texts/kniga-enoha-kotoroy-ne-bylo-kak-raznye-proizvedeniya-stali-korpusom/', width: 360, height: 800, touch: true },
      { path: '/hard-texts/mozhno-li-doveryat-1-enohu-kanonicheskiy-audit/', width: 430, height: 932, touch: true },
      { path: '/articles/dzhon-gill-spravochnik/', width: 1120, height: 800, touch: false },
    ];
    for (const routeCase of routeCases) {
      const routeContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: routeCase.width, height: routeCase.height }, isMobile: routeCase.touch, hasTouch: routeCase.touch });
      await interceptProvider(routeContext);
      const routePage = await routeContext.newPage();
      await routePage.goto(BASE + routeCase.path, { waitUntil: 'domcontentloaded' });
      await routePage.locator('.gb-consent__card').waitFor({ state: 'visible' });
      const tocButton = routePage.locator('#mobPartTocBtn');
      await tocButton.waitFor({ state: 'visible' });
      const hit = await tocButton.evaluate(button => {
        const rect = button.getBoundingClientRect();
        const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return { button: button.outerHTML.slice(0, 180), hit: target && target.outerHTML.slice(0, 220), isTarget: !!target && button.contains(target), rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } };
      });
      assert.equal(hit.isTarget, true, 'fresh-profile consent does not occlude mobile TOC on ' + routeCase.path + ': ' + JSON.stringify(hit));
      if (routeCase.touch) await tocButton.tap(); else await tocButton.click();
      await routePage.waitForFunction(() => document.querySelector('#partTocOverlay')?.getAttribute('aria-hidden') === 'false');
      await routePage.keyboard.press('Escape');
      await routePage.waitForFunction(() => document.querySelector('#partTocOverlay')?.getAttribute('aria-hidden') !== 'false');
      await routePage.getByRole('button', { name: 'Отклонить' }).click();
      await routePage.reload({ waitUntil: 'domcontentloaded' });
      await routePage.locator('.gb-consent__manage').waitFor({ state: 'visible' });
      const savedHit = await tocButton.evaluate(button => {
        const rect = button.getBoundingClientRect();
        const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return { isTarget: !!target && button.contains(target), hit: target && target.outerHTML.slice(0, 220), rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } };
      });
      assert.equal(savedHit.isTarget, true, 'saved refusal settings control does not occlude mobile TOC on ' + routeCase.path + ': ' + JSON.stringify(savedHit));
      if (routeCase.touch) await tocButton.tap(); else await tocButton.click();
      await routePage.waitForFunction(() => document.querySelector('#partTocOverlay')?.getAttribute('aria-hidden') === 'false');
      assert.equal(hits.length, mobileHitBaseline, 'TOC interaction remains provider-silent on ' + routeCase.path);
      await routeContext.close();
    }

    // Keep the Reader's real pointer-leave policy honest across the consent
    // banner's fresh-profile flow and a stored refusal. Delay each late layout
    // switch independently, click the actual illustration, and do not move the
    // pointer while Reader geometry settles.
    for (const consentState of ['fresh', 'refusal']) {
      for (const delayedScript of ['reader_universal_preview.js', 'reader_w57.js']) {
        // The cold-start gate observes the delayed reader request at the
        // network layer (page.route). The production service worker installs
        // and clients.claims during this same first load; once claimed it
        // serves the delayed same-origin script itself and the route never
        // fires (intercepted=false while the script loads 200). This contract
        // asserts no service-worker behavior, so block SW registration here
        // and keep the gate deterministic.
        const coldContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1365, height: 900 } });
        if (consentState === 'refusal') await coldContext.addInitScript(() => {
          localStorage.setItem('gb.analytics-consent.v1', JSON.stringify({ version: 1, analytics: false, webvisor: false }));
        });
        await interceptProvider(coldContext);
        const coldPage = await coldContext.newPage();
        const readerResourceTrace = [];
        const recordReaderResource = (kind, url, detail) => {
          if (!url.includes('/reader-desktop/')) return;
          readerResourceTrace.push({ kind, url, detail });
          if (readerResourceTrace.length > 30) readerResourceTrace.shift();
        };
        coldPage.on('request', request => recordReaderResource('request', request.url(), ''));
        coldPage.on('requestfailed', request => recordReaderResource('requestfailed', request.url(), request.failure()?.errorText || 'unknown'));
        coldPage.on('response', response => recordReaderResource('response', response.url(), String(response.status())));
        // Harness-only observers: they must explain a gate timeout with the
        // page's own state (crash, fallback navigation, runtime errors) instead
        // of leaving the hosted workflow a truncated resource trace.
        const gateConsole = [];
        const gatePageErrors = [];
        const gateNavigations = [];
        let gateCrashed = false;
        const pushCapped = (list, value) => {
          list.push(String(value).slice(0, 240));
          if (list.length > 6) list.shift();
        };
        coldPage.on('console', message => {
          if (message.type() === 'error') pushCapped(gateConsole, message.text());
        });
        coldPage.on('pageerror', error => pushCapped(gatePageErrors, error));
        coldPage.on('crash', () => { gateCrashed = true; });
        coldPage.on('framenavigated', frame => {
          if (frame === coldPage.mainFrame()) pushCapped(gateNavigations, frame.url());
        });
        await coldPage.addInitScript(() => {
          window.__gbReaderColdStartPointerLeaves = [];
          document.addEventListener('pointerleave', event => {
            if (event.target?.closest?.('#gb-figure-v13 .if13-term')) {
              window.__gbReaderColdStartPointerLeaves.push({ pointerType: event.pointerType, x: event.clientX, y: event.clientY });
            }
          }, true);
        });
        let releaseDelayedScript;
        let releaseGate;
        let delayedScriptIntercepted = false;
        const delayedScriptRequested = new Promise(resolve => { releaseGate = resolve; });
        await coldPage.route(`**/${delayedScript}*`, async route => {
          delayedScriptIntercepted = true;
          releaseGate();
          await new Promise(resolve => { releaseDelayedScript = async () => { await route.fallback(); resolve(); }; });
        });
        await coldPage.goto(BASE + '/articles/novoe-serdce/', { waitUntil: 'domcontentloaded' });
        // A missing dynamic request must fail this scenario with actionable
        // context instead of hanging the entire hosted workflow. This bounds
        // only the harness gate; the real intercepted request and delayed
        // geometry lifecycle assertions below remain unchanged.
        let requestGateTimer;
        try {
          await Promise.race([
            delayedScriptRequested,
            new Promise((_, reject) => {
              requestGateTimer = setTimeout(async () => {
                const snapshot = await coldPage.evaluate(() => ({
                  readyState: document.readyState,
                  bodyClasses: document.body ? Array.from(document.body.classList) : [],
                  readerBootstrap: Boolean(window.__gbReaderDesktopDelivery),
                  readerReady: Boolean(document.body?.classList.contains('np-w57-ready')),
                  readerStyles: Array.from(document.querySelectorAll('link[data-gb-reader-desktop-css]')).map(link => ({
                    href: link.href, media: link.media, loaded: Boolean(link.sheet),
                  })),
                  readerScripts: Array.from(document.scripts).map(script => script.src).filter(src => src.includes('/reader-desktop/')),
                  readerResources: performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/reader-desktop/')),
                })).catch(error => ({ snapshotError: error.message }));
                // The hosted workflow annotation truncates long messages, so
                // emit the decisive state first (page/crash/navigation/snapshot)
                // and print standalone diagnostic lines the workflow can ship
                // as separate annotations.
                const compactSnapshot = {
                  ...snapshot,
                  ...(snapshot.readerStyles ? { readerStylesLoaded: snapshot.readerStyles.filter(link => link.loaded).length + '/' + snapshot.readerStyles.length } : {}),
                };
                delete compactSnapshot.readerStyles;
                if (compactSnapshot.readerResources) {
                  compactSnapshot.readerResources = compactSnapshot.readerResources.slice(-8);
                }
                const diagnostics = {
                  page: coldPage.url(),
                  intercepted: delayedScriptIntercepted,
                  crashed: gateCrashed,
                  navigations: gateNavigations,
                  snapshot: compactSnapshot,
                  consoleErrors: gateConsole,
                  pageErrors: gatePageErrors,
                };
                const scriptTrace = readerResourceTrace.filter(entry => entry.url.includes('.js'));
                console.log('READER_GATE_DIAG: ' + JSON.stringify(diagnostics));
                console.log('READER_GATE_DIAG: scripttrace=' + JSON.stringify(scriptTrace));
                reject(new Error(
                  `Reader cold-start request was not intercepted within 45000ms: route=/articles/novoe-serdce/ consent=${consentState} delayedScript=${delayedScript} ` +
                  `page=${diagnostics.page} intercepted=${delayedScriptIntercepted} crashed=${gateCrashed} navigations=${JSON.stringify(gateNavigations)} ` +
                  `snapshot=${JSON.stringify(compactSnapshot)} console=${JSON.stringify(gateConsole)} pageerrors=${JSON.stringify(gatePageErrors)} ` +
                  `trace=${JSON.stringify(readerResourceTrace)}`
                ));
              }, 45000);
            }),
          ]);
        } finally {
          clearTimeout(requestGateTimer);
        }
        if (consentState === 'fresh') await coldPage.locator('.gb-consent__card').waitFor({ state: 'visible' });
        const illustrationButton = coldPage.locator('#gb-figure-v13 .if13-toggle').first();
        await illustrationButton.waitFor({ state: 'visible' });
        await illustrationButton.scrollIntoViewIfNeeded();
        const start = await illustrationButton.evaluate(button => {
          const rect = button.getBoundingClientRect();
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, scrollY, ready: document.body.classList.contains('np-w57-ready') };
        });
        await coldPage.mouse.move(start.x, start.y);
        await coldPage.mouse.down();
        await coldPage.mouse.up();
        assert.equal(await illustrationButton.getAttribute('aria-pressed'), 'true', `${consentState}/${delayedScript}: real click activates illustration before delayed layout`);
        await releaseDelayedScript();
        await coldPage.waitForFunction(() => document.body.classList.contains('np-w57-ready'));
        await coldPage.waitForTimeout(1100);
        const settled = await coldPage.evaluate(({ x, y }) => {
          const button = document.querySelector('#gb-figure-v13 .if13-toggle');
          const rect = button?.getBoundingClientRect();
          const hit = document.elementFromPoint(x, y);
          return {
            pressed: button?.getAttribute('aria-pressed'),
            rect: rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            scrollY,
            hit: hit?.className || hit?.tagName || null,
            pointerLeaves: window.__gbReaderColdStartPointerLeaves,
          };
        }, start);
        assert.equal(settled.pressed, 'true', `${consentState}/${delayedScript}: geometry-only pointerleave must not reset active illustration: ${JSON.stringify({ start, settled })}`);
        await coldPage.mouse.move(5, 5);
        await coldPage.waitForFunction(() => document.querySelector('#gb-figure-v13 .if13-toggle')?.getAttribute('aria-pressed') === 'false');
        await coldContext.close();
      }
    }

    // Classic, keyboard, and touch remain independent controls: only actual
    // mouse movement outside the active term resets the mouse interaction.
    const classicContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1365, height: 900 } });
    await interceptProvider(classicContext);
    await classicContext.addInitScript(() => localStorage.setItem('gb.analytics-consent.v1', JSON.stringify({ version: 1, analytics: false, webvisor: false })));
    const classicPage = await classicContext.newPage();
    await classicPage.goto(BASE + '/articles/novoe-serdce/?reader-pilot=0', { waitUntil: 'domcontentloaded' });
    const classicButton = classicPage.locator('#gb-figure-v13 .if13-toggle').first();
    await classicButton.waitFor({ state: 'visible' });
    await classicButton.scrollIntoViewIfNeeded();
    const classicBox = await classicButton.boundingBox();
    await classicPage.mouse.click(classicBox.x + classicBox.width / 2, classicBox.y + classicBox.height / 2);
    await classicPage.waitForTimeout(1100);
    assert.equal(await classicButton.getAttribute('aria-pressed'), 'true', 'Classic illustration remains active while the mouse is stationary');
    await classicPage.mouse.move(5, 5);
    await classicPage.waitForFunction(() => document.querySelector('#gb-figure-v13 .if13-toggle')?.getAttribute('aria-pressed') === 'false');
    await classicContext.close();

    const keyboardContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1365, height: 900 } });
    await interceptProvider(keyboardContext);
    await keyboardContext.addInitScript(() => localStorage.setItem('gb.analytics-consent.v1', JSON.stringify({ version: 1, analytics: false, webvisor: false })));
    const keyboardPage = await keyboardContext.newPage();
    await keyboardPage.goto(BASE + '/articles/novoe-serdce/', { waitUntil: 'domcontentloaded' });
    const keyboardButton = keyboardPage.locator('#gb-figure-v13 .if13-toggle').first();
    await keyboardButton.waitFor({ state: 'visible' });
    await keyboardButton.focus();
    await keyboardPage.keyboard.press('Enter');
    assert.equal(await keyboardButton.getAttribute('aria-pressed'), 'true', 'keyboard Enter activates illustration');
    await keyboardPage.keyboard.press('Escape');
    assert.equal(await keyboardButton.getAttribute('aria-pressed'), 'false', 'keyboard Escape resets illustration');
    await keyboardContext.close();

    const touchContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await interceptProvider(touchContext);
    await touchContext.addInitScript(() => localStorage.setItem('gb.analytics-consent.v1', JSON.stringify({ version: 1, analytics: false, webvisor: false })));
    const touchPage = await touchContext.newPage();
    await touchPage.goto(BASE + '/articles/novoe-serdce/', { waitUntil: 'domcontentloaded' });
    const touchButton = touchPage.locator('#gb-figure-v13 .if13-toggle').first();
    await touchButton.waitFor({ state: 'visible' });
    await touchButton.scrollIntoViewIfNeeded();
    await touchButton.tap();
    await touchPage.waitForTimeout(1100);
    assert.equal(await touchButton.getAttribute('aria-pressed'), 'true', 'touch activation remains active after the mouse-leave interval');
    await touchContext.close();

    console.log('SITE CONSENT BROWSER CONTRACT: PASS (desktop + 320/390px mobile + Enoch/Gill TOC routes; non-blocking hit-test + keyboard order, Reader cold-start held-pointer matrix across fresh/refused consent and W40/W57 delays, Classic/mouse-exit/keyboard/touch controls, A4/Letter print exclusion, consent lifecycle/storage/revocation/Webvisor/pageview contracts; provider requests intercepted)');
    await context.close(); await blockedStorage.close();
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
