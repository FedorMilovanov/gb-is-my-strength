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
for (let i = 0; i < 10; i++) { await p.mouse.move(420, 200); await p.mouse.wheel(0, 500); await p.waitForTimeout(300); }
console.log('after 10 wheel-outs', JSON.stringify(await state()));
await p.screenshot({ path: '/tmp/shots6/z-landscape-minzoom.png' });
await b.close();
