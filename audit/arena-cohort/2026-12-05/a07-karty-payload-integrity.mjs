#!/usr/bin/env node
/**
 * a07-karty-payload-integrity.mjs — round 74.
 *
 * Every karty route ships an archaeology projection inside its HTML
 * (`<div id="map-archaeology-projection" data-projection="…">`). The engine
 * renders `mapCards` plus `byPlace[selectedPlace]` only for places that exist
 * in `route.places`, and each card links its sources through `sourceMeta`.
 * This checks the shipped payloads against the route and the registry:
 *
 *   - byPlace keys that no place can select (unreachable buckets)
 *   - card → source ids missing from sourceMeta (broken source lists)
 *   - sourceMeta entries referenced by no card (over-exposed sources)
 *   - cards with neither evidence nor interpretation sources
 *   - registry claims admitted for the map but absent from the payload
 *   - routes with a page but no payload, and payload without a page
 *
 * Usage: node a07-karty-payload-integrity.mjs --dist=/tmp/dist73/dist [--json]
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};
const dist = flag('dist', '/tmp/dist73/dist');
const asJson = flag('json', false) === true;

const unescape = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const kartyRoot = join(dist, 'karty');
const routes = readdirSync(kartyRoot, { withFileTypes: true })
  .filter(e => e.isDirectory()).map(e => e.name).sort();

const registryPath = join(dist, 'karty/_data/archaeology-source-registry.json');
const registry = existsSync(registryPath) ? JSON.parse(readFileSync(registryPath, 'utf8')) : null;

const rows = [];
for (const id of routes) {
  const dir = join(kartyRoot, id);
  const htmlPath = join(dir, 'index.html');
  const routePath = join(dir, 'route.json');
  const row = { route: `/karty/${id}/`, page: existsSync(htmlPath), routeJson: existsSync(routePath) };
  if (!row.page) { rows.push(row); continue; }

  const html = readFileSync(htmlPath, 'utf8');
  const m = html.match(/id="map-archaeology-projection"[^>]*data-projection="([^"]*)"/);
  if (!m) { row.payload = false; rows.push(row); continue; }
  const payload = JSON.parse(unescape(m[1]));
  const places = row.routeJson
    ? new Set(JSON.parse(readFileSync(routePath, 'utf8')).places.map(p => p.id))
    : new Set();

  const mapCards = payload.mapCards ?? [];
  const byPlace = payload.byPlace ?? {};
  const meta = payload.sourceMeta ?? {};
  const cards = [...mapCards, ...Object.values(byPlace).flat()];
  const claimIds = cards.map(c => c.claimId);
  // The same claim legitimately hangs under several places (ur/mari/harran);
  // only a repeat inside one bucket is a defect.
  const dupInBucket = [];
  for (const [bucket, list] of Object.entries({ __mapCards: mapCards, ...byPlace })) {
    const seen = new Set();
    for (const c of list) {
      if (seen.has(c.claimId)) dupInBucket.push(`${bucket}:${c.claimId}`);
      seen.add(c.claimId);
    }
  }

  const referenced = new Set();
  const noSources = [];
  for (const card of cards) {
    const ids = [...(card.evidenceSourceIds ?? []), ...(card.interpretationSourceIds ?? [])];
    if (ids.length === 0) noSources.push(card.claimId);
    for (const sid of ids) referenced.add(sid);
  }
  const missingSources = [...referenced].filter(sid => !(sid in meta));
  const unusedSources = Object.keys(meta).filter(sid => !referenced.has(sid));
  const orphanBuckets = Object.keys(byPlace).filter(pid => !places.has(pid));
  const placesWithCards = Object.keys(byPlace).filter(pid => places.has(pid));

  const registryClaims = registry
    ? registry.claims.filter(c => c.map === id || (c.mapScopes ?? []).includes(id))
    : [];
  const droppedClaims = registryClaims.filter(c => !claimIds.includes(c.id)).map(c => ({ id: c.id, status: c.status }));

  row.payload = true;
  row.schema = payload.schemaVersion;
  row.counts = {
    places: places.size,
    mapCards: mapCards.length,
    byPlaceKeys: Object.keys(byPlace).length,
    claims: cards.length,
    sources: Object.keys(meta).length,
    placesWithCards: placesWithCards.length,
  };
  row.integrity = {
    orphanBuckets,
    duplicateClaims: dupInBucket,
    missingSources,
    unusedSources,
    cardsWithoutSources: noSources,
    registryClaimsForMap: registryClaims.length,
    droppedClaims,
  };
  rows.push(row);
}

const totals = {
  routes: rows.length,
  withPage: rows.filter(r => r.page).length,
  withPayload: rows.filter(r => r.payload).length,
  pagesWithoutPayload: rows.filter(r => r.page && !r.payload).map(r => r.route),
  payloadWithoutPage: rows.filter(r => r.payload && !r.page).map(r => r.route),
  routeJsonWithoutPage: rows.filter(r => r.routeJson && !r.page).map(r => r.route),
  claims: rows.reduce((n, r) => n + (r.counts?.claims ?? 0), 0),
  orphanBuckets: rows.flatMap(r => (r.integrity?.orphanBuckets ?? []).map(b => `${r.route} ${b}`)),
  missingSources: rows.flatMap(r => (r.integrity?.missingSources ?? []).map(s => `${r.route} ${s}`)),
  cardsWithoutSources: rows.flatMap(r => (r.integrity?.cardsWithoutSources ?? []).map(c => `${r.route} ${c}`)),
  duplicates: rows.flatMap(r => (r.integrity?.duplicateClaims ?? []).map(c => `${r.route} ${c}`)),
  unusedSources: rows.reduce((n, r) => n + (r.integrity?.unusedSources?.length ?? 0), 0),
  droppedClaims: rows.flatMap(r => (r.integrity?.droppedClaims ?? []).map(c => `${r.route} ${c.id} (${c.status})`)),
};

const report = { dist, totals, rows };
if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const t = totals;
  console.log(`karty routes ${t.routes}: page ${t.withPage}, payload ${t.withPayload}, claims ${t.claims}`);
  console.log(`pages without payload : ${t.pagesWithoutPayload.length ? t.pagesWithoutPayload.join(', ') : 'none'}`);
  console.log(`route.json w/o page   : ${t.routeJsonWithoutPage.length ? t.routeJsonWithoutPage.join(', ') : 'none'}`);
  console.log(`orphan byPlace buckets: ${t.orphanBuckets.length ? t.orphanBuckets.join(', ') : 'none'}`);
  console.log(`missing source ids    : ${t.missingSources.length ? t.missingSources.join(', ') : 'none'}`);
  console.log(`cards w/o sources     : ${t.cardsWithoutSources.length ? t.cardsWithoutSources.join(', ') : 'none'}`);
  console.log(`duplicate claims      : ${t.duplicates.length ? t.duplicates.join(', ') : 'none'}`);
  console.log(`unused sourceMeta     : ${t.unusedSources}`);
  console.log(`registry claims dropped by governance: ${t.droppedClaims.length ? t.droppedClaims.join(', ') : 'none'}`);
  console.log('\nper route:');
  for (const r of rows) {
    if (!r.counts) { console.log(`  ${r.route.padEnd(28)} page ${r.page ? 'y' : 'n'} payload ${r.payload ? 'y' : 'n'}`); continue; }
    const c = r.counts;
    console.log(`  ${r.route.padEnd(28)} places ${String(c.places).padStart(2)} | mapCards ${c.mapCards} | byPlace ${c.byPlaceKeys} (with cards ${c.placesWithCards}) | claims ${String(c.claims).padStart(2)} | sources ${String(c.sources).padStart(2)}`);
  }
}
