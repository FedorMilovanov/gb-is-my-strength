#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'karty/_engine/map-engine.js'), 'utf8');
const fallbackSource = fs.readFileSync(path.join(root, 'src/components/karty/_shared/MapRuntimeFallback.astro'), 'utf8');
const avraamMapSource = fs.readFileSync(path.join(root, 'src/components/karty/avraam/AvraamMap.astro'), 'utf8');
const ishodMapSource = fs.readFileSync(path.join(root, 'src/components/karty/ishod/IshodMap.astro'), 'utf8');
const ishodPageSource = fs.readFileSync(path.join(root, 'src/pages/karty/ishod/index.astro'), 'utf8');
const avraamPageSource = fs.readFileSync(path.join(root, 'src/pages/karty/avraam/index.astro'), 'utf8');
const mapSearchRailSource = fs.readFileSync(path.join(root, 'src/components/karty/_shared/MapSearchRail.astro'), 'utf8');
const mapPageShellSource = fs.readFileSync(path.join(root, 'src/components/karty/_shared/MapPageShell.astro'), 'utf8');
let failures = 0;

function check(name, condition, detail) {
  if (condition) {
    console.log(`✅ ${name}`);
    return;
  }
  failures += 1;
  console.error(`❌ ${name}${detail ? `\n   → ${detail}` : ''}`);
}

function section(startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (start === -1 || end === -1 || end <= start) return '';
  return source.slice(start, end);
}

// Execute the shared pure geometry functions, rather than only matching text.
const geometryEngine = new Function(source + '\nreturn MapEngine;')();
check('SVG meet scale chooses the limiting axis',
  geometryEngine.getViewScale({width:900,height:300},{w:900,h:600})===0.5 &&
  geometryEngine.getViewScale({width:300,height:900},{w:900,h:600})===1/3,
  'Landscape letterboxing and portrait width must agree with SVG rendering.');
check('Oversized camera axis remains centered instead of snapping to an inverted bound',
  geometryEngine.clampViewAxis(-1344,3787,1430,380)===-1344 &&
  geometryEngine.clampViewAxis(-3000,3787,1430,380)===-1977,
  'The whole-map frame must remain pannable within valid reversed bounds.');

check('Distance estimates never silently substitute a scale for explicit unknown values',
  [null,0,-1,NaN,Infinity,'0.92'].every(value=>Number.isNaN(geometryEngine.distanceKm({x:0,y:0},{x:100,y:0},value))) &&
  geometryEngine.distanceKm({x:0,y:0},{x:100,y:0},0.92)===92 &&
  Number.isNaN(geometryEngine.distanceKm({x:null,y:0},{x:100,y:0},0.92)),
  'An explicitly uncalibrated map cannot inherit the Levant coefficient.');
check('Measurement text exposes approximate distance and unknown calibration',
  geometryEngine.formatApproximateDistance(917.32)==='≈ 920 км' &&
  geometryEngine.formatApproximateDistance(31.495)==='≈ 31 км' &&
  geometryEngine.formatApproximateDistance(NaN)==='Масштаб условный',
  'Artistic distances are estimates, not exact geodetic measurements.');
const levantSpace={status:'active',mapId:'avraam',family:'levant',maps:['avraam','ishod'],viewBox:'0 0 1900 1430',W0:1900,H0:1430,pad:{x:450,y:380},zoom:{minW:300,maxW:2600},kmPerUnit:0.92,scaleStatus:'approximate'};
const mediterraneanSpace={...levantSpace,mapId:'pavel',family:'mediterranean',maps:['pavel','revelation'],kmPerUnit:null,scaleStatus:'uncalibrated'};
const runtimeRegistry={spaces:{levant:levantSpace,mediterranean:mediterraneanSpace}};
check('Coordinate registry resolves exactly one family for each map',
  geometryEngine.resolveCoordinateSpace(runtimeRegistry,'avraam').family==='levant' &&
  geometryEngine.resolveCoordinateSpace(runtimeRegistry,'pavel').family==='mediterranean' &&
  (()=>{try{geometryEngine.resolveCoordinateSpace({spaces:{levant:levantSpace,alsoLevant:{...levantSpace,family:'alsoLevant'}}},'avraam');return false}catch{return true}})() &&
  (()=>{try{geometryEngine.normalizeCoordinateSpace({...levantSpace,maps:['avraam','avraam']},'avraam');return false}catch{return true}})() &&
  (()=>{try{geometryEngine.resolveCoordinateSpace(runtimeRegistry,'missing-map');return false}catch{return true}})(),
  'Map membership must be unique; unknown or duplicate family assignments must fail closed.');
check('Coordinate registry binds map identity, camera and approximate scale as one contract',
  geometryEngine.normalizeCoordinateSpace(levantSpace,'avraam').family==='levant' &&
  geometryEngine.normalizeCoordinateSpace(levantSpace,'avraam').kmPerUnit===0.92 &&
  geometryEngine.normalizeCoordinateSpace(levantSpace,'avraam').W0===1900,
  'The runtime must consume the canonical family rather than route-local defaults.');
check('Uncalibrated family cannot inherit the Levant scale',
  geometryEngine.normalizeCoordinateSpace(mediterraneanSpace,'pavel').kmPerUnit===null &&
  geometryEngine.normalizeCoordinateSpace(mediterraneanSpace,'pavel').scaleStatus==='uncalibrated',
  'Mediterranean must remain explicitly uncalibrated.');
check('Coordinate registry rejects map/family mismatches and invalid scale declarations',
  (()=>{try{geometryEngine.normalizeCoordinateSpace(levantSpace,'pavel');return false}catch{return true}})() &&
  (()=>{try{geometryEngine.normalizeCoordinateSpace({...levantSpace,scaleStatus:'uncalibrated'},'avraam');return false}catch{return true}})() &&
  (()=>{try{geometryEngine.normalizeCoordinateSpace({...levantSpace,viewBox:'0 0 1900 1430',W0:1800},'avraam');return false}catch{return true}})(),
  'Invalid identity, scale and viewBox must fail closed.');
check('Story viewport geometry uses the selected coordinate family aspect ratio',
  geometryEngine.getStoryViewport({meta:{viewport_init:{cx:10,cy:10,w:1000}},stories:[{id:'detail',place_ids:['a','b']}],places:[{id:'a',x:10,y:20},{id:'b',x:10,y:100}]},'detail',{W0:2000,H0:1000,minW:100,maxW:1000})[2]===440,
  'Story framing must not retain the default Levant aspect ratio.');

const stateBlock = section('function createMap(container, routeData, opts={})', '// Cleanup tracking');
const searchBlock = section('function applySearch(announce) {', 'header.appendChild(searchInput);');
const zoomBlock = section('// Zoom with hold-to-repeat', '// Scale bar');
const scaleBlock = section('// Scale bar', '// Panel backdrop');
const stageBlock = section('// Stage paths', 'stagePaths.forEach');
const waypointBlock = section('// Waypoints', '// Dashed connection lines between waypoints');
const photoRenderBlock = section("}else if(tab==='photos'&&place.photos){", '}else if(map[tab]){');
const photoOwnerBlock = section('// One gallery owner:', '// Stage caption bar');
const flyBlock = section('function flyTo(cx,cy,w,duration=700,{avoidControls=false}={}){', '// ── Pan/Zoom ──');
const tourBlock = section('function runTourStep(){', '// Photo modal');
const toastBlock = section('// Toast notification', '// Stage dots');
const storyToastBlock = section('// Story notifications share the canonical polite status owner.', 'function setStory(storyId){');
const setStoryBlock = section('function setStory(storyId){', 'function renderStories(){');
const loadingBlock = section('// ── Loading state ──', '// Keyboard shortcuts overlay');

check(
  'Share state helper is scoped to createMap runtime state',
  /function\s+getState\s*\(\)\s*\{\s*return\s*\{\s*place:\s*activePlaceId,\s*story:\s*activeStoryId\s*\};\s*\}/.test(stateBlock) &&
    /const\s+st\s*=\s*getState\(\)/.test(source),
  'MAP-P0-02 would return if getState() is removed, moved outside createMap, or detached from active state.'
);

check(
  'Search highlight recomputes story membership inside delayed callback',
  searchBlock.includes('const markerStillInStory = !placeId || visiblePlaces().some(p => p.id === placeId);') &&
    !/labelEl\.setAttribute\(['"]fill['"],\s*inStory\s*\?/.test(searchBlock),
  'MAP-P0-03 requires the delayed callback to avoid the renderMarkers-only inStory binding.'
);

check(
  'Clearing search restores exact story opacity contract',
  searchBlock.includes('const visibleIds = new Set(visiblePlaces().map(p => p.id));') &&
    searchBlock.includes('g.style.opacity = markerStoryOpacity(!placeId || visibleIds.has(placeId));') &&
    source.includes("return inStory ? '1' : (activeStoryId === 'main' ? '.15' : '0');") &&
    source.includes('g.style.opacity=markerStoryOpacity(inStory);') &&
    searchBlock.includes('applySearch(true)') &&
    !searchBlock.includes("g.style.opacity = ''"),
  'Clearing a search must use the same opacity as rendering: main context dimmed, other stories hidden.'
);

check(
  'Active search cannot promote an out-of-story marker',
  searchBlock.includes('const visibleIds = new Set(visiblePlaces().map(p => p.id));') &&
    /if\s*\(placeId\s*&&\s*!visibleIds\.has\(placeId\)\)\s*\{[\s\S]{0,120}?g\.style\.opacity\s*=\s*['"]0['"];?[\s\S]{0,80}?return;?/.test(searchBlock),
  'ENGINE-P1-26 requires search to preserve story membership before text matching/highlighting.'
);

check(
  'Stage path grouping rejects missing and out-of-range stage values',
  stageBlock.includes('if(!hasRenderablePoint(p)||!Number.isInteger(p.stage)||p.stage<0||p.stage>=stagePaths.length)return;') &&
    stageBlock.includes('stagePaths[p.stage].push(p);'),
  'ASTRO-P0-01/02 would return if stage-less places reach stagePaths[p.stage].push().'
);

check(
  'Zoom buttons support ordinary and programmatic click',
  zoomBlock.includes('function zoomOnce(dir)') &&
    /_on\(btn,\s*['"]click['"],[\s\S]*?zoomOnce\(dir\)/.test(zoomBlock),
  'MAP-P0-08 requires click/keyboard activation in addition to press-and-hold.'
);

check(
  'Scale bar derives CSS-pixel scale from the rendered canvas and observes resize',
  /const\s+viewScale\s*=\s*getViewScale\(canvas\.getBoundingClientRect\(\),view\)/.test(scaleBlock) &&
    /screenPxPerKm\s*=\s*viewScale\s*\*\s*pxPerKm/.test(scaleBlock) &&
    !/cfg\.W0\s*\/\s*view\.w/.test(scaleBlock) &&
    /scaleResizeObserver\s*=\s*new ResizeObserver/.test(source) &&
    /scaleResizeObserver\.observe\(canvas\)/.test(source) &&
    /scaleResizeObserver\?\.disconnect\(\)/.test(source),
  'MAP-P1-11 requires real rendered-width geometry and resize-aware recomputation.'
);

check(
  'Reduced-motion flyTo resolves the target synchronously',
  /prefers-reduced-motion:\s*reduce/.test(flyBlock) &&
    /if\s*\(reduceMotion\s*\|\|\s*duration\s*<=\s*0\)\s*\{[\s\S]{0,180}?view\s*=\s*\{\.\.\.to\};[\s\S]{0,120}?applyViewBox\(\);[\s\S]{0,80}?return;?/.test(flyBlock),
  'MAP-P1-13 requires the JS camera animation itself to respect reduced motion, not only CSS transitions.'
);

check(
  'Tour renders authored story stage ids rather than sequence indexes',
  tourBlock.includes('const sid=stageIds[tourStepIdx];') &&
    /showCaption\(route\.stages\?\.\[sid\],\s*tourStepIdx,\s*stageIds\)/.test(tourBlock) &&
    /querySelector\(`\.me-stage-dot\[data-stage="\$\{sid\}"\]`\)/.test(tourBlock) &&
    !/route\.stages\s*&&\s*route\.stages\[tourStepIdx\]/.test(tourBlock),
  'MAP-P1-01 requires stories such as Avraam lot [3,5] to retain stage identity during tours.'
);

check(
  'Multi-photo gallery keeps canonical full source, place and index ownership',
  /class="me-clickable-photo"/.test(photoRenderBlock) &&
    /data-photo-index="\$\{i\}"/.test(photoRenderBlock) &&
    /data-src="\$\{esc\(ph\.src\|\|ph\.thumb\|\|''\)\}"/.test(photoRenderBlock) &&
    /closest\(['"]img\.me-clickable-photo['"]\)/.test(photoOwnerBlock) &&
    /getActivePlace\(\)/.test(photoOwnerBlock) &&
    /im\.dataset\.photoIndex=String\(index\)/.test(photoRenderBlock) &&
    /im\.dataset\.src=link\.href/.test(photoRenderBlock) &&
    /trigger\.replaceChildren\(im\)/.test(photoRenderBlock) &&
    /openPhoto\(src,label,img\.dataset\.credit\|\|'',activePlace,photoIndex,trigger\|\|document\.activeElement\)/.test(photoOwnerBlock),
  'MAP-P1-18 requires modal swipe state to start from the clicked full-size photo, not a thumbnail-only delegated image.'
);

check(
  'Verified waypoint labels are screen-space readable anchors',
  waypointBlock.includes("g.setAttribute('data-screen-anchor','waypoint')") &&
    waypointBlock.includes("g.setAttribute('data-map-x',String(wp.x))") &&
    waypointBlock.includes("g.setAttribute('data-map-y',String(wp.y))") &&
    /createElementNS\([^\n]+,'rect'\)/.test(waypointBlock) &&
    /setAttribute\(['"]font-size['"],['"]11['"]\)/.test(waypointBlock),
  'WAYP-P1-01 requires labels to remain legible in CSS-pixel space with a readable background.'
);

check(
  'Map notifications use one persistent polite live region',
  toastBlock.includes("toastEl.setAttribute('role','status')") &&
    toastBlock.includes("toastEl.setAttribute('aria-live','polite')") &&
    toastBlock.includes("toastEl.setAttribute('aria-atomic','true')") &&
    /function showStoryToast\(story\)\s*\{[\s\S]{0,180}?showToast\(/.test(storyToastBlock) &&
    !/document\.createElement\(['"]div['"]\)/.test(storyToastBlock) &&
    /showStoryToast\(story\)/.test(setStoryBlock),
  'ENGINE-P2-04 requires one canonical status owner instead of a second temporary story-notification DOM.'
);

check(
  'Ready route data does not show an artificial blocking loading overlay by default',
  /if\s*\(opts\.showLoading\s*===\s*true\)\s*\{/.test(loadingBlock) &&
    /className=['"]me-loading['"]/.test(loadingBlock),
  'ENGINE-P2-03 permits the blocking loading overlay only as an explicit opt-in while route data is genuinely pending.'
);

check(
  'Screen-space anchors use SVG meet scale and reapply after canvas resize',
  /const\s+viewScale\s*=\s*getViewScale\(canvasRect,view\)/.test(source) &&
    /const\s+unitsPerPixel\s*=\s*1\/Math\.max\(viewScale,Number\.EPSILON\)/.test(source) &&
    /scaleResizeObserver\s*=\s*new ResizeObserver\(\(\)\s*=>\s*\{[\s\S]{0,800}?view=clampViewAround[\s\S]{0,180}?applyViewBox\(\)/.test(source),
  'WAYP-P1-01 and all data-screen-anchor geometry require the actual xMidYMid meet scale to be reapplied on resize.'
);


check(
  'Shared MapEngine bootstrap owns route fetch, resources, options and ready state',
  /async function mountRoute\(target,config=\{\}\)/.test(source) &&
    /loadRoute\(routeUrl,config\.fetchOptions\|\|\{\}\)/.test(source) &&
    /Object\.entries\(config\.resources\|\|\{\}\)/.test(source) &&
    /typeof config\.transformRoute===['"]function['"]/.test(source) &&
    /typeof config\.afterCreate===['"]function['"]/.test(source) &&
    /typeof instance\.destroy===['"]function['"]\)instance\.destroy\(\)/.test(source) &&
    /config\.baseGeoUrl\?\?route\?\.meta\?\.base_geo_url/.test(source) &&
    /readCoordinateSpacePayload\(config,route\?\.meta\?\.id\)/.test(source) &&
    /kmPerUnit:coordinateSpace\.kmPerUnit,scaleStatus:coordinateSpace\.scaleStatus/.test(source) &&
    /data-map-coordinate-family/.test(source) &&
    /data-map-km-per-unit/.test(source) &&
    /readArchaeologyProjection\(config\.archaeologyPayloadId\|\|['"]map-archaeology-projection['"]\)/.test(source) &&
    /container\.setAttribute\(['"]data-map-state['"],['"]ready['"]\)/.test(source),
  'All MapEngine routes must share one fetch/create/ready lifecycle instead of duplicating it in route components.'
);

check(
  'Shared runtime boundary delegates boot and owns missing-engine failure UI',
  /function bootEngineRoute\(config\)/.test(fallbackSource) &&
    /engine\.bootRoute\(options\)/.test(fallbackSource) &&
    /data-map-coordinate-space/.test(fallbackSource) &&
    /mapId:\s*string/.test(fallbackSource) &&
    /data-map-id=\{mapId\}/.test(fallbackSource) &&
    /\{mapId && \(/.test(fallbackSource) &&
    /archaeologyMapId && <MapArchaeologyProjectionBootstrap/.test(fallbackSource) &&
    /data-coordinate-spaces/.test(fallbackSource) &&
    /coordinateSpaceRegistryJson/.test(fallbackSource) &&
    /renderFailure\(container/.test(fallbackSource),
  'MapRuntimeFallback must remain the one fail-visible boundary when MapEngine itself is unavailable.'
);

check(
  'Live route components use the shared bootstrap instead of route-local engine lifecycles',
  /GBMapRuntime\.bootEngineRoute\(/.test(avraamMapSource) &&
    /GBMapRuntime\.bootEngineRoute\(/.test(ishodMapSource) &&
    /mapId="avraam"/.test(avraamMapSource) &&
    /mapId="ishod"/.test(ishodMapSource) &&
    !/fetch\(['"]route\.json['"]\)/.test(avraamMapSource) &&
    !/fetch\(['"]route\.json['"]\)/.test(ishodMapSource) &&
    !/MapEngine\.createMap\(/.test(avraamMapSource) &&
    !/MapEngine\.createMap\(/.test(ishodMapSource),
  'Avraam and Ishod must express only route configuration/hooks; fetch/create/ready belongs to MapEngine.'
);

check(
  'Route code never monkey-patches shared MapEngine methods',
  !/(?:window\.)?MapEngine\.[A-Za-z_$][\w$]*\s*=(?!=)/.test(avraamMapSource) &&
    !/(?:window\.)?MapEngine\.[A-Za-z_$][\w$]*\s*=(?!=)/.test(ishodMapSource) &&
    !/engine\.createMap\s*=(?!=)/.test(ishodPageSource) &&
    !/var createMap\s*=\s*engine\.createMap/.test(ishodPageSource),
  'Route pages/components must pass config/hooks through the shared bootstrap, never mutate the shared engine API.'
);

check(
  'Shared label declutter uses a generic route annotation contract',
  /data-map-declutter-annotation/.test(source) &&
    !/pihahiroth-corridor-label/.test(source) &&
    /data-map-declutter-annotation/.test(ishodMapSource),
  'MapEngine must not know route-specific annotation class names; routes opt in through data-map-declutter-annotation.'
);

check(
  'Map pages share one document shell and one search/application rail',
  /AppSearchSurface/.test(mapSearchRailSource) &&
    /<MapSearchRail\s*\/>/.test(mapPageShellSource) &&
    /class="has-app-search-map"/.test(mapPageShellSource) &&
    /<MapPageShell>/.test(avraamPageSource) &&
    /<MapPageShell>/.test(ishodPageSource) &&
    !/AppSearchSurface/.test(avraamPageSource) &&
    !/AppSearchSurface/.test(ishodPageSource) &&
    !/<nav[^>]+map-search-rail/.test(avraamPageSource) &&
    !/<nav[^>]+map-search-rail/.test(ishodPageSource) &&
    !/<body\b/.test(avraamPageSource) &&
    !/<body\b/.test(ishodPageSource),
  'Strict-native map document/chrome belongs in MapPageShell + MapSearchRail, not route pages.'
);

// Exercise the exported model with both supported story dialects.
{
  const engine = require('../karty/_engine/map-engine.js');
  const stages = [{n:'I'}, {n:'II'}];
  const places = [{id:'revisited',stage:0}, {id:'area',stage:null,renderSinglePoint:false,narrativeStage:1}];
  const data = {stages,places,stories:[
    {id:'main',stages:[],places:null},
    {id:'return',stages:[1],places:['revisited'],narrative_stages:{revisited:1}},
    {id:'subset',stage_ids:[1],place_ids:['revisited'],narrative_stages:{revisited:1}}
  ]};
  const stage=(story,id='revisited')=>engine.getPanelModel(data,id,story).stage;
  check('Story-specific stage keeps chronology separate from a second visit',
    engine.auditStoryDefinitions(data).ok && stage('return')===stages[1] && stage('subset')===stages[1] &&
    stage('main')===stages[0] && stage(undefined)===stages[0] && stage('main','area')===stages[1] &&
    places[0].stage===0 && places[1].stage===null);
  data.stories[1].narrative_stages.revisited=9;
  data.stories[2].place_ids=[];
  check('A missing stage or filtered place cannot override a chronological stage',
    !engine.auditStoryDefinitions(data).ok && stage('return')===stages[0] && stage('subset')===stages[0]);
}

if (failures) {
  console.error(`\n❌ map-engine regression guard: ${failures} failed check(s)`);
  process.exit(1);
}

console.log('\n✅ map-engine regression guard passed');
