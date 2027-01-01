'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const MapEngine = require('../karty/_engine/map-engine.js');

const ROOT = path.resolve(__dirname, '..');
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'karty/_shared/route.schema.json'), 'utf8'));
const schemaCapabilities = schema.properties?.capabilities?.items?.enum || [];
const schemaArchetypes = schema.properties?.archetype?.enum || [];
const routeSlugs = ['avraam','early-church','ishod','maccabim','melachim','nachalo','pavel','revelation','shoftim','shvatim','yeshua'];
const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');

assert.equal(MapEngine.version, '0.63.0', 'capability runtime belongs to MapEngine v0.63.0');
assert.deepEqual(MapEngine.ROUTE_CAPABILITY_VALUES, schemaCapabilities, 'engine capability vocabulary must equal route schema');
assert.deepEqual(MapEngine.ROUTE_ARCHETYPE_VALUES, schemaArchetypes, 'engine archetype vocabulary must equal route schema');

for (const slug of routeSlugs) {
  const file = path.join(ROOT, 'karty', slug, 'route.json');
  const route = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(MapEngine.normalizeRouteArchetype(route), route.archetype, `${slug}: archetype must be runtime-recognized`);
  assert.deepEqual(MapEngine.normalizeRouteCapabilities(route), route.capabilities, `${slug}: capabilities must be canonical and runtime-recognized`);

  const projected = MapEngine.projectRouteCapabilities(route);
  const caps = new Set(route.capabilities);
  assert.deepEqual(projected.capabilities, route.capabilities, `${slug}: projected capabilities drift`);

  if (caps.has('stages')) assert(projected.stages.length > 0, `${slug}: stages capability has no stage data`);
  else assert.equal(projected.stages.length, 0, `${slug}: undeclared stages leaked into runtime`);

  if (caps.has('stories')) assert(projected.stories.length > 0, `${slug}: stories capability has no story data`);
  else assert.equal(projected.stories.length, 0, `${slug}: undeclared stories leaked into runtime`);

  if (caps.has('layers')) assert((projected.layers || []).length > 0, `${slug}: layers capability has no layer data`);
  else assert.equal((projected.layers || []).length, 0, `${slug}: undeclared layers leaked into runtime`);

  if (caps.has('timeline')) assert((projected.timeline || []).length > 0, `${slug}: timeline capability has no timeline data`);
  else assert.equal((projected.timeline || []).length, 0, `${slug}: undeclared timeline leaked into runtime`);

  if (caps.has('signature')) assert(projected.signature && projected.signature.type, `${slug}: signature capability has no signature data`);
  else assert.equal(projected.signature, undefined, `${slug}: undeclared signature leaked into runtime`);

  if (!caps.has('interpretations')) {
    assert.equal(projected.scientific_variants, undefined, `${slug}: undeclared scientific variants leaked`);
    assert.equal(projected.variants, undefined, `${slug}: undeclared variant alias leaked`);
    for (const place of projected.places) {
      assert.equal(place?.arch, undefined, `${slug}: undeclared archaeology body leaked for ${place?.id}`);
      assert.equal(place?.dispute, undefined, `${slug}: undeclared dispute body leaked for ${place?.id}`);
    }
  }
}

const rich = {
  archetype: 'thematic',
  capabilities: ['stages'],
  meta: { id: 'capability-fixture' },
  stages: [{ n: 'I' }],
  stories: [{ id: 'main', label: 'Main' }],
  layers: [{ id: 'x', label: 'X' }],
  timeline: [{ era: '1', label: 'One', stage: 0 }],
  signature: { type: 'lampstands', label: 'Signature' },
  scientific_variants: { p1: [{ title: 'Variant' }] },
  regions: [{ id: 'fixture-land', name: 'Fixture land', d: 'M0,0 L10,0 L10,10 L0,10 Z', tint: 'judah', labelPos: [5, 6], labelSize: 6, badge: 1, border: 'kingdom' }],
  places: [{ id: 'p1', x: 1, y: 2, stage: 0, story: 'Story', arch: 'Arch', dispute: 'Dispute' }],
};
const staged = MapEngine.projectRouteCapabilities(rich);
assert.equal(staged.stages.length, 1, 'declared stages must survive projection');
assert.equal(staged.places[0].stage, 0, 'declared place stage must survive projection');
assert.equal(staged.stories.length, 0, 'undeclared stories must fail closed');
assert.equal((staged.layers || []).length, 0, 'undeclared layers must fail closed');
assert.equal((staged.timeline || []).length, 0, 'undeclared timeline must fail closed');
assert.equal(staged.signature, undefined, 'undeclared signature must fail closed');
assert.equal(staged.places[0].arch, undefined, 'undeclared interpretations must fail closed');
assert.equal(staged.places[0].dispute, undefined, 'undeclared disputes must fail closed');
assert.equal(staged.scientific_variants, undefined, 'undeclared scientific variants must fail closed');
assert.equal(staged.regions, undefined, 'undeclared regions must fail closed');
assert.equal(rich.stories.length, 1, 'projection must not mutate source stories');
assert.equal(rich.places[0].arch, 'Arch', 'projection must not mutate source place content');

const legacyRich = {...rich};
delete legacyRich.capabilities;
const legacyCaps = ['stages','stories','layers','timeline','signature','interpretations','regions'];
assert.deepEqual(
  MapEngine.normalizeRouteCapabilities(legacyRich),
  legacyCaps,
  'legacy routes without a capabilities property must infer data-backed surfaces',
);
const legacyProjected = MapEngine.projectRouteCapabilities(legacyRich);
assert.deepEqual(legacyProjected.capabilities, legacyCaps, 'legacy projection must publish inferred capabilities');
assert.equal(legacyProjected.stories.length, 1, 'legacy stories must remain available');
assert.equal(legacyProjected.stages.length, 1, 'legacy stages must remain available');
assert.equal(legacyProjected.layers.length, 1, 'legacy layers must remain available');
assert.equal(legacyProjected.timeline.length, 1, 'legacy timeline must remain available');
assert.equal(Boolean(legacyProjected.signature), true, 'legacy signature must remain available');
assert.equal(legacyProjected.places[0].arch, 'Arch', 'legacy interpretation content must remain available');
assert.equal(legacyProjected.places[0].dispute, 'Dispute', 'legacy dispute content must remain available');
assert.equal(Boolean(legacyProjected.scientific_variants), true, 'legacy scientific variants must remain available');
assert.equal((legacyProjected.regions || []).length, 1, 'legacy regions must remain available');

const explicitEmpty = MapEngine.projectRouteCapabilities({...legacyRich, capabilities: []});
assert.deepEqual(explicitEmpty.capabilities, [], 'an explicit empty capability set must remain authoritative');
assert.equal(explicitEmpty.stories.length, 0, 'explicit capabilities must fail closed for stories');
assert.equal(explicitEmpty.stages.length, 0, 'explicit capabilities must fail closed for stages');
assert.equal(explicitEmpty.layers.length, 0, 'explicit capabilities must fail closed for layers');
assert.equal(explicitEmpty.timeline.length, 0, 'explicit capabilities must fail closed for timeline');
assert.equal(explicitEmpty.signature, undefined, 'explicit capabilities must fail closed for signature');
assert.equal(explicitEmpty.places[0].arch, undefined, 'explicit capabilities must fail closed for interpretations');
assert.equal(explicitEmpty.regions, undefined, 'explicit capabilities must fail closed for regions');

const regionsOnly = MapEngine.projectRouteCapabilities({...rich, capabilities: ['regions']});
assert.equal(regionsOnly.regions.length, 1, 'declared regions must survive projection');
assert.equal(regionsOnly.signature, undefined, 'declared regions must not leak other surfaces');

const interpretationsOnly = MapEngine.projectRouteCapabilities({...rich, capabilities: ['interpretations']});
assert.equal(interpretationsOnly.stages.length, 0, 'undeclared stages must be removed');
assert.equal(interpretationsOnly.places[0].stage, undefined, 'undeclared place stage must be removed');
assert.equal(interpretationsOnly.places[0].arch, 'Arch', 'declared interpretations must preserve archaeology');
assert.equal(interpretationsOnly.places[0].dispute, 'Dispute', 'declared interpretations must preserve dispute content');
assert(interpretationsOnly.scientific_variants, 'declared interpretations must preserve scientific variants');
assert.equal(interpretationsOnly.regions, undefined, 'interpretations-only routes must not leak regions');

assert.deepEqual(
  MapEngine.normalizeRouteCapabilities({ capabilities: ['uncertainty','bogus','stages','stages'] }),
  ['stages','uncertainty'],
  'capability normalization must be canonical, unique and closed to unknown values',
);
assert.equal(MapEngine.hasRouteCapability({ capabilities: ['uncertainty'] }, 'uncertainty'), true);
assert.equal(MapEngine.hasRouteCapability({ capabilities: ['uncertainty'] }, 'stories'), false);
assert.equal(MapEngine.normalizeRouteArchetype({ archetype: 'bogus' }), null);

const shvatimRoute = JSON.parse(fs.readFileSync(path.join(ROOT, 'karty', 'shvatim', 'route.json'), 'utf8'));
assert(shvatimRoute.capabilities.includes('regions'), 'shvatim must declare the regions capability');
assert.equal(MapEngine.hasRouteCapability(shvatimRoute, 'regions'), true, 'shvatim regions capability must be runtime-recognized');
assert.equal((MapEngine.normalizeRouteCapabilities(shvatimRoute) || []).includes('regions'), true);
assert.equal(MapEngine.projectRouteCapabilities(shvatimRoute).regions.length, 13, 'shvatim must project all governed regions');

const engineSource = fs.readFileSync(path.join(ROOT, 'karty/_engine/map-engine.js'), 'utf8');
assert.match(engineSource, /hasRouteCapability\(route,'interpretations'\)/, 'mount bootstrap must gate archaeology projection by interpretations capability');
assert.match(engineSource, /const route = projectRouteCapabilities\(routeData\)/, 'createMap must consume capability-projected route data');
assert.match(engineSource, /data-map-capabilities/, 'runtime must expose governed capability metadata');
assert.match(engineSource, /me-regions/, 'runtime must render the governed regions layer');
assert.match(engineSource, /sanitizeRouteRegions/, 'runtime must sanitize authored region data');

const ishodSource = fs.readFileSync(path.join(ROOT, 'src/components/karty/ishod/IshodMap.astro'), 'utf8');
const capabilityGuard = ishodSource.indexOf("window.MapEngine.hasRouteCapability(route, 'uncertainty')");
const authorityValidation = ishodSource.indexOf('resources.authority = validateAuthority(resources.authority)');
assert(capabilityGuard >= 0 && authorityValidation > capabilityGuard, 'Ishod must gate authority adaptation by shared uncertainty capability');
assert.match(ishodSource, /if \(!window\.MapEngine\.hasRouteCapability\(context\.route, 'uncertainty'\)\) return;/, 'Ishod afterCreate must fail closed without uncertainty capability');

assert(!validatorSource.includes('BASE_LIVE_CAPABILITIES'), 'validator must not force a boilerplate live capability bundle');
for (const witness of [
  "['stages', Array.isArray(route.stages) && route.stages.length > 0]",
  "['stories', Array.isArray(route.stories) && route.stories.length > 0]",
  "['layers', Array.isArray(route.layers) && route.layers.length > 0]",
  "['timeline', Array.isArray(route.timeline) && route.timeline.length > 0]",
  "['signature', Boolean(route.signature && typeof route.signature === 'object')]",
  "['interpretations', Boolean(route.scientific_variants && typeof route.scientific_variants === 'object')]",
  "['regions', Array.isArray(route.regions) && route.regions.length > 0]",
  "if (seen.has(capability) !== present)",
]) {
  assert(validatorSource.includes(witness), `validator capability/data equivalence marker missing: ${witness}`);
}

// A08 KANON: run Unicode/editorial route-copy contract in the same CI entry
// (.github/workflows/map-keyboard-contract.yml already triggers on karty/*/route.json).
// Мета-PASS печатается ТОЛЬКО после всех под-сьютов: раньше строка шла до них,
// и на сломанных данных CI-лог содержал ложный «PASS» при exit=1
// (контракт: scripts/map-capabilities-entry-contract-test.js).
require('./map-copy-integrity-contract-test.js').runMapCopyIntegrityContract();
require('./map-verse-quotes-contract-test.js').runMapVerseQuotesContract();
require('./map-primary-source-facts-contract-test.js').runMapPrimarySourceFactsContract();
require('./map-scientific-variants-contract-test.js').runMapScientificVariantsContract();
require('./map-structure-chronology-contract-test.js').runMapStructureChronologyContract();
require('./map-reference-bounds-contract-test.js').runMapReferenceBoundsContract();
require('./map-photo-integrity-contract-test.js').runMapPhotoIntegrityContract();

console.log('MAP CAPABILITIES CONTRACT: PASS — 11 governed routes + fail-closed runtime projection + regions');
