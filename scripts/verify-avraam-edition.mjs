import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parse } from 'parse5';

const registry = JSON.parse(readFileSync('docs/atlas/avraam-edition.json'));
const folder = join(process.argv[2] || 'dist', registry.route);
const nodes = [];
function visit(node) {
  if (node.tagName) nodes.push({element:node, tag:node.tagName, attrs:Object.fromEntries(node.attrs.map(a => [a.name,a.value]))});
  for (const child of node.childNodes || []) visit(child);
}
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
visit(parse(readFileSync(join(folder, 'index.html'), 'utf8')));
const stages = nodes.filter(n=>n.attrs.id==='stage');
assert.equal(stages.length,1);
assert.equal(stages[0].attrs['data-atlas-edition'], registry.selected, 'Unexpected atlas edition, see docs/atlas/avraam-release.md');
const projections = nodes.filter(n=>'data-map-static-projection' in n.attrs);
assert.equal(projections.length,1);
assert.equal(nodes.find(n=>n.tag==='link' && n.attrs.rel==='canonical')?.attrs.href, 'https://gospod-bog.ru'+registry.route);
const base = registry.route + registry.package + '/';
const entries = JSON.parse(readFileSync(join('public',base,'integrity.json')));
const urls = nodes.filter(n=>(n.tag==='script' && n.attrs.src) || (n.tag==='link' && n.attrs.rel==='stylesheet')).map(n=>new URL(n.attrs.src || n.attrs.href,'https://gospod-bog.ru'+registry.route).pathname);
// Exactly one engine for both native pages. A renamed JS copy in the
// publication manifest would silently freeze engine fixes again.
const shared = '/karty/_engine/map-engine.js';
const app = registry.route + 'atlas-edition.js';
const scripts = urls.filter(url => url.startsWith('/karty/') && url.endsWith('.js'));
assert.deepEqual(scripts, [shared, app], 'Expected shared MapEngine followed by the W13 edition');
for (const url of scripts) {
  const relative = url.slice(1);
  assert.deepEqual(readFileSync(join(process.argv[2] || 'dist', relative)), readFileSync(relative), relative);
}
assert(!Object.keys(entries).some(file=>file.endsWith('.js')), 'Executable in W13 payload');
const styles = urls.filter(url => url.startsWith(base) && url.endsWith('.css'));
assert.equal(styles.length, 1);
assert(entries[styles[0].slice(base.length)]);
for (const [file, hash] of Object.entries(entries)) {
  const bytes = readFileSync(join(folder,registry.package,file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,file);
}
const sheet = readFileSync(join(folder, registry.package, styles[0].slice(base.length)), 'utf8');
assert.doesNotMatch(sheet, /sodomRange|data-travel=sodom[^}]*opacity:\s*0\b/iu,
  'The regional stop must remain visible after removing the obsolete uncertainty ellipse');
const routeFiles = Object.keys(entries).filter(file => /^route-[a-f0-9]+\.json$/.test(file));
assert.equal(routeFiles.length, 1, 'Expected one W13 route asset');
const [routeFile] = routeFiles;
const bootScripts = nodes.filter(n => n.tag === 'script' && !n.attrs.src && /window\.GBMapRuntime\.bootEngineRoute\s*\(/.test(text(n.element)));
assert.equal(bootScripts.length, 1, 'Expected one inline Atlas bootstrap');
const routeOptions = [...text(bootScripts[0].element).matchAll(/\brouteUrl\s*:\s*(['"])([^'"]+)\1/g)];
assert.deepEqual(routeOptions.map(match => match[2]), [base + routeFile], 'W13 bootstrap must reference the verified route asset');
const studyFiles = Object.keys(entries).filter(file => /^study-[a-f0-9]{16}\.json$/.test(file));
assert.equal(studyFiles.length, 1);
const [studyFile] = studyFiles;
const studyOptions = [...text(bootScripts[0].element).matchAll(/\bstudy\s*:\s*(['"])([^'"]+)\1/g)];
assert.deepEqual(studyOptions.map(match => match[2]), [base + studyFile]);
const study = JSON.parse(readFileSync(join(folder, registry.package, studyFile)));
// Derive the projected z12 dimensions independently from the renderer.
const bounds = JSON.parse(readFileSync('scripts/atlas-terrain/plates.json'));
assert.deepEqual(study.terrain.map(t=>t.id), Object.keys(bounds));
assert.equal(study.terrain.length, 9);
const regions=JSON.parse(readFileSync('scripts/atlas-terrain/regional.json'));
assert.deepEqual(study.regional.map(t=>t.id),Object.keys(regions));
assert.equal(study.regional.length,10);
const panoramaFiles = Object.keys(entries).filter(k=>/^panoramas-[a-f0-9]{16}\.json$/.test(k));
assert.equal(panoramaFiles.length, 1);
const [panorama] = panoramaFiles;
assert.equal(panorama, 'panoramas-'+entries[panorama].slice(0,16)+'.json');
assert.equal(nodes.find(n=>n.attrs.id==='caravanFrame')?.attrs['data-relief'], base+panorama);
const grids = JSON.parse(readFileSync(join(folder,registry.package,panorama),'utf8'));
assert.deepEqual(grids.map(g=>g.id),['ur','view-middle','harran','view-bekaa','samaria','negev','view-sinai','nile']);
for (const grid of grids) {
  const [west,north,east,south] = grid.bounds;
  const [w,n,e,s] = regions[grid.source];
  assert(w<=west && west<east && east<=e && s<=south && south<north && north<=n);
  assert.deepEqual(grid.size,[768,96]);
  assert(grid.lo >= -500 && grid.lo < grid.hi && grid.hi <= 3100);
  assert.equal(Buffer.from(grid.levels, 'base64').length,768*96);
}
assert.equal(Object.keys(entries).length,105+8*study.regional.length+panoramaFiles.length);
const seen=new Set();
for (const {id:region, bounds:box, size, images, water} of [...study.terrain,...study.regional]) {
  const middle=Object.hasOwn(regions,region);
  assert(!seen.has(region));
  seen.add(region);
  assert.deepEqual(box, (middle?regions:bounds)[region]);
  assert.deepEqual(water, ['nile','ur'].includes(region)
    ? {source:'ESA WorldCover',year:2021,version:'v200',classCode:80} : undefined);
  const [west,north,east,south] = box;
  const width = Math.round((east-west)*2**12*256/360);
  assert.deepEqual(size, middle
    ? [Math.round((east-west)*720),Math.round((north-south)*840)]
    : [width, Math.round(width*(north-south)/(east-west)/Math.cos(33*Math.PI/180))]);
  const prefix=(middle?'region-':'')+region;
  const focus = Object.keys(entries).filter(name => name.startsWith(prefix)).sort();
  assert.equal(focus.length, 8, 'One focus raster per W13 theme');
  assert.equal(images.length, 8);
  for (const [i, name] of focus.entries()) {
    assert.equal(name, prefix + i + '-' + entries[name].slice(0, 16) + '.webp');
    assert.equal(images[i], base + name, 'Unreferenced terrain plate ' + name);
    const bytes = readFileSync(join(folder, registry.package, name));
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', name);
    assert(bytes[20] & 16, 'Missing alpha at the edge of ' + name);
    assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], size, name);
  }
}
assert.equal(study.corpus.projection.mapId, 'avraam');
assert.deepEqual([study.images.length, study.detail.length, study.rows.length, study.items.length,
  Object.keys(study.profiles).length, Object.keys(study.sections).length], [8, 8, 13, 10, 153, 56]);
for (const asset of [study.base, ...study.images, ...study.detail, ...study.rows.map(row => row.src)]) {
  assert(asset.startsWith(base) && entries[asset.slice(base.length)], 'Missing local plate in W13 manifest');
}
const plate = readFileSync(join(folder, registry.package, study.base.slice(base.length)), 'utf8');
const hydro = plate.match(/<g id="modern-hydrography"[^>]*>.*?<\/g>/s)[0];
const channels = [...hydro.matchAll(/<path class="(stream|river|artery)" d="M([^"]+)"\/>/g)];
assert.equal(channels.length, 521);
for (const [start,end,length] of [['355.70,1389.06','280.41,961.22',11],['1418.93,807.70','1684.69,1004.70',6]]) {
  let point = start;
  for (let i=0; i<length; i++) {
    const next = channels.filter(line => line[2].split(/\s+/)[0] === point);
    assert.equal(next.length, 1, 'Check river junction at ' + point);
    assert.equal(next[0][1], 'artery', 'Broken main river at ' + point);
    point = next[0][2].trim().split(/\s+/).at(-1);
  }
  assert.equal(point, end);
}
assert.doesNotMatch(plate, /sodomRange|погрешност[^<]*25\s*км/iu, 'Unsupported regional radius in SVG');
const route = JSON.parse(readFileSync(join(folder,registry.package,routeFile), 'utf8'));
// The three OpenBible regions supply a representative point, not a 25 km
// error radius. Cover the evidence shown both in the dossier and on the map.
const regional = route.places.flatMap(p => (p.readings || [])
  .filter(q => q.precisionType === 'region').map(q => {
    assert(!Object.hasOwn(q, 'accuracyMeters'), 'Regional estimate used as measured accuracy');
    assert(q.sources.length > 0);
    return p.id + '/' + q.label;
  }));
assert.deepEqual(regional.sort(), [
  'sodom/north of the Dead Sea', 'sodom/south of the Lisan', 'ur/Urartu',
  'zoar/north of the Dead Sea', 'zoar/south of the Lisan',
]);
assert.doesNotMatch(JSON.stringify(route.places), /погрешность до 25 км/iu);
const photoCount = route.places.reduce((total, place) => total + (place.photos?.length ?? 0), 0);
assert.equal(route.meta.stats.photos, photoCount, 'W13 metadata must agree with its place-photo inventory');
const claims = [...text(projections[0].element).matchAll(/(\d+)\s+фотографий\./g)].map(match => Number(match[1]));
assert.deepEqual(claims, [photoCount], 'Static projection must agree with the W13 photo inventory');
console.log(registry.route,registry.selected,Object.keys(entries).length,'assets OK');
