'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { coordinateSpaces } = require('./lib/atlas-coordinate-spaces');
const { loadSheetInputs, renderCurrentSheet } = require('./lib/atlas-sheet-inputs');
const { renderSheet } = require('./lib/sheet-engine');

const slug = 'shvatim';
const { route, space, baseSvg } = loadSheetInputs(slug);
const opts = { family: space.family, baseSvg, slug };
const canonical = renderSheet(route, opts).svg;
assert.equal((canonical.match(/class="region-fill"/g) || []).length, 13);
assert.equal(route.regions.filter(region => region.badge === 4).length, 2, 'both Manasseh halves remain');
for (const region of route.regions) assert(canonical.includes(`data-rid="${region.id}"`));
assert.equal((renderCurrentSheet(slug).html.match(/class="region-fill"/g) || []).length, 13);
const noRegions = fs.readdirSync(path.join(__dirname, '../karty')).filter(name => name !== slug &&
  fs.existsSync(path.join(__dirname, '../karty', name, 'route.json')));
assert.equal(noRegions.length, 10);
for (const map of noRegions) assert.match(renderCurrentSheet(map).html, /<svg\b/, map);

for (const region of route.regions) {
  const pid = region.id === 'manasseh_w' ? 'manasseh_n' : region.id;
  assert(canonical.includes(`data-rid="${region.id}" data-pid="${pid}"`), region.id);
}
assert(!canonical.includes('путь Колена'));
assert(canonical.includes('условные границы уделов'));
const cases = [
  ['all outlines removed', value => { delete value.regions; }, /regional places require outlines/],
  ['missing label anchor', value => { delete value.regions[0].labelPos; }, /labelPos must be inside/],
  ['label anchor on border', value => { value.regions[0].labelPos = [620,628]; }, /labelPos must be inside/],
  ['label anchor at sea', value => { value.regions[0].labelPos = [470,645]; }, /labelPos must be inside/],
  ['wrong enclosing area', value => { value.regions.find(r => r.id === 'simeon').within = 'asher'; }, /within must contain/],
  ['child masks parent anchor', value => { value.regions.find(r => r.id === 'judah').labelPos = [578,871]; }, /without covering/],
  ['orphan dossier', value => { delete value.regions[0].dossierId; }, /regions\[0\].dossierId/],
  ['foreign dossier', value => { value.regions[0].dossierId = 'jericho'; }, /regions\[0\].dossierId/],
  ['shared dossier', value => { value.regions[1].dossierId = value.regions[0].dossierId; }, /regions\[1\].dossierId/],
  ['missing containing region', value => { value.regions[0].within = 'unknown'; }, /regions\[0\].within/],
  ['missing outline', value => { value.regions.pop(); }, /every regional place/],
  ...['places', 'stages', 'route_via', 'overlays', 'verified_waypoints', 'regions'].map(key =>
    [key, value => { value[key] = {}; }, new RegExp(`^Atlas effective route: ${key} must be an array`)]),
  ['null region', value => { value.regions[0] = null; }, /^Atlas effective route: regions\[0\] must be an object/],
  ['empty region list', value => { value.regions = []; }, /^Atlas effective route: regions must be a non-empty array/],
  ['non-canonical region id', value => { value.regions[0].id += ' '; }, /^Atlas effective route: regions\[0\].*non-empty id/],
  ['invalid region name', value => { value.regions[0].name = 7; }, /^Atlas effective route: regions\[0\]\.name/],
  ['missing region id', value => { delete value.regions[0].id; }, /^Atlas effective route: regions\[0\].*non-empty id/],
  ['duplicate region id', value => { value.regions[1].id = value.regions[0].id; }, /^Atlas effective route: regions\[1\].*unique/],
  ['non-polygon commands', value => { value.regions[0].d = 'M0,0 H20 V10 Z'; }, /^Atlas effective route: regions\[0\]\.d/],
  ['degenerate polygon', value => { value.regions[0].d = 'M0,0 L1,1 L2,2 Z'; }, /^Atlas effective route: regions\[0\]\.d/],
  ['trailing polygon data', value => { value.regions[0].d += ' extra'; }, /^Atlas effective route: regions\[0\]\.d/],
  ['unknown palette', value => { value.regions[0].tint = 'unlisted'; }, /^Atlas effective route: regions\[0\]\.tint/],
  ['inherited palette entry', value => { value.regions[0].tint = 'constructor'; }, /^Atlas effective route: regions\[0\]\.tint/],
  ['non-numeric label position', value => { value.regions[0].labelPos = ['bad', 1]; }, /^Atlas effective route: regions\[0\]\.labelPos/],
  ['negative label size', value => { value.regions[0].labelSize = -1; }, /^Atlas effective route: regions\[0\]\.labelSize/],
  ['fractional badge', value => { value.regions[0].badge = 1.2; }, /^Atlas effective route: regions\[0\]\.badge/],
  ['unrecognized border', value => { value.regions[0].border = 'unknown'; }, /^Atlas effective route: regions\[0\]\.border/],
  ['unrecognized era', value => { value.regions[0].era = 'unknown'; }, /^Atlas effective route: regions\[0\]\.era/],
];
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-sheet-boundary-'));
try {
  const routeFile = path.join(root, 'karty', slug, 'route.json');
  const baseFile = path.join(root, space.baseGeo);
  fs.mkdirSync(path.dirname(routeFile), { recursive: true });
  fs.mkdirSync(path.dirname(baseFile), { recursive: true });
  fs.writeFileSync(baseFile, baseSvg);
  fs.writeFileSync(routeFile, JSON.stringify(route));
  assert.match(renderCurrentSheet(slug, { root }).html, /class="region-fill"/);
  for (const [name, mutate, message] of cases) {
    const input = structuredClone(route);
    mutate(input);
    const rejects = error => error instanceof Error && !(error instanceof TypeError) && message.test(error.message);
    assert.throws(() => renderSheet(input, opts), rejects, `${name}: direct renderer`);
    fs.writeFileSync(routeFile, JSON.stringify(input));
    assert.throws(() => renderCurrentSheet(slug, { root }), rejects, `${name}: build/export entry`);
  }
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(`PASS Atlas sheet input: ${cases.length} negative cases at each entrypoint, 13 canonical regions, ${noRegions.length} no-region maps`);
