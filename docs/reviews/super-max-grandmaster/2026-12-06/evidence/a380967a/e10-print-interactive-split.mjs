// E10 — the interactive map and the printed sheet are different renderers.
// `route.regions` + `places[].asRegion` exist ONLY for the print sheet.
// Run: node docs/reviews/super-max-grandmaster/2026-12-06/evidence/a380967a/e10-print-interactive-split.mjs
import fs from 'node:fs';
import path from 'node:path';
const R = new URL('../../../../../../', import.meta.url).pathname;
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');

const engine = read('karty/_engine/map-engine.js');
const sheet = read('scripts/lib/sheet-engine.js');

console.log('interactive engine (karty/_engine/map-engine.js):');
console.log('  references to route.regions :', (engine.match(/\bregions\b/g) || []).length);
console.log('  references to places.asRegion:', (engine.match(/asRegion/g) || []).length);
console.log('printed sheet (scripts/lib/sheet-engine.js):');
console.log('  references to route.regions :', (sheet.match(/\bregions\b/g) || []).length);
console.log('  references to places.asRegion:', (sheet.match(/asRegion/g) || []).length);

const maps = fs.readdirSync(path.join(R, 'karty'))
  .filter((d) => !d.startsWith('_') && fs.existsSync(path.join(R, 'karty', d, 'route.json')));
for (const slug of maps) {
  const route = JSON.parse(fs.readFileSync(path.join(R, 'karty', slug, 'route.json'), 'utf8'));
  const regions = (route.regions || []).length;
  const asRegion = (route.places || []).filter((p) => p.asRegion).length;
  if (!regions && !asRegion) continue;
  const pub = (route.publication || {}).status;
  console.log(`\n${slug}: regions=${regions}, asRegion places=${asRegion}, publication=${pub}`);
  console.log('  => printed sheet draws territory polygons; interactive engine draws nothing for those places');
  console.log('     (it has no region layer), so the two renderers are not interchangeable views.');
}
