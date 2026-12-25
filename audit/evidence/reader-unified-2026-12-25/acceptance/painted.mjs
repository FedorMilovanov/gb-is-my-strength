import fs from 'node:fs';
const base = process.argv[2] || 'http://127.0.0.1:8899';
const pw = await import('/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const browser = await pw.webkit.launch({ headless:true, executablePath:'/tmp/arena-webkit-clean3/launcher.sh',
  env:{ ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
    ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
    ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' } });
const rows=[];
for (const w of [320, 340, 350, 360, 363, 364, 369, 374, 375, 390]) {
  const ctx = await browser.newContext({ viewport:{width:w,height:800}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(base+'/articles/dzhon-gill-chast-2-uchenyi/', { waitUntil:'load' }); await p.waitForTimeout(900);
  const m = await p.evaluate(`(() => {
    const vis = e => { const b=e.getBoundingClientRect(); const s=getComputedStyle(e); return b.width>0 && b.height>0 && s.display!=='none' && s.visibility!=='hidden' && Number(s.opacity)>0; };
    const bar = document.querySelector('.mobile-top-bar');
    const painted = bar ? [...bar.querySelectorAll('button,a,[role=button]')].filter(vis).map(e=>({
      l:(e.getAttribute('aria-label')||e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,20),
      w:Math.round(e.getBoundingClientRect().width), h:Math.round(e.getBoundingClientRect().height) })) : [];
    const save = document.querySelector('.mobile-top-save');
    const saveInHeader = save ? !!save.closest('.mobile-top-bar') && vis(save) : null;
    const eyebrow = document.querySelector('.article-eyebrow, .gill-eyebrow, [class*=eyebrow]');
    let eyebrowState = null;
    if (eyebrow) { const s=getComputedStyle(eyebrow); const r=eyebrow.getBoundingClientRect();
      eyebrowState = { cls:eyebrow.className.toString().slice(0,30), w:Math.round(r.width), h:Math.round(r.height),
        clip:s.clipPath!=='none'||s.position==='absolute', pos:s.position, wd:s.width }; }
    return { paintedCount: painted.length, painted, saveInHeader, eyebrowState };
  })()`);
  rows.push({ w, ...m }); await ctx.close();
}
await browser.close();
fs.writeFileSync('/tmp/audition/painted.json', JSON.stringify(rows,null,1));
for (const r of rows) console.log(`${String(r.w).padStart(3)} | painted ${r.paintedCount} | saveInHeader ${r.saveInHeader} | eyebrow ${r.eyebrowState?r.eyebrowState.w+'x'+r.eyebrowState.h+' '+r.eyebrowState.pos:'-'} | ${r.painted.map(x=>x.w).join(',')}`);
