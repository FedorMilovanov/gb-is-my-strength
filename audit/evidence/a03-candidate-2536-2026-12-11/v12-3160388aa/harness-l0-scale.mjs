import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8110';
const b = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
for (const [w,h] of [[1440,1000],[1024,768],[844,390]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: 'light' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block:'start', behavior:'instant' }));
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => {
    const anchor = document.querySelector('[data-g09-anchor]');
    const txt = anchor ? [...anchor.querySelectorAll('*')].find(n => !n.children.length && (n.textContent||'').trim()) : null;
    const tRect = txt ? (() => { const r = document.createRange(); r.selectNodeContents(txt); return r.getBoundingClientRect(); })() : null;
    const leaves = [...document.querySelectorAll('[data-g09-fan-leaf-rect]')].map(el => { const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; });
    const scale = (() => { let el = document.querySelector('[data-g09-anchor]'); while (el && el !== document.body) { const t = getComputedStyle(el).transform; if (t && t !== 'none' && t.startsWith('matrix')) return t; el = el.parentElement; } return null; })();
    const st = document.querySelector('[data-g09-spatial]').getBoundingClientRect();
    return { stage: { w: Math.round(st.width), h: Math.round(st.height) },
      anchorBox: anchor ? (() => { const r = anchor.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; })() : null,
      anchorFont: txt ? getComputedStyle(txt).fontSize : null,
      anchorTextRendered: tRect ? { w: +tRect.width.toFixed(1), h: +tRect.height.toFixed(1) } : null,
      leafSample: leaves.slice(0,2), leafCount: leaves.length,
      transform: scale ? scale.slice(0, 40) : null };
  });
  console.log(`${w}x${h}`, JSON.stringify(info));
  await ctx.close();
}
await b.close();
