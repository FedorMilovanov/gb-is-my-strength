import fs from 'node:fs';
import crypto from 'node:crypto';
const pw = await import('/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const env = {
  NODE_PATH: '/tmp/arena-webkit-clean3/node/node_modules',
  PLAYWRIGHT_BROWSERS_PATH: '/tmp/arena-webkit-clean3/browsers',
  ARENA_WEBKIT_LIBS_ROOT: '/tmp/arena-webkit-clean3/libs',
  ARENA_WEBKIT_BROWSER_DIR: '/tmp/arena-webkit-clean3/browsers/webkit-2388',
  ARENA_WEBKIT_STATE_DIR: '/tmp/arena-webkit-clean3/.cache',
};
const base = 'http://127.0.0.1:8899';
const route = '/articles/dzhon-gill-chast-2-uchenyi/';
const mobile = [320, 340, 359, 360, 364, 369, 374, 375, 390, 430];
const desktop = [1024, 1119, 1120, 1121, 1200, 1359, 1360, 1440];
const shotDirs = '/tmp/audition/band-shots';
fs.mkdirSync(shotDirs, { recursive: true });

const b = await pw.webkit.launch({ headless: true, executablePath: '/tmp/arena-webkit-clean3/launcher.sh', env: { ...process.env, ...env } });
const R = `const R = el => { if(!el) return null; const b = el.getBoundingClientRect(); return { l:+b.left.toFixed(2), r:+b.right.toFixed(2), t:+b.top.toFixed(2), b:+b.bottom.toFixed(2), w:+b.width.toFixed(2), h:+b.height.toFixed(2) }; };`;
const rows = [];
const PROBE = `(() => {
  ${R}
  const vis = el => { if(!el) return false; const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width>0 && b.height>0 && s.display!=='none' && s.visibility!=='hidden' && Number(s.opacity)>0; };
  const bar = document.querySelector('.mobile-top-bar[data-gill-mobile-bar]') || document.querySelector('.mobile-top-bar');
  const trig = bar ? [...bar.querySelectorAll('.reader-mobile-menu-trigger')].filter(vis) : [];
  const t = trig[0] || null;
  const svg = t ? t.querySelector('svg') : null;
  const span = t ? t.querySelector('span') : null;
  const rate = bar ? [...bar.querySelectorAll('button,a,[role=button]')].filter(vis).find(el => /1\\s*[×x]|скорост|rate/i.test((el.getAttribute('aria-label')||'') + ' ' + el.textContent)) : null;
  const save = document.querySelector('.mobile-top-save');
  const drawer = document.querySelector('[data-analytics-drawer], .analytics-drawer, [data-panel="analytics"]');
  const rail = document.querySelector('#npW57Rail, .np-w57-rail, [data-w57-rail], aside');
  const art = document.querySelector('article');
  const outline = document.querySelector('#npUOutline');
  const de = document.documentElement;
  const spanR = span ? R(span) : null;
  const rateR = rate ? R(rate) : null;
  return {
    time: performance.now(),
    ctrls: bar ? [...bar.querySelectorAll('button,a')].filter(vis).length : 0,
    trigCount: trig.length,
    trig: t ? R(t) : null,
    trigDir: t ? getComputedStyle(t).flexDirection : null,
    svg: svg ? R(svg) : null,
    span: spanR,
    spanDisplay: span ? getComputedStyle(span).display : null,
    font: span ? getComputedStyle(span).fontSize : null,
    letter: span ? getComputedStyle(span).letterSpacing : null,
    spanText: span ? span.textContent.trim() : null,
    rateTarget: rateR,
    overlapSpanRate: (spanR && rateR) ? +(spanR.r - rateR.l).toFixed(3) : null,
    saveInHeader: save ? vis(save) : null,
    drawerOpen: drawer ? vis(drawer) : null,
    rail: rail ? R(rail) : null,
    article: art ? R(art) : null,
    outlineVisible: outline ? vis(outline) : null,
    w57Ready: de.classList.contains('np-w57-ready'),
    overflow: de.scrollWidth - de.clientWidth,
    barH: bar ? R(bar).h : null,
  };
})()`;

for (const [kind, widths] of [['mobile', mobile], ['desktop', desktop]]) {
  for (const w of widths) {
    const h = kind === 'mobile' ? 844 : 900;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ru-RU', reducedMotion: 'reduce', hasTouch: kind === 'mobile', isMobile: kind === 'mobile' });
    const p = await ctx.newPage();
    await p.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    const url = base + route + (kind === 'desktop' ? '?reader-pilot=1&paper=space' : '');
    const resp = await p.goto(url, { waitUntil: 'load', timeout: 60000 });
    await p.waitForTimeout(kind === 'mobile' ? 1200 : 1800);
    const probe = await p.evaluate(PROBE);
    let shot = null;
    if ([340, 360, 374, 1121, 1359].includes(w)) {
      shot = `${shotDirs}/${kind}-${w}.png`;
      await p.screenshot({ path: shot });
      shot = { file: shot, sha: crypto.createHash('sha256').update(fs.readFileSync(shot)).digest('hex').slice(0, 12) };
    }
    rows.push({ kind, w, status: resp.status(), ...probe, shot });
    await ctx.close();
  }
}
await b.close();
fs.writeFileSync('/tmp/audition/band-matrix.json', JSON.stringify({ browser: b.version ? b.version() : 'webkit', base, route, rows }, null, 1));

const f = x => x === null || x === undefined ? '—' : String(x);
console.log('== MOBILE ==');
for (const r of rows.filter(r => r.kind === 'mobile')) {
  console.log([`${r.w}px`, `ctrls=${r.ctrls}`, `saveInHeader=${f(r.saveInHeader)}`, `dir=${f(r.trigDir)}`, `trig=${r.trig ? r.trig.w + 'x' + r.trig.h : '—'}`, `span=${r.span && r.span.w ? r.span.w + 'x' + r.span.h : '0'}`, `font=${f(r.font)}`, `ovl=${f(r.overlapSpanRate)}`, `ovf=${r.overflow}`].join('  '));
}
console.log('== DESKTOP ==');
for (const r of rows.filter(r => r.kind === 'desktop')) {
  console.log([`${r.w}px`, `rail=${r.rail ? r.rail.w : '—'}`, `art=${r.article ? r.article.w : '—'}`, `outline=${f(r.outlineVisible)}`, `w57=${r.w57Ready}`, `drawer=${f(r.drawerOpen)}`, `ovf=${r.overflow}`, r.shot ? `shot=${r.shot.sha}` : ''].join('  '));
}
