import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
const b = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8103/rodosloviye/?atlas=svg', { waitUntil: 'networkidle', timeout: 90000 });
await p.waitForTimeout(800);
const r = await p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const svg = sc.closest('svg');
  const wrap = svg.parentElement;
  const cs = getComputedStyle(wrap);
  return {
    docScrollW: document.documentElement.scrollWidth, innerW: innerWidth,
    bodyScrollW: document.body.scrollWidth,
    wrapOverflow: cs.overflow + '/' + cs.overflowX, wrapW: wrap.getBoundingClientRect().width,
    svgW: svg.getBoundingClientRect().width, svgOverflow: getComputedStyle(svg).overflow,
    svgStyle: svg.getAttribute('style')?.slice(0, 120) || null,
    canPanRow: !!wrap.scrollWidth && wrap.scrollWidth > wrap.clientWidth,
    wrapScroll: wrap.scrollWidth + 'x' + wrap.clientWidth,
    zoomBtn: [...document.querySelectorAll('button')].map(b => b.getAttribute('aria-label')).filter(Boolean).slice(0, 10),
  };
});
console.log(JSON.stringify(r, null, 1));
// try zoom-out button twice, re-measure inside count
const fit = await p.$('button[aria-label="Вместить"]');
if (fit) { await fit.click(); await p.waitForTimeout(800); }
const after = await p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const n = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
  const inside = n.filter(b => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth).length;
  const cam = sc.parentElement.getAttribute('transform');
  return { inside, total: n.length, cam };
});
console.log('after fit', JSON.stringify(after));
await p.screenshot({ path: '/tmp/shots6/z-landscape-after-fit.png' });
await b.close();
