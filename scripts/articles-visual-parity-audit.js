#!/usr/bin/env node
/*
 * Guard /articles/ native Astro catalog contract.
 *
 * The exhaustive library is derived from existing publication authorities:
 * data/search-manifest.json owns reader-facing metadata (including covers) and
 * migration/page-ownership.json owns current production disposition. The old
 * hand-maintained ArticlesPublicationsSection must not return as a second
 * catalog authority.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('node:child_process');
const { repositoryStaticAssetPath } = require('./lib/static-public-asset');
const ROOT = path.join(__dirname, '..');
const REQUIRE_DIST = process.argv.includes('--require-dist');
const problems = [];
function read(rel){ return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function readJson(rel){ return JSON.parse(read(rel)); }
function exists(rel){ return fs.existsSync(path.join(ROOT, rel)); }
function ok(msg){ console.log('✅ ' + msg); }
function bad(msg){ problems.push(msg); console.log('❌ ' + msg); }
function must(haystack, needle, label){ haystack.includes(needle) ? ok(label || needle) : bad(`missing: ${label || needle}`); }
function mustNot(haystack, needle, label){ !haystack.includes(needle) ? ok(`no ${label || needle}`) : bad(`forbidden present: ${label || needle}`); }
function mustExist(rel, label){ exists(rel) ? ok(label || rel) : bad(`missing file: ${label || rel}`); }
function mustNotExist(rel, label){ !exists(rel) ? ok(`absent: ${label || rel}`) : bad(`forbidden file/dir present: ${label || rel}`); }
function publicRoute(url){
  const route = String(url || '').split(/[?#]/, 1)[0] || '/';
  return route === '/' ? '/' : `${route.replace(/^\/+|\/+$/g, '')}/`.replace(/^/, '/');
}

const legacy = read('articles/index.html');
const page = read('src/pages/articles/index.astro');
const chrome = read('src/components/articles/ArticlesPageChrome.astro');
const main = read('src/components/articles/ArticlesMain.astro');
const footer = read('src/components/articles/ArticlesPageFooter.astro');
const library = read('src/components/articles/ArticlesLibrarySection.astro');
const publicationAdmission = read('src/lib/editorial-update-admission.mjs');
const refutations = read('src/components/articles/ArticlesRefutationsSection.astro');
const hero = read('src/components/articles/ArticlesHeroSection.astro');
const endBlock = read('src/components/articles/ArticlesArticleEndBlock.astro');
const siteSectionsMenu = read('src/components/article-pilots/_shared/SiteSectionsMenu.astro');
const searchManifest = readJson('data/search-manifest.json');
const pageOwnership = readJson('migration/page-ownership.json');

for (const marker of ['articles-index-page', 'home-v20', 'h-hero-title', 'h-article-card', 'h-article-list']) {
  must(legacy, marker, `legacy /articles/ marker: ${marker}`);
}

for (const [rel, label] of [
  ['src/components/articles/ArticlesPageChrome.astro', 'ArticlesPageChrome.astro'],
  ['src/components/articles/ArticlesMain.astro', 'ArticlesMain.astro'],
  ['src/components/articles/ArticlesPageFooter.astro', 'ArticlesPageFooter.astro'],
  ['src/components/articles/ArticlesHeroSection.astro', 'ArticlesHeroSection.astro'],
  ['src/components/articles/ArticlesLibrarySection.astro', 'ArticlesLibrarySection.astro'],
  ['src/components/articles/ArticlesRefutationsSection.astro', 'ArticlesRefutationsSection.astro'],
  ['src/components/articles/ArticlesArticleEndBlock.astro', 'ArticlesArticleEndBlock.astro'],
  ['src/components/article-pilots/_shared/SiteSectionsMenu.astro', 'canonical SiteSectionsMenu.astro'],
]) mustExist(rel, label);

mustNotExist('src/components/articles/ArticlesPublicationsSection.astro', 'retired hand-authored ArticlesPublicationsSection');
mustNotExist('src/components/articles/_legacy', 'src/components/articles/_legacy deleted');

for (const comp of ['ArticlesPageChrome', 'ArticlesMain', 'ArticlesPageFooter']) {
  must(page, comp, `page uses ${comp}`);
}

must(page, '<!DOCTYPE html>', 'Astro /articles/ emits full document doctype');
must(chrome, '<head>', 'ArticlesPageChrome owns <head>');
must(chrome, '<body class="articles-index-page">', 'ArticlesPageChrome owns body class');
must(chrome, 'CollectionPage', 'ArticlesPageChrome preserves JSON-LD CollectionPage');
must(chrome, 'SITE_CONFIG', 'ArticlesPageChrome preserves SITE_CONFIG');
mustNot(page, 'JournalEditorialShell', 'NEWS shell on the catalog route');
must(chrome, '<ArticlesMasthead />', 'Catalog owns its one library/site masthead');
must(chrome, 'class="articles-edition"', 'Catalog uses an independent presentation wrapper');
must(chrome, '<JournalFontPreloads catalogOpening />', 'Catalog reuses the selected font hint owner with its cold opening opt-in');
must(main, '<main id="main-content" tabindex="-1">', 'ArticlesMain preserves native-focus semantic main');
mustNot(main, '<SiteSectionsMenu', 'competing legacy menu beside selected masthead');
must(chrome, "mobileChromeFor('/articles/')", 'Catalog preserves mobile registry authority');
must(siteSectionsMenu, "class:list={['h-mobile-nav'", 'canonical shared menu preserves h-mobile-nav visual class');
must(siteSectionsMenu, 'id="hMobileNav"', 'canonical shared menu preserves hMobileNav surface identity');
must(siteSectionsMenu, 'data-gb-site-menu-runtime="canonical"', 'canonical shared menu declares single runtime ownership');
must(siteSectionsMenu, '<SiteSectionsMenuRuntime />', 'canonical shared menu mounts lifecycle runtime');
must(siteSectionsMenu, 'data-gb-site-menu-nojs', 'canonical shared menu preserves no-JS navigation fallback');
must(main, 'home-v20', 'ArticlesMain preserves premium home-v20 wrapper');
for (const comp of ['ArticlesHeroSection','ArticlesLibrarySection','ArticlesRefutationsSection','ArticlesArticleEndBlock']) {
  must(main, comp, `ArticlesMain uses ${comp}`);
}
mustNot(main, 'ArticlesPublicationsSection', 'retired hand-authored publications owner');
mustNot(main, '../../../data/series.json', 'second catalog projection through series.json');
must(footer, 'gb-accuracy-block', 'ArticlesPageFooter preserves feedback block');
must(footer, 'href="#main-content"', 'ArticlesPageFooter preserves a no-JS native return to top');
mustNot(footer, 'js/site.js', 'retired legacy catalog interaction owner');
must(footer, "src={assetUrl('js/sw-register.js')} defer is:inline", 'ArticlesPageFooter preserves registry-owned deferred SW registration');

for (const [content, marker, label] of [
  [hero, 'h-hero-title', 'ArticlesHeroSection marker: h-hero-title'],
  [library, "../../../data/search-manifest.json", 'ArticlesLibrarySection uses canonical reader metadata'],
  [library, "../../../migration/page-ownership.json", 'ArticlesLibrarySection uses route publication authority'],
  [library, "item.type === 'article'", 'ArticlesLibrarySection derives article membership'],
  [library, "item.type === 'series'", 'ArticlesLibrarySection derives series membership'],
  [library, "isPublishedRoute(item, owner)", 'ArticlesLibrarySection delegates current-production and HOLD admission'],
  [library, 'data-catalog-source="search-manifest+page-ownership"', 'ArticlesLibrarySection records projection authority'],
  [library, 'id="publikacii"', 'ArticlesLibrarySection preserves publications anchor'],
  [library, 'data-catalog-route={item.url}', 'ArticlesLibrarySection renders canonical article routes'],
  [library, 'data-catalog-series={item.url}', 'ArticlesLibrarySection renders canonical series routes'],
  [refutations, 'class="h-article-thumb"', 'Curated recommendation retains its own picture shell'],
  [refutations, '<picture>', 'Curated recommendation retains source-owned modern media'],
  [refutations, 'searchManifest.items', 'Curated repeat also requires manifest publication membership'],
  [library, 'h-article-list--grid', 'ArticlesLibrarySection preserves premium grid classes'],
  [library, 'author?: string;', 'ArticlesLibrarySection consumes structured author authority'],
  [library, 'translator?: string;', 'ArticlesLibrarySection keeps translator authority distinct'],
  [library, "kind: 'author-editor' | 'editor' | 'author' | 'translator' | 'site'", 'ArticlesLibrarySection declares bounded attribution states'],
  [library, 'author === editor && !translator', 'ArticlesLibrarySection recognizes owner-approved author-editor identity'],
  [library, 'Автор-редактор: ${author}', 'ArticlesLibrarySection emits owner-approved original-material label'],
  [library, 'Автор: Автор, не редактор', 'ArticlesLibrarySection build-time fixture protects author-only attribution'],
  [library, 'Ред.: Фёдор Милованов', 'ArticlesLibrarySection build-time fixture preserves translation/editor catalog label'],
  [library, 'data-catalog-role={catalogAttribution(item).kind}', 'ArticlesLibrarySection exposes rendered attribution role for browser evidence'],
  [refutations, 'id="razbor"', 'ArticlesRefutationsSection marker: refutations section'],
  [refutations, 'историческая подмена', 'ArticlesRefutationsSection marker: kod-da-vinchi copy'],
  [endBlock, 'Soli Deo Gloria', 'ArticlesArticleEndBlock marker: SDG'],
]) must(content, marker, label);

// Owner7009140446: the exhaustive index is text-first, not90 OG downloads.
// The semantic SSR contract below additionally locates every image in its owner.
for (const tag of ['<img', '<picture', '<source']) mustNot(library, tag, 'OG media in exhaustive index: ' + tag);
must(library, "import { hasExplicitUpdateDate, isPublishedRoute } from '../../lib/editorial-update-admission.mjs';", 'ArticlesLibrarySection imports the shared admission authority');
must(publicationAdmission, "owner?.status === 'production-dist' && !held(owner) && !held(item)", 'Shared admission filters current production routes and vetoes HOLD');
must(publicationAdmission, "'PUBLICATION_HOLD'", 'Shared admission explicitly rejects publication HOLD');
must(refutations, '!held(entry)', 'Curated repeat preserves explicit HOLD veto');
mustNot(library, "item.editor ? `Редактор: ${item.editor}` : 'Господь Бог — Сила Моя'", 'retired editor-only attribution fallback');
mustNot(library, 'editor = author', 'catalog must never synthesize editor from author');
mustNot(library, 'editor: author', 'catalog must never copy author into editor authority');

for (const content of [page, chrome, main, footer, library, refutations, hero, endBlock]) {
  for (const marker of [
    'loadLegacyFullDocument',
    '?raw',
    '_legacy/',
    'import BaseLayout',
    '<BaseLayout',
    'astro-card-grid',
    'astro-shell',
    'Fragment set:html',
  ]) {
    mustNot(content, marker, `forbidden native articles marker: ${marker}`);
  }
}

const productionRoutes = pageOwnership.routes || {};
const held = (record) => ['status', 'publicationStatus', 'publicationGate'].some((key) => record?.[key] === 'PUBLICATION_HOLD');
const projected = (searchManifest.items || []).filter((item) => {
  if (!['article', 'series'].includes(item.type)) return false;
  const owner = productionRoutes[publicRoute(item.url)];
  return owner?.status === 'production-dist' && !held(item) && !held(owner);
});
const projectedUrls = projected.map((item) => String(item.url || ''));
if (new Set(projectedUrls).size === projectedUrls.length) ok(`derived catalog routes are unique: ${projectedUrls.length}`);
else bad('derived catalog would render duplicate article/series URLs');

for (const item of projected) {
  const label = item.id || item.url || '<unknown>';
  const rel = repositoryStaticAssetPath(ROOT, item.image);
  if (!rel) {
    bad(`${label}: published catalog image has no repository static-asset authority: ${item.image || '(missing)'}`);
    continue;
  }
  ok(`${label}: catalog image authority resolves: ${rel}`);
}
if (projected.length) ok(`derived catalog media coverage checked for ${projected.length} published article/series item(s)`);
else bad('derived catalog projection has no published article/series items');

if (REQUIRE_DIST) {
  if (!exists('dist/articles/index.html')) {
    bad('dist /articles/ missing; run production-like build before --require-dist audit');
  } else {
    const dist = read('dist/articles/index.html');
    for (const marker of ['articles-index-page', 'home-v20', 'h-hero-title', 'articles-entry', 'h-article-thumb', 'gb-accuracy-block', 'data-catalog-role=', 'ae-masthead', 'articles-edition', 'mobileChromePage', 'data-articles-theme']) {
      must(dist, marker, `dist /articles/ marker: ${marker}`);
    }
    mustNot(dist, 'astro-card-grid', 'dist /articles/ generic regression marker absent');
    for (const marker of ['je-masthead', 'journal-edition--articles', 'data-journal-theme']) mustNot(dist, marker, 'NEWS ownership marker in catalog output: ' + marker);
    const renderedCatalogUrls = [...dist.matchAll(/data-catalog-(?:route|series)=["']([^"']+)["']/g)].map((match) => match[1]);
    const renderedCatalogUnique = [...new Set(renderedCatalogUrls)].sort();
    const projectedUnique = [...new Set(projectedUrls)].sort();
    if (renderedCatalogUrls.length !== renderedCatalogUnique.length) {
      bad(`dist catalog contains duplicate rendered routes: ${renderedCatalogUrls.length} entries / ${renderedCatalogUnique.length} unique`);
    } else if (JSON.stringify(renderedCatalogUnique) !== JSON.stringify(projectedUnique)) {
      bad(`dist catalog route set differs from projected authority: rendered=${renderedCatalogUnique.length}, projected=${projectedUnique.length}`);
    } else {
      ok(`dist catalog route set exactly matches projected authority: ${renderedCatalogUnique.length}/${projectedUnique.length}`);
    }
    const renderedThumbs = (dist.match(/class=["'][^"']*\bh-article-thumb\b[^"']*["']/g) || []).length;
    const curatedPictures = projected.some((item) => item.type === 'article' && item.url === '/articles/kod-da-vinchi/') ? 1 : 0;
    if (renderedThumbs === curatedPictures) ok(`dist image budget: ${renderedThumbs} curated picture / ${renderedCatalogUrls.length} text-first published entries`);
    else bad(`dist picture budget changed: ${renderedThumbs} shells; expected ${curatedPictures} curated-only`);
  }
} else {
  console.log('ℹ️ dist /articles/ assertions skipped in source mode; use --require-dist after production-like build');
}

// Owner-approved presentation migration strengthens the existing gate: parse
// the no-JS output and fail on competing owners, text/roles/membership or SEO.
const editorial = spawnSync(process.execPath, ['scripts/articles-editorial-contract.mjs', '--functional-check', ...(REQUIRE_DIST ? [] : ['--source-only'])], { cwd: ROOT, encoding: 'utf8' });
if (editorial.status === 0) ok('selected edition source / SSR ownership contract passed');
else bad(`selected edition contract failed: ${editorial.stderr || editorial.stdout || editorial.error}`);

console.log('\nARTICLES VISUAL PARITY AUDIT');
if (problems.length) { console.log(`❌ ${problems.length} problem(s).`); process.exit(1); }
ok('/articles/ is native Astro, authority-derived, role-aware and text-first; original cover authorities preserved');
