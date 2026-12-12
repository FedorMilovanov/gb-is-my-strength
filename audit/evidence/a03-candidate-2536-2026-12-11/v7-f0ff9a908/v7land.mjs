import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const b = await pw.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' } });
const URL = 'http://127.0.0.1:8104/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await p.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(900);
const cam = () => p.evaluate(() => document.querySelector('[data-g09-scene="l0"]').closest('svg').getAttribute('data-g09-camera-x') + ',' + document.querySelector('[data-g09-scene="l0"]').closest('svg').getAttribute('data-g09-camera-zoom'));
out.controls = await p.evaluate(() => ({
  eraButtons: [...document.querySelectorAll('[data-g09-era]')].length,
  fit: !!document.querySelector('button[aria-label="Вместить"]'),
  zoomIn: !!document.querySelector('button[aria-label="Приблизить"]'),
  minimap: !!document.querySelector('[aria-label="Мини-карта положения"]'),
}));
// era jump test
out.eraJump = [];
for (const idx of [0, 2, 5]) {
  const btn = (await p.$$('[data-g09-era]'))[idx];
  if (!btn) continue;
  const before = await cam();
  await btn.click(); await p.waitForTimeout(600);
  const after = await cam();
  out.eraJump.push({ idx, before, after, changed: before !== after });
}
// pan until the legal chip is inside, then click it
out.legalApproach = await p.evaluate(() => { const q = document.querySelector('[data-g09-legal-spine]').getBoundingClientRect(); return { x: Math.round(q.left), y: Math.round(q.top), w: +q.width.toFixed(1), h: +q.height.toFixed(1) }; });
let tries = 0, inside = false;
while (tries++ < 12 && !inside) {
  const r = await p.evaluate(() => { const q = document.querySelector('[data-g09-legal-spine]').getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom }; });
  if (r.l >= 0 && r.r <= 844 && r.t >= 0 && r.b <= 390) { inside = true; break; }
  const dir = r.l > 844 ? -1 : 1;
  const sy = 300, sx = dir < 0 ? 800 : 30, ex = dir < 0 ? 30 : 800;
  await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(ex, sy, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(220);
}
out.legalInside = inside;
out.legalRectAfterPan = await p.evaluate(() => { const q = document.querySelector('[data-g09-legal-spine]').getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), w: +q.width.toFixed(1), h: +q.height.toFixed(1) }; });
const r2 = await p.evaluate(() => { const q = document.querySelector('[data-g09-legal-spine]').getBoundingClientRect(); return { x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) }; });
await p.mouse.click(r2.x, r2.y);
await p.waitForTimeout(700);
out.legalAfterClick = await p.evaluate(() => { const el = document.querySelector('[data-genealogy-relation-details]'); return el ? (el.querySelector('.genealogy-relation-kind')?.textContent || '').trim() : null; });
await p.screenshot({ path: '/tmp/shots7/landscape-legal-click.png' });
await b.close();
fs.writeFileSync('/tmp/shots7/v7land.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v));
