import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath:'/tmp/chromium', args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport:{width:1024,height:768}, colorScheme:'light' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8114/rodosloviye/?atlas=svg', { waitUntil:'networkidle', timeout:90000 });
await page.locator('[data-g09-spatial]').waitFor({ state:'visible', timeout:60000 });
await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
await page.waitForTimeout(600);
const scaleOf = () => page.evaluate(() => { const a = document.querySelector('[data-g09-anchor]');
  let el = a; while (el && el !== document.body) { const t = getComputedStyle(el).transform; if (t && t.startsWith('matrix')) return +t.match(/matrix\(([^)]+)\)/)[1].split(',')[0]; el = el.parentElement; } return null; });
const nameH = () => page.evaluate(() => { const a = document.querySelector('[data-g09-anchor]');
  const t = a ? [...a.querySelectorAll('*')].find(n => !n.children.length && (n.textContent||'').trim()) : null;
  const r = t ? (() => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); })() : null; return r ? { h: +r.height.toFixed(1), w: +r.width.toFixed(1) } : null; });
const box = await page.locator('[data-g09-spatial]').boundingBox();
await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
const out = { s0: await scaleOf(), n0: await nameH() };
for (const n of [10, 20, 30]) {
  for (let i=0;i<10;i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(60); }
  out['after' + n] = { scale: await scaleOf(), name: await nameH() };
}
// back to fit? look for a "fit"/"обзор" control rendered at 1024
out.fitControls = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.getAttribute('aria-label')||b.textContent||'').trim()).filter(t => t).slice(0, 25));
// print chrome composition
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(300);
out.printChrome = await page.evaluate(() => {
  const groups = {};
  for (const el of [...document.querySelectorAll('button, [role="button"]')]) {
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0) continue;
    const k = el.closest('.g09-topbar') ? 'topbar' : el.closest('[data-g09-scene]') ? 'scene' : el.closest('#gbFloatingControls') ? 'floating' : 'other';
    groups[k] = (groups[k] || 0) + 1;
  }
  const tb = document.querySelector('.g09-topbar');
  return { groups, topbarText: tb ? tb.textContent.replace(/\s+/g,' ').trim().slice(0, 120) : null,
    topbarDisplay: tb ? getComputedStyle(tb).display : null };
});
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await b.close();
