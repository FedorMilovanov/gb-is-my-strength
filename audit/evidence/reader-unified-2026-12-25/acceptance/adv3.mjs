import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const block = process.argv[3] || 'all';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const PAGE = 'http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';
const out = { engine, version: browser.version(), block, r:{} };
async function open() {
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(PAGE,{waitUntil:'load'}); await p.waitForTimeout(1600);
  return {ctx,p};
}
const blocks = {};

blocks.search = async () => {
  const {ctx,p} = await open();
  await p.locator('.reader-mobile-top-search').first().click({force:true,timeout:8000});
  await p.waitForSelector('.cp-input',{timeout:6000});
  await p.fill('.cp-input','Гилл');
  await p.waitForTimeout(2600);
  const typed = await p.evaluate(`(() => {
    const bd=document.querySelector('.cp-backdrop');
    const nodes=[...bd.querySelectorAll('a,button,li,[role=option]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>40&&b.height>10;});
    return { count:nodes.length, sample:nodes.slice(0,5).map(e=>({t:e.textContent.replace(/\\s+/g,' ').trim().slice(0,56), href:e.getAttribute('href')||''})) };
  })()`);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(2400);
  out.r.search = { typed, afterEnter:{ url:p.url(), paletteOpen: await p.locator('.cp-backdrop.is-open').count() } };
  await ctx.close();
};

blocks.notes = async () => {
  const {ctx,p} = await open();
  out.r.notes = {};
  out.r.notes.preexisting = await p.evaluate(`(() => [...document.querySelectorAll('[class*=note]')].slice(0,6).map(e=>({c:e.className.toString().slice(0,36),t:(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,26)})))()`);
  await p.evaluate(`(() => {
    const para=[...document.querySelectorAll('article p')].find(x=>x.textContent.trim().length>140);
    const r=document.createRange(); r.selectNodeContents(para);
    const s=getSelection(); s.removeAllRanges(); s.addRange(r);
    para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:120,clientY:300}));
  })()`);
  await p.waitForSelector('.gb-hl-selbar',{timeout:6000});
  await p.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:5000});
  await p.waitForTimeout(1200);
  out.r.notes.backdropBtns = await p.evaluate(`(() => [...document.querySelectorAll('#gb-hl-backdrop button')].map(b=>(b.getAttribute('aria-label')||b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,28)))()`);
  out.r.notes.hasTextarea = await p.locator('#gb-hl-backdrop textarea').count();
  const noteText = 'ACCEPT-TEST ' + Date.now();
  try { await p.locator('#gb-hl-backdrop textarea').first().fill(noteText,{timeout:5000}); }
  catch(e) { out.r.notes.fillErr = String(e).slice(0,60); }
  out.r.notes.saveClicked = await p.evaluate(`(() => {
    const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0);
    if (b) { b.click(); return b.textContent.trim(); } return null;
  })()`);
  await p.waitForTimeout(1400);
  out.r.notes.backdropStillOpen = await p.locator('#gb-hl-backdrop.is-open').count();
  out.r.notes.afterSave = await p.evaluate(`(() => ({ ls:Object.keys(localStorage), marks:document.querySelectorAll('mark,.gb-hl,[data-highlight]').length, noteText: ${JSON.stringify(noteText)} }))()`);
  await p.reload({waitUntil:'load'}); await p.waitForTimeout(2400);
  out.r.notes.afterReload = await p.evaluate(`(() => ({ marks:document.querySelectorAll('mark,.gb-hl,[data-highlight]').length, noteNodes:[...document.querySelectorAll('[class*=note]')].filter(e=>/ACCEPT-TEST/.test(e.textContent||'')).length }))()`);
  await ctx.close();
};

blocks.font = async () => {
  const {ctx,p} = await open();
  const probe = `(() => {
    const el=[...document.querySelectorAll('article p')].find(x=>x.textContent.trim().length>140);
    const root=document.documentElement, body=document.body;
    const vars={}; for (const k of ['--reader-font-scale','--reader-scale','--font-scale','--rd-scale','--gbs2-font-scale','--reader-font-size','--reader-text-size']) vars[k]=getComputedStyle(root).getPropertyValue(k).trim()||getComputedStyle(body).getPropertyValue(k).trim();
    return { p: el?getComputedStyle(el).fontSize:null, pLine: el?getComputedStyle(el).lineHeight:null, article: (()=>{const a=document.querySelector('article');return a?getComputedStyle(a).fontSize:null})(), body: getComputedStyle(body).fontSize, vars, htmlCls: root.className.slice(0,60), dataAttrs: [...root.attributes].filter(a=>/font|scale|pref/i.test(a.name)).map(a=>a.name+'='+a.value) };
  })()`;
  const before = await p.evaluate(probe);
  await p.locator('.mobile-top-bar [aria-label^="Настройки"]').first().click({force:true,timeout:8000});
  await p.waitForTimeout(900);
  for (let i=0;i<3;i++){ await p.getByRole('button',{name:/Увеличить текст/i}).first().click({timeout:5000}).catch(()=>{}); await p.waitForTimeout(260); }
  const during = await p.evaluate(probe);
  await p.getByRole('button',{name:/^Готово$/}).first().click({timeout:5000}).catch(()=>{});
  await p.waitForTimeout(900);
  const after = await p.evaluate(probe);
  out.r.fontScale = { before, during, after, prefs: await p.evaluate(`localStorage.getItem('gb:reader-preferences:v1')`) };
  await ctx.close();
};

blocks.rate = async () => {
  const {ctx,p} = await open();
  const set = (k,v) => p.evaluate(`localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)})`);
  await set('gbx-tts-rate','1'); await set('gb:audio:rate','1');
  await set('gbx-tts-rate','2'); await p.reload({waitUntil:'load'}); await p.waitForTimeout(1600);
  const onlyGbx = await p.evaluate(`({badge:(document.querySelector('.reader-mobile-speed-badge')?.textContent||'').trim(), gbx:localStorage.getItem('gbx-tts-rate'), gba:localStorage.getItem('gb:audio:rate')})`);
  await set('gbx-tts-rate','1'); await set('gb:audio:rate','1.75'); await p.reload({waitUntil:'load'}); await p.waitForTimeout(1600);
  const onlyGba = await p.evaluate(`({badge:(document.querySelector('.reader-mobile-speed-badge')?.textContent||'').trim(), gbx:localStorage.getItem('gbx-tts-rate'), gba:localStorage.getItem('gb:audio:rate')})`);
  out.r.rateKeyAuthority = { onlyGbx, onlyGba };
  await ctx.close();
};

const run = block === 'all' ? Object.keys(blocks) : [block];
for (const b of run) { try { await blocks[b](); } catch(e) { out.r[b+'_error'] = String(e).slice(0,300); } }
await browser.close();
fs.writeFileSync(`/tmp/audition/adv3-${engine}-${block}.json`, JSON.stringify(out,null,1));
for (const [k,v] of Object.entries(out.r)) console.log(`\n### ${k}\n` + JSON.stringify(v).slice(0,800));
