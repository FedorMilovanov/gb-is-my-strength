'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const engine = fs.readFileSync('karty/_engine/map-engine.js', 'utf8');
const baseRoute = {
  archetype: 'thematic',
  meta: { id: 'capability-browser-fixture', title: 'Capability fixture', viewport_init: { cx: 500, cy: 350, w: 1000 } },
  stages: [{ n: 'I', t: 'Stage' }],
  stories: [{ id: 'main', label: 'Main', places: ['p1'], stage_ids: [0], active_by_default: true }],
  layers: [{ id: 'fixture-layer', label: 'Fixture layer', color: '#999', on: true }],
  timeline: [{ era: '1', label: 'One', stage: 0 }],
  signature: { type: 'lampstands', label: 'Signature', place_ids: ['p1'] },
  scientific_variants: { p1: [{ status: 'candidate', title: 'Variant', detail: 'Variant detail' }] },
  regions: [
    { id: 'fixture-land', name: 'Fixture land', d: 'M470,320 L800,320 L800,390 L470,390 Z', tint: 'judah', labelPos: [560, 355], labelSize: 6, badge: 1, border: 'tribe' },
    { id: 'fixture-kingdom', name: 'Fixture kingdom', d: 'M240,240 L420,240 L420,305 L240,305 Z', tint: 'israel', labelPos: [330, 272], labelSize: 6, border: 'kingdom' },
  ],
  places: [{
    id: 'p1', name: 'Place', x: 500, y: 350, stage: 0,
    story: '<p>Story</p>', bible: '<p>Bible</p>', arch: '<p>Arch</p>', dispute: '<p>Dispute</p>',
  }],
};

async function mount(page, capabilities, { omitCapabilities = false, route = baseRoute } = {}) {
  await page.evaluate(({ route, caps, omit }) => {
    try { window.__capMap?.destroy?.(); } catch (_) {}
    const container = document.getElementById('map');
    container.replaceChildren();
    const data = JSON.parse(JSON.stringify(route));
    if (omit) delete data.capabilities;
    else data.capabilities = caps;
    window.__capMap = window.MapEngine.createMap(container, data, {
      showIntro: false,
      showCompass: false,
      archaeologyProjection: {
        schemaVersion: 'fixture',
        allowedTabs: ['arch', 'sci'],
        mapCards: [{ claimId: 'fixture-claim', placeId: 'p1', statement: 'Projection', status: 'candidate' }],
        byPlace: {},
        sourceMeta: {},
      },
    });
    if (!window.__capMap) throw new Error('MapEngine fixture failed to mount');
  }, { route, caps: capabilities, omit: omitCapabilities });
  await page.waitForTimeout(80);
}

async function snapshot(page) {
  return page.evaluate(() => {
    const container = document.getElementById('map');
    window.__capMap.open('p1');
    return {
      archetype: container.getAttribute('data-map-archetype'),
      capabilitiesAttr: container.getAttribute('data-map-capabilities'),
      instanceCapabilities: window.__capMap.capabilities,
      stories: Boolean(container.querySelector('.me-stories')),
      stages: Boolean(container.querySelector('.me-stages')),
      layers: Boolean(container.querySelector('.me-layers')),
      life: Boolean(container.querySelector('.me-life')),
      signatureNodes: container.querySelectorAll('#me-signature [data-signature]').length,
      tabs: [...container.querySelectorAll('.me-tab')].map(node => node.dataset.tab),
      routeData: {
        stories: window.__capMap.routeData.stories.length,
        stages: window.__capMap.routeData.stages.length,
        layers: (window.__capMap.routeData.layers || []).length,
        timeline: (window.__capMap.routeData.timeline || []).length,
        signature: Boolean(window.__capMap.routeData.signature),
        arch: window.__capMap.routeData.places[0]?.arch,
        dispute: window.__capMap.routeData.places[0]?.dispute,
        scientific: Boolean(window.__capMap.routeData.scientific_variants),
        regions: (window.__capMap.routeData.regions || []).length,
        regionNodes: container.querySelectorAll('#me-regions .region').length,
        regionFills: container.querySelectorAll('#me-regions path.region-fill').length,
        regionNames: [...container.querySelectorAll('#me-regions .region-name')].map(node => node.textContent),
        regionBadges: container.querySelectorAll('#me-regions .region-badge').length,
        borderKingdoms: container.querySelectorAll('#me-regions path.region-border-k').length,
      },
    };
  });
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') runtimeErrors.push(message.text()); });

  try {
    await page.setContent('<!doctype html><html><body><div id="map" style="width:1200px;height:800px"></div></body></html>');
    // This fixture runs on about:blank. URL-state/history behavior has its own
    // MapEngine contracts; keep this DOM-capability witness isolated from the
    // opaque-origin SecurityError that history.replaceState would otherwise raise.
    await page.evaluate(() => { window.history.replaceState = () => {}; });
    await page.addScriptTag({ content: engine });

    await mount(page, ['stages']);
    const stageOnly = await snapshot(page);
    assert.equal(stageOnly.archetype, 'thematic');
    assert.equal(stageOnly.capabilitiesAttr, 'stages');
    assert.deepEqual(stageOnly.instanceCapabilities, ['stages']);
    assert.equal(stageOnly.stages, true, 'declared stages surface must exist');
    assert.equal(stageOnly.stories, false, 'undeclared stories surface must not exist');
    assert.equal(stageOnly.layers, false, 'undeclared layers surface must not exist');
    assert.equal(stageOnly.life, false, 'undeclared timeline surface must not exist');
    assert.equal(stageOnly.signatureNodes, 0, 'undeclared signature surface must not render');
    assert.deepEqual(stageOnly.tabs, ['story','bible'], 'undeclared interpretation tabs must not render');
    assert.equal(stageOnly.routeData.stories, 0);
    assert.equal(stageOnly.routeData.layers, 0);
    assert.equal(stageOnly.routeData.timeline, 0);
    assert.equal(stageOnly.routeData.signature, false);
    assert.equal(stageOnly.routeData.arch, undefined);
    assert.equal(stageOnly.routeData.dispute, undefined);
    assert.equal(stageOnly.routeData.scientific, false);
    assert.equal(stageOnly.routeData.regions, 0, 'undeclared regions must not reach route data');
    assert.equal(stageOnly.routeData.regionNodes, 0, 'undeclared regions layer must stay empty');

    const fullCaps = ['stages','stories','layers','timeline','signature','interpretations','regions'];
    await mount(page, fullCaps);
    const full = await snapshot(page);
    assert.equal(full.capabilitiesAttr, fullCaps.join(' '));
    assert.deepEqual(full.instanceCapabilities, fullCaps);
    assert.equal(full.stories, true);
    assert.equal(full.stages, true);
    assert.equal(full.layers, true);
    assert.equal(full.life, true);
    assert(full.signatureNodes > 0, 'declared signature must render');
    for (const tab of ['arch','dispute','sci']) assert(full.tabs.includes(tab), `declared interpretation tab missing: ${tab}`);
    assert.equal(full.routeData.stories, 1);
    assert.equal(full.routeData.layers, 1);
    assert.equal(full.routeData.timeline, 1);
    assert.equal(full.routeData.signature, true);
    assert.equal(typeof full.routeData.arch, 'string');
    assert.equal(typeof full.routeData.dispute, 'string');
    assert.equal(full.routeData.scientific, true);
    assert.equal(full.routeData.regions, 2, 'declared regions must reach route data');
    assert.equal(full.routeData.regionNodes, 2, 'declared regions must render two territory groups');
    assert.equal(full.routeData.regionFills, 2, 'declared regions must render filled polygons');
    assert.deepEqual(full.routeData.regionNames, ['FIXTURE LAND','FIXTURE KINGDOM'], 'declared regions must render their labels');
    assert.equal(full.routeData.regionBadges, 1, 'only the region with a badge renders the badge');
    assert.equal(full.routeData.borderKingdoms, 1, 'kingdom-border region must use the kingdom border class');

    await mount(page, [], { omitCapabilities: true });
    const legacy = await snapshot(page);
    assert.equal(legacy.capabilitiesAttr, fullCaps.join(' '), 'absent capabilities must infer data-backed surfaces');
    assert.deepEqual(legacy.instanceCapabilities, fullCaps, 'legacy instance must expose inferred capabilities');
    assert.equal(legacy.stories, true);
    assert.equal(legacy.stages, true);
    assert.equal(legacy.layers, true);
    assert.equal(legacy.life, true);
    assert(legacy.signatureNodes > 0, 'legacy signature surface must render');
    for (const tab of ['arch','dispute','sci']) assert(legacy.tabs.includes(tab), `legacy interpretation tab missing: ${tab}`);
    assert.equal(legacy.routeData.stories, 1);
    assert.equal(legacy.routeData.stages, 1);
    assert.equal(legacy.routeData.layers, 1);
    assert.equal(legacy.routeData.timeline, 1);
    assert.equal(legacy.routeData.signature, true);
    assert.equal(typeof legacy.routeData.arch, 'string');
    assert.equal(typeof legacy.routeData.dispute, 'string');
    assert.equal(legacy.routeData.scientific, true);
    assert.equal(legacy.routeData.regions, 2, 'legacy inference must recover regions from data');
    assert.equal(legacy.routeData.regionFills, 2, 'legacy regions must render filled polygons');

    const malformed = structuredClone(baseRoute);
    malformed.regions.push(
      { id: 'half', d: 'M1 L0,0 L1,1 L2,0 Z' },
      { id: 'relative', d: 'm0,0 l2,0 l2,2 z' },
      { ...baseRoute.regions[0], id: 'invalid id' },
      { ...baseRoute.regions[0] },
    );
    await mount(page, fullCaps, { route: malformed });
    const guarded = await snapshot(page);
    assert.deepEqual(guarded.routeData.regionNames, full.routeData.regionNames,
      'malformed polygons and duplicate IDs must not reach SVG or discard valid siblings');

    // Exercise the real territorial route with the common interactive engine.
    // Its 13 dossiers must be selectable without inventing a route between them.
    const allotments = require('../karty/shvatim/route.json');
    await mount(page, allotments.capabilities, {route:allotments});
    const areaButtons = '#me-regions [role="button"]';
    assert.equal(await page.locator(areaButtons).count(),13);
    assert.equal(await page.locator('#me-markers [data-place-id]').count(),5);
    assert.equal(await page.locator('#me-paths .me-route-main').count(),0);
    assert.equal(await page.locator('#me-signature [data-signature]').count(),0);
    const regional = await page.evaluate(()=>window.__capMap.routeData.places.filter(p=>p.asRegion));
    assert.equal(regional.length,13);
    assert(regional.every(p=>p.renderSinglePoint===false && !('x' in p) && !('y' in p)));
    assert(allotments.places.filter(p=>p.asRegion).every(p=>Number.isFinite(p.x)));
    for(const [rid,pid,key] of [['manasseh_w','manasseh_n','Enter'],['manasseh_e','manasseh_e','Space']]){
      const target = page.locator(areaButtons+'[data-rid="'+rid+'"]');
      assert.equal(await target.getAttribute('data-place-id'),pid);
      await target.focus();
      await page.keyboard.press(key);
      const title = await page.locator('.me-panel--open').getAttribute('aria-label',{timeout:3000});
      assert.equal(title,'Досье места: '+allotments.places.find(p=>p.id===pid).name);
      await page.keyboard.press('Escape');
      await page.waitForFunction(id=>document.activeElement?.dataset.rid===id &&
        !document.querySelector('.me-panel--open'),rid,{timeout:3000});
    }
    await page.locator('#me-regions [data-rid=manasseh_w] .region-fill').click({timeout:3000});
    assert.equal(await page.locator('.me-panel--open').getAttribute('aria-label',{timeout:3000}),'Досье места: Манассия (запад)');
    await page.keyboard.press('Escape');
    for(const [story,count] of [['north',6],['south',4],['transjordan',3],['conquest',0],['main',13]]){
      await page.evaluate(id=>window.__capMap.setStory(id),story);
      assert.equal(await page.locator(areaButtons).count(),count,story);
      assert.equal(await page.locator('#me-paths .me-route-main').count(),0);
    }
    await page.locator('.me-search').fill('Манассия');
    await page.waitForFunction(()=>document.querySelectorAll('#me-regions [data-map-match]').length===2,null,{timeout:3000});
    await page.locator('.me-search').fill('');
    await page.waitForFunction(()=>!document.querySelector('#me-regions [data-map-match]'),null,{timeout:3000});
    await page.evaluate(()=>window.__capMap.setLayerEnabled('main',false));
    assert.equal(await page.locator(areaButtons+':visible').count(),0);
    await page.evaluate(()=>window.__capMap.setLayerEnabled('main',true));
    assert.equal(await page.locator(areaButtons+':visible').count(),13);

    assert.deepEqual(runtimeErrors, [], `runtime console/page errors: ${runtimeErrors.join(' | ')}`);
    console.log('MAP CAPABILITIES BROWSER CONTRACT: PASS — fail-closed and declared DOM surfaces (+ regions)');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
