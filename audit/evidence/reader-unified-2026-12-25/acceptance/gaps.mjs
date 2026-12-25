const base = process.argv[2] || 'http://127.0.0.1:8899';
const engine = process.argv[3] || 'webkit';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
async function launchEngine(){
  const opts = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
  if (engine==='chromium') { const C=(await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; opts.executablePath = await C.executablePath(); }
  else { opts.executablePath='/tmp/arena-webkit-clean3/launcher.sh'; opts.env={ ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
  return pw[engine].launch(opts);
}
const route = p => p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
const URL_ART = '/articles/dzhon-gill-chast-2-uchenyi/';
const notes = p => p.evaluate(`(() => { try { return JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>({id:n.id,text:n.text})); } catch(e){ return 'ERR:'+e.message; } })()`);
const clickText = (p, re) => p.evaluate(`(() => { const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>new RegExp(${JSON.stringify(re)}).test((x.textContent||'').replace(/\\s+/g,' ').trim()) && x.getBoundingClientRect().width>0); if(!b) return null; b.click(); return (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40); })()`);

async function openPanel(p){ await p.evaluate(`document.querySelector('#gb-hl-fab').click()`); await p.waitForTimeout(800); }
async function newNote(p, text){
  await p.evaluate(`document.querySelector('#gb-hl-new-note').click()`); await p.waitForTimeout(600);
  await p.locator('#gb-hl-note-text').first().fill(text);
  await p.waitForTimeout(200);
  return await clickText(p, '^(Сохранить заметку|Сохранить)$');
}
async function toasts(p){ return p.evaluate(`(() => [...document.querySelectorAll('*')].filter(e=>{ const s=getComputedStyle(e); const r=e.getBoundingClientRect();
  return r.width>0 && r.height>0 && Number(s.opacity)>0 && s.visibility!=='hidden' && e.children.length===0 && /\\S/.test(e.textContent||'') &&
    /Отмен|Вернуть|удал|Удал|импорт|Импорт|восстанов/i.test(e.textContent||''); }).map(e=>({t:(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,90), cls:(e.className||'').toString().slice(0,30)})))()`); }

const browser = await launchEngine();
const results = {};

/* ---------- A. delete undo ---------- */
{
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'ru-RU', hasTouch:true, isMobile:true });
  const p = await ctx.newPage(); await route(p);
  await p.goto(base+URL_ART, { waitUntil:'load' }); await p.waitForTimeout(900);
  await openPanel(p);
  const saved = await newNote(p, 'Удаляемая заметка для проверки отмены');
  await p.waitForTimeout(800);
  const before = await notes(p);
  await clickText(p, '^Заметки$'); await p.waitForTimeout(600);
  const delClick = await clickText(p, '^Удалить$');
  await p.waitForTimeout(300);
  const t1 = await toasts(p);
  await p.waitForTimeout(2500);
  const t2 = await toasts(p);
  const afterDelete = await notes(p);
  const undoClick = await clickText(p, '^(Отменить|Вернуть|Undo)$');
  await p.waitForTimeout(900);
  const afterUndo = await notes(p);
  results.deleteUndo = { saved, textsBefore: before.map(n=>n.text), countBefore: before.length, delClick, toastsImmediate: t1, toastsLater: t2, undoClick, countAfterDelete: afterDelete.length, countAfterUndoAttempt: afterUndo.length, restored: afterUndo.some(n=>/Удаляемая/.test(n.text||'')) };
  await ctx.close();
}

/* ---------- B. conflicting import ---------- */
{
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'ru-RU', hasTouch:true, isMobile:true, acceptDownloads:true });
  const p = await ctx.newPage(); await route(p);
  await p.goto(base+URL_ART, { waitUntil:'load' }); await p.waitForTimeout(900);
  await openPanel(p);
  await newNote(p, 'Исходный текст заметки для конфликта');
  await p.waitForTimeout(700);
  // export
  await p.evaluate(`(() => { window.__blobs=[]; const o=URL.createObjectURL.bind(URL);
    URL.createObjectURL=(b)=>{ if(b && b.type && /json/.test(b.type)){ const r=new FileReader(); r.onload=()=>window.__blobs.push(r.result); r.readAsText(b); } return o(b); }; })()`);
  await p.evaluate(`document.querySelector('#gb-hl-export').click()`);
  await p.waitForTimeout(1500);
  const backup = await p.evaluate(`window.__blobs && window.__blobs[0] ? window.__blobs[0] : null`);
  // edit the local note so it differs from the backup
  await clickText(p, '^Заметки$'); await p.waitForTimeout(500);
  await clickText(p, '^Изменить$'); await p.waitForTimeout(500);
  await p.evaluate(`(() => { const t=document.querySelector('#gb-hl-backdrop textarea')||document.querySelector('textarea'); t.focus(); t.value='ЛОКАЛЬНАЯ ПРАВКА поверх импорта'; t.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await clickText(p, '^(Сохранить заметку|Сохранить)$'); await p.waitForTimeout(700);
  const localBefore = await notes(p);
  // import the stale backup over the edited local note
  await p.evaluate(`document.querySelector('#gb-hl-manage').click()`); await p.waitForTimeout(600);
  const manageMenu = await p.evaluate(`(() => [...document.querySelectorAll('#gb-hl-panel button, #gb-hl-panel a, [role=dialog] button')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,30)))()`);
  const restoreClick = await clickText(p, 'Восстанов');
  await p.waitForTimeout(600);
  let importStatus = null;
  if (backup) {
    const inputHandle = await p.$('input[type=file]');
    if (inputHandle) {
      const buf = Buffer.from(backup, 'utf8');
      await inputHandle.setInputFiles({ name:'gb-library-backup.json', mimeType:'application/json', buffer:buf });
      await p.waitForTimeout(900);
      const confirmText = await p.evaluate(`(() => { const d=document.querySelector('[role=dialog], #gb-hl-backdrop'); return d ? (d.textContent||'').replace(/\\s+/g,' ').trim().slice(0,220) : null; })()`);
      const addClick = await clickText(p, 'Добавить без замены');
      await p.waitForTimeout(1200);
      const msg = await toasts(p);
      const afterImport = await notes(p);
      importStatus = { backupBytes: backup.length, confirmText, addClick, toasts: msg, countAfter: afterImport.length,
        localEditSurvived: afterImport.some(n=>/ЛОКАЛЬНАЯ ПРАВКА/.test(n.text||'')),
        backupTextPresent: afterImport.some(n=>/Исходный текст заметки для конфликта/.test(n.text||'')),
        records: afterImport };
    } else importStatus = { error:'no file input' };
  } else importStatus = { error:'no backup captured' };
  results.conflictingImport = { countBeforeImport: localBefore.length, localTextBeforeImport: localBefore.map(n=>n.text), manageMenu, restoreClick, ...importStatus };
  await ctx.close();
}

/* ---------- C. same-tick two-tab writes ---------- */
{
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'ru-RU', hasTouch:true, isMobile:true });
  const A = await ctx.newPage(); const B = await ctx.newPage();
  await route(A); await route(B);
  await A.goto(base+URL_ART, { waitUntil:'load' }); await A.waitForTimeout(700);
  await B.goto(base+URL_ART, { waitUntil:'load' }); await B.waitForTimeout(900);
  // prepare a note in each tab without saving
  for (const [pg, txt] of [[A,'Заметка из вкладки A'],[B,'Заметка из вкладки B']]) {
    await openPanel(pg);
    await pg.evaluate(`document.querySelector('#gb-hl-new-note').click()`); await pg.waitForTimeout(500);
    await pg.locator('#gb-hl-note-text').first().fill(txt);
  }
  const clk = pg => pg.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Сохранить заметку/.test(x.textContent||'') && x.getBoundingClientRect().width>0); if(!b) return null; b.click(); return true; })()`);
  const [ra, rb] = await Promise.all([clk(A), clk(B)]);
  await A.waitForTimeout(1500); await B.waitForTimeout(200);
  const fromA = await notes(A); const fromB = await notes(B);
  results.twoTabSameTick = { clickA: ra, clickB: rb, countA: fromA.length, countB: fromB.length,
    textsA: fromA.map(n=>n.text), textsB: fromB.map(n=>n.text),
    bothPresent: fromA.some(n=>/вкладки A/.test(n.text||'')) && fromA.some(n=>/вкладки B/.test(n.text||'')),
    storageKeySeen: await A.evaluate(`Object.keys(localStorage).filter(k=>/reader|gb-/.test(k))`) };
  await ctx.close();
}

await browser.close();
console.log(JSON.stringify(results,null,1));
