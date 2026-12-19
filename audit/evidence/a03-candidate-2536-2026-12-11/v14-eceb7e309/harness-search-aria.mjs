import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath:'/tmp/chromium', args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport:{width:1440,height:1000}, colorScheme:'light' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8113/rodosloviye/?atlas=svg', { waitUntil:'networkidle', timeout:90000 });
await page.locator('[data-g09-spatial]').waitFor({ state:'visible', timeout:60000 });
await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
await page.waitForTimeout(600);
await page.locator('#g09-spatial-search').click();
const t0 = Date.now();
await page.locator('#g09-spatial-search').type('Авра', { delay: 40 });
await page.waitForFunction(() => document.querySelector('[role="listbox"] button'), { timeout: 8000 });
const ms = Date.now() - t0;
const struct = await page.evaluate(() => {
  const lb = document.querySelector('[role="listbox"]');
  const kids = [...lb.children].map(el => ({ tag: el.tagName, role: el.getAttribute('role'), cls: String(el.className).slice(0,40), text: (el.textContent||'').replace(/\s+/g,' ').slice(0,40) }));
  const inner = [...lb.querySelectorAll('*')].map(el => ({ tag: el.tagName, role: el.getAttribute('role') })).filter(x => x.role).slice(0,10);
  const input = document.querySelector('#g09-spatial-search');
  return { lbRole: lb.getAttribute('role'), kids, rolesInside: inner, inputExpanded: input.getAttribute('aria-expanded'),
    inputControls: input.getAttribute('aria-controls'), inputActiveDesc: input.getAttribute('aria-activedescendant'),
    inputRole: input.getAttribute('role'), inputLabel: input.getAttribute('aria-label'), lbId: lb.id };
});
console.log(JSON.stringify({ typeToResultMs: ms, struct }, null, 1).slice(0,2500));
await b.close();
