import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const ROUTE = '/articles/dzhon-gill-chast-2-uchenyi/';
const base = process.argv[3] || 'http://127.0.0.1:8899';
const out = { engine, version: browser.version(), r:{} };

// Gill mobile — canon panel is labelled "Gill mobile · WebKit", 390 is the shipped mobile composition
{
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true, colorScheme:'light' });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(base+ROUTE,{waitUntil:'load'}); await p.waitForTimeout(1800);
  await p.screenshot({ path:`/tmp/canon/gill-mobile-${engine}.png` });
  out.r.mobile = await p.evaluate(`(() => {
    const span = document.querySelector('.mobile-top-bar .mobile-top-slot .reader-mobile-menu-trigger span');
    const cs = span ? getComputedStyle(span) : null;
    const trig = document.querySelector('.reader-mobile-menu-trigger');
    const order = [...document.querySelectorAll('.mobile-top-bar > * button, .mobile-top-bar > * a, .mobile-top-bar button, .mobile-top-bar a')]
      .filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0;})
      .map(e=>((e.getAttribute('aria-label')||e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,22)));
    const lower = [...document.querySelectorAll('.mobile-bottom-bar button, .mobile-bottom-bar a')]
      .filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0;})
      .map(e=>((e.getAttribute('aria-label')||e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,22)));
    return { labelText: span?span.textContent.trim():null, transform: cs?cs.textTransform:null, letterSpacing: cs?cs.letterSpacing:null,
      font: cs?cs.fontFamily.split(',')[0]+' '+cs.fontSize+'/'+cs.fontWeight:null, triggerW: trig?Math.round(trig.getBoundingClientRect().width):null,
      header: order, lower, eyebrow: (document.querySelector('.article-eyebrow, .eyebrow, [class*=eyebrow]')||{}).textContent ? document.querySelector('.article-eyebrow, .eyebrow, [class*=eyebrow]').textContent.trim().slice(0,40) : null,
      h1: (document.querySelector('h1')||{}).textContent ? document.querySelector('h1').textContent.trim().slice(0,60) : null,
      theme: getComputedStyle(document.body).backgroundColor };
  })()`);
  await ctx.close();
}
// W57 desktop 1440 — canon panel "W57 desktop · 1440 px"
{
  const ctx = await browser.newContext({ viewport:{width:1440,height:900}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', colorScheme:'light' });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(base+ROUTE,{waitUntil:'load'}); await p.waitForTimeout(2000);
  await p.screenshot({ path:`/tmp/canon/w57-1440-${engine}.png` });
  out.r.desktop = await p.evaluate(`(() => {
    const rail = [...document.querySelectorAll('[class*=rail]')].map(e=>({c:e.className.toString().slice(0,40), w:Math.round(e.getBoundingClientRect().width), x:Math.round(e.getBoundingClientRect().left)})).filter(x=>x.w>0&&x.w<600);
    const body = document.querySelector('.article-body');
    return { railCandidates: rail.slice(0,4), articleW: body?Math.round(body.getBoundingClientRect().width):null,
      bodyBg: getComputedStyle(document.body).backgroundColor, overflow: document.documentElement.scrollWidth - innerWidth };
  })()`);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`/tmp/canon/capture-${engine}.json`, JSON.stringify(out,null,1));
console.log(JSON.stringify(out.r,null,1).slice(0,1800));
