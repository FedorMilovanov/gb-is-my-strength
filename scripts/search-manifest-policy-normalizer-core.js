#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeRoute } = require('./lib/rss-route-contract');

const ROOT = path.resolve(__dirname, '..');
const SEARCHABLE_ARTICLE_KINDS = new Set(['article', 'translation', 'series-article']);
const DERIVED_MANIFEST_FIELDS = Object.freeze([
  'title',
  'description',
  'section',
  'author',
  'editor',
  'translator',
  'image',
  'tags',
  'publishedTime',
  'modifiedTime',
  'readTime',
]);
const EXISTING_RECONCILABLE_FIELDS = Object.freeze([
  'title',
  'description',
  'section',
  'image',
  'readTime',
]);

function parseArgs(argv = process.argv.slice(2)) {
  const options = { dist: 'dist', write: false, promoteRssArticles: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--write') options.write = true;
    else if (arg === '--promote-rss-articles') options.promoteRssArticles = true;
    else if (arg === '--dist') options.dist = argv[++index];
    else if (arg.startsWith('--dist=')) options.dist = arg.slice('--dist='.length);
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function manifestMaxModifiedAt(manifest) {
  let max = null;
  for (const item of Array.isArray(manifest?.items) ? manifest.items : []) {
    const value = Date.parse(String(item?.modifiedTime || ''));
    if (Number.isFinite(value) && (max === null || value > max)) max = value;
  }
  return max === null ? null : new Date(max).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function refreshGeneratedAt(manifest) {
  const maxModifiedAt = manifestMaxModifiedAt(manifest);
  if (!maxModifiedAt) return false;
  const current = Date.parse(String(manifest?.generatedAt || ''));
  const target = Date.parse(maxModifiedAt);
  if (Number.isFinite(current) && current >= target) return false;
  manifest.generatedAt = maxModifiedAt;
  return true;
}

function routeToDistFile(route, distRoot) {
  const clean = normalizeRoute(route).replace(/^\/+|\/+$/g, '');
  return path.join(distRoot, clean, 'index.html');
}

function htmlTags(html, tagName) {
  return String(html || '').match(new RegExp(`<${tagName}\\b[^>]*>`, 'gi')) || [];
}

function attr(tag, name) {
  const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = String(tag || '').match(new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']*)["']`, 'i'));
  return match ? match[1].trim() : '';
}

function metaValues(html, keyAttr, key) {
  return htmlTags(html, 'meta')
    .filter((tag) => attr(tag, keyAttr).toLowerCase() === String(key).toLowerCase())
    .map((tag) => attr(tag, 'content'))
    .filter(Boolean);
}

function firstMeta(html, keyAttr, key) {
  return metaValues(html, keyAttr, key)[0] || '';
}

function jsonLdDocuments(html) {
  const documents = [];
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptPattern.exec(String(html || '')))) {
    const openTag = `<script${match[1]}>`;
    if (attr(openTag, 'type').toLowerCase() !== 'application/ld+json') continue;
    const raw = match[2].trim();
    if (!raw) continue;
    documents.push(JSON.parse(raw));
  }
  return documents;
}

function jsonLdTopLevelNodes(document) {
  if (Array.isArray(document)) {
    return document.filter((value) => value && typeof value === 'object');
  }
  if (!document || typeof document !== 'object') return [];
  if (Array.isArray(document['@graph'])) {
    return document['@graph'].filter((value) => value && typeof value === 'object');
  }
  return [document];
}

function jsonLdTypeIncludes(node, expected) {
  const types = Array.isArray(node?.['@type']) ? node['@type'] : [node?.['@type']];
  return types.some((value) => String(value || '').toLowerCase() === String(expected).toLowerCase());
}

function jsonLdArticleNode(documents) {
  const nodes = documents.flatMap(jsonLdTopLevelNodes);
  return nodes.find((node) => jsonLdTypeIncludes(node, 'ScholarlyArticle'))
    || nodes.find((node) => jsonLdTypeIncludes(node, 'Article'))
    || null;
}

function collectJsonLdNamesById(value, namesById = new Map()) {
  if (Array.isArray(value)) {
    for (const item of value) collectJsonLdNamesById(item, namesById);
    return namesById;
  }
  if (!value || typeof value !== 'object') return namesById;
  const id = typeof value['@id'] === 'string' ? value['@id'].trim() : '';
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (id && name && !namesById.has(id)) namesById.set(id, name);
  for (const child of Object.values(value)) collectJsonLdNamesById(child, namesById);
  return namesById;
}

function structuredRoleValue(value, namesById) {
  const candidates = Array.isArray(value) ? value : [value];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    if (!candidate || typeof candidate !== 'object') continue;
    if (typeof candidate.name === 'string' && candidate.name.trim()) return candidate.name.trim();
    const id = typeof candidate['@id'] === 'string' ? candidate['@id'].trim() : '';
    if (id && namesById.has(id)) return namesById.get(id);
  }
  return '';
}

function deriveNewRowRoles(html) {
  const documents = jsonLdDocuments(html);
  const article = jsonLdArticleNode(documents);
  if (!article) return {};
  const namesById = collectJsonLdNamesById(documents);
  const structuredAuthor = structuredRoleValue(article.author, namesById);
  const structuredTranslator = structuredRoleValue(article.translator, namesById);
  const structuredEditor = structuredRoleValue(article.editor, namesById);
  const roles = {};

  if (structuredAuthor) {
    roles.author = firstMeta(html, 'property', 'article:author')
      || firstMeta(html, 'name', 'author')
      || structuredAuthor;
  }
  if (structuredTranslator) {
    roles.translator = firstMeta(html, 'name', 'translator') || structuredTranslator;
  }
  if (structuredEditor) {
    roles.editor = firstMeta(html, 'name', 'editor') || structuredEditor;
  }
  return roles;
}

function titleText(html) {
  const match = String(html || '').match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

function normalizeImage(value, siteUrl = 'https://gospod-bog.ru') {
  if (!value) return '';
  try {
    const url = new URL(value, siteUrl);
    if (url.origin === new URL(siteUrl).origin) return url.pathname;
    return url.toString();
  } catch {
    return value;
  }
}

function readingTime(html) {
  const text = String(html || '');
  // Legacy/pilot pages expose an inline data literal (`readingTime: N`).
  // Strict-native ArticleLayout pages expose the same value through the
  // pagefind/reader meta projection (`data-pagefind-meta="readTime[content]"`),
  // so both canonical carriers are accepted here.
  const match = text.match(/\breadingTime\s*:\s*(\d+)/)
    || text.match(/data-pagefind-meta="readTime\[content\]"[^>]*\bcontent="(\d+)"/);
  return match ? Number(match[1]) : null;
}

function contentKindToManifestType(kind) {
  if (SEARCHABLE_ARTICLE_KINDS.has(kind)) return 'article';
  if (kind === 'landing') return 'landing';
  if (kind === 'tool') return 'tool';
  if (kind === 'app') return 'tool';
  if (kind === 'personal') return 'page';
  return 'page';
}

function routeId(route) {
  const normalized = normalizeRoute(route);
  if (normalized === '/') return 'home';
  return normalized.replace(/^\/+|\/+$/g, '').split('/').pop();
}

function joinRoute(baseUrl, slug) {
  return normalizeRoute(`${String(baseUrl || '/').replace(/\/+$/, '')}/${String(slug || '').replace(/^\/+|\/+$/g, '')}/`);
}

function seriesReadingTimes(seriesData) {
  const result = new Map();
  for (const [seriesId, series] of Object.entries(seriesData || {})) {
    if (!series?.baseUrl || !Array.isArray(series.parts)) continue;
    for (const part of series.parts) {
      if (part?.status !== 'published') continue;
      if (!part.slug) throw new Error(`${seriesId}: published series part missing slug`);
      if (!Number.isInteger(part.readingTime) || part.readingTime < 1) {
        throw new Error(`${seriesId}/${part.slug}: published series part missing positive readingTime`);
      }
      const route = joinRoute(series.baseUrl, part.slug);
      if (result.has(route) && result.get(route) !== part.readingTime) {
        throw new Error(`${route}: conflicting canonical series readingTime`);
      }
      result.set(route, part.readingTime);
    }
  }
  return result;
}

function seriesPolicySeeds(seriesData) {
  const byRoute = new Map();
  for (const [seriesId, series] of Object.entries(seriesData || {})) {
    const declaration = series?.searchPolicy;
    if (!declaration) continue;
    for (const field of ['librarySection', 'topicCategory']) {
      if (!declaration[field] || typeof declaration[field] !== 'string') {
        throw new Error(`${seriesId}: searchPolicy.${field} must be a non-empty string`);
      }
    }

    const addSeed = (route, policy) => {
      const normalized = normalizeRoute(route);
      if (byRoute.has(normalized)) throw new Error(`${normalized}: duplicate series search policy seed`);
      byRoute.set(normalized, { route: normalized, policy });
    };

    if (declaration.landingRoute) {
      const landingPolicy = {
        indexPolicy: 'index',
        pagefindPolicy: 'include',
        searchManifestPolicy: 'exclude',
        sitemapPolicy: 'include',
        rssPolicy: 'exclude',
        contentKind: 'landing',
        librarySection: declaration.librarySection,
        topicCategory: declaration.topicCategory,
      };
      // Opted-in manifest landings receive their timestamp from the manifest.
      // Other sitemap-only landings need an explicit policy-owned lastmod.
      const sitemapLastmod = declaration.includeLandingInManifest
        ? null
        : (declaration.landingModifiedTime || declaration.landingPublishedTime);
      if (sitemapLastmod) landingPolicy.sitemapLastmod = sitemapLastmod;
      addSeed(declaration.landingRoute, landingPolicy);
    }

    if (!series?.baseUrl || !Array.isArray(series.parts)) {
      throw new Error(`${seriesId}: searchPolicy requires baseUrl and parts`);
    }
    for (const part of series.parts) {
      if (part?.status !== 'published') continue;
      if (!part.slug) throw new Error(`${seriesId}: published series part missing slug`);
      addSeed(joinRoute(series.baseUrl, part.slug), {
        indexPolicy: 'index',
        pagefindPolicy: 'include',
        searchManifestPolicy: 'exclude',
        sitemapPolicy: 'include',
        rssPolicy: 'include',
        contentKind: 'series-article',
        librarySection: declaration.librarySection,
        topicCategory: declaration.topicCategory,
      });
    }
  }
  return [...byRoute.values()].sort((a, b) => a.route.localeCompare(b.route, 'ru'));
}

function applyPolicySeeds({ policyRegistry, seriesData, productionRecords }) {
  if (!policyRegistry.routes || typeof policyRegistry.routes !== 'object') policyRegistry.routes = {};
  const productionRoutes = new Set(
    (productionRecords || [])
      .filter((record) => record?.owner?.status === 'production-dist')
      .map((record) => normalizeRoute(record.route))
  );
  const seeded = [];
  for (const seed of seriesPolicySeeds(seriesData)) {
    if (!productionRoutes.has(seed.route)) {
      throw new Error(`${seed.route}: series search policy seed has no production route`);
    }
    if (policyRegistry.routes[seed.route]) continue;
    policyRegistry.routes[seed.route] = seed.policy;
    seeded.push(seed.route);
  }
  return seeded;
}

function normalizeSearchTitle(value) {
  return String(value || '')
    .replace(/\s*\|\s*Господь Бог — Сила Моя\s*$/u, '')
    .trim();
}

function deriveManifestFields(route, policy, html, fallbackReadTime = null) {
  const title = normalizeSearchTitle(
    firstMeta(html, 'property', 'og:title') || titleText(html)
  );
  const description = firstMeta(html, 'name', 'description')
    || firstMeta(html, 'property', 'og:description');
  const editor = firstMeta(html, 'name', 'author') || 'Фёдор Милованов';
  const section = policy.librarySection || firstMeta(html, 'property', 'article:section');
  const rawImage = firstMeta(html, 'property', 'og:image');
  const image = normalizeImage(rawImage);
  const tags = [...new Set(metaValues(html, 'property', 'article:tag'))];
  const publishedTime = firstMeta(html, 'property', 'article:published_time');
  const explicitModifiedTime = firstMeta(html, 'property', 'article:modified_time');
  const modifiedTime = explicitModifiedTime || publishedTime;
  const htmlReadTime = readingTime(html);
  const canonicalSeriesReadTime = Number.isInteger(fallbackReadTime) && fallbackReadTime > 0
    ? fallbackReadTime
    : null;
  const readTime = canonicalSeriesReadTime || htmlReadTime;

  const missingCore = [];
  if (!title) missingCore.push('title');
  if (!description) missingCore.push('description');
  if (!section) missingCore.push('section');
  if (missingCore.length) {
    throw new Error(`${normalizeRoute(route)}: built PageHead missing ${missingCore.join(', ')}`);
  }

  const values = {
    title,
    description,
    section,
    editor,
    image,
    tags,
    publishedTime,
    modifiedTime,
    readTime,
  };
  const ownedFields = new Set(['title', 'description', 'section']);
  if (rawImage) ownedFields.add('image');
  if (Number.isInteger(readTime) && readTime > 0) ownedFields.add('readTime');

  return { values, ownedFields };
}

function buildManifestItem(route, policy, html, fallbackReadTime = null) {
  const title = normalizeSearchTitle(
    firstMeta(html, 'property', 'og:title') || titleText(html)
  );
  const description = firstMeta(html, 'name', 'description')
    || firstMeta(html, 'property', 'og:description');
  const roles = deriveNewRowRoles(html);
  const section = firstMeta(html, 'property', 'article:section') || policy.librarySection;
  const image = normalizeImage(firstMeta(html, 'property', 'og:image'));
  const tags = [...new Set(metaValues(html, 'property', 'article:tag'))];
  const publishedTime = firstMeta(html, 'property', 'article:published_time');
  const modifiedTime = firstMeta(html, 'property', 'article:modified_time') || publishedTime;
  const htmlReadTime = readingTime(html);
  const readTime = Number.isInteger(htmlReadTime) ? htmlReadTime : fallbackReadTime;

  const missing = [];
  if (!title) missing.push('title');
  if (!description) missing.push('description');
  if (!section) missing.push('section');
  if (!publishedTime) missing.push('publishedTime');
  if (!modifiedTime) missing.push('modifiedTime');
  if (!Number.isInteger(readTime) || readTime < 1) missing.push('readTime');
  if (missing.length) {
    throw new Error(`${normalizeRoute(route)}: built PageHead missing ${missing.join(', ')}`);
  }

  return {
    id: routeId(route),
    type: contentKindToManifestType(policy.contentKind),
    url: normalizeRoute(route),
    title,
    description,
    section,
    ...roles,
    image,
    tags,
    featured: false,
    priority: 0.6,
    publishedTime,
    modifiedTime,
    readTime,
  };
}

function migrationCandidates({ policyRegistry, manifest, productionRecords, promoteRssArticles }) {
  const manifestRoutes = new Set(
    (manifest.items || [])
      .filter((item) => item?.url && !String(item.url).includes('#'))
      .map((item) => normalizeRoute(item.url))
  );
  const productionRoutes = new Set(
    (productionRecords || [])
      .filter((record) => record?.owner?.status === 'production-dist')
      .map((record) => normalizeRoute(record.route))
  );
  const candidates = [];

  for (const [rawRoute, policy] of Object.entries(policyRegistry.routes || {})) {
    const route = normalizeRoute(rawRoute);
    if (!productionRoutes.has(route)) continue;
    const isPublishedRssArticle = policy.indexPolicy === 'index'
      && policy.pagefindPolicy === 'include'
      && policy.rssPolicy === 'include'
      && SEARCHABLE_ARTICLE_KINDS.has(policy.contentKind);
    const shouldPromote = promoteRssArticles
      && isPublishedRssArticle
      && policy.searchManifestPolicy === 'exclude';
    const missingDeclaredInclude = policy.searchManifestPolicy === 'include'
      && !manifestRoutes.has(route);
    if (shouldPromote || missingDeclaredInclude) {
      candidates.push({ route, policy, shouldPromote, alreadyInManifest: manifestRoutes.has(route) });
    }
  }

  return candidates.sort((a, b) => a.route.localeCompare(b.route, 'ru'));
}

function manifestRowsByRoute(manifest) {
  const byRoute = new Map();
  for (const item of Array.isArray(manifest?.items) ? manifest.items : []) {
    if (!item?.url || String(item.url).includes('#')) continue;
    const route = normalizeRoute(item.url);
    if (byRoute.has(route)) throw new Error(`${route}: duplicate existing manifest route`);
    byRoute.set(route, item);
  }
  return byRoute;
}

function manifestValuesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function reconcileExistingManifestRows({
  policyRegistry,
  manifest,
  productionRecords,
  distRoot,
  canonicalReadTimes,
}) {
  const productionRoutes = new Set(
    (productionRecords || [])
      .filter((record) => record?.owner?.status === 'production-dist')
      .map((record) => normalizeRoute(record.route))
  );
  const byRoute = manifestRowsByRoute(manifest);
  const reconciled = [];

  for (const [rawRoute, policy] of Object.entries(policyRegistry.routes || {})
    .sort(([left], [right]) => normalizeRoute(left).localeCompare(normalizeRoute(right), 'ru'))) {
    const route = normalizeRoute(rawRoute);
    if (!productionRoutes.has(route) || policy.searchManifestPolicy !== 'include') continue;
    const existing = byRoute.get(route);
    if (!existing) continue;

    const distFile = routeToDistFile(route, distRoot);
    if (!fs.existsSync(distFile)) throw new Error(`${route}: missing built HTML ${distFile}`);
    const { values: canonical, ownedFields } = deriveManifestFields(
      route,
      policy,
      fs.readFileSync(distFile, 'utf8'),
      canonicalReadTimes.get(route) || null
    );
    const fields = [];
    for (const field of EXISTING_RECONCILABLE_FIELDS) {
      if (!ownedFields.has(field) || manifestValuesEqual(existing[field], canonical[field])) continue;
      const hasCurrent = Object.prototype.hasOwnProperty.call(existing, field);
      fields.push({
        field,
        kind: hasCurrent ? 'mismatch' : 'missing',
        current: hasCurrent ? existing[field] : null,
        canonical: canonical[field],
      });
      existing[field] = Array.isArray(canonical[field]) ? [...canonical[field]] : canonical[field];
    }
    if (fields.length) reconciled.push({ route, fields });
  }

  return reconciled;
}

function applyMigration({ policyRegistry, manifest, seriesData, productionRecords, distRoot, promoteRssArticles }) {
  if (!Array.isArray(manifest.items)) manifest.items = [];
  const canonicalReadTimes = seriesReadingTimes(seriesData);
  const seeded = applyPolicySeeds({ policyRegistry, seriesData, productionRecords });
  const candidates = migrationCandidates({
    policyRegistry,
    manifest,
    productionRecords,
    promoteRssArticles,
  });
  const ids = new Set((manifest.items || []).map((item) => item.id).filter(Boolean));
  const urls = new Set((manifest.items || []).map((item) => item.url).filter(Boolean));
  const added = [];
  const promoted = [];

  for (const candidate of candidates) {
    const { route, policy } = candidate;
    if (candidate.shouldPromote) {
      policy.searchManifestPolicy = 'include';
      promoted.push(route);
    }
    if (candidate.alreadyInManifest) continue;
    const distFile = routeToDistFile(route, distRoot);
    if (!fs.existsSync(distFile)) throw new Error(`${route}: missing built HTML ${distFile}`);
    const item = buildManifestItem(
      route,
      policy,
      fs.readFileSync(distFile, 'utf8'),
      canonicalReadTimes.get(route) || null
    );
    if (ids.has(item.id)) throw new Error(`${route}: duplicate manifest id ${item.id}`);
    if (urls.has(item.url)) throw new Error(`${route}: duplicate manifest url ${item.url}`);
    ids.add(item.id);
    urls.add(item.url);
    manifest.items.push(item);
    added.push(route);
  }

  const reconciled = reconcileExistingManifestRows({
    policyRegistry,
    manifest,
    productionRecords,
    distRoot,
    canonicalReadTimes,
  });

  return { seeded, candidates, promoted, added, reconciled };
}

function main() {
  const options = parseArgs();
  const distRoot = path.resolve(ROOT, options.dist);
  const policyFile = path.join(ROOT, 'data/route-search-policy.json');
  const manifestFile = path.join(ROOT, 'data/search-manifest.json');
  const seriesFile = path.join(ROOT, 'data/series.json');
  const policyRegistry = readJson(policyFile);
  const manifest = readJson(manifestFile);
  const seriesData = readJson(seriesFile);
  const { loadRouteRecords } = require('./lib/effective-route-registry');
  const loaded = loadRouteRecords();
  const result = applyMigration({
    policyRegistry,
    manifest,
    seriesData,
    productionRecords: loaded.records,
    distRoot,
    promoteRssArticles: options.promoteRssArticles,
  });
  const policyChanged = Boolean(result.seeded.length || result.promoted.length);
  const manifestChanged = Boolean(result.added.length || result.reconciled.length);
  const generatedAtRefreshed = refreshGeneratedAt(manifest);
  const anyChanged = Boolean(policyChanged || manifestChanged || generatedAtRefreshed);

  console.log(`Search policy seeds: ${result.seeded.length}`);
  for (const route of result.seeded) console.log(`SEED ${route}`);
  console.log(`Search manifest migration candidates: ${result.candidates.length}`);
  for (const route of result.promoted) console.log(`PROMOTE ${route}`);
  for (const route of result.added) console.log(`ADD ${route}`);
  console.log(`Search manifest existing-row drift: ${result.reconciled.length}`);
  for (const row of result.reconciled) {
    for (const entry of row.fields) {
      console.log(`RECONCILE ${row.route} ${entry.kind} ${entry.field}: ${JSON.stringify(entry.current)} -> ${JSON.stringify(entry.canonical)}`);
    }
  }
  console.log(`Search manifest generatedAt refreshed: ${generatedAtRefreshed ? 'yes' : 'no'}`);

  if (!options.write) {
    if (anyChanged) process.exitCode = 1;
    return;
  }

  if (!anyChanged) {
    console.log('No search policy or manifest migration changes required.');
    return;
  }
  if (policyChanged) {
    policyRegistry.reviewedAt = new Date().toISOString().slice(0, 10);
    writeJson(policyFile, policyRegistry);
  }
  if (manifestChanged || generatedAtRefreshed) writeJson(manifestFile, manifest);
  console.log(`Wrote ${result.seeded.length} policy seed(s), ${result.promoted.length} promotion(s), ${result.added.length} manifest item(s), ${result.reconciled.length} reconciled existing row(s), generatedAt refresh=${generatedAtRefreshed}.`);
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
  SEARCHABLE_ARTICLE_KINDS,
  DERIVED_MANIFEST_FIELDS,
  EXISTING_RECONCILABLE_FIELDS,
  parseArgs,
  manifestMaxModifiedAt,
  refreshGeneratedAt,
  attr,
  metaValues,
  firstMeta,
  titleText,
  normalizeImage,
  readingTime,
  contentKindToManifestType,
  routeId,
  joinRoute,
  seriesReadingTimes,
  seriesPolicySeeds,
  applyPolicySeeds,
  deriveManifestFields,
  deriveNewRowRoles,
  buildManifestItem,
  migrationCandidates,
  manifestRowsByRoute,
  reconcileExistingManifestRows,
  applyMigration,
};
