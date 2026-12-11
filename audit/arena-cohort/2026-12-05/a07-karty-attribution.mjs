#!/usr/bin/env node
/**
 * a07-karty-attribution.mjs — round 65.
 *
 * The archaeology registry has its own gate (map-archaeology-source-registry-audit.js).
 * That gate proves the *catalog* is coherent. It never proves a claim can reach a reader:
 * it reads `karty/avraam/route.json` for place ids and stops there.
 *
 * This script measures arrival: for every map route on disk, is there a page, does that
 * page mount the archaeology projection, and which registered claims/sources therefore
 * arrive anywhere at all. The projection is computed with the production module
 * (src/lib/karty/map-archaeology-projection.mjs), not a re-implementation.
 *
 * Usage: node audit/arena-cohort/2026-12-05/a07-karty-attribution.mjs [--root=DIR] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const ROOT = path.resolve(argOf('root', path.resolve(HERE, '..', '..', '..')));
const AS_JSON = args.includes('--json');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

const registry = readJson('karty/_data/archaeology-source-registry.json');
const provenance = readJson('karty/_data/archaeology-source-provenance.json');
const ownership = readJson('migration/page-ownership.json').routes || {};
const { buildMapArchaeologyProjection } = await import(
  path.join(ROOT, 'src/lib/karty/map-archaeology-projection.mjs')
);

/* ---------- 1. route inventory on disk ---------- */
const SKIP = new Set(['_data', '_engine', '_shared']);
const slugs = fs
  .readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !SKIP.has(d.name))
  .map((d) => d.name)
  .sort();

const inventory = slugs.map((slug) => {
  const routeRel = `karty/${slug}/route.json`;
  const hasRoute = exists(routeRel);
  const route = hasRoute ? readJson(routeRel) : null;
  const pageRel = `src/pages/karty/${slug}/index.astro`;
  const hasPage = exists(pageRel);
  let mountsProjection = false;
  if (hasPage) {
    // follow one level of local component imports to find the archaeology payload
    const src = read(pageRel);
    const local = [...src.matchAll(/from\s+['"]@\/components\/karty\/([\w./-]+)['"]/g)].map((m) => m[1]);
    for (const comp of local) {
      const rel = `src/components/karty/${comp}`;
      if (exists(rel) && /MapRuntimeFallback|MapArchaeologyProjectionBootstrap/.test(read(rel))) mountsProjection = true;
    }
  }
  return {
    slug,
    hub: route?.publication?.hub ?? null,
    routeJson: hasRoute,
    page: hasPage,
    pageSource: hasPage ? pageRel : null,
    ownership: ownership[`/karty/${slug}/`]?.owner ?? null,
    ownershipStatus: ownership[`/karty/${slug}/`]?.status ?? null,
    legacyHtml: exists(`karty/${slug}/index.html`),
    mountsProjection,
  };
});

/* ---------- 2. projection arrival per page ---------- */
const holes = [];
const arrival = [];
const arrivedClaims = new Set();
const arrivedSources = new Set();
const reachableSources = new Set();
for (const row of inventory) {
  if (!row.mountsProjection) continue;
  let projection;
  try {
    projection = buildMapArchaeologyProjection(row.slug, registry, provenance);
  } catch (error) {
    arrival.push({ slug: row.slug, error: String(error.message || error) });
    continue;
  }
  const claimIds = projection.mapCards.map((c) => c.claimId);
  const byPlaceClaims = Object.values(projection.byPlace).flat().map((c) => c.claimId);
  const all = [...new Set([...claimIds, ...byPlaceClaims])];
  const sourceIds = Object.keys(projection.sourceMeta);
  all.forEach((id) => arrivedClaims.add(id));
  sourceIds.forEach((id) => arrivedSources.add(id));
  // A byPlace key the route does not draw is a card with no arrival point.
  const routePlaces = new Set((readJson(`karty/${row.slug}/route.json`).places || []).map((p) => p.id));
  const placeKeys = Object.keys(projection.byPlace);
  const orphanPlaceKeys = placeKeys.filter((id) => !routePlaces.has(id));
  // Reachable = mapCards (always appended) + byPlace keys the runtime can open.
  // map-engine.js open() bails on `!(route.places||[]).find(p=>p.id===id)`, so a card
  // filed under a waypoint id can never be shown.
  const reachableCards = [...projection.mapCards, ...placeKeys.filter((id) => routePlaces.has(id)).flatMap((id) => projection.byPlace[id])];
  const reachableSourceIds = new Set(reachableCards.flatMap((c) => [...c.evidenceSourceIds, ...c.interpretationSourceIds]));
  reachableSourceIds.forEach((id) => reachableSources.add(id));
  for (const id of orphanPlaceKeys) {
    holes.push({
      code: 'claim-place-not-on-map',
      slug: row.slug,
      detail: `claim place "${id}" (claims: ${[...new Set(projection.byPlace[id].map((c) => c.claimId))].join(',')}) is not a place in karty/${row.slug}/route.json — the panel can never render`,
    });
  }
  arrival.push({
    slug: row.slug,
    claims: all.length,
    claimIds: all.sort(),
    mapCards: projection.mapCards.length,
    places: placeKeys.length,
    orphanPlaceKeys,
    sources: sourceIds.length,
    sourceIds: sourceIds.sort(),
    reachableSources: reachableSourceIds.size,
    unreachableSourceIds: sourceIds.filter((id) => !reachableSourceIds.has(id)).sort(),
    runtimeCategories: projection.runtimeCategoryIds,
  });
}

/* ---------- 2b. runtime scope vs route slug ---------- */
// The projection is keyed by a *scope id*, the page is keyed by a *route slug*.
// Nothing in the repo asserts the two agree. This matrix shows where they do not.
const scopeMatrix = (registry.runtimeCategories || []).map((category) => {
  const claim = registry.claims.find((c) => c.id === (category.claimIds || [])[0]) || null;
  const scopes = category.mapScopes || [];
  const rows = scopes.map((scope) => {
    const page = inventory.find((r) => r.slug === scope) || null;
    let projected = null;
    try {
      projected = buildMapArchaeologyProjection(scope, registry, provenance).mapCards.length;
    } catch (error) {
      projected = `throw: ${error.message}`;
    }
    return { scope, hasRouteDir: Boolean(page), hasPage: Boolean(page && page.page), mountsProjection: Boolean(page && page.mountsProjection), projectedCards: projected };
  });
  const liveScope = rows.find((r) => r.mountsProjection);
  return {
    category: category.id,
    claimId: claim?.id ?? null,
    claimMap: claim?.map ?? null,
    scopes,
    reachableToday: Boolean(liveScope),
    rows,
  };
});

/* ---------- 3. declared-but-dark ---------- */
const allClaims = registry.claims.map((c) => c.id);
const allSources = registry.sources.map((s) => s.id);
// Same governance predicate as the production projection, so a filtered claim can be
// explained by counts instead of "filtered or mismatch".
const ACCEPTED_STATUSES = new Set(['accepted-context', 'primary-identification']);
const POSITIVE = new Set(['high', 'supporting']);
const NEGATIVE = new Set(['negative']);
const sourceIndex = new Map(registry.sources.map((s) => [s.id, s]));
const governedEvidenceOf = (claim) => {
  const accepted = ACCEPTED_STATUSES.has(claim.status);
  return [...new Set((claim.evidenceSources || []).filter(Boolean))].filter((id) => {
    const source = sourceIndex.get(id);
    const record = provenance.records[id];
    if (!source || !record) return false;
    if (source.status === 'retracted') return !accepted && NEGATIVE.has(record.evidenceUse);
    if (source.status !== 'active' || source.verification !== 'verified') return false;
    return POSITIVE.has(record.evidenceUse) || (!accepted && NEGATIVE.has(record.evidenceUse));
  });
};

const darkClaims = registry.claims
  .filter((c) => !arrivedClaims.has(c.id))
  .map((c) => {
    const scopePage = inventory.find((r) => r.slug === c.map);
    const governed = governedEvidenceOf(c);
    let reason;
    if (!scopePage) reason = 'scope id is not a route on disk';
    else if (!scopePage.page) reason = 'scope has no page at all';
    else if (!scopePage.mountsProjection) reason = 'scope page is a holding page (hub withheld): no projection mounted';
    else if ((c.status === 'candidate' || ACCEPTED_STATUSES.has(c.status)) && governed.length === 0)
      reason = `live scope page, but 0 governed evidence sources (${(c.evidenceSources || []).length} declared, ${(c.interpretationSources || []).length} interpretation-only)`;
    else reason = 'live scope page and governed evidence present: unreachable for another reason';
    return {
      id: c.id,
      map: c.map,
      status: c.status,
      governedEvidence: governed.length,
      reason,
    };
  });
const darkSources = allSources
  .filter((id) => !arrivedSources.has(id))
  .map((id) => {
    const src = registry.sources.find((s) => s.id === id);
    const maps = src.maps || [];
    return {
      id,
      maps,
      reason: maps.some((m) => inventory.some((r) => r.slug === m && r.mountsProjection))
        ? 'declared for a live projection page but not exposed by any governed claim'
        : maps.length
          ? 'declared only for scopes that render a holding page or no page'
          : 'no map declared',
    };
  });

/* ---------- 4. structural holes ---------- */
for (const row of inventory) {
  if (row.routeJson && !row.page) holes.push({ code: 'route-without-page', slug: row.slug, detail: `karty/${row.slug}/route.json declares hub="${row.hub}" but src/pages/karty/${row.slug}/index.astro is absent; /karty/${row.slug}/ is not in migration/page-ownership.json` });
  if (row.routeJson && !row.page && row.hub) holes.push({ code: 'declared-hub-unreachable', slug: row.slug, detail: `publication.hub="${row.hub}" expresses a publication decision for a route that does not exist` });
  if (row.page && row.legacyHtml) holes.push({ code: 'legacy-shadow', slug: row.slug, detail: `karty/${row.slug}/index.html still present next to the Astro page (copied only where not Astro-owned)` });
  if (row.page && !row.ownership) holes.push({ code: 'page-without-ownership', slug: row.slug, detail: 'page exists but the route is absent from migration/page-ownership.json' });
  if (row.ownership && !row.page) holes.push({ code: 'ownership-without-page', slug: row.slug, detail: 'route registered as astro-owned but no page file' });
}
const sitemap = exists('sitemap.xml') ? read('sitemap.xml') : '';
for (const row of inventory) {
  const inSitemap = sitemap.includes(`gospod-bog.ru/karty/${row.slug}/`);
  if (row.hub === 'featured' && !inSitemap) holes.push({ code: 'featured-not-in-sitemap', slug: row.slug, detail: 'hub="featured" but the URL is absent from sitemap.xml' });
  if (row.mountsProjection && !inSitemap) holes.push({ code: 'live-map-not-in-sitemap', slug: row.slug, detail: 'route mounts the archaeology projection but is absent from sitemap.xml' });
}

/* ---------- report ---------- */
const summary = {
  routesOnDisk: inventory.length,
  routesWithPage: inventory.filter((r) => r.page).length,
  pagesMountingProjection: inventory.filter((r) => r.mountsProjection).length,
  hubFeatured: inventory.filter((r) => r.hub === 'featured').length,
  hubWithheld: inventory.filter((r) => r.hub === 'withheld').length,
  claimsRegistered: allClaims.length,
  claimsArriving: arrivedClaims.size,
  sourcesRegistered: allSources.length,
  sourcesExposed: arrivedSources.size,
  sourcesReachable: reachableSources.size,
  holes: holes.length,
};
const payload = { root: ROOT, summary, inventory, arrival, scopeMatrix, darkClaims, darkSources, holes };

if (AS_JSON) {
  console.log(JSON.stringify(payload, null, 2));
} else {
  console.log('== routes on disk ==');
  for (const r of inventory) {
    console.log(
      `${r.slug.padEnd(13)} hub=${String(r.hub).padEnd(9)} page=${r.page ? 'yes' : 'NO '} own=${String(r.ownership || '-').padEnd(6)} legacy=${r.legacyHtml ? 'yes' : 'no '} projection=${r.mountsProjection ? 'yes' : 'no'}`,
    );
  }
  console.log('\n== projection arrival ==');
  for (const a of arrival) {
    if (a.error) console.log(`${a.slug}: THROWS ${a.error}`);
    else console.log(`${a.slug.padEnd(13)} claims=${String(a.claims).padStart(2)} places=${String(a.places).padStart(2)} sources=${String(a.sources).padStart(2)} categories=[${a.runtimeCategories.join(',')}]`);
  }
  console.log(
    `\nclaims arriving: ${arrivedClaims.size}/${allClaims.length}   sources exposed: ${arrivedSources.size}/${allSources.length}   sources reachable: ${reachableSources.size}/${allSources.length}`,
  );
  console.log('\n== runtime scope vs route slug ==');
  for (const m of scopeMatrix) {
    console.log(
      `${m.category.padEnd(24)} scope=[${m.scopes.join(',')}] claim=${String(m.claimMap || '-').padEnd(14)} reachableToday=${m.reachableToday ? 'yes' : 'no'}`,
    );
  }
  console.log('\n== dark claims ==');
  for (const c of darkClaims) console.log(`${c.id.padEnd(34)} map=${String(c.map).padEnd(14)} ${c.status.padEnd(22)} ${c.reason}`);
  console.log('\n== holes ==');
  for (const h of holes) console.log(`${h.code.padEnd(26)} ${h.slug.padEnd(13)} ${h.detail}`);
  console.log('\n== summary ==');
  console.log(JSON.stringify(summary, null, 2));
}
