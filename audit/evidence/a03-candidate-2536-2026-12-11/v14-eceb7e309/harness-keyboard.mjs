import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath:'/tmp/chromium', args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport:{width:1440,height:1000}, colorScheme:'light' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8113/rodosloviye/?atlas=svg', { waitUntil:'networkidle', timeout:90000 });
await page.locator('[data-g09-spatial]').waitFor({ state:'visible', timeout:60000 });
await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
await page.waitForTimeout(600);
const out = { start: await page.evaluate(() => document.querySelector('[data-g09-spatial]').getAttribute('data-g09-level')) };
await page.locator('#g09-spatial-search').click();
await page.keyboard.type('Авра');
await page.waitForTimeout(300);
out.afterType = await page.evaluate(() => ({ lb: !!document.querySelector('[role="listbox"]'), active: document.activeElement?.id }));
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(200);
out.afterArrow = await page.evaluate(() => ({ active: document.activeElement?.tagName + '#' + (document.activeElement?.id||''), expanded: document.querySelector('#g09-spatial-search')?.getAttribute('aria-expanded') }));
await page.keyboard.press('Enter');
await page.waitForTimeout(700);
out.afterEnter = await page.evaluate(() => ({ level: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'),
  details: !!document.querySelector('[data-genealogy-details]'),
  focus: document.activeElement?.tagName + '#' + (document.activeElement?.id||'') }));
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
out.afterEscape = await page.evaluate(() => ({ level: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'),
  lb: !!document.querySelector('[role="listbox"]') }));
// tab order: does Tab reach the atlas topbar from search?
await page.keyboard.press('Escape');
await page.locator('#g09-spatial-search').focus();
await page.keyboard.press('Tab');
out.tabAfterSearch = await page.evaluate(() => ({ tag: document.activeElement?.tagName, id: document.activeElement?.id || '', cls: String(document.activeElement?.className||'').slice(0,30) }));
console.log(JSON.stringify(out, null, 1));
await b.close();
