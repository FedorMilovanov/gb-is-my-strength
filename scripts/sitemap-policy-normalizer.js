#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { loadRouteRecords } = require('./lib/effective-route-registry');
const { normalizeRoute } = require('./lib/rss-route-contract');
const { normalizePolicyRoutes } = require('./lib/search-index-policy-contract');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_SITE_URL = 'https://gospod-bog.ru';
const NORMALIZER_VERSION = 4;
const CANONICAL_ELIGIBILITY_RULE = 'POLICY_INCLUDE_AND_PRODUCTION_AND_CANONICAL_DATE_SOURCE';

function parseArgs(argv = process.argv.slice(2)) {
  const options = { write: false, check: false };
  for (const arg of argv) {
    if (arg === '--write') options.write = true;
    else if (arg === '--check') options.check = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (options.write && options.check) throw new Error('use either --write or --check');
  if (!options.write) options.check = true;
  return options;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function manifestRouteMap(manifest) {
  const routes = new Map();
  for (const item of Array.isArray(manifest?.items) ? manifest.items : []) {
    if (!item?.url || String(item.url).includes('#') || String(item.url).includes('?')) continue;
    const route = normalizeRoute(item.url);
    if (routes.has(route)) throw new Error(`${route}: duplicate search-manifest route`);
    routes.set(route, item);
  }
  return routes;
}

/**
 * Return only routes that are simultaneously:
 * - explicitly included by sitemap policy;
 * - owned by a production-dist route;
 * - represented by a canonical search-manifest item;
 * - backed by a valid publication/modification timestamp.
 *
 * Routes the normalizer cannot own (no manifest item or no valid date) are
 * reported through `skipped` diagnostics, and `--check` now FAILS on them:
 * a sitemap entry nobody owns is a stale-lastmod entry (GBS-SITEMAP-LASTMOD-UNOWNED).
 * Owned routes also get their `<lastmod>` reconciled from the manifest date on
 * every `--write`, so hand-maintained timestamps can no longer fossilize.*/
function canonicalIncludedRoutes({ policyRegistry, manifest, productionRecords }) {
  const policies = normalizePolicyRoutes(policyRegistry);
  const manifestRoutes = manifestRouteMap(manifest);
  const productionRoutes = new Set(
    (productionRecords || [])
      .filter((record) => record?.owner?.status === 'production-dist')
      .map((record) => normalizeRoute(record.route))
  );
  const entries = [];
  const skipped = [];

  for (const [route, policy] of policies) {
    if (policy?.sitemapPolicy !== 'include') continue;
    if (!productionRoutes.has(route)) {
      skipped.push({ route, reason: 'NON_PRODUCTION_ROUTE' });
      continue;
    }

    // Sitemap and search-manifest membership are independent policies.
    // Manifest-owned routes take their timestamp from the canonical manifest.
    // Sitemap-only routes require an explicit route-policy timestamp instead.
    const manifestOwned = policy.searchManifestPolicy === 'include';
    if (!manifestOwned && policy.searchManifestPolicy !== 'exclude') {
      skipped.push({ route, reason: 'INVALID_SEARCH_MANIFEST_POLICY' });
      continue;
    }
    const item = manifestOwned ? manifestRoutes.get(route) : null;
    if (manifestOwned && !item) {
      skipped.push({ route, reason: 'SEARCH_MANIFEST_ITEM_MISSING' });
      continue;
    }

    const dateValue = manifestOwned
      ? (item.modifiedTime || item.publishedTime)
      : policy.sitemapLastmod;
    if (!dateValue) {
      skipped.push({
        route,
        reason: manifestOwned ? 'VALID_DATE_MISSING' : 'SITEMAP_LASTMOD_MISSING',
      });
      continue;
    }
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) {
      skipped.push({
        route,
        reason: manifestOwned ? 'VALID_DATE_MISSING' : 'INVALID_SITEMAP_LASTMOD',
        value: dateValue,
      });
      continue;
    }
    entries.push({ route, item, policy, date });
  }
  entries.sort((left, right) => left.route.localeCompare(right.route, 'ru'));
  skipped.sort((left, right) => left.route.localeCompare(right.route, 'ru'));
  return { entries, skipped };
}

function parseExistingUrls(xml, siteUrl = DEFAULT_SITE_URL) {
  const base = String(siteUrl).replace(/\/+$/, '');
  const routes = new Set();
  const lastmod = new Map();
  for (const block of String(xml).matchAll(/<url>[\s\S]*?<\/url>/g)) {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/.exec(block[0]);
    if (!loc) continue;
    const value = decodeXml(loc[1]);
    if (!value.startsWith(base + '/')) continue;
    const route = normalizeRoute(new URL(value).pathname);
    routes.add(route);
    const mod = /<lastmod>\s*([^<]+?)\s*<\/lastmod>/.exec(block[0]);
    if (mod) lastmod.set(route, mod[1]);
  }
  return { routes, lastmod };
}

function decodeXml(value) {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function priorityFor(item = {}, policy = {}) {
  if (item.featured) return '0.9';
  const type = item.type || policy.contentKind;
  if (type === 'series' || type === 'series-article') return '0.9';
  if (type === 'article' || type === 'translation') return '0.85';
  return '0.7';
}

function renderUrlBlock(entry, siteUrl = DEFAULT_SITE_URL) {
  const base = String(siteUrl).replace(/\/+$/, '');
  const item = entry.item || {};
  const lines = [
    '  <url>',
    `    <loc>${xmlEscape(base + entry.route)}</loc>`,
    `    <lastmod>${entry.date.toISOString()}</lastmod>`,
    '    <changefreq>monthly</changefreq>',
    `    <priority>${priorityFor(item, entry.policy)}</priority>`,
  ];
  if (item.image && String(item.image).startsWith('/')) {
    lines.push('    <image:image>');
    lines.push(`      <image:loc>${xmlEscape(base + item.image)}</image:loc>`);
    if (item.title) lines.push(`      <image:title>${xmlEscape(item.title)}</image:title>`);
    lines.push('    </image:image>');
  }
  lines.push('  </url>');
  return lines.join('\n');
}

function normalizeSitemap({ current, policyRegistry, manifest, productionRecords, siteUrl }) {
  if (!String(current).includes('</urlset>')) throw new Error('sitemap.xml missing </urlset>');
  const base = String(siteUrl || manifest?.project?.url || DEFAULT_SITE_URL).replace(/\/+$/, '');
  const existing = parseExistingUrls(current, base);
  const { entries: required, skipped } = canonicalIncludedRoutes({ policyRegistry, manifest, productionRecords });
  const missing = required.filter((entry) => !existing.routes.has(entry.route));
  /* GBS-SITEMAP-LASTMOD-UNOWNED: владеющие маршруты получают lastmod из
     манифеста, а не навеки застыают в рукописном значении. Дрейф видим сразу. */
  const stale = required.filter((entry) => {
    if (!existing.routes.has(entry.route)) return false;
    const raw = existing.lastmod.get(entry.route);
    const current = raw ? new Date(raw) : null;
    if (!current || Number.isNaN(current.getTime())) return true;
    return current.getTime() !== entry.date.getTime();
  });

  let xml = String(current);
  for (const entry of stale) {
    const loc = xmlEscape(base + entry.route);
    const needle = '<loc>' + loc + '</loc>';
    const at = xml.indexOf(needle);
    if (at === -1) continue;
    const open = xml.lastIndexOf('<url>', at);
    if (open === -1 || xml.slice(open + 5, at).trim() !== '') continue;
    const closeMod = xml.indexOf('</lastmod>', at);
    const openMod = xml.lastIndexOf('<lastmod>', closeMod);
    if (closeMod === -1 || openMod === -1 || openMod < open || closeMod - at > 400) continue;
    xml = xml.slice(0, openMod + '<lastmod>'.length) + entry.date.toISOString() + xml.slice(closeMod);
  }
  if (missing.length) {
    const blocks = missing.map((entry) => renderUrlBlock(entry, base)).join('\n');
    xml = xml.replace(/\s*<\/urlset>\s*$/, `\n\n  <!-- Canonical policy-generated additions -->\n${blocks}\n</urlset>\n`);
  }
  return {
    xml,
    missing: missing.map((entry) => entry.route),
    stale: stale.map((entry) => ({ route: entry.route, lastmod: entry.date.toISOString() })),
    skipped,
  };
}

function skippedSummary(skipped = []) {
  if (!skipped.length) return 'none';
  return skipped.map((entry) => `${entry.route}:${entry.reason}`).join(', ');
}

function main() {
  const options = parseArgs();
  const policyFile = path.join(ROOT, 'data/route-search-policy.json');
  const manifestFile = path.join(ROOT, 'data/search-manifest.json');
  const sitemapFile = path.join(ROOT, 'sitemap.xml');
  const loaded = loadRouteRecords();
  const current = fs.existsSync(sitemapFile) ? fs.readFileSync(sitemapFile, 'utf8') : '';
  const result = normalizeSitemap({
    current,
    policyRegistry: readJson(policyFile),
    manifest: readJson(manifestFile),
    productionRecords: loaded.records,
  });

  if (options.write) {
    if (result.xml === current) {
      console.log(`Sitemap normalizer v${NORMALIZER_VERSION}: every canonically eligible policy route is already present with canonical lastmod.`);
      console.log(`Sitemap normalizer eligibility: ${CANONICAL_ELIGIBILITY_RULE}`);
      console.log(`Sitemap normalizer skipped diagnostics: ${skippedSummary(result.skipped)}`);
      return;
    }
    fs.writeFileSync(sitemapFile, result.xml, 'utf8');
    if (result.missing.length) {
      console.log(`Sitemap normalizer v${NORMALIZER_VERSION}: wrote policy additions: ${result.missing.join(', ')}`);
    }
    if (result.stale.length) {
      console.log(`Sitemap normalizer v${NORMALIZER_VERSION}: refreshed owned lastmod: ${result.stale.map((entry) => entry.route).join(', ')}`);
    }
    console.log(`Sitemap normalizer eligibility: ${CANONICAL_ELIGIBILITY_RULE}`);
    console.log(`Sitemap normalizer skipped diagnostics: ${skippedSummary(result.skipped)}`);
    return;
  }

  if (result.xml !== current) {
    if (result.missing.length) {
      console.error(`❌ sitemap.xml misses canonically eligible policy routes: ${result.missing.join(', ')}`);
    }
    if (result.stale.length) {
      console.error(`❌ sitemap.xml lastmod drift on owned routes: ${result.stale.map((entry) => `${entry.route}→${entry.lastmod}`).join(', ')}`);
    }
    console.error(`Eligibility rule: ${CANONICAL_ELIGIBILITY_RULE}`);
    console.error(`Skipped diagnostics: ${skippedSummary(result.skipped)}`);
    console.error('Run: node scripts/sitemap-policy-normalizer.js --write');
    process.exit(1);
  }
  if (result.skipped.length) {
    console.error(`❌ sitemap normalizer refuses to own policy routes: ${skippedSummary(result.skipped)}`);
    console.error(`Eligibility rule: ${CANONICAL_ELIGIBILITY_RULE}`);
    console.error('Every included production route must have a canonical date source: manifest metadata when searchManifestPolicy=include, or sitemapLastmod when searchManifestPolicy=exclude.');
    process.exit(1);
  }
  console.log(`✅ Sitemap normalizer v${NORMALIZER_VERSION}: sitemap.xml contains every canonically eligible policy route with canonical lastmod`);
  console.log(`Sitemap normalizer eligibility: ${CANONICAL_ELIGIBILITY_RULE}`);
  console.log(`Sitemap normalizer skipped diagnostics: ${skippedSummary(result.skipped)}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`❌ ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  NORMALIZER_VERSION,
  CANONICAL_ELIGIBILITY_RULE,
  parseArgs,
  xmlEscape,
  manifestRouteMap,
  canonicalIncludedRoutes,
  parseExistingUrls,
  priorityFor,
  renderUrlBlock,
  normalizeSitemap,
  skippedSummary,
};
