'use strict';

/**
 * regions-grammar.js — единственный источник грамматики территорий (E1).
 *
 * Общий для трёх исполнителей, которым нельзя расходиться:
 *   1. scripts/lib/atlas-effective-route.js   (build-time валидация «листов»)
 *   2. scripts/validate-map-routes.js          (route.json валидатор)
 *   3. scripts/lib/sheet-engine.js             (через atlas-effective-route)
 *
 * Runtime-движок karty/_engine/map-engine.js намеренно держит СВОЮ
 * защитно-паранойяльную проверку (без бросков — он обязан пережить любой ввод
 * без падения страницы); общая грамматика здесь — авторитет для fail-fast.
 * Одно НЕ заменяет другое: разные бюджеты отказов.
 */

const requireRegion = (ok, message) => {
  if (!ok) throw new Error(`Regions grammar: ${message}`);
};
const text = value => typeof value === 'string' && value.trim().length > 0;
const point = value => Array.isArray(value) && value.length === 2 &&
  Number.isFinite(value[0]) && Number.isFinite(value[1]);

const PATH_NUMBER = String.raw`-?(?:\d+(?:\.\d*)?|\.\d+)`;
const PATH_PAIR = `(${PATH_NUMBER}),(${PATH_NUMBER})`;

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

// The public route carries authored polygon commands only. This is distinct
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

// The sheet renderer owns its public diagnostic prefix. Keep one grammar
// while allowing both entry points to report their own validation errors.
function assertRegions(regions, requireValue = requireRegion) {
  requireValue(Array.isArray(regions) && regions.length > 0, 'regions must be a non-empty array');
  const ids = new Set();
  for (const [index, region] of regions.entries()) {
    const label = `regions[${index}]`;
    requireValue(region !== null && typeof region === 'object' && !Array.isArray(region), `${label} must be an object`);
    requireValue(text(region.id) && /^[a-z0-9_-]+$/.test(region.id) && !ids.has(region.id),
      `${label} must have a unique non-empty id matching [a-z0-9_-]+`);
    ids.add(region.id);
    requireValue(!Object.hasOwn(region, 'name') || typeof region.name === 'string', `${label}.name must be a string`);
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


// A label used as a selection target must be strictly inside its own polygon.
// Outlines have already passed the closed linear M/L grammar.
const verticesOf = region => Array.from(region.d.matchAll(regionVertex), m => [Number(m[1]), Number(m[2])]);
const side = ([a,b],[c,d],[x,y]) => (c-a)*(y-b)-(d-b)*(x-a);
function interior(vertices, p) {
  let inside = false;
  const [x,y] = p;
  for (let i=0, j=vertices.length-1; i<vertices.length; j=i++) {
    const a=vertices[j], b=vertices[i], cross=side(a,b,p);
    if (!cross && (x-a[0])*(x-b[0]) <= 0 && (y-a[1])*(y-b[1]) <= 0) return false;
    if ((a[1]>y) !== (b[1]>y) && (cross>0) === (b[1]>a[1])) inside = !inside;
  }
  return inside;
}
function contained(parent, child) {
  if (!child.every(p => interior(parent,p))) return false;
  // A segment joining two interior points can still leave a concave parent.
  return child.every((a,i)=>{
    const b=child[(i+1)%child.length];
    return parent.every((c,j)=>{
      const d=parent[(j+1)%parent.length];
      return side(a,b,c)*side(a,b,d)>0 || side(c,d,a)*side(c,d,b)>0 ||
        [0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k]) || Math.max(c[k],d[k])<Math.min(a[k],b[k]));
    });
  });
}

// Shape IDs are stable on the drawing. A dossier can have a different stable
// place ID. Never derive it from a suffix or a translated display name.
function regionLinks(route, requireValue = requireRegion) {
  const regions = route.regions || [];
  // A stage-less uncertainty dossier (e.g. the Exodus crossing) is also
  // marked asRegion to suppress a marker. Its own authority supplies the area.
  const regional = (route.places || []).filter(p => p?.asRegion && !p.uncertaintyAuthorityId);
  const links = new Map();
  if (!regional.length && !regions.some(r => r.dossierId != null)) return links;
  requireValue(regions.length > 0, 'regional places require outlines');
  const shapes = new Map();
  const byId = new Map(regional.map(p => [p.id, p]));
  const taken = new Set();
  for (const [index, region] of regions.entries()) {
    const key = region.dossierId;
    const place = byId.get(key);
    requireValue(text(key) && place && !taken.has(key) &&
      Number.isInteger(place.stage) && route.stages?.[place.stage],
      `regions[${index}].dossierId must name a unique regional place with a valid stage`);
    requireValue(region.within === undefined || links.has(region.within),
      `regions[${index}].within must name an earlier containing region`);
    const outline = verticesOf(region);
    requireValue(point(region.labelPos) && interior(outline, region.labelPos),
      `regions[${index}].labelPos must be inside its outline`);
    if (region.within !== undefined) {
      const parent = shapes.get(region.within);
      requireValue(contained(parent, outline) && !interior(outline, regions.find(r => r.id === region.within).labelPos),
        `regions[${index}].within must contain this outline without covering its parent label`);
    }
    shapes.set(region.id, outline);
    taken.add(key);
    links.set(region.id, place);
  }
  requireValue(taken.size === regional.length, 'every regional place needs one outline');
  return links;
}

module.exports = { regionLinks, PATH_NUMBER, PATH_PAIR, REGION_TINTS, regionTint, validRegionOutline, assertRegions };
