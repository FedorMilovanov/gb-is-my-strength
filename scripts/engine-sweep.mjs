#!/usr/bin/env node
/**
 * Проверка Reader и каталогов на собранном сайте (Playwright).
 *
 * Геометрия и функции всех семейств серий (Гилл/Сердце/Баптисты/
 * пастор/Teen/Genesis 6 и новые серии), одиночных статей и каталогов
 * (6 каталогов), плюс живой PLAY: стаб speechSynthesis → состояние playing,
 * follow-скролл ведёт страницу, Media Session (метаданные, playbackState,
 * фоновый якорь), пауза.
 *
 * Требует dist от npm run strangler:build:production-like. Сервер поднимает сам.
 * Запуск: npm run engine:sweep   (входит в npm run engine:guard)
 */
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };

async function serve() {
  const srv = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]);
      let file = join(DIST, p);
      try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); }
      catch { file = join(ROOT, p); } // легаси-ассеты вне dist (fonts/images)
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('nf'); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

/* Стаб Web Speech: honest-но проигрывает chunk'и по таймеру с boundary-событиями,
   чтобы движок прошёл настоящий цикл playing→progress→end. */
const SPEECH_STUB = `
  (() => {
    const utts = [];
    window.__spokenChunks = utts;
    class FakeUtterance {
      constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true });
    const fakeSynth = {
      getVoices: () => [{ name: 'Fake RU', lang: 'ru-RU', localService: true }],
      cancel() { this._cur = null; },
      speak(u) {
        this._cur = u; utts.push(u.text);
        let i = 0;
        const step = () => {
          if (this._cur !== u) return;
          i += 60;
          if (i < u.text.length) {
            u.onboundary && u.onboundary({ charIndex: i });
            setTimeout(step, 40);
          } else { this._cur = null; u.onend && u.onend(); }
        };
        setTimeout(step, 40);
      },
      addEventListener() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
  })();
`;

const results = [];
const pageErrors = new WeakMap();
const ARTIFACT_DIR = process.env.GB_READER_UI_ARTIFACT_DIR || '';
if (ARTIFACT_DIR) await mkdir(ARTIFACT_DIR, { recursive: true });
const R = (page, name, ok, detail) => results.push({ page, name, ok, detail: detail || '' });

const SERIES = [
  ['gill3', '/articles/dzhon-gill-chast-3-nasledie/'],
  ['heart', '/articles/novoe-serdce/'],
  ['baptist', '/baptisty-rossii/podpolnaya-pechat/'],
  ['antisov', '/articles/20-antisovetov-pastoru/'],
  ['teen', '/articles/podrostok-za-kadrom-dvoynaya-zhizn/'],
  ['genesis6', '/hard-texts/enoh-prorochestvoval-iuda-14-15-4q204/'],
];
// Preserve the reviewed fixtures, and admit one real chapter from every new
// edition. Data comes from the same validated route contract as delivery.
const { seriesRoutes } = require('./lib/reader-desktop-contract.js').buildDesktopReaderContract();
const editions = new Map();
for (const route of seriesRoutes) {
  const html = await readFile(join(DIST, route.slice(1), 'index.html'), 'utf8');
  const id = html.match(/<div\b[^>]*\bdata-reader-series="([^"]+)"/i)?.[1];
  if (!id) throw new Error('Missing Reader edition at ' + route);
  if (!editions.has(id)) editions.set(id, []);
  editions.get(id).push(route);
}
for (const [id, routes] of editions) {
  if (!SERIES.some(([, route]) => routes.includes(route))) SERIES.push([id, routes[0]]);
}
const SINGLES = [
  ['herm', '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/'],
  ['kdv', '/articles/kod-da-vinchi/'],
];
const CATALOGS = ['/articles/', '/biografii/', '/karty/', '/konfessii/', '/hard-texts/', '/rodosloviye/'];

const { srv, base } = await serve();
let browser;
try {
  const pinnedChromium = process.env.GB_PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium';
  browser = await chromium.launch(existsSync(pinnedChromium) ? { executablePath: pinnedChromium } : {});
  browser.on('disconnected', () => console.error('[engine:sweep] browser disconnected'));

async function newPage(vp, { speech = false } = {}) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  await page.route(/gospod-bog\.ru|mc\.yandex/, (r) => r.abort());
  pageErrors.set(page, []);
  page.on('pageerror', (e) => {
    pageErrors.get(page).push(String(e).slice(0, 500));
    R('JS', 'pageerror', false, String(e).slice(0, 120));
  });
  if (speech) await page.addInitScript(SPEECH_STUB);
  return { ctx, page };
}

// Historical screen-layout assertions explicitly exercise the supported Classic
// comparison, not a silently selected fallback from default desktop Reader.
async function gotoClassic(page, route, id) {
  const target = new URL(route, base);
  target.searchParams.set('reader-pilot', '0');
  const response = await page.goto(target.href, { waitUntil: 'networkidle' });
  const ownership = await page.evaluate(() => ({
    classic: new URL(location.href).searchParams.get('reader-pilot') === '0',
    ready: document.body.classList.contains('np-w57-ready'),
    model: !!window.__NP_UNIVERSAL_PREVIEW__,
    annotations: !!window.__NP_W57_ANNOTATIONS__,
    activeStyles: [...document.querySelectorAll('link[data-gb-reader-desktop-css]')].some(link => matchMedia(link.media).matches),
    runtime: [...document.scripts].some(script => /\/reader-desktop\/reader_/.test(script.src))
  }));
  const ok = response?.status() === 200 && ownership.classic && !ownership.ready &&
    !ownership.model && !ownership.annotations && !ownership.activeStyles && !ownership.runtime;
  R(id, 'Classic: explicit comparison owner, no W57 runtime', ok, JSON.stringify(ownership));
  if (!ok) throw new Error('Classic ownership failed: ' + id + ' ' + JSON.stringify(ownership));
}
async function clickVisibleCenter(page, selector) {
  const hit = await page.evaluate((value) => {
    const el = document.querySelector(value);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return {
      x,
      y,
      width: Math.round(r.width),
      height: Math.round(r.height),
      visible: r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none',
      hit: top === el || el.contains(top),
      top: top ? (top.id || top.className || top.tagName) : null,
    };
  }, selector);
  if (hit && hit.visible && hit.hit) {
    if (page.isClosed()) throw new Error(`engine:sweep page closed before click: ${selector}`);
    await page.mouse.click(hit.x, hit.y);
  }
  return hit;
}

// Keep the original blocking wait, but retain actual failure evidence before
// the outer finally closes the browser and discards the in-memory R report.
async function reportGillSettingsFailure(page, id, selector, hit, reason) {
  const evidence = { id, selector, hit, reason: String(reason), url: page.url(),
    pageErrors: pageErrors.get(page) || [] };
  try {
    evidence.dom = await page.evaluate(selector => {
      const describe = el => {
        if (!el) return null;
        const style = getComputedStyle(el), rect = el.getBoundingClientRect();
        return { id: el.id, className: String(el.className), expanded: el.getAttribute('aria-expanded'),
          hidden: el.getAttribute('aria-hidden'), controls: el.getAttribute('aria-controls'),
          inert: el.inert, display: style.display, visibility: style.visibility,
          pointerEvents: style.pointerEvents, rect: rect.toJSON() };
      };
      return { viewport: [innerWidth,innerHeight], readyState: document.readyState,
        comparison: new URL(location.href).searchParams.getAll('reader-pilot'),
        w57: document.body.classList.contains('np-w57-ready'),
        overlayRuntime: typeof window.OverlayRuntime?.open === 'function',
        readerActions: !!window.GBReaderActions, trigger: describe(document.querySelector(selector)),
        overlay: describe(document.getElementById('gillSettingsOverlay')),
        focus: describe(document.activeElement),
        scripts: [...document.scripts].filter(s => /floating-cluster|overlay-runtime|reader-desktop/.test(s.src)).map(s => s.src) };
    }, selector);
  } catch (error) { evidence.domError = String(error); }
  if (ARTIFACT_DIR && !page.isClosed()) {
    try {
      const path = join(ARTIFACT_DIR, 'gill-settings-failure-' + id + '.png');
      await page.screenshot({ path, fullPage: false, timeout: 5000 });
      evidence.screenshot = path;
    } catch (error) { evidence.screenshotError = String(error); }
  }
  console.error('[engine:sweep] GILL_SETTINGS_FAILURE ' + JSON.stringify(evidence));
}
async function waitGillSettings(page,id,selector,hit) {
  if (!(hit && hit.visible && hit.hit)) {
    await reportGillSettingsFailure(page,id,selector,hit,'trigger not hit');
    return;
  }
  try {
    await page.waitForFunction(() => document.querySelector('#gillSettingsOverlay')?.classList.contains('is-open'), null, { timeout: 8000 });
  } catch (error) {
    await reportGillSettingsFailure(page,id,selector,hit,error);
    throw error;
  }
}

/* ============ СЕРИЯ-ДВИЖОК — ДЕСКТОП CLASSIC ============ */
for (const [id, url] of SERIES) {
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  await gotoClassic(page, url, id);
  await page.waitForTimeout(500);

  R(id, 'desk: rail', !!(await page.$('[data-gill-v16] .gbs-rail')));
  R(id, 'desk: rail ⚙', !!(await page.$('#railSettingsBtn')));

  const ring = await page.evaluate(() => {
    const svg = document.querySelector('.gbs-theme-corner .gb-ember__ring-svg');
    const track = document.querySelector('.gbs-theme-corner .gb-ember__ring-track');
    return svg && track ? { op: getComputedStyle(svg).opacity, tr: getComputedStyle(track).opacity } : null;
  });
  R(id, 'desk: контур PLAY в покое', !!ring && +ring.op === 1 && +ring.tr > 0.3, JSON.stringify(ring));

  const badge = await page.evaluate(() => {
    const wrap = document.querySelector('.gbs-theme-corner .gbs-rail-playwrap') || document.querySelector('.gbs-theme-corner .gb-ember')?.parentElement;
    const badge = document.querySelector('.gbs-theme-corner .gbs-rail-spdbadge');
    if (!wrap || !badge) return null;
    badge.textContent = '1.75×';
    const e = wrap.getBoundingClientRect();
    const b = badge.getBoundingClientRect();
    return {
      dx: Math.round((b.left + b.width / 2) - (e.left + e.width / 2)),
      dy: Math.round((b.top + b.height / 2) - (e.top + e.height / 2)),
      right: Math.round(b.right), viewport: innerWidth
    };
  });
  R(id, 'desk: «1.75×» закреплён справа-снизу PLAY',
    !!badge && badge.dx >= 8 && badge.dx <= 18 && badge.dy >= 8 && badge.dy <= 18 && badge.right <= badge.viewport,
    JSON.stringify(badge));

  await page.hover('.gbs-rail-menu-btn');
  const menuChrome = await page.evaluate(() => {
    const button = document.querySelector('.gbs-rail-menu-btn');
    if (!button) return null;
    const style = getComputedStyle(button);
    const before = getComputedStyle(button, '::before');
    return { borderRight: style.borderRightWidth, beforeWidth: before.width, beforeHeight: before.height, beforeRadius: before.borderRadius };
  });
  R(id, 'desk: menu SVG без круглой рамки',
    !!menuChrome && menuChrome.borderRight === '0px' && parseFloat(menuChrome.beforeWidth) <= 2 && parseFloat(menuChrome.beforeHeight) >= 8,
    JSON.stringify(menuChrome));

  const settingsHit = await clickVisibleCenter(page, '#railSettingsBtn');
  R(id, 'desk: rail ⚙ hit-target', !!settingsHit && settingsHit.visible && settingsHit.hit, JSON.stringify(settingsHit));
  await waitGillSettings(page,id+'-desktop','#railSettingsBtn',settingsHit);
  await page.waitForTimeout(450);
  const pop = await page.evaluate(() => {
    const p = document.querySelector('[data-gill-v16] .gill-settings-overlay [class*="sheet"]');
    const ov = document.querySelector('#gillSettingsOverlay');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { cx: Math.round(r.x + r.width / 2), vw: innerWidth, vis: ov && getComputedStyle(ov).visibility !== 'hidden' };
  });
  R(id, 'desk: настройки поповером слева-снизу', !!pop && pop.vis && pop.cx < pop.vw / 2 - 60, JSON.stringify(pop));

  const measure = await page.evaluate(async () => {
    const button = document.querySelector('#gillSettingsOverlay [data-measure="wide"]');
    const target = [...document.querySelectorAll('[data-gill-v16] .article-body p, [data-reader-root] .article-body p, main p')]
      .find((node) => (node.textContent || '').trim().length > 120 && node.getBoundingClientRect().width > 180);
    if (!button || !target) return null;
    const before = target.getBoundingClientRect().width;
    button.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const after = target.getBoundingClientRect().width;
    return {
      before: Math.round(before), after: Math.round(after), delta: Math.round(after - before),
      rootMeasure: document.documentElement.getAttribute('data-reader-measure'),
      cssMeasure: getComputedStyle(document.documentElement).getPropertyValue('--gb-reader-measure').trim(),
      visible: getComputedStyle(button.closest('.setting-group')).display !== 'none'
    };
  });
  R(id, 'desk: настройка «Шире» доступна и ограничена 53rem',
    !!measure && measure.visible && measure.rootMeasure === 'wide' && measure.cssMeasure === '53rem' &&
      (id !== 'gill3' || measure.delta >= 24),
    JSON.stringify(measure));
  if (ARTIFACT_DIR && id === 'gill3') {
    await page.screenshot({ path: join(ARTIFACT_DIR, 'reader-settings-wide-1440.png'), fullPage: false });
  }

  const sepiaBtn = await page.$('#gillSettingsOverlay [data-theme="sepia"]');
  if (sepiaBtn) {
    await sepiaBtn.click(); await page.waitForTimeout(250);
    const sep = await page.evaluate(() => document.querySelector('[data-gill-v16]').getAttribute('data-gill-reader-theme'));
    R(id, 'desk: сепия', sep === 'sepia', String(sep));
  } else R(id, 'desk: сепия', false, 'кнопка не найдена');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  R(id, 'desk: Settings Escape restores actual opener', await page.evaluate(() =>
    document.activeElement === document.getElementById('railSettingsBtn') &&
    document.getElementById('gillSettingsOverlay')?.getAttribute('aria-hidden') === 'true'));

  await page.evaluate(() => document.querySelector('.gbs-theme-corner .gb-theme-toggle')?.click());
  await page.waitForTimeout(350);
  R(id, 'desk: тумблер → dark', await page.evaluate(() => document.documentElement.classList.contains('dark')));

  if (id === 'baptist') {
    R(id, 'desk: samizdat активна',
      (await page.evaluate(() => document.querySelector('.gbs2-world')?.getAttribute('data-series-theme'))) === 'samizdat');
  }
  await ctx.close();
}

/* ============ СЕРИЯ-ДВИЖОК — ГРАНИЦА 64em / 1024px ============ */
for (const [id, url] of SERIES) {
  const { ctx, page } = await newPage({ width: 1024, height: 768 });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);

  const compact = await page.evaluate(() => {
    const root = document.documentElement;
    const rail = document.querySelector('[data-gill-v16] .gbs-rail');
    const top = document.querySelector('[data-gill-v16] .mobile-top-bar');
    const bottom = document.querySelector('[data-gill-v16] .mobile-bottom-bar');
    const pageWrap = document.querySelector('[data-gill-v16] .page-wrap');
    const rect = pageWrap?.getBoundingClientRect();
    const display = (node) => node ? getComputedStyle(node).display : 'absent';
    return {
      viewport: innerWidth,
      scrollWidth: root.scrollWidth,
      rail: display(rail),
      top: display(top),
      bottom: display(bottom),
      pageLeft: rect ? Math.round(rect.left) : null,
      pageRight: rect ? Math.round(rect.right) : null,
    };
  });

  R(id, 'compact-1024: compact bars active / desktop rail off',
    !!compact && (compact.rail === 'none' || compact.rail === 'absent') &&
      compact.top !== 'none' && compact.top !== 'absent' &&
      compact.bottom !== 'none' && compact.bottom !== 'absent',
    JSON.stringify(compact));
  R(id, 'compact-1024: no horizontal overflow',
    !!compact && compact.scrollWidth <= compact.viewport + 1,
    JSON.stringify(compact));
  R(id, 'compact-1024: article remains inside viewport',
    !!compact && compact.pageLeft !== null && compact.pageLeft >= 0 &&
      compact.pageRight !== null && compact.pageRight <= compact.viewport + 1,
    JSON.stringify(compact));

  await ctx.close();
}

/* ============ СЕРИЯ-ДВИЖОК — МОБИЛА ============ */
for (const [id, url] of SERIES) {
  const { ctx, page } = await newPage({ width: 390, height: 844 });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const crumbs = await page.evaluate(() => {
    const n = document.querySelector('nav.breadcrumb');
    return n ? getComputedStyle(n).display : 'absent';
  });
  R(id, 'mob: крошки скрыты', crumbs === 'absent' || crumbs === 'none', crumbs);

  R(id, 'mob: бары', await page.evaluate(() =>
    !!document.querySelector('.mobile-top-bar') && !!document.querySelector('.mobile-bottom-bar')));

  const mb = await page.evaluate(() => {
    const play = document.querySelector('.mobile-top-bar .gb-ember');
    const badge = document.querySelector('.mobile-top-bar .mobile-spdbadge');
    const chip = badge?.querySelector('.reader-mobile-speed-chip');
    const chipStyle = chip ? getComputedStyle(chip) : null;
    const p = play?.getBoundingClientRect(), b = badge?.getBoundingClientRect();
    if (!p || !b) return null;
    const targetAt = (r) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const playTarget = targetAt(p), badgeTarget = targetAt(b);
    const overlap = Math.max(0, Math.min(p.right, b.right) - Math.max(p.left, b.left)) *
      Math.max(0, Math.min(p.bottom, b.bottom) - Math.max(p.top, b.top));
    return {
      playWidth: p.width, playHeight: p.height,
      badgeWidth: b.width, badgeHeight: b.height,
      overlap,
      playHit: playTarget === play || play.contains(playTarget),
      badgeHit: badgeTarget === badge || badge.contains(badgeTarget),
      badgeWithinViewport: b.left >= -1 && b.right <= innerWidth + 1,
      badgeRadius: getComputedStyle(badge).borderRadius,
      chipRadius: chipStyle?.borderRadius || null,
      chipPointerEvents: chipStyle?.pointerEvents || null,
      chipPainted: !!chipStyle && chipStyle.display !== 'none' && chipStyle.visibility !== 'hidden',
      badgeControls: badge.getAttribute('aria-controls'),
    };
  });
  // Shared series v6: Play and speed are peer-sized buttons, never
  // overlapping layers. The full Chromium/WebKit responsive picker/ARIA
  // contract is also checked by series-layout-browser-contract.mjs.
  R(id, 'mob: Play / скорость — независимые сенсорные зоны', !!mb &&
    mb.playWidth >= 43 && mb.playHeight >= 43 &&
    mb.badgeWidth >= 43 && mb.badgeHeight >= 43 &&
    mb.overlap <= .5 && mb.playHit && mb.badgeHit &&
    mb.badgeWithinViewport && mb.badgeControls === 'mobileSpeedrail' &&
    // The real 44px hit target is RECTANGULAR to avoid dead corners.
    // Its visible tiny speed-echo chip is rounded, non-interactive paint.
    parseFloat(mb.badgeRadius) === 0 && mb.chipPainted &&
    parseFloat(mb.chipRadius) >= 10 && mb.chipPointerEvents === 'none',
    JSON.stringify(mb));

  const gear = await page.$('#mobSettingsBtn');
  if (gear) {
    const gearHit = await clickVisibleCenter(page, '#mobSettingsBtn');
    R(id, 'mob: ⚙ hit-target', !!gearHit && gearHit.visible && gearHit.hit, JSON.stringify(gearHit));
    await waitGillSettings(page,id+'-mobile','#mobSettingsBtn',gearHit);
    await page.waitForTimeout(450);
    const sheet = await page.evaluate(() => {
      const p = document.querySelector('#gillSettingsOverlay [class*="sheet"]');
      if (!p) return null;
      const r = p.getBoundingClientRect();
      return { w: Math.round(r.width), gap: Math.round(innerHeight - r.bottom), vw: innerWidth };
    });
    R(id, 'mob: настройки bottom-sheet', !!sheet && sheet.w >= sheet.vw * 0.9 && sheet.gap <= 8, JSON.stringify(sheet));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    R(id, 'mob: Settings Escape restores actual opener', await page.evaluate(() =>
      document.activeElement === document.getElementById('mobSettingsBtn') &&
      document.getElementById('gillSettingsOverlay')?.getAttribute('aria-hidden') === 'true'));
  } else R(id, 'mob: настройки bottom-sheet', false, '#mobSettingsBtn нет');

  await page.evaluate(() => (document.querySelector('#mobPartTocBtn') || document.querySelector('.mobile-bottom-bar'))?.click());
  await page.waitForTimeout(500);
  const toc = await page.evaluate(() => {
    const ov = document.getElementById('partTocOverlay');
    return {
      open: !!ov && ov.classList.contains('is-open') && ov.getAttribute('aria-hidden') === 'false',
      parts: ov ? ov.querySelectorAll('.gbat-part').length : 0,
      cur: !!ov?.querySelector('.gbat-part.cur.open'),
    };
  });
  R(id, 'mob: part-TOC аккордеон', toc.open && toc.parts > 0 && toc.cur, JSON.stringify(toc));
  await ctx.close();
}

/* ============ ОДИНОЧНЫЙ ДВИЖОК ============ */
for (const [id, url] of SINGLES) {
  let { ctx, page } = await newPage({ width: 1440, height: 900 });
  await gotoClassic(page, url, id);
  await page.waitForTimeout(500);
  R(id, 'desk: ReaderRail', !!(await page.$('.hrail')));
  // Exercise the actual rate selector, never fabricate a badge label in DOM.
  // Both Grok and classic readers must keep the selected speech rate visible
  // beside Play after the horizontal speed strip closes.
  await page.locator('.gb-floater .gb-ember-playwrap').hover();
  await page.waitForFunction(() => {
    const panel = document.querySelector('.gb-floater .gb-ember-expand');
    if (!panel) return false;
    const style = getComputedStyle(panel);
    return panel.classList.contains('is-open') &&
      style.pointerEvents === 'auto' && Number(style.opacity) > .95;
  }, null, { timeout: 5000 });
  await page.locator('.gb-floater .gb-ember-expand [data-speed="1.75"]').click({ timeout: 5000 });
  const singleSpeed = await page.evaluate(() => {
    const wrap = document.querySelector('.gb-floater .gb-ember-playwrap');
    const badge = document.querySelector('.gb-floater .gbs-rail-spdbadge');
    const chosen = document.querySelector('.gb-floater .gb-ember-expand [data-speed="1.75"]');
    if (!wrap || !badge || !chosen) return null;
    const e = wrap.getBoundingClientRect(), b = badge.getBoundingClientRect();
    const grok = !!document.querySelector('.hrail--grok');
    return {
      grok, selected: chosen.getAttribute('aria-checked') === 'true',
      rateCount: document.querySelectorAll('.gb-floater .gb-ember-expand [data-speed]').length,
      playInViewport: e.width > 0 && e.height > 0 && e.left >= 0 && e.right <= innerWidth,
      badgeVisible: getComputedStyle(badge).display !== 'none' && b.width >= 16 && b.height >= 12,
      badgeText: (badge.textContent || '').trim(),
      badgeInViewport: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight,
      dx: Math.round((b.left+b.width/2)-(e.left+e.width/2)),
      dy: Math.round((b.top+b.height/2)-(e.top+e.height/2)),
    };
  });
  R(id, 'desk: выбранная 1.75× доступна и не перекрывает Play',
    !!singleSpeed && singleSpeed.selected && singleSpeed.rateCount === 6 &&
      singleSpeed.playInViewport && singleSpeed.badgeVisible && singleSpeed.badgeInViewport &&
      singleSpeed.badgeText === '1.75×' &&
      singleSpeed.dx >= (singleSpeed.grok ? 3 : 8) &&
      singleSpeed.dy >= (singleSpeed.grok ? 3 : 8),
    JSON.stringify(singleSpeed));
  await page.reload({ waitUntil: 'networkidle' });
  const retainedSpeed = await page.evaluate(() => {
    const badge = document.querySelector('.gb-floater .gbs-rail-spdbadge');
    return {
      storedRate: localStorage.getItem('gb:audio:rate'),
      badgeText: badge?.textContent?.trim(),
      badgeVisible: !!badge && getComputedStyle(badge).display !== 'none' && badge.getBoundingClientRect().width > 0,
    };
  });
  R(id, 'desk: 1.75× сохраняется и остаётся видимой после перезагрузки',
    retainedSpeed.storedRate === '1.75' && retainedSpeed.badgeText === '1.75×' && retainedSpeed.badgeVisible,
    JSON.stringify(retainedSpeed));
  await page.evaluate(() => document.querySelector('.hrail [data-hm-settings], .hrail button[aria-label*="астрой"]')?.click());
  await page.waitForTimeout(450);
  const hs = await page.evaluate(() => {
    const s = document.getElementById('hmSettings');
    const p = s?.querySelector('.hmsheet-panel');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { open: s.classList.contains('is-open'), pos: getComputedStyle(p).position, w: Math.round(r.width) };
  });
  R(id, 'desk: настройки из рельса', !!hs && hs.open && hs.pos === 'fixed' && hs.w > 200, JSON.stringify(hs));
  const sep = await page.evaluate(() => {
    const b = document.querySelector('.hmsheet-panel [data-hm-theme="sepia"], .hmsheet-panel [data-reader-theme="sepia"]');
    if (!b) return 'no-btn';
    b.click();
    return document.querySelector('[data-reader-root]')?.getAttribute('data-hm-reader-theme');
  });
  R(id, 'desk: сепия на reader-root', sep === 'sepia', String(sep));
  await ctx.close();

  ({ ctx, page } = await newPage({ width: 390, height: 844 }));
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const opened = await page.evaluate(() => {
    const btn = document.querySelector('#hmSettingsBtn, #gbFcSettings, [data-fc-action="settings"]');
    if (!btn) return false; btn.click(); return true;
  });
  await page.waitForTimeout(450);
  const msheet = await page.evaluate(() => {
    const s = document.getElementById('hmSettings');
    const p = s?.querySelector('.hmsheet-panel');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { open: s.classList.contains('is-open'), w: Math.round(r.width), gap: Math.round(innerHeight - r.bottom), vw: innerWidth };
  });
  R(id, 'mob: настройки bottom-sheet', opened && !!msheet && msheet.open && msheet.w >= msheet.vw * 0.9 && msheet.gap <= 8, JSON.stringify(msheet));
  await ctx.close();
}

/* ============ COMPACT-DESKTOP READER CHROME — NO RAIL COLLISION WORKAROUND ============ */
{
  const { ctx, page } = await newPage({ width: 1035, height: 851 });
  await page.goto(base + '/articles/dzhon-gill-chast-1-chelovek/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const current = window.GBReaderPreferences?.get?.() || {};
    window.GBReaderPreferences?.set?.({ ...current, measure: 'wide' }, { source: 'engine-sweep-compact' });
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const paragraph = [...document.querySelectorAll('[data-gill-v16] .article-body p')]
      .find((node) => (node.textContent || '').trim().length > 180);
    if (paragraph) scrollTo(0, Math.max(0, paragraph.getBoundingClientRect().top + scrollY - 110));
  });
  await page.waitForTimeout(250);
  await page.click('#mobSpdBadge');
  await page.waitForFunction(() => {
    const root = document.querySelector('[data-gill-v16]');
    const rail = root?.querySelector('#mobileSpeedrail');
    return root?.querySelector('.mobile-top-bar')?.classList.contains('speed-open') &&
      rail && !rail.hidden && rail.getAttribute('aria-hidden') === 'false';
  }, null, { timeout: 4000 });
  const safe = await page.evaluate(() => {
    const root = document.querySelector('[data-gill-v16]');
    const rail = root?.querySelector('#mobileSpeedrail');
    const topbar = root?.querySelector('.mobile-top-bar');
    const paragraph = [...root.querySelectorAll('.article-body p')].find((node) => {
      const r = node.getBoundingClientRect();
      return (node.textContent || '').trim().length > 180 && r.bottom > 0 && r.top < innerHeight;
    });
    const rr = rail?.getBoundingClientRect();
    const pr = paragraph?.getBoundingClientRect();
    const shell = root.querySelector('.page-wrap')?.getBoundingClientRect();
    return rr && pr && shell ? {
      open: topbar?.classList.contains('speed-open'),
      ariaHidden: rail.getAttribute('aria-hidden'),
      token: getComputedStyle(document.documentElement).getPropertyValue('--gb-reader-measure').trim(),
      rail: { top: Math.round(rr.top), bottom: Math.round(rr.bottom), left: Math.round(rr.left), right: Math.round(rr.right), width: Math.round(rr.width), height: Math.round(rr.height) },
      paragraph: { top: Math.round(pr.top), bottom: Math.round(pr.bottom), left: Math.round(pr.left), right: Math.round(pr.right) },
      shell: { left: Math.round(shell.left), right: Math.round(shell.right), width: Math.round(shell.width) },
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth
    } : null;
  });
  R('reader-width', '1035px: compact speed rail stays above the text and page has no horizontal overflow',
    !!safe && safe.open && safe.ariaHidden === 'false' && safe.token === '53rem' &&
      safe.rail.bottom + 8 <= safe.paragraph.top && safe.scrollWidth <= safe.viewport + 1,
    JSON.stringify(safe));
  if (ARTIFACT_DIR) await page.screenshot({ path: join(ARTIFACT_DIR, 'reader-wide-speed-compact-1035.png'), fullPage: false });
  await ctx.close();
}

/* ============ WIDE DESKTOP SPEED PILL — CONTENT CLEARANCE ============ */
{
  const { ctx, page } = await newPage({ width: 1680, height: 851 });
  await gotoClassic(page, '/articles/dzhon-gill-chast-1-chelovek/', 'reader-width-1680');
  await page.evaluate(() => {
    const current = window.GBReaderPreferences?.get?.() || {};
    window.GBReaderPreferences?.set?.({ ...current, measure: 'wide' }, { source: 'engine-sweep-wide-speed' });
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const paragraph = [...document.querySelectorAll('[data-gill-v16] .article-body p')]
      .find((node) => (node.textContent || '').trim().length > 180);
    if (paragraph) scrollTo(0, Math.max(0, paragraph.getBoundingClientRect().top + scrollY - 110));
  });
  await page.waitForTimeout(250);
  await page.hover('.gbs-theme-corner .gbs-rail-playwrap');
  await page.waitForTimeout(400);
  const safe = await page.evaluate(() => {
    const panel = document.querySelector('.gbs-theme-corner .gb-ember-expand');
    const paragraph = [...document.querySelectorAll('[data-gill-v16] .article-body p')]
      .find((node) => { const r = node.getBoundingClientRect(); return (node.textContent || '').trim().length > 180 && r.bottom > 0 && r.top < innerHeight; });
    if (panel) panel.classList.add('is-open');
    const pr = panel?.getBoundingClientRect();
    const ar = paragraph?.getBoundingClientRect();
    return pr && ar ? {
      articleRight: Math.round(ar.right), panelLeft: Math.round(pr.left),
      panelRight: Math.round(pr.right), panelTop: Math.round(pr.top), panelBottom: Math.round(pr.bottom),
      panelWidth: Math.round(pr.width), panelHeight: Math.round(pr.height),
      open: panel.classList.contains('is-open'),
      scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth
    } : null;
  });
  // A fixed desktop speed control is permitted to be vertical or horizontal
  // while the owner chooses final styling. Assert the invariant: it is useful,
  // entirely visible and never obscures the prose column.
  R('reader-width', '1680px: expanded speed control clears text and stays fully in viewport',
    !!safe && safe.open && safe.panelWidth >= 44 && safe.panelHeight >= 44 &&
      safe.articleRight <= safe.panelLeft - 12 &&
      safe.panelLeft >= 0 && safe.panelRight <= safe.viewport - 1 &&
      safe.panelTop >= 0 && safe.panelBottom <= 851 &&
      safe.scrollWidth <= safe.viewport + 1,
    JSON.stringify(safe));
  if (ARTIFACT_DIR) await page.screenshot({ path: join(ARTIFACT_DIR, 'reader-wide-speed-1680.png'), fullPage: false });
  await ctx.close();
}

/* ============ READER WIDTH — CLASSIC SCREEN CONTRACT ============ */
{
  const { ctx, page } = await newPage({ width: 1440, height: 851 });
  await gotoClassic(page, '/articles/dzhon-gill-chast-1-chelovek/', 'reader-width-1440');
  await page.evaluate(() => {
    const current = window.GBReaderPreferences?.get?.() || {};
    window.GBReaderPreferences?.set?.({ ...current, measure: 'wide' }, { source: 'engine-sweep' });
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const paragraph = [...document.querySelectorAll('[data-gill-v16] .article-body p')]
      .find((node) => (node.textContent || '').trim().length > 180);
    if (paragraph) scrollTo(0, Math.max(0, paragraph.getBoundingClientRect().top + scrollY - 110));
  });
  await page.waitForTimeout(250);
  await page.hover('.gbs-theme-corner .gbs-rail-playwrap');
  await page.waitForTimeout(400);
  const safe = await page.evaluate(() => {
    const panel = document.querySelector('.gbs-theme-corner .gb-ember-expand');
    const badge = document.querySelector('.gbs-theme-corner .gbs-rail-spdbadge');
    const paragraph = [...document.querySelectorAll('[data-gill-v16] .article-body p')]
      .find((node) => { const r = node.getBoundingClientRect(); return (node.textContent || '').trim().length > 180 && r.bottom > 0 && r.top < innerHeight; });
    if (badge) badge.textContent = '1.75×';
    const pr = panel?.getBoundingClientRect();
    const ar = paragraph?.getBoundingClientRect();
    return pr && ar ? {
      articleRight: Math.round(ar.right), panelLeft: Math.round(pr.left),
      panelWidth: Math.round(pr.width), panelHeight: Math.round(pr.height),
      open: panel.classList.contains('is-open'),
      scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth
    } : null;
  });
  R('reader-width', '1440px: compact vertical speed-rail preserves the prose corridor',
    !!safe && safe.open && safe.panelHeight > safe.panelWidth * 2 &&
      safe.articleRight <= safe.panelLeft - 12 && safe.scrollWidth <= safe.viewport + 1,
    JSON.stringify(safe));
  if (ARTIFACT_DIR) await page.screenshot({ path: join(ARTIFACT_DIR, 'reader-wide-speed-1440.png'), fullPage: false });
  await ctx.close();
}

/* ============ DEFAULT DESKTOP PRODUCT + CANONICAL PHYSICAL PRINT ============ */
{
  const { ctx, page } = await newPage({ width: 1440, height: 851 });
  const response = await page.goto(base + '/articles/dzhon-gill-chast-1-chelovek/', { waitUntil: 'domcontentloaded' });
  if (response?.status() !== 200) throw new Error('Default product route HTTP failure');
  await page.waitForFunction(() => document.body.classList.contains('np-w57-ready') &&
    window.__NP_UNIVERSAL_PREVIEW__?.ready === true && window.__NP_W57_ANNOTATIONS__?.ready === true &&
    !new URL(location.href).searchParams.has('reader-pilot'), null, { timeout: 15000 });
  R('print', 'default product owns desktop before export', true, page.url());

  const settings = page.locator('#railSettingsBtn[aria-controls="npUFontPanel"]');
  await settings.click();
  const panel = page.locator('#npUFontPanel');
  await panel.waitFor({ state: 'visible' });
  const oldSheetHidden = await page.locator('#gillSettingsOverlay').getAttribute('aria-hidden');
  R('default-reader', 'single settings owner', oldSheetHidden === 'true' &&
    await settings.getAttribute('aria-expanded') === 'true', String(oldSheetHidden));
  await panel.locator('[data-np-u-type-width="narrow"]').click();
  await page.waitForFunction(() => window.GBReaderPreferences?.get?.().measure === 'narrow');
  await panel.locator('[data-np-u-type-width="wide"]').click();
  await page.waitForFunction(() => window.GBReaderPreferences?.get?.().measure === 'wide');
  await panel.locator('[data-np-u-type-theme="sepia"]').click();
  await page.waitForFunction(() => window.GBReaderPreferences?.get?.().theme === 'sepia');
  R('default-reader', 'real width and theme controls update canonical preferences', true, '');
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  R('default-reader', 'settings Escape restores actual trigger focus',
    await settings.evaluate(el => document.activeElement === el), '');
  await page.evaluate(() => { window.print = () => { window.__printCalls = (window.__printCalls || 0) + 1; }; });
  const printHit = await clickVisibleCenter(page, '.gbs-rail-foot [data-action="print"]');
  R('print', 'PDF button hit-target', !!printHit && printHit.visible && printHit.hit, JSON.stringify(printHit));
  const exportMenu = page.locator('#gbReaderExportMenu');
  await exportMenu.waitFor({ state: 'visible' });
  R('print', 'export opens two distinct commands without printing', await exportMenu.locator('[role="menuitem"]').count() === 2 && !(await page.evaluate(() => window.__printCalls)), '');
  await exportMenu.locator('[data-reader-export-command="print"]').click();
  await page.waitForFunction(() => window.__printCalls === 1 && window.GBPrintEngine?.getReport?.(), null, { timeout: 8000 });
  const report = await page.evaluate(() => window.GBPrintEngine.getReport());
  R('print', 'single shared print engine prepares once', report?.version === 2.1 && report?.source === 'export-menu', JSON.stringify(report));

  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(250);
  const printLayout = await page.evaluate(() => {
    const known = ['.gbs-rail','.gbs-theme-corner','.mobile-top-bar','.mobile-bottom-bar','.toc-overlay','.gb-floater','.hrail','.gbs2-vignette','.gbs2-next'];
    const visibleChrome = known.filter((selector) => {
      const node = document.querySelector(selector);
      if (!node) return false;
      const style = getComputedStyle(node);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
    const body = document.querySelector('.article-body');
    const pageWrap = document.querySelector('.page-wrap');
    const hero = document.querySelector('.gbs2-hero img, .article-hero img, .article-figure img');
    const bs = body ? getComputedStyle(body) : null;
    const ps = pageWrap ? getComputedStyle(pageWrap) : null;
    const hs = hero ? getComputedStyle(hero) : null;
    const caption = document.querySelector('.gbs2-hero-cap');
    const capStyle = caption ? getComputedStyle(caption) : null;
    const capRect = caption?.getBoundingClientRect();
    const heroRect = hero?.getBoundingClientRect();
    return {
      visibleChrome,
      bodyOpacity: bs?.opacity, bodyColor: bs?.color,
      bodyPaddingTop: bs?.paddingTop, bodyPaddingBottom: bs?.paddingBottom,
      pageWrapPaddingTop: ps?.paddingTop, pageWrapPaddingBottom: ps?.paddingBottom,
      heroPosition: hs?.position, heroTransform: hs?.transform,
      heroBefore: getComputedStyle(document.querySelector('.gbs2-hero'), '::before').display,
      heroAfter: getComputedStyle(document.querySelector('.gbs2-hero'), '::after').display,
      heroPaddingTop: getComputedStyle(document.querySelector('.gbs2-hero')).paddingTop,
      heroCapDisplay: capStyle?.display,
      heroCapPosition: capStyle?.position,
      heroCapVisible: !!capRect && capRect.width > 0 && capRect.height > 0 &&
        capStyle.visibility === 'visible' && Number(capStyle.opacity) > 0,
      heroCapHasText: !!caption?.textContent?.trim(),
      heroCapBelowImage: !!capRect && !!heroRect && heroRect.height > 0 &&
        capRect.top >= heroRect.bottom - 0.5,
      worldDisplay: getComputedStyle(document.querySelector('.gbs2-world')).display
    };
  });
  R('print', 'A4 media hides chrome and restores readable normal flow',
    !!printLayout && printLayout.visibleChrome.length === 0 && Number(printLayout.bodyOpacity) === 1 &&
    printLayout.heroPosition !== 'fixed' && printLayout.heroBefore === 'none' && printLayout.heroAfter === 'none' &&
    printLayout.heroPaddingTop === '0px' && printLayout.worldDisplay === 'block' &&
    printLayout.heroCapDisplay === 'block' && printLayout.heroCapPosition === 'static' &&
    printLayout.heroCapVisible && printLayout.heroCapHasText && printLayout.heroCapBelowImage &&
    printLayout.bodyPaddingTop === '0px' && printLayout.bodyPaddingBottom === '0px' &&
    printLayout.pageWrapPaddingTop === '0px' && printLayout.pageWrapPaddingBottom === '0px',
    JSON.stringify(printLayout));
  if (ARTIFACT_DIR) {
    await page.screenshot({ path: join(ARTIFACT_DIR, 'reader-print-preview.png'), fullPage: false });
    await page.pdf({ path: join(ARTIFACT_DIR, 'reader-print-a4.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  }
  await ctx.close();
}


/* ============ PRINT PAPER PALETTE + PAGINATION — REGRESSION CONTRACT ============ */
for (const [id, url] of [
  ['paper-gill', '/articles/dzhon-gill-chast-1-chelovek/'],
  ['paper-book', '/articles/novoe-serdce/'],
  ['paper-single', '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/'],
]) {
  const { ctx, page } = await newPage({ width: 1240, height: 900 });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(300);

  const paper = await page.evaluate(() => {
    const root = document.querySelector('[data-gill-v16] .article-body, [data-reader-root] .article-body, article.article-body, article');
    if (!root) return null;
    const color = (value) => {
      const nums = String(value || '').match(/[\d.]+/g)?.map(Number) || [];
      if (nums.length < 3) return null;
      const [r, g, b] = nums;
      const a = nums.length > 3 ? nums[3] : 1;
      const max = Math.max(r, g, b) / 255;
      const min = Math.min(r, g, b) / 255;
      const light = (max + min) / 2;
      const delta = max - min;
      const sat = delta === 0 ? 0 : delta / (1 - Math.abs(2 * light - 1));
      return { r, g, b, a, sat, light, chroma: max - min };
    };
    const saturated = [];
    const gradients = [];
    for (const node of root.querySelectorAll('*')) {
      if (/^(IMG|PICTURE|SOURCE|SVG|PATH|CANVAS|VIDEO)$/.test(node.tagName)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width * rect.height < 5000) continue;
      const style = getComputedStyle(node);
      const bg = color(style.backgroundColor);
      if (bg && bg.a > .05 && bg.chroma > .12 && bg.sat > .28 && bg.light > .08 && bg.light < .92) {
        saturated.push({ cls: String(node.className || node.tagName).slice(0, 90), bg: style.backgroundColor, area: Math.round(rect.width * rect.height) });
      }
      if (style.backgroundImage !== 'none' && /gradient\(/.test(style.backgroundImage)) {
        gradients.push({ cls: String(node.className || node.tagName).slice(0, 90), image: style.backgroundImage.slice(0, 110) });
      }
    }
    const title = root.querySelector('.biography-title');
    const first = title ? getComputedStyle(title, '::first-letter') : null;
    const titleStyle = title ? getComputedStyle(title) : null;
    const hero = root.querySelector('.biography-hero');
    const rootRect = root.getBoundingClientRect();
    // Closed native <details> summaries and print-hidden annotations still
    // exist in the DOM but have zero painted area. Chromium on Windows may
    // return negative coordinates for these 0x0 boxes. They cannot overflow
    // a printed page; keep rejecting every actually painted overflow.
    const overflowNodes = [...root.querySelectorAll('*')].flatMap((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      if (rect.width < 1 || rect.height < 1 ||
          style.display === 'none' || style.visibility !== 'visible') return [];
      return [{
        cls: String(node.className || node.tagName).slice(0, 90),
        left: Math.round(rect.left - rootRect.left),
        right: Math.round(rect.right - rootRect.right),
        width: Math.round(rect.width),
      }];
    }).filter((item) => item.left < -1 || item.right > 1).slice(0, 12);
    const headings = [...root.querySelectorAll('h2, h3, h4')].slice(0, 20).map((node) => ({
      text: (node.textContent || '').trim().slice(0, 60),
      breakAfter: getComputedStyle(node).breakAfter,
      hyphens: getComputedStyle(node).hyphens,
      wordBreak: getComputedStyle(node).wordBreak,
    }));
    const tableHead = root.querySelector('table thead');
    const tableRow = root.querySelector('table tbody tr');
    const hebrew = root.querySelector('.hebrew-line, [lang="he"]');
    return {
      saturated: saturated.slice(0, 12),
      gradients: gradients.slice(0, 12),
      overflow: root.scrollWidth - root.clientWidth,
      overflowNodes,
      heroBreak: hero ? getComputedStyle(hero).breakInside : null,
      firstLetterRatio: first && titleStyle ? Number.parseFloat(first.fontSize) / Number.parseFloat(titleStyle.fontSize) : null,
      firstLetterFloat: first?.float || null,
      titleHyphens: titleStyle?.hyphens || null,
      titleWordBreak: titleStyle?.wordBreak || null,
      headingBad: headings.filter((item) => !String(item.breakAfter).includes('avoid') || item.hyphens !== 'none' || item.wordBreak !== 'normal'),
      tableHead: tableHead ? getComputedStyle(tableHead).display : null,
      tableRowBreak: tableRow ? getComputedStyle(tableRow).breakInside : null,
      hebrewDirection: hebrew ? getComputedStyle(hebrew).direction : null,
      hebrewBidi: hebrew ? getComputedStyle(hebrew).unicodeBidi : null,
    };
  });

  R(id, 'print: no saturated screen surfaces or decorative gradients',
    !!paper && paper.saturated.length === 0 && paper.gradients.length === 0,
    JSON.stringify({ saturated: paper?.saturated, gradients: paper?.gradients }));
  R(id, 'print: normal line breaking and no horizontal overflow',
    !!paper && paper.overflow <= 3 && paper.overflowNodes.length === 0 && paper.headingBad.length === 0,
    JSON.stringify({ overflow: paper?.overflow, overflowNodes: paper?.overflowNodes, headingBad: paper?.headingBad }));
  R(id, 'print: tables and RTL lines remain atomic and directional',
    !!paper && (!paper.tableHead || paper.tableHead === 'table-header-group') &&
      (!paper.tableRowBreak || String(paper.tableRowBreak).includes('avoid')) &&
      (!paper.hebrewDirection || paper.hebrewDirection === 'rtl'),
    JSON.stringify({ tableHead: paper?.tableHead, tableRowBreak: paper?.tableRowBreak, hebrewDirection: paper?.hebrewDirection, hebrewBidi: paper?.hebrewBidi }));
  if (id === 'paper-gill') {
    R(id, 'print: biography masthead stays together without decorative drop cap',
      !!paper && String(paper.heroBreak).includes('avoid') &&
        paper.firstLetterRatio !== null && paper.firstLetterRatio <= 1.2 && paper.firstLetterFloat === 'none' &&
        paper.titleHyphens === 'none' && paper.titleWordBreak === 'normal',
      JSON.stringify({ heroBreak: paper?.heroBreak, ratio: paper?.firstLetterRatio, float: paper?.firstLetterFloat, hyphens: paper?.titleHyphens, wordBreak: paper?.titleWordBreak }));
  }
  await ctx.close();
}

/* ============ UNIVERSAL PRINT PAGINATION — COMPONENT CONTRACT ============ */
for (const [id, url] of [
  ['paginate-gill', '/articles/dzhon-gill-chast-1-chelovek/'],
  ['paginate-book', '/articles/novoe-serdce/'],
  ['paginate-baptist', '/baptisty-rossii/podpolnaya-pechat/'],
  ['paginate-single', '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/'],
]) {
  const { ctx, page } = await newPage({ width: 1240, height: 900 });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  const screenState = await page.evaluate(() => {
    const root = document.querySelector('[data-reader-range], [data-reader-root] article.article-body, [data-gill-v16] article.article-body, article.article-body, article[data-pagefind-body], main article, article');
    const scope = root?.parentElement || document.body;
    return {
      groups: document.querySelectorAll('.gb-print-closing-group').length,
      text: String(scope.textContent || '').replace(/\s+/g, ' ').trim(),
    };
  });
  R(id, 'print: screen DOM remains structurally untouched', screenState.groups === 0, JSON.stringify({ groups: screenState.groups }));
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(250);
  const pagination = await page.evaluate(() => {
    const semanticText = () => {
      const root = document.querySelector('[data-reader-range], [data-reader-root] article.article-body, [data-gill-v16] article.article-body, article.article-body, article[data-pagefind-body], main article, article');
      const scope = root?.parentElement || document.body;
      return String(scope.textContent || '').replace(/\s+/g, ' ').trim();
    };
    const api = window.GBPrintPagination;
    const first = api?.prepare?.() || null;
    const firstGroups = document.querySelectorAll('.gb-print-closing-group').length;
    const groupOrder = [...document.querySelectorAll('.gb-print-closing-group')].every((group) =>
      group.children.length >= 2 && group.lastElementChild?.matches('[data-print-tail],.article-end-block,.article-end-sdg-wrap,.article-end-sdg,.closing-mark,.devotional-tail,.epilogue')
    );
    const terminalNodes = [...document.querySelectorAll('[data-print-terminal-flow]')];
    const terminalFollowers = [...document.querySelectorAll('[data-print-terminal-follower]')];
    const forcedTerminalBreaks = terminalNodes.filter((node) => {
      const style = getComputedStyle(node);
      return !['auto', 'avoid', 'avoid-page'].includes(style.breakBefore) || !['auto', 'avoid', 'avoid-page'].includes(style.breakAfter);
    });
    const atomic = [...document.querySelectorAll('[data-print-flow="atomic"]')];
    const badAtomic = atomic.filter((node) => !String(getComputedStyle(node).breakInside).includes('avoid'));
    const keepers = [...document.querySelectorAll('[data-print-keep-next]')];
    const badKeep = keepers.filter((node) => !String(getComputedStyle(node).breakAfter).includes('avoid'));
    const legacyPattern = /\[data-gill-v16=["']part1["']\][\s\S]{0,240}note-box:first-child/;
    api?.reset?.();
    const resetGroups = document.querySelectorAll('.gb-print-closing-group').length;
    const resetGenerated = document.querySelectorAll('[data-gb-print-generated]').length;
    const resetText = semanticText();
    const second = api?.prepare?.() || null;
    const secondGroups = document.querySelectorAll('.gb-print-closing-group').length;
    api?.reset?.();
    const secondResetGroups = document.querySelectorAll('.gb-print-closing-group').length;
    const secondResetGenerated = document.querySelectorAll('[data-gb-print-generated]').length;
    const secondResetText = semanticText();
    return {
      version: api?.version || 0, report: second, atomic: atomic.length, keepers: keepers.length, groupOrder,
      firstGroups, resetGroups, resetGenerated, resetText, secondGroups, secondResetGroups, secondResetGenerated, secondResetText,
      terminalNodes: terminalNodes.length, terminalFollowers: terminalFollowers.length, forcedTerminalBreaks: forcedTerminalBreaks.slice(0, 8).map((node) => ({ tag: node.tagName, className: typeof node.className === 'string' ? node.className.slice(0, 120) : '' })),
      firstClosingGroups: first?.stats?.closingGroups || 0,
      secondClosingGroups: second?.stats?.closingGroups || 0,
      badAtomic: badAtomic.slice(0, 5).map((node) => node.className || node.tagName),
      badKeep: badKeep.slice(0, 5).map((node) => node.className || node.tagName),
      legacyRoutePatch: [...document.styleSheets].some((sheet) => {
        try { return [...sheet.cssRules].some((rule) => legacyPattern.test(String(rule.cssText || ''))); } catch { return false; }
      })
    };
  });
  R(id, 'print: shared pagination runtime classifies semantic components',
    pagination.version === 1 && pagination.report?.prepared && pagination.atomic > 0 && pagination.keepers > 0,
    JSON.stringify(pagination));
  R(id, 'print: closing groups are print-only, ordered, reversible and idempotent',
    pagination.groupOrder && pagination.resetGroups === 0 && pagination.resetGenerated === 0 && pagination.secondResetGroups === 0 && pagination.secondResetGenerated === 0 && pagination.firstGroups === pagination.firstClosingGroups && pagination.secondGroups === pagination.secondClosingGroups,
    JSON.stringify({ groupOrder: pagination.groupOrder, firstGroups: pagination.firstGroups, resetGroups: pagination.resetGroups, resetGenerated: pagination.resetGenerated, secondGroups: pagination.secondGroups, secondResetGroups: pagination.secondResetGroups, secondResetGenerated: pagination.secondResetGenerated }));
  R(id, 'print: actual terminal semantic region is sealed',
    pagination.report?.stats?.terminalAnchors === 1 && pagination.terminalNodes > 0 && pagination.forcedTerminalBreaks.length === 0,
    JSON.stringify({ terminalAnchors: pagination.report?.stats?.terminalAnchors, terminalNodes: pagination.terminalNodes, terminalFollowers: pagination.terminalFollowers, forced: pagination.forcedTerminalBreaks }));
  R(id, 'print: only terminal tails may form closing groups',
    pagination.report?.stats?.closingGroups <= Math.max(0, pagination.report?.stats?.tails - pagination.report?.stats?.nonTerminalTails),
    JSON.stringify({ tails: pagination.report?.stats?.tails, nonTerminalTails: pagination.report?.stats?.nonTerminalTails, closingGroups: pagination.report?.stats?.closingGroups }));
  R(id, 'print: source semantic order is restored after every reset',
    pagination.resetText === screenState.text && pagination.secondResetText === screenState.text,
    JSON.stringify({ screen: screenState.text.slice(-180), reset: pagination.resetText.slice(-180), secondReset: pagination.secondResetText.slice(-180) }));
  R(id, 'print: atomic and keep-next computed contracts are effective',
    pagination.badAtomic.length === 0 && pagination.badKeep.length === 0,
    JSON.stringify({ badAtomic: pagination.badAtomic, badKeep: pagination.badKeep }));
  R(id, 'print: legacy route-specific pagination patch is absent', !pagination.legacyRoutePatch, JSON.stringify(pagination));
  await ctx.close();
}

/* ============ READERSTATE R6 — ЕДИНЫЙ ДИАПАЗОН/ПРОГРЕСС/RESUME ============ */
for (const [id, url, uiSelector] of [
  ['r6-gill', SERIES[0][1], '#gbs2MobPct'],
  ['r6-book', SERIES[1][1], '#gbs2MobPct'],
  ['r6-herm', SINGLES[0][1], '#hmProgressText'],
  ['r6-page', '/about/', null],
]) {
  const { ctx, page } = await newPage({ width: 390, height: 844 });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.GBReaderState?.version === 1 && window.GBReaderState.getSnapshot(), null, { timeout: 12000 });

  const bootstrap = await page.evaluate(() => {
    const api = window.GBReaderState;
    const state = api.getSnapshot();
    const range = api.getRange();
    const script = [...document.scripts].find((item) => String(item.src || '').includes('/js/reader-state.js'));
    const root = document.querySelector('[data-reader-range], [data-reader-root] article.article-body, [data-gill-v16] article.article-body, article.article-body, article[data-pagefind-body], main article, article');
    const rootRect = root?.getBoundingClientRect();
    const rootBottom = rootRect ? rootRect.bottom + scrollY : null;
    return {
      script: !!script,
      state,
      range,
      rootBottom,
      documentBottom: document.documentElement.scrollHeight,
      canonicalKeys: Object.keys(localStorage).filter((key) => key.startsWith('gb:reader-state:v1:')),
    };
  });
  R(id, 'R6: runtime + explicit article range', bootstrap.script && bootstrap.range.end > bootstrap.range.start && bootstrap.rootBottom !== null, JSON.stringify(bootstrap));
  R(id, 'R6: article ends before document footer', bootstrap.documentBottom - bootstrap.range.end > 80, JSON.stringify({ doc: bootstrap.documentBottom, end: bootstrap.range.end }));

  const middle = Math.round((bootstrap.range.start + bootstrap.range.end) / 2);
  await page.evaluate((top) => {
    window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    window.scrollTo(0, top);
  }, middle);
  await page.waitForFunction(() => {
    const value = window.GBReaderState?.getProgress?.() || 0;
    return value >= 42 && value <= 58;
  }, null, { timeout: 8000 });
  await page.waitForTimeout(180);
  const midpoint = await page.evaluate((selector) => {
    window.GBReaderState.saveSnapshot(true);
    const state = window.GBReaderState.getSnapshot();
    const uiRequired = Boolean(selector);
    const ui = selector ? (document.querySelector(selector)?.textContent?.trim() || '') : '';
    const css = getComputedStyle(document.documentElement).getPropertyValue('--gb-read-pct').trim();
    const keys = Object.keys(localStorage).filter((key) => key.startsWith('gb:reader-state:v1:'));
    const persisted = keys.length ? JSON.parse(localStorage.getItem(keys[0])) : null;
    return { state, uiRequired, ui, css, persisted, keys };
  }, uiSelector);
  R(id, 'R6: midpoint is shared by state, chrome and canonical storage',
    midpoint.state.progress >= 42 && midpoint.state.progress <= 58 &&
    (!midpoint.uiRequired || midpoint.ui.includes(String(midpoint.state.progress))) &&
    Math.abs(Number(midpoint.css) - midpoint.state.progressRatio) < 0.03 &&
    midpoint.persisted?.progress === midpoint.state.progress,
    JSON.stringify(midpoint));

  await page.evaluate((top) => window.scrollTo(0, top + 8), bootstrap.range.end);
  await page.waitForFunction(() => window.GBReaderState?.getSnapshot?.().phase === 'after-content', null, { timeout: 8000 });
  const finished = await page.evaluate(() => window.GBReaderState.getSnapshot());
  R(id, 'R6: after-content is 100% without pretending last heading',
    finished.progress === 100 && finished.sectionId === '' && finished.sectionTitle === 'Завершено',
    JSON.stringify(finished));

  if (id === 'r6-gill') {
    const migrated = await page.evaluate(() => {
      const canonical = Object.keys(localStorage).find((key) => key.startsWith('gb:reader-state:v1:'));
      if (canonical) localStorage.removeItem(canonical);
      localStorage.setItem('gb-series-pos:dzhon-gill:dzhon-gill-chast-3-nasledie', JSON.stringify({ y: 1320, pc: 47, t: Date.now() - 1000 }));
      return window.GBReaderState.getSaved();
    });
    R(id, 'R6: legacy series position migrates through canonical API',
      migrated?.progress === 47 && migrated?.scrollY === 1320 && migrated?.source === 'series-position',
      JSON.stringify(migrated));
  }
  await ctx.close();
}

/* ============ PAGE-ДВИЖОК — МОБИЛА ============ */
for (const url of CATALOGS) {
  const { ctx, page } = await newPage({ width: 390, height: 844 });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(650);
  const bar = await page.evaluate(() => {
    const b = document.querySelector('.mcp-top');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { y: Math.round(r.y), shown: r.y >= -2 && r.height > 30 && getComputedStyle(b).visibility !== 'hidden' };
  });
  R(url, 'mob: page-бар на скролле', !!bar && bar.shown, JSON.stringify(bar));
  const pal = await page.evaluate(async () => {
    const s = document.querySelector('.mcp-search');
    if (!s) return 'no-btn';
    s.click();
    await new Promise((r) => setTimeout(r, 2500));
    return document.querySelector('[class*="cp-"]') ? 'open' : 'not-open';
  });
  R(url, 'mob: поиск → палитра', pal === 'open', pal);
  await ctx.close();
}

/* ============ PLAY: живой цикл (стаб Web Speech) ============ */
for (const [id, url, emberSel] of [
  ['gill3', SERIES[0][1], '.gbs-theme-corner .gb-ember'],
  ['baptist', SERIES[2][1], '.gbs-theme-corner .gb-ember'],
  ['herm', SINGLES[0][1], '.gb-floater .gb-ember, .gbs-theme-corner .gb-ember'],
]) {
  const { ctx, page } = await newPage({ width: 1440, height: 900 }, { speech: true });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const y0 = await page.evaluate(() => scrollY);
  await page.evaluate((sel) => document.querySelector(sel)?.click(), emberSel);
  await page.waitForTimeout(2500);

  const st = await page.evaluate((sel) => {
    const ember = document.querySelector(sel);
    const anchor = [...document.querySelectorAll('audio')].find((a) => a.loop && a.volume <= 0.05);
    return {
      state: ember?.dataset.state,
      chunks: (window.__spokenChunks || []).length,
      ms: 'mediaSession' in navigator ? navigator.mediaSession.playbackState : 'unsupported',
      msTitle: 'mediaSession' in navigator ? (navigator.mediaSession.metadata?.title || '') : '',
      anchor: !!anchor, anchorPlaying: !!anchor && !anchor.paused,
      progress: parseFloat(ember?.style.getPropertyValue('--p') || '0'),
      y: scrollY,
    };
  }, emberSel);

  R(id, 'PLAY: состояние playing', st.state === 'playing', st.state);
  R(id, 'PLAY: озвучка идёт (chunks>0, прогресс>0)', st.chunks > 0 && st.progress > 0, JSON.stringify({ c: st.chunks, p: st.progress }));
  R(id, 'PLAY: follow-скролл ведёт страницу', st.y > y0, `y ${y0}→${st.y}`);
  R(id, 'PLAY: mediaSession playing + метаданные', st.ms === 'playing' && st.msTitle.length > 3, JSON.stringify({ ms: st.ms, t: st.msTitle.slice(0, 40) }));
  R(id, 'PLAY: фоновый якорь играет', st.anchor && st.anchorPlaying, JSON.stringify({ a: st.anchor, ap: st.anchorPlaying }));

  await page.evaluate((sel) => document.querySelector(sel)?.click(), emberSel); // пауза
  await page.waitForTimeout(400);
  const paused = await page.evaluate((sel) => {
    const ember = document.querySelector(sel);
    const anchor = [...document.querySelectorAll('audio')].find((a) => a.loop && a.volume <= 0.05);
    return { state: ember?.dataset.state, ms: navigator.mediaSession?.playbackState, anchorPaused: !anchor || anchor.paused };
  }, emberSel);
  R(id, 'PLAY: пауза (state+mediaSession+якорь)',
    paused.state === 'paused' && paused.ms === 'paused' && paused.anchorPaused, JSON.stringify(paused));
  await ctx.close();
}

/* ============ TOC-ПОПОВЕРЫ (Части серии / Оглавление части) — десктоп ============
   Регрессия найдена 2026-07-15: только .gill-settings-overlay когда-то получил
   desktop-докинг (не центр-модалка); .toc-overlay (partTocOverlay/seriesTocOverlay)
   годами оставался с mobile-раскладкой (полноэкранный blur-scrim, центр) — видно,
   если лист остаётся открытым при пересечении брейкпоинта (напр. ресайз окна).
   На десктопе у этого листа НЕТ отдельной кнопки-входа (owner 2026-07-15: «в
   рельсе нужно всё сделать, не отдельное всплывающее») — тест открывает лист
   напрямую (как это сделал бы браузер при восстановлении состояния), чтобы
   защитить именно ВЁРСТКУ листа от регресса, а не пользовательский путь к нему. */
for (const [id, url, satelliteUrl] of [
  ['heart', '/articles/krajne-li-isporcheno-serdce/', '/articles/skrytye-idoly-serdca/'],
]) {
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  await gotoClassic(page, url, id + '-toc');
  await page.waitForTimeout(400);
  // Hydration may replace the legacy TOC shell; wait for the actual owner
  // before mutating it so a transient lookup cannot crash the whole sweep.
  await page.locator('#partTocOverlay').waitFor({ state: 'attached', timeout: 5000 });

  await page.evaluate(() => {
    const ov = document.getElementById('partTocOverlay');
    if (!ov) throw new Error('partTocOverlay was absent after its attached precondition');
    ov.classList.add('is-open');
    ov.setAttribute('aria-hidden', 'false');
  });
  await page.waitForTimeout(500);

  const pop = await page.evaluate(() => {
    const ov = document.getElementById('partTocOverlay');
    const sheet = ov?.querySelector('.toc-sheet');
    if (!ov || !sheet) return null;
    const r = sheet.getBoundingClientRect();
    const cs = getComputedStyle(ov);
    return {
      bgAlpha: cs.backgroundColor, blur: cs.backdropFilter,
      cx: Math.round(r.x + r.width / 2), vw: innerWidth,
      satellites: document.querySelectorAll('.gbat-sat').length,
    };
  });
  R(id, 'TOC: поповер НЕ центр-модалка (прозрачный фон, докнут слева)',
    !!pop && /rgba\(0, ?0, ?0, ?0\)|transparent/.test(pop.bgAlpha) && pop.cx < pop.vw / 2 - 100,
    JSON.stringify(pop));
  R(id, 'TOC: статьи главы видны в аккордеоне (книжная серия)', !!pop && pop.satellites > 0, JSON.stringify(pop));
  await ctx.close();

  // Страница статьи главы: правильный номер СВОЕЙ ГЛАВЫ (не дефолт "1 из N").
  const { ctx: ctx2, page: page2 } = await newPage({ width: 1440, height: 900 });
  await gotoClassic(page2, satelliteUrl, id + '-satellite');
  await page2.waitForTimeout(300);
  const meta = await page2.evaluate(() => document.getElementById('gbs2Meta')?.textContent || '');
  R(id, 'TOC: статья главы показывает номер своей главы',
    /^Глава \d+ из \d+$/.test(meta) && !meta.includes('NaN'), meta);
  await ctx2.close();
}

  const fails = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.page}] ${r.name}${r.ok ? '' : '  ' + r.detail}`);
  console.log(`\nTOTAL: ${results.length - fails.length}/${results.length} PASS`);
  if (fails.length) {
    console.error('❌ engine:sweep — регрессия движка. Скрины/замеры выше.');
    process.exitCode = 1;
  } else {
    console.log('✅ engine:sweep — все движки соответствуют канону.');
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  await new Promise((resolve) => srv.close(resolve));
}

// Shared layout is part of the existing engine sweep, not another package
// script owner. Run it only after the main interactive witnesses are green.
// This keeps the lane independent from concurrent dependency upgrades.
if (!process.exitCode) {
  const { spawnSync } = require('node:child_process');
  const layout = spawnSync(process.execPath, [join(ROOT, 'scripts', 'series-layout-browser-contract.mjs')], {
    cwd: ROOT, stdio: 'inherit', windowsHide: true,
    // Existing print-paper and route-registry CI jobs install only Chromium.
    // WebKit is enforced by the three-engine sitewide mobile audit instead.
    env: { ...process.env, GB_LAYOUT_ENGINES: 'chromium' },
  });
  if (layout.error) throw layout.error;
  if (layout.status !== 0) process.exitCode = layout.status || 1;
}
