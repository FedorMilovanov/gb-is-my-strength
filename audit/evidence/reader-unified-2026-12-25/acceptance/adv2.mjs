import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const PW = {
  chromium: { mod:'/tmp/pw/node_modules/playwright/index.mjs' },
  webkit: { mod:'/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs',
    env:{ NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
      ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
      ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' } },
};
const pw = await import(PW[engine].mod);
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, ...PW.webkit.env }; }
const browser = await pw[engine].launch(launch);
const PAGE = 'http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';
const out = { engine, version: browser.version(), r: {} };

async function open() {
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await p.goto(PAGE, { waitUntil:'load' }); await p.waitForTimeout(1600);
  return { ctx, p };
}

// A. SEARCH — discover the palette, run a real query
{
  const { ctx, p } = await open();
  await p.locator('.reader-mobile-top-search').first().click({ force:true, timeout:8000 });
  await p.waitForTimeout(1500);
  const palette = await p.evaluate(`(() => {
    const fixed = [...document.querySelectorAll('body *')].filter(e => { const s=getComputedStyle(e); const b=e.getBoundingClientRect(); return (s.position==='fixed'||s.position==='absolute') && b.width>200 && b.height>100 && b.top<600 && s.visibility!=='hidden' && Number(s.opacity)>0; });
    return fixed.slice(0,6).map(e => ({ cls:e.className.toString().slice(0,50), inputs:[...e.querySelectorAll('input,textarea')].map(i=>({type:i.type,ph:i.placeholder,cls:i.className.slice(0,30),id:i.id})) }));
  })()`);
  let query = null, results = null;
  try {
    const inp = p.locator('input:not([type=hidden]), textarea').filter({ hasNot: p.locator('[aria-hidden=true]') }).first();
    await inp.fill('Гилл', { timeout: 5000 });
    await p.waitForTimeout(3000);
    results = await p.evaluate(`(() => {
      const links = [...document.querySelectorAll('a[href*="/articles/"], [role=option], .pagefind-ui__result, li[class*=result]')].filter(a=>{const b=a.getBoundingClientRect();return b.width>0&&b.height>0;});
      return { count: links.length, first: links.slice(0,3).map(a=>(a.getAttribute('href')||a.textContent.trim().slice(0,50))) };
    })()`);
    query = 'typed';
  } catch (e) { query = 'fill-failed: ' + String(e).slice(0,80); }
  out.r.search = { palette, query, results };
  await ctx.close();
}

// B. NOTES — select, find the toolbar, create a note, reload, restore
{
  const { ctx, p } = await open();
  await p.evaluate(`(() => {
    const para = [...document.querySelectorAll('article p')].find(x => x.textContent.trim().length > 140);
    const r=document.createRange(); r.selectNodeContents(para);
    const s=window.getSelection(); s.removeAllRanges(); s.addRange(r);
    para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:120,clientY:300}));
    document.dispatchEvent(new Event('selectionchange'));
  })()`);
  await p.waitForTimeout(1500);
  const toolbar = await p.evaluate(`(() => {
    const cands=[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect(); const s=getComputedStyle(e); return b.width>80&&b.height>20&&b.height<160&&b.top>0&&b.top<800&&(s.position==='fixed'||s.position==='absolute')&&/Заметк|Цитат|Подсвет|Выдел|Копир/i.test(e.textContent||'');});
    return cands.slice(0,5).map(e=>({cls:e.className.toString().slice(0,44), txt:e.textContent.replace(/\\s+/g,' ').trim().slice(0,60)}));
  })()`);
  let created = null, restored = null, keys = null;
  try {
    await p.getByRole('button', { name: /Заметк/i }).first().click({ timeout: 4000 });
    await p.waitForTimeout(900);
    const ta = p.locator('textarea, [contenteditable=true]').first();
    await ta.fill('ACCEPT-TEST заметка ' + Date.now(), { timeout: 4000 });
    await p.getByRole('button', { name: /Сохранить|Готово|Добавить/i }).first().click({ timeout: 4000 });
    await p.waitForTimeout(1400);
    created = await p.evaluate(`(() => ({ keys: Object.keys(localStorage).filter(k=>/note|highlight|annot|mark/i.test(k)), dom: document.querySelectorAll('[class*=note], [data-note], mark').length }))()`);
  } catch (e) { created = 'note-flow-failed: ' + String(e).slice(0, 90); }
  await p.reload({ waitUntil:'load' }); await p.waitForTimeout(2000);
  restored = await p.evaluate(`(() => ({ dom: document.querySelectorAll('[class*=note], [data-note], mark').length, marks: [...document.querySelectorAll('mark')].map(m=>m.textContent.trim().slice(0,30)).slice(0,3), keys: Object.keys(localStorage).filter(k=>/note|highlight|annot|mark/i.test(k)) }))()`);
  out.r.notes = { toolbar, created, restored };
  await ctx.close();
}

// C. ReaderState across a fresh navigation (not a reload)
{
  const { ctx, p } = await open();
  await p.evaluate('window.scrollTo(0, 1600)'); await p.waitForTimeout(1500);
  const mid = await p.evaluate(`(() => ({ y: scrollY, ring: (()=>{const r=document.querySelector('#gbs2MobArticleRing'); return r?r.getAttribute('stroke-dashoffset'):null;})() }))()`);
  await p.goto('http://127.0.0.1:8899/izbrannoe/', { waitUntil:'load' }); await p.waitForTimeout(800);
  await p.goto(PAGE, { waitUntil:'load' }); await p.waitForTimeout(2200);
  const back = await p.evaluate(`(() => ({ y: scrollY, ring: (()=>{const r=document.querySelector('#gbs2MobArticleRing'); return r?r.getAttribute('stroke-dashoffset'):null;})(), ls: Object.keys(localStorage).length }))()`);
  out.r.readerState = { mid, afterFreshNavigation: back };
  await ctx.close();
}

// D. Font scale really changes the reader text, and persists
{
  const { ctx, p } = await open();
  const measure = `(() => { const el=[...document.querySelectorAll('article p')].find(x=>x.textContent.trim().length>140); return { fs: el?getComputedStyle(el).fontSize:null, key: localStorage.getItem('gb:reader-preferences:v1') }; })()`;
  const before = await p.evaluate(measure);
  await p.locator('.mobile-top-bar [aria-label^="Настройки"]').first().click({ force:true, timeout:8000 });
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: /Увеличить текст/i }).first().click({ timeout:5000 }).catch(()=>{});
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: /Увеличить текст/i }).first().click({ timeout:5000 }).catch(()=>{});
  await p.waitForTimeout(600);
  const during = await p.evaluate(measure);
  await p.getByRole('button', { name: /Готово|Закрыть/i }).first().click({ timeout:4000 }).catch(()=>{});
  await p.reload({ waitUntil:'load' }); await p.waitForTimeout(1800);
  const after = await p.evaluate(measure);
  out.r.fontScale = { before, during, after };
  await ctx.close();
}

// E. duplicate rate storage
{
  const { ctx, p } = await open();
  const readers = await p.evaluate(`(() => {
    const res = {};
    for (const k of ['gbx-tts-rate','gb:audio:rate']) res[k] = localStorage.getItem(k);
    return res;
  })()`);
  await p.locator('.reader-mobile-speed-badge').first().click({ force:true, timeout:8000 });
  await p.waitForTimeout(400);
  await p.evaluate(`document.querySelector('.mobile-speed[data-speed="1.75"]')?.click()`);
  await p.waitForTimeout(600);
  const afterSet = await p.evaluate(`(() => ({ gbx: localStorage.getItem('gbx-tts-rate'), gbaudio: localStorage.getItem('gb:audio:rate'), badge:(document.querySelector('.reader-mobile-speed-badge')?.textContent||'').trim() }))()`);
  out.r.rateStorage = { initial: readers, afterSet };
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`/tmp/audition/adv2-${engine}.json`, JSON.stringify(out, null, 1));
for (const [k,v] of Object.entries(out.r)) console.log(`\n### ${k}\n` + JSON.stringify(v).slice(0, 520));
