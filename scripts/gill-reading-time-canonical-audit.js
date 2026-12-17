#!/usr/bin/env node
/*
 * Gill reading-time canonical audit.
 *
 * Canonical source: src/content/articles/dzhon-gill-*.mdx frontmatter.
 * Ensures production-authoritative HTML, native components, data/series.json,
 * search manifest and links graph do not keep stale series reading-time values.
 * Reference-only legacy mirrors are deliberately not promoted into a blocking
 * publication oracle.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const {
  legacyIsAuthoritative,
  loadRouteProfile,
} = require('./lib/legacy-source-authority');

const ROOT = path.join(__dirname, '..');
const GILL_ORDER = [
  'dzhon-gill-istoricheskiy-kontekst',
  'dzhon-gill-chast-1-chelovek',
  'dzhon-gill-chast-2-uchenyi',
  'dzhon-gill-chast-3-nasledie',
  'dzhon-gill-chast-4-ekzeget',
  'dzhon-gill-spravochnik',
];
const problems = [];
function ok(msg) { console.log(`✅ ${msg}`); }
function bad(msg) { problems.push(msg); console.log(`❌ ${msg}`); }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function readJson(rel) { return JSON.parse(read(rel)); }
function mdxReadingTime(slug) {
  const src = read(`src/content/articles/${slug}.mdx`);
  const m = src.match(/^readingTime:\s*(\d+)\s*$/m);
  if (!m) bad(`${slug}: missing readingTime in MDX frontmatter`);
  return m ? Number(m[1]) : NaN;
}
function filesUnder(rel, exts) {
  const root = path.join(ROOT, rel);
  const out = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (exts.some((ext) => full.endsWith(ext))) out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
    }
  }
  walk(root);
  return out;
}
function routeForSlug(slug) {
  return `/articles/${slug}/`;
}
function authoritativeLegacyRel(slug) {
  const route = routeForSlug(slug);
  const { profile } = loadRouteProfile(route);
  return legacyIsAuthoritative(profile) ? `articles/${slug}/index.html` : null;
}

console.log('GILL READING-TIME CANONICAL AUDIT');
const canonical = Object.fromEntries(GILL_ORDER.map((slug) => [slug, mdxReadingTime(slug)]));
const total = Object.values(canonical).reduce((a, b) => a + b, 0);
ok(`MDX canonical total: ${total} (generated from MDX frontmatter, no longer hardcoded 149)`); const CANONICAL_TOTAL = total;

const series = readJson('data/series.json')['dzhon-gill'];
if (!series) bad('data/series.json missing dzhon-gill series');
else {
  for (const part of series.parts || []) {
    const expected = canonical[part.slug];
    if (part.readingTime === expected) ok(`series ${part.slug}: ${expected}`);
    else bad(`series ${part.slug}: expected ${expected}, got ${part.readingTime}`);
  }
  const seriesTotal = (series.parts || []).reduce((sum, p) => sum + Number(p.readingTime || 0), 0);
  if (seriesTotal === total) ok(`series total: ${seriesTotal}`);
  else bad(`series total expected ${total}, got ${seriesTotal}`);
}

const search = readJson('data/search-manifest.json');
const searchItems = new Map((search.items || []).map((item) => [item.id, item]));
const seriesItem = searchItems.get('dzhon-gill-seriya');
if (seriesItem?.readTime === total) ok(`search series total: ${total}`);
else bad(`search series total expected ${total}, got ${seriesItem?.readTime}`);
for (const slug of GILL_ORDER) {
  const item = searchItems.get(slug);
  if (!item) bad(`search missing ${slug}`);
  else {
    if (item.readTime === canonical[slug]) ok(`search ${slug}: ${canonical[slug]}`);
    else bad(`search ${slug}: expected ${canonical[slug]}, got ${item.readTime}`);
    if ('readingTime' in item) bad(`search ${slug}: duplicate readingTime alias present`);
  }
}

const graph = readJson('data/links-graph.json');
for (const node of graph.nodes || []) {
  if (canonical[node.id] != null) {
    if (node.readingTime === canonical[node.id]) ok(`links-graph ${node.id}: ${canonical[node.id]}`);
    else bad(`links-graph ${node.id}: expected ${canonical[node.id]}, got ${node.readingTime}`);
  }
}

const authoritativeLegacyFiles = GILL_ORDER
  .map(authoritativeLegacyRel)
  .filter(Boolean);
const scanFiles = [
  ...authoritativeLegacyFiles,
  ...filesUnder('src/components/article-pilots/gill-context', ['.astro', '.html']),
  ...filesUnder('src/components/article-pilots/gill-spravochnik', ['.astro', '.html']),
  'index.html',
  'src/components/home/_legacy/main.html',
  'src/components/home/_legacy/publications.html',
  'src/components/articles/ArticlesLibrarySection.astro',
  'data/series.json',
  'data/search-manifest.json',
  'data/links-graph.json',
];
// The guide's three hand-owned reader surfaces must agree with the MDX value.
const guideSlug = 'dzhon-gill-spravochnik';
const guideSurfaces = [
  ['src/components/article-pilots/gill-spravochnik/GillSpravochnikHeaderHero.astro', /⏱\s*(\d+)\s*мин/],
  ['src/components/article-pilots/gill-spravochnik/GillSpravochnikPageHead.astro', /readingTime:\s*(\d+)\s*,/],
  ['src/components/article-pilots/gill-part3/GillPart3ArticleBody.astro', /Дальше по серии · 6 из 6 · ~(\d+) мин/],
];
for (const [rel, pattern] of guideSurfaces) {
  const match = read(rel).match(pattern);
  if (match && Number(match[1]) === canonical[guideSlug]) ok(`${rel}: guide reading time matches MDX`);
  else bad(`${rel}: expected guide reading time ${canonical[guideSlug]}, got ${match?.[1] ?? 'missing'}`);
}

const staleLiterals = [
  '133 мин серии',
  'data-gbs2-total-min="133"',
  'II · 28 мин',
  'III · 34 мин',
  'IV · 47 мин',
  '~28 мин',
  '~34 мин',
  '~47 мин',
  '≈ 28 минут чтения',
  '≈ 34 минуты чтения',
  '≈ 47 минут чтения',
  'Кеттеринг → Лондон · 21 мин',
  'Кеттеринг → Лондон · 28 мин',
  'Экзегеза и Троица · 8 мин',
  'Экзегеза и Троица · 34 мин',
  'Сперджен и кафедра · 16 мин',
  'Сперджен и кафедра · 47 мин',
  'Спердген',
];
for (const rel of [...new Set(scanFiles)]) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) continue;
  const txt = fs.readFileSync(abs, 'utf8');
  for (const stale of staleLiterals) {
    if (txt.includes(stale)) bad(`${rel}: stale Gill literal '${stale}'`);
  }
}

for (const slug of GILL_ORDER) {
  const route = routeForSlug(slug);
  const { profile } = loadRouteProfile(route);
  const rel = `articles/${slug}/index.html`;
  const expected = canonical[slug];
  if (!legacyIsAuthoritative(profile)) {
    ok(`${rel}: legacyStatus=${profile?.legacyStatus || 'unknown'}; canonical ${expected} мин enforced through native/data sources`);
    continue;
  }
  const txt = read(rel);
  if (new RegExp(`\\b${expected}\\s*мин`).test(txt)) ok(`${rel}: contains canonical ${expected} мин`);
  else bad(`${rel}: missing canonical ${expected} мин`);
}

// /articles/ no longer owns Gill minutes by hand. Its exhaustive projection
// must consume the already-validated search manifest and page-ownership
// publication boundary instead of recreating per-card bindings.
const catalogMain = read('src/components/articles/ArticlesMain.astro');
const catalogLibrary = read('src/components/articles/ArticlesLibrarySection.astro');
const publicationAdmission = read('src/lib/editorial-update-admission.mjs');
const retiredCatalogRel = 'src/components/articles/ArticlesPublicationsSection.astro';
if (catalogMain.includes("import ArticlesLibrarySection from './ArticlesLibrarySection.astro';")
    && catalogMain.includes('<ArticlesLibrarySection />')) {
  ok('articles catalog mounts the derived library owner');
} else {
  bad('articles catalog does not mount the derived library owner');
}
if (!fs.existsSync(path.join(ROOT, retiredCatalogRel))) ok('hand-authored ArticlesPublicationsSection is retired');
else bad('hand-authored ArticlesPublicationsSection returned as a second metadata owner');
if (catalogLibrary.includes("import searchManifest from '../../../data/search-manifest.json';")
    && catalogLibrary.includes("import pageOwnership from '../../../migration/page-ownership.json';")
    && catalogLibrary.includes('data-catalog-source="search-manifest+page-ownership"')
    && catalogLibrary.includes("item.type === 'article' && routeIsPublished(item)")
    && catalogLibrary.includes("item.type === 'series' && routeIsPublished(item)")
    && catalogLibrary.includes("const owner = productionRoutes[String(item.url || '').split('#')[0]];")
    && catalogLibrary.includes("return isPublishedRoute(item, owner);")
    && catalogLibrary.includes("import { hasExplicitUpdateDate, isPublishedRoute } from '../../lib/editorial-update-admission.mjs';")
    && publicationAdmission.includes("return owner?.status === 'production-dist' && !held(owner) && !held(item);")
    && publicationAdmission.includes("'PUBLICATION_HOLD'")
    && catalogLibrary.includes("const manifestItems = searchManifest.items as CatalogItem[];")
    && catalogLibrary.includes("const productionRoutes = pageOwnership.routes as Record<string, PublicationRecord>;")) {
  ok('articles catalog derives membership/readTime from current publication authorities');
} else {
  bad('articles catalog derived-authority contract is incomplete');
}
if (/\b(?:16|8)\s*мин\b/.test(catalogLibrary)) bad('derived articles catalog contains stale hand-authored Gill 16/8 minute literal');
else ok('derived articles catalog has no stale Gill 16/8 minute literals');

if (problems.length) {
  console.log(`\n❌ Gill reading-time canonical audit failed: ${problems.length} issue(s)`);
  process.exit(1);
}
console.log('\n✅ Gill reading-time canonical audit passed');
