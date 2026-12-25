import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const PAGE = 'http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';
const out = { engine, version: browser.version(), r:{} };
const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
const p = await ctx.newPage();
await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
await p.goto(PAGE,{waitUntil:'load'}); await p.waitForTimeout(1600);

// seed note, build payload, wipe, reload
await p.evaluate(`(() => { const para=[...document.querySelectorAll('.article-body p')].find(x=>x.textContent.trim().length>150); const r=document.createRange(); r.selectNodeContents(para); const s=getSelection(); s.removeAllRanges(); s.addRange(r); para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400})); })()`);
await p.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
await p.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(()=>{});
await p.waitForTimeout(900);
await p.locator('#gb-hl-backdrop textarea').first().fill('IMPORT2 ' + Date.now(),{timeout:6000}).catch(()=>{});
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(1200);
const payload = await p.evaluate(`(() => JSON.stringify({format:'gospod-bog-reader-library',version:3,exportedAt:new Date().toISOString(),data:{quotes:[],notes:JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]'),favorites:[],tags:{},reading:{}}},null,2))()`);
const bpath = `/tmp/audition/import2-${engine}.json`;
fs.writeFileSync(bpath, payload);
await p.evaluate(`localStorage.removeItem('gb-reader-notes-v1')`);
await p.reload({waitUntil:'load'}); await p.waitForTimeout(1800);

// capture clicks inside the overlay
await p.evaluate(`(() => { window.__acts=[]; document.addEventListener('click', e => {
  const t = e.target && e.target.closest ? e.target.closest('[data-action],button,a') : null;
  if (!t) return;
  const c = document.querySelector('#gb-hl-import-confirm');
  window.__acts.push({ act: t.getAttribute('data-action') || null, txt: (t.textContent||'').replace(/\\s+/g,' ').trim().slice(0,22),
    confirmHidden: c ? c.hidden : null, prompt: c && c.querySelector('p') ? c.querySelector('p').textContent.trim().slice(0,60) : null });
}, true); })()`);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
await p.waitForTimeout(1000);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop [aria-expanded]')].find(x=>/Резервные/.test((x.getAttribute('aria-label')||'')+(x.textContent||''))); if(b) b.click(); })()`);
await p.waitForTimeout(700);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Восстановить/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(400);
await p.setInputFiles('#gb-hl-backdrop input[type=file]', bpath, { timeout: 6000 });
await p.waitForTimeout(1500);
out.r.statusBeforeConfirm = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-status'); const c=document.querySelector('#gb-hl-import-confirm'); return { statusText:(s?s.textContent.trim():null), confirmHidden:c?c.hidden:null, prompt:c&&c.querySelector('p')?c.querySelector('p').textContent.trim().slice(0,80):null }; })()`);
out.r.confirmClick = await p.evaluate(`(() => { const c=document.querySelector('#gb-hl-import-confirm'); const b=c?[...c.querySelectorAll('button')].find(x=>/Добавить без замены/.test(x.textContent) && x.getBoundingClientRect().width>0):null; if(!b) return 'no-button'; b.click(); return 'clicked'; })()`);
await p.waitForTimeout(200);
out.r.statusAfter200 = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-status'); return s?{t:s.textContent.trim(), cls:s.className}:null; })()`);
await p.waitForTimeout(1200);
out.r.statusAfter1400 = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-status'); return s?{t:s.textContent.trim(), cls:s.className}:null; })()`);
out.r.actions = await p.evaluate(`(() => window.__acts.slice(-6))()`);
out.r.store = await p.evaluate(`(() => ({ n:JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').length, has:/IMPORT2/.test(localStorage.getItem('gb-reader-notes-v1')||'') }))()`);
await browser.close();
fs.writeFileSync(`/tmp/audition/adv16-${engine}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0,2200));
