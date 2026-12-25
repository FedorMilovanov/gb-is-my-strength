import fs from 'node:fs';
const pw = await import('/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const env = { NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
  ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
  ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' };
const b = await pw.webkit.launch({ headless:true, executablePath:'/tmp/arena-webkit-clean3/launcher.sh', env:{...process.env,...env} });
fs.mkdirSync('/tmp/audition/analytics320', { recursive:true });
const route='http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';

const MEASURE = `(() => {
  const R = el => { const b=el.getBoundingClientRect(); return { l:+b.left.toFixed(2), r:+b.right.toFixed(2), w:+b.width.toFixed(2), h:+b.height.toFixed(2) }; };
  const bar = document.querySelector('.mobile-top-bar[data-gill-mobile-bar]');
  const trig = bar.querySelector('.reader-mobile-menu-trigger');
  const span = trig.querySelector('span');
  const kids = [...bar.querySelectorAll(':scope > *, [class*=mobile-top]')].length;
  const buttons = [...bar.querySelectorAll('button,a')].map(el => ({ cls: el.className.toString().split(' ').slice(0,2).join('.'), box: R(el), label:(el.getAttribute('aria-label')||'').slice(0,18) }));
  const visible = buttons.filter(x => x.box.w > 0 && x.box.h > 0);
  const totalVisible = visible.reduce((s,x)=>s+x.box.w,0);
  const lower = document.querySelector('.reader-mobile-action-cluster');
  const lowerBtns = lower ? [...lower.querySelectorAll('button,a')].map(el=>R(el)) : [];
  return {
    barW: R(bar).w, trig: R(trig), span: span ? R(span) : null,
    spanDisplay: span ? getComputedStyle(span).display : null, font: span ? getComputedStyle(span).fontSize : null,
    spanScrollW: span ? span.scrollWidth : null,
    visibleCount: visible.length, totalVisibleW: +totalVisible.toFixed(2),
    gutter: +(R(bar).w - totalVisible).toFixed(2),
    labelNeed: span ? +(span.scrollWidth).toFixed(2) : null,
    deficit: span ? +(span.scrollWidth - (R(bar).w - totalVisible)).toFixed(2) : null,
    lowerCount: lowerBtns.length, lowerWidths: lowerBtns.map(x=>x.w),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    buttons: visible
  };
})()`;

const rows = [];
for (const w of [320, 330, 339]) {
  const ctx = await b.newContext({ viewport:{width:w,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(route, { waitUntil:'load' }); await p.waitForTimeout(1200);
  const before = await p.evaluate(MEASURE);
  await p.screenshot({ path:`/tmp/audition/analytics320/before-${w}.png` });

  // Simulated option A (measurement only, not a repo change):
  // move Settings into the lower cluster, force the inline label at 9.5px.
  const sim = await p.evaluate(`(() => {
    const bar = document.querySelector('.mobile-top-bar[data-gill-mobile-bar]');
    const settings = bar.querySelector('[aria-label^="Настройки"]');
    const lower = document.querySelector('.reader-mobile-action-cluster');
    if (settings && lower) lower.appendChild(settings);
    const st = document.createElement('style');
    st.textContent = \`
      .mobile-top-bar[data-gill-mobile-bar] .mobile-top-slot .reader-mobile-menu-trigger { flex-direction: row !important; gap: 1px !important; }
      .mobile-top-bar[data-gill-mobile-bar] .mobile-top-slot .reader-mobile-menu-trigger span { display: block !important; font-size: 9.5px !important; line-height: 1 !important; letter-spacing: -0.01em !important; white-space: nowrap !important; }
      .mobile-top-bar[data-gill-mobile-bar] .mobile-top-slot .reader-mobile-menu-trigger svg { width: 13px !important; min-width: 13px !important; height: 13px !important; flex: 0 0 13px !important; }
    \`;
    document.head.appendChild(st);
    return true;
  })()`);
  await p.waitForTimeout(400);
  const after = await p.evaluate(MEASURE);
  await p.screenshot({ path:`/tmp/audition/analytics320/optionA-${w}.png` });
  rows.push({ w, before, after });
  await ctx.close();
}
await b.close();
fs.writeFileSync('/tmp/audition/analytics320/measure.json', JSON.stringify(rows, null, 1));
for (const r of rows) {
  const b0 = r.before, a0 = r.after;
  console.log(`== ${r.w}px`);
  console.log(`   current: visible=${b0.visibleCount} sum=${b0.totalVisibleW} gutter=${b0.gutter} label=${b0.spanDisplay} (need ${b0.labelNeed}) deficit=${b0.deficit} lower=${b0.lowerCount}`);
  console.log(`   optionA: visible=${a0.visibleCount} sum=${a0.totalVisibleW} gutter=${a0.gutter} span=${a0.span?JSON.stringify(a0.span):'none'} font=${a0.font} trig=${JSON.stringify(a0.trig)} lower=${a0.lowerCount} overflow=${a0.overflow}`);
}
