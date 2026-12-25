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

// realistic selection: pick a sentence inside a paragraph, drag with mouse
const box = await p.evaluate(`(() => {
  const para=[...document.querySelectorAll('article p')].find(x=>x.textContent.trim().length>200);
  const r=document.createRange();
  const tn=para.firstChild && para.firstChild.nodeType===3 ? para.firstChild : null;
  r.setStart(para, 0); r.setEnd(para, 0);
  // select first ~40 chars within the paragraph text nodes
  const walker=document.createTreeWalker(para, NodeFilter.SHOW_TEXT);
  let first=walker.nextNode(), chars=0, start=null, end=null;
  while(first){ const len=first.textContent.length;
    if(!start && len>10) start={n:first,o:2};
    chars+=len;
    if(start && chars>60){ end={n:first,o:Math.min(len, 30)}; break; }
    first=walker.nextNode(); }
  if(start&&end){ r.setStart(start.n,start.o); r.setEnd(end.n,end.o); }
  const s=getSelection(); s.removeAllRanges(); s.addRange(r);
  para.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:140,clientY:400}));
  return { text: s.toString().slice(0,70), len: s.toString().length };
})()`);
out.r.selection = box;
await p.waitForSelector('.gb-hl-selbar',{timeout:6000}).catch(()=>{});
out.r.selbar = await p.locator('.gb-hl-selbar').count();
await p.locator('.gb-hl-selbar button, .gb-hl-selbar [role=button], .gb-hl-selbar a').filter({hasText:'Заметка'}).first().click({timeout:6000}).catch(e=>{ out.r.selbarClickErr=String(e).slice(0,60); });
await p.waitForTimeout(1200);
out.r.backdrop = await p.locator('#gb-hl-backdrop.is-open').count();
const NOTE = 'ACCEPT-TEST note ' + Date.now();
out.r.noteText = NOTE;
await p.locator('#gb-hl-backdrop textarea').first().fill(NOTE,{timeout:6000}).catch(e=>{ out.r.fillErr=String(e).slice(0,60); });
out.r.saveClicked = await p.evaluate(`(() => { const b=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Сохранить заметку' && x.getBoundingClientRect().width>0); if(b){b.click(); return true;} return false; })()`);
await p.waitForTimeout(1600);
out.r.storedRaw = await p.evaluate(`(() => { const raw=localStorage.getItem('gb-reader-notes-v1'); return raw ? raw.slice(0,700) : null; })()`);
out.r.storeShape = await p.evaluate(`(() => { try { const j=JSON.parse(localStorage.getItem('gb-reader-notes-v1')); const arr=Array.isArray(j)?j:(j.notes||j.items||[]); return { isArray:Array.isArray(j), topKeys:Array.isArray(j)?null:Object.keys(j), count:arr.length, firstKeys:arr[0]?Object.keys(arr[0]):null, snippet:JSON.stringify(arr[0]||{}).slice(0,300) }; } catch(e){ return String(e).slice(0,80); } })()`);

// reload and see whether it comes back inline or in the library list
await p.reload({waitUntil:'load'}); await p.waitForTimeout(2600);
out.r.afterReload = await p.evaluate(`(() => ({
  stored: (()=>{try{const j=JSON.parse(localStorage.getItem('gb-reader-notes-v1'));const arr=Array.isArray(j)?j:(j.notes||j.items||[]);return arr.length}catch(e){return 'err'}})(),
  inlineMarks: document.querySelectorAll('mark,.gb-hl,[data-highlight]').length,
  noteInPage: /ACCEPT-TEST/.test(document.body.innerText),
  hasAccentBtn: !!document.querySelector('[aria-label*="Заметк"],[class*=note-btn],[data-gb-note]')
}))()`);
// open library panel from the mobile top bar and read the notes tab
out.r.topBarButtons = await p.evaluate(`(() => [...document.querySelectorAll('.mobile-top-bar button, .reader-mobile-actions button, .mobile-lower-bar button')].map(b=>(b.getAttribute('aria-label')||b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,26)))()`);
const opened = await p.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Библиотек/i.test(x.getAttribute('aria-label')||x.textContent||'')); if(b){b.click(); return (b.getAttribute('aria-label')||b.textContent).slice(0,30);} return null; })()`);
out.r.libraryOpened = opened;
await p.waitForTimeout(1200);
out.r.notesTab = await p.evaluate(`(() => { const t=[...document.querySelectorAll('#gb-hl-backdrop button')].find(x=>x.textContent.trim()==='Заметки' && x.getBoundingClientRect().width>0); if(t){t.click(); return true;} return false; })()`);
await p.waitForTimeout(1200);
out.r.notesFromLibrary = await p.evaluate(`(() => {
  const bd=document.querySelector('#gb-hl-backdrop');
  return { hasNote: /ACCEPT-TEST/.test(bd?bd.innerText:''), count: (bd?bd.innerText.match(/ACCEPT-TEST/g):[]).length, sample:(bd?bd.innerText.replace(/\\s+/g,' ').slice(0,400):null) };
})()`);
await browser.close();
fs.writeFileSync(`/tmp/audition/adv4-${engine}.json`, JSON.stringify(out,null,1));
for (const [k,v] of Object.entries(out.r)) console.log(`\n### ${k}\n`+JSON.stringify(v).slice(0,700));
