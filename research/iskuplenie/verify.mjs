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
    await page.route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
    await page.goto(href);
    return page;
  };
  // Check the final cascade, including the shared rail and mobile toolbar.
  const checkPalette = (page, dark = false) => page.waitForFunction(isDark => {
    const css = selector => getComputedStyle(document.querySelector(selector));
    const paper = isDark ? '16, 25, 39' : '246, 248, 252';
    if (css('.gbs2-world').backgroundColor !== 'rgb(' + paper + ')') return false;
    if (innerWidth < 1121) return css('.mobile-bottom-bar').backgroundColor === 'rgba(' + paper + ', 0.96)';
    const bg = css('.gbs-rail').backgroundImage;
    return bg.includes('rgb(17, 31, 53)') && bg.includes('rgb(9, 19, 35)') &&
      css('.gbs2-toc a:not(.gbs2-active)').color === 'rgb(192, 207, 228)';
  }, dark, {timeout:5000});
  const desktop = async page => {
    await page.waitForFunction(() => document.body.classList.contains('np-w57-ready') &&
      window.__NP_UNIVERSAL_PREVIEW__?.ready && window.__NP_W57_ANNOTATIONS__?.ready, null, {timeout:10000});
    assert.equal(await page.locator('script[data-gb-reader-desktop-bootstrap]').count(),1);
    assert(await page.locator('link[data-gb-reader-desktop-css]').evaluateAll(nodes =>
      nodes.length > 0 && nodes.every(n => n.sheet && matchMedia(n.media).matches)));
    const rail = page.locator('[data-reader-engine="series"] > [data-reader-integrated-rail="series"]');
    assert(await rail.isVisible());
    assert.equal(await rail.locator('a.gbs-rail-card').count(),17);
    const compact = rail.locator('.np-u-native-roman-compact');
    assert.equal(await compact.locator('.np-u-roman-shortcut').count(),18);
    assert.equal(await compact.locator('[aria-current="page"]').textContent(),
      (await page.locator('.gbs2-hero-cap').textContent()).trim().split(' ').at(-1));
    assert(await page.locator('#railSettingsBtn').isVisible());
    assert(await page.locator('.gb-ember.gbs-rail-ember').isVisible());
  };
  const check = async page => {
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + page.url());
    assert.match(await page.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
  };
  for (const width of [320, 390, 1280, 1440]) {
    const page = await open(url.href, width);
    await check(page);
    assert.equal(await page.locator('[data-gb-reader-desktop-bootstrap]').count(),0);
    const links = await page.locator('.at-group li a').evaluateAll(nodes => nodes.map(n => n.href));
    assert.equal(new Set(links).size,18);
    const cards = await page.locator('.at-group li img').evaluateAll(nodes=>nodes.map(n=>n.src));
    assert.equal(new Set(cards).size,18);
    assert.equal(await page.locator('[data-reader-cover-fit] img').count(),1);
    const book = await page.locator('.at-print').evaluate(async img=>{
      await img.decode();
      return {url:img.src, alt:img.alt};
    });
    assert(book.alt.trim());
    assert.equal(new URL(book.url).pathname,
      new URL(await page.locator('meta[property="og:image"]').getAttribute('content')).pathname);
    assert(!cards.includes(await page.locator('.at-print').evaluate(n=>n.src)));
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
      if (width !== 390 && width !== 1280 && i !== selected) continue;
      if (i > 0 && (width === 390 || width === 1280)) await page.goto(url.href);
      await page.locator('.at-focus nav a').nth(i).click();
      await page.waitForSelector('#article-content h3:target');
      if (width>=1121) {
        await desktop(page);
        await page.evaluate(() => document.fonts.ready);
      }
      const target = page.locator('h3:target');
      await page.waitForFunction(() => {
        const rect = document.querySelector('h3:target')?.getBoundingClientRect();
        return rect && rect.top >= 0 && rect.bottom < innerHeight;
      }, null, {timeout:5000});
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
      assert.equal((await page.locator('#mobPartTocBtn').boundingBox()).height,54);
      await checkPalette(page);
      await page.locator('#mobPartTocBtn').click();
      await page.waitForSelector('#partTocOverlay[aria-hidden="false"]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#partTocOverlay[aria-hidden="true"]',{state:'attached'});
    }
    await page.close();
    if (width === 1440) {
      const tablet = await open(links[8],1120);
      assert.equal((await tablet.locator('#mobPartTocBtn').boundingBox()).height,54);
      assert.equal(await tablet.locator('.np-w57-ready').count(),0);
      await check(tablet);
      await tablet.close();
      const reader = await open(links[0],1121);
      for (const [i,href] of links.entries()) {
        if (i) {
          if (i===1) await reader.setViewportSize({width:1440,height:900});
          await reader.goto(href);
        }
        await desktop(reader);
        await check(reader);
        const photo = await reader.locator('#gbs2Hero img').evaluate(async img=>{
          await img.decode();
          return [img.src, img.alt, img.naturalWidth];
        });
        assert.equal(photo[0],cards[i].replace('-600w.webp','.webp'));
        const og = await reader.locator('meta[property="og:image"]').getAttribute('content');
        assert.equal(new URL(photo[0]).pathname,new URL(og).pathname);
        assert(photo[1] && photo[2] >= 600);
        assert.equal(await reader.locator('.at-credit a').count(),[13,14].includes(i)?1:0);
        if (i !== 8) continue;
        await checkPalette(reader);
        const toggle = reader.locator('[data-reader-rail-toggle]');
        await toggle.click();
        await reader.waitForSelector('.reader-integrated-rail--compact .np-u-roman-shortcut[aria-current="page"]');
        await toggle.click();
        await reader.waitForSelector('#gbsTocToggle');
        await reader.locator('#gbsTocToggle').click();
        await reader.waitForSelector('#gbsTocToggle[aria-expanded="false"]');
        assert(await reader.locator('#gbsTocToggle').evaluate(button => {
          const box = button.getBoundingClientRect();
          return button.closest('.gbs2-current').getBoundingClientRect().bottom >= box.bottom;
        }), 'Кнопка оглавления выходит за границы карточки');
        await reader.locator('#gbsTocToggle').click();
        await reader.waitForSelector('#gbsTocToggle[aria-expanded="true"]');
        const section = reader.locator('#gbs2Toc a').first();
        const hash = await section.getAttribute('href');
        await section.click();
        await reader.waitForFunction(hash => {
          const y = document.getElementById(hash.slice(1)).getBoundingClientRect().top;
          return y >= 0 && y < innerHeight / 2;
        },hash,{timeout:5000});
        await reader.locator('#gbFcTheme').click();
        await reader.waitForSelector('html.dark');
        await checkPalette(reader, true);
        await reader.locator('#gbFcTheme').click();
        await reader.waitForSelector('html:not(.dark)');
        await checkPalette(reader);
        await reader.locator('.gb-ember.gbs-rail-ember').hover();
        await reader.locator('.gb-ember-expand.is-open [data-speed="1.25"]').click();
        await reader.waitForSelector('[data-speed="1.25"][aria-checked="true"]',{state:'attached'});
        await reader.mouse.move(400,200);
        await reader.locator('#railSettingsBtn').click();
        await reader.waitForSelector('#npUFontPanel:not([hidden])');
        await reader.keyboard.press('Escape');
        await reader.waitForSelector('#npUFontPanel[hidden]',{state:'attached'});
      }
      await reader.close();
      console.log('W57 ready on 18 chapters, compact rail, theme, TOC, 1120/1121 breakpoint');
    }
    if (width !== 320) continue;
    let tables = 0;
    for (const [index,path] of links.entries()) {
      const page = await open(path, width);
      await check(page);
      assert.equal(await page.locator('main h1').count(),1);
      const body = page.locator('#article-content');
      assert(await body.locator('h2[id]').count());
      assert.doesNotMatch(await body.textContent(), /Научное приложение|PUBLICATION_HOLD|RIGHTS_HOLD|publicationEligible/);
      const neighbours = await page.locator('.at-neighbours a').evaluateAll(nodes=>nodes.map(a=>a.href));
      const contents = new URL('#contents', url.href).href;
      assert.deepEqual(neighbours,[links[index-1] ?? contents,links[index+1] ?? contents]);
      assert(await body.locator('h2[id]').evaluateAll(nodes=>nodes.every(h=>{
        const number = h.querySelector('.at-section-number')?.textContent;
        return number && h.textContent.startsWith(number + ' ') &&
          h.id.startsWith(number.slice(0,-1) + '-');
      })), 'Нумерация разделов и адреса расходятся в ' + path);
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
