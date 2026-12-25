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

const state = `(() => {
  const el=document.querySelector('#gbs2MobArticleRing');
  const pctEl=document.querySelector('#gbs2MobPct');
  const key=Object.keys(localStorage).find(k=>k.indexOf('gb:reader-state')===0)||null;
  return { scrollY:Math.round(scrollY), pct: pctEl?pctEl.textContent.trim():null,
    style: el?(el.style.strokeDashoffset||'(unset)'):null, key,
    saved: key? (localStorage.getItem(key)||'').slice(0,260) : null,
    api: typeof window.GBReaderState, minProgress: window.GBReaderState && window.GBReaderState.config ? window.GBReaderState.config.minProgressToSave : null };
})()`;

// real gesture: click into the page, then wheel-scroll (trusted events)
async function scrollBy(y) {
  await p.evaluate(`window.scrollTo(0, Math.min(document.documentElement.scrollHeight, window.scrollY + ${y}))`);
  await p.waitForTimeout(260);
}
await p.touchscreen.tap(200, 520);          // trusted pointerdown -> userInteracted
await p.waitForTimeout(300);
for (let i=0;i<6;i++) await scrollBy(900);
await p.waitForTimeout(1800);
out.r.afterRealScroll = await p.evaluate(state);
for (let i=0;i<6;i++) await scrollBy(900);
await p.waitForTimeout(1800);
out.r.deeper = await p.evaluate(state);

await p.goto('http://127.0.0.1:8899/izbrannoe/', { waitUntil:'load' }); await p.waitForTimeout(1000);
out.r.keysAfterLeave = await p.evaluate(`(() => { const k=Object.keys(localStorage).find(x=>x.indexOf('gb:reader-state')===0); return { key:k||null, saved:k?(localStorage.getItem(k)||'').slice(0,260):null }; })()`);
await p.goto(PAGE, { waitUntil:'load' }); await p.waitForTimeout(2600);
out.r.onReturn = await p.evaluate(state);
out.r.resumeUI = await p.evaluate(`(() => { const t=document.body.innerText; const m=t.match(/(Продолжить|Вернуться|Продолжайте)[^\\n]{0,60}/); return m?m[0]:null; })()`);
await p.screenshot({ path:`/tmp/audition/return-${engine}.png` });
out.r.savedFull = await p.evaluate(`(() => { const k=Object.keys(localStorage).find(x=>x.indexOf('gb:reader-state')===0); if(!k) return null; const j=JSON.parse(localStorage.getItem(k)); return { progress:j.progress, scrollY:j.scrollY, sectionId:j.sectionId, sectionTitle:j.sectionTitle, completed:j.completed, fields:Object.keys(j) }; })()`);
out.r.resumeCandidates = await p.evaluate(`(() => [...document.querySelectorAll('button,a,[role=button]')].filter(x=>/Продолж/.test(x.textContent||'') && x.getBoundingClientRect().width>0).map(x=>({t:(x.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40), cls:(x.className||'').toString().slice(0,30)})))()`);
out.r.resumeClick = await p.evaluate(`(() => { const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>/Продолжить/.test(x.textContent||'') && x.getBoundingClientRect().width>0); if(b){ b.click(); return (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40); } return null; })()`);
await p.waitForTimeout(2600);
out.r.afterResumeClick = await p.evaluate(state);
out.r.sectionTop = await p.evaluate(`(() => { const h=document.getElementById('sec-canticles'); return h?Math.round(h.getBoundingClientRect().top + scrollY):null; })()`);
await p.waitForTimeout(1500);
out.r.afterResumeSettled = await p.evaluate(state);
out.r.sectionTopSettled = await p.evaluate(`(() => { const h=document.getElementById('sec-canticles'); return h?Math.round(h.getBoundingClientRect().top + scrollY):null; })()`);

await browser.close();
fs.writeFileSync(`/tmp/audition/adv8-${engine}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0,2200));
