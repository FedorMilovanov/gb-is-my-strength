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
assert(!urls.some(url => /\/(avraam-app|map-engine)\.js$/.test(url)), 'Duplicate historic loader');
for (const suffix of ['.js', '.css']) {
  const links = urls.filter(url => url.startsWith(base) && url.endsWith(suffix));
  assert.equal(links.length,1);
  assert(entries[links[0].slice(base.length)]);
}
for (const [file, hash] of Object.entries(entries)) {
  const bytes = readFileSync(join(folder,registry.package,file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,file);
}
const routeFiles = Object.keys(entries).filter(file => /^route-[a-f0-9]+\.json$/.test(file));
assert.equal(routeFiles.length, 1, 'Expected one W13 route asset');
const [routeFile] = routeFiles;
const bootScripts = nodes.filter(n => n.tag === 'script' && !n.attrs.src && /window\.GBMapRuntime\.bootEngineRoute\s*\(/.test(text(n.element)));
assert.equal(bootScripts.length, 1, 'Expected one inline Atlas bootstrap');
const routeOptions = [...text(bootScripts[0].element).matchAll(/\brouteUrl\s*:\s*(['"])([^'"]+)\1/g)];
assert.deepEqual(routeOptions.map(match => match[2]), [base + routeFile], 'W13 bootstrap must reference the verified route asset');
const route = JSON.parse(readFileSync(join(folder,registry.package,routeFile), 'utf8'));
const photoCount = route.places.reduce((total, place) => total + (place.photos?.length ?? 0), 0);
assert.equal(route.meta.stats.photos, photoCount, 'W13 metadata must agree with its place-photo inventory');
const claims = [...text(projections[0].element).matchAll(/(\d+)\s+фотографий\./g)].map(match => Number(match[1]));
assert.deepEqual(claims, [photoCount], 'Static projection must agree with the W13 photo inventory');
console.log(registry.route,registry.selected,Object.keys(entries).length,'assets OK');
