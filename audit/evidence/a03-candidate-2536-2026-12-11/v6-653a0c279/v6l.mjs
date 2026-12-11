import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
const b = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8103/rodosloviye/?atlas=svg', { waitUntil: 'networkidle', timeout: 90000 });
await p.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(800);
const state = () => p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const n = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
  let maxR = 0; for (const el of sc.querySelectorAll('rect,text,circle,path,line')) { const q = el.getBoundingClientRect(); if (q.width || q.height) maxR = Math.max(maxR, q.right); }
  return { cam: sc.parentElement.getAttribute('transform'), inside: n.filter(x => x.top >= 0 && x.left >= 0 && x.bottom <= innerHeight && x.right <= innerWidth).length, maxRight: Math.round(maxR) };
});
const zoomOut = await p.$('button[aria-label="Отдалить"]');
console.log('zoomOut button exists', !!zoomOut);
for (let i = 0; i < 8 && zoomOut; i++) { await zoomOut.click(); await p.waitForTimeout(300); }
console.log('after 8 zoom-out clicks', JSON.stringify(await state()));
await p.screenshot({ path: '/tmp/shots6/z-landscape-min-zoom.png' });
await b.close();
