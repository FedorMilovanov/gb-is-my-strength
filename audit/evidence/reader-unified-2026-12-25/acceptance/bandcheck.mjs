import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const base = process.argv[3] || 'http://127.0.0.1:8901';
const tag = process.argv[4] || 'integ';
const pw = await import(engine==='chromium' ? '/tmp/pw/node_modules/playwright/index.mjs' : '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers', ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388', ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' }; }
const browser = await pw[engine].launch(launch);
const ROUTE = '/articles/dzhon-gill-chast-2-uchenyi/';
const widths = [320, 330, 339, 340, 348, 360, 364, 374, 390];
const rows = [];
for (const w of widths) {
  const ctx = await browser.newContext({ viewport:{width:w,height:800}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(base + ROUTE, { waitUntil:'load' }); await p.waitForTimeout(1200);
  const m = await p.evaluate(`(() => {
    const bar = document.querySelector('.mobile-top-bar');
    const trig = document.querySelector('.mobile-top-bar .mobile-top-slot .reader-mobile-menu-trigger');
    const span = trig ? trig.querySelector('span') : null;
    const svg = trig ? trig.querySelector('svg') : null;
    const cs = trig ? getComputedStyle(trig) : null;
    const r = el => { if(!el) return null; const b = el.getBoundingClientRect(); return {w:Math.round(b.width*100)/100, h:Math.round(b.height*100)/100, v:b.width>0&&b.height>0}; };
    const spanS = span ? getComputedStyle(span) : null;
    const targets = [...document.querySelectorAll('.mobile-top-bar button, .mobile-top-bar a, .mobile-bottom-bar button, .mobile-bottom-bar a')]
      .filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; })
      .map(e => { const b=e.getBoundingClientRect(); return {label:(e.getAttribute('aria-label')||e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,26), w:Math.round(b.width), h:Math.round(b.height)}; });
    const small = targets.filter(t => t.w<44 || t.h<44);
    const headerActions = targets.filter(t => /Аналитик|Озвучк|Поиск|Настройки|Избранное|Меню|скорость/i.test(t.label)).length;
    return {
      vw: innerWidth, trigger: r(trig), label: span ? { rect:r(span), display:spanS.display, fs:spanS.fontSize, vis:spanS.visibility } : null,
      svg: r(svg), dir: cs?cs.flexDirection:null, gap:cs?cs.gap:null, pad:cs?cs.paddingLeft+'/'+cs.paddingRight:null,
      barPad: bar ? getComputedStyle(bar).paddingLeft+'/'+getComputedStyle(bar).paddingRight : null,
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      targets: targets.length, small, headerActions,
      lower: [...document.querySelectorAll('.mobile-bottom-bar button, .mobile-bottom-bar a')].filter(e=>e.getBoundingClientRect().width>0).length
    };
  })()`);
  rows.push({ width:w, ...m });
  if (w===320||w===374) await p.screenshot({ path:`/tmp/audition/${tag}-${engine}-${w}.png` });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`/tmp/audition/bands-${tag}-${engine}.json`, JSON.stringify(rows,null,1));
for (const r of rows) {
  const lbl = r.label && r.label.rect && r.label.rect.v ? `label ${Math.round(r.label.rect.w)}px ${r.label.fs}` : 'label hidden';
  console.log(`${String(r.width).padStart(3)} | trig ${r.trigger?Math.round(r.trigger.w):'-'}x${r.trigger?Math.round(r.trigger.h):'-'} | ${lbl} | dir ${r.dir} gap ${r.gap} | ovf ${r.overflow} | small ${r.small.length} | header ${r.headerActions} | lower ${r.lower}`);
}
