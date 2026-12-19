import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8109';
const OUT = '/tmp/pw11';
const r1 = v => +v.toFixed(1);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, colorScheme: 'light' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
await page.locator('[data-g09-spatial]').scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
const out = { pageErrors: errors };
const st = await page.locator('[data-g09-spatial]').boundingBox();
out.stage = { x: r1(st.x), y: r1(st.y), w: r1(st.width), h: r1(st.height) };

const anchors = await page.locator('[data-g09-anchor]').evaluateAll(els => els.map(el => {
  const r = el.getBoundingClientRect();
  return { id: el.getAttribute('data-g09-anchor'), w: r.width, h: r.height, x: r.x, y: r.y,
    inView: r.x < 844 && r.x + r.width > 0 && r.y < 390 && r.y + r.height > 0 };
}));
out.l0 = {
  anchors: anchors.length,
  inView: anchors.filter(a => a.inView).length,
  minW: r1(Math.min(...anchors.map(a => a.w))),
  minH: r1(Math.min(...anchors.map(a => a.h))),
  firstY: r1(anchors[0].y),
};

const btns = await page.locator('.g09-topbar__actions button').evaluateAll(els => els.map(el => {
  const r = el.getBoundingClientRect();
  return { t: (el.textContent || '').trim().slice(0, 16), l: r.left, rt: r.right, w: r.width };
}));
out.topbar = { buttons: btns.map(b => ({ t: b.t, l: r1(b.l), rt: r1(b.rt), w: r1(b.w) })), clipped: btns.filter(b => b.l < 0 || b.rt > 844).length };
out.landscapeNavVisible = await page.locator('[data-g09-landscape-nav]').isVisible().catch(() => false);

const navToggle = page.locator('[data-g09-nav-toggle]');
out.navToggleCount = await navToggle.count();
if (out.navToggleCount) {
  await navToggle.click();
  await page.waitForTimeout(400);
  const quick = page.locator('[data-g09-quick-cluster="abraham-descendants"]');
  out.quickCount = await quick.count();
  if (out.quickCount) {
    await quick.click();
    await page.waitForTimeout(900);
    const cards = await page.locator('[data-g09-family-person]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { id: el.getAttribute('data-g09-family-person'), w: r.width, h: r.height,
        inView: r.x < 844 && r.x + r.width > 0 && r.y < 390 && r.y + r.height > 0 };
    }));
    out.ref09 = {
      cards: cards.length,
      inView: cards.filter(c => c.inView).length,
      minW: cards.length ? r1(Math.min(...cards.map(c => c.w))) : null,
      minH: cards.length ? r1(Math.min(...cards.map(c => c.h))) : null,
      below36: cards.filter(c => c.w < 36 || c.h < 36).length,
    };
    await page.screenshot({ path: `${OUT}/landscape-ref09.png` });
  }
} else {
  await page.screenshot({ path: `${OUT}/landscape.png` });
}
await browser.close();
fs.writeFileSync(`${OUT}/landscape.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
