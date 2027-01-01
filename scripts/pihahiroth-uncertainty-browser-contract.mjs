#!/usr/bin/env node
/** Browser, interaction and no-JS witness for the Pihahiroth uncertainty projection. */
import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const REPORTS = join(ROOT, 'reports', 'pihahiroth-uncertainty');
const ROUTE = '/karty/ishod/';
const EXPECTED_IDS = ['PH-CAND-NORTH', 'PH-CAND-BALLAH', 'PH-CAND-BITTER'];
const RETIRED_WAYPOINT_LABEL = 'Суэц (сев. переправа)';
const FORBIDDEN = ['Археологи нашли точное место перехода.', 'Рон Уайатт', 'Ron Wyatt', 'Нувейба', 'Nuweiba', 'точка привязана к маршрутной гипотезе'];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function routeFile(pathname) {
  const clean = decodeURIComponent(pathname.split('?')[0]).replace(/^\/+/, '');
  if (!clean) return join(DIST, 'index.html');
  if (extname(clean)) return join(DIST, clean);
  return join(DIST, clean, 'index.html');
}

async function serve() {
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url || '/', 'http://127.0.0.1').pathname;
      let file = routeFile(pathname);
      try {
        if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      } catch {}
      const body = await readFile(file);
      response.writeHead(200, {
        'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

const results = [];
const failures = [];
function check(profile, contract, condition, detail = '') {
  const row = { profile, contract, ok: Boolean(condition), detail: String(detail || '') };
  results.push(row);
  if (!condition) failures.push(row);
}

function errorDetail(error) {
  return error instanceof Error ? (error.stack || error.message) : String(error);
}

async function blockExternal(page, base) {
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) route.continue();
    else route.abort();
  });
}

async function inspectSignatureProjection(page) {
  const locator = page.locator('#me-signature');
  const count = await locator.count();
  if (count === 0) return { count, removed: true, text: '', childElementCount: 0 };
  const state = await locator.first().evaluate((node) => ({
    text: (node.textContent || '').trim(),
    childElementCount: node.childElementCount,
  }));
  return {
    count,
    ...state,
    removed: count === 1 && state.text === '' && state.childElementCount === 0,
  };
}

async function inspectWaypointProjection(page) {
  const container = page.locator('#me-waypoints');
  const count = await container.count();
  if (count === 0) return { count, removed: true, labels: [], waypointCount: 0 };
  const labels = (await page.locator('#me-waypoints > g text').allTextContents()).map((value) => value.trim()).filter(Boolean);
  return {
    count,
    labels,
    waypointCount: await page.locator('#me-waypoints > g').count(),
    removed: count === 1 && labels.length === 5 && !labels.includes(RETIRED_WAYPOINT_LABEL),
  };
}

async function enterInteractiveMap(page, profileId) {
  const loading = page.locator('.me-loading');
  if (await loading.count()) await loading.waitFor({ state: 'detached', timeout: 8_000 });
  const intro = page.locator('.me-intro');
  const introButton = page.locator('.me-intro__btn');
  if (await introButton.count()) {
    await introButton.click({ timeout: 10_000 });
    await intro.waitFor({ state: 'detached', timeout: 8_000 });
  }
  check(profileId, 'interaction:entry-overlays-cleared', await loading.count() === 0 && await intro.count() === 0);
}

function findExposedPoint(targetCorridor) {
  return targetCorridor.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const matrix = node.getScreenCTM?.();
      if (!matrix || rect.width <= 0 || rect.height <= 0) return null;
      const inverse = matrix.inverse();
      let fallback = null;
      const steps = 24;
      for (let row = 0; row < steps; row += 1) {
        for (let column = 0; column < steps; column += 1) {
          const x = rect.left + ((column + 0.5) / steps) * rect.width;
          const y = rect.top + ((row + 0.5) / steps) * rect.height;
          const local = new DOMPoint(x, y).matrixTransform(inverse);
          const inFill = typeof node.isPointInFill === 'function' && node.isPointInFill(local);
          const inStroke = typeof node.isPointInStroke === 'function' && node.isPointInStroke(local);
          if (!inFill && !inStroke) continue;
          const top = document.elementFromPoint(x, y);
          if (top !== node) continue;
          const point={x:Math.round(x),y:Math.round(y),row,column,topTag:top.tagName};
          if(document.elementFromPoint(point.x,point.y)!==node)continue;
          if([[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>document.elementFromPoint(point.x+dx,point.y+dy)===node))return point;
          fallback ||= point;
        }
      }
      return fallback;
    });
}

async function inspectComparison(browser, base, profile) {
  const page = await browser.newPage({ viewport: profile.viewport, hasTouch: profile.mobile,
    isMobile: profile.mobile, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(7500);
  const scope = profile.id;
  const authority = JSON.parse(await readFile(join(ROOT,'karty/ishod/pihahiroth-authority.json'),'utf8'));
  const regions = page.locator('[data-pihahiroth-corridor]');
  const choices = page.locator('.ph-choices button');
  const activate = locator => profile.mobile ? locator.tap() : locator.click();
  const close = async () => {
    await page.keyboard.press('Escape');
    await page.locator('.me-panel--open').waitFor({state:'detached'});
    await page.waitForTimeout(410);
  };
  async function expectVersion(index, name) {
    const expected = authority.corridors[index];
    await page.locator('.me-panel--open .ph-copy').waitFor();
    const details = await page.locator('.ph-comparison').evaluate(section => ({
      pressed: [...section.querySelectorAll('button[aria-pressed=true]')].map(b=>b.dataset.featureId),
      map: [...document.querySelectorAll('[data-pihahiroth-corridor][aria-pressed=true]')].map(p=>p.dataset.featureId),
      ids: [...section.querySelectorAll('[data-source-id]')].map(li=>li.dataset.sourceId),
      copy: section.textContent, width: section.scrollWidth-section.clientWidth,
      targets: [...section.querySelectorAll('button')].map(b=>Math.min(b.offsetWidth,b.offsetHeight))
    }));
    check(scope, name+':selection', details.pressed.join() === expected.featureId && details.map.join() === expected.featureId);
    check(scope, name+':evidence', details.copy.includes(expected.support) && details.copy.includes(expected.limit)
      && details.copy.includes(authority.readerLabel) && details.copy.includes(authority.palaeowaterDisclaimer)
      && details.ids.join() === expected.sourceIds.join() && expected.sourceIds.every(id=>details.copy.includes(authority.sourceTitles[id])));
    check(scope, name+':fit', details.width <= 1 && details.targets.length === 3 && details.targets.every(t=>t>=44));
  }
  try {
    await blockExternal(page,base);
    await page.goto(base+ROUTE,{waitUntil:'domcontentloaded',timeout:30_000});
    await page.locator('#stage[data-map-state=ready]').waitFor({timeout:20_000});
    await enterInteractiveMap(page,scope);
    await page.waitForTimeout(700);
    check(scope, 'no invented waypoint polyline', await page.locator('#me-waypoints > path, #me-waypoints > polyline').count() === 0);
    if (profile.mobile) {
      const header = await page.evaluate(()=>{
        const bounds=selector=>document.querySelector(selector).getBoundingClientRect();
        return {backGap:bounds('.me-search').left-bounds('.me-back').right,
          themeGap:bounds('.me-theme-btn').left-bounds('.me-search').right,
          overflow:[...document.querySelectorAll('.me-story-chip')].map(btn=>btn.scrollWidth-btn.clientWidth)};
      });
      check(scope,'separate header controls',header.backGap>=4&&header.themeGap>=4&&header.overflow.every(px=>px<=1),JSON.stringify(header));
    }
    const trigger = page.locator('.ph-open');
    const before = await page.locator('.me-canvas > svg').first().getAttribute('viewBox');
    await activate(trigger);
    await expectVersion(1,'default');
    for (const index of [0,2,1]) {
      await activate(choices.nth(index));
      await expectVersion(index,'switch-'+index);
    }
    await choices.nth(1).focus();
    for(const [key,i] of [['ArrowLeft',0],['ArrowLeft',2],['ArrowRight',0],['End',2],['Home',0],['ArrowRight',1]]){
      await page.keyboard.press(key);
      await expectVersion(i, 'choice-key-'+key+'-'+i);
      check(scope,'choice focus '+key+'-'+i,await choices.nth(i).evaluate(el=>el===document.activeElement));
    }
    await activate(page.locator('.me-tab[data-tab=sci]'));
    const rows = await page.locator('.me-sci-item').evaluateAll(nodes=>nodes.map(el=>({
      copy:el.textContent, sources:el.querySelectorAll('[data-source-id]').length
    })));
    check(scope,'three different arguments',rows.length===3&&rows.every((r,i)=>
      r.copy.includes(authority.corridors[i].support)&&r.copy.includes(authority.corridors[i].limit)
      &&r.sources===authority.corridors[i].sourceIds.length));
    await activate(page.locator('.me-tab[data-tab=story]'));
    await expectVersion(1,'return');
    await close();
    check(scope,'return to trigger',await trigger.evaluate(n=>n===document.activeElement));
    for (const i of [0,1,2]) {
      const path=regions.nth(i);
      await path.focus();
      await page.keyboard.press(i===1?'Space':'Enter');
      await expectVersion(i,'key-'+i);
      await close();
      check(scope,'focus-'+i,await path.evaluate(n=>n===document.activeElement));
    }
    check(scope,'no camera jump',before===await page.locator('.me-canvas > svg').first().getAttribute('viewBox'));
    for (const i of [0,1,2]) {
      const point = await findExposedPoint(regions.nth(i));
      if (!point) throw Error('No exposed pixels on ' + EXPECTED_IDS[i]);
      if (profile.mobile) await page.touchscreen.tap(point.x,point.y);
      else await page.mouse.click(point.x,point.y);
      await expectVersion(i, 'point-'+i);
      await close();
    }
    await page.locator('.me-search').fill('Тимсах');
    await page.locator('.ph-open[data-map-match]').waitFor();
    await activate(trigger);
    await expectVersion(2,'search selection');
    await activate(page.locator('#me-next'));
    await page.locator('.me-panel--open:not(.ph-panel)').waitFor();
    await close();
    check(scope,'return from another place',await trigger.evaluate(n =>
      n===document.activeElement && !n.closest('[inert]') && !document.querySelector('.me-canvas').inert));
    await page.locator('.me-search').fill('Пи-Гахироф');
    await page.locator('.ph-open[data-map-match]').waitFor();
    await page.locator('.me-search').fill('');
    await page.locator('.ph-open[data-map-match]').waitFor({state:'detached'});
    await page.locator('.me-story-chip[data-story="sinai"]').click();
    await page.locator('.me-search').fill('Тимсах');
    await page.locator('.me-toast').filter({hasText:'Ничего не найдено'}).waitFor();
    await page.locator('.me-story-chip[data-story="main"]').click();
    await page.locator('.ph-open[data-map-match]').waitFor();
    await page.locator('.me-story-chip[data-story="sinai"]').click();
    await page.locator('.ph-open[data-map-match]').waitFor({state:'detached'});
    await page.locator('.me-search').fill('zzz-no-place');
    await page.locator('.me-toast').filter({hasText:'Ничего не найдено'}).waitFor();
    await page.locator('.me-search').fill('');
    await page.waitForFunction(()=>[...document.querySelectorAll('#me-markers [data-story-active="1"]')]
      .some(el=>el.style.opacity==='1'));
    const hidden=await page.locator('#me-markers [data-story-active="0"]').evaluateAll(list=>list.map(el=>el.style.opacity));
    check(scope,'clearing search respects story',hidden.length>0&&hidden.every(value=>value==='0'));
    await activate(trigger);
    check(scope,'outside story has no zero position',(await page.locator('.me-nav__counter').innerText())==='Вне сюжета');
    await close();
    await page.locator('.me-story-chip[data-story="main"]').click();
    await page.evaluate(()=>document.activeElement.blur());
    await page.keyboard.press('Space');
    await page.waitForFunction(()=>new URL(location.href).searchParams.get('place')==='rameses');
    await page.waitForFunction(()=>new URL(location.href).searchParams.get('place')==='pihahiroth',null,{timeout:15000});
    check(scope,'tour opens the non-point dossier',await page.locator('.me-panel--open .ph-copy').count()===1);
    check(scope,'tour controls separated',await page.evaluate(()=>{
      const bounds=el=>el.getBoundingClientRect();
      const head=bounds(document.querySelector('.me-panel__head'));
      const close=bounds(document.querySelector('.me-panel__close'));
      const buttons=[...document.querySelectorAll('#me-tour-speed button')];
      return buttons.length===3&&buttons.every(button=>{
        const r=bounds(button);
        return r.width>=44&&r.height>=44&&r.bottom<=head.top&&r.right<=close.left&&button.hasAttribute('aria-label');
      });
    }));
    await close();
    await page.waitForTimeout(2650);
    check(scope,'Escape cancels the next automatic stop',
      await page.locator('.me-panel--open').count()===0&&!new URL(page.url()).searchParams.has('place'));
    await page.evaluate(()=>document.activeElement.blur());
    await page.keyboard.press('Space');
    await activate(page.locator('#me-tour-stop'));
    await page.waitForTimeout(2650);
    check(scope,'stop keeps the current place',new URL(page.url()).searchParams.get('place')==='rameses' &&
      !await page.locator('#me-tour-bar').isVisible());
    check(scope,'no script errors',!errors.length,errors.join(' | '));
  } catch (error) {
    await page.screenshot({path:join(REPORTS,scope+'-failure.png')}).catch(()=>{});
    throw error;
  } finally {await page.close();}
}

async function inspectRecovery(browser, base) {
  for (const fault of ['capability','authority','wrapper','geography','source']) {
    const page = await browser.newPage({viewport:{width:360,height:800}});
    const targets={capability:'ishod/route.json',authority:'ishod/pihahiroth-authority.json',
      source:'ishod/pihahiroth-authority.json',wrapper:'ishod/base.svg',geography:'avraam/base.svg'};
    try {
      await blockExternal(page,base);
      let intercepted=0;
      await page.route(base+'/karty/'+targets[fault],async route=>{
        intercepted++;
        if(fault==='capability'||fault==='source'){
          const response=await route.fetch();
          const json=await response.json();
          if(fault==='capability')json.capabilities=json.capabilities.filter(c=>c!=='uncertainty');
          else json.corridors[1].sourceIds[0]='PH-S09';
          return route.fulfill({response,json});
        }
        return route.fulfill({status:503,body:'Unavailable'});
      });
      await page.goto(base+ROUTE+'?place=pihahiroth');
      await page.locator('#stage[data-map-state=error] [role=alert]').waitFor({timeout:8000});
      const state=await page.evaluate(()=>{
        const article=document.querySelector('#ishod-text-version');
        const rect=article.getBoundingClientRect();
        return {height:rect.height,width:rect.width,cases:article.querySelectorAll('[data-crossing-version]').length,
          stale:document.querySelectorAll('.me-canvas,.me-panel,.me-intro').length,
          overflow:document.documentElement.scrollWidth-innerWidth,locked:document.body.inert};
      });
      check('recovery',fault,intercepted>0&&state.height>500&&state.width>260&&state.cases===3&&
        state.stale===0&&state.overflow<3&&!state.locked,JSON.stringify(state));
    } catch (error) {check('recovery',fault,false,errorDetail(error));}
    finally {await page.close();}
  }
}

async function inspectInteractive(browser, base, profile) {
  const context = await browser.newContext({
    viewport: profile.viewport,
    isMobile: profile.mobile,
    hasTouch: profile.mobile,
    deviceScaleFactor: profile.mobile ? 2 : 1,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  try {
    page.on('console', (message) => {
      if (message.type() === 'error' && !/yandex|Failed to load resource|ERR_FAILED/i.test(message.text())) consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await blockExternal(page, base);
    await page.goto(base + ROUTE, { waitUntil: 'domcontentloaded' });
    await page.locator('#stage[data-map-state="ready"]').waitFor({ state: 'attached', timeout: 20_000 });

    const stage = page.locator('#stage');
    check(profile.id, 'authority:id', await stage.getAttribute('data-pihahiroth-authority') === 'PRODUCT-ATLAS-PIHAHIROTH-UNCERTAINTY-2026-08-02');
    check(profile.id, 'authority:coordinate-status', await stage.getAttribute('data-pihahiroth-coordinate-status') === 'UNRESOLVED');
    check(profile.id, 'authority:corridor-count', await stage.getAttribute('data-pihahiroth-corridor-count') === '3');

    const corridors = page.locator('[data-pihahiroth-corridor]');
    const count = await corridors.count();
    check(profile.id, 'corridors:count', count === 3, `count=${count}`);
    const inspected = await corridors.evaluateAll((nodes) => nodes.map((node) => ({
      id: node.getAttribute('data-feature-id'),
      contractId: node.getAttribute('data-pihahiroth-corridor'),
      confidence: node.getAttribute('data-confidence'),
      status: node.getAttribute('data-status'),
      evidenceClass: node.getAttribute('data-evidence-class'),
      rights: node.getAttribute('data-rights'),
      sources: (node.getAttribute('data-source-ids') || '').split(/\s+/).filter(Boolean),
      length: typeof node.getTotalLength === 'function' ? node.getTotalLength() : 0,
      pointerEvents: getComputedStyle(node).pointerEvents,
      visibility: getComputedStyle(node).visibility,
      display: getComputedStyle(node).display,
      role: node.getAttribute('role'),
      tabIndex: node.getAttribute('tabindex'),
    })));
    check(profile.id, 'corridors:ids', JSON.stringify(inspected.map((item) => item.id)) === JSON.stringify(EXPECTED_IDS), JSON.stringify(inspected));
    check(profile.id, 'corridors:geometry', inspected.every((item) => item.length > 80), JSON.stringify(inspected.map((item) => item.length)));
    check(profile.id, 'corridors:interactive', inspected.every((item) => item.pointerEvents !== 'none' && item.visibility !== 'hidden' && item.display !== 'none' && item.role === 'button' && item.tabIndex === '0'));
    check(profile.id, 'corridors:rights', inspected.every((item) => item.rights === 'ORIGINAL_SCHEMATIC_GEOMETRY' && item.evidenceClass === 'A1_A3_SYNTHESIS'));
    check(profile.id, 'corridors:sources', inspected.every((item) => item.sources.length >= 5 && item.sources.every((id) => /^PH-S0[1-9]$/.test(id))));
    check(profile.id, 'corridors:confidence', inspected[0]?.confidence === 'LOW' && inspected.slice(1).every((item) => item.confidence === 'MODERATE_LOW'));

    const oldMarker = page.locator('[data-place-id="pihahiroth"]');
    const oldCount = await oldMarker.count();
    check(profile.id, 'single-point:absent-from-scene', oldCount === 0, `count=${oldCount}`);
    check(profile.id, 'single-point:absent-from-minimap', await page.locator('#me-mm-dots circle[cx="360"][cy="970"]').count() === 0);

    const signature = await inspectSignatureProjection(page);
    check(profile.id, 'single-point:signature-removed', signature.removed, JSON.stringify(signature));
    const waypoints = await inspectWaypointProjection(page);
    check(profile.id, 'single-point:retired-waypoint-removed', waypoints.removed, JSON.stringify(waypoints));

    const beforeText = await page.locator('body').innerText();
    for (const forbidden of FORBIDDEN) check(profile.id, `forbidden:before:${forbidden}`, !beforeText.includes(forbidden));

    await enterInteractiveMap(page, profile.id);
    const targetCorridor = corridors.nth(1);
    const exposedPoint = await findExposedPoint(targetCorridor);
    check(profile.id, 'corridors:pointer-exposed-point', Boolean(exposedPoint), JSON.stringify(exposedPoint));
    if (!exposedPoint) throw new Error('target corridor has no physically exposed pointer point');
    const viewBefore = await page.locator('.me-canvas svg').first().getAttribute('viewBox');
    await page.mouse.click(exposedPoint.x, exposedPoint.y);
    await page.locator('.me-panel.me-panel--open').waitFor({ state: 'visible', timeout: 5_000 });
    const panelName = await page.locator('.me-panel__name').innerText();
    check(profile.id, 'panel:name', panelName.includes('Пи-Гахироф: коридоры неопределённости'), panelName);
    const panelHead = await page.locator('.me-panel__head').innerText();
    check(profile.id, 'panel:uncertainty-label', panelHead.includes('Точное место не установлено'));
    // The dossier is not a point. Opening it must not fly to the retired coordinate.
    await page.waitForTimeout(800);
    const viewAfter = await page.locator('.me-canvas svg').first().getAttribute('viewBox');
    check(profile.id, 'single-point:no-camera-flight', viewBefore !== null && viewBefore === viewAfter, `${viewBefore} -> ${viewAfter}`);

    const disputeTab = page.locator('.me-tab').filter({ hasText: 'Дискуссия' }).first();
    check(profile.id, 'panel:dispute-tab-present', await disputeTab.count() === 1);
    if (await disputeTab.count()) await disputeTab.click();
    const panelText = await page.locator('.me-content').innerText();
    check(profile.id, 'panel:three-corridors', ['Северный прибрежный', 'Озёра Баллах', 'Тимсах / Горькие'].every((label) => panelText.includes(label)), panelText.slice(0, 600));
    check(profile.id, 'panel:no-certain-point', panelText.includes('ни одной доказанной точки') && panelText.includes('не ранжирует ни один коридор'));
    for (const forbidden of FORBIDDEN) check(profile.id, `forbidden:panel:${forbidden}`, !panelText.includes(forbidden));

    check(profile.id, 'runtime:no-console-errors', consoleErrors.length === 0, consoleErrors.join(' | '));
    await page.screenshot({ path: join(REPORTS, `${profile.id}.png`), fullPage: false });
  } catch (error) {
    try {
      await page.screenshot({ path: join(REPORTS, `${profile.id}-failure.png`), fullPage: false });
    } catch {}
    throw error;
  } finally {
    await context.close();
  }
}

async function inspectNoJs(browser, base, profile) {
  const id = profile.id;
  const context = await browser.newContext({
    viewport: profile.viewport,
    colorScheme: profile.colorScheme,
    isMobile: profile.mobile,
    hasTouch: profile.mobile,
    deviceScaleFactor: profile.mobile ? 2 : 1,
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  try {
    page.on('console', (message) => {
      if (message.type() === 'error' && !/yandex|Failed to load resource|ERR_FAILED/i.test(message.text())) consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await blockExternal(page, base);
    await page.goto(base + ROUTE, { waitUntil: 'load' });

    // Concise authority fallback: present, visible, and in natural flow —
    // never a fixed duplicate layer over the full text projection.
    const printed = page.locator('#ishod-text-version');
    const printedText = await printed.innerText();
    check(id, 'one list and no unverified distance', await printed.locator('[data-crossing-version]').count()===3 &&
      !printedText.includes('20–40 км') && !printedText.includes('route.json') && printedText.split('Северный прибрежный / Сирбонисский коридор').length===2);
    const fallback = page.locator('[data-pihahiroth-noscript]');
    check(id, 'fallback:present', await fallback.count() === 1);
    check(id, 'fallback:visible', await fallback.isVisible());
    const box = await fallback.boundingBox();
    check(id, 'fallback:viewport', Boolean(box && box.width > 250 && box.height > 200 && box.x >= 0 && box.y >= 0), JSON.stringify(box));

    const state = await page.evaluate(() => {
      const card = document.querySelector('[data-pihahiroth-noscript]');
      const projection = document.querySelector('[data-map-static-projection]');
      const stage = document.querySelector('[data-map-stage]');
      const cardCs = card ? getComputedStyle(card) : null;
      const pr = projection ? projection.getBoundingClientRect() : null;
      const fixedMaxLayer = [...document.querySelectorAll('body *')].some((el) => {
        const cs = getComputedStyle(el);
        return (cs.position === 'fixed' || cs.position === 'absolute')
          && Number(cs.zIndex) >= 1000
          && el.getClientRects().length > 0
          && el.matches('[data-pihahiroth-noscript]');
      });
      const bodyText = document.body.textContent || '';
      return {
        cardPosition: cardCs ? cardCs.position : null,
        cardZ: cardCs ? cardCs.zIndex : null,
        fixedMaxLayer,
        projectionPosition: projection ? getComputedStyle(projection).position : null,
        projectionH: pr ? Math.round(pr.height) : 0,
        stageDisplay: stage ? getComputedStyle(stage).display : null,
        authority: bodyText.includes('точное место не установлено') && bodyText.includes('не найденная точка'),
        corridors: ['Северный прибрежный', 'Озёра Баллах', 'Озеро Тимсах'].every((label) => bodyText.includes(label)),
        routeAnchor: Boolean(card && card.querySelector('a[href="#ishod-text-version"]') && document.getElementById('ishod-text-version')),
        backPresent: Boolean(document.querySelector('.map-runtime-noscript a[href="/karty/"]')),
        docH: document.documentElement.scrollHeight,
      };
    });
    check(id, 'fallback:card-in-flow', ['static', 'relative'].includes(state.cardPosition), JSON.stringify({ position: state.cardPosition, z: state.cardZ }));
    check(id, 'fallback:no-fixed-duplicate-layer', !state.fixedMaxLayer && state.cardPosition !== 'fixed', JSON.stringify(state));
    check(id, 'fallback:projection-revealed', state.projectionPosition === 'static' && state.projectionH > 2000, JSON.stringify({ position: state.projectionPosition, h: state.projectionH }));
    check(id, 'fallback:stage-residue-hidden', state.stageDisplay === 'none', String(state.stageDisplay));
    check(id, 'fallback:authority-copy', state.authority);
    check(id, 'fallback:corridors', state.corridors);
    check(id, 'fallback:full-text-route', state.routeAnchor);
    check(id, 'fallback:back-nav-present', state.backPresent);
    const cardText = await fallback.innerText();
    check(id, 'fallback:uncertainty', cardText.includes('точное место не установлено') && cardText.includes('не найденная точка'), cardText);
    for (const forbidden of FORBIDDEN) check(id, `fallback:forbidden:${forbidden}`, !cardText.includes(forbidden));

    // Painted beginning/middle/end of the route with centre hit-testing:
    // every position must resolve to in-flow content (projection or the
    // concise card), never under a fixed overlay.
    const positions = {
      beginning: 0,
      middle: Math.max(0, Math.round((state.docH - profile.viewport.height) / 2)),
      end: Math.max(0, state.docH - profile.viewport.height),
    };
    const seen = [];
    for (const [name, y] of Object.entries(positions)) {
      await page.evaluate((yy) => window.scrollTo(0, yy), y);
      await page.waitForTimeout(200);
      const hit = await page.evaluate(() => {
        const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
        let underFixed = false;
        for (let n = el; n; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.position === 'fixed' && Number(cs.zIndex) >= 1000 && n.getClientRects().length > 0) { underFixed = true; break; }
        }
        return {
          tag: el ? el.tagName.toLowerCase() : null,
          inProjection: Boolean(el && el.closest('[data-map-static-projection]')),
          inCard: Boolean(el && el.closest('[data-pihahiroth-noscript]')),
          underFixed,
        };
      });
      const scrollY = await page.evaluate(() => window.scrollY);
      seen.push({ name, scrollY, ...hit });
      check(id, `hit-test:${name}`, !hit.underFixed && (hit.inProjection || hit.inCard || Boolean(hit.tag)), JSON.stringify(hit));
      await page.screenshot({ path: join(REPORTS, `no-js-${id}-${name}.png`), fullPage: false });
    }
    check(id, 'hit-test:middle-paints-projection', seen[1].inProjection, JSON.stringify(seen[1]));
    check(id, 'scroll:begin-middle-end', seen[0].scrollY < seen[1].scrollY && seen[1].scrollY < seen[2].scrollY && seen[2].scrollY > 500, JSON.stringify(seen.map((item) => item.scrollY)));

    // Operative route from the concise card to the visible full text.
    await page.evaluate(() => window.scrollTo(0, 0));
    const routeLink = page.locator('[data-pihahiroth-noscript] a[href="#ishod-text-version"]');
    await routeLink.click();
    await page.waitForTimeout(250);
    const jump = await page.evaluate(() => {
      const target = document.getElementById('ishod-text-version');
      const rect = target ? target.getBoundingClientRect() : null;
      return { scrollY: window.scrollY, top: rect ? Math.round(rect.top) : null, hash: location.hash };
    });
    check(id, 'full-text-route:jumps-to-projection', jump.hash === '#ishod-text-version' && jump.scrollY > 0 && jump.top !== null && jump.top < profile.viewport.height, JSON.stringify(jump));

    // Reachable back navigation to the maps hub.
    const back = page.locator('.map-runtime-noscript a[href="/karty/"]');
    await Promise.all([
      page.waitForURL('**/karty/', { timeout: 10_000 }),
      back.click(),
    ]);
    const hubHeading = (await page.locator('h1').first().innerText()).trim();
    check(id, 'back-navigation:reachable', hubHeading.includes('Карты') || hubHeading.includes('карты'), hubHeading);
    check(id, 'no-console-errors', consoleErrors.length === 0, consoleErrors.join(' | '));
  } catch (error) {
    try {
      await page.screenshot({ path: join(REPORTS, `no-js-${id}-failure.png`), fullPage: false });
    } catch {}
    check(id, 'execution:completed', false, errorDetail(error));
  } finally {
    await context.close();
  }
}

await mkdir(REPORTS, { recursive: true });
let server;
let browser;
let base;
try {
  if (!existsSync(DIST)) throw new Error('dist missing; run production-like build first');
  ({ server, base } = await serve());
  browser = await chromium.launch();
  const profiles = [
    {id:'comparison-desktop',run:()=>inspectComparison(browser,base,{id:'comparison-desktop',viewport:{width:1440,height:900},mobile:false})},
    {id:'comparison-phone',run:()=>inspectComparison(browser,base,{id:'comparison-phone',viewport:{width:390,height:844},mobile:true})},
    {id:'comparison-compact',run:()=>inspectComparison(browser,base,{id:'comparison-compact',viewport:{width:320,height:568},mobile:true})},
    {id:'recovery',run:()=>inspectRecovery(browser,base)},
    {
      id: 'desktop-1440',
      run: () => inspectInteractive(browser, base, { id: 'desktop-1440', viewport: { width: 1440, height: 900 }, mobile: false }),
    },
    {
      id: 'mobile-390',
      run: () => inspectInteractive(browser, base, { id: 'mobile-390', viewport: { width: 390, height: 844 }, mobile: true }),
    },
    { id: 'no-js-desktop-light', run: () => inspectNoJs(browser, base, { id: 'no-js-desktop-light', viewport: { width: 1440, height: 900 }, colorScheme: 'light', mobile: false }) },
    { id: 'no-js-desktop-dark', run: () => inspectNoJs(browser, base, { id: 'no-js-desktop-dark', viewport: { width: 1440, height: 900 }, colorScheme: 'dark', mobile: false }) },
    { id: 'no-js-mobile-light', run: () => inspectNoJs(browser, base, { id: 'no-js-mobile-light', viewport: { width: 390, height: 844 }, colorScheme: 'light', mobile: true }) },
    { id: 'no-js-mobile-dark', run: () => inspectNoJs(browser, base, { id: 'no-js-mobile-dark', viewport: { width: 390, height: 844 }, colorScheme: 'dark', mobile: true }) },
  ];
  for (const profile of profiles) {
    try {
      await profile.run();
    } catch (error) {
      check(profile.id, 'execution:completed', false, errorDetail(error));
    }
  }
} catch (error) {
  check('harness', 'execution:setup', false, errorDetail(error));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}

const report = {
  authorityId: 'PRODUCT-ATLAS-PIHAHIROTH-UNCERTAINTY-2026-08-02',
  route: ROUTE,
  generatedAt: new Date().toISOString(),
  results,
  failures,
};
await writeFile(join(REPORTS, 'browser-contract.json'), JSON.stringify(report, null, 2) + '\n');

if (failures.length) {
  console.error(`❌ Pihahiroth browser contract failed (${failures.length})`);
  for (const failure of failures) console.error(`  - ${failure.profile} :: ${failure.contract} :: ${failure.detail}`);
  process.exit(1);
}
console.log(`✅ Pihahiroth browser contract passed (${results.length} checks; desktop, mobile, no-JS desktop/mobile × Light/Dark)`);
