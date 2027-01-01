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
    await page.locator('.at-actions a[href="#contents"]').click();
    await page.waitForSelector('#contents:target');
    await page.locator('#sources summary').focus();
    await page.keyboard.press('Enter');
    const shelf = page.locator('#sources[open]');
    const originals = await shelf.locator('a.at-source').evaluateAll(nodes=>nodes.map(a=>a.href));
    assert.equal(new Set(originals).size,5);
    assert(originals.every(h=>h.startsWith('https://')));
    const returns = await shelf.locator('a.at-return').evaluateAll(nodes=>nodes.map(a=>a.href));
    assert.deepEqual(returns,cases.map(c=>c.url));
    await check(page);
    if (width===390) {
      await shelf.locator('.at-word-link').click();
      await page.waitForSelector('figure#kosmos:target');
      await check(page);
      const chart = page.locator('#kosmos');
      assert.equal(await chart.locator('.at-lex-verses a').count(),17);
      assert.equal(await chart.locator('i').count(),23);
      await chart.locator('nav a').first().click();
      await page.waitForSelector('#article-content h3:target');
      assert.match(await page.locator('h3:target').textContent(),/значение слова/);
      await page.goto(url.href);
      await page.locator('#sources summary').click();
      await shelf.locator('.at-parallel:not(.at-word-link)').click();
      await page.waitForSelector('#article-content h3:target');
      assert.match(await page.locator('h3:target').textContent(),/Дело или цена/);
      assert.equal(await page.locator('#article-content table tbody tr').count(),3);
      await page.goto(url.href);
    }
    await page.locator('#review summary').click();
    const questions = await page.locator('#review li a').evaluateAll(rows=>rows.map(a=>({
      href:a.href, text:a.querySelector('.at-inquiry').textContent.trim()
    })));
    assert.equal(questions.length,links.length);
    assert.deepEqual(questions.map(q=>q.href.split('#')[0]),links);
    await check(page);
    await page.locator('#review summary').click();
    const selected = [320,390,1280,1440].indexOf(width);
    for (const [i, entry] of cases.entries()) {
      if (width !== 390 && i !== selected) continue;
      if (i > 0 && width === 390) await page.goto(url.href);
      await page.locator('.at-focus nav a').nth(i).click();
      await page.waitForSelector('#article-content h3:target');
      const target = page.locator('h3:target');
      assert.equal((await target.textContent()).trim(),entry.name + '. ' + entry.question);
      assert.equal(new URL(page.url()).pathname, new URL(entry.url).pathname);
      const cited = await target.evaluate(h=>{
        const urls = [];
        for (let item=h.nextElementSibling;item && !item.matches('h2,h3'); item=item.nextElementSibling) {
          for (const a of item.querySelectorAll('a[href]')) urls.push(a.href);
        }
        return urls;
      });
      assert(cited.includes(originals[i]),entry.name+' — проверьте издание и страницу');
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
    let tables = 0;
    for (const [index,path] of links.entries()) {
      const page = await open(path, width);
      await check(page);
      assert.equal(await page.locator('article h1').count(),1);
      const body = page.locator('#article-content');
      assert(await body.locator('h2[id]').count());
      assert.doesNotMatch(await body.textContent(), /Научное приложение|PUBLICATION_HOLD|RIGHTS_HOLD|publicationEligible/);
      assert.equal(await page.locator('.at-neighbours a').count(),2);
      assert.equal(await page.locator('#kosmos').count(),index===8?1:0);
      const reference = page.locator('.at-discuss a');
      const question = questions[index];
      assert.equal((await page.locator('.at-discuss p').textContent()).trim(),question.text);
      assert.equal(await reference.evaluate(a=>a.href),question.href);
      const target = await reference.evaluate(a=>document.getElementById(decodeURIComponent(a.hash.slice(1)))?.matches('#article-content :is(h2,h3)'));
      assert(target, 'Не найден раздел для вопроса ' + path);
      const summaries = await body.locator('table').evaluateAll(tables=>tables.map(table=>{
        const headings = [...table.tHead.rows[0].cells].map(c=>c.textContent.trim());
        const cells = [...table.tBodies[0].rows].flatMap(row=>[...row.cells]);
        return cells.length>0 && cells.every(c=>{
          const label = c.querySelector('.at-col-label');
          return c.scrollWidth<=c.clientWidth+1 && label?.textContent===headings[c.cellIndex] &&
            label.getAttribute('aria-hidden')==='true' && label.getClientRects().length;
        });
      }));
      assert(summaries.every(Boolean),'Таблица не читается целиком на ' + path);
      tables += summaries.length;
      await page.close();
    }
    assert(tables > 0);
    console.log('18 chapters checked,',tables,'tables');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
