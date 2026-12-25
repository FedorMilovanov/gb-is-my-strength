const base=process.argv[2]||'http://127.0.0.1:8899';
const pw = await import('/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const browser = await pw.webkit.launch({ headless:true, executablePath:'/tmp/arena-webkit-clean3/launcher.sh',
  env:{ ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
    ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
    ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' } });
const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'ru-RU', hasTouch:true, isMobile:true });
const p = await ctx.newPage();
await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
await p.goto(base+'/articles/dzhon-gill-chast-2-uchenyi/', { waitUntil:'load' }); await p.waitForTimeout(900);
const notes = () => p.evaluate(`JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').map(n=>({id:n.id,text:n.text,savedAt:n.savedAt}))`);
const clickText = re => p.evaluate(`(() => { const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>new RegExp(${JSON.stringify(re)}).test((x.textContent||'').replace(/\\s+/g,' ').trim()) && x.getBoundingClientRect().width>0); if(!b) return null; b.click(); return (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40); })()`);
await p.evaluate(`document.querySelector('#gb-hl-fab').click()`); await p.waitForTimeout(700);
await p.evaluate(`document.querySelector('#gb-hl-new-note').click()`); await p.waitForTimeout(500);
await p.locator('#gb-hl-backdrop textarea').first().fill('ПЕРВОНАЧАЛЬНЫЙ ТЕКСТ');
await p.waitForTimeout(200);
console.log('save1:', await clickText('^Сохранить заметку$'), JSON.stringify(await notes()));
await clickText('^Заметки$'); await p.waitForTimeout(400);
console.log('edit:', await clickText('^Изменить$'));
await p.waitForTimeout(700);
const overlay = await p.evaluate(`(() => { const d=document.querySelector('#gb-hl-backdrop');
  if(!d) return {err:'no overlay'};
  const fields=[...d.querySelectorAll('textarea,input,[contenteditable]')].map(e=>({tag:e.tagName, type:e.type||'', cls:(e.className||'').toString().slice(0,30), val:(e.value!==undefined?e.value:(e.textContent||'')).slice(0,40), ce:e.getAttribute('contenteditable')}));
  const btns=[...d.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width>0).map(e=>({t:(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,28), cls:(e.className||'').toString().slice(0,26)}));
  const head=(d.querySelector('h1,h2,h3,[class*=title]')||{}).textContent||'';
  return { head:head.replace(/\\s+/g,' ').trim().slice(0,40), fields, btns }; })()`);
console.log('overlay:', JSON.stringify(overlay,null,1).slice(0,1200));
await p.locator('#gb-hl-backdrop textarea').first().fill('ИЗМЕНЁННЫЙ ТЕКСТ');
await p.waitForTimeout(300);
console.log('save2:', await clickText('^Сохранить'), JSON.stringify(await notes()));
await p.waitForTimeout(800);
console.log('after:', JSON.stringify(await notes()));
await browser.close();
