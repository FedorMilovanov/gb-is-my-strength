const base = process.argv[2] || 'http://127.0.0.1:8899';
const engine = process.argv[3] || 'webkit';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const opts = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine==='chromium') { const C=(await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; opts.executablePath = await C.executablePath(); }
else { opts.executablePath='/tmp/arena-webkit-clean3/launcher.sh'; opts.env={ ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(opts);
const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'ru-RU', hasTouch:true, isMobile:true, acceptDownloads:true });
const p = await ctx.newPage();
await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
await p.goto(base+'/articles/dzhon-gill-chast-2-uchenyi/', { waitUntil:'load' }); await p.waitForTimeout(900);
const notes = () => p.evaluate(`JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>({id:n.id,text:n.text,savedAt:n.savedAt}))`);
const clickText = re => p.evaluate(`(() => { const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>new RegExp(${JSON.stringify(re)}).test((x.textContent||'').replace(/\\s+/g,' ').trim()) && x.getBoundingClientRect().width>0); if(!b) return null; b.click(); return (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40); })()`);
await p.evaluate(`document.querySelector('#gb-hl-fab').click()`); await p.waitForTimeout(700);
await p.evaluate(`document.querySelector('#gb-hl-new-note').click()`); await p.waitForTimeout(500);
await p.locator('#gb-hl-backdrop textarea').first().fill('ВЕРСИЯ В КОПИИ');
await clickText('^Сохранить заметку$'); await p.waitForTimeout(800);
await p.evaluate(`(() => { window.__caps=[];
  const oo=URL.createObjectURL.bind(URL);
  URL.createObjectURL=b=>{ try{ const r=new FileReader(); r.onload=()=>window.__caps.push(r.result); r.readAsText(b);}catch(e){} return oo(b); };
  const oc=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){ try{ const h=this.href; if(h&&h.startsWith('blob:')) fetch(h).then(r=>r.text()).then(t=>window.__caps.push(t)).catch(()=>{}); }catch(e){} return oc.apply(this,arguments); }; })()`);
await p.evaluate(`document.querySelector('#gb-hl-manage').click()`); await p.waitForTimeout(500);
await clickText('Копия JSON'); await p.waitForTimeout(1500);
await p.waitForTimeout(1200);
const backup = await p.evaluate(`(() => (window.__caps||[]).find(t=>/gospod-bog-reader-library/.test(t)) || null)()`);
// edit local note to differ from the copy
await p.evaluate(`(() => { const m=document.querySelector('#gb-hl-manage'); if(m) m.click(); })()`); await p.waitForTimeout(400);
await clickText('^Заметки$'); await p.waitForTimeout(500);
console.log('edit-click:', await clickText('^Изменить$'));
await p.locator('#gb-hl-note-text').waitFor({ state:'visible', timeout:6000 });
await p.waitForTimeout(300);
await p.locator('#gb-hl-backdrop textarea').first().fill('ЛОКАЛЬНАЯ ПРАВКА');
await p.waitForTimeout(250);
await clickText('^Сохранить заметку$'); await p.waitForTimeout(800);
const before = await notes();
if (!before.some(n=>/ЛОКАЛЬНАЯ ПРАВКА/.test(n.text||''))) { console.log('HARNESS: edit did not persist', JSON.stringify(before)); }
// import the stale copy
await p.evaluate(`(() => { const m=document.querySelector('#gb-hl-manage'); if(m) m.click(); })()`); await p.waitForTimeout(500);
console.log('restore-click:', await clickText('^↑ Восстановить$')); await p.waitForTimeout(700);
const input = await p.$('input[type=file]');
await input.setInputFiles({ name:'gb-library-backup.json', mimeType:'application/json', buffer:Buffer.from(backup,'utf8') });
await p.waitForTimeout(1000);
const dialog = await p.evaluate(`(() => { const d=[...document.querySelectorAll('[role=dialog],#gb-hl-backdrop,#gb-hl-panel')].filter(e=>e.getBoundingClientRect().width>0);
  return d.map(e=>({cls:(e.className||'').toString().slice(0,26), txt:(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,700)})); })()`);
const actions = await p.evaluate(`(() => [...document.querySelectorAll('button,a,[role=button]')].filter(e=>e.getBoundingClientRect().width>0 && /Добавить|Заменить|Объедин|Отмен/i.test(e.textContent||'')).map(e=>(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40)))()`);
const addClick = await clickText('Добавить без замены');
await p.waitForTimeout(1300);
const toast = await p.evaluate(`(() => [...document.querySelectorAll('*')].filter(e=>{ const r=e.getBoundingClientRect(); return r.width>0 && e.children.length===0 && /импорт|Импорт|замен|восстанов/i.test(e.textContent||''); }).map(e=>(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,500)).slice(0,4))()`);
const after = await notes();
console.log(JSON.stringify({ backupBytes: backup?backup.length:0, before, dialog: dialog.slice(-2), actions, addClick, toast, after,
  localKept: after.some(n=>/ЛОКАЛЬНАЯ ПРАВКА/.test(n.text||'')), copyTextPresent: after.some(n=>/ВЕРСИЯ В КОПИИ/.test(n.text||'')),
  duplicates: after.length - new Set(after.map(n=>n.id)).size, count: after.length }, null, 1));
await browser.close();
