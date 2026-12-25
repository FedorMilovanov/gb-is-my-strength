import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const block = process.argv[3] || 'font';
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

const probe = `(() => {
  const ps=[...document.querySelectorAll('article p')].filter(x=>x.textContent.trim().length>80).slice(0,6)
    .map(x=>({ cls:(x.className||'').toString().slice(0,28), fs:getComputedStyle(x).fontSize, h:Math.round(x.getBoundingClientRect().height), par:(x.parentElement.className||'').toString().slice(0,24) }));
  const cont=document.querySelector('.reader-body, .prose, article .content, [class*=reader-text], [class*=article-body]');
  const zoomAnc=[]; let el=document.querySelector('article p');
  while(el && el!==document.body){ const s=getComputedStyle(el); if(s.zoom!=='1'||s.transform!=='none') zoomAnc.push({t:el.tagName+'.'+(el.className||'').toString().slice(0,20), zoom:s.zoom, tf:s.transform.slice(0,30)}); el=el.parentElement; }
  return { paras: ps, contCls: cont?cont.className.toString().slice(0,40):null, contFs: cont?getComputedStyle(cont).fontSize:null, articleFs: getComputedStyle(document.querySelector('article')).fontSize, zoomAnc,
    ls: { gbFont: localStorage.getItem('gb:font-scale'), prefs: localStorage.getItem('gb:reader-preferences:v1') } };
})()`;

const before = await p.evaluate(probe);
await p.locator('.mobile-top-bar [aria-label^="Настройки"]').first().click({force:true,timeout:8000});
await p.waitForTimeout(900);
for (let i=0;i<3;i++){ await p.getByRole('button',{name:/Увеличить текст/i}).first().click({timeout:5000}).catch(()=>{}); await p.waitForTimeout(260); }
const during = await p.evaluate(probe);
await p.getByRole('button',{name:/^Готово$/}).first().click({timeout:5000}).catch(()=>{});
await p.waitForTimeout(1000);
const after = await p.evaluate(probe);
// visual proof: screenshot the same paragraph region before/after is impossible retroactively, so capture now
await p.screenshot({ path:`/tmp/audition/font-${engine}-after.png` });
out.r.fontDeep = { before, during, after };
await ctx.close();
await browser.close();
fs.writeFileSync(`/tmp/audition/adv5-${engine}-${block}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r, null, 1).slice(0, 2600));
