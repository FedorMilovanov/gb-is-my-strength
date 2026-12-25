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
const notes = () => p.evaluate(`JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>({id:n.id,text:n.text}))`);
const clickText = re => p.evaluate(`(() => { const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>new RegExp(${JSON.stringify(re)}).test((x.textContent||'').replace(/\\s+/g,' ').trim()) && x.getBoundingClientRect().width>0); if(!b) return null; b.click(); return (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40); })()`);
const cardAction = (frag, action) => p.evaluate(`(() => {
  const el=[...document.querySelectorAll('*')].find(e=>e.children.length===0 && (e.textContent||'').includes(${JSON.stringify(frag)}));
  if(!el) return 'no-card';
  let box=el; for(let i=0;i<6 && box;i++){ if(box.querySelector && [...box.querySelectorAll('button')].some(b=>new RegExp(${JSON.stringify(action)}).test(b.textContent||''))) break; box=box.parentElement; }
  const b=box && [...box.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(action)}).test(x.textContent||'') && x.getBoundingClientRect().width>0);
  if(!b) return 'no-button'; b.click(); return (b.textContent||'').trim(); })()`);
const mk = async (txt) => { await p.evaluate(`document.querySelector('#gb-hl-new-note').click()`); await p.waitForTimeout(450);
  await p.locator('#gb-hl-note-text').first().fill(txt); await p.waitForTimeout(150);
  await clickText('^Сохранить заметку$'); await p.waitForTimeout(700); };
await p.evaluate(`document.querySelector('#gb-hl-fab').click()`); await p.waitForTimeout(700);
await mk('ЗАПИСЬ А исходная');
await mk('ЗАПИСЬ Б удаляемая');
const two = await notes();
// export copy with both
await p.evaluate(`(() => { window.__caps=[]; const oo=URL.createObjectURL.bind(URL);
  URL.createObjectURL=b=>{ try{ const r=new FileReader(); r.onload=()=>window.__caps.push(r.result); r.readAsText(b);}catch(e){} return oo(b); }; })()`);
await p.evaluate(`document.querySelector('#gb-hl-manage').click()`); await p.waitForTimeout(500);
await clickText('Копия JSON'); await p.waitForTimeout(1500);
const backup = await p.evaluate(`(() => (window.__caps||[]).find(t=>/gospod-bog-reader-library/.test(t)) || null)()`);
await p.evaluate(`document.querySelector('#gb-hl-manage').click()`); await p.waitForTimeout(400);
// delete note B
await clickText('^Заметки$'); await p.waitForTimeout(500);
const delB = await cardAction('ЗАПИСЬ Б удаляемая', 'Удалить');
await p.waitForTimeout(800);
// edit note A
const editA = await cardAction('ЗАПИСЬ А исходная', 'Изменить');
await p.locator('#gb-hl-note-text').waitFor({ state:'visible', timeout:6000 }); await p.waitForTimeout(300);
await p.locator('#gb-hl-note-text').first().fill('ЗАПИСЬ А ПРАВКА');
await clickText('^Сохранить заметку$'); await p.waitForTimeout(800);
const before = await notes();
// import the copy: A conflicts (differs), B was deleted locally
await p.evaluate(`document.querySelector('#gb-hl-manage').click()`); await p.waitForTimeout(500);
const restore = await clickText('^↑ Восстановить$'); await p.waitForTimeout(700);
const input = await p.$('input[type=file]');
await input.setInputFiles({ name:'gb-library-backup.json', mimeType:'application/json', buffer:Buffer.from(backup,'utf8') });
await p.waitForTimeout(1000);
const dialogText = await p.evaluate(`(() => { const d=[...document.querySelectorAll('[role=dialog],#gb-hl-backdrop,#gb-hl-panel')].filter(e=>e.getBoundingClientRect().width>0).pop(); return d? (d.textContent||'').replace(/\\s+/g,' ').trim().slice(0,700):null; })()`);
const addClick = await clickText('Добавить без замены');
await p.waitForTimeout(1400);
const after = await notes();
const toast = await p.evaluate(`(() => [...document.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && e.children.length===0 && /Импорт|отмен/i.test(e.textContent||'');}).map(e=>(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,300)).slice(0,3))()`);
console.log(JSON.stringify({ two: two.map(n=>n.text), backupBytes: backup?backup.length:0, delB, editA, restore,
  before: before.map(n=>n.text), dialogText, addClick, after: after.map(n=>n.text), toast,
  aEditKept: after.some(n=>/ЗАПИСЬ А ПРАВКА/.test(n.text||'')),
  bRestored: after.some(n=>/ЗАПИСЬ Б/.test(n.text||'')),
  verdict: (after.some(n=>/ЗАПИСЬ Б/.test(n.text||'')) ? 'PARTIAL_IMPORT' : 'CANCELLED_AS_DOCUMENTED') }, null, 1));
await browser.close();
