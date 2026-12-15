'use strict';

/** Effective sheet input boundary. A route-specific authority is data, not a
 * renderer variant. Until the interactive and print consumers migrate here,
 * retain their existing contract and reject any unsupported authority.
 */
const CONTRACTS = Object.freeze({
  ishod: Object.freeze({
    file: 'pihahiroth-authority.json',
    authorityId: 'PRODUCT-ATLAS-PIHAHIROTH-UNCERTAINTY-2026-08-02',
    researchAuthorityId: 'ATLAS-PIHAHIROTH-AUTHORITY-2026-08-02',
    placeId: 'pihahiroth',
    corridorIds: ['PH-CAND-NORTH', 'PH-CAND-BALLAH', 'PH-CAND-BITTER'],
    omitWaypoints: ['wp-suez'],
    breakAfter: 'etham'
  })
});

const authorityFileForMap = slug => CONTRACTS[slug]?.file || null;
const requireValue = (ok, message) => {
  if (!ok) throw new Error(`Atlas effective route: ${message}`);
};
const text = value => typeof value === 'string' && value.trim().length > 0;
// Both tuple slots are read explicitly: Array#every skips holes, so a sparse [x, , ]
// passed a `every(Number.isFinite)` check and later printed NaN into the SVG.
const point = value => Array.isArray(value) && value.length === 2 &&
  Number.isFinite(value[0]) && Number.isFinite(value[1]);
const PATH_NUMBER = String.raw`-?(?:\d+(?:\.\d*)?|\.\d+)`;
const PATH_PAIR = `(${PATH_NUMBER}),(${PATH_NUMBER})`;

/** Bounded signed area of one explicitly authored closed M/L/C/Z corridor.
 * Returns null outside the supported grammar, for an unclosed or zero-extent
 * outline, and for a zero signed area (degenerate or cancelling winding).
 * A non-null area is a conservative geometry witness, not proof of painted
 * area, viewport visibility or raster appearance.
 */
function corridorArea(d) {
  if (typeof d !== 'string') return null;
  const start = new RegExp(`^M\\s*${PATH_PAIR}`).exec(d);
  if (!start) return null;
  let p = [Number(start[1]), Number(start[2])];
  const first = p.slice();
  const segments = [];
  const line = new RegExp(`^\\s*L\\s*${PATH_PAIR}`);
  const cubic = new RegExp(`^\\s*C\\s*${PATH_PAIR}\\s+${PATH_PAIR}\\s+${PATH_PAIR}`);
  let closed = false;
  let i = start[0].length;
  while (i < d.length) {
    const rest = d.slice(i);
    if (/^\s*Z\s*$/.test(rest)) {
      segments.push([p, first]);
      closed = true;
      break;
    }
    const match = line.exec(rest) || cubic.exec(rest);
    if (!match) return null;
    const points = [];
    for (let j = 1; j < match.length; j += 2) points.push([Number(match[j]), Number(match[j + 1])]);
    segments.push([p, ...points]);
    p = points[points.length - 1];
    i += match[0].length;
  }
  if (!closed || segments.length < 2) return null;
  const vertices = segments.flat();
  if (!vertices.every(pt => pt.every(Number.isFinite))) return null;
  const extent = Math.max(...vertices.flatMap(pt => pt.map((v, j) => Math.abs(v - first[j]))));
  if (!Number.isFinite(extent) || extent === 0) return null;
  const poly = q => q.length === 2 ? [q[0], q[1] - q[0]] :
    [q[0], 3 * (q[1] - q[0]), 3 * (q[2] - 2 * q[1] + q[0]), q[3] - 3 * q[2] + 3 * q[1] - q[0]];
  let twice = 0;
  for (const segment of segments) {
    const q = segment.map(pt => pt.map((v, j) => (v - first[j]) / extent));
    const x = poly(q.map(pt => pt[0]));
    const y = poly(q.map(pt => pt[1]));
    for (let j = 0; j < x.length; j++) {
      for (let k = 1; k < y.length; k++) twice += (x[j] * k * y[k] - y[j] * k * x[k]) / (j + k);
    }
  }
  if (!Number.isFinite(twice) || Math.abs(twice) <= 1e-10) return null;
  const area = Math.abs(twice) / 2 * extent * extent;
  return Number.isFinite(area) && area > 0 ? area : null;
}

// ═══ E1: палитра территорий (уделы колен + царства), пастель по эталону 05/07.
// Заливка идёт на opacity ~.4 (см. CSS .region-fill), потому тона насыщенные.
const REGION_TINTS = Object.freeze({
  judah: '#c0603f', benjamin: '#d9a441', ephraim: '#6f9a52', manasseh: '#4fa39a',
  dan: '#d98b6a', simeon: '#9a6fa8', gad: '#d98a45', reuben: '#6a86b8',
  asher: '#8f9a52', naphtali: '#d7c24a', zebulun: '#a86fa0', issachar: '#c9b877',
  levi: '#9a7fb0',
  // царства (M4/M3)
  israel: '#6a86b8', judah_k: '#d9a441', other: '#b0a486', edom: '#b07a55',
});

const regionTint = value => value === undefined ? '#b0a486' :
  typeof value === 'string' && Object.hasOwn(REGION_TINTS, value) ? REGION_TINTS[value] : null;
const plainRecord = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function assertRouteCollections(route) {
  requireValue(plainRecord(route), 'sheet route is not an object');
  for (const key of ['places', 'stages', 'route_via', 'overlays', 'verified_waypoints', 'regions']) {
    const required = key === 'places' || key === 'stages';
    if (!required && !Object.hasOwn(route, key)) continue;
    const list = route[key];
    requireValue(Array.isArray(list), `${key} must be an array`);
    requireValue(!required || list.length > 0, `${key} must not be empty`);
    for (let index = 0; index < list.length; index++) {
      requireValue(plainRecord(list[index]), `${key}[${index}] must be an object`);
    }
  }
}

// The public sheet accepts authored polygon commands only. This is distinct
// from the separately governed uncertainty corridor grammar (which allows C).
const regionPath = new RegExp(`^M\\s*${PATH_PAIR}(?:\\s+L\\s*${PATH_PAIR}){2,}\\s+Z\\s*$`);
const regionVertex = new RegExp(`[ML]\\s*${PATH_PAIR}`, 'g');
function validRegionOutline(d) {
  if (typeof d !== 'string' || d.length > 65536 || !regionPath.test(d)) return false;
  const vertices = Array.from(d.matchAll(regionVertex), match => [Number(match[1]), Number(match[2])]);
  if (!vertices.every(point)) return false;
  const [ox, oy] = vertices[0];
  const extent = vertices.reduce((max, [x, y]) => Math.max(max, Math.abs(x - ox), Math.abs(y - oy)), 0);
  if (!Number.isFinite(extent) || extent === 0) return false;
  const scaled = vertices.map(([x, y]) => [(x - ox) / extent, (y - oy) / extent]);
  const twice = scaled.reduce((area, [x, y], i) => {
    const [nx, ny] = scaled[(i + 1) % scaled.length];
    return area + x * ny - y * nx;
  }, 0);
  return Number.isFinite(twice) && Math.abs(twice) > 1e-10;
}

function assertRegions(regions) {
  const ids = new Set();
  for (const [index, region] of regions.entries()) {
    const label = `regions[${index}]`;
    requireValue(text(region.id) && !ids.has(region.id), `${label} must have a unique non-empty id`);
    ids.add(region.id);
    requireValue(validRegionOutline(region.d), `${label}.d must be a non-degenerate closed M/L polygon`);
    requireValue(regionTint(region.tint) !== null, `${label}.tint must name an own palette entry`);
    requireValue(!Object.hasOwn(region, 'labelPos') || point(region.labelPos), `${label}.labelPos must be a finite [x, y]`);
    requireValue(!Object.hasOwn(region, 'labelSize') ||
      (Number.isFinite(region.labelSize) && region.labelSize > 0 && region.labelSize <= 64), `${label}.labelSize must be in (0, 64]`);
    requireValue(!Object.hasOwn(region, 'badge') ||
      (Number.isInteger(region.badge) && region.badge >= 1 && region.badge <= 12), `${label}.badge must be in [1, 12]`);
    requireValue(!Object.hasOwn(region, 'border') || ['kingdom', 'tribe'].includes(region.border), `${label}.border is unsupported`);
    requireValue(!Object.hasOwn(region, 'era') || ['united', 'divided'].includes(region.era), `${label}.era is unsupported`);
  }
}

const projections = new WeakMap();

function resolveEffectiveRoute(slug, raw, authority = null) {
  assertRouteCollections(raw);
  const contract = CONTRACTS[slug];
  if (!contract) {
    requireValue(!authority, `unsupported authority for ${slug}`);
    return { route: raw, uncertainty: null };
  }
  requireValue(authority && authority.schemaVersion === 1, 'required authority missing or incompatible');
  requireValue(authority.authorityId === contract.authorityId &&
    authority.researchAuthorityId === contract.researchAuthorityId &&
    authority.route === `/karty/${slug}/` && authority.placeId === contract.placeId,
    'authority identity drift');
  requireValue(authority.status === 'PUBLIC_UNCERTAINTY_CORRIDORS_NO_AUTHORITATIVE_POINT' &&
    authority.exactCoordinateStatus === 'UNRESOLVED' && authority.renderSinglePoint === false &&
    authority.counts?.authoritativePoints === 0 && authority.counts?.directQuotesApproved === 0 &&
    authority.sourceContract?.authoritativePoints === 0 && authority.sourceContract?.directQuotesApproved === false &&
    authority.rightsContract?.geometry === 'ORIGINAL_SCHEMATIC_GEOMETRY' &&
    authority.rightsContract?.publicationState === 'APPROVED_FOR_SCHEMATIC_UNCERTAINTY_RENDERING',
    'authority no-point or rights boundary drift');
  requireValue(text(authority.readerLabel) && text(authority.palaeowaterDisclaimer), 'missing reader boundary');
  requireValue(Array.isArray(authority.corridors) &&
    JSON.stringify(authority.corridors.map(c => c.featureId)) === JSON.stringify(contract.corridorIds),
    'corridor order or identity drift');
  const sources = new Set(authority.sourceContract.sourceIds || []);
  requireValue(Array.isArray(authority.forbiddenRuntimeClaims) &&
    authority.forbiddenRuntimeClaims.length > 0 && authority.forbiddenRuntimeClaims.every(text),
    'missing forbidden-claim boundary');
  for (const c of authority.corridors) {
    requireValue(c.geometryType === 'SCHEMATIC_UNCERTAINTY_CORRIDOR' &&
      c.rights === 'ORIGINAL_SCHEMATIC_GEOMETRY' &&
      ['ALTERNATIVE','CANDIDATE'].includes(c.status) &&
      ['LOW','MODERATE_LOW','MODERATE'].includes(c.confidence) &&
      text(c.evidenceClass) && text(c.label) && text(c.shortLabel) &&
      corridorArea(c.d) !== null &&
      point(c.labelPos) && point(c.centroid) &&
      /^#[0-9a-f]{6}$/i.test(c.fill) &&
      Array.isArray(c.sourceIds) && c.sourceIds.length >= 5 &&
      new Set(c.sourceIds).size === c.sourceIds.length && c.sourceIds.every(id => sources.has(id)),
      `invalid governed corridor: ${c.featureId}`);
  }
  const route = JSON.parse(JSON.stringify(raw));
  const historical = route.places?.find(p => p.id === contract.placeId);
  requireValue(historical && route.places.filter(p => p.id === contract.placeId).length === 1,
    'historical source record missing or ambiguous');
  const panel = authority.panel;
  const panelFields = ['name','he','kick','id1','id2','ep1','ep2','story','arch','dispute'];
  requireValue(panel && panelFields.every(key => text(panel[key])), 'incomplete authority panel');
  const place = {
    id: historical.id, placeId: historical.placeId, ...Object.fromEntries(panelFields.map(key => [key, panel[key]])),
    bible: historical.bible, photos: [], stage: null, noRoute: true, asRegion: true,
    uncertaintyAuthorityId: authority.authorityId, exactCoordinateStatus: authority.exactCoordinateStatus,
    bible_extra: '<p class="bib-note"><b>Граница карты:</b> событие перехода исповедуется как реальное Божье избавление; точная современная координата в этой публикации не утверждается.</p>'
  };
  route.places = route.places.map(p => p.id === place.id ? place : p);
  // The gap used to be pinned to `stop.stage === historical.stage`, which encoded the
  // pre-KANON reading of the Ishod stages and throws as soon as that reading is
  // corrected (etham 0, pihahiroth 1, Ex 13:20 -> 14:2). The boundary is now the
  // authored stop order, not an equality of stages: the uncertainty sits in the gap
  // between the last known rendered stop (Etham) and the next renderable stop, with
  // the stop itself renderable, finite and interior. The corrected KANON bytes put
  // Pihahiroth immediately after Etham with `historical.stage === stop.stage + 1`.
  // The documented legacy bytes (product HEAD before the KANON order fix) put it
  // immediately before Etham with equal stages; that version is accepted only when
  // both the adjacency and the stage relation match it exactly. Any other adjacency
  // is rejected, so a stray reorder cannot ride along as "close enough".
  const isRenderableStop = (p) => typeof p.stage === 'number' && Number.isInteger(p.stage) &&
    p.type !== 'region' && p.type !== 'cand' && p.type !== 'lot' && !p.noRoute && !p.asRegion;
  const stops = route.places.filter(isRenderableStop);
  const stop = route.places.find(p => p.id === contract.breakAfter);
  const stopAt = stops.findIndex(p => p.id === contract.breakAfter);
  const stopAtPlaces = route.places.findIndex(p => p.id === contract.breakAfter);
  const placeAt = route.places.findIndex(p => p.id === contract.placeId);
  const stopStage = Number.isInteger(stop?.stage) ? stop.stage : NaN;
  const historicalStage = Number.isInteger(historical.stage) ? historical.stage : NaN;
  const correctedOrder = placeAt === stopAtPlaces + 1 && historicalStage === stopStage + 1;
  const legacyOrder = placeAt === stopAtPlaces - 1 && historicalStage === stopStage;
  requireValue(stop &&
    route.places.filter(p => p.id === contract.breakAfter).length === 1 &&
    route.places.filter(p => p.id === contract.placeId).length === 1 &&
    !isRenderableStop(place) &&
    placeAt >= 0 &&
    stopAt > 0 && stopAt < stops.length - 1 &&
    Number.isFinite(stop.x) && Number.isFinite(stop.y) &&
    Number.isInteger(stops[stopAt - 1].stage) && Number.isInteger(stops[stopAt + 1].stage) &&
    stops[stopAt + 1].stage > stop.stage &&
    stops.every((p, i) => i === 0 || p.stage >= stops[i - 1].stage) &&
    (correctedOrder || legacyOrder),
    'route gap boundary is no longer valid');
  route.verified_waypoints = (route.verified_waypoints || []).filter(w => !contract.omitWaypoints.includes(w.id));
  delete route.signature;
  route.scientific_variants = {
    ...route.scientific_variants,
    [place.id]: authority.corridors.map(c => ({
      title: c.label, detail: authority.readerLabel + ' ' + authority.palaeowaterDisclaimer,
      status: c.status === 'ALTERNATIVE' ? 'alternative' : 'candidate',
      confidence: c.confidence, sourceIds: [...c.sourceIds]
    }))
  };
  // Match the static projection's withholding policy, never rewrite a
  // forbidden claim into a new factual assertion.
  const withheld = [];
  for (const p of route.places) {
    for (const key of ['story','bible','arch','dispute','he_deep','bible_extra']) {
      if (typeof p[key] === 'string' && authority.forbiddenRuntimeClaims.some(term => p[key].includes(term))) {
        withheld.push(`${p.id}.${key}`);
        p[key] = '';
      }
    }
  }
  requireValue(!authority.forbiddenRuntimeClaims.some(term => JSON.stringify(route).includes(term)),
    'unhandled forbidden claim in effective route');
  const uncertainty = Object.freeze({
    authorityId: authority.authorityId, placeId: place.id,
    readerLabel: authority.readerLabel, palaeowaterDisclaimer: authority.palaeowaterDisclaimer,
    corridors: Object.freeze(authority.corridors.map(c => Object.freeze({
      featureId: c.featureId, label: c.label, shortLabel: c.shortLabel,
      status: c.status, confidence: c.confidence, evidenceClass: c.evidenceClass,
      rights: c.rights, sourceIds: Object.freeze([...c.sourceIds]),
      d: c.d, fill: c.fill, labelPos: Object.freeze([...c.labelPos])
    }))),
    breakAfter: contract.breakAfter, withheld: Object.freeze(withheld)
  });
  projections.set(route, uncertainty);
  return { route, uncertainty };
}

/** Renderer input boundary shared with the sheet renderer.
 *
 * `sheet-engine.js` builds the hero route from every place with a numeric stage and then
 * interpolates its coordinates through catmullRom. A fractional stage is printed verbatim,
 * and a missing coordinate becomes `NaN` inside the published SVG (W391); an orphan,
 * duplicated or terminal `via.after` silently changes the drawn route (W392). Neither is
 * visible to the resolver, which only inspects the governed uncertainty boundary, so the
 * check runs here — once, for every sheet, before any coordinate is interpolated.
 * Malformed input fails closed: nothing is dropped silently to make the render succeed.
 */
const RENDER_STOP_SKIPPED_TYPES = new Set(['region', 'cand', 'lot']);
const isRenderableStop = (place) => !!place && typeof place.stage === 'number' &&
  !RENDER_STOP_SKIPPED_TYPES.has(place.type) && !place.noRoute && !place.asRegion;

function assertRenderInputGeometry(route, uncertainty) {
  assertRouteCollections(route);
  assertRegions(route.regions ?? []);
  const places = route.places;
  // W401: the frame is validated here, before the renderer derives anything from it.
  // A declared viewport that is not a positive finite frame, or a fallback that has no
  // located place to derive one from, otherwise reaches the SVG as NaN/Infinity.
  const declaredViewport = route?.meta?.sheet_viewport ?? route?.meta?.viewport_init ?? null;
  if (declaredViewport != null) {
    requireValue(typeof declaredViewport === 'object' && !Array.isArray(declaredViewport),
      `sheet viewport is not an object (${JSON.stringify(declaredViewport)})`);
    requireValue(Number.isFinite(declaredViewport.cx) && Number.isFinite(declaredViewport.cy),
      `sheet viewport has no finite center (${declaredViewport.cx}, ${declaredViewport.cy})`);
    requireValue(Number.isFinite(declaredViewport.w) && declaredViewport.w > 0,
      `sheet viewport width ${JSON.stringify(declaredViewport.w)} is not a positive finite number`);
  } else {
    const located = places.filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y));
    requireValue(located.length > 0,
      'route declares no sheet viewport and has no located place to derive a frame from');
  }
  const stages = route.stages;
  const stops = places.filter(isRenderableStop);
  for (const stop of stops) {
    requireValue(Number.isInteger(stop.stage),
      `route stop ${stop.id} has a non-integer stage ${JSON.stringify(stop.stage)}; the renderer prints it verbatim`);
    requireValue(stop.stage >= 0 && stop.stage < stages.length,
      `route stop ${stop.id} has stage ${stop.stage} outside [0, ${stages.length})`);
    requireValue(point([stop.x, stop.y]),
      `route stop ${stop.id} has no finite position (${stop.x}, ${stop.y})`);
  }
  const stopIds = new Set(stops.map((stop) => stop.id));
  const lastStopId = stops.length ? stops[stops.length - 1].id : null;
  const bent = new Set();
  const routeVia = route.route_via ?? [];
  routeVia.forEach((via, index) => {
    const label = `route_via[${index}]`;
    requireValue(via && text(via.after), `${label} has no 'after' stop`);
    requireValue(stopIds.has(via.after), `${label} refers to ${via.after}, which is not a rendered route stop`);
    requireValue(via.after !== lastStopId, `${label} bends after the last stop ${via.after}; there is no segment left`);
    requireValue(!bent.has(via.after), `${label} repeats 'after' ${via.after}; a duplicated entry silently wins`);
    requireValue(Array.isArray(via.pts) && via.pts.length > 0, `${label} has no support points`);
    via.pts.forEach((pt, j) => requireValue(point(pt), `${label}.pts[${j}] is not a finite [x, y]`));
    bent.add(via.after);
  });
  const overlays = route.overlays ?? [];
  overlays.forEach((overlay, index) => {
    requireValue(!!overlay && typeof overlay === 'object', `overlays[${index}] is not an object`);
    if (overlay.path != null) {
      requireValue(Array.isArray(overlay.path), `overlays[${index}].path is not an array of points`);
      overlay.path.forEach((pt, j) => requireValue(point(pt), `overlays[${index}].path[${j}] is not a finite [x, y]`));
    }
    if (overlay.labelPos != null) requireValue(point(overlay.labelPos), `overlays[${index}].labelPos is not a finite [x, y]`);
  });
  const waypoints = route.verified_waypoints ?? [];
  waypoints.forEach((waypoint, index) => {
    requireValue(!!waypoint && Number.isFinite(waypoint.x) && Number.isFinite(waypoint.y),
      `verified_waypoints[${index}] has no finite position`);
  });
  const campaign = route?.campaign;
  if (campaign != null) {
    requireValue(campaign && typeof campaign === 'object' && !Array.isArray(campaign),
      'campaign is not an object');
    if (campaign.path != null) {
      requireValue(Array.isArray(campaign.path), 'campaign.path is not an array of points');
      campaign.path.forEach((pt, index) => requireValue(point(pt),
        `campaign.path[${index}] is not a finite [x, y]`));
    }
    if (campaign.places != null) {
      requireValue(Array.isArray(campaign.places), 'campaign.places is not an array');
      campaign.places.forEach((place, index) => requireValue(place &&
        Number.isFinite(place.x) && Number.isFinite(place.y),
        `campaign.places[${index}] has no finite position`));
    }
    if (campaign.notePos != null) requireValue(point(campaign.notePos),
      'campaign.notePos is not a finite [x, y]');
  }
  if (uncertainty) {
    const index = stops.findIndex((stop) => stop.id === uncertainty.breakAfter);
    requireValue(index >= 0, `uncertainty breakAfter ${JSON.stringify(uncertainty.breakAfter)} is not a rendered route stop`);
    requireValue(index < stops.length - 1, 'uncertainty breakAfter is the last stop; nothing is left to break');
  }
}

function assertEffectiveRoute(slug, route, uncertainty) {
  assertRenderInputGeometry(route, uncertainty);
  if (!authorityFileForMap(slug)) {
    requireValue(!uncertainty, `unexpected uncertainty projection for ${slug}`);
    return;
  }
  requireValue(uncertainty && projections.get(route) === uncertainty,
    `governed route ${slug} must be resolved before rendering`);
}

module.exports = { authorityFileForMap, resolveEffectiveRoute, assertEffectiveRoute, assertRenderInputGeometry, isRenderableStop, regionTint };
