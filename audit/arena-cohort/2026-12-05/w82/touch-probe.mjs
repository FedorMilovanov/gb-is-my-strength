import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST = process.argv[2] || '/tmp/mainwt/dist';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  let f = path.join(DIST, url);
  if (url.endsWith('/')) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404).end('nf'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '0.0.0.0', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const routes = [];
(function walk(dir, prefix) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(path.join(dir, e.name), prefix + e.name + '/');
    else if (e.name === 'index.html') routes.push('/' + prefix);
  }
})(DIST, '');
routes.sort();

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
const page = await ctx.newPage();
const stats = new Map();
let totalSmall = 0;

for (const route of routes) {
  await page.goto(origin + route, { waitUntil: 'load' });
  await page.waitForTimeout(350);
  const small = await page.evaluate(() => {
    const sel = 'a[href], button, [role="button"], summary, input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
      if (el.closest('[aria-hidden="true"],[inert],[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const w = Math.round(r.width), h = Math.round(r.height);
      if (w >= 44 && h >= 44) continue;
      // inline links inside running text are not tap-target controls
      if (el.tagName === 'A' && s.display === 'inline' && el.parentElement && el.parentElement.closest('p, li, figcaption, blockquote, td')) continue;
      const cls = typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(0, 3).join('.') : '';
      out.push({ tag: el.tagName, id: el.id, cls, w, h, text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) });
    }
    return out;
  });
  totalSmall += small.length;
  for (const s of small) {
    const key = s.tag + '|' + s.cls + '|' + s.w + 'x' + s.h;
    if (!stats.has(key)) stats.set(key, { ...s, routes: new Set() });
    stats.get(key).routes.add(route);
  }
}

await browser.close();
await new Promise((r) => server.close(r));
const rows = [...stats.values()].map((v) => ({ ...v, n: v.routes.size, sample: [...v.routes].slice(0, 3) }))
  .sort((a, b) => b.n - a.n);
fs.writeFileSync('/tmp/touch-targets.json', JSON.stringify({ routes: routes.length, totalSmall, rows: rows.map((r) => ({ ...r, routes: [...r.routes] })) }, null, 1));
console.log(`routes=${routes.length} smallTargets=${totalSmall} signatures=${rows.length}`);
for (const r of rows.slice(0, 25)) console.log(`  ${r.n}x ${r.w}x${r.h} ${r.tag} .${r.cls} #${r.id} | ${r.text}`);
