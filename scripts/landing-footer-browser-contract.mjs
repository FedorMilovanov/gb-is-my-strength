/** Check actual footer links and floating controls in the production-like dist. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servePrintDist } from './lib/print-dist-http.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = path.join(ROOT, 'dist');
const { routes } = JSON.parse(fs.readFileSync(path.join(ROOT, 'migration/page-ownership.json'), 'utf8'));
const pages = Object.keys(routes).map(route => [
  route, fs.readFileSync(path.join(DIST, route, 'index.html'), 'utf8'),
]);
const targets = pages.filter(([, html]) =>
  /<footer\b[^>]*\bclass=["']h-footer["']/.test(html) && /\bid=["']hScrollTop["']/.test(html));
assert(targets.length, 'No landing footers in build');
const { server, base } = await servePrintDist({ ROOT, DIST });
let browser;

async function openPage(route) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 800 }, hasTouch: true, isMobile: true,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(5000);
  await page.route('**/*', req => req.request().url().startsWith(base + '/') ? req.continue() : req.abort());
  await page.addInitScript(() => {
    localStorage.setItem('gb.analytics-consent.v1', JSON.stringify({ version: 1, analytics: false, webvisor: false }));
  });
  await page.goto(base + route, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  return page;
}

async function scrollToFooter(page, width) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(async () => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame();
    await frame();
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    await frame();
    await frame();
  });
}

try {
  browser = await chromium.launch();
  for (const [route] of targets) {
    const page = await openPage(route);
    try {
      const top = page.locator('#hScrollTop');
      const library = page.locator('#gb-hl-fab:not(.gb-hl-fab--docked)');
      const hasLibrary = await page.locator('script[src*="/js/highlights.js"]').count() > 0;
      if (hasLibrary) await library.waitFor({ state: 'visible' });
      for (const width of [320, 360, 390, 412, 480, 600, 768, 1024, 1440]) {
        await scrollToFooter(page, width);
        await top.waitFor({ state: 'visible' });
        const state = await page.evaluate(() => {
          const link = document.querySelector('footer.h-footer a[href$="/about/"]');
          const up = document.getElementById('hScrollTop');
          const book = document.querySelector('#gb-hl-fab:not(.gb-hl-fab--docked)');
          const boxes = [link, up, book].filter(Boolean).map(el => {
            const { x, y, width, height } = el.getBoundingClientRect();
            const hit = el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
            return { x, y, width, height, hit };
          });
          const main = document.querySelector('.home-content > main');
          const rect = main?.getBoundingClientRect();
          return {
            boxes,
            drift: rect ? Math.abs(rect.left + rect.width / 2 - innerWidth / 2) : 0,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        const context = route + ' ' + width + ' ' + JSON.stringify(state);
        assert.equal(state.boxes.length, hasLibrary ? 3 : 2, context);
        assert(state.overflow <= 1 && state.drift <= 1, context);
        for (const [index, a] of state.boxes.entries()) {
          assert(a.hit && a.width >= 44 && a.height >= 44, context);
          for (const b of state.boxes.slice(index + 1)) {
            assert(a.x + a.width <= b.x || b.x + b.width <= a.x ||
              a.y + a.height <= b.y || b.y + b.height <= a.y, context);
          }
        }
        if (width === 390) {
          if (hasLibrary) {
            await library.tap();
            await page.locator('#gb-hl-panel').waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => document.querySelector('#gb-hl-fab')?.getAttribute('aria-expanded') === 'false');
          }
          await top.tap();
          await page.waitForFunction(() => scrollY < 2);
        }
      }
      console.log('PASS', route);
    } finally {
      await page.close();
    }
  }
  // Detect the runtime from the built pages so new chapters are covered too.
  for (const [route, html] of pages) {
    if (!html.includes('/js/nagornaya-mobile-toc.js')) continue;
    const page = await openPage(route);
    try {
      const bar = page.locator('#bottomBar .bottom-bar-inner');
      const toc = bar.locator('.bar-section-btn');
      await toc.waitFor({ state: 'attached' });
      for (const width of [320, 350, 351, 360, 375, 390, 412, 480, 600, 601, 768]) {
        await scrollToFooter(page, width);
        await page.waitForFunction(() => {
          const el = document.getElementById('barSectionBtn');
          return el && el.getBoundingClientRect().bottom <= innerHeight;
        });
        const state = await bar.evaluate(row => {
          const buttons = [...row.querySelectorAll('button, a')].filter(el =>
            el.offsetWidth && !el.closest('.gb-ember-expand') && getComputedStyle(el).visibility === 'visible');
          const missed = buttons.filter(el => {
            const b = el.getBoundingClientRect();
            const center = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            return b.x < 0 || b.right > innerWidth || b.bottom > innerHeight || !el.contains(center);
          }).map(el => el.id || el.className);
          const label = row.querySelector('.bar-section-label');
          return {
            missed, buttons: buttons.length, overflow: row.scrollWidth - row.clientWidth,
            wrapped: label.offsetHeight > parseFloat(getComputedStyle(label).lineHeight) + 1,
          };
        });
        const context = route + ' ' + width + ' ' + JSON.stringify(state);
        assert(state.buttons && !state.missed.length && state.overflow <= 1 && !state.wrapped, context);
        if (width === 320) {
          await toc.tap();
          await page.locator('#btocPanel').waitFor({ state: 'visible' });
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => document.getElementById('barSectionBtn').getAttribute('aria-expanded') === 'false');
        }
      }
      console.log('PASS contents', route);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
