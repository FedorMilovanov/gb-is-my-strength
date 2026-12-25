import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const block = process.argv[3] || 'ring';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const PAGE = 'http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';
const out = { engine, version: browser.version(), block, r:{} };
const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
const p = await ctx.newPage();
await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
await p.goto(PAGE,{waitUntil:'load'}); await p.waitForTimeout(1800);

const rings = `(() => {
  const el=document.querySelector('#gbs2MobArticleRing');
  const pctEl=document.querySelector('#gbs2MobPct');
  const dual=document.querySelector('#gbs2DualProgress');
  return {
    attr: el?el.getAttribute('stroke-dashoffset'):null,
    style: el?(el.style.strokeDashoffset||'(unset)'):null,
    computed: el?getComputedStyle(el).strokeDashoffset:null,
    pctText: pctEl?pctEl.textContent.trim():null,
    dualAria: dual?dual.getAttribute('aria-label'):null,
    scrollY: Math.round(scrollY), h: document.documentElement.scrollHeight, vh: innerHeight
  };
})()`;
const keys = `(() => { const o={}; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(/reader-state|resume|bookmark/i.test(k)) o[k]=(localStorage.getItem(k)||'').slice(0,240); } return { matched:o, total:localStorage.length, all:Object.keys(localStorage) }; })()`;

const blocks = {};

blocks.ring = async () => {
  const seq = [];
  seq.push({ at:'top', ...(await p.evaluate(rings)) });
  for (const y of [600, 1600, 3200]) {
    await p.evaluate(`window.scrollTo(0, ${y})`); await p.waitForTimeout(900);
    seq.push({ at:'scroll-'+y, ...(await p.evaluate(rings)) });
  }
  await p.evaluate(`window.scrollTo(0, document.documentElement.scrollHeight)`); await p.waitForTimeout(900);
  seq.push({ at:'bottom', ...(await p.evaluate(rings)) });
  out.r.ringDuring = seq;
  out.r.keysDuring = await p.evaluate(keys);
  // leave the article, come back — does progress come back?
  await p.evaluate(`window.scrollTo(0, 1600)`); await p.waitForTimeout(700);
  await p.goto('http://127.0.0.1:8899/izbrannoe/', { waitUntil:'load' }); await p.waitForTimeout(900);
  out.r.keysAfterLeave = await p.evaluate(keys);
  await p.goto(PAGE, { waitUntil:'load' }); await p.waitForTimeout(2500);
  out.r.onReturn = { ...(await p.evaluate(rings)), keys: await p.evaluate(keys),
    resumePrompt: await p.evaluate(`(() => { const t=document.body.innerText; const m=t.match(/(Продолжить|Вернуться к чтению|Продолжить чтение)[^\\n]{0,40}/); return m?m[0]:null; })()`) };
};

blocks.delete = async () => {
  // seed a note through the UI, then delete it
  await p.evaluate(`(() => {
    const para=[...document.querySelectorAll('.article-body p')].find(x=>x.textContent.trim().length>150);
    const r=document.createRange(); r.selectNodeContents(para); const s=getSelection(); s.removeAllRanges(); s.addRange(r);
    para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400}));
  })()`);
  await p.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
  await p.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(()=>{});
  await p.waitForTimeout(1000);
  await p.locator('#gb-hl-backdrop textarea').first().fill('DELETE-TEST ' + Date.now(),{timeout:6000}).catch(()=>{});
  await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
  await p.waitForTimeout(1200);
  out.r.beforeDelete = await p.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>n.text.slice(0,18)))()`);
  await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
  await p.waitForTimeout(900);
  await p.evaluate(`(() => { const t=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.trim()==='Заметки' && x.getBoundingClientRect().width>0); if(t) t.click(); })()`);
  await p.waitForTimeout(900);
  out.r.deleteClicked = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Удалить' && x.getBoundingClientRect().width>0); if(b){b.click(); return true;} return false; })()`);
  await p.waitForTimeout(1200);
  const confirm = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button, [role=alertdialog] button, dialog button')].find(x=>/^(Удалить|Да, удалить|Подтвердить)$/.test(x.textContent.trim()) && x.getBoundingClientRect().width>0); if(b){b.click(); return b.textContent.trim();} return null; })()`);
  await p.waitForTimeout(1400);
  out.r.confirm = confirm;
  out.r.afterDelete = await p.evaluate(`(() => ({ notes: JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').length, libHas: /DELETE-TEST/.test((document.querySelector('#gb-hl-backdrop')||document.body).innerText) }))()`);
};

blocks.backup = async () => {
  await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b) b.click(); })()`);
  await p.waitForTimeout(1000);
  const dl = p.waitForEvent('download', { timeout: 8000 }).catch(()=>null);
  await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>/Копия JSON|Точная копия/.test(x.textContent) && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
  const d = await dl;
  if (d) {
    const path = `/tmp/audition/backup-${engine}.json`;
    await d.saveAs(path);
    let head = '';
    try { head = fs.readFileSync(path,'utf8').slice(0,300); } catch(e) { head = 'read-failed'; }
    out.r.export = { filename: d.suggestedFilename(), bytes: fs.statSync(path).size, head };
  } else {
    out.r.export = { download: false, note: 'no download event — button may copy to clipboard or open a print/native path' };
  }
};

blocks.twotab = async () => {
  const ctx2 = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  // shared storage requires same context; open second page in the SAME context
  await ctx.close();
  const c = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const a = await c.newPage(); await a.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await a.goto(PAGE,{waitUntil:'load'}); await a.waitForTimeout(1500);
  const b = await c.newPage(); await b.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await b.goto(PAGE,{waitUntil:'load'}); await b.waitForTimeout(1500);
  out.r.openTabs = [a, b].length;
  // note in tab A
  await a.evaluate(`(() => { const para=[...document.querySelectorAll('.article-body p')].find(x=>x.textContent.trim().length>150); const r=document.createRange(); r.selectNodeContents(para); const s=getSelection(); s.removeAllRanges(); s.addRange(r); para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400})); })()`);
  await a.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
  await a.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(()=>{});
  await a.waitForTimeout(900);
  const T = 'TAB-A ' + Date.now();
  await a.locator('#gb-hl-backdrop textarea').first().fill(T,{timeout:6000}).catch(()=>{});
  await a.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
  await a.waitForTimeout(1200);
  out.r.noteText = T;
  out.r.storeA = await a.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>n.text.slice(0,16)))()`);
  // tab B: does it see the note without reload? (storage event / shared store)
  out.r.storeB_before = await b.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>n.text.slice(0,16)))()`);
  await b.reload({waitUntil:'load'}); await b.waitForTimeout(1800);
  out.r.storeB_afterReload = await b.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>n.text.slice(0,16)))()`);
  // conflict check: note in tab B now, does it keep A's note?
  await b.evaluate(`(() => { const para=[...document.querySelectorAll('.article-body p')].find(x=>x.textContent.trim().length>150); const r=document.createRange(); r.selectNodeContents(para); const s=getSelection(); s.removeAllRanges(); s.addRange(r); para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400})); })()`);
  await b.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
  await b.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(()=>{});
  await b.waitForTimeout(900);
  await b.locator('#gb-hl-backdrop textarea').first().fill('TAB-B ' + Date.now(),{timeout:6000}).catch(()=>{});
  await b.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b) b.click(); })()`);
  await b.waitForTimeout(1400);
  out.r.storeAfterB = await a.evaluate(`(() => JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>n.text.slice(0,16)))()`);
  await c.close();
};

try { await blocks[block](); } catch (e) { out.r.error = String(e).slice(0, 400); }
await browser.close().catch(()=>{});
fs.writeFileSync(`/tmp/audition/adv7-${engine}-${block}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0, 2600));
