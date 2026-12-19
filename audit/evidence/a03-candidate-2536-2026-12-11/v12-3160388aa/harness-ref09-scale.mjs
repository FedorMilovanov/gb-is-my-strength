import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const BASE = 'http://127.0.0.1:8110';
const b = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
for (const [w,h,tag] of [[844,390,'landscape'],[390,844,'portrait']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: 'light', isMobile: h>w, hasTouch: h>w });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block:'start', behavior:'instant' }));
  await page.waitForTimeout(500);
  await page.locator('[data-g09-nav-toggle]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => {
    const card = document.querySelector('[data-g09-family-person]');
    const nameEl = [...card.querySelectorAll('*')].find(n => !n.children.length && /Авраам|Сарра/.test(n.textContent||''));
    const rect = nameEl ? nameEl.getBoundingClientRect() : null;
    const rng = nameEl ? (() => { const r = document.createRange(); r.selectNodeContents(nameEl); return r.getBoundingClientRect(); })() : null;
    const chain = [];
    let el = card;
    while (el && el !== document.body) {
      const cs = getComputedStyle(el);
      const t = cs.transform;
      if (t && t !== 'none') chain.push({ tag: el.tagName, cls: String(el.className||'').slice(0,30), transform: t.slice(0, 60) });
      el = el.parentElement;
    }
    const cr = card.getBoundingClientRect();
    return { cardBox: { w: +cr.width.toFixed(1), h: +cr.height.toFixed(1) },
      fontCss: nameEl ? getComputedStyle(nameEl).fontSize : null,
      textRect: rng ? { w: +rng.width.toFixed(1), h: +rng.height.toFixed(1) } : null,
      transforms: chain,
      svg: (() => { const s = document.querySelector('[data-g09-scene] svg'); if (!s) return null; const r = s.getBoundingClientRect(); return { vb: s.getAttribute('viewBox'), w: Math.round(r.width), h: Math.round(r.height) }; })() };
  });
  console.log(tag, JSON.stringify(info));
  await ctx.close();
}
await b.close();
