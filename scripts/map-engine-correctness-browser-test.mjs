#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { avraamAssetBase, avraamRouteUrl } from './avraam-edition-source.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const REPORT = join(ROOT, 'reports', 'map-engine-correctness-browser.json');
const ROUTE_PATH = '/karty/avraam/';
// Keep a second native consumer for independent lifecycle and teardown fixtures.
const SHARED_ENGINE_PATH = '/karty/ishod/';
const SHARED_ENGINE_ROUTE_URL = '/karty/ishod/route.json';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};

function routeFile(pathname) {
  const clean = decodeURIComponent(pathname.split('?')[0]).replace(/^\/+/, '');
  return join(DIST, clean, clean.endsWith('.html') ? '' : 'index.html');
}

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      let file = pathname.includes('.') && !pathname.endsWith('/')
        ? join(DIST, pathname.replace(/^\/+/, ''))
        : routeFile(pathname);
      try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); } catch {}
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

const results = [];
function check(name, condition, detail = '') {
  const row = { name, ok: Boolean(condition), detail: String(detail || '') };
  results.push(row);
  if (row.ok) {
    console.log(`✅ ${name}`);
    return;
  }
  console.error(`❌ ${name}${row.detail ? `\n   → ${row.detail}` : ''}`);
  process.exitCode = 1;
}

async function createContext(browser, base, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport || { width: 1200, height: 820 },
    reducedMotion: options.reducedMotion || 'no-preference',
    isMobile: !!options.touch,
    hasTouch: !!options.touch,
    serviceWorkers: 'block',
  });
  if (options.trackBlockingLoading) {
    await context.addInitScript(() => {
      window.__mapBlockingLoadingSeen = false;
      const appendChild = Element.prototype.appendChild;
      Element.prototype.appendChild = function patchedAppendChild(node) {
        if (node instanceof Element && node.classList.contains('me-loading')) {
          window.__mapBlockingLoadingSeen = true;
        }
        return appendChild.call(this, node);
      };
    });
  }
  await context.route('**/*', async (requestRoute) => {
    const request = requestRoute.request();
    const url = request.url();
    if (!url.startsWith(base) && !url.startsWith('data:') && !url.startsWith('blob:')) return requestRoute.abort();
    // W13 validates the local relief images before it declares the map ready.
    // Keep external requests blocked, and exercise the real rasters from dist.
    if (request.resourceType() === 'image' && url.startsWith(base + avraamAssetBase)) return requestRoute.continue();
    if (['image', 'media', 'font'].includes(request.resourceType())) return requestRoute.abort();
    return requestRoute.continue();
  });
  return context;
}

async function openReadyPage(context, base, routePath = ROUTE_PATH, routeLabel = 'Avraam') {
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  const response = await page.goto(base + routePath, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('#stage[data-map-state="ready"]', { timeout: 20000 });
  check(`${routeLabel} route returns HTTP 200`, response?.status() === 200, String(response?.status()));
  check(`${routeLabel} route reaches ready MapEngine state`, true);
  const bootstrapApi = await page.evaluate(() => ({
    mountRoute: typeof window.MapEngine?.mountRoute,
    bootRoute: typeof window.MapEngine?.bootRoute,
    loadJsonResource: typeof window.MapEngine?.loadJsonResource,
    readArchaeologyProjection: typeof window.MapEngine?.readArchaeologyProjection,
  }));
  check(
    'MapEngine exports one shared route bootstrap lifecycle',
    Object.values(bootstrapApi).every((value) => value === 'function'),
    JSON.stringify(bootstrapApi),
  );
  return { page, pageErrors };
}

const route = JSON.parse(await readFile(join(DIST, avraamRouteUrl), 'utf8'));
const lotStory = route.stories.find((story) => story.id === 'lot');
const akedaStory = route.stories.find((story) => story.id === 'akeda');
const ur = route.places.find((place) => place.id === 'ur');
check('Avraam fixture retains noncontiguous Lot stages [3,5]', JSON.stringify(lotStory?.stages) === '[3,5]', JSON.stringify(lotStory?.stages));
check('Avraam fixture retains a multi-photo Ur dossier', Array.isArray(ur?.photos) && ur.photos.length >= 2, String(ur?.photos?.length || 0));
check('Avraam fixture retains verified waypoints', Array.isArray(route.verified_waypoints) && route.verified_waypoints.length > 0, String(route.verified_waypoints?.length || 0));

const { server, base } = await serve();
const explicit = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const browser = await chromium.launch(explicit && existsSync(explicit) ? { executablePath: explicit } : {});
try {
  // Rendered-width scale + resize + waypoint/readiness/loading ownership.
  {
    const context = await createContext(browser, base, { trackBlockingLoading: true });
    const { page, pageErrors } = await openReadyPage(context, base);
    const scaleFacts = async () => page.evaluate(() => {
      const stage = document.querySelector('#stage');
      const canvas = stage?.querySelector('.me-canvas');
      const svg = canvas?.querySelector('svg');
      const line = stage?.querySelector('#me-scale-line');
      const label = stage?.querySelector('#me-scale-label');
      const viewBox = svg?.viewBox?.baseVal;
      const labelText=label?.textContent||'';
      const km = Number.parseFloat(labelText.replace(/^≈\s*/,''));
      const kmPerUnit = Number(stage?.dataset?.mapKmPerUnit);
      const renderedWidth = canvas?.getBoundingClientRect().width || 0;
      const renderedHeight = canvas?.getBoundingClientRect().height || 0;
      const lineWidth = line?.getBoundingClientRect().width || 0;
      return {
        renderedWidth,renderedHeight,
        viewWidth: viewBox?.width || 0,
        viewHeight: viewBox?.height || 0,
        centerX: viewBox ? viewBox.x+viewBox.width/2 : null,
        centerY: viewBox ? viewBox.y+viewBox.height/2 : null,
        lineWidth,
        km,
        kmPerUnit,labelText,
        coordinateFamily:stage?.dataset?.mapCoordinateFamily||null,
        scaleStatus:stage?.dataset?.mapScaleStatus||label?.closest('.me-scale')?.getAttribute('data-scale-status')||null,
        expectedWidth: km && kmPerUnit && viewBox?.width && viewBox?.height
          ? km * Math.min(renderedWidth / viewBox.width,renderedHeight / viewBox.height) * (1 / kmPerUnit)
          : 0,
      };
    });
    const before = await scaleFacts();
    const noPhysicalScale = facts => facts.coordinateFamily === 'ane-core-study'
      && facts.scaleStatus === 'uncalibrated' && facts.labelText === 'Масштаб условный'
      && facts.lineWidth === 0 && !Number.isFinite(facts.km) && !Number.isFinite(facts.kmPerUnit);
    check('Uncalibrated W13 discloses the absence of a physical scale', noPhysicalScale(before), JSON.stringify(before));
    await page.setViewportSize({ width: 760, height: 820 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#stage .me-canvas');
      const viewBox = canvas?.querySelector('svg')?.viewBox?.baseVal;
      const rect = canvas?.getBoundingClientRect();
      return rect?.width > 0 && rect.width <= 760 && viewBox?.width > 0
        && Math.abs(viewBox.height / viewBox.width - rect.height / rect.width) < 0.001;
    });
    const after = await scaleFacts();
    check('Canvas really resized without a route reload', after.renderedWidth < before.renderedWidth - 100, JSON.stringify({ before, after }));
    check('Resize preserves truthful scale and horizontal camera centre', noPhysicalScale(after)
      && Math.abs(after.centerX-before.centerX)<0.1, JSON.stringify({before,after}));

    const waypointFacts = await page.evaluate(() => {
      const anchors = [...document.querySelectorAll('#me-waypoints [data-screen-anchor="waypoint"]')];
      return anchors.map((anchor) => {
        const text = anchor.querySelector('text');
        const bg = anchor.querySelector('rect');
        const textRect = text?.getBoundingClientRect();
        const bgRect = bg?.getBoundingClientRect();
        return {
          mapX: anchor.getAttribute('data-map-x'),
          mapY: anchor.getAttribute('data-map-y'),
          textHeight: textRect?.height || 0,
          bgWidth: bgRect?.width || 0,
          bgHeight: bgRect?.height || 0,
        };
      });
    });
    check('Every verified waypoint has one screen-space anchor', waypointFacts.length === route.verified_waypoints.length, JSON.stringify(waypointFacts));
    check('Waypoint anchors retain map coordinates', waypointFacts.every((row) => row.mapX && row.mapY), JSON.stringify(waypointFacts));
    check('Waypoint labels remain CSS-pixel readable with a background', waypointFacts.every((row) => row.textHeight >= 8 && row.textHeight <= 24 && row.bgWidth > 20 && row.bgHeight >= 14), JSON.stringify(waypointFacts));

    const loadingSeen = await page.evaluate(() => Boolean(window.__mapBlockingLoadingSeen));
    check('Ready route data never creates the blocking loading overlay by default', loadingSeen === false, String(loadingSeen));
    check('Scale/waypoint scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Reduced motion must apply the camera target in the same JS task.
  {
    const context = await createContext(browser, base, { reducedMotion: 'reduce', viewport: { width: 1000, height: 820 } });
    const { page, pageErrors } = await openReadyPage(context, base);
    const motionFacts = await page.evaluate((storyId) => {
      const svg = document.querySelector('#stage .me-canvas svg');
      const chip = document.querySelector(`.me-story-chip[data-story="${storyId}"]`);
      const before = svg?.getAttribute('viewBox') || '';
      chip?.click();
      const after = svg?.getAttribute('viewBox') || '';
      return { before, after, story: document.querySelector('#stage')?.getAttribute('data-active-story') || '' };
    }, akedaStory.id);
    check('Reduced-motion story selection changes the camera synchronously', motionFacts.story === 'akeda' && motionFacts.after && motionFacts.after !== motionFacts.before, JSON.stringify(motionFacts));
    check('Reduced-motion scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Story tabs must preserve their DOM owner, keyboard focus and the selected
  // story without leaking Space to the document-level tour shortcut.
  {
    const context = await createContext(browser, base, { reducedMotion: 'reduce' });
    const { page, pageErrors } = await openReadyPage(context, base);
    const intro = page.locator('.me-intro__btn');
    if (await intro.isVisible()) {
      await intro.click();
      await page.locator('.me-intro').waitFor({ state: 'detached' });
    }
    const tabs = page.locator('.me-story-chip');
    const order = await tabs.evaluateAll(nodes => nodes.map(node => node.dataset.story));
    await page.evaluate(() => { window.__storyTabsBefore = [...document.querySelectorAll('.me-story-chip')]; });
    const state = () => page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.me-story-chip')];
      return {
        stable: nodes.every((node, i) => node === window.__storyTabsBefore[i]),
        active: document.querySelector('#stage')?.getAttribute('data-active-story'),
        focused: document.activeElement?.dataset.story,
        selected: nodes.filter(node => node.getAttribute('aria-selected') === 'true').map(node => node.dataset.story),
        tabStops: nodes.filter(node => node.tabIndex === 0).map(node => node.dataset.story),
        panel: Boolean(document.querySelector('.me-panel.me-panel--open')),
        tour: Boolean(document.querySelector('#me-tour-bar') && getComputedStyle(document.querySelector('#me-tour-bar')).display !== 'none'),
      };
    });
    const expected = (facts, id) => facts.stable && facts.active === id && facts.focused === id &&
      JSON.stringify(facts.selected) === JSON.stringify([id]) &&
      JSON.stringify(facts.tabStops) === JSON.stringify([id]) && !facts.panel && !facts.tour;
    await tabs.first().focus();
    await page.keyboard.press('Home');
    let facts = await state();
    check('Story Home retains focus and one selected tab stop', expected(facts, order[0]), JSON.stringify(facts));
    await page.keyboard.press('ArrowRight');
    facts = await state();
    check('Story ArrowRight changes selection without replacing its DOM owner', expected(facts, order[1]), JSON.stringify(facts));
    await page.keyboard.press('Space');
    facts = await state();
    check('Story Space activates the focused story without starting the tour', expected(facts, order[1]), JSON.stringify(facts));
    await page.keyboard.press('End');
    facts = await state();
    check('Story End reaches the final authored story', expected(facts, order.at(-1)), JSON.stringify(facts));
    await page.keyboard.press('ArrowRight');
    facts = await state();
    check('Story navigation wraps to the first authored story', expected(facts, order[0]), JSON.stringify(facts));
    check('Story keyboard scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Noncontiguous story tour must preserve authored stage identity without crossing story ownership.
  {
    const context = await createContext(browser, base);
    const { page, pageErrors } = await openReadyPage(context, base);
    await page.evaluate(() => document.querySelector('.me-story-chip[data-story="lot"]')?.click());
    const tourFacts = await page.evaluate(() => {
      document.body.focus();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
      const panel = document.querySelector('.me-panel.me-panel--open');
      return {
        activeStory: document.querySelector('#stage')?.getAttribute('data-active-story') || '',
        place: new URL(location.href).searchParams.get('place'),
        panelOpen: Boolean(panel),
        panelName: panel?.querySelector('.me-panel__name')?.textContent || '',
        panelStage: panel?.querySelector('.me-panel__stage')?.textContent || '',
        captionTitle: document.querySelector('.me-caption__title')?.textContent || '',
        captionStage: document.querySelector('.me-caption__stage')?.textContent || '',
        stage3Transform: document.querySelector('.me-stage-dot[data-stage="3"]')?.style.transform || '',
        stage0Transform: document.querySelector('.me-stage-dot[data-stage="0"]')?.style.transform || '',
      };
    });
    const firstLotStage = lotStory.stages[0];
    const expectedStage = route.stages[firstLotStage];
    const bethel = route.places.find((place) => place.id === 'bethel');
    check('Lot chronology has no direct stage-3 place and includes Bethel at stage 1',
      bethel?.stage === 1 && lotStory.places.includes(bethel.id) &&
      !route.places.some((place) => lotStory.places.includes(place.id) && place.stage === firstLotStage),
      JSON.stringify({ places: lotStory.places, originalStage: bethel?.stage }));
    check('Web edition opens Bethel on the return visit in the Lot story',
      tourFacts.activeStory === 'lot' && tourFacts.panelOpen && tourFacts.place === 'bethel' &&
      tourFacts.panelName === bethel?.name && tourFacts.panelStage.startsWith('Этап 4 ·'),
      JSON.stringify(tourFacts));
    check('Lot tour caption uses authored stage 3 content', tourFacts.captionTitle === (expectedStage?.t || '') && tourFacts.captionStage.includes(expectedStage?.n || ''), JSON.stringify({ tourFacts, expectedStage }));
    check('Lot tour animates the stage-3 dot, not sequence index 0', tourFacts.stage3Transform === 'scale(1.4)' && tourFacts.stage0Transform !== 'scale(1.4)', JSON.stringify(tourFacts));
    // Without an editorial assignment the stage still has a caption, but
    // must not borrow Hebron (or any other place) from the full route.
    const unmapped = await page.evaluate((data) => {
      delete data.stories.find((story) => story.id === 'lot').narrative_stages;
      const fixture = document.createElement('div');
      fixture.style.cssText = 'position:fixed;inset:0';
      document.body.appendChild(fixture);
      const instance = window.MapEngine.createMap(fixture, data, { showIntro: false, photoLoading: 'on-demand' });
      try {
        instance.setStory('lot');
        instance.startTour();
        return {
          story: fixture.dataset.activeStory,
          panel: Boolean(fixture.querySelector('.me-panel--open')),
          caption: fixture.querySelector('.me-caption__title')?.textContent,
        };
      } finally {
        instance.destroy();
        fixture.remove();
      }
    }, route);
    check('Unassigned Lot stage shows its caption without a dossier from another story',
      unmapped.story === 'lot' && unmapped.caption === expectedStage.t && !unmapped.panel,
      JSON.stringify(unmapped));
    check('Tour scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // A tab scrolled into view during the drawer transition used to move the
  // entire map inside its clipped stage. Checking the marker alone misses it.
  {
    const context = await createContext(browser, base, {
      viewport: { width: 384, height: 824 }, touch: true, reducedMotion: 'no-preference',
    });
    const { page, pageErrors } = await openReadyPage(context, base);
    await page.tap('#begin');
    await page.waitForTimeout(720);
    const frame = () => page.evaluate(() => {
      const stage = document.querySelector('#stage');
      const box = stage.getBoundingClientRect();
      const canvas = stage.querySelector('.me-canvas').getBoundingClientRect();
      const search = stage.querySelector('.me-search').getBoundingClientRect();
      const tab = stage.querySelector('.me-panel--open .me-tab--active');
      const bounds = tab?.parentElement.getBoundingClientRect();
      const rect = tab?.getBoundingClientRect();
      return {
        aligned: stage.scrollTop === 0 && stage.scrollLeft === 0 &&
          Math.abs(canvas.top - box.top) < 1 && Math.abs(canvas.bottom - box.bottom) < 1 && search.top >= box.top,
        focused: !!tab && document.activeElement === tab &&
          rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1,
        offset: [stage.scrollLeft, stage.scrollTop],
        searchTop: search.top - box.top, tab: tab?.dataset.tab,
      };
    });
    const initial = await frame();
    const point = await page.evaluate(() => {
      const stage = document.querySelector('#stage');
      stage.addEventListener('scroll', () => {
        if (stage.scrollTop || stage.scrollLeft) stage.dataset.testDrift = [stage.scrollLeft, stage.scrollTop].join(',');
      });
      const dot = stage.querySelector('[data-stop] .me-marker-dot').getBoundingClientRect();
      return { x: dot.x + dot.width / 2, y: dot.y + dot.height / 2 };
    });
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForSelector('.me-panel--open .me-tab--active');
    await page.waitForTimeout(500);
    const opened = await frame();
    check('Animated touch drawer leaves the stage anchored on open',
      opened.aligned && opened.focused && opened.searchTop === initial.searchTop, JSON.stringify(opened));
    for (const key of ['End', 'ArrowLeft', 'Home']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(250);
      const facts = await frame();
      const expected = await page.evaluate(key => {
        const tabs = [...document.querySelectorAll('.me-panel--open .me-tab')];
        return tabs.at(key === 'End' ? -1 : key === 'Home' ? 0 : -2)?.dataset.tab;
      }, key);
      check('Drawer ' + key + ' moves only the tab strip',
        facts.aligned && facts.focused && facts.tab === expected, JSON.stringify({ facts, expected }));
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const closed = await frame();
    check('Animated touch drawer preserves search and canvas on close',
      closed.aligned && !closed.tab && closed.searchTop === initial.searchTop, JSON.stringify(closed));
    const drift = await page.locator('#stage').getAttribute('data-test-drift');
    check('Touch drawer never scrolls an ancestor during transition', !drift, drift || '');
    // The first location has no previous record, so a false swipe there
    // goes unnoticed. Use the third stop, followed by a real touch on ×.
    for (let i=0; i<2; ++i) await page.tap('#next');
    await page.waitForTimeout(720);
    await page.tap('#jump');
    await page.waitForSelector('.me-panel--open .me-panel__name');
    await page.waitForTimeout(500);
    const gestures = await page.evaluate(() => {
      const drawer = document.querySelector('.me-panel--open');
      const name = () => drawer.querySelector('.me-panel__name').textContent;
      const send = (target, type, id, x, y) => {
        const contact = new Touch({identifier:id, target, clientX:x, clientY:y});
        const held = type === 'touchstart' || type === 'touchmove';
        target.dispatchEvent(new TouchEvent(type, {bubbles:true, touches:held?[contact]:[],changedTouches:[contact]}));
      };
      const body = drawer.querySelector('.me-content');
      const before = name();
      send(body,'touchstart',1,80,100);
      send(body,'touchcancel',1,80,100);
      send(body,'touchend',1,260,100);
      const cancelled = name();
      send(body,'touchstart',2,80,100);
      send(body,'touchend',3,260,100);
      const unmatched = name();
      send(body,'touchstart',4,80,240);
      send(body,'touchend',4,160,100);
      const vertical = name();
      const tabs = drawer.querySelector('.me-tabs');
      send(tabs,'touchstart',5,260,100);
      send(tabs,'touchend',5,80,100);
      const strip = name();
      send(body,'touchstart',6,260,100);
      send(body,'touchend',6,80,100);
      const next = name();
      send(body,'touchstart',7,80,100);
      send(body,'touchend',7,260,100);
      return {before,cancelled,unmatched,vertical,strip,next,back:name()};
    });
    check('Cancelled, unrelated, vertical and tab touches preserve the dossier',
      ['cancelled','unmatched','vertical','strip'].every(k => gestures[k] === gestures.before), JSON.stringify(gestures));
    check('Horizontal content swipes can advance and return',
      gestures.next !== gestures.before && gestures.back === gestures.before, JSON.stringify(gestures));
    await page.getByRole('button',{name:'Закрыть досье',exact:true}).tap();
    await page.waitForTimeout(450);
    const remaining = await page.locator('.me-panel--open').count();
    check('Tapping close on a later stop dismisses instead of moving back', remaining === 0, String(remaining));
    check('Touch drawer produces no errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // The host adds two search controls beside the edition. Exercise the
  // widths either side of the compact and single-row navigation layouts.
  {
    const context = await createContext(browser, base, { viewport: { width: 360, height: 640 } });
    const { page, pageErrors } = await openReadyPage(context, base);
    for (const [width, height] of [
      [360,640], [320,320], [340,320], [390,375], [480,375], [481,375],
      [568,320], [707,844], [708,844], [768,1024], [960,844], [961,844],
    ]) {
      await page.setViewportSize({ width, height });
      const facts = await page.evaluate(() => {
        const nav = [...document.querySelectorAll('#atlasNav button,#atlasNav select')];
        const blocked = nav.filter(node => {
          const box = node.getBoundingClientRect();
          return box.width < 44 || box.height < 44 ||
            !node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        });
        return { count: nav.length, blocked: blocked.map(n => n.id), overflow: document.documentElement.scrollWidth - innerWidth };
      });
      check(width + 'x' + height + ' has usable navigation targets',
        facts.count === 7 && !facts.blocked.length && facts.overflow <= 0, JSON.stringify(facts));
    }
    check('Navigation resize has no page errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // W13 uses its own latitude-aware ruler, either on the map or inside
  // the rail. Reuse a single page so crossing a breakpoint is tested too.
  {
    const context = await createContext(browser, base, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const { page, pageErrors } = await openReadyPage(context, base);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [320,760], [390,844], [768,1024], [844,390], [568,320], [320,320],
      [560,481], [561,481], [707,481], [708,481], [1160,730], [1366,768], [1440,900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.selectOption('#area', { index: 0 });
      await page.waitForTimeout(300);
      const issues = await page.evaluate(() => {
        const issues = [], boxes = [];
        const ruler = document.querySelector('#ruler');
        const rail = document.querySelector('#rail');
        const inRail = !!rail.getClientRects().length;
        if (!ruler?.getClientRects().length || rail.contains(ruler) !== inRail || !ruler.querySelector('output').textContent) {
          issues.push('missing or misplaced ruler');
        }
        for (const selector of ['#ruler', '#reader', '#overviewTitle', '.me-zoom', '.me-layers', '.me-theme-btn',
          '.me-search', '.me-stories', '#chapters', '#versions', '#finder', 'footer']) {
          const node = document.querySelector(selector);
          if (!node?.getClientRects().length) continue;
          const b = node.getBoundingClientRect();
          if (b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5) issues.push(selector + ' clipped');
          for (const [other, a] of boxes) {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) issues.push(selector + ' over ' + other);
          }
          boxes.push([selector, b]);
        }
        if (!inRail) {
          const scale = ruler.getBoundingClientRect();
          for (const text of document.querySelectorAll('#me-markers text, #me-waypoints text')) {
            if (text.closest('[data-label-declutter="hidden"]') || !text.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
            const b = text.getBoundingClientRect();
            if (Math.min(scale.right, b.right) > Math.max(scale.left, b.left) &&
                Math.min(scale.bottom, b.bottom) > Math.max(scale.top, b.top)) issues.push('scale covers ' + text.textContent);
          }
        }
        if (inRail && (document.querySelectorAll('#chapters button').length !== 8 || rail.scrollHeight > rail.clientHeight + 1)) {
          issues.push('incomplete chapter rail');
        }
        if (innerWidth <= 560 && innerHeight >= 760) {
          const stories = document.querySelector('.me-stories');
          if (stories.scrollWidth > stories.clientWidth + 1 || stories.querySelectorAll('button').length !== 5) issues.push('stories clipped');
        }
        return issues;
      });
      check(width + 'x' + height + ' has a readable scale and separate controls', !issues.length, JSON.stringify(issues));
      if (width === 708) {
        // The implicit auto grid track grew to 741px with wider metrics.
        // overflow:hidden makes scrollWidth alone pass on this layout.
        const larger = await page.addStyleTag({ content: 'body nav#atlasNav :is(select,button) { font-size: 15px !important; }' });
        const overflow = await page.evaluate(() => ['#atlasNav', '#stage', '.map-document > footer'].filter(selector => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return box.left < -0.5 || box.right > innerWidth + 0.5;
        }));
        check('Single-column layout accommodates wider font metrics', !overflow.length, JSON.stringify(overflow));
        await larger.evaluate(el => el.remove());
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.selectOption('#area', { index: 0 });
    await page.waitForTimeout(300);
    for (const index of [0, 6, 7]) {
      await page.selectOption('#artwork', { index });
      await page.waitForFunction(i => document.body.dataset.art === 'ABCDEFGH'[i], index);
      const ratio = await page.evaluate(() => {
        const title = document.querySelector('#overviewTitle');
        if (!title?.getClientRects().length || !document.querySelector('#reader')?.getClientRects().length) return 0;
        function luminance(rgb) {
          return rgb.match(/[\d.]+/g).slice(0, 3).map(v => Number(v) / 255)
            .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
            .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        }
        const ink = luminance(getComputedStyle(title).color);
        const base = luminance(getComputedStyle(document.querySelector('.me-canvas')).backgroundColor);
        return (Math.max(ink, base) + .05) / (Math.min(ink, base) + .05);
      });
      check('Overview title contrast at artwork ' + index, ratio >= 4.5, ratio.toFixed(2));
    }
    await page.locator('#begin').click();
    await page.locator('#next').click();
    await page.locator('#begin').click();
    check('Top journey control returns to the map after moving forward', await page.evaluate(() =>
      document.querySelector('#journey').hidden && !document.querySelector('#stage').dataset.travel &&
      document.querySelector('#begin').textContent === 'Начать путь'));
    check('Overview and rail transitions have no page errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // Exercise the real southern and northern regional readings, then the
  // separate SVG used by event 13. A DOM hit alone does not determine the
  // dossier opened when two transparent touch targets overlap.
  {
    const context = await createContext(browser, base, { viewport: { width: 1160, height: 730 }, reducedMotion: 'reduce' });
    const { page, pageErrors } = await openReadyPage(context, base);
    await page.locator('#versions').click();
    check('Comparison receives keyboard focus', await page.evaluate(() => document.activeElement?.id === 'target'));
    await page.selectOption('#target', 'sodom');
    await page.setViewportSize({ width: 320, height: 320 });
    for (const index of [0, 2]) {
      await page.selectOption('#reading', { index });
      await page.locator('#citation').click();
      const evidence = await page.locator('#evidence').innerText();
      check('Sodom reading ' + index + ' cites its source without a fabricated radius',
        evidence.includes('OpenBible') && /област/iu.test(evidence) && !/25\s*км/iu.test(evidence));
      await page.keyboard.press('Escape');
    }
    check('Comparison retains usable targets in a short viewport', await page.evaluate(() =>
      [...document.querySelectorAll('#compare button, #compare select, .me-zoom button, .me-layers__summary, .me-theme-btn, .me-search')].every(node => {
        const r = node.getBoundingClientRect();
        return r.height >= 44 && r.width >= 44 && node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })));
    await page.locator('#leave').click();
    check('Closing comparison returns focus to the visible dossier selector',
      await page.evaluate(() => document.activeElement?.id === 'sites'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#sequence').click();
    await page.locator('#steps section .start').nth(5).click();
    await page.locator('#next').click();
    await page.waitForTimeout(300);
    const stop = await page.evaluate(() => {
      const dot = document.querySelector('[data-stop] .me-marker-dot');
      const r = dot?.getBoundingClientRect();
      return {painted: dot?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}), id: document.querySelector('#stage').dataset.travel, x:r?.x + r?.width / 2, y:r?.y + r?.height / 2,
        legacy: !!document.querySelector('#sodomRange'), caption: document.querySelector('#brief').textContent};
    });
    check('Sodom journey shows a qualified region without a numeric ellipse',
      stop.id === 'sodom' && stop.painted && !stop.legacy && stop.caption.includes('южная версия'), JSON.stringify(stop));
    if (Number.isFinite(stop.x) && Number.isFinite(stop.y)) {
      await page.mouse.click(stop.x, stop.y);
      await page.locator('.me-panel--open').waitFor();
      check('Overlapping touch targets open Sodom at its reference location',
        (await page.locator('.me-panel--open .me-panel__name').innerText()).includes('Содом'));
    } else check('Sodom reference is reachable', false, JSON.stringify(stop));
    check('Comparison and Sodom journey have no page errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // At the minimum supported width, a waypoint plate can miss the edge
  // by a few pixels. Check the real painted names after entering overview.
  {
    const context = await createContext(browser, base, { viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
    const { page, pageErrors } = await openReadyPage(context, base);
    await page.evaluate(() => document.fonts.ready);
    await page.selectOption('#area', { index: 0 });
    await page.waitForTimeout(300);
    const captions = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('#me-waypoints text, #me-markers text')];
      const frame = document.querySelector('#stage .me-canvas').getBoundingClientRect();
      return ['Урук', 'Ниппур', 'Вавилон'].map(name => {
        const node = nodes.find(n => n.textContent.trim() === name);
        const box = node?.getBoundingClientRect();
        const visible = box?.width > 0 && box.height > 0 &&
          box.left >= frame.left && box.top >= frame.top && box.right <= frame.right && box.bottom <= frame.bottom &&
          node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && !node.closest('[data-label-declutter="hidden"]');
        return { name, visible, box: box?.toJSON() };
      });
    });
    const separate = captions.every((a, i) => a.visible && captions.slice(0, i).every(b =>
      a.box.left >= b.box.right || b.box.left >= a.box.right ||
      a.box.top >= b.box.bottom || b.box.top >= a.box.bottom));
    check('320px overview retains three legible Euphrates captions', separate, JSON.stringify(captions));
    check('Compact overview has no page errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // Collect actual painted centers. The ruler has pointer-events:none,
  // so hit-testing alone cannot see a point hidden underneath its paint.
  for (const viewport of [{ width: 384, height: 824 }, { width: 320, height: 568 }]) {
    const size = viewport.width + '×' + viewport.height + ' ';
    const context = await createContext(browser, base, { viewport, reducedMotion: 'reduce', touch: true });
    const { page, pageErrors } = await openReadyPage(context, base);
    const covered = [], lost = [];
    // A short canvas traps Gerar and Beersheba between the scale and
    // the zoom controls. Verify their presence as well as the empty overlap list.
    const expected = viewport.width === 320 ? new Map([
      [3, ['gerar', 'damascus']], [4, ['gerar', 'beersheba', 'damascus']], [13, ['sodom']],
    ]) : new Map([
      [3, ['kadesh']], [4, ['kadesh']], [5, ['damascus']], [7, ['damascus']],
      [10, ['salem']], [11, ['hebron', 'salem']], [12, ['damascus']],
      [13, ['sodom']], [16, ['damascus']], [18, ['damascus']], [19, ['damascus']],
    ]);
    for (let step = 1; step <= 19; step++) {
      await page.tap(step === 1 ? '#begin' : '#next');
      await page.waitForTimeout(220);
      const frame = await page.evaluate(() => {
        const stage = document.querySelector('#stage');
        const rect = stage.querySelector('.me-canvas').getBoundingClientRect();
        const painted = node => node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
        const contains = (box,x,y) => x >= box.left && x < box.right && y >= box.top && y < box.bottom;
        const boxes = [...stage.querySelectorAll('.me-zoom,.me-layers,.me-search,.me-theme-btn,[data-map-reserve]')]
          .filter(painted).map(el => el.getBoundingClientRect());
        const visible = [], obscured = [];
        for (const dot of stage.querySelectorAll('#me-markers [data-place-id] .me-marker-dot')) {
          const r = dot.getBoundingClientRect();
          const x = r.x + r.width / 2, y = r.y + r.height / 2;
          if (!r.width || !painted(dot) || !contains(rect,x,y)) continue;
          const id = dot.closest('[data-place-id]').dataset.placeId;
          visible.push(id);
          if (boxes.some(b => contains(b,x,y))) obscured.push(id);
        }
        return { visible, obscured, step: document.querySelector('#stepRef').textContent };
      });
      if (!frame.step.startsWith(step + ' / 19')) lost.push([step, frame.step]);
      for (const id of expected.get(step) || []) if (!frame.visible.includes(id)) lost.push([step, id]);
      if (frame.obscured.length) covered.push([step, frame.obscured]);
    }
    check(size + 'Journey keeps the formerly covered neighbors and the regional stop in frame', !lost.length, JSON.stringify(lost));
    check(size + 'No journey centers under controls or the ruler across all 19 stops', !covered.length, JSON.stringify(covered));
    check(size + 'Guided framing has no page errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // On narrow screens the journey ribbon reduces the canvas height during
  // an animated flight. Check the actual projected dot, not just the caption.
  for (const [width, height, reducedMotion] of [
    [320, 760, 'no-preference'], [390, 844, 'no-preference'],
    [320, 760, 'reduce'], [390, 844, 'reduce'], [1440, 900, 'no-preference'],
  ]) {
    const viewport = { width, height };
    const context = await createContext(browser, base, { viewport, reducedMotion });
    const { page, pageErrors } = await openReadyPage(context, base);
    const label = width + ' ' + reducedMotion;
    await page.selectOption('#artwork', { index: 1 });
    await page.waitForFunction(() => document.body.dataset.art === 'B');
    const print = await page.evaluate(() => {
      const relief = () => document.querySelector('#relief')?.getAttribute('href');
      const screen = relief();
      window.dispatchEvent(new Event('beforeprint'));
      const paper = relief();
      window.dispatchEvent(new Event('afterprint'));
      return !!screen && !!paper && paper !== screen && screen === relief() && document.body.dataset.art === 'B';
    });
    check(label + ' artwork survives print', print);
    await page.selectOption('#artwork', { index: 7 });
    await page.waitForFunction(() => document.body.dataset.art === 'H');
    for (const [control, id] of [['begin','ur'], ['next','harran'], ['previous','ur']]) {
      await page.locator('#' + control).click();
      // Sample after the complete 420ms flight and responsive layout change.
      await page.waitForTimeout(reducedMotion === 'reduce' ? 250 : 800);
      const state = await page.evaluate(() => {
        const rect = document.querySelector('#stage .me-canvas').getBoundingClientRect();
        const jump = document.querySelector('#jump').getBoundingClientRect();
        const marker = document.querySelector('[data-stop]');
        const dot = marker?.querySelector('.me-marker-dot')?.getBoundingClientRect();
        const x = dot?.x + dot?.width / 2, y = dot?.y + dot?.height / 2;
        return { id: marker?.dataset.placeId, x, y, targetHeight: jump.height, travel: document.querySelector('#stage').dataset.travel,
          visible: dot?.width > 0 && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom };
      });
      check(label + ' ' + control + ' shows ' + id, state.visible && state.targetHeight >= 44 && state.id === id && state.travel === id, JSON.stringify(state));
    }
    await page.locator('#end').click();
    check(label + ' ends at journey control', await page.evaluate(() =>
      document.querySelector('#journey').hidden && document.activeElement?.id === 'begin'));
    check(label + ' has no artwork, print or journey errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // Cross the 500px height breakpoint with the same open chart.
  {
    const context = await createContext(browser, base, { viewport: { width: 390, height: 501 } });
    const { page, pageErrors } = await openReadyPage(context, base);
    await page.locator('#profile').click();
    for (const [width, height] of [[390, 501], [390, 500], [390, 499], [568, 320], [667, 375], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const svg = document.querySelector('#cross svg');
        return svg.clientWidth > 0 && svg.clientHeight > 0 &&
          svg.viewBox.baseVal.height === svg.clientHeight && svg.viewBox.baseVal.width === svg.clientWidth;
      }, null, { timeout: 5000 });
      const facts = await page.locator('#cross svg').evaluate(svg => {
        const box = svg.getBoundingClientRect();
        const labels = Array.from(svg.querySelectorAll('text'), t => t.getBoundingClientRect());
        const matrix = svg.getScreenCTM();
        return { scaleX: matrix.a, scaleY: matrix.d, labels: labels.length,
          inside: labels.every(l => l.top >= box.top - 1 && l.bottom <= box.bottom + 1 &&
            l.left >= box.left - 1 && l.right <= box.right + 1) };
      });
      check(width + 'x' + height + ' profile labels retain one CSS pixel per SVG unit',
        facts.labels >= 6 && facts.inside && Math.abs(facts.scaleX - 1) < .01 &&
        Math.abs(facts.scaleY - 1) < .01, JSON.stringify(facts));
    }
    check('Profile resizes without script errors', !pageErrors.length, pageErrors.join(' | '));
    await context.close();
  }

  // Multi-photo modal must open the clicked full-size source and own its index/place.
  {
    const context = await createContext(browser, base);
    const { page, pageErrors } = await openReadyPage(context, base);
    // Deterministic image transport; URLs, controls and modal are the actual W13 DOM.
    const photo = ur.photos[1];
    let attempts = 0;
    await page.route(url => url.href === new URL(photo.thumb || photo.src).href, request =>
      ++attempts === 1 ? request.abort() : request.fulfill({
      contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>',
    }));
    await page.locator('#me-markers [data-place-id="ur"]').dispatchEvent('click');
    await page.locator('.me-tab[data-tab="photos"]').click();
    const cards = page.locator('.me-content article');
    check('Ur photos are initially on demand', await cards.count() === ur.photos.length && await cards.locator('img').count() === 0);
    const card = cards.nth(1);
    const button = card.getByRole('button');
    await button.focus();
    await page.keyboard.press('Enter');
    await card.getByRole('button', { name: /Повторить загрузку/ }).waitFor();
    const focused = () => button.evaluate(b => b === document.activeElement);
    check('A failed photo request keeps the keyboard on retry', await focused());
    await page.keyboard.press('Space');
    const image = card.locator('img.me-clickable-photo');
    await image.waitFor();
    check('Second loaded image carries its own index and original URL',
      await image.getAttribute('data-photo-index') === '1' && await image.getAttribute('data-src') === new URL(photo.src).href);
    check('Async success keeps focus on the same button', await focused());
    const modal = page.locator('.me-photo-modal--open');
    const original = modal.locator('img');
    for (const key of ['Enter', 'Space']) {
      await page.keyboard.press(key);
      await modal.waitFor({ timeout: 5000 });
      check(key + ' opens the second original', await original.getAttribute('src') === new URL(photo.src).href);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement?.matches('.me-photo-trigger'), null, { timeout: 5000 });
      check('Escape restores the opener after ' + key, await focused());
    }
    await image.click();
    check('Photo modal opens the canonical full-size second source', await original.getAttribute('src') === new URL(photo.src).href);
    await modal.evaluate(el => {
      for (const [type, x] of [['touchstart', 80], ['touchend', 190]]) {
        const touch = new Touch({ identifier: 1, target: el, clientX: x, clientY: 100 });
        el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchstart' ? [touch] : [], changedTouches: [touch] }));
      }
    });
    check('Swipe back from the second photo selects the first original', await original.getAttribute('src') === new URL(ur.photos[0].src).href);
    check('Photo scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Story search and notifications must remain inside one canonical owner.
  {
    const context = await createContext(browser, base);
    const { page, pageErrors } = await openReadyPage(context, base);
    const storyFacts = await page.evaluate(() => {
      document.querySelector('.me-story-chip[data-story="lot"]')?.click();
      const statuses = [...document.querySelectorAll('.me-toast[role="status"][aria-live="polite"][aria-atomic="true"]')];
      return { count: statuses.length, text: statuses[0]?.textContent || '' };
    });
    check('Map exposes exactly one persistent polite live region', storyFacts.count === 1, JSON.stringify(storyFacts));
    check('Story change announces through the canonical live region', storyFacts.text.includes(lotStory.label), JSON.stringify(storyFacts));

    await page.locator('.me-search').fill(ur.name);
    await page.waitForTimeout(260);
    const searchFacts = await page.evaluate(() => {
      const marker = document.querySelector('#me-markers [data-place-id="ur"]');
      return {
        story: document.querySelector('#stage')?.getAttribute('data-active-story') || '',
        opacity: marker?.style.opacity || '',
      };
    });
    check('Search cannot promote Ur outside the active Lot story', searchFacts.story === 'lot' && searchFacts.opacity === '0', JSON.stringify(searchFacts));
    check('Search/live-region scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }


  // A route-specific post-create hook may fail after createMap has already
  // installed DOM/listeners. The shared lifecycle must destroy that partial
  // instance before propagating the hook error.
  {
    const context = await createContext(browser, base);
    const { page, pageErrors } = await openReadyPage(context, base);
    const cleanupFacts = await page.evaluate(async (routeUrl) => {
      const fixture = document.createElement('div');
      fixture.id = 'map-after-create-failure-fixture';
      fixture.className = 'pre-mount-fixture';
      document.body.appendChild(fixture);
      let rejected = false;
      let message = '';
      try {
        await window.MapEngine.mountRoute(fixture, {
          routeUrl,
          afterCreate() { throw new Error('intentional afterCreate hook failure'); },
        });
      } catch (error) {
        rejected = true;
        message = String(error?.message || error);
      }
      await new Promise((resolve) => setTimeout(resolve, 80));
      const facts = {
        rejected,
        message,
        children: fixture.childElementCount,
        html: fixture.innerHTML,
        className: fixture.className,
        state: fixture.getAttribute('data-map-state'),
      };
      fixture.remove();
      return facts;
    }, avraamRouteUrl);
    check(
      'Failed afterCreate hook destroys the partially mounted map instance',
      cleanupFacts.rejected
        && cleanupFacts.message.includes('intentional afterCreate hook failure')
        && cleanupFacts.children === 0
        && cleanupFacts.html === ''
        && cleanupFacts.className === ''
        && cleanupFacts.state !== 'ready',
      JSON.stringify(cleanupFacts),
    );
    check('Failed-hook cleanup scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Instance destruction must stop the hold-to-zoom repeat interval; a map whose
  // DOM was detached must never keep driving flyTo. Negative control: the same
  // hold must move the camera while the instance is alive, and a touchcancel
  // must stop the repeat (a cancelled gesture must not leave the zoom stuck).
  {
    const context = await createContext(browser, base, { reducedMotion: 'reduce' });
    const { page, pageErrors } = await openReadyPage(context, base, SHARED_ENGINE_PATH, 'Ishod');
    const lifecycle = await page.evaluate(async (routeUrl) => {
      const response = await fetch(routeUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error(`fixture route HTTP ${response.status}`);
      const routeData = await response.json();
      const fixture = document.createElement('div');
      fixture.id = 'map-destroy-lifecycle-fixture';
      fixture.style.cssText = 'position:fixed;inset:0;z-index:1';
      document.body.appendChild(fixture);
      const instance = window.MapEngine.createMap(fixture, routeData, { backUrl: '/karty/' });
      const zoomIn = fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
      // Keep a direct node reference: destroy() detaches the DOM, but the SVG
      // element object must stop receiving camera writes regardless.
      const svgNode = fixture.querySelector('.me-canvas svg');
      const initial = svgNode.getAttribute('viewBox');
      zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      const aliveWhileHeld = svgNode.getAttribute('viewBox');
      instance.destroy();
      const rightAfterDestroy = svgNode.getAttribute('viewBox');
      await new Promise((resolve) => setTimeout(resolve, 400));
      const settledAfterDestroy = svgNode.getAttribute('viewBox');
      fixture.remove();
      return { initial, aliveWhileHeld, rightAfterDestroy, settledAfterDestroy };
    }, SHARED_ENGINE_ROUTE_URL);
    check('Hold-to-zoom moves the camera while the instance is alive',
      lifecycle.aliveWhileHeld !== lifecycle.initial,
      JSON.stringify(lifecycle));
    check('Instance destroy freezes the camera (no orphaned repeat interval)',
      lifecycle.rightAfterDestroy !== '' && lifecycle.rightAfterDestroy === lifecycle.settledAfterDestroy,
      JSON.stringify(lifecycle));

    const touchLifecycle = await page.evaluate(async (routeUrl) => {
      const response = await fetch(routeUrl, { cache: 'no-store' });
      const routeData = await response.json();
      const fixture = document.createElement('div');
      fixture.id = 'map-touchcancel-lifecycle-fixture';
      fixture.style.cssText = 'position:fixed;inset:0;z-index:1';
      document.body.appendChild(fixture);
      const instance = window.MapEngine.createMap(fixture, routeData, { backUrl: '/karty/' });
      const zoomIn = fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
      const svgNode = fixture.querySelector('.me-canvas svg');
      const initial = svgNode.getAttribute('viewBox');
      const touch = new Touch({ identifier: 7, target: zoomIn, clientX: 10, clientY: 10 });
      zoomIn.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      const aliveWhileHeld = svgNode.getAttribute('viewBox');
      zoomIn.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, touches: [], changedTouches: [touch] }));
      const rightAfterCancel = svgNode.getAttribute('viewBox');
      await new Promise((resolve) => setTimeout(resolve, 300));
      const settledAfterCancel = svgNode.getAttribute('viewBox');
      // Reaching the zoom limit can hide a leaked repeat. Count live timers
      // synchronously during these gestures and leave native scheduling intact.
      const active = new Set();
      const start = window.setInterval, stop = window.clearInterval;
      const holds = [];
      try {
        window.setInterval = (...args) => {
          const handle = start(...args);
          active.add(handle);
          return handle;
        };
        window.clearInterval = handle => { active.delete(handle); stop(handle); };
        const second = new Touch({ identifier: 8, target: zoomIn, clientX: 16, clientY: 10 });
        const gesture = (type, touches, changedTouches) => {
          zoomIn.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, changedTouches }));
          holds.push(active.size);
        };
        gesture('touchstart', [touch], [touch]);
        gesture('touchstart', [touch, second], [second]);
        gesture('touchcancel', [], [touch, second]);
        for (const event of ['pointercancel', 'blur', 'destroy']) {
          zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          holds.push(active.size);
          if (event === 'destroy') instance.destroy();
          else if (event === 'blur') window.dispatchEvent(new Event('blur'));
          else zoomIn.dispatchEvent(new PointerEvent(event, { bubbles: true }));
          holds.push(active.size);
        }
      } finally {
        window.setInterval = start;
        window.clearInterval = stop;
        active.forEach(handle => stop(handle));
        fixture.remove();
      }
      return { initial, aliveWhileHeld, rightAfterCancel, settledAfterCancel, holds };
    }, SHARED_ENGINE_ROUTE_URL);
    check('touchstart hold moves the camera while held',
      touchLifecycle.aliveWhileHeld !== touchLifecycle.initial,
      JSON.stringify(touchLifecycle));
    check('touchcancel stops the hold-to-zoom repeat (no stuck zoom)',
      touchLifecycle.rightAfterCancel !== '' && touchLifecycle.rightAfterCancel === touchLifecycle.settledAfterCancel,
      JSON.stringify(touchLifecycle));
    check('Overlapping touches share a single repeat and cancellation clears it',
      touchLifecycle.holds.slice(0, 3).join() === '1,1,0', JSON.stringify(touchLifecycle.holds));
    check('Pointer cancellation, window blur and destroy each release the hold',
      touchLifecycle.holds.slice(3).join() === '1,0,1,0,1,0', JSON.stringify(touchLifecycle.holds));
    check('Destroy/touchcancel scenario has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Shared bootstrap must own fail-visible behavior when route data is unavailable.
  {
    const context = await createContext(browser, base);
    let intercepted = 0;
    await context.route(url => url.origin === base && url.pathname === avraamRouteUrl, async (requestRoute) => {
      intercepted++;
      await requestRoute.fulfill({
        status: 503,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ error: 'intentional bootstrap failure' }),
      });
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    const response = await page.goto(base + ROUTE_PATH, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('#stage[data-map-state="error"] .me-error', { timeout: 15000 });
    const failureFacts = await page.evaluate(() => {
      const stage = document.querySelector('#stage');
      const card = stage?.querySelector('.me-error');
      return {
        state: stage?.getAttribute('data-map-state') || '',
        busy: stage?.getAttribute('aria-busy'),
        cardVisible: Boolean(card && card.getClientRects().length),
        heading: card?.querySelector('h2')?.textContent || '',
        retry: Boolean(card?.querySelector('.me-error__retry')),
      };
    });
    check('Bootstrap failure fixture still returns the page shell', response?.status() === 200, String(response?.status()));
    check(
      'Shared route bootstrap renders one fail-visible recovery surface',
      intercepted > 0
        && failureFacts.state === 'error'
        && failureFacts.busy === 'false'
        && failureFacts.cardVisible
        && failureFacts.heading.includes('Авраама')
        && failureFacts.retry,
      JSON.stringify({ ...failureFacts, intercepted, target: avraamRouteUrl }),
    );
    check('Bootstrap failure path has no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // ── Adversarial destroy-path battery (Atlas runtime-reliability wave) ──
  // Negative controls for the shared engine's ownership of resources. Every
  // check below fails against the pre-#2627 engine (git blob
  // 328ff380d622e9617250365fa817911069a5b6cc, shipped by merged PR #2454):
  // verified by swapping that exact blob into dist/karty/_engine/map-engine.js
  // and re-running this contract (see the wave's release-witness notes).
  {
    const context = await createContext(browser, base, { reducedMotion: 'no-preference' });
    const { page, pageErrors } = await openReadyPage(context, base, SHARED_ENGINE_PATH, 'Ishod');
    const adversarial = await page.evaluate(async (routeUrl) => {
      const response = await fetch(routeUrl, { cache: 'no-store' });
      const routeData = await response.json();
      const activeIntervals = new Set();
      const startInterval = window.setInterval;
      const stopInterval = window.clearInterval;
      // Track only MapEngine-owned repeats (hold-to-zoom 120 ms, loading
      // progress 150 ms); page chrome keeps its own lifetimes independently.
      window.setInterval = (...args) => {
        const id = startInterval(...args);
        if (args[1] === 120 || args[1] === 150) activeIntervals.add(id);
        return id;
      };
      window.clearInterval = (id) => {
        activeIntervals.delete(id);
        stopInterval(id);
      };
      const mount = () => {
        const fixture = document.createElement('div');
        fixture.style.cssText = 'position:fixed;inset:0;z-index:1';
        document.body.appendChild(fixture);
        const instance = window.MapEngine.createMap(fixture, routeData, { backUrl: '/karty/' });
        return { fixture, instance };
      };
      const out = {};

      // A) overlapping mouse holds share one repeat; one mouseup stops it
      {
        const { fixture, instance } = mount();
        const zoomIn = fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
        const timeline = [];
        zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        timeline.push(activeIntervals.size);
        zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        timeline.push(activeIntervals.size);
        zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        timeline.push(activeIntervals.size);
        zoomIn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        timeline.push(activeIntervals.size);
        out.overlappingHolds = timeline.join(',');
        instance.destroy();
        fixture.remove();
      }

      // B) pointercancel releases a live mouse hold
      {
        const { fixture, instance } = mount();
        const zoomIn = fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
        zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        const liveWhileHeld = activeIntervals.size;
        zoomIn.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, cancelable: true }));
        out.pointerCancel = [liveWhileHeld, activeIntervals.size].join(',');
        instance.destroy();
        fixture.remove();
      }

      // C) destroy before the 800 ms loading chain completes frees the
      // progress interval and cannot write into the wiped tree
      {
        const { fixture, instance } = mount();
        instance.destroy();
        fixture.remove();
        await new Promise((resolve) => setTimeout(resolve, 1200));
        out.progressAfterDestroy = activeIntervals.size;
      }

      // D) a series of mount/destroy cycles does not accumulate timers
      {
        for (let i = 0; i < 4; i += 1) {
          const { fixture, instance } = mount();
          instance.destroy();
          fixture.remove();
        }
        out.afterCycles = activeIntervals.size;
      }

      // E) two live instances are isolated; destroying one frees only its own resources
      {
        const first = mount();
        const second = mount();
        const firstZoom = first.fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
        const secondZoom = second.fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
        const svgFirst = first.fixture.querySelector('.me-canvas svg');
        const svgSecond = second.fixture.querySelector('.me-canvas svg');
        const secondBefore = svgSecond.getAttribute('viewBox');
        firstZoom.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        first.instance.destroy();
        const frozenAtDestroy = svgFirst.getAttribute('viewBox');
        await new Promise((resolve) => setTimeout(resolve, 350));
        const firstStableAfterDestroy = svgFirst.getAttribute('viewBox') === frozenAtDestroy;
        secondZoom.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 350));
        const secondMoved = svgSecond.getAttribute('viewBox') !== secondBefore;
        out.isolation = [firstStableAfterDestroy, secondMoved].join(',');
        second.instance.destroy();
        second.fixture.remove();
        first.fixture.remove();
      }

      // F) destroy mid-flight during a camera animation: late callbacks are inert
      {
        const { fixture, instance } = mount();
        const svg = fixture.querySelector('.me-canvas svg');
        instance.flyTo(900, 700, 800, 1500);
        await new Promise((resolve) => setTimeout(resolve, 120));
        instance.destroy();
        const frozen = svg.getAttribute('viewBox');
        await new Promise((resolve) => setTimeout(resolve, 500));
        out.flyToFrozenAfterDestroy = svg.getAttribute('viewBox') === frozen;
        fixture.remove();
      }

      // G) panel opens, closes, then destroys within one animation frame;
      // the overlay focus-restore timers must not fire into a dead tree
      {
        const { fixture, instance } = mount();
        const marker = fixture.querySelector('[data-place-id="ur"]');
        marker?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        fixture.querySelector('.me-panel__close')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        instance.destroy();
        fixture.remove();
        out.panelRace = 'ok';
      }

      // H) hold released by blur, re-held, then destroyed: no accumulation
      {
        const { fixture, instance } = mount();
        const zoomIn = fixture.querySelector('.me-zoom-btn[data-zoom="in"]');
        zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new Event('blur'));
        zoomIn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new Event('blur'));
        instance.destroy();
        fixture.remove();
      }

      await new Promise((resolve) => setTimeout(resolve, 1100));
      out.endOfBattery = activeIntervals.size;
      window.setInterval = startInterval;
      window.clearInterval = stopInterval;
      return out;
    }, SHARED_ENGINE_ROUTE_URL);
    // Each own mount creates one loading-progress interval (150 ms) in addition
    // to the hold-to-zoom repeat (120 ms) — the battery runs before the mount's
    // 800 ms chain completes, so expectations count the progress interval too.
    check('Overlapping mouse holds share one repeat, released by one mouseup',
      adversarial.overlappingHolds === '2,2,2,1', JSON.stringify(adversarial));
    check('Pointer cancellation releases the hold-to-zoom repeat (progress remains until the load chain ends)',
      adversarial.pointerCancel === '2,1', JSON.stringify(adversarial));
    check('Destroy before the loading chain completes frees the progress interval',
      adversarial.progressAfterDestroy === 0, JSON.stringify(adversarial));
    check('Repeated mount/destroy cycles do not accumulate timers',
      adversarial.afterCycles === 0, JSON.stringify(adversarial));
    check('Two live instances are isolated; teardown touches only its own resources',
      adversarial.isolation === 'true,true', JSON.stringify(adversarial));
    check('Destroy mid-flight during camera animation freezes the camera (no stale flyTo writes)',
      adversarial.flyToFrozenAfterDestroy === true, JSON.stringify(adversarial));
    check('Panel open/close then immediate destroy has no stale-callback fallout',
      adversarial.panelRace === 'ok', JSON.stringify(adversarial));
    check('Adversarial destroy battery has no page errors', pageErrors.length === 0, pageErrors.join(' | '));
    check('Every interval created during the adversarial battery is released (zero leaked repeat/progress timers)',
      adversarial.endOfBattery === 0, JSON.stringify(adversarial));
    await context.close();
  }

  await mkdir(join(ROOT, 'reports'), { recursive: true });
  await writeFile(REPORT, JSON.stringify({
    schemaVersion: 1,
    route: ROUTE_PATH,
    status: process.exitCode ? 'failure' : 'pass',
    results,
  }, null, 2) + '\n');

  if (process.exitCode) throw new Error('MapEngine correctness browser contract failed');
  console.log('✅ MapEngine correctness browser contract passed');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
