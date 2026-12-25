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
await p.goto(PAGE,{waitUntil:'load'}); await p.waitForTimeout(1800);

const NOTE1 = 'EDIT-TEST-A ' + Date.now();
const NOTE2 = 'EDIT-TEST-B ' + Date.now();
// seed a note straight through the product UI
await p.evaluate(`(() => {
  const para=[...document.querySelectorAll('.article-body p')].find(x=>x.textContent.trim().length>150);
  const r=document.createRange(); r.selectNodeContents(para);
  const s=getSelection(); s.removeAllRanges(); s.addRange(r);
  para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400}));
})()`);
await p.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
out.r.seededSelbar = await p.locator('.gb-hl-selbar').count();
await p.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(e=>{out.r.s1=String(e).slice(0,50);});
await p.waitForTimeout(1000);
await p.locator('#gb-hl-backdrop textarea').first().fill(NOTE1,{timeout:6000}).catch(()=>{});
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(1200);
out.r.afterSeed = await p.evaluate(`(() => { try { return JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>n.text.slice(0,20)); } catch(e){ return 'err'; } })()`);

// open library → notes tab → edit
await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
await p.waitForTimeout(1000);
await p.evaluate(`(() => { const t=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.trim()==='Заметки' && x.getBoundingClientRect().width>0); if(t) t.click(); })()`);
await p.waitForTimeout(1000);
out.r.editBtnFound = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Изменить' && x.getBoundingClientRect().width>0); if(b){b.click(); return true;} return false; })()`);
await p.waitForTimeout(1000);
const editField = await p.evaluate(`(() => { const ta=[...document.querySelectorAll('#gb-hl-backdrop textarea')].find(x=>x.getBoundingClientRect().width>0); return ta?{v:ta.value.slice(0,30)}:null; })()`);
out.r.editField = editField;
await p.evaluate(`(() => { const ta=[...document.querySelectorAll('#gb-hl-backdrop textarea')].find(x=>x.getBoundingClientRect().width>0); if(ta){ ta.focus(); ta.value=${JSON.stringify(NOTE2)}; ta.dispatchEvent(new Event('input',{bubbles:true})); } })()`);
await p.waitForTimeout(300);
out.r.saveEdit = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/^(Сохранить заметку|Сохранить)$/.test(x.textContent.replace(/\\s+/g,' ').trim()) && x.getBoundingClientRect().width>0); if(b){b.click(); return b.textContent.trim();} return null; })()`);
await p.waitForTimeout(1300);
out.r.afterEdit = await p.evaluate(`(() => { try { return JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>({t:n.text.slice(0,18), id:n.id, q:(n.quoteText||'').slice(0,20)})); } catch(e){ return 'err'; } })()`);
// reload → library → notes → confirm edited text survives
await p.reload({waitUntil:'load'}); await p.waitForTimeout(2200);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
await p.waitForTimeout(900);
await p.evaluate(`(() => { const t=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.trim()==='Заметки' && x.getBoundingClientRect().width>0); if(t) t.click(); })()`);
await p.waitForTimeout(1000);
out.r.afterReloadLib = await p.evaluate(`(() => { const bd=document.querySelector('#gb-hl-backdrop'); const t=bd?bd.innerText:''; return { hasNew: t.includes(${JSON.stringify(NOTE2)}), hasOld: t.includes(${JSON.stringify(NOTE1)}), n: JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').length }; })()`);

await browser.close();
fs.writeFileSync(`/tmp/audition/adv6-${engine}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0,1800));
