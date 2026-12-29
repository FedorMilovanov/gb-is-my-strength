import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST = '/tmp/sm/dist';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  let file = path.join(DIST, url);
  if (url.endsWith('/')) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end('nf'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });

const results = [];
for (const key of ['Tab', 'Shift+Tab', 'Escape']) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin + '/articles/kod-da-vinchi/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#hmSectionBtn').click();
  await page.waitForTimeout(200);
  await page.locator('#hmSheet [data-action="print"]').click();
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => document.activeElement?.dataset?.readerExportCommand || document.activeElement?.id);
  await page.evaluate(() => {
    window.__focusTrace = [];
    const tag = (el) => el ? (el.id || el.tagName + (el.dataset && el.dataset.readerExportCommand ? ':' + el.dataset.readerExportCommand : '')) : 'none';
    document.addEventListener('focusin', (e) => window.__focusTrace.push([Math.round(performance.now()), 'in', tag(e.target)]), true);
    document.addEventListener('focusout', (e) => window.__focusTrace.push([Math.round(performance.now()), 'out', tag(e.target)]), true);
  });
  await page.keyboard.press(key);
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({
    id: document.activeElement?.id || null,
    command: document.activeElement?.dataset?.readerExportCommand || null,
    tag: document.activeElement?.tagName || null,
    menuCount: document.querySelectorAll('#gbReaderExportMenu').length,
    owners: window.OverlayRuntime ? window.OverlayRuntime.snapshot().map((r) => r.ownerId) : null,
  }));
  const trace = await page.evaluate(() => window.__focusTrace);
  results.push({ key, before, after: { ...after, trace: trace.slice(-12) }, errors: errors.slice(0, 2) });
  await page.close();
}
console.log(JSON.stringify({ label: process.argv[2], results }));
await browser.close();
await new Promise((r) => server.close(r));
