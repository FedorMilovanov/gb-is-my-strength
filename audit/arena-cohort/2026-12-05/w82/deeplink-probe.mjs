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

const rows = JSON.parse(fs.readFileSync('/tmp/hash-links.json', 'utf8'));
const cross = rows.filter((r) => {
  const [p, id] = r.k.split('#');
  const isFn = /^(fn|ref|cite|note|biblio|src|endnote)/i.test(id) || /^\d+$/.test(id);
  return r.from.some((f) => f !== p) && !isFn;
});
const perPage = new Map();
const sample = [];
for (const r of cross) {
  const p = r.k.split('#')[0];
  const n = perPage.get(p) || 0;
  if (n >= 99) continue;
  perPage.set(p, n + 1);
  sample.push(r.k);
}

const width = Number(process.env.W || 390);
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
const page = await ctx.newPage();
const findings = [];

for (const key of sample) {
  const [route, id] = key.split('#');
  await page.goto(`${origin}${route}#${encodeURIComponent(id)}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const res = await page.evaluate((tid) => {
    let el = document.getElementById(tid);
    if (!el) return { status: 'missing' };
    const r = el.getBoundingClientRect();
    const cx = Math.min(Math.max(r.left + 12, 4), window.innerWidth - 4);
    const probeY = Math.min(r.top + 6, window.innerHeight - 4);
    const hitUp = document.elementFromPoint(cx, Math.max(probeY, 3));
    const hitMid = document.elementFromPoint(cx, Math.min(r.top + Math.max(r.height / 2, 10), window.innerHeight - 4));
    const inside = (hit) => Boolean(hit && (el === hit || el.contains(hit) || (hit.contains(el) && hit.contains(el))));
    const nameOf = (n) => n ? (n.id || (typeof n.className === 'string' ? n.className.split(/\s+/)[0] : n.tagName)) : null;
    const fixedCover = [];
    for (const node of document.querySelectorAll('body *')) {
      const s = getComputedStyle(node);
      if (!['fixed', 'sticky'].includes(s.position)) continue;
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) continue;
      const b = node.getBoundingClientRect();
      if (b.height < 6 || b.width < 6) continue;
      const xOverlap = b.left < cx && b.right > cx;
      const yOverlap = b.top < r.top + Math.min(24, r.height) && b.bottom > r.top + 1;
      if (xOverlap && yOverlap) fixedCover.push(nameOf(node) + '@' + Math.round(b.bottom) + ':z' + s.zIndex);
    }
    return {
      status: 'ok',
      top: Math.round(r.top),
      h: Math.round(r.height),
      coveredTop: !inside(hitUp),
      coveredMid: !inside(hitMid),
      hitTop: nameOf(hitUp),
      fixedCover: fixedCover.slice(0, 3),
      scrollY: Math.round(window.scrollY),
    };
  }, id);
  if (res.status === 'missing') { findings.push({ key, status: 'missing' }); continue; }
  if (res.fixedCover.length || res.coveredMid) findings.push({ key, ...res });
}

await browser.close();
await new Promise((r) => server.close(r));
fs.writeFileSync(`/tmp/hash-deep-${width}.json`, JSON.stringify({ width, sample: sample.length, findings }, null, 1));
const missing = findings.filter((f) => f.status === 'missing').length;
const occluded = findings.filter((f) => f.fixedCover && f.fixedCover.length);
const midHidden = findings.filter((f) => !f.status && f.coveredMid);
console.log(`W=${width} sampled=${sample.length} missingTarget=${missing} fixedOverlap=${occluded.length} midHidden=${midHidden.length}`);
for (const f of occluded.slice(0, 30)) console.log('  OCC', f.key, 'top=' + f.top, 'h=' + f.h, f.fixedCover.join(','));
for (const f of midHidden.slice(0, 10)) console.log('  MID', f.key, 'top=' + f.top, 'hit=' + f.hitTop);
for (const f of findings.filter((x) => x.status === 'missing').slice(0, 10)) console.log('  MISSING', f.key);
