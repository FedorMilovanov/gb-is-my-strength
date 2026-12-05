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
const point = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
const projections = new WeakMap();

function resolveEffectiveRoute(slug, raw, authority = null) {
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
      typeof c.d === 'string' && /^M[0-9., ML CZ-]+Z$/.test(c.d) &&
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
  const stop = route.places.find(p => p.id === contract.breakAfter);
  requireValue(stop && Number.isInteger(stop.stage) && stop.stage === historical.stage &&
    Number.isFinite(stop.x) && Number.isFinite(stop.y) &&
    route.places.some(p => Number.isInteger(p.stage) && p.stage > stop.stage),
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

function assertEffectiveRoute(slug, route, uncertainty) {
  if (!authorityFileForMap(slug)) {
    requireValue(!uncertainty, `unexpected uncertainty projection for ${slug}`);
    return;
  }
  requireValue(uncertainty && projections.get(route) === uncertainty,
    `governed route ${slug} must be resolved before rendering`);
}

module.exports = { authorityFileForMap, resolveEffectiveRoute, assertEffectiveRoute };
