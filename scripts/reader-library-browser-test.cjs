#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { chromium, firefox, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const html = [
  '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Статья для теста · Господь Бог — Сила Моя</title>',
  '<style>body{margin:0;background:#faf6ef;color:#332a25;font:18px/1.7 Georgia,serif}',
  'main{max-width:640px;margin:60px auto;padding:20px}article p{max-width:100%}',
  '.hmbar{position:fixed;bottom:0;left:0;right:0;background:#24171b;color:#e9cfbd;display:flex;align-items:center;justify-content:end;gap:5px;height:52px;padding:0 12px}',
  '.hmbar button{width:36px;height:36px;color:inherit;background:none;border:0}',
  '@media(min-width:1200px){.hmbar{display:none}}',
  '#selection-share-popup{position:fixed;top:15px;left:12px;background:#342229;color:white;display:flex;z-index:900;padding:5px;border-radius:9px}',
  '</style></head><body>',
  '<main><article data-pagefind-body><h1>Статья для теста</h1><p id="demo">Размышление о богословском тексте и изучении Писания.</p>',
  '<p id="more">Достаточно длинный фрагмент для проверки сохранения выделенного текста.</p></article></main>',
  '<div id="selection-share-popup" role="toolbar" aria-hidden="false"></div>',
  '<div class="hmbar"><button class="gb-save" data-fc-action="save" aria-label="Сохранить статью" type="button">☆</button>',
  '<button id="hmShareBtn" type="button">↗</button></div>',
  '<script>window.SITE_CONFIG={version:"reader-library-test",site:{id:"gb"},page:{title:"Статья для теста"}};</script>',
  '<script type="module" src="/src/runtime/favorite-store.js"></script>',
  '<script src="/js/highlights.js"></script>',
  '</body></html>',
].join('');
const gbsHtml = html.replace('<body>','<body class="gbs-world">').replace('</head>',
  '<link rel="stylesheet" href="/css/floating-cluster.css"><style>.hmbar{display:none!important}.gbs2-bbar{display:none}@media(max-width:84.999em){.gbs2-bbar{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));height:60px;min-height:60px;box-sizing:border-box;padding:10px 12px;background:#fff4e9;z-index:2000;border:1px solid #a77d67;border-radius:22px;display:flex;align-items:center;gap:10px}}.gb-mobile-fallback-controls{display:none}@media(max-width:899px){.gb-mobile-fallback-controls{position:fixed!important;left:50%!important;bottom:calc(64px + env(safe-area-inset-bottom,0px))!important;z-index:2102!important;display:flex!important;align-items:center!important;gap:4px!important;transform:translateX(-50%)!important;min-height:44px;padding:5px 8px;background:#f7f0e9;border-radius:999px}}</style></head>')
  .replace('<script src="/js/highlights.js"></script>',
    '<div class="gbs2-world"><button type="button" id="gbs2Bbar" class="gbs2-bbar"><b>0%</b><span>Оглавление серии</span></button></div><div class="gb-mobile-fallback-controls" data-fc-root role="region" aria-label="Быстрые действия чтения"><button type="button" class="gb-ember" aria-label="Слушать">▶</button><button type="button" class="gb-save" aria-label="Сохранить">☆</button></div><script defer src="/js/highlights.js"></script>');

const w57Html=html.replace('<body>','<body class="np-w57-ready">')
  .replace('</head>','<link rel="stylesheet" href="/research/reader-w57-pilot/assets/reader_w57.css"></head>')
  .replace('<main>','<main class="np-u-reader-main">')
  .replace('<div id="selection-share-popup" role="toolbar" aria-hidden="false"></div>','')
  .replace('</body>','<aside id="npUResearch"><div class="np-u-right-scroll"></div></aside><script>window.GBReaderContract={articleRoot:()=>document.querySelector("article")};</script><script src="/research/reader-w57-pilot/assets/reader_w57_annotations.js"></script></body>');
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/js/highlights.js' || url.pathname === '/js/site-utils.js' || url.pathname === '/css/highlights-runtime.css' || url.pathname === '/css/floating-cluster.css' ||
      url.pathname === '/src/runtime/favorite-store.js' || url.pathname === '/js/reader-library-presenter.js' ||
      url.pathname === '/js/reader-library-storage.js' || url.pathname === '/js/reader-library-v3.js' || url.pathname === '/js/reader-library-research-core.js' || url.pathname === '/js/reader-library-dock.js' || url.pathname === '/js/reader-library-navigation.js' ||
      url.pathname === '/js/reader-library-record-transactions.js' || url.pathname === '/js/reader-library-selection.js' ||
      url.pathname === '/js/reader-library-ranges.js' || url.pathname === '/research/reader-w57-pilot/assets/reader_w57_annotations.js' || url.pathname === '/research/reader-w57-pilot/assets/reader_w57.css') {
    const file = path.join(root, url.pathname.replace(/^\//, ''));
    res.setHeader('Content-Type', file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
    res.end(fs.readFileSync(file));
  } else {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const transientHtml = html.replace('</head>', '<style>#selection-share-popup[aria-hidden="true"]{display:none}</style></head>').replace('<main>', '<button id="qa-unrelated" type="button">Другое действие</button><main>');
    res.end(url.pathname === '/articles/print-lock/' ? html.replace('<script src="/js/highlights.js">','<script src="/js/site-utils.js"></script><script src="/js/highlights.js">').replace('</article>','<div style="height:2400px">Продолжение статьи</div></article>') :
      url.pathname === '/articles/selection-argon/' ? w57Html :
      url.pathname === '/baptisty-rossii/' ? gbsHtml :
      url.pathname === '/articles/selection-native/' ? transientHtml :
      url.pathname === '/articles/selection-fallback/' ? transientHtml.replace('<div id="selection-share-popup" role="toolbar" aria-hidden="false"></div>', '') : html);
  }
});
const longQuote = 'Длинная выдержка из первой статьи для исследования, '.repeat(16);
const storedQuote = { id: 'old-quote', text: longQuote, url: '/articles/first/#:~:text=example', articleTitle: 'Первый материал', savedAt: 1700000000000 };
const storedNote = { id: 'old-note', text: 'Личная заметка к первой статье', articleTitle: 'Первый материал', url: '/articles/first/', savedAt: 1700000000010 };
function initStorage() {
  localStorage.setItem('gb-highlights-v1', JSON.stringify([storedQuote]));
  localStorage.setItem('gb-reader-notes-v1', JSON.stringify([storedNote]));
  localStorage.setItem('gb-favorites', JSON.stringify([{ path: '/articles/another', title: 'Второй материал', addedAt: 1700000000020 }]));
}

async function check(browserName, driver, url, width) {
  const browser = await driver.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width, height: 720 }, acceptDownloads: true });
  await context.addInitScript(({ quote, note }) => {
    localStorage.setItem('gb-highlights-v1', JSON.stringify([quote]));
    localStorage.setItem('gb-reader-notes-v1', JSON.stringify([note]));
    localStorage.setItem('gb-favorites', JSON.stringify([{ path: '/articles/another', title: 'Второй материал', addedAt: 1700000000020 }]));
  }, { quote: storedQuote, note: storedNote });
  const page = await context.newPage();
  try {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // The FAB is usable before the lazy docking module arrives. Hold the
  // real module on the previously failing Chromium/390 case to prove both
  // states independently rather than racing the module request.
  let releaseDock;
  const heldDock = browserName==='chromium' && width===390;
  const dockGate = heldDock ? new Promise(resolve=>{releaseDock=resolve}) : Promise.resolve();
  if(heldDock) await page.route(/\/js\/reader-library-dock\.js(?:\?|$)/,async route=>{
    await dockGate;
    await route.continue();
  });
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.locator('#gb-hl-fab').waitFor();
    if(heldDock){
      assert.equal(await page.locator('#gb-hl-fab.gb-hl-fab--docked').count(),0,'cold FAB exists before dock import');
      assert.equal(await page.locator('#gb-hl-fab').isVisible(),true,'cold FAB stays usable');
      releaseDock();
    }
    await page.locator('#gb-hl-fab.gb-hl-fab--docked').waitFor({state:'attached',timeout:10000});
    assert.equal(await page.locator('.hmbar #gb-hl-fab.gb-hl-fab--docked').count(), 1, 'bottom bar hosts shared library');
  } finally {releaseDock?.();}
  assert.equal(await page.locator('.gb-save').count(), 1, 'original SaveButton must remain intact');
  assert.equal(await page.locator('#gb-hl-fab').isVisible(), true, 'library remains visible with existing data');

  await page.locator('#gb-hl-fab').click();
  await page.locator('.gb-hl-item').first().waitFor();
  assert.equal(await page.locator('#gb-hl-backdrop').getAttribute('aria-hidden'), 'false');
  assert.equal(await page.locator('#gb-hl-item').count(), 0, 'no competing legacy item container');
  assert.equal(await page.locator('.gb-hl-item').count(), 3, 'legacy quotes, notes and favorites are united');
  assert.equal(await page.locator('#gb-hl-count').textContent(), '· 3');
  const overflow = await page.evaluate(() => ({ sheet: document.querySelector('#gb-hl-panel').scrollWidth, viewport: innerWidth }));
  assert(overflow.sheet <= overflow.viewport, 'library must fit narrow viewport');
  const longBody = page.locator('.gb-hl-item[data-type="quote"] .gb-hl-quote').first();
  assert(await longBody.evaluate((el) => el.classList.contains('is-collapsed')), 'long quote is collapsed');
  const expand = page.locator('.gb-hl-item[data-type="quote"] .gb-hl-expand').first();
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'), 'true');
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'), 'false');

  await page.locator('[data-library-tab="note"]').click();
  assert.equal(await page.locator('.gb-hl-item').count(), 1);
  await page.locator('[data-library-action="edit-note"]').click();
  assert.equal(await page.locator('#gb-hl-editor').isVisible(), true);
  await page.locator('#gb-hl-note-text').fill('Личная заметка изменена');
  await page.locator('#gb-hl-editor button[type="submit"]').click();
  await page.locator('#gb-hl-editor').waitFor({state:'hidden'});
  assert((await page.locator('.gb-hl-note').textContent()).includes('изменена'));

  await page.locator('#gb-hl-new-note').click();
  await page.locator('#gb-hl-note-text').fill('Вторая заметка текущей статьи');
  await page.locator('#gb-hl-editor button[type="submit"]').click();
  await page.locator('#gb-hl-editor').waitFor({state:'hidden'});
  assert.equal(await page.locator('.gb-hl-item[data-type="note"]').count(), 2);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')).length), 2);

  await page.locator('[data-library-tab="favorite"]').click();
  assert.equal(await page.locator('.gb-hl-item').count(), 1);
  await page.locator('#gb-hl-close').click();
  assert.equal(await page.locator('#gb-hl-backdrop').getAttribute('inert'), '');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'gb-hl-fab', 'focus returns to opener');

  const result = await page.evaluate(() => window.GBFavoriteStore.add({ path: '/articles/third', title: 'Третий материал' }));
  assert.equal(result.saved, true);
  await page.locator('#gb-hl-fab').click();
  await page.locator('.gb-hl-item').first().waitFor();
  await page.locator('[data-library-tab="favorite"]').click();
  assert.equal(await page.locator('.gb-hl-item').count(), 2, 'favorite store additions are live');
  await page.locator('[data-library-tab="all"]').click();
  await page.locator('#gb-hl-search').fill('Третий');
  assert.equal(await page.locator('.gb-hl-item').count(), 1);
  await page.locator('#gb-hl-search').fill('');
  await page.locator('#gb-hl-source').selectOption('Первый материал');
  assert.equal(await page.locator('.gb-hl-item').count(), 2, 'source filter selects quote and note');
  await page.locator('#gb-hl-source').selectOption('all');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#gb-hl-export').click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'gb-moya-biblioteka.md');
  await page.locator('#gb-hl-close').click();
  await page.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('more'));
    const selection = getSelection();
    selection.removeAllRanges(); selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await page.locator('#ss-save').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').length===2);
  const length = await page.evaluate(() => JSON.parse(localStorage.getItem('gb-highlights-v1')).length);
  assert.equal(length, 2, 'selection saved under existing quote key');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gb-highlights-v1'))[0].url.includes('#more:~:text=')), true,
    'saved quote source points to native text fragment at its section anchor');
  await page.locator('#ss-note').click();
  await page.locator('#gb-hl-editor').waitFor({state:'visible'});
  assert.equal(await page.locator('#gb-hl-editor').isVisible(), true);
  await page.locator('#gb-hl-note-text').fill('Заметка к новой цитате');
  await page.locator('#gb-hl-editor button[type="submit"]').click();
  await page.locator('#gb-hl-editor').waitFor({state:'hidden'});
  const linked = await page.evaluate(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')).some((x) => x.quoteText && x.quoteText.includes('Достаточно')));
  assert.equal(linked, true, 'notes can attach to selected quotes');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#gb-hl-backdrop').getAttribute('aria-hidden'), 'true');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(() => !document.getElementById('gb-hl-fab').classList.contains('gb-hl-fab--docked'));
  assert.equal(await page.locator('#gb-hl-fab').isVisible(), true, 'desktop fallback remains visible while mobile bar is hidden');
  assert.equal(await page.locator('#gb-hl-fab').evaluate((el) => el.parentElement === document.body), true, 'desktop book belongs to body, not hidden chrome');
  await page.locator('#gb-hl-fab').click();
  assert.equal(await page.locator('#gb-hl-panel').isVisible(), true, 'desktop floating book opens the same unified library');
  await page.locator('#gb-hl-close').click();
  await page.setViewportSize({ width, height: 720 });
  await page.waitForFunction(() => document.getElementById('gb-hl-fab').classList.contains('gb-hl-fab--docked'));
  assert.equal(await page.locator('#gb-hl-fab').isVisible(), true, 'book returns to mobile bar after resize');
  assert.deepEqual(errors, [], 'no client-side JS errors');
  console.log('PASS', browserName, width, 'legacy quote/favorite data, notes, expand, search, export, selection, accessibility');
  } finally { await browser.close(); }
}

async function checkGbs2(name, driver, url) {
  const browser = await driver.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await context.newPage();
  let releaseDock;
  let dockReleased = false;
  const dockGate = new Promise(resolve => {
    releaseDock = () => { if (!dockReleased) { dockReleased = true; resolve(); } };
  });
  try {
    const dockRequest = page.waitForRequest(request => request.url().includes('/js/reader-library-dock.js'));
    await page.route('**/js/reader-library-dock.js*', async route => {
      await dockGate;
      await route.continue();
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const sheet = document.getElementById('gbHlRuntimeCss')?.sheet;
      try { return Boolean(sheet && sheet.cssRules.length); } catch { return false; }
    });
    await page.locator('#gb-hl-fab').waitFor({ state: 'visible' });
    await page.waitForFunction(() => Boolean(
      document.querySelector('link[href^="/css/floating-cluster.css"]')?.sheet &&
      document.getElementById('gbHlRuntimeCss')?.sheet
    ));
    await dockRequest;

    const geometryAt = async width => {
      await page.setViewportSize({ width, height: 720 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      return page.evaluate(() => {
        const fab = document.getElementById('gb-hl-fab');
        const bar = document.getElementById('gbs2Bbar');
        const fallback = document.querySelector('.gb-mobile-fallback-controls');
        const f = fab.getBoundingClientRect(), b = bar.getBoundingClientRect();
        const top = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2);
        const visible = node => Boolean(node && node.getClientRects().length &&
          getComputedStyle(node).visibility !== 'hidden' && getComputedStyle(node).display !== 'none');
        return {
          docked: fab.classList.contains('gb-hl-fab--docked'),
          above: Number.parseFloat(getComputedStyle(fab).bottom) >= 80 && Number(getComputedStyle(fab).zIndex) >= 2102,
          barVisible: visible(bar),
          fallbackVisible: visible(fallback),
          fallbackParent: fab.parentElement === fallback,
          parent: fab.parentElement === document.body ? 'body' : (fab.parentElement?.className || 'other'),
          gap: visible(bar) ? b.top - f.bottom : null,
          hittable: top === fab || fab.contains(top),
          width: f.width,
          bottom: getComputedStyle(fab).bottom,
          zIndex: getComputedStyle(fab).zIndex,
          topElement: top && (top.id || top.className || top.tagName),
        };
      });
    };
    const assertGeometry = (geometry, width, phase) => {
      assert.equal(geometry.hittable, true, phase + ' GBS2 book must receive a real pointer hit at ' + width + ': ' + JSON.stringify(geometry));
      assert(geometry.width >= 43.5, phase + ' GBS2 book hit box must be at least 44px');
      if (width < 900) {
        assert.equal(geometry.barVisible, true, phase + ' GBS2 bar must be visible below 1360px');
        assert.equal(geometry.fallbackVisible, true, phase + ' mobile fallback must be visible below 900px');
        if (phase === 'cold') {
          assert.equal(geometry.docked, false, 'cold lazy-import state remains body-mounted');
          assert.equal(geometry.above, true, 'cold mobile FAB is provisionally raised above the GBS2 bar');
          assert.equal(geometry.parent, 'body');
          assert(geometry.gap >= 8, 'cold mobile FAB must clear the GBS2 bar');
        } else {
          assert.equal(geometry.docked, true, 'settled mobile FAB joins the fallback cluster');
          assert.equal(geometry.above, false);
          assert.equal(geometry.fallbackParent, true);
        }
      } else if (width < 1360) {
        assert.equal(geometry.barVisible, true, phase + ' GBS2 bar remains visible through 1359px');
        assert.equal(geometry.fallbackVisible, false, phase + ' mobile fallback is absent from 900px');
        assert.equal(geometry.docked, false, phase + ' medium-width FAB remains body-mounted');
        assert.equal(geometry.above, true, phase + ' medium-width FAB must be raised above the GBS2 bar');
        assert.equal(geometry.parent, 'body');
        assert(geometry.gap >= 8, phase + ' medium-width FAB must clear the GBS2 bar');
      } else {
        assert.equal(geometry.barVisible, false, phase + ' GBS2 bar is hidden from 1360px');
        assert.equal(geometry.fallbackVisible, false);
        assert.equal(geometry.docked, false);
        assert.equal(geometry.above, false);
        assert.equal(geometry.parent, 'body');
      }
    };

    // Hold the real dynamic import so the first layout cannot pass by winning
    // a timing race. Exercise both sides of each production breakpoint.
    for (const width of [320, 899, 900, 1024, 1359, 1360]) {
      assertGeometry(await geometryAt(width), width, 'cold');
    }

    const dockResponse = page.waitForResponse(response => response.url().includes('/js/reader-library-dock.js'));
    releaseDock();
    await dockResponse;
    await page.setViewportSize({ width: 320, height: 720 });
    await page.waitForFunction(() => document.getElementById('gb-hl-fab')?.classList.contains('gb-hl-fab--docked'), null, { timeout: 5000 });

    for (const width of [320, 390, 899, 900, 1024, 1280, 1359, 1360, 1440, 390]) {
      assertGeometry(await geometryAt(width), width, 'settled');
      await page.locator('#gb-hl-fab').click();
      await page.locator('#gb-hl-panel').waitFor({ state: 'visible' });
      await page.locator('#gb-hl-close').click();
    }
    assert.deepEqual(await page.locator('#gb-hl-fab').evaluate(el => ({
      inlineBottom: el.style.bottom, inlineZIndex: el.style.zIndex,
    })), { inlineBottom: '', inlineZIndex: '' }, 'no stale GBS2 inline placement remains after returning to mobile fallback');
    console.log('PASS', name, 'GBS2 cold/settled 320–1440, held lazy import, both breakpoints, real pointer hit');
  } finally {
    releaseDock?.();
    await browser.close();
  }
}

// Exercise actual touch activation on both transient surfaces, with a controlled
// first presenter request. Selection range setup is deterministic, not a claim
// of OS-native long-press selection or physical Android/iOS coverage.
async function checkTransientFocus(name,driver,base) {
  const browser=await driver.launch({headless:true}), failures=[];
  const cases=['close','cancel','failure','unrelated-escape','unrelated-reject','unrelated-resolve','unrelated-pointer-escape','unrelated-pointer-reject','unrelated-pointer-resolve','note-B','fab'];
  let passes=0;
  try {
    for(const surface of ['native','fallback']) for(const termination of cases) {
      const label=name+' '+surface+' '+termination;
      const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
      const page=await context.newPage();
      let release, signalRequest, requested=0, timer;
      const gate=new Promise(resolve=>{release=resolve});
      const requestSeen=new Promise(resolve=>{signalRequest=resolve});
      const errors=[],moduleRequests=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',req=>{const path=new URL(req.url()).pathname;if(path.startsWith('/js/reader-library-'))moduleRequests.push(path);});
      const rejected=['failure','unrelated-reject','unrelated-pointer-reject'].includes(termination);
      const unrelated=termination.startsWith('unrelated-');
      const pointer=termination.startsWith('unrelated-pointer-');
      let expectedUnrelatedFocus;
      const select=async id=>page.evaluate(id=>{
        const range=document.createRange();range.selectNodeContents(document.getElementById(id));
        const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
        const popup=document.getElementById('selection-share-popup');
        if(popup){popup.classList.add('ss-visible');popup.setAttribute('aria-hidden','false');}
        document.dispatchEvent(new Event('selectionchange'));
      },id);
      try {
        await page.route('**/js/reader-library-presenter.js?*',async route=>{
          requested++;signalRequest();await gate;
          if(rejected) await route.abort('failed'); else await route.continue();
        });
        await page.goto(base+'/articles/selection-'+surface+'/',{waitUntil:'load'});
        await page.locator('#gb-hl-fab.gb-hl-fab--docked').waitFor({state:'visible'});
        // Cold fixture has no reading-resume state and no user selection.
        assert.equal(moduleRequests.filter(p=>/reader-library-(selection|presenter|record-transactions|v3|research-core)\.js$/.test(p)).length,0,'cold page must not request action/presenter modules before selection');
        await page.locator('#demo').click();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(moduleRequests.filter(p=>p.endsWith('/reader-library-selection.js')).length,0,'ordinary mouse click does not request selection actions');
        await select('more');
        const note=page.locator(surface==='native'?'#ss-note':'#gb-hl-selbar-note');
        await note.waitFor({state:'visible'});
        assert.equal(moduleRequests.filter(p=>p.endsWith('/reader-library-selection.js')).length,1,'first selection loads one action module');
        assert.equal(moduleRequests.filter(p=>p.endsWith('/reader-library-presenter.js')).length,0,'selection alone does not load presenter');
        const before=await page.evaluate(()=>scrollY);
        await note.tap();
        await page.waitForFunction(()=>document.getElementById('gb-hl-fab')?.getAttribute('aria-busy')==='true');
        await Promise.race([requestSeen,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+': presenter request never intercepted')),10000);})]);
        clearTimeout(timer);
        assert.equal(requested,1,'one real presenter request');
        if(unrelated){
          if(pointer){
            await page.locator('#qa-unrelated').click();
            // WebKit intentionally may leave BODY focused after a pointer click.
            expectedUnrelatedFocus=await page.evaluate(()=>document.activeElement.id);
            assert.ok(expectedUnrelatedFocus==='qa-unrelated'||expectedUnrelatedFocus==='','pointer focus is engine-dependent');
            assert.notEqual(await page.locator('#gb-hl-fab').getAttribute('aria-busy'),'true','unrelated pointer cancels pending before presenter returns');
          } else {
            await page.locator('#qa-unrelated').focus();
            await page.waitForFunction(()=>document.activeElement?.id==='qa-unrelated');
            expectedUnrelatedFocus='qa-unrelated';
          }
          if(termination.endsWith('-escape')){
            await page.evaluate(()=>window.addEventListener('keydown',e=>{if(e.key==='Escape')window.qaEscapePrevented=e.defaultPrevented;},{once:true}));
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(()=>window.qaEscapePrevented),false,'unrelated Escape not consumed');
          }
          const failedRequest=rejected?page.waitForEvent('requestfailed',{predicate:req=>req.url().includes('/js/reader-library-presenter.js?')}):null;
          release();
          if(failedRequest)await failedRequest;
          else await page.locator('#gb-hl-backdrop[inert]').waitFor({state:'attached'});
          await page.waitForFunction(()=>document.getElementById('gb-hl-fab')?.getAttribute('aria-busy')!=='true');
          assert.equal(await page.evaluate(()=>document.activeElement.id),expectedUnrelatedFocus);
          assert.equal(await page.locator('#gb-hl-panel').isVisible(),false);
        } else if(termination==='cancel') {
          await page.keyboard.press('Escape');
          await page.waitForFunction(()=>document.getElementById('gb-hl-fab')?.getAttribute('aria-busy')!=='true');
          release();
          await page.locator('#gb-hl-backdrop[inert]').waitFor({state:'attached'});
        } else {
          if(termination==='note-B'){
            await select('demo');await note.waitFor({state:'visible'});await note.tap();
          } else if(termination==='fab') await page.locator('#gb-hl-fab').tap();
          release();
          if(rejected) await page.waitForFunction(()=>document.getElementById('gb-hl-toast')?.dataset.open==='true');
          else {
            await page.locator('#gb-hl-panel').waitFor({state:'visible'});
            if(termination==='fab')assert.equal(await page.locator('#gb-hl-editor').isVisible(),false,'obsolete note must not open editor');
            else {
              await page.locator('#gb-hl-editor').waitFor({state:'visible'});
              if(termination==='note-B')assert.match(await page.locator('#gb-hl-note-context').textContent(),/Размышление/,'latest selected text owns editor');
            }
            await page.locator('#gb-hl-close').tap();
          }
        }
        await page.waitForFunction(()=>document.getElementById('gb-hl-fab')?.getAttribute('aria-busy')!=='true'&&!document.getElementById('gb-hl-backdrop')?.classList.contains('is-open'));
        const after=await page.evaluate(()=>({id:document.activeElement.id,tag:document.activeElement.tagName,scroll:scrollY,
          visible:document.activeElement.getClientRects().length>0&&!document.activeElement.closest('[hidden],[inert],[aria-hidden="true"]'),
          lock:document.body.classList.contains('no-scroll'),expanded:document.getElementById('gb-hl-fab').getAttribute('aria-expanded'),
          busy:[...document.querySelectorAll('#ss-note,#gb-hl-selbar-note,#gb-hl-fab')].some(e=>e.getAttribute('aria-busy')==='true')}));
        assert.equal(after.visible,true);assert.equal(after.lock,false);assert.equal(after.expanded,'false');assert.equal(after.busy,false);
        if(unrelated)assert.equal(after.id,expectedUnrelatedFocus);
        else if(termination==='fab')assert.equal(after.id,'gb-hl-fab');
        else if(termination==='note-B')assert.equal(after.id,'demo','latest text owns return focus');
        else assert.ok(after.id==='more'||after.tag==='H1','stable authored reading target: '+JSON.stringify(after));
        if(!unrelated)assert.ok(Math.abs(after.scroll-before)<=1,'no scroll jump');
        assert.equal(requested,1,'one presenter import across intents');
        assert.equal(moduleRequests.filter(p=>p.endsWith('/reader-library-selection.js')).length,1,'warm actions reuse selection module');
        assert.equal(moduleRequests.filter(p=>p.endsWith('/reader-library-record-transactions.js')).length,0,'opening unsaved editor must not load transaction module');
        assert.deepEqual(errors,[]);
        passes++;console.log('PASS',label,'transient selection focus');
      } catch(error){failures.push(label+': '+error.message);console.error('FAIL',label,error.message);}
      finally {clearTimeout(timer);release();await context.close();}
    }
  } finally {await browser.close();}
  console.log(name+' transient focus: '+passes+'/'+(2*cases.length));
  assert.deepEqual(failures,[],'transient focus failures');
}

// A real focused button must survive reparenting in either direction,
// without stealing unrelated focus or focusing a newly inert destination.
async function checkNativeDockFocus(name, driver, base) {
  const browser = await driver.launch({headless:true});
  try {
    for (const mode of ['herm','gill','legacy','fallback','grok']) {
      for (const direction of ['into','out','unrelated','same','inert']) {
        const page = await browser.newPage({viewport:{width:390,height:844}});
        try {
          const fixture = base + '/__qa-dock-focus/';
          await page.route(fixture, route => route.fulfill({contentType:'text/html',body:'<button id="other">Other</button><div id="hosts"></div><button id="gb-hl-fab">Library</button>'}));
          await page.goto(fixture);
          const result = await page.evaluate(async ({mode,direction}) => {
            const {dockLibraryFab:dock} = await import('/js/reader-library-dock.js');
            const fab=document.getElementById('gb-hl-fab'), other=document.getElementById('other');
            const host=document.createElement('div');
            host.className={herm:'hmbar',gill:'mobile-bottom-bar',legacy:'bottom-bar-inner',fallback:'gb-mobile-fallback-controls',grok:'hrail--grok'}[mode];
            host.innerHTML=mode==='grok'?'<div class="hrail-bottom"></div>':mode==='herm'||mode==='gill'?'<div class="reader-mobile-action-cluster"><button data-reader-pdf>PDF</button></div>':mode==='legacy'?'<button id="barShareBtn">Share</button>':'';
            document.getElementById('hosts').append(host);
            if(direction==='out'||direction==='same') dock(fab);
            (direction==='unrelated'?other:fab).focus();
            // Retire the host without hiding it first: isolate the actual DOM move,
            // rather than an earlier browser blur caused by CSS display:none.
            if(direction==='out') host.className='retired-host';
            if(direction==='inert') host.inert=true;
            dock(fab);
            return {focus:document.activeElement.id,expected:direction==='unrelated'?'other':direction==='inert'?'':'gb-hl-fab',host:direction==='out'?fab.parentElement===document.body:host.contains(fab)};
          },{mode,direction});
          assert.equal(result.focus,result.expected,name+' '+mode+' '+direction+' focus');
          assert.equal(result.host,true,name+' '+mode+' '+direction+' host');
        } finally { await page.close(); }
      }
    }
  } finally { await browser.close(); }
}

// W73: real same-origin tabs, the actual shared Web Lock and the native
// selection surface. No user data: all keys belong to a disposable context.
async function checkStorageAndSelectionRaces(name,driver,base) {
  const browser=await driver.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const a=await context.newPage(),b=await context.newPage(),errors=[];
  const key='gb-reader-notes-v1',quoteKey='gb-highlights-v1';
  const lockName='gb-library:'+key;
  for(const page of [a,b])page.on('pageerror',e=>errors.push(e.message));
  const url=base+'/articles/selection-native/';
  try {
    await a.goto(url,{waitUntil:'load'});await b.goto(url,{waitUntil:'load'});
    for(const page of [a,b])await page.waitForFunction(()=>!!window.GBLibraryStorage&&!!window.GBHighlights&&!!navigator.locks);
    const hold=async()=>{
      await b.evaluate(lockName=>{
        window.qaHeld=false;
        window.qaLock=navigator.locks.request(lockName,()=>new Promise(resolve=>{window.qaRelease=resolve;window.qaHeld=true}));
      },lockName);
      await b.waitForFunction(()=>window.qaHeld===true);
    };
    const release=async()=>{await b.evaluate(async()=>{window.qaRelease?.();await window.qaLock;window.qaHeld=false});};
    const queued=()=>b.waitForFunction(async name=>(await navigator.locks.query()).pending.some(lock=>lock.name===name),lockName,{timeout:2500});
    const select=async id=>{
      await a.evaluate(id=>{
        const range=document.createRange();range.selectNodeContents(document.getElementById(id));
        const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
        const popup=document.getElementById('selection-share-popup');popup.classList.add('ss-visible');popup.setAttribute('aria-hidden','false');
        document.dispatchEvent(new Event('selectionchange'));
      },id);
      await a.locator('#ss-save').waitFor({state:'visible'});
    };
    // A completed save for the previous range must not conceal the newer popup.
    await select('more');await hold();
    await a.evaluate(()=>document.getElementById('ss-save').click());
    await queued();await select('demo');await release();
    await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'[]').length===1,quoteKey);
    // Allow the old feedback timer's full deadline, then inspect the actual DOM.
    await a.waitForTimeout(750);
    const selected=await a.evaluate(key=>({
      rows:JSON.parse(localStorage.getItem(key)||'[]'),
      text:getSelection().toString(),
      visible:document.getElementById('selection-share-popup').classList.contains('ss-visible'),
      hidden:document.getElementById('selection-share-popup').getAttribute('aria-hidden'),
      label:document.querySelector('#ss-save span').textContent
    }),quoteKey);
    assert.match(selected.rows[0].text,/Достаточно длинный/,'committed the original range');
    assert.match(selected.text,/Размышление/,'new selection preserved');
    assert.equal(selected.visible,true);assert.equal(selected.hidden,'false');assert.equal(selected.label,'Сохранить');
    // A pending writer may not repopulate a collection cleared by another tab.
    await a.evaluate(key=>localStorage.setItem(key,JSON.stringify([{id:'old',text:'old note'}])),key);
    await hold();
    await a.evaluate(key=>{
      window.qaPrepareCalls=0;
      window.qaWrite=window.GBLibraryStorage.mutateLibrary([key],stores=>{
        window.qaPrepareCalls++;
        return {changes:{[key]:[...stores[key],{id:'new',text:'new note'}]}};
      });
    },key);
    await queued();
    await a.evaluate(()=>{window.qaClearDelivered=false;window.addEventListener('storage',event=>{if(event.key===null&&event.storageArea===localStorage)window.qaClearDelivered=true;});});
    await b.evaluate(()=>localStorage.clear());
    await release();
    const result=await a.evaluate(async key=>({result:await window.qaWrite,calls:window.qaPrepareCalls,raw:localStorage.getItem(key)}),key);
    assert.equal(result.result.ok,false);assert.equal(result.result.reason,'storage-changed');
    assert.equal(result.calls,0,'cancelled before preparation');assert.equal(result.raw,null,'collection was not resurrected');
    // A fresh writer after the clear must still work, under the same owner.
    await a.waitForFunction(()=>window.qaClearDelivered===true);
    const fresh=await a.evaluate(async key=>({result:await window.GBLibraryStorage.mutateLibrary([key],()=>({changes:{[key]:[{id:'fresh',text:'fresh note'}]}})),raw:localStorage.getItem(key)}),key);
    assert.equal(fresh.result.ok,true);assert.equal(JSON.parse(fresh.raw)[0].id,'fresh');
    // Real IndexedDB and Web Locks, with a deterministic stale renderer read
    // injected only for this key. A fresh peer commit must not be overwritten.
    await b.waitForFunction(({key,raw})=>localStorage.getItem(key)===raw,{key,raw:fresh.raw});
    const peerRows=[{id:'peer',text:'newer peer note'}];
    const peerWrite=await b.evaluate(({key,rows})=>GBLibraryStorage.mutateLibrary([key],()=>({changes:{[key]:rows}})),{key,rows:peerRows});
    assert.equal(peerWrite.ok,true);
    const peerRaw=JSON.stringify(peerRows);
    await a.waitForFunction(({key,raw})=>localStorage.getItem(key)===raw,{key,raw:peerRaw});
    const rejected=await a.evaluate(async({key,stale})=>{
      const original=Storage.prototype.getItem;let prepared=0;
      Storage.prototype.getItem=function(k){return this===localStorage&&k===key?stale:original.call(this,k)};
      try{
        const result=await GBLibraryStorage.mutateLibrary([key],stores=>{
          prepared++;return {changes:{[key]:[...stores[key],{id:'stale',text:'must not commit'}]}};
        });
        return {result,prepared};
      }finally{Storage.prototype.getItem=original;}
    },{key,stale:fresh.raw});
    assert.equal(rejected.result.ok,false);assert.equal(rejected.result.reason,'storage-changed');
    assert.equal(rejected.prepared,0,'stale renderer must not enter preparation');
    assert.equal(await b.evaluate(key=>localStorage.getItem(key),key),peerRaw);
    const successor=await a.evaluate(key=>GBLibraryStorage.mutateLibrary([key],stores=>({
      changes:{[key]:[...stores[key],{id:'fresh-successor',text:'new edit'}]}
    })),key);
    assert.equal(successor.ok,true);
    const archive=await a.evaluate(()=>GBLibraryStorage.snapshotRaw());
    assert.equal(archive.ok,true);
    // Explicit recovery is permitted for an absent projection only when its
    // bytes match the known authority; external nonempty conflicts are refused.
    const restored=await a.evaluate(async({key,raw})=>{
      localStorage.removeItem(key);
      const result=await GBLibraryStorage.restoreRaw(raw);
      return {result,actual:localStorage.getItem(key)};
    },{key,raw:archive.raw});
    assert.equal(restored.result.ok,true);assert.equal(restored.actual,archive.raw[key]);
    const conflict=await a.evaluate(async({key,raw})=>{
      const external=JSON.stringify([{id:'legacy',text:'unannounced legacy writer'}]);
      localStorage.setItem(key,external);
      const snapshot=await GBLibraryStorage.snapshotRaw();
      const refusal=await GBLibraryStorage.restoreRaw(raw);
      const mutation=await GBLibraryStorage.mutateLibrary([key],()=>({changes:{[key]:[]}}));
      return {snapshot,refusal,mutation,actual:localStorage.getItem(key),external};
    },{key,raw:archive.raw});
    assert.equal(conflict.snapshot.ok,true);
    assert.equal(conflict.snapshot.raw[key],conflict.external);
    assert.equal(conflict.snapshot.authorityRaw[key],archive.raw[key]);
    assert.equal(conflict.refusal.ok,false);assert.equal(conflict.mutation.ok,false);
    assert.equal(conflict.actual,conflict.external,'unknown legacy bytes must remain intact');
    console.log('PASS',name,'durable authority stale projection, clear, fresh successor and recovery');
    assert.deepEqual(errors,[]);
    console.log('PASS',name,'same-origin storage and selection races');
  } finally {await context.close();await browser.close();}
}

// Legacy quotations must resolve against visible authored prose only.
// Keep actual DOM Range/CSS Highlight semantics; hidden duplicates used to
// either paint invisible content or make a visible match look ambiguous.
async function checkVisibleLegacy(name, driver, base) {
  const browser=await driver.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:720}});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base+'/articles/sample/');
    await page.waitForFunction(()=>!!window.GBHighlights);
    await page.evaluate(()=>window.GBHighlights.ensureRanges());
    const results=await page.evaluate(()=>{
      const article=document.querySelector('article');
      article.innerHTML=`<p id="visible">Начало. Видимая фраза. Конец.</p>
        <p><span class="gtip">Видимая фраза</span></p>
        <p><span hidden>Скрытая фраза А</span><span aria-hidden="true">Скрытая фраза Б</span>
        <span inert>Скрытая фраза В</span><span style="display:none">Скрытая фраза Г</span>
        <span style="visibility:hidden">Скрытая фраза Д</span></p>
        <p><span role="tooltip">Скрытая фраза Е</span><span class="btip">Скрытая фраза Ж</span></p>
        <div class="manuscript-quote--bilingual"><span class="mq-translation-russian">Русская сторона</span>
        <details class="mq-translation-flip"><summary class="mq-translation-toggle">Переключатель языка</summary>
        <span class="mq-translation-original">Original language</span></details></div>
        <p><span id="edge">Граничный отрывок</span><span hidden>Скрытый хвост</span><span>Следующий текст</span></p>
        <p>Неоднозначный фрагмент</p><p>Неоднозначный фрагмент</p>
        <p id="overlap">Контекст абаба конец.</p>
        <div id="ancestor"><p id="positional">Начало. Позиционный отрывок. Конец.</p></div>
        <details id="native-details"><summary>Обычное оглавление</summary><p>Закрытое содержание</p></details>`;
      const resolve=text=>window.GBHighlights.resolveRange({text,url:location.href},article);
      const range=resolve('Видимая фраза');
      const data={
        visible:range?.toString()||null,
        source:range?.startContainer.parentElement.id||null,
        edge:resolve('Граничный отрывок')?.toString()||null,
        hidden:['А','Б','В','Г','Д','Е','Ж'].map(x=>!!resolve('Скрытая фраза '+x)),
        closedRussian:!!resolve('Русская сторона'),
        closedOriginal:!!resolve('Original language'),
        toggle:!!resolve('Переключатель языка'),
        ambiguous:!!resolve('Неоднозначный фрагмент'),
        overlapping:!!resolve('аба'),
        overlapBefore:window.GBHighlights.resolveRange({text:'аба',before:'Контекст',url:location.href},article)?.toString()||null,
        overlapAfter:window.GBHighlights.resolveRange({text:'аба',after:'конец.',url:location.href},article)?.toString()||null,
        closedDetails:!!resolve('Закрытое содержание'),
        summary:!!resolve('Обычное оглавление')
      };
      const block=article.querySelector('#positional'),parent=block.parentElement;
      const selected=document.createRange();selected.selectNodeContents(block);
      block.scrollIntoView({block:'center'});
      const sel=window.getSelection();sel.removeAllRanges();sel.addRange(selected);
      const saved=window.GBReaderAnchors.capture(article);
      sel.removeAllRanges();
      if(!saved)throw Error('failed to capture visible positional fixture');
      const positional=()=>!!window.GBReaderAnchors.resolve(article,saved.anchor);
      data.visiblePositional=positional();
      block.hidden=true;data.hiddenRoot=positional();block.hidden=false;
      parent.setAttribute('aria-hidden','true');data.hiddenAncestor=positional();parent.removeAttribute('aria-hidden');
      parent.style.display='none';data.displayAncestor=positional();parent.style.display='';
      parent.inert=true;data.inertAncestor=positional();parent.inert=false;
      data.restoredPositional=positional();
      const phrase='Start of the quotation. The word is trustworthy and worthy of acceptance. End of the quotation.';
      const cases=[
        ['standalone', '<p>'+phrase+'</p>'],
        ['compact quote', '<blockquote><p>'+phrase+'</p></blockquote>'],
        ['whitespace quote', '<blockquote>\n<p>'+phrase+'</p>\n</blockquote>'],
        ['nested list', '<ul><li><p>'+phrase+'</p></li></ul>'],
      ];
      const nested=document.createElement('article');article.after(nested);
      try{
        for(const [label,markup] of cases){
          for(const [start,end] of [[0,phrase.length],[12,37]]){
            nested.innerHTML=markup;
            const node=nested.querySelector('p').firstChild;
            const r=document.createRange();r.setStart(node,start);r.setEnd(node,end);
            sel.removeAllRanges();sel.addRange(r);
            const captured=window.GBReaderAnchors.capture(nested);
            sel.removeAllRanges();
            if(!captured)throw Error('nested capture failed: '+label);
            const resolved=window.GBReaderAnchors.resolve(nested,captured.anchor);
            if(!resolved||resolved.startContainer!==node||resolved.endContainer!==node||resolved.startOffset!==start||resolved.endOffset!==end)throw Error('nested exact resolution failed: '+label+' '+start);
            if(label==='standalone'){
              nested.insertAdjacentHTML('beforeend','<p>'+phrase+'</p>');
              if(window.GBReaderAnchors.resolve(nested,captured.anchor))throw Error('distinct duplicate must remain ambiguous');
            }
          }
        }
      }finally{sel.removeAllRanges();nested.remove();}
      const details=article.querySelector('#native-details');
      details.open=true;data.openDetails=!!resolve('Закрытое содержание');details.open=false;
      article.querySelector('details').open=true;
      data.openRussian=!!resolve('Русская сторона');
      data.openOriginal=!!resolve('Original language');
      return data;
    });
    assert.deepEqual(results,{
      visible:'Видимая фраза',source:'visible',edge:'Граничный отрывок',hidden:Array(7).fill(false),
      closedRussian:true,closedOriginal:false,toggle:false,ambiguous:false,
      openRussian:false,openOriginal:true,
      overlapping:false,overlapBefore:'аба',overlapAfter:'аба',
      closedDetails:false,summary:true,openDetails:true,
      visiblePositional:true,hiddenRoot:false,hiddenAncestor:false,displayAncestor:false,inertAncestor:false,restoredPositional:true
    });
    assert.deepEqual(errors,[]);
    console.log('PASS',name,'legacy visible projection');
  }finally{await browser.close();}
}

async function checkColdRanges(name,driver,base) {
  const browser=await driver.launch({headless:true});
  try {
    for(const argon of [false,true]){
      const context=await browser.newContext({viewport:{width:argon?1440:390,height:844}});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      let release,started,rangeRequests=0;
      const gate=new Promise(r=>release=r),request=new Promise(r=>started=r);
      await page.route('**/js/reader-library-ranges.js?*',async route=>{
        rangeRequests++;started();await gate;await route.continue();
      });
      try{
        await page.goto(base+(argon?'/articles/selection-argon/':'/articles/selection-fallback/'));
        await page.locator('#gb-hl-fab').waitFor();
        if(argon)await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready);
        // Allow the normal scheduled startup repaint to run on a clean page.
        await page.waitForTimeout(1100);
        assert.equal(rangeRequests,0,'clean reader does not fetch range runtime');
        assert.equal(await page.evaluate(()=>!!window.GBReaderAnchors),false);
        const select=id=>page.evaluate(id=>{
          const p=document.getElementById(id),range=document.createRange();
          range.selectNodeContents(p);
          const selection=window.getSelection();
          selection.removeAllRanges();selection.addRange(range);
          document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
          return range.toString();
        },id);
        let expected=await select('demo');
        await Promise.race([request,page.waitForTimeout(5000).then(()=>{throw Error('range request not started')})]);
        assert.equal(rangeRequests,1);
        if(argon){
          await page.keyboard.press('Escape');
          release();
          await page.waitForFunction(()=>!!window.GBReaderAnchors);
          await page.waitForTimeout(200);
          assert.equal(await page.locator('#npW57SelectionToolbar').isVisible(),false,'Escape cancels deferred first gesture');
          expected=await select('more');
          await page.locator('#npW57SelectionToolbar').waitFor({state:'visible'});
          await page.locator('[data-w57-action=quote]').click();
        }else{
          release();
          await page.locator('#gb-hl-selbar[data-open=true]').waitFor({state:'visible'});
          await page.locator('#gb-hl-selbar-quote').click();
        }
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').length===1);
        const row=await page.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1'))[0]);
        assert.equal(row.text,expected);
        assert.equal(row.annotation?.version,1,'first selection must retain positional identity');
        assert.equal(row.annotation.anchor.exact,expected);
        assert.equal(rangeRequests,1,'one module instance across native and ARGON actions');
        assert.deepEqual(errors,[]);
        console.log('PASS',name,argon?'ARGON cancelled cold gesture and new exact selection':'native first cold gesture exact selection');
      }finally{release();await context.close()}
    }
  }finally{await browser.close()}
}

async function checkPrintLock(name,driver,base){
  const browser=await driver.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(base+'/articles/print-lock/');
    await page.locator('#gb-hl-fab').click();
    await page.locator('#gb-hl-new-note').click();
    const draft=page.locator('#gb-hl-note-text');
    await draft.fill('Private draft witness');
    await draft.evaluate(el=>{el.focus();el.setSelectionRange(2,7)});
    const state=()=>page.evaluate(()=>{
      const root=document.documentElement,body=document.body,area=document.getElementById('gb-hl-note-text');
      return {locked:root.getAttribute('data-scroll-locked'),position:body.style.position,
        owner:window.OverlayRuntime.topLayer()?.ownerId||null,open:document.getElementById('gb-hl-backdrop').classList.contains('is-open'),
        focus:document.activeElement?.id,draft:area.value,caret:[area.selectionStart,area.selectionEnd]};
    });
    const before=await state();
    assert.equal(before.locked,'1');
    assert.equal(before.owner,'reader-library','library must register the print-suspendable owner');
    for(let i=0;i<2;i++){
      const outcome=await page.evaluate(()=>window.SiteUtils.suspendScrollForPrint());
      assert.equal(outcome.ok,true,JSON.stringify(outcome));
      const during=await state();
      assert.equal(during.locked,null);assert.notEqual(during.position,'fixed');
      assert.equal(during.open,true);assert.equal(during.draft,before.draft);
      assert.equal(during.focus,before.focus);assert.deepEqual(during.caret,before.caret);
      await page.evaluate(()=>window.SiteUtils.resumeScrollAfterPrint());
      assert.deepEqual(await state(),before,'exact editor/lock restoration');
    }
    await page.keyboard.press('Escape');
    assert.equal((await state()).open,true,'first Escape closes editor only');
    await page.keyboard.press('Escape');
    await page.locator('#gb-hl-backdrop.is-open').waitFor({state:'detached'});
    assert.equal((await state()).locked,null);
    await page.locator('#gb-hl-fab').click();
    await page.locator('#gb-hl-backdrop.is-open').waitFor();
    await page.evaluate(()=>window.OverlayRuntime.forceRecover('force'));
    assert.equal((await state()).open,false,'external layer recovery reconciles mounted owner');
    assert.equal((await state()).locked,null);
    assert.deepEqual(errors,[]);
    console.log('PASS',name,'library print suspension, draft/caret, nested Escape, external recovery');
  }finally{await context.close();await browser.close()}
}

async function checkSelectionLifecycle(name,driver,base){
 const browser=await driver.launch({headless:true}),key='gb-highlights-v1';
 try{
 for(const surface of ['native','fallback','argon']){
 const context=await browser.newContext({viewport:surface==='argon'?{width:1280,height:900}:{width:390,height:844},hasTouch:surface==='fallback'&&name!=='firefox',isMobile:surface==='fallback'&&name!=='firefox'});
 const page=await context.newPage();page.setDefaultTimeout(5000);
 try{
 await page.goto(base+'/articles/selection-'+surface+'/');await page.locator('#gb-hl-fab').waitFor();
 const quote=surface==='native'?'#ss-save':surface==='fallback'?'#gb-hl-selbar-quote':'#npW57SelectionToolbar [data-w57-action=quote]';
 const note=surface==='native'?'#ss-note':surface==='fallback'?'#gb-hl-selbar-note':'#npW57SelectionToolbar [data-w57-action=note]';
 const choose=async(id,end)=>{let expected=await page.evaluate(({id,end})=>{const el=document.getElementById(id),r=document.createRange();r.setStart(el.firstChild,0);r.setEnd(el.firstChild,end??el.firstChild.length);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);const p=document.querySelector('#selection-share-popup');if(p){p.classList.add('ss-visible');p.setAttribute('aria-hidden','false')}document.dispatchEvent(new Event('selectionchange'));document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));return r.toString()},{id,end});await page.locator(quote).waitFor({state:'visible'});return expected;};
 const count=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]').length,key);
 await choose('demo',15);
 await page.evaluate(sel=>{getSelection().removeAllRanges();document.querySelector(sel).click()},quote);
 await page.waitForTimeout(300);assert.equal(await count(),0,'collapsed selection must not save');console.log('PASS',name,surface,'collapsed quote blocked');
 await choose('demo',15);
 await page.evaluate(sel=>{getSelection().removeAllRanges();document.querySelector(sel).click()},note);
 await page.waitForTimeout(300);assert.equal(await count(),0);assert.equal(await page.locator('#gb-hl-note-text:visible,#npW57NoteEditor:visible').count(),0,'no editor without range');console.log('PASS',name,surface,'collapsed note blocked');
 await choose('demo',15);const expected=await choose('demo',35);
 if(surface==='fallback'&&name!=='firefox'){await page.locator(quote).tap();}else{await page.locator(quote).click();}
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'[]').length===1,key,{timeout:5000});
 const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k))[0],key);assert.equal(saved.text,expected);assert.equal(saved.annotation?.anchor?.exact,expected);console.log('PASS',name,surface,'expanded range committed with exact anchor');
 if(surface==='argon'){
   const held='gb-library:'+key;
   await page.evaluate(lock=>{window.qaHeld=false;window.qaLock=navigator.locks.request(lock,()=>new Promise(resolve=>{window.qaRelease=resolve;window.qaHeld=true}));},held);
   try{
     await page.waitForFunction(()=>window.qaHeld===true);
     const old=await choose('more',20);
     await page.locator(quote).click();
     await page.waitForFunction(async lock=>(await navigator.locks.query()).pending.some(row=>row.name===lock),held);
     const next=await choose('demo',25);
     await page.evaluate(()=>window.qaRelease());
     await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'[]').length===2,key);
     await page.waitForTimeout(200);
     const state=await page.evaluate(k=>({selected:getSelection().toString(),saved:JSON.parse(localStorage.getItem(k)||'[]')}),key);
     assert.equal(state.selected,next,'older write must not collapse newer selection');
     assert.ok(state.saved.some(row=>row.text===old&&row.annotation?.anchor?.exact===old),'old intent commits its own exact range');
     console.log('PASS',name,surface,'pending write preserves newer range');
   }finally{await page.evaluate(()=>window.qaRelease?.());}
 }
 }finally{await context.close()}
 }
 }finally{await browser.close()}
}

(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/articles/sample/';
  try {
    const failures=[];let passed=0,total=0;
    const run=async(label,fn)=>{total++;try{await fn();passed++;}catch(error){failures.push(label+': '+error.message);console.error('FAIL',label,error.message);}};
    for (const [name, browser] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
      for (const width of [320, 390]) await run(name+' '+width,()=>check(name,browser,url,width));
      await run(name+' GBS2',()=>checkGbs2(name,browser,url.replace('/articles/sample/','/baptisty-rossii/')));
      if(name!=='firefox') await run(name+' transient focus',()=>checkTransientFocus(name,browser,new URL(url).origin));
      await run(name+' native dock focus',()=>checkNativeDockFocus(name,browser,new URL(url).origin));
      await run(name+' storage and selection races',()=>checkStorageAndSelectionRaces(name,browser,new URL(url).origin));
      await run(name+' legacy visible projection',()=>checkVisibleLegacy(name,browser,new URL(url).origin));
      await run(name+' cold range readiness',()=>checkColdRanges(name,browser,new URL(url).origin));
      await run(name+' selection lifecycle',()=>checkSelectionLifecycle(name,browser,new URL(url).origin));
      await run(name+' print lock ownership',()=>checkPrintLock(name,browser,new URL(url).origin));
    }
    console.log('Reader Library browser groups: '+passed+'/'+total);
    assert.deepEqual(failures,[],'browser integration failures');
  } finally { server.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; server.close(); });
