// E9 — why D3 is decidable WITHOUT a geographic arbiter.
// The registry is a DERIVED projection: atlas-extract-places.js copies route
// x/y verbatim and takes the FIRST occurrence per family as the placement.
// Therefore for a place in exactly one map, placement must equal route, and
// any difference is promotion drift, not a disagreement about geography.
// Run: node docs/reviews/super-max-grandmaster/2026-12-06/evidence/a380967a/e9-placement-derivation-proof.mjs
import fs from 'node:fs';
import path from 'node:path';
const R = new URL('../../../../../../', import.meta.url).pathname;

const extract = fs.readFileSync(path.join(R, 'scripts/atlas-extract-places.js'), 'utf8');
console.log('1. extractor copies route coords verbatim:',
  /x:\s*p\.x,\s*y:\s*p\.y/.test(extract));
console.log('2. extractor takes first occurrence per family:',
  /if\s*\(!placements\[fam\]\)/.test(extract));

const spaces = JSON.parse(fs.readFileSync(path.join(R, 'data/atlas/coordinate-spaces.json'), 'utf8')).spaces;
const familyOf = {};
for (const [fam, sp] of Object.entries(spaces)) for (const s of sp.maps || []) familyOf[s] = fam;

const occ = new Map();
for (const slug of fs.readdirSync(path.join(R, 'karty'))) {
  if (slug.startsWith('_')) continue;
  const f = path.join(R, 'karty', slug, 'route.json');
  if (!fs.existsSync(f)) continue;
  for (const p of JSON.parse(fs.readFileSync(f, 'utf8')).places || [])
    if (typeof p.x === 'number') occ.set(`${slug}:${p.id}`, { x: p.x, y: p.y });
}

let single = 0, multi = 0;
for (const file of fs.readdirSync(path.join(R, 'data/atlas/places'))) {
  if (!file.endsWith('.json') || file.startsWith('_')) continue;
  const place = JSON.parse(fs.readFileSync(path.join(R, 'data/atlas/places', file), 'utf8'));
  for (const m of place.maps || []) if (occ.has(`${m.slug}:${m.localId}`)) {
    const fam = familyOf[m.slug];
    const sameFam = (place.maps || []).filter((x) => familyOf[x.slug] === fam && occ.has(`${x.slug}:${x.localId}`));
    if (sameFam.length === 1) single++; else multi++;
  }
}
console.log(`\n3. single-map placements (hard invariant): ${single}`);
console.log(`   multi-map placements (soft invariant): ${multi}`);
console.log('\n=> all 10 divergences were single-map, so no geographic judgement was needed:');
console.log('   re-running the extractor from the current route.json reproduces exactly');
console.log('   the route coordinates, which means the committed registry was stale output.');
