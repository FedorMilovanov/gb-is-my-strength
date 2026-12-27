import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST = process.argv[2] || '/tmp/mainwt/dist';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg' };
const hits = new Map();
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
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const page = await ctx.newPage();

const badResponses = [];
const pageErrors = [];
const consoleErrors = [];
const failedRequests = [];
let current = '';

page.on('response', (r) => {
  if (r.status() >= 400) badResponses.push({ route: current, status: r.status(), url: r.url().replace(origin, '') });
});
page.on('pageerror', (e) => pageErrors.push({ route: current, msg: String(e.message).slice(0, 200) }));
page.on('console', (m) => {
  if (m.type() === 'error') {
    const t = m.text().slice(0, 240);
    if (/favicon|net::ERR_/.test(t)) return;
    consoleErrors.push({ route: current, msg: t });
  }
});
page.on('requestfailed', (r) => failedRequests.push({ route: current, url: r.url().replace(origin, ''), err: r.failure()?.errorText }));

for (const route of routes) {
  current = route;
  try {
    await page.goto(origin + route, { waitUntil: 'load', timeout: 25000 });
    await page.waitForTimeout(500);
    // scroll to bottom to trigger lazy/runtime work
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(350);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
  } catch (e) {
    pageErrors.push({ route, msg: 'NAV: ' + String(e.message).slice(0, 120) });
  }
}
await browser.close();
await new Promise((r) => server.close(r));

const uniq = (arr, keyFn) => {
  const m = new Map();
  for (const x of arr) { const k = keyFn(x); if (!m.has(k)) m.set(k, { ...x, routes: new Set() }); m.get(k).routes.add(x.route); }
  return [...m.values()].map((v) => ({ ...v, routes: [...v.routes] }));
};
const out = {
  routeCount: routes.length,
  badResponses: uniq(badResponses, (x) => x.status + x.url),
  pageErrors: uniq(pageErrors, (x) => x.msg),
  consoleErrors: uniq(consoleErrors, (x) => x.msg),
  failedRequests: uniq(failedRequests, (x) => x.url + x.err),
};
fs.writeFileSync('/tmp/resource-integrity.json', JSON.stringify(out, (k, v) => (v instanceof Set ? [...v] : v), 1));
console.log(`routes=${routes.length} badResp=${badResponses.length}/${out.badResponses.length} pageErr=${pageErrors.length}/${out.pageErrors.length} consoleErr=${consoleErrors.length}/${out.consoleErrors.length} failedReq=${failedRequests.length}/${out.failedRequests.length}`);
for (const b of out.badResponses.slice(0, 8)) console.log('  BAD', b.status, b.url, '<-', b.routes.slice(0, 3).join(','));
for (const p of out.pageErrors.slice(0, 8)) console.log('  PAGEERR', p.msg, '<-', p.routes.slice(0, 2).join(','));
for (const c of out.consoleErrors.slice(0, 8)) console.log('  CONSOLE', c.msg.slice(0, 140), '<-', c.routes.slice(0, 2).join(','));
for (const f of out.failedRequests.slice(0, 8)) console.log('  REQFAIL', f.url, f.err, '<-', f.routes.slice(0, 2).join(','));
