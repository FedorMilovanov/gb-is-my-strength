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
const st = () => p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const svg = sc.closest('svg');
  const n = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
  let maxR = 0; for (const el of sc.querySelectorAll('rect,text,circle,path,line')) { const q = el.getBoundingClientRect(); if (q.width || q.height) maxR = Math.max(maxR, q.right); }
  const camX = svg.getAttribute('data-g09-camera-x'), camY = svg.getAttribute('data-g09-camera-y'), z = svg.getAttribute('data-g09-camera-zoom');
  return { cam: `${camX},${camY} x${z}`, transform: sc.parentElement.getAttribute('transform'), inside: n.filter(q => q.top >= 0 && q.left >= 0 && q.bottom <= innerHeight && q.right <= innerWidth).length, total: n.length, maxRight: Math.round(maxR) };
});
out.initial = await st();
// mouse drag on background paper
await p.mouse.move(400, 300); await p.mouse.down();
for (const x of [340, 280, 220, 160, 100]) { await p.mouse.move(x, 300, { steps: 3 }); await p.waitForTimeout(60); }
await p.mouse.up(); await p.waitForTimeout(400);
out.afterDrag = await st();
await p.mouse.move(400, 300); await p.mouse.down();
for (const x of [340, 280, 220, 160, 100]) { await p.mouse.move(x, 300, { steps: 3 }); await p.waitForTimeout(60); }
await p.mouse.up(); await p.waitForTimeout(400);
out.afterDrag2 = await st();
// touch pan via swipe
const client = await ctx.newCDPSession(p);
await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 500, y: 300 }] });
for (const x of [430, 360, 290, 220, 150]) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 300 }] }); await p.waitForTimeout(50); }
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(500);
out.afterSwipe = await st();
await p.screenshot({ path: '/tmp/shots7/landscape-panned.png' });
// can we reach the legal node by panning? pan far right
for (let i = 0; i < 6; i++) {
  await p.mouse.move(700, 300); await p.mouse.down();
  await p.mouse.move(120, 300, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(250);
}
out.afterFarPan = await st();
out.legalRect = await p.evaluate(() => { const g = document.querySelector('[data-g09-legal-spine]'); const q = g.getBoundingClientRect(); return { x: Math.round(q.left), y: Math.round(q.top), w: +q.width.toFixed(1), h: +q.height.toFixed(1), inside: q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight }; });
await p.screenshot({ path: '/tmp/shots7/landscape-far-pan.png' });
await b.close();
fs.writeFileSync('/tmp/shots7/v7pan.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v));
