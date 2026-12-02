#!/usr/bin/env node
/**
 * Map publication status guard.
 *
 * Temporary map placeholders are allowed to stay reachable for users, but they
 * must not be promoted as production/search/indexable content until the visual
 * map is ready. This prevents the regression where holding pages entered
 * sitemap/llms/Pagefind/baseline/search as if they were finished maps.
 */
'use strict';

// sanitary 2026-06-29: dist mode support (RS-037)
const ARGV = process.argv.slice(2);
const DIST_MODE = ARGV.includes("--dist") || (ARGV.includes("--root") && ARGV[ARGV.indexOf("--root")+1]==="dist");
const CHECK_ROOT = DIST_MODE ? "dist" : ".";
console.log(`[map-publication-status] mode: ${DIST_MODE ? "dist" : "root"}, root=${CHECK_ROOT}`);

const fs = require('fs');
const path = require('path');
const SOURCE_ROOT = path.resolve(__dirname, '..');
const ROOT = path.resolve(SOURCE_ROOT, CHECK_ROOT);
const SITE = 'https://gospod-bog.ru';
const issues = [];
let routeCount = 0;
let checkedCount = 0;
const withheld = [];
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(ROOT, rel)); }
function fail(kind, detail) { issues.push({ kind, detail }); }
function routeUrl(slug) { return `/karty/${slug}/`; }
function absUrl(slug) { return `${SITE}${routeUrl(slug)}`; }
function metaRobots(html) { return html.match(/<meta\b[^>]*name=["']robots["'][^>]*content=["']([^"']+)["']/i)?.[1] || ''; }

// A successful dist audit must observe the actual projection files, not
// silently replace missing output with empty collections.
if (DIST_MODE) {
  for (const rel of ['sitemap.xml', 'llms.txt', 'data/search-manifest.json', 'data/public-content-baseline.json']) {
    if (!exists(rel)) fail('map-projection-missing', rel);
  }
  // Source route data is the publication inventory. Compare membership/status,
  // but inspect HTML and discovery projections only in the selected tree.
  for (const entry of fs.readdirSync(path.join(SOURCE_ROOT, 'karty'), { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
    const rel = `karty/${entry.name}/route.json`;
    const htmlRel = `karty/${entry.name}/index.html`;
    const sourceFile = path.join(SOURCE_ROOT, rel);
    if (!fs.existsSync(sourceFile)) continue;
    const status = JSON.parse(fs.readFileSync(sourceFile, 'utf8')).publication?.status;
    if (!exists(rel)) {
      if (status !== 'draft') fail('map-route-data-missing', rel);
      else if (exists(htmlRel)) fail('draft-map-html-leaked', `${htmlRel}: draft HTML is present without its route metadata`);
      continue;
    }
    const builtStatus = JSON.parse(read(rel)).publication?.status;
    if (builtStatus !== status) fail('map-status-projection-drift', `${rel}: source=${status} dist=${builtStatus}`);
  }
  // Reject dist-only route metadata or HTML that has no source inventory owner.
  for (const entry of fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
    const routeRel = `karty/${entry.name}/route.json`;
    const htmlRel = `karty/${entry.name}/index.html`;
    if (!fs.existsSync(path.join(SOURCE_ROOT, routeRel))) {
      if (exists(routeRel)) fail('map-route-without-source', `${routeRel}: dist route metadata has no source inventory entry`);
      else if (exists(htmlRel)) fail('map-html-without-source-route', `${htmlRel}: built HTML has no source route metadata`);
    }
  }
}

const sitemap = exists('sitemap.xml') ? read('sitemap.xml') : '';
const llms = exists('llms.txt') ? read('llms.txt') : '';
const searchRaw = exists('data/search-manifest.json') ? JSON.parse(read('data/search-manifest.json')) : { items: [] };
const searchItems = Array.isArray(searchRaw) ? searchRaw : (searchRaw.items || []);
const baseline = exists('data/public-content-baseline.json') ? JSON.parse(read('data/public-content-baseline.json')) : { pages: [] };

for (const routeFile of fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })) {
  if (!routeFile.isDirectory() || routeFile.name.startsWith('_')) continue;
  const slug = routeFile.name;
  const routeRel = `karty/${slug}/route.json`;
  const htmlRel = `karty/${slug}/index.html`;
  if (!exists(routeRel)) continue;
  routeCount += 1;
  const route = JSON.parse(read(routeRel));
  const publication = route.publication || {};
  if (publication.status === 'draft') {
    if (exists(htmlRel)) fail('draft-map-html-published', `${htmlRel}: draft route must not have a built HTML page`);
    else withheld.push(slug);
    continue;
  }
  if (!exists(htmlRel)) {
    fail('map-html-missing', `${htmlRel}: route data exists but its HTML is missing`);
    continue;
  }
  checkedCount += 1;
  const html = read(htmlRel);
  const isHoldingCopy = /Эта карта временно снята с публичного просмотра|временно снята с публикации|визуальн(?:ом|ый) аудит/i.test(html);
  const status = publication.status || (isHoldingCopy ? 'temporary-placeholder' : 'ready');

  if (isHoldingCopy && status !== 'temporary-placeholder') {
    fail('holding-status-missing', `${routeRel}: holding copy requires publication.status="temporary-placeholder"`);
  }

  if (status === 'temporary-placeholder') {
    if (!/\bnoindex\b/i.test(metaRobots(html))) fail('placeholder-indexable', `${htmlRel}: robots must include noindex`);
    if (/data-pagefind-body/i.test(html)) fail('placeholder-pagefind-body', `${htmlRel}: must not expose data-pagefind-body`);
    if (!/data-pagefind-ignore/i.test(html)) fail('placeholder-pagefind-ignore-missing', `${htmlRel}: expected data-pagefind-ignore`);
    if (sitemap.includes(absUrl(slug))) fail('placeholder-in-sitemap', absUrl(slug));
    if (llms.includes(absUrl(slug)) || llms.includes(routeUrl(slug))) fail('placeholder-in-llms', routeUrl(slug));
    if (searchItems.some((item) => item && item.url === routeUrl(slug))) fail('placeholder-in-search-manifest', routeUrl(slug));
    if ((baseline.pages || []).some((page) => page && (page.url === absUrl(slug) || page.file === htmlRel))) fail('placeholder-in-baseline', routeUrl(slug));
    for (const [key, expected] of Object.entries({ indexable: false, sitemap: false, llms: false, pagefind: false })) {
      if (publication[key] !== expected) fail('placeholder-flag-drift', `${routeRel}: publication.${key} must be ${expected}`);
    }
  } else if (status === 'ready') {
    if (/\bnoindex\b/i.test(metaRobots(html))) fail('ready-map-noindex', `${htmlRel}: ready map must be indexable`);
    if (!sitemap.includes(absUrl(slug))) fail('ready-map-missing-sitemap', absUrl(slug));
  }
}

if (checkedCount === 0) fail('empty-map-coverage', 'No map HTML inspected in selected tree');
console.log('\nGB MAP PUBLICATION STATUS AUDIT');
console.log(`routes=${routeCount} checked=${checkedCount} withheld=${withheld.length}${withheld.length ? ' (' + withheld.join(', ') + ')' : ''}`);
if (issues.length) {
  const by = issues.reduce((a, i) => (a[i.kind] = (a[i.kind] || 0) + 1, a), {});
  console.log(`❌ ${issues.length} issue(s)`, by);
  issues.forEach((i) => console.log(`- ${i.kind}: ${i.detail}`));
  process.exit(1);
}
console.log('✅ Map publication statuses are consistent');
