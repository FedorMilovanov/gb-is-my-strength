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

const NOTE = 'RT ' + Date.now();
// create note through the UI
await p.evaluate(`(() => { const para=[...document.querySelectorAll('.article-body p')].find(x=>x.textContent.trim().length>150); const r=document.createRange(); r.selectNodeContents(para); const s=getSelection(); s.removeAllRanges(); s.addRange(r); para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400})); })()`);
await p.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
await p.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(()=>{});
await p.waitForTimeout(900);
await p.locator('#gb-hl-backdrop textarea').first().fill(NOTE,{timeout:6000}).catch(()=>{});
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(1200);
out.r.seeded = await p.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').length)`);

// export through the product
await p.evaluate(`(() => { window.__dl=[]; const o=URL.createObjectURL; URL.createObjectURL=function(b){const r={size:b.size,text:null};window.__dl.push(r);try{b.text().then(t=>{r.text=t})}catch(e){};return o.call(URL,b)}; })()`);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop [aria-expanded]')].find(x=>/Резервные/.test((x.getAttribute('aria-label')||'')+(x.textContent||''))); if(b) b.click(); })()`);
await p.waitForTimeout(700);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Копия JSON/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(1500);
const payload = await p.evaluate(`(() => { const d=(window.__dl||[])[0]; return d?d.text:null; })()`);
const bpath = `/tmp/audition/rt-${engine}.json`;
fs.writeFileSync(bpath, payload || '');
out.r.exported = { len: payload ? payload.length : 0, hasNote: payload ? payload.includes(NOTE) : null };

// delete the note through the product
await p.evaluate(`(() => { const t=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.trim()==='Заметки' && x.getBoundingClientRect().width>0); if(t) t.click(); })()`);
await p.waitForTimeout(900);
out.r.deleteClicked = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Удалить' && x.getBoundingClientRect().width>0); if(b){b.click(); return true;} return false; })()`);
await p.waitForTimeout(1200);
out.r.afterDelete = await p.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').length)`);
out.r.undoOffered = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-status'); const t=(s?s.textContent:''); return { status:t.trim().slice(0,80), hasUndo:/Отмен/.test(document.body.innerText) }; })()`);

// import it back
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Восстановить/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(400);
await p.setInputFiles('#gb-hl-backdrop input[type=file]', bpath, { timeout: 6000 }).catch(e=>{ out.r.fileErr = String(e).slice(0,80); });
await p.waitForTimeout(1500);
out.r.prompt = await p.evaluate(`(() => { const c=document.querySelector('#gb-hl-import-confirm'); return c&&c.querySelector('p')?c.querySelector('p').textContent.trim().slice(0,90):null; })()`);
out.r.confirm = await p.evaluate(`(() => { const c=document.querySelector('#gb-hl-import-confirm'); const b=c?[...c.querySelectorAll('button')].find(x=>/Добавить без замены/.test(x.textContent) && x.getBoundingClientRect().width>0):null; if(!b) return 'no-button'; b.click(); return 'clicked'; })()`);
await p.waitForTimeout(1800);
out.r.status = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-status'); return s?{t:s.textContent.trim(), cls:s.className}:null; })()`);
out.r.afterImport = await p.evaluate(`(() => { const n=JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]'); return { count:n.length, restored:n.some(x=>(x.text||'').startsWith('RT ')) }; })()`);
out.r.libShows = await p.evaluate(`(() => { const bd=document.querySelector('#gb-hl-backdrop'); return bd ? /RT /.test(bd.innerText) : null; })()`);
await browser.close();
fs.writeFileSync(`/tmp/audition/adv19-${engine}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0,1800));
