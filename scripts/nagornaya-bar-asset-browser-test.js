#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium, webkit } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2',
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(DIST, rel);
      if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

// Rectangles include the title's own margins only indirectly. Compare the
// icon with the first line box, even when a long title wraps to four lines.
async function assertHeadingLayout(page, part, width) {
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready;
    const headings = [...document.querySelectorAll('main .group > .flex > h2')];
    return headings.map(title => {
      const row = title.parentElement, group = row.parentElement;
      const icon = title.previousElementSibling.getBoundingClientRect();
      const h = title.getBoundingClientRect(), line = parseFloat(getComputedStyle(title).lineHeight);
      const caption = group.querySelector(':scope > p.ml-14')?.getBoundingClientRect();
      const card = group.nextElementSibling;
      const body = card?.matches('.bg-white.border') ? card.querySelector(':scope > p') : null;
      const inset = group.getBoundingClientRect().left;
      return {
        id:title.id,
        vertical: Math.abs(icon.top + icon.height / 2 - h.top - line / 2),
        caption: caption ? Math.abs(h.left - caption.left) : 0,
        body: body ? Math.abs(h.left - body.getBoundingClientRect().left) : 0,
        overflow: Math.max(h.right, caption?.right || 0) - group.getBoundingClientRect().right,
        gutter: h.left - inset,
        gap: h.left - icon.right,
      };
    });
  });
  assert.equal(metrics.length, [10,10,10,13,10][part - 1], 'chapter ' + part + ' headings');
  for (const m of metrics) {
    assert(m.vertical <= 1 && m.caption <= 1 && m.body <= 1 && m.overflow <= 1 &&
      m.gutter >= 18 && m.gap >= 3, 'Heading ' + part + ' @' + width + ' ' + JSON.stringify(m));
  }
}

async function verifyStudy(page) {
  const source = page.locator('main .group > .flex > h2').nth(1);
  await source.evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
  await page.waitForTimeout(380);
  // A browser can compensate for the first header reflow via scroll
  // anchoring yet lose a full line after several open/close cycles.
  const geometry = () => source.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const h1 = document.querySelector('main h1').getBoundingClientRect();
    return {x:rect.x, y:rect.y, width:rect.width, pageY:rect.y+scrollY, titleHeight:h1.height};
  });
  const title = await geometry();
  const edge = page.locator('#npUEdgeToggle');
  for (const expanded of [true,false,true,false,true]) {
    await edge.click();
    assert.equal(await edge.getAttribute('aria-expanded'), String(expanded));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const after = await geometry();
    for (const key of Object.keys(title)) {
      assert(Math.abs(after[key]-title[key])<=0.5, 'Reader drift on '+key+' '+JSON.stringify({title,after}));
    }
  }
  await page.locator('#npUHistoryButton').click();
  const id = await source.getAttribute('id');
  await page.waitForFunction(id => [...document.querySelectorAll('#npUHistoryDrawer [data-np-u-goto]')]
    .some(el => el.dataset.npUGoto === id), id, {timeout:4000});
  await page.keyboard.press('Escape');
  const opened = await source.boundingBox();
  for (const key of ['x','y','width']) assert(Math.abs(opened[key]-title[key])<=2,'Reading position shifted on '+key);
  const follow = page.locator('#npUFollowToggle');
  for (const pressed of ['false', 'true']) {
    await follow.click();
    assert.equal(await follow.getAttribute('aria-pressed'),pressed);
  }
  await page.locator('#npUFollowHint').waitFor({state:'hidden',timeout:1500});
  await page.locator('#npW57NotesDetails > summary').click();
  const palette = page.locator('#npW57Palette');
  assert.equal(await palette.locator('button').count(),5);
  for (const color of ['blue','rose','lime','amber','sage']) {
    await palette.locator('[data-color='+color+']').click();
    assert.equal(await palette.locator('[aria-pressed=true]').getAttribute('data-color'),color);
  }
  const sample = await source.evaluate(el => {
    const p = el.closest('.group').nextElementSibling.querySelector('p');
    p.scrollIntoView({block:'center',behavior:'instant'});
    const range = document.createRange(), s = getSelection();
    range.setStart(p.firstChild,0);
    range.setEnd(p.firstChild,Math.min(p.firstChild.length,115));
    s.removeAllRanges(); s.addRange(range);
    return s.toString().slice(0,10);
  });
  const toolbar = page.locator('#npW57SelectionToolbar');
  await toolbar.waitFor({state:'visible', timeout:5000});
  for (const delta of [0,78,-45]) {
    const box = await page.evaluate(async delta => {
      scrollBy({top:delta,behavior:'instant'});
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const c = document.querySelector('article[data-reader-projection]').getBoundingClientRect();
      const t = document.querySelector('#npW57SelectionToolbar').getBoundingClientRect();
      const s = getSelection().getRangeAt(0).getBoundingClientRect();
      return [t.width > 0, t.left >= c.left - 1, t.right <= c.right + 1, t.top >= 0,
        t.bottom <= innerHeight, t.top >= s.bottom || t.bottom <= s.top];
    }, delta);
    assert(box.every(Boolean),'selection toolbar clipped or overlapping ' + JSON.stringify(box));
  }
  await toolbar.locator('[data-w57-action=marker]').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]')
    .some(x => x.annotation?.color === 'sage'),null,{timeout:5000});
  const search = page.locator('#npW57NotesDetails input[type=search]');
  await search.fill(sample);
  await page.locator('#npW57NotesList li[data-id]:visible').first().waitFor();
  await palette.locator('[data-color=blue]').click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gb-highlights-v1'))[0].annotation.color),'sage');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => document.getElementById('npW57NotesList')?.querySelector('li[data-id]') &&
    (!window.CSS?.highlights || CSS.highlights.get('np-w57-marker-sage')?.size > 0),null,{timeout:8000});
}

(async () => {
  assert(fs.existsSync(path.join(DIST, 'nagornaya/chast-1/index.html')), 'run production-like build first');
  const server = await serve();
  const port = server.address().port;
  const browser = await chromium.launch({ headless: true, ...(process.env.GB_PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.GB_PLAYWRIGHT_CHROMIUM } : {}) });
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+port+'/')?r.continue():r.abort());
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));

    // Landing and reference pages keep site navigation. Chapters get Reader.
    const topBarRoutes = ['/nagornaya/', '/nagornaya/istochniki/', '/nagornaya/nakhodki/'];
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of topBarRoutes) {
        await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#menuBtn', { state: 'visible' });
        await page.waitForTimeout(150);
        const trigger = await page.evaluate(() => {
          const btn = document.getElementById('menuBtn');
          const icon = btn.querySelector('div');
          const b = btn.getBoundingClientRect();
          const i = icon.getBoundingClientRect();
          return {
            width: Math.round(b.width), height: Math.round(b.height),
            dx: Math.round((i.left + i.width / 2) - (b.left + b.width / 2)),
            dy: Math.round((i.top + i.height / 2) - (b.top + b.height / 2)),
            expanded: btn.getAttribute('aria-expanded'),
          };
        });
        assert(trigger.width >= 44 && trigger.height >= 44, `${route} @ ${width}: menu trigger ${trigger.width}x${trigger.height} < 44x44`);
        assert(Math.abs(trigger.dx) <= 1 && Math.abs(trigger.dy) <= 1, `${route} @ ${width}: menu glyph off-centre (${trigger.dx},${trigger.dy})`);
        assert.strictEqual(trigger.expanded, 'false', `${route} @ ${width}: menu starts expanded`);
        await page.locator('#menuBtn').click();
        await page.waitForFunction(() => document.getElementById('menuBtn').getAttribute('aria-expanded') === 'true');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.getElementById('menuBtn').getAttribute('aria-expanded') === 'false');
        console.log(`PASS top bar ${route} @ ${width}: menu trigger ${trigger.width}x${trigger.height}, glyph offset ${trigger.dx},${trigger.dy}, opens and Esc-closes`);
      }
    }

    await page.close();
    // Mobile and tablet share a single runtime. Only a crossing of 1121px
    // permits one reload to pick up the desktop presentation.
    for (const engine of [chromium, webkit]) {
      const adaptive = engine === chromium ? browser : await engine.launch();
      try {
        for (let part = 1; part <= 5; part++) {
          const p = await adaptive.newPage({ viewport: { width: 1024, height: 844 },
            reducedMotion: 'reduce', serviceWorkers: 'block' });
          p.setDefaultTimeout(12000);
          const origin = 'http://127.0.0.1:' + port;
          const name = engine.name() + ' part ' + part;
          await p.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
          p.on('pageerror', e => pageErrors.push(name + ': ' + e.message));
          try {
            await p.goto(origin + '/nagornaya/chast-' + part + '/', { waitUntil: 'load' });
            const epoch = await p.evaluate(() => performance.timeOrigin);
            const toc = p.locator('#mobPartTocBtn');
            const overlay = p.locator('#partTocOverlay');
            const save = p.locator('.mobile-top-save');
            for (const width of [390, 1024, 360, 320, 1120]) {
              await p.setViewportSize({width, height:844});
              await toc.waitFor();
              await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
              await assertHeadingLayout(p,part,width);
              const state = await p.evaluate(() => {
                const shown = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
                const count = selector => [...document.querySelectorAll(selector)].filter(shown).length;
                return { epoch:performance.timeOrigin, overflow:document.documentElement.scrollWidth - innerWidth,
                  legacy:document.querySelectorAll('#bottomBar,#btocOverlay,.gb-mobile-fallback-controls').length,
                  chrome:count('[data-reader-engine="series"][data-reader-series="nagornaya"]'),
                  play:count('.reader-mobile-play'), save:count('.mobile-top-save'), settings:count('#mobSettingsBtn'),
                  bars:count('.mobile-bottom-bar'), content:count('main > article[data-pagefind-body]') };
              });
              assert.deepStrictEqual(state, {epoch, overflow:0, legacy:0, chrome:1, play:1, save:1,
                settings:1, bars:1, content:1}, name + ' @' + width + ' ' + JSON.stringify(state));
              if (width > 390) continue;
              const bounds = await toc.boundingBox();
              assert(bounds.width >= 44 && bounds.height >= 44, name + ' TOC target');
              await toc.click();
              await p.waitForFunction(() => document.getElementById('partTocOverlay').getAttribute('aria-hidden') === 'false');
              assert(await overlay.locator('[role="dialog"]').isVisible());
              await p.keyboard.press('Escape');
              await p.waitForFunction(() => !document.documentElement.hasAttribute('data-scroll-locked') &&
                document.getElementById('partTocOverlay').getAttribute('aria-hidden') === 'true');
              const before = await save.getAttribute('aria-pressed');
              assert(['true','false'].includes(before), name + ' Save state');
              for (const value of [String(before !== 'true'), before]) {
                await save.click();
                await p.waitForFunction(value => document.querySelector('.mobile-top-save').getAttribute('aria-pressed') === value, value);
              }
              if (engine === chromium && width === 390) {
                await p.emulateMedia({media:'print'});
                assert(!await toc.isVisible() && !await overlay.isVisible() && await p.locator('main > article[data-pagefind-body]').isVisible(), name + ' print');
                await p.emulateMedia({media:'screen'});
                await toc.waitFor();
              }
            }
            await p.setViewportSize({width:1121,height:844});
            await p.waitForSelector('body.np-w57-ready main > article[data-pagefind-body]');
            for (const width of [1121, 1440]) {
              await p.setViewportSize({width,height:844});
              await assertHeadingLayout(p,part,width);
              const result = await p.evaluate(() => {
                const links = [...document.querySelectorAll('#gbs2Toc a')];
                return [document.documentElement.scrollWidth - innerWidth, links.length,
                  links.filter(a => !document.getElementById(decodeURIComponent(a.hash.slice(1)))).length,
                  document.querySelectorAll('[data-reader-integrated-rail="series"]').length];
              });
              assert.deepStrictEqual(result, [0, part === 4 ? 14 : 11, 0, 1], name + ' @' + width);
            }
            if (part === 4) await verifyStudy(p);
            console.log('PASS ' + name + ' mobile, tablet, desktop, anchors and Save round trip');
          } finally { await p.close(); }
        }
      } finally { if (adaptive !== browser) await adaptive.close(); }
    }
    assert.deepStrictEqual(pageErrors, [], `browser page errors:\n${pageErrors.join('\n')}`);
    console.log('✅ Nagornaya bar browser matrix: parts 1–5 @ 320–1440');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
