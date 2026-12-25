import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const file = process.argv[3];
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
const p = await ctx.newPage();
await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
await p.goto('http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/',{waitUntil:'load'}); await p.waitForTimeout(1600);
const out={};
out.before = await p.evaluate(`(() => ({ keys:Object.keys(localStorage), notes:(JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]')).length }))()`);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
await p.waitForTimeout(1000);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop [aria-expanded]')].find(x=>/Резервные/.test((x.getAttribute('aria-label')||'')+(x.textContent||''))); if(b) b.click(); })()`);
await p.waitForTimeout(700);
await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Восстановить/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
await p.waitForTimeout(400);
await p.setInputFiles('#gb-hl-backdrop input[type=file]', file, { timeout: 6000 });
await p.waitForTimeout(1500);
out.prompt = await p.evaluate(`(() => { const c=document.querySelector('#gb-hl-import-confirm'); return c&&c.querySelector('p')?c.querySelector('p').textContent.trim().slice(0,90):null; })()`);
out.click = await p.evaluate(`(() => { const c=document.querySelector('#gb-hl-import-confirm'); const b=c?[...c.querySelectorAll('button')].find(x=>/Добавить без замены/.test(x.textContent) && x.getBoundingClientRect().width>0):null; if(!b) return 'no-button'; b.click(); return 'clicked'; })()`);
await p.waitForTimeout(1800);
out.status = await p.evaluate(`(() => { const s=document.querySelector('#gb-hl-status'); return s?{t:s.textContent.trim(), cls:s.className}:null; })()`);
out.after = await p.evaluate(`(() => ({ keys:Object.keys(localStorage).filter(k=>/gb-reader|gb-highlights|gb-library/.test(k)), notes:(JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]')).length }))()`);
await browser.close();
console.log(JSON.stringify(out,null,1));
