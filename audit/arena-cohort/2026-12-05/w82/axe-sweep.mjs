import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST = process.argv[2] || '/tmp/mainwt/dist';
const AXE = fs.readFileSync(process.env.AXE_PATH || '/tmp/axe/package/axe.min.js', 'utf8');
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

const width = Number(process.env.W || 390);
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', hasTouch: width < 800, isMobile: width < 800 });
const page = await ctx.newPage();
const results = [];

page.on('pageerror', (e) => results.push({ route: page.url().replace(origin, ''), axeError: 'pageerror: ' + e.message.slice(0, 120) }));

for (const route of routes) {
  try {
    await page.goto(origin + route, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(400);
    await page.evaluate(AXE);
    const res = await page.evaluate(async () => {
      try {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 8).map((n) => ({ target: n.target.join(' '), html: (n.html || '').slice(0, 140), summary: n.failureSummary ? n.failureSummary.split('\n').slice(0, 2).join(' | ').slice(0, 160) : '' })), count: v.nodes.length }));
      } catch (e) {
        return [{ id: 'AXE_ERROR', impact: 'error', help: String(e.message).slice(0, 160), nodes: [], count: 0 }];
      }
    });
    results.push({ route, violations: res });
  } catch (e) {
    results.push({ route, axeError: String(e.message).slice(0, 120) });
  }
}

await browser.close();
await new Promise((r) => server.close(r));
fs.writeFileSync(`/tmp/axe-${width}.json`, JSON.stringify(results, null, 1));

// aggregate
const agg = new Map();
for (const r of results) {
  for (const v of r.violations || []) {
    const key = v.id;
    if (!agg.has(key)) agg.set(key, { id: v.id, impact: v.impact, help: v.help, routes: new Set(), nodes: 0, samples: [] });
    const a = agg.get(key);
    a.routes.add(r.route);
    a.nodes += v.count || v.nodes.length;
    for (const n of v.nodes) if (a.samples.length < 6) a.samples.push({ route: r.route, target: n.target, html: n.html, summary: n.summary });
  }
}
const rows = [...agg.values()].map((a) => ({ ...a, n: a.routes.size, routes: [...a.routes].slice(0, 8) })).sort((x, y) => y.n - x.n);
console.log(`W=${width} routes=${routes.length} ruleKinds=${rows.length}`);
for (const r of rows) console.log(`  ${r.n} routes / ${r.nodes} nodes  ${r.id} (${r.impact})  ${r.help}`);
fs.writeFileSync(`/tmp/axe-summary-${width}.json`, JSON.stringify(rows, null, 1));
