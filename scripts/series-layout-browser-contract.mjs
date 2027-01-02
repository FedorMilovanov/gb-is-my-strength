#!/usr/bin/env node
/**
 * Shared responsive contract across every built series family and all book
 * landings. Run only after a production-like build. Does not rewrite source.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium, firefox, webkit } from 'playwright';
import readerDesktop from './lib/reader-desktop-contract.js';
const contract = readerDesktop.buildDesktopReaderContract();
const desktopRoutes = new Set(contract.routes);
const builtSeries = new Set();

// CSS relative colors serialize as color(srgb ... / alpha) in modern engines.
// Check both syntaxes so opacity regressions cannot hide behind serialization.
function computedColorAlpha(color) {
  const rgba = /^rgba\([^)]*,\s*([\d.]+)\s*\)$/i.exec(color);
  const modern = /^color\([^)]*\/\s*([\d.]+)\s*\)$/i.exec(color);
  return Number((rgba || modern)?.[1] ?? 1);
}

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
assert.ok(fs.existsSync(dist), 'Build dist first');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css',
  '.js': 'text/javascript', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.json': 'application/json',
};
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name);
    return e.isDirectory() ? walk(f) : e.name === 'index.html' ? [f] : [];
  });
}
function routeFor(file) {
  const rel = path.relative(dist, file).replaceAll('\\', '/');
  return '/' + rel.replace(/(?:^|\/)index\.html$/, '').replace(/^\/|\/$/g, '') + (rel === 'index.html' ? '' : '/');
}
const readerBySeries = new Map(), discoveredLandings = new Set();
const missingSemanticOwners = [];
let readerPages = 0;
for (const file of walk(dist)) {
  const html = fs.readFileSync(file, 'utf8'), route = routeFor(file);
  if (html.includes('data-reader-landing="book"')) discoveredLandings.add(route);
  if (!html.includes('data-reader-engine="series"')) continue;
  builtSeries.add(route);
  readerPages++;
  if (!html.includes('data-reader-engine="series"') ||
      !/data-reader-shape="(?:flat|book)"/.test(html)) missingSemanticOwners.push(route);
  const series = html.match(/<body[^>]*\bdata-gbs2-series="([^"]+)"/)?.[1];
  assert.ok(series, 'Missing series identity on ' + route);
  if (!readerBySeries.has(series)) readerBySeries.set(series, route);
}
assert.deepEqual([...builtSeries].sort(), [...contract.seriesRoutes].sort(), 'Built series must exactly match all registered Reader chapters');
assert.deepEqual(missingSemanticOwners, [], 'Every shared series reader needs semantic owner/shape');
assert.ok(readerBySeries.size && readerPages === builtSeries.size, 'Every chapter must be unique and identify its series');
// Existing public book landings remain mandatory fixtures. New landing routes
// join the same contract automatically through data-reader-landing="book".
const landingRoutes = [...new Set(['/hard-texts/', '/baptisty-rossii/', ...discoveredLandings])];
const routes = [
  ...[...readerBySeries].map(([series, route]) => ({ kind: 'reader', series, route })),
  ...landingRoutes.map((route) => ({ kind: 'landing', route })),
];
const gillPart2Route = '/articles/dzhon-gill-chast-2-uchenyi/';
if (!routes.some((item) => item.route === gillPart2Route)) {
  routes.push({ kind: 'reader', series: 'gill-part2', route: gillPart2Route });
}
const server = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const file = path.resolve(dist, '.' + (url.endsWith('/') ? url + 'index.html' : url));
    const rel = path.relative(dist, file);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end(); return;
    }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (error) { res.writeHead(500).end(String(error)); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
// Navigation is a graph, not a count. Each additional page must render the
// identical sequence of destinations, with exactly one current URL.
async function checkDirectory(browser, engine) {
  const overview = '/nagornaya/';
  const chapters = contract.seriesRoutes.filter(route => route.startsWith(overview)).sort();
  const related = ['/nagornaya/seriya/', '/nagornaya/nakhodki/', '/nagornaya/istochniki/'];
  assert.equal(chapters.length, 5);
  for (const width of [390, 1440, 2550]) {
    const page = await browser.newPage({ viewport:{ width, height:844 }, serviceWorkers:'block', reducedMotion:'reduce' });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    try {
      for (const route of [overview, ...related]) {
        const response = await page.goto(origin+route, {waitUntil:'domcontentloaded'});
        assert.equal(response.status(), 200, route);
        const rail = page.locator('[data-reader-directory="nagornaya"]');
        assert.equal(await rail.count(), 1, route);
        if (width < 1121) await rail.locator('#menuBtn').click();
        const links = rail.locator('#gbsRailMid a');
        await links.first().waitFor({state:'visible'});
        assert.deepEqual(await links.evaluateAll(xs=>xs.map(x=>x.pathname)), [overview,...chapters,...related], route);
        assert.equal(await rail.locator('[aria-current=page]').evaluate(x=>x.pathname),route);
        assert.equal(await page.locator('#npUResearch,#gbs2Ring,.nag-sidebar-controls').count(),0);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),route);
        if (route === '/nagornaya/seriya/' && width >= 1121) {
          await page.evaluate(() => document.fonts.ready);
          const layout = await page.evaluate(() => {
            const start = document.querySelector('[data-reader-directory] #mobileMenu').getBoundingClientRect().right;
            const main = document.querySelector('main#main-content').getBoundingClientRect();
            const available = document.documentElement.clientWidth - start;
            return { width: main.width, available, offset: main.x + main.width / 2 - start - available / 2 };
          });
          assert.ok(layout.width >= Math.min(720, layout.available * .8), JSON.stringify(layout));
          assert.ok(Math.abs(layout.offset) <= 3, JSON.stringify(layout));
        }
        if (route === overview) {
          await rail.locator('[data-directory-theme=sepia]').click();
          await rail.locator('#nagFontInc').click();
          await rail.locator('a[href="'+chapters[0]+'"]').click();
          await page.waitForURL(origin+chapters[0]);
          if (width >= 1121) await page.waitForSelector('#npW57Palette button',{state:'attached'});
          await page.locator('a[href="'+overview+'"]:visible').first().click();
          await page.waitForURL(origin+overview);
          await page.waitForFunction(()=>window.GBReaderPreferences?.get().theme==='sepia' &&
            window.GBReaderPreferences.get().fontScale===1.05);
        } else if (width < 1121) {
          await page.keyboard.press('Escape');
          await page.waitForFunction(()=>document.activeElement?.id==='menuBtn' &&
            document.activeElement.getAttribute('aria-expanded')==='false');
        }
      }
      assert.deepEqual(errors, [],engine+' directory '+width);
    } finally { await page.close(); }
  }
}

async function checkSlowChapter(browser) {
  const page = await browser.newPage({ viewport:{width:1440,height:910}, serviceWorkers:'block', reducedMotion:'reduce' });
  let delayed = false;
  try {
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if (url.origin!==origin) return r.abort();
      if (url.pathname.endsWith('/reader-desktop/reader_universal_preview.js')) {
        delayed=true;
        await new Promise(resolve=>setTimeout(resolve,1900));
      }
      await r.continue();
    });
    await page.addInitScript(()=>{
      window.headingFrames=[];
      const sample=()=>{
        const h=document.querySelector('main h1');
        if(h && getComputedStyle(h).visibility==='visible'){
          const {x,y,width}=h.getBoundingClientRect();
          window.headingFrames.push([x,y,width]);
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.goto(origin+'/nagornaya/chast-4/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready);
    await page.evaluate(()=>document.fonts.ready);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.ok(delayed);
    const frames=await page.evaluate(()=>window.headingFrames);
    assert.ok(frames.length>1);
    assert.ok(frames.every(frame=>frame.every((n,i)=>Math.abs(n-frames[0][i])<=1)), 'H1 shifted after first display');
    assert.equal(await page.locator('main .summary-card').count(),1);
    assert.equal(await page.locator('main .np-u-central-overview').count(),0);
    assert.equal(await page.locator('main .np-u-central-contents').count(),1);
  } finally { await page.close(); }
}

const drivers = { chromium, firefox, webkit };
const selectedEngines = (process.env.GB_LAYOUT_ENGINES || 'chromium,firefox,webkit').split(',').map((name) => name.trim());
assert.ok(selectedEngines.length > 0 && selectedEngines.every((name) => name in drivers),
  'GB_LAYOUT_ENGINES must list chromium, firefox and/or webkit');
let passed = 0, covers = 0, defaultCases = 0;
const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1120, 1121, 1199, 1200, 1280, 1359, 1360, 1440, 1600, 1920];
const failures = [];
try {
  for (const engine of selectedEngines) {
    const driver = drivers[engine];
    const localChromium = engine === 'chromium' && process.env.GB_CHROMIUM_EXECUTABLE_PATH;
    const browser = await driver.launch({
      headless: true,
      ...(localChromium ? {
        executablePath: process.env.GB_CHROMIUM_EXECUTABLE_PATH,
        args: ['--no-sandbox', '--no-zygote'],
      } : {}),
    });
    try {
      await checkDirectory(browser,engine);
      await checkSlowChapter(browser);
      for (const width of widths) {
        const context = await browser.newContext({
          viewport: { width, height: width <= 768 ? 844 : 900 }, isMobile: width <= 768,
          hasTouch: width <= 768, serviceWorkers: 'block', reducedMotion: 'reduce',
        });
        const page = await context.newPage();
        await page.route('**/*', (r) =>
          r.request().url().startsWith(origin) ? r.continue() : r.abort());
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        for (const candidate of routes) {
          try {
            const url = new URL(candidate.route, origin);
            if (candidate.kind === 'reader' && width >= 1121 && desktopRoutes.has(candidate.route)) {
              const defaultResponse = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 13000 });
              assert.equal(defaultResponse?.status(), 200, 'default reader HTTP status');
              await page.waitForFunction(() => document.body.classList.contains('np-w57-ready') &&
                window.__NP_UNIVERSAL_PREVIEW__?.ready && window.__NP_W57_ANNOTATIONS__?.ready,
                null, { timeout: 15000 });
              const owner = await page.evaluate(() => {
                const visible = el => !!el && el.getBoundingClientRect().width > 2 &&
                  el.getBoundingClientRect().height > 2 && getComputedStyle(el).visibility !== 'hidden';
                const study = document.querySelector('#npUResearch');
                const token = (el,key) => el && getComputedStyle(el).getPropertyValue(key).trim();
                const dark = document.documentElement.matches('.dark,[data-reader-theme=dark]');
                return {
                  accent:token(study,'--np-u-red'),
                  edition:token(document.body,dark?'--reader-edition-light':'--reader-edition-ink') ||
                    token(document.body,dark?'--rail-action':'--rail-surface'),
                  sepia:document.documentElement.dataset.readerTheme === 'sepia',
                  studyOwners:['npUResearch','npUFollowToggle','npUHistoryButton','npULibraryButton','npW57Palette']
                    .every(id=>document.querySelectorAll('#'+id).length===1),
                  inks:[...document.querySelectorAll('#npW57Palette button')].map(b=>b.dataset.color).sort(),
                  explicit: new URLSearchParams(location.search).has('reader-pilot'),
                  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                  rails: [...document.querySelectorAll('[data-gill-v16] .gbs-rail')].filter(visible)
                    .map(el => el.dataset.readerIntegratedRail),
                  outline: visible(document.querySelector('#npUOutline')),
                  top: visible(document.querySelector('.mobile-top-bar')),
                  bottom: visible(document.querySelector('.mobile-bottom-bar')),
                };
              });
              assert.equal(owner.explicit, false, 'default ARGON must not fall back');
              assert.ok(owner.overflow <= 2, 'default ARGON horizontal overflow');
              assert.deepEqual(owner.rails, width >= 1121 ? ['series'] : [],
                'one integrated W57 series rail only from the owner-approved 1121px desktop breakpoint');
              assert.equal(owner.outline, width < 1121,
                'the outline remains only below the owner-approved 1121px W57 desktop breakpoint');
               assert.equal(await page.locator('.np-u-narrow-series-actions').count(), 0,
                 'W57 must never create a second midrange action slot');
              assert.deepEqual([owner.top, owner.bottom], [false, false], 'no duplicate native mobile bars in desktop ARGON');
              assert.ok(owner.studyOwners,'one shared research panel, follow, history, library and palette');
              assert.deepEqual(owner.inks,['amber','blue','lime','rose','sage'],'all annotation colours');
              if (!owner.sepia && owner.edition) assert.equal(owner.accent, owner.edition, 'study accent follows edition');
              defaultCases++;
              // The established native breakpoint assertions below are a
              // separate Classic comparison, not an expectation of ARGON.
              url.searchParams.set('reader-pilot', '0');
            }
            const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 13000 });
            assert.equal(response?.status(), 200, 'HTTP status');
            await page.waitForTimeout(50);
            const state = await page.evaluate(() => {
              const visible = (el) => {
                if (!el) return false;
                const style = getComputedStyle(el), rect = el.getBoundingClientRect();
                return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 2 && rect.height > 2;
              };
              const rail = document.querySelector('[data-gill-v16] .gbs-rail, .gbs2-world:not([data-gill-v16]) .gbs2-rail');
              const art = document.querySelector('.gbs2-hero[data-reader-cover-fit="contain"]');
              const img = art?.querySelector('img'), style = img ? getComputedStyle(img) : null;
              return {
                argonRuntime: !!window.__NP_UNIVERSAL_PREVIEW__ || !!window.__NP_W57_ANNOTATIONS__,
                docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                railVisible: visible(rail),
                topVisible: visible(document.querySelector('.mobile-top-bar')),
                bottomVisible: visible(document.querySelector('.mobile-bottom-bar')),
                landingRail: !!document.querySelector('.gbs2-rail'),
                compactLandingHeader: visible(document.querySelector('.gbs2-mobile-head')),
                landingShape: document.body.dataset.readerShape,
                landingRole: document.body.dataset.readerLanding,
                media: style ? {
                  fit: style.objectFit, height: img.getBoundingClientRect().height,
                  frameHeight: art.getBoundingClientRect().height, transform: style.transform,
                } : null,
              };
            });
            assert.ok(state.docOverflow <= 2, 'horizontal overflow ' + state.docOverflow + 'px');
            const desktop = width >= 1360;
            if (candidate.kind === 'reader') {
              assert.equal(state.argonRuntime, false, 'native layout comparison must not contain ARGON');
              assert.equal(state.railVisible, desktop, 'shared series rail breakpoint');
              assert.equal(state.topVisible, !desktop, 'shared series top-bar breakpoint');
              assert.equal(state.bottomVisible, !desktop, 'shared series bottom-bar breakpoint');
              if (width <= 480) {
                // Shared series hit targets must not overlap Play or shrink the
                // choices into the narrow Learning slot at 320px. Real browser
                // geometry + a touchscreen gesture exercise each theme/series.
                await page.waitForFunction(() => {
                  const root = document.querySelector('[data-reader-mobile-speed][data-gill-mobile-bar]');
                  const badge = document.getElementById('mobSpdBadge');
                  const rail = document.getElementById('mobileSpeedrail');
                  return root?.dataset.readerSpeedBound === '1' && badge?.getAttribute('aria-controls') === rail?.id;
                }, null, { timeout: 8000 });
                const hit = await page.evaluate(() => {
                  const play = document.querySelector('.mobile-playwrap .gb-ember');
                  const badge = document.getElementById('mobSpdBadge');
                  const learning = document.querySelector('.reader-mobile-menu-trigger');
                  const r = (el) => el?.getBoundingClientRect();
                  const isHit = (el) => {
                    const rect = r(el);
                    if (!rect) return false;
                    const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
                    return at === el || el.contains(at);
                  };
                  const p = r(play), b = r(badge), l = r(learning);
                  const overlap = p && b ?
                    Math.max(0, Math.min(p.right, b.right) - Math.max(p.left, b.left)) *
                    Math.max(0, Math.min(p.bottom, b.bottom) - Math.max(p.top, b.top)) : -1;
                  return {
                    play: p ? { w: p.width, h: p.height, hit: isHit(play) } : null,
                    badge: b ? { w: b.width, h: b.height, hit: isHit(badge) } : null,
                    learning: l ? { w: l.width, h: l.height, hit: isHit(learning) } : null,
                    overlap,
                  };
                });
                assert.ok(hit.play && hit.badge && hit.learning, 'missing shared speed/Play/Learning controls');
                assert.ok(hit.play.w >= 43 && hit.play.h >= 43 && hit.play.hit, 'Play hit target lost');
                const rateMin = 43.5;
                assert.ok(hit.badge.w >= rateMin && hit.badge.h >= 43 && hit.badge.hit, 'speed hit target too small');
                assert.ok(hit.learning.w >= 43.5 && hit.learning.h >= 43.5, 'Learning/Help touch target is below 44px');
                if (candidate.route === gillPart2Route && width <= 430) {
                  const shelf = page.locator('.gill-series-shelf');
                  assert.equal(await shelf.count(), 1, 'Gill Part II must contain one canonical series shelf');
                  assert.ok(await shelf.isVisible(), 'Gill series shelf must be visible at every mobile width');
                  const shelfBox = await shelf.boundingBox();
                  assert.ok(shelfBox && shelfBox.y < 844 && shelfBox.y + shelfBox.height > 0,
                    'Gill series shelf must enter the initial 320–430px viewport');
                  const cards = shelf.locator('.shelf-track > .gill-card');
                  assert.equal(await cards.count(), 4, 'Gill shelf must retain all four authored parts');
                  assert.deepEqual(await cards.locator('.gill-card__title').allTextContents(),
                    ['Человек', 'Учёный', 'Экзегет', 'Наследие'], 'authored series order');
                  assert.equal(await shelf.locator('.gill-card--active .gill-card__title').textContent(), 'Учёный');
                  const controls = shelf.locator('.shelf-controls');
                  await controls.waitFor({state:'visible',timeout:8000});
                  assert.equal(await controls.locator('button').count(), 2, 'Gill mobile shelf must retain both navigation controls');
                  const bottom = page.locator('.mobile-bottom-bar');
                  assert.ok(await bottom.isVisible(), 'Gill Part II bottom bar must remain visible');
                  const currentPart = bottom.locator('.mobile-btoc-section__main');
                  assert.ok(await currentPart.isVisible(), 'Gill bottom bar must retain the current-part title');
                  assert.match(await currentPart.innerText(), /Часть II/i, 'Gill bottom bar must identify Part II');
                }
                assert.ok(hit.overlap <= .5, 'speed target overlaps Play by ' + hit.overlap + 'px²');
                await page.locator('#mobSpdBadge').tap();
                await page.waitForTimeout(80);
                const chooser = await page.evaluate(() => {
                  const badge = document.getElementById('mobSpdBadge');
                  const rail = document.getElementById('mobileSpeedrail');
                  const rect = rail?.getBoundingClientRect();
                  const header = document.querySelector('.mobile-top-bar')?.getBoundingClientRect();
                  const choices = [...(rail?.querySelectorAll('[data-speed]') || [])].map((el) => {
                    const r = el.getBoundingClientRect();
                    return { w: r.width, h: r.height, x: r.x, right: r.right, y: r.y };
                  });
                  return {
                    expanded: badge?.getAttribute('aria-expanded'),
                    controls: badge?.getAttribute('aria-controls'),
                    hidden: rail?.hidden, ariaHidden: rail?.getAttribute('aria-hidden'),
                    panel: rect ? { x: rect.x, right: rect.right, y: rect.y, width: rect.width } : null,
                    headerBottom: header?.bottom,
                    headerTop: header?.top,
                    horizontalScroll: rail?.scrollWidth > rail?.clientWidth,
                    railScrollWidth: rail?.scrollWidth,
                    railClientWidth: rail?.clientWidth,
                    learningAccessible: (() => {
                      const el = document.querySelector('.reader-mobile-menu-trigger');
                      return Boolean(el && el.getAttribute('aria-hidden') !== 'true' && !el.inert);
                    })(),
                    background: getComputedStyle(rail).backgroundColor, choices,
                  };
                });
                assert.equal(chooser.expanded, 'true', 'speed trigger ARIA did not open');
                assert.equal(chooser.controls, 'mobileSpeedrail', 'speed trigger has no owned picker');
                assert.equal(chooser.hidden, false, 'speed picker remains hidden');
                assert.equal(chooser.ariaHidden, 'false', 'speed picker remains inert to a11y');
                assert.equal(chooser.learningAccessible, false,
                  'displaced Learning button must become inert while inline speed choices occupy its slot');
                assert.ok(chooser.panel && chooser.panel.x >= 0 &&
                  chooser.panel.right <= width + 1 &&
                  chooser.panel.y >= chooser.headerTop - 1 && chooser.panel.y + 44 <= chooser.headerBottom + 2,
                  'canonical speed picker must remain inside the same 44px mobile top bar');
                assert.ok(computedColorAlpha(chooser.background) >= .98,
                  'speed popover must have opaque theme background: ' + chooser.background);
                const darkSurface = await page.evaluate(() => {
                  const html = document.documentElement, before = html.classList.contains('dark');
                  html.classList.add('dark');
                  const bg = getComputedStyle(document.getElementById('mobileSpeedrail')).backgroundColor;
                  html.classList.toggle('dark', before);
                  return bg;
                });
                assert.ok(computedColorAlpha(darkSurface) >= .98,
                  'dark speed popover must be opaque: ' + darkSurface);
                assert.equal(chooser.choices.length, 6, 'speed choices lost');
                assert.ok(chooser.choices.every((x) => x.w >= 43 && x.h >= 43),
                  'inline speed choices lost their 44px touch targets');
                assert.ok(chooser.railScrollWidth >= chooser.railClientWidth &&
                  (width > 430 || chooser.horizontalScroll),
                  'narrow inline rail should scroll horizontally when six choices do not fit');
                const uniqueY = new Set(chooser.choices.map((x) => Math.round(x.y)));
                assert.equal(uniqueY.size, 1,
                  'all six canonical speed choices must remain on one line');
                await page.keyboard.press('Escape');
                await page.waitForFunction(() => {
                  const rail = document.getElementById('mobileSpeedrail');
                  const learning = document.querySelector('.reader-mobile-menu-trigger');
                  return !!rail && rail.inert && rail.getAttribute('aria-hidden') === 'true' && !!learning && !learning.inert;
                }, null, { timeout: 1800 });
                const escaped = await page.evaluate(() => ({
                  expanded: document.getElementById('mobSpdBadge')?.getAttribute('aria-expanded'),
                  ariaHidden: document.getElementById('mobileSpeedrail')?.getAttribute('aria-hidden'),
                  focus: document.activeElement?.id,
                }));
                assert.deepEqual(escaped, { expanded: 'false', ariaHidden: 'true', focus: 'mobSpdBadge' },
                  'Escape did not close speed chooser and restore trigger focus');
                if (width === 320 || width === 390) {
                  await page.locator('#mobSettingsBtn').tap({ timeout: 5000 });
                  const settings = page.locator('#gillSettingsOverlay.is-open');
                  for (const [selector, minHeight] of [
                    ['.font-step--sm', 44], ['.font-step--lg', 44], ['.toc-sheet__handle', 28],
                  ]) {
                    const control = settings.locator(selector);
                    await control.tap({ trial: true, timeout: 5000 });
                    const box = await control.boundingBox();
                    assert.ok(box && box.width >= 44 && box.height >= minHeight,
                      `Settings ${selector} target ${box?.width}×${box?.height} must be at least 44×${minHeight}`);
                  }
                  await settings.locator('.toc-sheet__handle').tap({ timeout: 5000 });
                  await settings.waitFor({ state: 'detached', timeout: 5000 });
                }
              }
            } else {
              // Check the visual invariant first, before semantic metadata, so
              // the red regression names the actual breakpoint divergence.
              if (state.landingRail) {
                assert.equal(state.railVisible, desktop, 'book landing / reader rail breakpoint mismatch');
                assert.equal(state.compactLandingHeader, !desktop, 'book landing compact header mismatch');
              }
              assert.equal(state.landingRole, 'book', 'book landing semantic owner');
              assert.equal(state.landingShape, 'book', 'book landing canonical shape');
            }
            if (state.media) {
              covers++;
              assert.equal(state.media.fit, 'contain', 'lettered artwork is cropped');
              assert.ok(Math.abs(state.media.height - state.media.frameHeight) <= 2, 'artwork frame is clipped');
              assert.equal(state.media.transform, 'none', 'parallax crops lettered artwork');
            }
            assert.deepEqual(pageErrors, [], 'browser errors');
            passed++;
          } catch (error) {
            failures.push({ engine, width, ...candidate, error: String(error.message || error).slice(0, 230) });
          }
          pageErrors.length = 0;
        }
        await context.close();
      }
      // #2554: verify the actual Heart neighbour-card projection, not merely
      // source strings or the hero artwork, in Chromium and WebKit.
      const heartRoutes = [
        { route: '/articles/krajne-li-isporcheno-serdce/', cardCount: 1 },
        { route: '/articles/rimlyanam-7-veruyushchiy-ili-neveruyushchiy/', cardCount: 2 },
        { route: '/articles/novoe-serdce/', cardCount: 2 },
        { route: '/articles/serdce-i-duh/', cardCount: 1 },
      ];
      const expectedCoverBySlug = new Map([
        ['krajne-li-isporcheno-serdce', 'og-krajne-isporcheno-600w.webp'],
        ['rimlyanam-7-veruyushchiy-ili-neveruyushchiy', 'og-rimlyanam-7-600w.webp'],
        ['novoe-serdce', 'III'],
        ['serdce-i-duh', 'IV'],
      ]);
      for (const width of [320, 1440]) {
        const context = await browser.newContext({
          viewport: { width, height: 880 }, isMobile: width <= 768,
          hasTouch: width <= 768, serviceWorkers: 'block',
        });
        const page = await context.newPage();
        await page.route('**/*', (r) =>
          r.request().url().startsWith(origin) ? r.continue() : r.abort());
        for (const { route, cardCount } of heartRoutes) {
          try {
          const response = await page.goto(new URL(route, origin).href, {
            waitUntil: 'domcontentloaded', timeout: 13000,
          });
          assert.equal(response?.status(), 200, 'Heart route HTTP status: ' + route);
          if (route === '/articles/serdce-i-duh/') {
            const html = await response.text();
            const settings = html.indexOf('id="railSettingsBtn"');
            assert.ok(settings >= 0 && settings < html.indexOf('id="hMobileMenuBtn"'), 'Settings must precede menu before hydration');
            const rows = page.locator('.gbs2-satrow');
            await rows.first().waitFor({ state: 'attached' });
            assert.ok(await rows.evaluateAll(nodes => nodes.every(node =>
              ['flex', 'grid'].includes(getComputedStyle(node).display)
            )), 'Related chapters must be separate rows at ' + width);
            assert.equal(await page.locator('.gbs-rail-foot button').first().getAttribute('id'), 'railSettingsBtn');
          }
          const nav = page.getByRole('navigation', { name: 'Соседние части серии' });
          await nav.waitFor({ state: 'visible' });
          const cards = nav.locator('a.gbs2-next-card');
          assert.equal(await cards.count(), cardCount, 'Heart page neighbour-card count: ' + route);
          for (let i = 0; i < await cards.count(); i++) {
            const card = cards.nth(i), href = await card.getAttribute('href');
            const target = new URL(href, page.url());
            const slug = target.pathname.split('/').filter(Boolean).at(-1);
            const expected = expectedCoverBySlug.get(slug);
            assert.ok(expected, 'unexpected Heart neighbour target: ' + target.pathname);
            const cover = card.locator('.gbs2-next-cover');
            const actual = await cover.evaluate(async (el) => {
              const background = getComputedStyle(el).backgroundImage;
              const match = /^url\((.*)\)$/.exec(background);
              const url = match?.[1].replace(/^['"]|['"]$/g, '');
              if (!url) return { background, loaded: false, label: el.textContent.trim() };
              const image = new Image();
              image.src = url;
              try { await image.decode(); } catch {}
              return { background, loaded: image.naturalWidth > 0, label: el.textContent.trim() };
            });
            if (expected === 'III' || expected === 'IV') {
              assert.equal(actual.loaded, false, 'unapproved Heart cover must remain a numeral fallback');
              assert.equal(actual.label, expected, 'Roman fallback must be visible: ' + slug);
            } else {
              assert.ok(actual.background.includes(expected), 'wrong neighbour-card cover for ' + slug + ': ' + actual.background);
              assert.equal(actual.loaded, true, 'neighbour-card cover failed to decode: ' + expected);
              assert.equal(actual.label, '', 'image-backed card must not show fallback text');
            }
            await card.scrollIntoViewIfNeeded();
            const hit = await card.evaluate((el) => {
              const r = el.getBoundingClientRect();
              const x = r.left + r.width / 2, y = r.top + r.height / 2;
              return r.width > 0 && r.height > 0 && x >= 0 && x <= innerWidth &&
                y >= 0 && y <= innerHeight && (el === document.elementFromPoint(x, y) || el.contains(document.elementFromPoint(x, y)));
            });
            assert.equal(hit, true, 'neighbour card must be visible and center-hit-testable at ' + width + 'px');
          }
          await page.evaluate(() => document.documentElement.classList.add('dark'));
          const darkCover = await cards.locator('.gbs2-next-cover').first().evaluate((el) => getComputedStyle(el).backgroundImage);
          assert.ok(darkCover && darkCover !== 'none', 'dark theme must retain neighbour cover: ' + route);
          await page.emulateMedia({ media: 'print' });
          assert.equal(await page.locator('nav.gbs2-next[aria-label="Соседние части серии"]').evaluate((el) => getComputedStyle(el).display), 'none', 'neighbour navigation must remain excluded from print');
          await page.emulateMedia({ media: 'screen' });
          await page.evaluate(() => document.documentElement.classList.remove('dark'));
          const first = cards.first(), targetPath = new URL(await first.getAttribute('href'), page.url()).pathname;
          await Promise.all([page.waitForURL((url) => url.pathname === targetPath), first.click()]);
          assert.equal(new URL(page.url()).pathname, targetPath, 'neighbour-card navigation must reach its linked Heart part');
          passed++;
          } catch (error) {
            const detail = String(error?.stack || error).replace(/\s+/g, ' ').slice(0, 900);
            console.error(`::error title=Heart neighbour browser contract::${engine} ${width}px ${route}: ${detail}`);
            throw error;
          }
        }
        await context.close();
      }
      console.log(engine + ': 8 Heart neighbour-card route/profile cases complete');
    } finally { await browser.close(); }
    console.log(engine + ': ' + routes.length * widths.length + ' native/landing cases complete');
  }
} finally { await new Promise((resolve) => server.close(resolve)); }
if (covers === 0) failures.push({ error: 'No lettered artwork cover tested (data-reader-cover-fit=contain)' });
console.log(JSON.stringify({
  total: passed + failures.length, passed, failed: failures.length,
  series: [...readerBySeries.keys()], landings: landingRoutes,
  coverCases: covers, defaultArgonCases: defaultCases, failures,
}, null, 2));
if (failures.length) process.exitCode = 1;
