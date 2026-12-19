import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath:'/tmp/chromium', args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport:{width:1440,height:1000}, colorScheme:'light' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8112/rodosloviye/?atlas=svg', { waitUntil:'networkidle', timeout:90000 });
await page.locator('[data-g09-spatial]').waitFor({ state:'visible', timeout:60000 });
await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
await page.waitForTimeout(600);
if (!await page.locator('[data-g09-quick-cluster="abraham-descendants"]').count()) {
  await page.locator('[data-g09-nav-toggle]').click();
  await page.waitForTimeout(400);
}
const quick = await page.evaluate(() => [...document.querySelectorAll('[data-g09-quick-cluster]')].map(el => ({ id: el.getAttribute('data-g09-quick-cluster'), text: (el.textContent||'').replace(/\s+/g,' ').trim() })));
await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
await page.waitForTimeout(900);
const scene = await page.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene]');
  const texts = [...sc.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent||'').trim()).map(n => n.textContent.trim());
  return { textsSample: texts.slice(0, 40), has102: texts.some(t => /102/.test(t)), hasIz: texts.filter(t => /из |показан|в срезе|остал/i.test(t)).slice(0, 10),
    cards: document.querySelectorAll('[data-g09-family-person]').length };
});
console.log(JSON.stringify({ quick, scene }, null, 1).slice(0, 3000));
await b.close();
