const base='http://127.0.0.1:8899';
const pw = await import('/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const browser = await pw.webkit.launch({ headless:true, executablePath:'/tmp/arena-webkit-clean3/launcher.sh',
  env:{ ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
    ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
    ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' } });
for (const w of [320, 340, 350, 360, 364, 390]) {
  const ctx = await browser.newContext({ viewport:{width:w,height:800}, deviceScaleFactor:1, locale:'ru-RU', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(base+'/articles/dzhon-gill-chast-2-uchenyi/', { waitUntil:'load' }); await p.waitForTimeout(700);
  const out = await p.evaluate(`(() => {
    const all=[...document.querySelectorAll('body *')].filter(e=>{
      const t=(e.textContent||'').trim(); return /^АНАЛИТИКА$/i.test(t); });
    return all.map(e=>{ const r=e.getBoundingClientRect(), s=getComputedStyle(e);
      return { tag:e.tagName, cls:e.className.toString().slice(0,40), parent:e.parentElement.className.toString().slice(0,40),
        w:Math.round(r.width), h:Math.round(r.height), fs:s.fontSize, pos:s.position, clip:s.clip, cp:s.clipPath, ls:s.letterSpacing,
        vis:s.visibility, disp:s.display, tt:s.textTransform, fv:s.fontVariant, ff:s.fontFamily.slice(0,28) }; });
  })()`);
  console.log('== '+w+'  matches='+out.length); for (const o of out) console.log('  ', JSON.stringify(o));
  await ctx.close();
}
await browser.close();
