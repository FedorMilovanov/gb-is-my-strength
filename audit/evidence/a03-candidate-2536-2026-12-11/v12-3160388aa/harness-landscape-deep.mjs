import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8110';
const b = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, colorScheme: 'light' });
const page = await ctx.newPage();
await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
await page.waitForTimeout(700);
const out = {};
out.chrome = await page.evaluate(() => {
  const r = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { y: Math.round(b.y), h: Math.round(b.height), w: Math.round(b.width) }; };
  return { siteHeader: r('.mcp-top'), atlasTopbar: r('.g09-topbar'), spatial: r('[data-g09-spatial]'), scene: r('[data-g09-scene]'), stage: r('.g09-stage'), svg: r('[data-g09-spatial] svg') };
});
await page.locator('[data-g09-nav-toggle]').click();
await page.waitForTimeout(300);
await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
await page.waitForTimeout(900);
out.after = await page.evaluate(() => {
  const r = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { y: Math.round(b.y), h: Math.round(b.height), w: Math.round(b.width) }; };
  const cards = [...document.querySelectorAll('[data-g09-family-person]')].map(el => { const b = el.getBoundingClientRect(); return { w: +b.width.toFixed(1), h: +b.height.toFixed(1), font: (() => { const t = [...el.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent||'').trim()); const s = t.map(n => parseFloat(getComputedStyle(n).fontSize)).filter(v => v > 0); return s.length ? Math.max(...s) : null; })() }; });
  const scenes = [...document.querySelectorAll('[data-g09-scene]')].map(el => ({ s: el.getAttribute('data-g09-scene'), vis: el.getBoundingClientRect().width > 0 }));
  return { topbar: r('.g09-topbar'), stage: r('.g09-stage'), svg: r('[data-g09-spatial] svg'), cards: cards.length,
    cardWH: cards.slice(0, 4), fonts: [...new Set(cards.map(c => c.font).filter(Boolean))].sort((a,b)=>a-b), scenes,
    docScrollH: document.documentElement.scrollHeight, winH: window.innerHeight };
});
console.log(JSON.stringify(out, null, 2));
await b.close();
