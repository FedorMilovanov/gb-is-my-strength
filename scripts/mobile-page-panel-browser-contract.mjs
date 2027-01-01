/**
 * Run after the production-like build. Discover direct mounts as well as
 * registry users so future landing pages inherit the same checks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servePrintDist } from './lib/print-dist-http.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = path.join(ROOT, 'dist');
const { routes } = JSON.parse(fs.readFileSync(path.join(ROOT, 'migration/page-ownership.json'), 'utf8'));
const mounted = [];
for (const route of Object.keys(routes)) {
  const html = fs.readFileSync(path.join(DIST, route, 'index.html'), 'utf8');
  const hits = html.match(/\bid=["']mobileChromePage["']/g) || [];
  if (!hits.length) continue;
  assert.equal(hits.length, 1, route + ' duplicate page panel');
  mounted.push(route);
}
assert(mounted.length, 'Build contains no page navigation panels');
const { server, base } = await servePrintDist({ ROOT, DIST });
let browser;
try {
  browser = await chromium.launch();
  for (const route of mounted) {
    const page = await browser.newPage({
      viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
      reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    try {
      await page.route('**/*', req => req.request().url().startsWith(base + '/') ? req.continue() : req.abort());
      await page.goto(base + route, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const bar = page.locator('#mobileChromePage .mcp-top');
      const search = bar.locator('.mcp-search');
      await bar.waitFor({ state: 'hidden' });
      await page.evaluate(() => window.scrollTo({ top: 640, behavior: 'instant' }));
      await bar.waitFor({ state: 'visible', timeout: 5000 });
      for (const width of [320, 390, 768, 1023]) {
        await page.setViewportSize({ width, height: 720 });
        const info = await bar.evaluate(el => {
          const label = el.querySelector('.mcp-search span');
          const boxes = Array.from(el.querySelectorAll('.mcp-icon, .mcp-search'), node => {
            const r = node.getBoundingClientRect();
            return [r.left, r.right, r.width, r.height];
          });
          return {
            boxes, top: el.getBoundingClientRect().top,
            clip: label.scrollWidth > label.clientWidth + 1,
            moving: getComputedStyle(el).transitionDuration.split(',').some(t => parseFloat(t) > 0),
          };
        });
        assert.equal(info.boxes.length, 3, 'back, home, search');
        assert(Math.abs(info.top) < 1 && !info.clip && !info.moving, JSON.stringify(info));
        let end = 0;
        for (const [left, right, w, h] of info.boxes) {
          assert(left >= end && right <= width && w >= 44 && h >= 44, JSON.stringify(info));
          end = right;
        }
      }
      await page.setViewportSize({ width: 390, height: 720 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const position = await page.evaluate(() => window.scrollY);
      assert(position > 0, 'start away from the top');
      // Strict-native editorial mastheads choose their own fallback opener
      // when the document body has focus. It may be above the viewport.
      if (await page.locator('.ae-masthead, .je-masthead').count()) {
        await page.keyboard.press('Control+k');
        await page.locator('.cp-backdrop.is-open .cp-input').waitFor({ timeout: 5000 });
        await page.keyboard.press('Escape');
        await page.locator('.cp-backdrop.is-open').waitFor({ state: 'hidden' });
        assert(Math.abs(await page.evaluate(() => window.scrollY) - position) < 2, 'shortcut reset scroll');
      }
      await search.tap();
      await page.locator('.cp-backdrop.is-open .cp-input').waitFor({ timeout: 5000 });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement?.matches('.mcp-search'), null, { timeout: 2500 });
      assert(Math.abs(await page.evaluate(() => window.scrollY) - position) < 2, 'search changed scroll position');
      await page.setViewportSize({ width: 1024, height: 720 });
      await bar.waitFor({ state: 'hidden' });
      console.log('PASS', route);
    } catch (error) {
      throw new Error(route + ' — ' + error.message, { cause: error });
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
