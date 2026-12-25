import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const PW = {
  chromium: { mod: '/tmp/pw/node_modules/playwright/index.mjs' },
  webkit: { mod: '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs',
    env: { NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
      ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
      ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' } },
};
const pw = await import(PW[engine].mod);
const launch = { headless:true, args: engine==='chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, ...PW.webkit.env }; }
const browser = await pw[engine].launch(launch);
const out = { engine, version: browser.version(), checks: {} };
const route = 'http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';

async function page(width, opts = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height: width<800?844:900 }, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce',
    hasTouch: width<800, isMobile: width<800, colorScheme: opts.dark ? 'dark' : 'light' });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(route + (width>=800 ? '?reader-pilot=1&paper=space' : ''), { waitUntil:'load' });
  await p.waitForTimeout(1500);
  return { ctx, p };
}

// A. dark theme
{
  const { ctx, p } = await page(390, { dark: true });
  out.checks.darkTheme = await p.evaluate(`(() => {
    const cs = el => el ? getComputedStyle(el) : null;
    const bar = document.querySelector('.mobile-top-bar');
    const art = document.querySelector('article');
    return { mediaDark: matchMedia('(prefers-color-scheme: dark)').matches,
      htmlClass: document.documentElement.className.slice(0,40),
      bodyBg: cs(document.body).backgroundColor, barBg: bar?cs(bar).backgroundColor:null,
      textColor: art?cs(art).color:null, scheme: cs(document.documentElement).colorScheme };
  })()`);
  await p.screenshot({ path: `/tmp/audition/final-${engine}-dark-390.png` });
  await ctx.close();
}

// B. lower bar + carousel + ReaderState
{
  const { ctx, p } = await page(390);
  out.checks.lowerBar = await p.evaluate(`(() => {
    const el = document.querySelector('.mobile-bottom-bar') || document.querySelector('.reader-mobile-action-cluster');
    if (!el) return null;
    return { cls: el.className.slice(0,40), actions: [...el.querySelectorAll('button,a')].map(a => ({ l:(a.getAttribute('aria-label')||a.textContent||'').trim().slice(0,20), w:+a.getBoundingClientRect().width.toFixed(0) })) };
  })()`);
  const carouselBefore = await p.evaluate(`(() => { const c=document.querySelector('.gill-series-card, [class*=series-card], [class*=carousel]'); return c ? c.textContent.trim().slice(0,80) : null; })()`);
  let carouselClick = null;
  try {
    const next = p.locator('.gill-series-card button, [class*=carousel] button, button[aria-label*="ледующ"]').last();
    await next.click({ timeout: 4000, force: true });
    await p.waitForTimeout(700);
    carouselClick = await p.evaluate(`(() => { const c=document.querySelector('.gill-series-card, [class*=series-card], [class*=carousel]'); return c ? c.textContent.trim().slice(0,80) : null; })()`);
  } catch (e) { carouselClick = 'click-failed: ' + String(e).slice(0,60); }
  out.checks.carousel = { before: carouselBefore, after: carouselClick };
  const stateBefore = await p.evaluate(`(() => ({ ls: Object.fromEntries(Object.entries(localStorage).filter(([k])=>/reader|progress|state|gill/i.test(k))) }))()`);
  await p.evaluate(`window.scrollTo(0, 1200)`); await p.waitForTimeout(900);
  const stateAfter = await p.evaluate(`(() => ({ ls: Object.fromEntries(Object.entries(localStorage).filter(([k])=>/reader|progress|state|gill/i.test(k))), ring: (()=>{const r=document.querySelector('#gbs2MobArticleRing'); return r?r.getAttribute('stroke-dashoffset'):null;})() }))()`);
  out.checks.readerState = { before: stateBefore, after: stateAfter, scrollY: await p.evaluate('window.scrollY') };
  // C. selection / notes runtime presence
  out.checks.annotations = await p.evaluate(`(() => ({
    highlightRuntime: !!document.querySelector('script[src*="highlights"]'),
    noteUi: !!document.querySelector('[class*=note], [data-note]'),
    selectionStyles: [...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => r.selectorText && /selection/.test(r.selectorText)); } catch { return false; } })
  }))()`);
  await ctx.close();
}

// D. desktop rail continuity 1121 (engine parity)
{
  const { ctx, p } = await page(1121);
  out.checks.rail1121 = await p.evaluate(`(() => {
    const rail = document.querySelector('#npW57Rail, .np-w57-rail, [data-w57-rail], aside');
    const art = document.querySelector('article');
    const outline = document.querySelector('#npUOutline');
    const R = e => e ? +e.getBoundingClientRect().width.toFixed(2) : null;
    const vis = e => { if(!e) return false; const b=e.getBoundingClientRect(); const s=getComputedStyle(e); return b.width>0&&b.height>0&&s.display!=='none'&&Number(s.opacity)>0; };
    return { railW: R(rail), artW: R(art), outlineVisible: vis(outline), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  })()`);
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`/tmp/audition/final-${engine}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.checks, null, 1).slice(0, 2600));
