#!/usr/bin/env node
// Снимает все маршруты двух сборок и называет те, где первый экран изменился.
// Приёмкой НЕ является: это список того, что нужно открыть глазами (AGENTS.md §4.2).
// node scripts/visual-blast-radius.mjs <dist-main> <dist-head> <out-dir>
import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const [baseDir, headDir, outDir] = process.argv.slice(2);
if (!baseDir || !headDir || !outDir) {
  console.error('usage: visual-blast-radius.mjs <dist-main> <dist-head> <out-dir>');
  process.exit(2);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

function serve(root) {
  const server = createServer(async (req, res) => {
    let file = path.join(path.resolve(root), path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (file.endsWith(path.sep)) file += 'index.html';
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

const routes = async (root) => (await readdir(root, { recursive: true }))
  .filter((f) => path.basename(f) === 'index.html')
  .map((f) => `/${f.split(path.sep).join('/').replace(/index\.html$/, '')}`);

const [base, head] = await Promise.all([serve(baseDir), serve(headDir)]);
const inBase = new Set(await routes(baseDir));
const inHead = new Set(await routes(headDir));
// SHARD=0/5 делит прогон на части, если запуск ограничен по времени.
const [shard, shards] = (process.env.SHARD || '0/1').split('/').map(Number);
const all = [...new Set([...inBase, ...inHead])].sort().filter((_, i) => i % shards === shard);
const views = { desk: { width: 1440, height: 900 }, mob: { width: 390, height: 844 } };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const report = [];
await mkdir(outDir, { recursive: true });

for (const [view, viewport] of Object.entries(views)) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block',
    isMobile: view === 'mob', hasTouch: view === 'mob' });
  await context.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
  const page = await context.newPage();
  for (const route of all) {
    const slug = route.replace(/^\/|\/$/g, '').replaceAll('/', '__') || 'home';
    const shots = {};
    for (const [side, host, set] of [['base', base, inBase], ['head', head, inHead]]) {
      if (!set.has(route)) continue;
      await page.goto(host.url + route, { waitUntil: 'load' });
      await page.waitForTimeout(900);
      shots[side] = await page.screenshot({ path: path.join(outDir, `${view}__${slug}__${side}.png`), animations: 'disabled' });
    }
    const status = !shots.base ? 'added' : !shots.head ? 'removed' : shots.base.equals(shots.head) ? 'same' : 'changed';
    report.push({ route, view, status, slug });
  }
  await context.close();
}
await browser.close();
base.server.close();
head.server.close();
await writeFile(path.join(outDir, `report-${shard}.json`), JSON.stringify(report, null, 1));
for (const view of Object.keys(views)) {
  const rows = report.filter((r) => r.view === view);
  console.log(`${view}: ${rows.filter((r) => r.status !== 'same').length} из ${rows.length} маршрутов изменены`);
}
