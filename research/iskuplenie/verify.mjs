import { strict as assert } from 'node:assert';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:4321/');
assert(['localhost', '127.0.0.1'].includes(url.hostname), 'Use a local review build');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
try {
  const errors = [];
  const open = async (href, width) => {
    const page = await browser.newPage({ serviceWorkers:'block', viewport:{width,height:840} });
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => {
      if (r.url().startsWith(url.origin) && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    await page.goto(href);
    return page;
  };
  const check = async page => {
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + page.url());
    assert.match(await page.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
  };
  for (const width of [320, 390, 1280, 1440]) {
    const page = await open(url.href, width);
    await check(page);
    const links = await page.locator('.at-group li a').evaluateAll(nodes => nodes.map(n => n.href));
    assert.equal(new Set(links).size,18);
    const authors = page.locator('.at-focus nav a');
    assert.equal(await authors.count(),5);
    const cases = await authors.evaluateAll(nodes => nodes.map(n => ({
      url:n.href,
      name:n.querySelector('.at-author').firstChild.textContent.trim(),
      question:n.querySelector('small').textContent.trim(),
    })));
    assert.equal(new Set(cases.map(c => c.url)).size,5);
    const selected = [320,390,1280,1440].indexOf(width);
    for (const [i, entry] of cases.entries()) {
      if (width !== 390 && i !== selected) continue;
      if (i > 0 && width === 390) await page.goto(url.href);
      await page.locator('.at-focus nav a').nth(i).click();
      await page.waitForSelector('#article-content h3:target');
      const target = page.locator('h3:target');
      assert.equal((await target.textContent()).trim(),entry.name + '. ' + entry.question);
      assert.equal(new URL(page.url()).pathname, new URL(entry.url).pathname);
      await check(page);
      console.log(width, entry.name);
    }
    if (width === 390) {
      await page.locator('#mobPartTocBtn').click();
      await page.waitForSelector('#partTocOverlay[aria-hidden="false"]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#partTocOverlay[aria-hidden="true"]',{state:'attached'});
    }
    await page.close();
    if (width !== 320) continue;
    for (const path of links) {
      const page = await open(path, width);
      await check(page);
      assert.equal(await page.locator('article h1').count(),1);
      const body = page.locator('#article-content');
      assert(await body.locator('h2[id]').count());
      assert.doesNotMatch(await body.textContent(), /Научное приложение|PUBLICATION_HOLD|RIGHTS_HOLD|publicationEligible/);
      assert.equal(await page.locator('.at-neighbours a').count(),2);
      await page.close();
    }
    console.log('18 chapters checked');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
