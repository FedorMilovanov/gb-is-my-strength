import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
const b = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8103/rodosloviye/?atlas=svg', { waitUntil: 'networkidle', timeout: 90000 });
await p.waitForTimeout(900);
const cam = () => p.evaluate(() => document.querySelector('[data-g09-scene="l0"]').parentElement.getAttribute('transform'));
console.log('cam0', await cam());
// drag on background paper
await p.mouse.move(420, 300); await p.mouse.down(); await p.mouse.move(120, 300, { steps: 12 }); await p.mouse.up();
await p.waitForTimeout(500);
console.log('cam after drag', await cam());
const v = await p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const n = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
  return { inside: n.filter(b => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth).length, total: n.length };
});
console.log('inside after drag', JSON.stringify(v));
// wheel zoom out
await p.mouse.move(420, 200); await p.mouse.wheel(0, 600); await p.waitForTimeout(600);
console.log('cam after wheel', await cam());
const v2 = await p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const n = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
  return { inside: n.filter(b => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth).length, total: n.length };
});
console.log('inside after wheel', JSON.stringify(v2));
await p.screenshot({ path: '/tmp/shots6/z-landscape-panned.png' });
await b.close();
