#!/usr/bin/env node
/**
 * Does the editorial filter chip row advertise its own overflow?
 *
 * The chip row on `/` and `/updates/` scrolls sideways on phones. A row that
 * hides chips must show an edge fade; a row that fits must not. Selecting a
 * chip that is half outside the row must leave it fully readable.
 *
 * Usage: node chip-edge-probe.mjs <dist> [route,route]
 * Prints one row per width with overflow, edge attributes, mask state and the
 * share of the selected chip that ends up visible.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST = process.argv[2] || 'dist';
const ROUTES = (process.argv[3] || '/,/updates/').split(',');
const WIDTHS = (process.env.W || '320,360,390,412,430,1440').split(',').map(Number);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff',
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  let file = path.join(DIST, url);
  if (url.endsWith('/')) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ headless: true });
for (const route of ROUTES) {
  const stripSelector = route === '/' ? '.ed-archive-filters' : '.editorial-updates-page__filters';
  for (const width of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width, height: width >= 1000 ? 900 : 844 }, serviceWorkers: 'block',
      reducedMotion: 'reduce', hasTouch: width < 800, isMobile: width < 800,
    });
    const page = await context.newPage();
    await page.goto(origin + route, { waitUntil: 'load' });
    await page.waitForTimeout(600);
    const state = await page.evaluate((selector) => {
      const strip = document.querySelector(selector);
      if (!strip) return null;
      const style = getComputedStyle(strip);
      const chipStyle = getComputedStyle(strip.querySelector('button'));
      const chips = [...strip.querySelectorAll('button')];
      const last = chips[chips.length - 1];
      const before = last.getBoundingClientRect();
      last.click();
      const box = strip.getBoundingClientRect();
      const after = last.getBoundingClientRect();
      return {
        chips: chips.length,
        overflow: Math.round(strip.scrollWidth - strip.clientWidth),
        edges: `${strip.dataset.edgeStart || '-'}/${strip.dataset.edgeEnd || '-'}`,
        mask: style.maskImage === 'none' ? 'none' : 'set',
        ringRoom: Math.min(parseFloat(style.paddingTop) || 0, parseFloat(style.paddingBottom) || 0),
        ringNeed: (parseFloat(chipStyle.outlineWidth) || 0) + (parseFloat(chipStyle.outlineOffset) || 0),
        visibleBefore: Math.round((Math.min(before.right, box.right) - Math.max(before.left, box.left)) / before.width * 100),
        visibleAfter: Math.round((Math.min(after.right, box.right) - Math.max(after.left, box.left)) / after.width * 100),
      };
    }, stripSelector);
    console.log(`${route.padEnd(10)} ${String(width).padStart(4)} ${JSON.stringify(state)}`);
    await context.close();
  }
}
await browser.close();
await new Promise((done) => server.close(done));
