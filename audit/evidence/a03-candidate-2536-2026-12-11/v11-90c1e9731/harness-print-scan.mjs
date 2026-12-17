import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8109/rodosloviye/?atlas=svg', { waitUntil: 'networkidle', timeout: 90000 });
await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(400);
const out = await page.evaluate(() => {
  const vw = 794; // A4 width in CSS px at 96dpi
  const over = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 2 || r.left < -2)) {
      over.push({ tag: el.tagName, cls: String(el.className || '').slice(0, 40), l: +r.left.toFixed(1), r: +r.right.toFixed(1) });
    }
  }
  return { viewportWidth: vw, overflowing: over.length, sample: over.slice(0, 8), docScrollWidth: document.documentElement.scrollWidth };
});
console.log(JSON.stringify(out, null, 2));
await b.close();
