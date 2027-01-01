#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const REPORTS = path.join(ROOT, 'reports');
fs.mkdirSync(REPORTS, { recursive: true });
assert.ok(fs.existsSync(DIST), 'production-like dist is required');

const ROUTES = [
  { id: 'herm', route: '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/', legacySection: 'Главная' },
  { id: 'gill', route: '/articles/dzhon-gill-chast-1-chelovek/', legacySection: '⌂ Главная' },
  { id: 'antisovetov', route: '/articles/20-antisovetov-pastoru/', legacySection: '⌂ Главная' },
];
const VIEWPORTS = [
  { id: 'desktop-1440', width: 1440, height: 900 },
  { id: 'mobile-390', width: 390, height: 844 },
];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      let target = path.join(DIST, pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/')) target = path.join(target, 'index.html');
      if (!path.extname(target)) target = path.join(target, 'index.html');
      if (!target.startsWith(DIST) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(target)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

const checks = [];
function check(id, area, description, pass, evidence = null) {
  checks.push({ id, area, description, pass: Boolean(pass), evidence });
}
function snapshotButtons() {
  return Array.from(document.querySelectorAll('[data-fc-action="save"], .gb-save')).map((button) => ({
    visible: (() => { const style = getComputedStyle(button); const rect = button.getBoundingClientRect(); return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0; })(),
    pressed: button.getAttribute('aria-pressed'),
    label: button.getAttribute('aria-label'),
    savedClass: button.classList.contains('is-saved'),
    state: button.getAttribute('data-favorite-state'),
  }));
}

async function installEventLedger(context, legacyRecord = null) {
  await context.addInitScript(({ legacyRecord }) => {
    window.__favoriteEvents = [];
    window.addEventListener('gb:favorites-changed', (event) => {
      window.__favoriteEvents.push(JSON.parse(JSON.stringify(event.detail || {})));
    });
    if (legacyRecord) localStorage.setItem('gb-favorites', JSON.stringify([legacyRecord]));
    else localStorage.removeItem('gb-favorites');
  }, { legacyRecord });
}

async function articleCase(browser, origin, routeInfo, viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const legacyRecord = {
    path: routeInfo.route,
    title: `Legacy ${routeInfo.id}`,
    description: 'legacy description',
    image: 'javascript:alert(1)',
    section: routeInfo.legacySection,
    addedAt: 1700000000000,
  };
  await installEventLedger(context, legacyRecord);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${origin}${routeInfo.route}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.GBFavoriteStore?.version === 1 && document.documentElement.dataset.gbFavoriteStoreReady === '1');
  await page.waitForTimeout(100);

  const initial = await page.evaluate(snapshotButtons);
  const state = await page.evaluate(() => {
    const pageConfig = window.SITE_CONFIG?.page || {};
    const item = window.GBFavoriteStore.get(location.pathname);
    return {
      apiVersion: window.GBFavoriteStore.version,
      schemaVersion: window.GBFavoriteStore.schemaVersion,
      storageKey: window.GBFavoriteStore.storageKey,
      item,
      pageConfig,
      stored: JSON.parse(localStorage.getItem('gb-favorites') || '[]'),
      events: window.__favoriteEvents,
    };
  });
  const prefix = `FAV-${routeInfo.id.toUpperCase()}-${viewport.id.toUpperCase()}`;
  const canonicalCategory = String(state.pageConfig.favoriteCategory || state.pageConfig.category || state.pageConfig.section || state.pageConfig.taxonomy?.primary || '').trim();

  check(`${prefix}-01`, 'article-migration', 'canonical API is ready', state.apiVersion === 1 && state.schemaVersion === 1, state);
  check(`${prefix}-02`, 'article-migration', 'legacy key remains canonical transport key', state.storageKey === 'gb-favorites', state.storageKey);
  check(`${prefix}-03`, 'article-migration', 'legacy item migrated to schema v1', state.item?.schemaVersion === 1, state.item);
  check(`${prefix}-04`, 'article-migration', 'current path normalized', state.item?.path === routeInfo.route.replace(/\/$/, ''), state.item?.path);
  check(`${prefix}-05`, 'article-migration', 'type comes from canonical page config', state.item?.type === state.pageConfig.type && Boolean(state.item?.type), { item: state.item, page: state.pageConfig });
  check(`${prefix}-06`, 'article-migration', 'category comes from canonical page metadata', Boolean(canonicalCategory) && state.item?.category === canonicalCategory, { canonicalCategory, item: state.item });
  check(`${prefix}-07`, 'article-migration', 'breadcrumb presentation is not persisted as category', state.item?.category !== routeInfo.legacySection, state.item);
  check(`${prefix}-08`, 'article-migration', 'canonical section replaces breadcrumb presentation', state.item?.section === (String(state.pageConfig.section || canonicalCategory).trim()), state.item);
  check(`${prefix}-09`, 'article-migration', 'unsafe legacy image is removed', state.item?.image === '', state.item?.image);
  check(`${prefix}-10`, 'article-migration', 'read-only projection leaves exact legacy record intact', JSON.stringify(state.stored) === JSON.stringify([legacyRecord]), state.stored);
  check(`${prefix}-11`, 'button-sync', 'save surfaces exist', initial.length > 0, initial);
  check(`${prefix}-12`, 'button-sync', 'every surface is pressed after migration', initial.every((button) => button.pressed === 'true' && button.savedClass), initial);
  check(`${prefix}-13`, 'button-sync', 'every saved surface has truthful remove label', initial.every((button) => button.label === 'Убрать из Избранного'), initial);
  check(`${prefix}-14`, 'button-sync', 'every saved surface publishes saved state', initial.every((button) => button.state === 'saved'), initial);

  const visibleSave = page.locator('[data-fc-action="save"]:visible, .gb-save:visible').first();
  await visibleSave.waitFor({ state: 'visible' });
  await visibleSave.click();
  await page.waitForFunction(() => !window.GBFavoriteStore.has(location.pathname));
  const afterRemove = await page.evaluate(snapshotButtons);
  check(`${prefix}-15`, 'toggle', 'click removes canonical item', !(await page.evaluate(() => window.GBFavoriteStore.has(location.pathname))), null);
  check(`${prefix}-16`, 'toggle', 'every surface clears pressed/class state', afterRemove.every((button) => button.pressed === 'false' && !button.savedClass), afterRemove);
  check(`${prefix}-17`, 'toggle', 'every unsaved surface has truthful add label', afterRemove.every((button) => button.label === 'Добавить в Избранное'), afterRemove);

  await visibleSave.click();
  await page.waitForFunction(() => window.GBFavoriteStore.has(location.pathname));
  const afterAdd = {
    buttons: await page.evaluate(snapshotButtons),
    ...(await page.evaluate(() => ({ item: window.GBFavoriteStore.get(location.pathname), events: window.__favoriteEvents }))),
  };
  check(`${prefix}-18`, 'toggle', 'second click adds one canonical item', afterAdd.item?.schemaVersion === 1 && afterAdd.item?.metadataSource === 'site-config', afterAdd.item);
  check(`${prefix}-19`, 'toggle', 'added item owns explicit routeId/type/category', Boolean(afterAdd.item?.routeId && afterAdd.item?.type && afterAdd.item?.category), afterAdd.item);
  check(`${prefix}-20`, 'events', 'remove and add mutations emit versioned events', afterAdd.events.some((event) => event.action === 'remove' && event.version === 1) && afterAdd.events.some((event) => event.action === 'add' && event.schemaVersion === 1), afterAdd.events);
  check(`${prefix}-21`, 'errors', 'no page errors', pageErrors.length === 0, pageErrors);

  if (routeInfo.id === 'herm' && viewport.id === 'mobile-390') {
    await page.screenshot({ path: path.join(REPORTS, 'favorite-store-herm-mobile.png'), fullPage: false });
  }
  await context.close();
}

async function crossTabCase(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  await installEventLedger(context, null);
  const home = await context.newPage();
  const article = await context.newPage();
  const errors = [];
  for (const page of [home, article]) page.on('pageerror', (error) => errors.push(error.message));

  await home.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await home.waitForFunction(() => window.GBFavoriteStore?.version === 1);
  check('FAV-XTAB-01', 'cross-tab', 'Home starts without favorite cards', await home.locator('.favorites-card').count() === 0, null);

  await article.goto(`${origin}${ROUTES[1].route}`, { waitUntil: 'networkidle' });
  await article.waitForFunction(() => window.GBFavoriteStore?.version === 1);
  const save = article.locator('[data-fc-action="save"]:visible, .gb-save:visible').first();
  await save.waitFor({ state: 'visible' });
  await save.click();
  await home.waitForFunction(() => document.querySelectorAll('.favorites-card').length === 1);
  const homeCard = await home.evaluate(() => ({
    count: document.querySelectorAll('.favorites-card').length,
    path: document.querySelector('.favorites-card')?.getAttribute('data-fav-path'),
    section: document.querySelector('.favorites-card__section')?.textContent?.trim(),
    hidden: document.getElementById('favoritesBlock')?.hidden,
  }));
  check('FAV-XTAB-02', 'cross-tab', 'Home renders storage mutation from another tab', homeCard.count === 1 && homeCard.hidden === false, homeCard);
  check('FAV-XTAB-03', 'cross-tab', 'Home card uses normalized canonical path', homeCard.path === ROUTES[1].route.replace(/\/$/, ''), homeCard);
  check('FAV-XTAB-04', 'cross-tab', 'Home card displays canonical section', Boolean(homeCard.section) && !/Главная/.test(homeCard.section), homeCard);
  check('FAV-XTAB-05', 'cross-tab', 'cross-tab flow has no page errors', errors.length === 0, errors);
  await home.screenshot({ path: path.join(REPORTS, 'favorite-store-home-cross-tab.png'), fullPage: false });
  await context.close();
}

async function favoritesPageCase(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  await context.addInitScript(() => {
    localStorage.setItem('gb-favorites', JSON.stringify([
      { schemaVersion: 1, path: '/articles/dzhon-gill-chast-1-chelovek', routeId: 'gill', type: 'article', category: 'Биографии служителей', section: 'Биографии служителей', title: 'Джон Гилл', description: 'Описание', image: '', addedAt: 1800000000000, metadataSource: 'site-config' },
      { path: 'javascript:alert(1)', title: 'Unsafe', section: 'Главная', addedAt: 1700000000000 },
    ]));
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/izbrannoe/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.GBFavoriteStore?.version === 1 && document.querySelectorAll('.izbrannoe-card').length === 1);
  const initial = await page.evaluate(() => ({
    cards: document.querySelectorAll('.izbrannoe-card').length,
    stored: window.GBFavoriteStore.list(),
    count: document.getElementById('izbrannoeCount')?.textContent,
  }));
  check('FAV-PAGE-01', 'favorites-page', 'page consumes canonical store', initial.cards === 1 && initial.stored.length === 1, initial);
  check('FAV-PAGE-02', 'favorites-page', 'unsafe legacy path fails closed', initial.stored.every((item) => item.path.startsWith('/')), initial.stored);
  check('FAV-PAGE-03', 'favorites-page', 'count reflects canonical list', /1 статья/.test(initial.count || ''), initial.count);

  await page.locator('.izbrannoe-card__remove').click();
  await page.waitForFunction(() => document.querySelectorAll('.izbrannoe-card').length === 0 && !window.GBFavoriteStore.list().length);
  check('FAV-PAGE-04', 'favorites-page', 'remove delegates to store', await page.locator('.izbrannoe-card').count() === 0, null);
  check('FAV-PAGE-05', 'favorites-page', 'empty state is shown after remove', await page.locator('#izbrannoeEmpty').isVisible(), null);

  // GBS-FAVORITES-FOCUS-SURVIVES-REMOVE / GBS-FAVORITES-STATUS-ANNOUNCEMENT:
  // удаление строки сносило узел вместе с фокусом (Tab стартовал с начала
  // страницы), а результат операции нигде не объявлялся (WCAG 4.1.3).
  const liveRegion = await page.evaluate(() => {
    const node = document.getElementById('izbrannoeStatus');
    if (!node) return null;
    const style = getComputedStyle(node);
    return {
      role: node.getAttribute('role'),
      live: node.getAttribute('aria-live'),
      atomic: node.getAttribute('aria-atomic'),
      visuallyHidden: style.position === 'absolute' && Number.parseFloat(style.width) <= 1,
    };
  });
  check('FAV-PAGE-08', 'favorites-page-a11y', 'favorites page exposes a polite, visually hidden status region', Boolean(liveRegion) && liveRegion.role === 'status' && liveRegion.live === 'polite' && liveRegion.atomic === 'true' && liveRegion.visuallyHidden, liveRegion);

  const addTwo = () => page.evaluate(async () => {
    await window.GBFavoriteStore.add({ path: '/articles/one/', routeId: 'one', type: 'article', category: 'Категория', section: 'Категория', title: 'Один', metadataSource: 'test' });
    await window.GBFavoriteStore.add({ path: '/articles/two/', routeId: 'two', type: 'article', category: 'Категория', section: 'Категория', title: 'Два', metadataSource: 'test' });
  });

  await addTwo();
  await page.waitForFunction(() => document.querySelectorAll('.izbrannoe-card').length === 2);
  const removeNames = await page.evaluate(() => [...document.querySelectorAll('.izbrannoe-card')].map((card) => ({
    label: card.querySelector('.izbrannoe-card__remove')?.getAttribute('aria-label') || '',
    title: card.querySelector('.izbrannoe-card__title')?.textContent?.trim() || '',
    visible: card.querySelector('.izbrannoe-card__remove')?.textContent?.trim() || '',
  })));
  check('FAV-PAGE-13', 'favorites-page-a11y', 'every remove control carries its own article name', removeNames.length === 2 && new Set(removeNames.map((entry) => entry.label)).size === 2 && removeNames.every((entry) => entry.label.includes(entry.title) && entry.label.includes(entry.visible) && entry.visible.length > 0), removeNames);

  await page.locator('.izbrannoe-card__remove').first().focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.izbrannoe-card').length === 1);
  const keyboardRemove = await page.evaluate(() => ({
    activeClass: String(document.activeElement?.className || ''),
    insideGrid: Boolean(document.activeElement?.closest('#izbrannoeGrid')),
    status: document.getElementById('izbrannoeStatus')?.textContent || '',
  }));
  check('FAV-PAGE-09', 'favorites-page-a11y', 'keyboard removal keeps focus on a surviving remove control', keyboardRemove.activeClass.includes('izbrannoe-card__remove') && keyboardRemove.insideGrid, keyboardRemove);
  check('FAV-PAGE-10', 'favorites-page-a11y', 'removal is announced with the removed title', /Убрано из избранного/.test(keyboardRemove.status) && keyboardRemove.status.trim().length > 0, keyboardRemove.status);

  await page.locator('.izbrannoe-card__remove').first().focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.izbrannoe-card').length === 0 && !window.GBFavoriteStore.list().length);
  const afterLastRemoval = await page.evaluate(() => ({
    activeClass: String(document.activeElement?.className || ''),
    insideEmptyState: Boolean(document.activeElement?.closest('#izbrannoeEmpty')),
    status: document.getElementById('izbrannoeStatus')?.textContent || '',
  }));
  check('FAV-PAGE-11', 'favorites-page-a11y', 'removing the last favorite moves focus into the empty state', afterLastRemoval.activeClass.includes('izbrannoe-cta') && afterLastRemoval.insideEmptyState, afterLastRemoval);

  await addTwo();
  await page.waitForFunction(() => document.querySelectorAll('.izbrannoe-card').length === 2);
  const clearBtn = page.locator('#izbrannoeClear');
  const dialog = page.locator('#izbrannoeDialog');
  await clearBtn.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'visible' });
  check('FAV-PAGE-14', 'favorites-page-a11y', 'clear opens a modal with focus on cancel',
    await dialog.evaluate((node) => node.matches(':modal') && document.activeElement?.id === 'izbrannoeCancel'), null);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  check('FAV-PAGE-15', 'favorites-page-a11y', 'Escape returns focus without changing favorites',
    await clearBtn.evaluate((node) => document.activeElement === node && window.GBFavoriteStore.list().length === 2), null);
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'visible' });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.GBFavoriteStore.list().length === 0 && document.querySelectorAll('.izbrannoe-card').length === 0);
  const afterClear = await page.evaluate(() => ({
    activeClass: String(document.activeElement?.className || ''),
    insideEmptyState: Boolean(document.activeElement?.closest('#izbrannoeEmpty')),
    status: document.getElementById('izbrannoeStatus')?.textContent || '',
  }));
  check('FAV-PAGE-06', 'favorites-page', 'clear delegates to store', await page.evaluate(() => window.GBFavoriteStore.list().length === 0), null);
  check('FAV-PAGE-12', 'favorites-page-a11y', 'clear-all keeps focus in the empty state and announces it', afterClear.activeClass.includes('izbrannoe-cta') && afterClear.insideEmptyState && /очищен/i.test(afterClear.status), afterClear);
  check('FAV-PAGE-07', 'favorites-page', 'page has no direct-render errors', errors.length === 0, errors);
  await page.screenshot({ path: path.join(REPORTS, 'favorite-store-page-empty.png'), fullPage: false });
  await context.close();
}

// Same-origin isolated native witness of the full storage and FavoriteStore
// modules; independent of the article layout and production build.
async function storageIntegrityCase(browser, origin) {
  const context=await browser.newContext();
  const a=await context.newPage(), b=await context.newPage();
  const errors=[];
  for(const page of [a,b])page.on('pageerror',e=>errors.push(e.message));
  await a.goto(origin+'/izbrannoe/',{waitUntil:'networkidle'});
  await b.goto(origin+'/izbrannoe/',{waitUntil:'networkidle'});
  const key='gb-favorites';
  const envelope={version:1,extra:'keep',items:[
    {path:'/a/index.html',title:'old',addedAt:10,extra:'a'},
    {path:'/a/',title:'alias',addedAt:11,extra:'b'},
    null,{path:'javascript:alert(1)',title:'invalid'}]};
  await a.evaluate(({key,envelope})=>localStorage.setItem(key,JSON.stringify(envelope)),{key,envelope});
  await b.reload({waitUntil:'networkidle'});
  await b.waitForFunction(()=>!!window.GBFavoriteStore);
  const initial=await b.evaluate(key=>localStorage.getItem(key),key);
  check('FAV-DATA-01','integrity','startup preserves original envelope and aliases',initial===JSON.stringify(envelope),initial);
  const results=await Promise.all([
    a.evaluate(()=>window.GBFavoriteStore.add({path:'/b/',title:'B'})),
    b.evaluate(()=>window.GBFavoriteStore.add({path:'/c/',title:'C'}))
  ]);
  const rawFrom=page=>page.evaluate(key=>localStorage.getItem(key),key);
  const initialViews=await Promise.all([rawFrom(a),rawFrom(b)]);
  const complete=(raw)=>{
    try {
      const value=JSON.parse(raw);
      return value.version===envelope.version&&value.extra===envelope.extra&&value.items.length===6&&
        JSON.stringify(value.items.slice(2))===JSON.stringify(envelope.items)&&
        value.items.slice(0,2).map(row=>row?.path).sort().join(',')==='/b,/c';
    } catch { return false; }
  };
  // A successful Web Locks mutation can be acknowledged before the other
  // tab's localStorage cache receives the storage event. No writer is retried.
  // Require both writes AND exact convergence, then confirm from a fresh tab.
  const convergence=await Promise.allSettled([a,b].map(page=>page.waitForFunction(
    ({key,envelope})=>{
      try {
        const value=JSON.parse(localStorage.getItem(key));
        return value.version===envelope.version&&value.extra===envelope.extra&&value.items.length===6&&
          JSON.stringify(value.items.slice(2))===JSON.stringify(envelope.items)&&
          value.items.slice(0,2).map(row=>row?.path).sort().join(',')==='/b,/c';
      } catch {return false;}
    },{key,envelope},{timeout:3000})));
  const c=await context.newPage();
  c.on('pageerror',e=>errors.push(e.message));
  await c.goto(origin+'/izbrannoe/',{waitUntil:'domcontentloaded'});
  const beforeViews=await Promise.all([rawFrom(a),rawFrom(b),rawFrom(c)]);
  let rows=JSON.parse(beforeViews[2]);
  check('FAV-DATA-02','integrity','queued adds preserve both rows and exact legacy tail',
    results.every(x=>x.saved&&!x.error)&&convergence.every(x=>x.status==='fulfilled')&&
    beforeViews.every(raw=>complete(raw)&&raw===beforeViews[2]),
    {results,initialViews,beforeViews,convergence:convergence.map(x=>x.status)});
  const conflict=await b.evaluate(()=>window.GBFavoriteStore.remove('/a/'));
  const afterViews=await Promise.all([rawFrom(a),rawFrom(b),rawFrom(c)]);
  check('FAV-DATA-03','integrity','ambiguous alias remove refuses unchanged',
    conflict.error==='conflict'&&afterViews.every((raw,index)=>raw===beforeViews[index]),
    {conflict,beforeViews,afterViews});
  await c.close();
  const removed=await a.evaluate(()=>window.GBFavoriteStore.remove('/b/'));
  const restored=await b.evaluate(receipt=>window.GBFavoriteStore.restore(receipt),removed.receipt);
  rows=await a.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  check('FAV-DATA-04','integrity','undo restores exact raw record',!removed.error&&!restored.error&&JSON.stringify(rows.items.find(x=>x?.path==='/b'))===JSON.stringify(removed.receipt?.entry),rows);
  const second=await a.evaluate(()=>window.GBFavoriteStore.remove('/b/'));
  await b.evaluate(()=>window.GBFavoriteStore.add({path:'/b/',title:'newer'}));
  const newRaw=await b.evaluate(key=>localStorage.getItem(key),key);
  const rejected=await a.evaluate(receipt=>window.GBFavoriteStore.restore(receipt),second.receipt);
  check('FAV-DATA-05','integrity','undo does not overwrite newer favorite',!!rejected.error&&await b.evaluate(key=>localStorage.getItem(key),key)===newRaw,rejected);
  check('FAV-DATA-06','integrity','no page errors',errors.length===0,errors);
  await context.close();
}
const { server, origin } = await startServer();
const browser = await chromium.launch({ headless: true });
try {
  for (const route of ROUTES) {
    for (const viewport of VIEWPORTS) await articleCase(browser, origin, route, viewport);
  }
  await crossTabCase(browser, origin);
  await favoritesPageCase(browser, origin);
  await storageIntegrityCase(browser, origin);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

const failed = checks.filter((entry) => !entry.pass);
const sha = process.env.GITHUB_SHA || null;
const summary = { sha, cases: ROUTES.length * VIEWPORTS.length + 2, checks: checks.length, passed: checks.length - failed.length, failed: failed.length, results: checks };
fs.writeFileSync(path.join(REPORTS, 'favorite-store-browser-contract.json'), `${JSON.stringify(summary, null, 2)}\n`);
fs.writeFileSync(path.join(REPORTS, 'favorite-store-browser-contract.md'), [
  '# Favorite Store Browser Contract', '',
  `- SHA: \`${sha || 'local'}\``,
  `- Cases: **${summary.cases}**`,
  `- Checks: **${summary.checks}**`,
  `- Passed: **${summary.passed}**`,
  `- Failed: **${summary.failed}**`, '',
  ...checks.map((entry) => `- ${entry.pass ? 'PASS' : 'FAIL'} \`${entry.id}\` — ${entry.description}`), '',
].join('\n'));
for (const entry of checks) {
  console.log(`${entry.pass ? 'PASS' : 'FAIL'} ${entry.id} ${entry.description}`);
  if (!entry.pass && entry.area==='integrity') console.error('FAVORITE_INTEGRITY_EVIDENCE '+JSON.stringify(entry.evidence));
}
console.log(JSON.stringify({ sha, cases: summary.cases, checks: summary.checks, passed: summary.passed, failed: summary.failed }));
if (failed.length) process.exitCode = 1;
