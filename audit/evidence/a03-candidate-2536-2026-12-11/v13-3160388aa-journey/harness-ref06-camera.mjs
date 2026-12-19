import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const BASE = 'http://127.0.0.1:8112';
const b = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const out = {};
for (const [tag,w,h,mob] of [['desktop',1440,1000,false],['mobile',390,844,true]]) {
  const ctx = await b.newContext({ viewport:{width:w,height:h}, isMobile:mob, hasTouch:mob, colorScheme:'light' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil:'networkidle', timeout:90000 });
  await page.locator('[data-g09-spatial]').waitFor({ state:'visible', timeout:60000 });
  await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block:'start', behavior:'instant' }));
  await page.waitForTimeout(700);
  const camOf = () => page.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene]');
    if (!sc) return null;
    const cands = [...sc.querySelectorAll('*')].filter(el => { const t = el.getAttribute?.('transform'); return t && /matrix|translate|scale/.test(t); });
    return cands.slice(0,3).map(el => el.tagName + ':' + el.getAttribute('transform').slice(0,60));
  });
  out[tag] = { camL0: await camOf() };
  const node = page.locator('[data-g09-cluster-node="tribes-12"]');
  let opened = false;
  if (await node.count()) {
    try { await node.first().click({ timeout: 5000 }); opened = true; } catch (e) { opened = false; }
  }
  if (!opened) {
    const nav = page.locator('[data-g09-nav-toggle]');
    if (await nav.count()) {
      await nav.click().catch(() => {});
      await page.waitForTimeout(400);
      const q = page.locator('[data-g09-quick-cluster="tribes-12"]');
      if (await q.count()) { await q.first().click(); opened = true; }
    }
  }
  if (opened) {
    await page.waitForTimeout(1200);
    out[tag].camL1 = await camOf();
    out[tag].sons = await page.evaluate(({vw, vh}) => [...document.querySelectorAll('[data-g09-tribe-son]')].map(el => {
      const r = el.getBoundingClientRect();
      const t = [...el.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim());
      const rr = t ? (() => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); })() : null;
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), font: t ? getComputedStyle(t).fontSize : null,
        textH: rr ? +rr.height.toFixed(1) : null,
        inView: r.x < vw && r.x + r.width > 0 && r.y < vh && r.y + r.height > 0 };
    }), { vw: w, vh: h });
    out[tag].sonsSummary = out[tag].sons.length ? {
      count: out[tag].sons.length, minW: Math.min(...out[tag].sons.map(s=>s.w)), minH: Math.min(...out[tag].sons.map(s=>s.h)),
      fonts: [...new Set(out[tag].sons.map(s=>s.font))], textH: [...new Set(out[tag].sons.map(s=>s.textH))],
      inView: out[tag].sons.filter(s=>s.inView).length, below36: out[tag].sons.filter(s=>s.w<36||s.h<36).length } : null;
    delete out[tag].sons;
    const son = page.locator('[data-g09-tribe-son]').first();
    await son.click();
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    out[tag].camAfterBack = await camOf();
    out[tag].backPreserved = JSON.stringify(out[tag].camL1) === JSON.stringify(out[tag].camAfterBack);
    await page.screenshot({ path: `/tmp/pw13/tribes-${tag}.png` });
  }
  await ctx.close();
}
console.log(JSON.stringify(out,null,2).slice(0,4000));
await b.close();
