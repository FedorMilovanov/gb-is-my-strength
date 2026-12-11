import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
const b = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8103/rodosloviye/?atlas=svg', { waitUntil: 'networkidle', timeout: 90000 });
await p.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(900);
const state = () => p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const n = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
  let maxR = 0; for (const el of sc.querySelectorAll('rect,text,circle,path,line')) { const q = el.getBoundingClientRect(); if (q.width || q.height) maxR = Math.max(maxR, q.right); }
  return { cam: sc.parentElement.getAttribute('transform'), inside: n.filter(b => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth).length, total: n.length, maxRight: Math.round(maxR), viewW: innerWidth };
});
console.log('initial', JSON.stringify(await state()));
for (let i = 0; i < 4; i++) {
  await p.mouse.move(420, 200);
  await p.mouse.wheel(0, 400);
  await p.waitForTimeout(500);
  console.log('zoomout', i + 1, JSON.stringify(await state()));
}
// fit button by aria-label
const fit = await p.$('button[aria-label="Вместить"]');
console.log('fit exists', !!fit);
if (fit) { await fit.click(); await p.waitForTimeout(700); console.log('after fit', JSON.stringify(await state())); }
await p.screenshot({ path: '/tmp/shots6/z-landscape-zoomout.png' });
await b.close();
