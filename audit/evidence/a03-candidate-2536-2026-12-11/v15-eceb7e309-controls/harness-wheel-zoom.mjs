import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath:'/tmp/chromium', args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
for (const [w,h] of [[1024,768],[1440,1000]]) {
  const ctx = await b.newContext({ viewport:{width:w,height:h}, colorScheme:'light' });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8114/rodosloviye/?atlas=svg', { waitUntil:'networkidle', timeout:90000 });
  await page.locator('[data-g09-spatial]').waitFor({ state:'visible', timeout:60000 });
  await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
  await page.waitForTimeout(600);
  const box = await page.locator('[data-g09-spatial]').boundingBox();
  const scaleOf = () => page.evaluate(() => { const a = document.querySelector('[data-g09-anchor]');
    let el = a; while (el && el !== document.body) { const t = getComputedStyle(el).transform; if (t && t.startsWith('matrix')) return +t.match(/matrix\(([^)]+)\)/)[1].split(',')[0]; el = el.parentElement; } return null; });
  const s0 = await scaleOf(); const y0 = await page.evaluate(() => Math.round(window.scrollY));
  await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
  for (let i=0;i<8;i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(80); }
  const s1 = await scaleOf(); const y1 = await page.evaluate(() => Math.round(window.scrollY));
  // wheel over a person card instead of empty canvas
  const card = await page.locator('[data-g09-anchor]').first().boundingBox().catch(() => null);
  if (card) { await page.mouse.move(card.x + card.width/2, card.y + card.height/2);
    for (let i=0;i<8;i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(80); } }
  const s2 = await scaleOf(); const y2 = await page.evaluate(() => Math.round(window.scrollY));
  console.log(JSON.stringify({ viewport: `${w}x${h}`, s0, afterEmptyCanvas: { s1, scrollY: y1, scrollDelta: y1 - y0 }, afterOverCard: { s2, scrollY: y2 } }));
  await ctx.close();
}
await b.close();
