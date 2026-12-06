// E2 — two independent Atlas defects, no browser required.
//   (a) engine hard-codes one kmPerUnit for every coordinate family
//   (b) route.json x/y and the canonical registry disagree, gate stays green
// Run: node docs/reviews/super-max-grandmaster/2026-12-06/evidence/e2-atlas-scale-and-drift.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../../../../../', import.meta.url).pathname;
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const hav = (a, b) => {
  const R = 6371.0088, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const spaces = read('data/atlas/coordinate-spaces.json').spaces;
const engine = fs.readFileSync(path.join(ROOT, 'karty/_engine/map-engine.js'), 'utf8');
const engineKm = Number(/kmPerUnit:\s*([\d.]+)/.exec(engine)[1]);
console.log('(a) engine DEFAULTS.kmPerUnit =', engineKm);

const places = fs.readdirSync(path.join(ROOT, 'data/atlas/places'))
  .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
  .map((f) => read('data/atlas/places/' + f));

const ratios = {};
for (const p of places) {
  for (const [fam, pl] of Object.entries(p.placements || {})) {
    if (!p.geo) continue;
    const u = Math.hypot(pl.x - 500, pl.y - 700); // only used as a pair-wise ratio below
    if (!Number.isFinite(u)) continue;
    (ratios[fam] ||= []).push({ p, pl });
  }
}
// pair-wise: derive km/unit per family from real distances
const kmPerUnit = {};
for (const fam of Object.keys(spaces)) {
  const list = (ratios[fam] || []).filter((x) => x.p.geo);
  const vals = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    const units = Math.hypot(a.pl.x - b.pl.x, a.pl.y - b.pl.y);
    if (units < 40) continue; // short baselines amplify noise
    vals.push(hav(a.p.geo, b.p.geo) / units);
  }
  vals.sort((x, y) => x - y);
  if (vals.length) kmPerUnit[fam] = { n: vals.length, median: +vals[Math.floor(vals.length / 2)].toFixed(3) };
}
console.log('    derived km/unit per family:', JSON.stringify(kmPerUnit));
for (const [fam, v] of Object.entries(kmPerUnit)) {
  if (!v) continue;
  const err = ((engineKm - v.median) / v.median) * 100;
  console.log(`    ${fam}: engine ${engineKm} vs true ${v.median} => ${err.toFixed(1)}%`);
}

console.log('\n(b) route.json vs canonical placements');
const famOf = {};
for (const [fam, sp] of Object.entries(spaces)) for (const m of sp.maps || []) famOf[m] = fam;
const byLocal = {};
for (const p of places) for (const m of p.maps || []) byLocal[m.slug + ':' + m.localId] = p;
let drift = 0;
for (const slug of Object.keys(famOf)) {
  const f = path.join(ROOT, 'karty', slug, 'route.json');
  if (!fs.existsSync(f)) continue;
  const fam = famOf[slug];
  for (const pl of read(`karty/${slug}/route.json`).places || []) {
    if (typeof pl.x !== 'number') continue;
    const canon = byLocal[slug + ':' + pl.id];
    const c = canon?.placements?.[fam];
    if (!c) continue;
    if (c.x !== pl.x || c.y !== pl.y) {
      drift++;
      console.log(`    ${slug}/${pl.id}: route(${pl.x},${pl.y}) != canonical(${c.x},${c.y})  d=${(Math.hypot(c.x - pl.x, c.y - pl.y) * 0.92).toFixed(1)}km`);
    }
  }
}
console.log('    divergent placements =', drift, drift ? '=> two owners, no gate compares values' : '');
