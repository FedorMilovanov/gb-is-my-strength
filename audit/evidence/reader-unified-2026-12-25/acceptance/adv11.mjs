import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const out = { engine, version: browser.version(), r:{} };
const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
const p = await ctx.newPage();
await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
await p.goto('http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/',{waitUntil:'load'}); await p.waitForTimeout(1600);
await p.evaluate(`(() => { window.__dl=[]; const orig=URL.createObjectURL; URL.createObjectURL=function(b){ const rec={size:b.size,type:b.type,name:null,text:null}; window.__dl.push(rec); try{b.text().then(t=>{rec.text=t.slice(0,400)});}catch(e){} return orig.call(URL,b); }; document.addEventListener('click',e=>{ const a=e.target&&e.target.closest?e.target.closest('a[download]'):null; if(a){const l=window.__dl[window.__dl.length-1]; if(l) l.name=a.getAttribute('download');} },true); })()`);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
await p.waitForTimeout(1200);
out.r.toggles = await p.evaluate(`(() => [...document.querySelectorAll('#gb-hl-backdrop [aria-expanded]')].map(x=>({t:(x.textContent||'').replace(/\\s+/g,' ').trim().slice(0,34), exp:x.getAttribute('aria-expanded'), w:Math.round(x.getBoundingClientRect().width)})))()`);
out.r.clicked = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop [aria-expanded]')].find(x=>/Резервные/.test((x.getAttribute('aria-label')||'') + (x.textContent||''))); if(b){ b.click(); return true; } return null; })()`);
await p.waitForTimeout(1000);
out.r.panel = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-backdrop .gb-hl-manage-panel'); return s?{hidden:s.hasAttribute('hidden'), display:getComputedStyle(s).display}:null; })()`);
out.r.jsonPressed = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Копия JSON/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b){b.click(); return true;} return false; })()`);
await p.waitForTimeout(1500);
out.r.afterJson = await p.evaluate(`(() => (window.__dl||[]).map(d=>({name:d.name,size:d.size,text:(d.text||'').slice(0,200)})))()`);
out.r.rawPressed = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Точная копия/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b){b.click(); return true;} return false; })()`);
await p.waitForTimeout(1500);
out.r.afterRaw = await p.evaluate(`(() => (window.__dl||[]).map(d=>({name:d.name,size:d.size,text:(d.text||'').slice(0,200)})))()`);
await browser.close();
fs.writeFileSync(`/tmp/audition/adv11-${engine}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0,1800));
