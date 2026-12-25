import fs from 'node:fs';
const engine = process.argv[2] || 'webkit';
const PW = {
  chromium: { mod: '/tmp/pw/node_modules/playwright/index.mjs' },
  webkit: { mod: '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs',
    env: { NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
      ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
      ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' } },
};
const cfg = PW[engine];
const pw = await import(cfg.mod);
const launch = { headless: true, args: engine === 'chromium' ? ['--no-sandbox','--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') { const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default; launch.executablePath = await C.executablePath(); }
else { launch.executablePath = '/tmp/arena-webkit-clean3/launcher.sh'; launch.env = { ...process.env, ...cfg.env }; }
const browser = await pw[engine].launch(launch);
const route = 'http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/';
const out = { engine, version: browser.version(), steps: [] };

const SNAP = `(() => {
  const de = document.documentElement;
  const vis = el => { if(!el) return false; const b=el.getBoundingClientRect(); const s=getComputedStyle(el); return b.width>0&&b.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0; };
  const dialogs = [...document.querySelectorAll('dialog,[role=dialog],.search-palette,.reader-settings-sheet,.analytics-drawer,[data-panel]')].filter(vis).map(e=>e.className.toString().slice(0,40));
  const rates = [...document.querySelectorAll('.mobile-speedrail .mobile-speed, .reader-mobile-speed-chip')].map(e=>({t:e.textContent.trim().slice(0,6), vis:vis(e), box:(()=>{const b=e.getBoundingClientRect();return [+b.left.toFixed(0),+b.top.toFixed(0),+b.width.toFixed(0),+b.height.toFixed(0)];})()}));
  const speak = window.speechSynthesis ? { speaking: window.speechSynthesis.speaking, pending: window.speechSynthesis.pending, paused: window.speechSynthesis.paused } : null;
  return {
    dark: de.classList.contains('dark') || document.body.classList.contains('dark'),
    aria: (document.querySelector('.mobile-top-bar')||{querySelectorAll:()=>[]}) && [...document.querySelectorAll('.mobile-top-bar [aria-expanded]')].map(e=>e.getAttribute('aria-expanded')),
    dialogs, rates, speak,
    ttsState: [...document.querySelectorAll('[data-tts-state],[data-play-state],.mobile-top-ember')].map(e=>e.getAttribute('data-tts-state')||e.getAttribute('data-play-state')||e.className.toString().slice(0,30)),
    ls: Object.keys(localStorage).length,
    bodyClass: document.body.className.slice(0,60),
    favorite: !!document.querySelector('[aria-pressed=true], .is-favorite, [data-favorite=true]'),
  };
})()`;

async function run(width, height, fn) {
  const ctx = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch: width<800, isMobile: width<800 });
  const p = await ctx.newPage();
  const consoleErrors = [];
  p.on('pageerror', e => consoleErrors.push(String(e).slice(0,120)));
  await p.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await p.goto(route + (width >= 800 ? '?reader-pilot=1&paper=space' : ''), { waitUntil:'load', timeout: 60000 });
  await p.waitForTimeout(1500);
  const before = await p.evaluate(SNAP);
  const res = await fn(p);
  await p.waitForTimeout(600);
  const after = await p.evaluate(SNAP);
  await ctx.close();
  return { before, after, res, consoleErrors };
}

// 1. Play / TTS
out.steps.push({ name:'play', ...(await run(390, 844, async p => {
  const el = p.locator('.mobile-top-ember').first();
  await el.click({ force:true });
  await p.waitForTimeout(700);
  return await p.evaluate(`(() => ({
    cls: document.querySelector('.mobile-top-ember')?.className,
    aria: document.querySelector('.mobile-top-ember')?.getAttribute('aria-label'),
    pressed: document.querySelector('.mobile-top-ember')?.getAttribute('aria-pressed'),
    text: document.querySelector('.mobile-top-ember')?.textContent.trim().slice(0,20),
    speak: window.speechSynthesis ? { speaking: window.speechSynthesis.speaking } : null
  }))()`);
}))});

// 2. Speed: open the rate menu and count options
out.steps.push({ name:'speed', ...(await run(390, 844, async p => {
  await p.locator('.reader-mobile-speed-badge').first().click({ force:true, timeout: 8000 });
  await p.waitForTimeout(700);
  return await p.evaluate(`(() => ({
    railVisible: (() => { const r=document.querySelector('.mobile-speedrail'); if(!r) return null; const b=r.getBoundingClientRect(); return {w:+b.width.toFixed(0),h:+b.height.toFixed(0),vis:getComputedStyle(r).visibility}; })(),
    options: [...document.querySelectorAll('.mobile-speedrail .mobile-speed, .mobile-speedrail button')].map(e=>({t:e.textContent.trim().slice(0,6), pressed:e.getAttribute('aria-pressed'), box:(()=>{const b=e.getBoundingClientRect();return [+b.width.toFixed(0),+b.height.toFixed(0)];})()}))
  }))()`);
}))});

// 3. Analytics
out.steps.push({ name:'analytics', ...(await run(390, 844, async p => {
  await p.locator('.reader-mobile-menu-trigger').first().click({ force:true });
  await p.waitForTimeout(900);
  return await p.evaluate(`(() => { const t=document.querySelector('.reader-mobile-menu-trigger');
    return { expanded: t.getAttribute('aria-expanded'), drawer: [...document.querySelectorAll('dialog,[role=dialog],[data-panel],.analytics-drawer,.mobile-research-sheet')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&getComputedStyle(e).display!=='none';}).map(e=>e.className.toString().slice(0,40)) }; })()`);
}))});

// 4. Search
out.steps.push({ name:'search', ...(await run(390, 844, async p => {
  await p.locator('.reader-mobile-top-search').first().click({ force:true });
  await p.waitForTimeout(900);
  return await p.evaluate(`(() => ({ open: [...document.querySelectorAll('dialog,[role=dialog],.search-palette,[data-search-open]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0;}).length, input: !!document.querySelector('input[type=search]:focus, dialog input, .search-palette input') }))()`);
}))});

// 5. Settings (theme cycle) + dark theme propagation
out.steps.push({ name:'settings', ...(await run(390, 844, async p => {
  await p.locator('.mobile-top-bar .reader-mobile-action, .mobile-top-bar [aria-label^="Настройки"]').first().click({ force:true });
  await p.waitForTimeout(900);
  const opened = await p.evaluate(`(() => ({ sheets: [...document.querySelectorAll('dialog,[role=dialog],.reader-settings-sheet')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0;}).length, dark: document.documentElement.classList.contains('dark') }))()`);
  return opened;
}))});

// 6. Save
out.steps.push({ name:'save', ...(await run(390, 844, async p => {
  const before = await p.evaluate(`(() => { const s=document.querySelector('.mobile-top-save'); return { pressed:s?.getAttribute('aria-pressed'), cls:s?.className }; })()`);
  await p.locator('.mobile-top-save').first().click({ force:true });
  await p.waitForTimeout(900);
  const after = await p.evaluate(`(() => { const s=document.querySelector('.mobile-top-save'); return { pressed:s?.getAttribute('aria-pressed'), cls:s?.className, ls:Object.keys(localStorage).length }; })()`);
  return { before, after };
}))});

await browser.close();
fs.writeFileSync(`/tmp/audition/func-${engine}.json`, JSON.stringify(out, null, 1));
for (const s of out.steps) {
  const a = s.res ? JSON.stringify(s.res).slice(0, 300) : '';
  const cb = (s.consoleErrors||[]).length;
  console.log(`[${s.name}] ${a}${cb?`  pageerrors=${cb}`:''}`);
}
