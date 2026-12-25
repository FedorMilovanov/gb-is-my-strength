import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = process.argv[2];
const base = process.argv[3] || 'http://127.0.0.1:8899';
const outDir = process.argv[4] || '/tmp/audition/evidence-canon';

const PW = {
  chromium: { mod: '/tmp/pw/node_modules/playwright/index.mjs' },
  webkit: {
    mod: '/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs',
    env: {
      NODE_PATH: '/tmp/arena-webkit-clean3/node/node_modules',
      PLAYWRIGHT_BROWSERS_PATH: '/tmp/arena-webkit-clean3/browsers',
      ARENA_WEBKIT_LIBS_ROOT: '/tmp/arena-webkit-clean3/libs',
      ARENA_WEBKIT_BROWSER_DIR: '/tmp/arena-webkit-clean3/browsers/webkit-2388',
      ARENA_WEBKIT_STATE_DIR: '/tmp/arena-webkit-clean3/.cache',
    },
    executablePath: '/tmp/arena-webkit-clean3/launcher.sh',
  },
};
const cfg = PW[engine];
const pw = await import(cfg.mod);
fs.mkdirSync(outDir, { recursive: true });

// Canon (owner-approved 2026-12-20) shows the reader on "Джон Гилл ... Часть II: Учёный",
// W57 desktop 1440 with the analytics rail COLLAPSED. Match that state explicitly.
const DIST = process.env.DIST_ROOT || '/tmp/reader-cand/dist';
const DIST_COMMIT = process.env.DIST_COMMIT || '7f42656f4c0c23a29cab162fa9e02d82f6b40d73';
let assetRevision = null;
try { assetRevision = (fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8').match(/floating-cluster\.css\?v=([a-f0-9]+)/) || [])[1] || null; } catch {}
const route = '/articles/dzhon-gill-chast-2-uchenyi/';
const CASES = [
  { name: 'gill-390x844', url: route, width: 390, height: 844, mobile: true },
  { name: 'gill-369x844', url: route, width: 369, height: 844, mobile: true },
  { name: 'gill-320x844', url: route, width: 320, height: 844, mobile: true },
  { name: 'w57-1440x900', url: route + '?reader-pilot=1&paper=space', width: 1440, height: 900, mobile: false },
];

const launchOpts = { headless: true, args: engine === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] };
if (engine === 'chromium') {
  const Chromium = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default;
  launchOpts.executablePath = await Chromium.executablePath();
} else {
  launchOpts.executablePath = cfg.executablePath;
  launchOpts.env = { ...process.env, ...cfg.env };
}
const browser = await pw[engine].launch(launchOpts);
const receipt = {
  engine, browserVersion: browser.version(), base, generatedAt: new Date().toISOString(),
  node: process.version, route,
  distRoot: DIST, distCommit: DIST_COMMIT, assetRevision,
  stateNote: 'canon-matched state: route part II (dzhon-gill-chast-2-uchenyi), analytics rail collapsed, default light paper, no scroll changes', cases: [],
  consoleErrors: [], requestFailures: [],
};

const R = `const R = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { left:+b.left.toFixed(2), right:+b.right.toFixed(2), top:+b.top.toFixed(2), bottom:+b.bottom.toFixed(2), width:+b.width.toFixed(2), height:+b.height.toFixed(2) }; };`;

for (const c of CASES) {
  const context = await browser.newContext({
    viewport: { width: c.width, height: c.height }, deviceScaleFactor: 1,
    locale: 'ru-RU', reducedMotion: 'reduce', hasTouch: !!c.mobile, isMobile: !!c.mobile,
  });
  const page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') receipt.consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', e => receipt.consoleErrors.push('pageerror: ' + String(e).slice(0, 160)));
  page.on('requestfailed', r => receipt.requestFailures.push({ url: r.url().slice(0, 120), error: r.failure()?.errorText }));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    return u.hostname === '127.0.0.1' ? r.continue() : r.abort();
  });
  const resp = await page.goto(base + c.url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(c.mobile ? 1500 : 2500);

  const probe = await page.evaluate(`(() => {
    ${R}
    const vis = el => { if(!el) return false; const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width>0 && b.height>0 && s.display!=='none' && s.visibility!=='hidden' && Number(s.opacity)>0; };
    const bar = document.querySelector('.mobile-top-bar[data-gill-mobile-bar]') || document.querySelector('.mobile-top-bar');
    const controls = bar ? [...bar.querySelectorAll('button,a')].filter(vis).map(el => {
      const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\\s+/g,' ').slice(0,40);
      return { t, box: R(el) };
    }) : [];
    const trig = bar ? [...bar.querySelectorAll('.reader-mobile-menu-trigger')].filter(vis) : [];
    const trigInfo = trig.map(el => {
      const svg = el.querySelector('svg'); const span = el.querySelector('span');
      const svgR = R(svg), spanR = R(span);
      return { label: (el.getAttribute('aria-label')||'').trim(), svg: svgR, span: spanR,
               spanText: span ? span.textContent.trim() : null,
               spanVisible: span ? (spanR && spanR.width > 0 && getComputedStyle(span).display !== 'none' && getComputedStyle(span).fontSize !== '0px') : false,
               fontSize: span ? getComputedStyle(span).fontSize : null,
               rowDir: getComputedStyle(el).flexDirection };
    });
    const rail = document.querySelector('.np-sidebar, .w57-rail, aside[data-w57-rail], .reader-rail');
    const art = document.querySelector('article');
    const drawer = document.querySelector('[data-analytics-drawer], .analytics-drawer, [data-panel="analytics"]');
    const docEl = document.documentElement;
    return {
      title: document.title,
      width: innerWidth,
      controls, trig: trigInfo,
      controlCount: controls.length,
      rail: R(rail), article: R(art), drawer: R(drawer), drawerOpen: drawer ? vis(drawer) : false,
      docOverflow: docEl.scrollWidth - docEl.clientWidth,
      w57Ready: docEl.classList.contains('np-w57-ready') || !!document.querySelector('.np-w57-ready'),
      h1: (document.querySelector('h1')||{}).textContent?.trim().slice(0,80) || null,
      theme: { htmlData: document.documentElement.getAttribute('data-theme') || document.documentElement.className.slice(0,80),
               bodyBg: getComputedStyle(document.body).backgroundColor,
               articleBg: art ? getComputedStyle(art).backgroundColor : null,
               colorScheme: getComputedStyle(document.documentElement).colorScheme },
      dpr: devicePixelRatio,
      viewport: { innerWidth, innerHeight, screenW: screen.width, screenH: screen.height },
    };
  })()`);

  const file = path.join(outDir, `${engine}-${c.name}.png`);
  await page.screenshot({ path: file });
  const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  receipt.cases.push({ ...c, status: resp.status(), file, sha256: sha, probe });
  await context.close();
}
await browser.close();
fs.writeFileSync(path.join(outDir, `${engine}-receipt.json`), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ engine, version: receipt.browserVersion, cases: receipt.cases.map(c => ({ name: c.name, status: c.status, sha: c.sha256.slice(0, 12), controlCount: c.probe.controlCount, drawerOpen: c.probe.drawerOpen, rail: c.probe.rail ? c.probe.rail.width : null, article: c.probe.article ? c.probe.article.width : null, overflow: c.probe.docOverflow })) }, null, 2));
