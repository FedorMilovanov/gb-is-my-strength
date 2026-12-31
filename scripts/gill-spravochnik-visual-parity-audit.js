#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const {
  legacyIsAuthoritative,
  loadRouteProfile,
  resolveDeclaredLegacyReference,
} = require('./lib/legacy-source-authority');

const ROOT = path.join(__dirname, '..');
const ROUTE = '/articles/dzhon-gill-spravochnik/';
const LEGACY_REL = 'articles/dzhon-gill-spravochnik/index.html';
const PAGE_REL = 'src/pages/articles/dzhon-gill-spravochnik/index.astro';
const BASE_REL = 'src/components/article-pilots/gill-spravochnik';
const SHARED_CHROME_REL = 'src/components/article-pilots/_shared/series/SeriesReaderChrome.astro';
const REQUIRED = {
  pageHead: `${BASE_REL}/GillSpravochnikPageHead.astro`,
  pageChrome: `${BASE_REL}/GillSpravochnikPageChrome.astro`,
  shell: `${BASE_REL}/GillSpravochnikMainShell.astro`,
  header: `${BASE_REL}/GillSpravochnikHeaderHero.astro`,
  body: `${BASE_REL}/GillSpravochnikArticleBody.astro`,
  post: `${BASE_REL}/GillSpravochnikPostArticle.astro`,
};
const SECTION_COMPONENTS = [
  'GillSpravochnikSectionSummary.astro',
  'GillSpravochnikSectionPrdl.astro',
  'GillSpravochnikSectionTimeline.astro',
  'GillSpravochnikSectionWorks.astro',
  'GillSpravochnikSectionBodyStructure.astro',
  'GillSpravochnikSectionNetwork.astro',
  'GillSpravochnikSectionDisputes.astro',
  'GillSpravochnikSectionTerms.astro',
  'GillSpravochnikSectionLinks.astro',
  'GillSpravochnikSectionSources.astro',
  'GillSpravochnikSectionQuizTail.astro',
];
const FORBIDDEN = ['loadLegacyFullDocument', 'headHtml', 'bodyHtml', 'bodyAttributes', '?raw', 'set:html', '_legacy'];
const REQUIRE_DIST = process.argv.includes('--require-dist');
const DIST_REL = 'dist/articles/dzhon-gill-spravochnik/index.html';
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const problems = [];

function ok(msg) { console.log(`✅ ${msg}`); }
function bad(msg) { problems.push(msg); console.log(`❌ ${msg}`); }
function abs(rel) { return path.join(ROOT, rel); }
function read(rel) { return fs.readFileSync(abs(rel), 'utf8'); }
function exists(rel) { return fs.existsSync(abs(rel)); }
function mustExist(label, rel) { exists(rel) ? ok(`${label}: ${rel}`) : bad(`${label} missing: ${rel}`); }
function mustNotExist(label, rel) { !exists(rel) ? ok(`${label}: ${rel} absent`) : bad(`${label}: ${rel} must be absent`); }
function mustContain(label, text, needle) { String(text).includes(needle) ? ok(`${label}: contains ${needle}`) : bad(`${label}: missing ${needle}`); }
function mustNotContain(label, text, needle) { !String(text).includes(needle) ? ok(`${label}: no ${needle}`) : bad(`${label}: forbidden ${needle}`); }
function readResolvedLegacy(profile, options = {}) {
  const reference = resolveDeclaredLegacyReference(profile, {
    route: ROUTE,
    mustExist: options.mustExist !== false,
    resolveReferenceForRoute: options.resolveReferenceForRoute,
  });
  if (!reference) throw new Error(`${ROUTE}: declared legacy reference unexpectedly resolved as absent`);
  const readFile = typeof options.readFile === 'function'
    ? options.readFile
    : (file) => fs.readFileSync(file, 'utf8');
  return { reference, html: readFile(reference.absolutePath) };
}
function assertReferenceStorageContract() {
  const storagePath = `migration/legacy-reference/${LEGACY_REL}`;
  const absolutePath = `/synthetic-repo/${storagePath}`;
  const profile = { route: ROUTE, legacyStatus: 'reference-only', legacyPath: LEGACY_REL };
  let observedReadPath = '';
  const resolver = (route) => ({
    route,
    logicalPath: LEGACY_REL,
    repositoryPath: storagePath,
    absolutePath,
    exists: true,
  });
  const resolved = readResolvedLegacy(profile, {
    resolveReferenceForRoute: resolver,
    readFile(file) {
      observedReadPath = file;
      return '<body>resolver-backed-reference</body>';
    },
  });
  if (resolved.reference.repositoryPath !== storagePath || observedReadPath !== absolutePath) {
    throw new Error('Gill spravochnik reference contract: consumer did not read the resolver-selected physical storage path');
  }
  if (resolved.html !== '<body>resolver-backed-reference</body>') {
    throw new Error('Gill spravochnik reference contract: resolver-backed bytes were not consumed');
  }

  let identityFailure = null;
  try {
    readResolvedLegacy(
      { ...profile, legacyPath: 'articles/wrong-spravochnik/index.html' },
      { resolveReferenceForRoute: resolver, readFile: () => '' }
    );
  } catch (error) {
    identityFailure = error;
  }
  if (!identityFailure || !/identity mismatch/.test(String(identityFailure.message))) {
    throw new Error('Gill spravochnik reference contract: profile/ledger identity mismatch did not fail closed');
  }
  ok('Gill spravochnik reference storage contract: resolved physical path + identity fail-closed');
}
function stripTags(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function bodyInner(html) { return String(html || '').match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || ''; }
function articleInner(html) {
  return String(html || '').match(/<article\b[^>]*class=["'][^"']*\barticle-body\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/i)?.[1] || '';
}
function stripFrontmatter(source) { return String(source || '').replace(/^---[\s\S]*?---\s*/, ''); }
function normalize(html) {
  return String(html || '')
    .replace(/\s+is:inline(?=\s|>)/g, '')
    .replace(/\s+data-pagefind-body(?=\s|>)/g, '')
    .replace(/viewBox=/g, 'viewbox=')
    .replace(/>\s+</g, '><')
    .replace(/\s+/g, ' ')
    .trim();
}
function wordCount(html) { return (stripTags(html).match(/[A-Za-zА-Яа-яЁё0-9]{2,}/g) || []).length; }
function h2Count(html) { return (String(html || '').match(/<h2\b/gi) || []).length; }
function hasScriptSource(html, fileName) {
  const escaped = String(fileName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<script\\b[^>]*\\bsrc=["'][^"']*(?:^|/)${escaped}(?:[?#][^"']*)?["'][^>]*>`, 'i').test(String(html || ''));
}
function escapeRegExp(value) { return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function findElementRangeByClass(html, className) {
  const openRe = /<([a-zA-Z][\w:-]*)\b[^>]*\bclass\s*=\s*(["'])([^"']*)\2[^>]*>/gi;
  let match;
  while ((match = openRe.exec(html))) {
    if (!match[3].trim().split(/\s+/).includes(className)) continue;
    const start = match.index;
    const openEnd = start + match[0].length;
    const tag = match[1].toLowerCase();
    if (VOID_TAGS.has(tag) || /\/\s*>$/.test(match[0])) return { start, end: openEnd };
    const tagRe = new RegExp(`<\/?${escapeRegExp(tag)}\\b[^>]*>`, 'gi');
    tagRe.lastIndex = openEnd;
    let depth = 1;
    let token;
    while ((token = tagRe.exec(html))) {
      if (/^<\//.test(token[0])) depth -= 1;
      else if (!/\/\s*>$/.test(token[0]) && !VOID_TAGS.has(tag)) depth += 1;
      if (depth === 0) return { start, end: tagRe.lastIndex };
    }
    throw new Error(`Unbalanced <${tag}> for .${className}`);
  }
  return null;
}
function removeElementsByClass(html, className) {
  let output = String(html || '');
  while (true) {
    const range = findElementRangeByClass(output, className);
    if (!range) return output;
    output = `${output.slice(0, range.start)}${output.slice(range.end)}`;
  }
}

console.log('GILL SPRAVOCHNIK STRICT-NATIVE AUDIT');
assertReferenceStorageContract();
mustExist('Astro route', PAGE_REL);
for (const [label, rel] of Object.entries(REQUIRED)) mustExist(label, rel);
mustNotExist('legacy spravochnik directory retired', `${BASE_REL}/_legacy`);
for (const component of SECTION_COMPONENTS) mustExist(`section component ${component}`, `${BASE_REL}/${component}`);

const { file: profileFile, profile } = loadRouteProfile(ROUTE);
let legacyReference = null;
let legacyHtml = '';
if (!profileFile || !profile) {
  bad(`route profile missing for ${ROUTE}`);
} else {
  const profileRel = path.relative(ROOT, profileFile).replace(/\\/g, '/');
  ok(`route profile: ${profileRel}`);
  profile.route === ROUTE ? ok('route profile path matches') : bad(`route profile path mismatch: ${profile.route}`);
  profile.renderSource === PAGE_REL ? ok('route profile render source matches native entry') : bad(`route profile render source mismatch: ${profile.renderSource}`);
  profile.legacyPath === LEGACY_REL ? ok('route profile legacy reference matches') : bad(`route profile legacy path mismatch: ${profile.legacyPath}`);
  profile.migrationMode === 'strict-native' ? ok('route profile is strict-native') : bad(`route profile migration mode is ${profile.migrationMode}`);
  try {
    const resolved = readResolvedLegacy(profile);
    legacyReference = resolved.reference;
    legacyHtml = resolved.html;
    ok(`legacy reference storage: ${legacyReference.repositoryPath}`);
  } catch (error) {
    bad(`legacy reference resolution failed: ${error.message}`);
  }
}

if (!problems.length) {
  const page = read(PAGE_REL);
  const pageHead = read(REQUIRED.pageHead);
  const pageChrome = read(REQUIRED.pageChrome);
  const sharedChrome = read(SHARED_CHROME_REL);
  const pageChromeContract = `${pageChrome}\n${sharedChrome}`;
  const shell = read(REQUIRED.shell);
  const header = read(REQUIRED.header);
  const body = read(REQUIRED.body);
  const post = read(REQUIRED.post);
  const legacyBody = articleInner(legacyHtml) || bodyInner(legacyHtml);
  const sectionHtml = SECTION_COMPONENTS.map((name) => read(`${BASE_REL}/${name}`)).join('');
  const article = `<article class="article-body" data-pagefind-body>${sectionHtml}</article>`;
  const main = `<main id="main-content">${header}${article}${post}</main>`;
  const reconstructed = stripFrontmatter(sharedChrome).replace('<slot />', main);
  const scopeText = [page, pageHead, pageChrome, sharedChrome, shell, header, body, post, ...SECTION_COMPONENTS.map((name) => read(`${BASE_REL}/${name}`))].join('\n');
  let distHtml = '';
  if (exists(DIST_REL)) {
    distHtml = read(DIST_REL);
    ok('dist page present for runtime parity');
  } else if (REQUIRE_DIST) bad(`dist page required but missing: ${DIST_REL}`);
  else console.log('ℹ️ dist not built — dist-level assertions skipped');

  for (const token of FORBIDDEN) mustNotContain('strict-native source scope', scopeText, token);

  // Intentional editorial map migration: verify native ownership, not a retired CSS marker.
  const atlasPath = 'src/components/article-pilots/gill-series/GillEditorialAtlas.astro';
  mustExist('shared editorial atlas', atlasPath);
  const atlasTail = read(BASE_REL + '/GillSpravochnikSectionQuizTail.astro');
  mustContain('tail imports canonical atlas', atlasTail, "import GillEditorialAtlas from '../gill-series/GillEditorialAtlas.astro';");
  const mounts = [...atlasTail.matchAll(/<GillEditorialAtlas\b[^>]*\/>/g)];
  if (mounts.length !== 1 || mounts[0][0] !== '<GillEditorialAtlas current="spravochnik" />') bad('exactly one route-correct native atlas mount required');
  else ok('route-correct native atlas mount');
  mustNotContain('tail excludes retired static map', atlasTail, 'class="gbs2-timeline"');
  if (exists(atlasPath)) {
    const atlas = read(atlasPath);
    for (const token of FORBIDDEN) mustNotContain('native atlas source scope', atlas, token);
    mustContain('atlas consumes canonical series', atlas, 'GILL_SERIES_ITEMS.map(');
    mustContain('atlas owns semantic section', atlas, '<section class="gill-atlas"');
    mustContain('atlas owns real links', atlas, 'href={item.href}');
    mustContain('atlas identifies current route', atlas, "aria-current={item.id === current ? 'page' : undefined}");
  }
  if (distHtml) {
    const distArticle = articleInner(distHtml);
    const sections = [...distArticle.matchAll(/<section\b[^>]*\bclass=["']gill-atlas["'][^>]*>[\s\S]*?<\/section>/g)];
    if (sections.length !== 1) bad('dist must render exactly one editorial atlas in article body');
    else {
      const map = sections[0][0];
      const links = [...map.matchAll(/<a\b[^>]*\bclass=["']atlas-node["'][^>]*>/g)].map(m => ({
        href: m[0].match(/\bhref=["']([^"']+)["']/)?.[1],
        current: /\baria-current=["']page["']/.test(m[0]),
      }));
      const expected = ['dzhon-gill-istoricheskiy-kontekst','dzhon-gill-chast-1-chelovek','dzhon-gill-chast-2-uchenyi','dzhon-gill-chast-4-ekzeget','dzhon-gill-chast-3-nasledie','dzhon-gill-spravochnik'].map(slug => '/articles/' + slug + '/');
      if (JSON.stringify(links.map(link => link.href)) !== JSON.stringify(expected)) bad('dist atlas links missing, duplicated or out of canonical order');
      else ok('dist atlas six ordered native links');
      if (links.filter(link => link.current).length !== 1 || !links.some(link => link.current && link.href === ROUTE)) bad('dist atlas current route mismatch');
      else ok('dist atlas current route');
    }
    mustNotContain('dist article excludes retired static map', distArticle, 'class="gbs2-timeline"');
  }

  mustContain('route imports native page head', page, 'GillSpravochnikPageHead');
  mustContain('route imports native page chrome', page, 'GillSpravochnikPageChrome');
  mustContain('route imports native main shell', page, 'GillSpravochnikMainShell');
  mustContain('route sets explicit body class', page, 'class="gbs-world"');
  if (page.includes('data-gbs2-done-min="141"') || page.includes('data-gbs2-done-min={pageData.readingProgressDoneMin}')) ok('route sets explicit done minutes'); else bad('route sets explicit done minutes missing');
  if (page.includes('data-gbs2-part-min="8"') || page.includes('data-gbs2-part-min={pageData.readingProgressPartMin}')) ok('route sets explicit part minutes'); else bad('route sets explicit part minutes missing');
  mustContain('page head has canonical', pageHead, 'rel="canonical"');
  mustContain('page head has SITE_CONFIG', pageHead, 'window.SITE_CONFIG');
  mustContain('page head has JSON-LD', pageHead, 'application/ld+json');
  mustContain('page head has Yandex', pageHead, 'mc.yandex.ru');
  mustContain('page chrome exposes slot', pageChromeContract, '<slot />');
  if (pageChromeContract.includes('toc-overlay') || pageChromeContract.includes('GillSeriesOverlay')) ok('page chrome has v16 toc popup'); else bad('page chrome has v16 toc popup missing');
  mustContain('page chrome keeps bookmark runtime', pageChromeContract, 'bookmark-engine.js');
  mustContain('page chrome keeps shared site utilities', pageChromeContract, 'site-utils.js');
  mustContain('page chrome keeps glossary runtime', pageChromeContract, 'glossary.js');
  mustContain('page chrome owns native reader runtime', pageChromeContract, 'ReaderActionsRuntime');
  hasScriptSource(pageChromeContract, 'site.js') ? bad('page chrome must not restore legacy site.js ownership') : ok('page chrome excludes legacy site.js ownership');

  if (distHtml) {
    mustContain('dist keeps v16 toc popup', distHtml, 'toc-overlay');
    mustContain('dist keeps bookmark runtime', distHtml, 'bookmark-engine.js');
    mustContain('dist keeps shared site utilities', distHtml, 'site-utils.js');
    mustContain('dist keeps glossary runtime', distHtml, 'glossary.js');
    hasScriptSource(distHtml, 'site.js') ? bad('dist must not restore legacy site.js ownership') : ok('dist excludes legacy site.js ownership');
    /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=/i.test(distHtml) ? ok('dist contains native module runtime') : bad('dist native module runtime missing');
    mustContain('dist has data-gill-v16 marker', distHtml, 'data-gill-v16');
    mustContain('dist has label series mark', distHtml, 'gb-series-mark--label');
    mustNotContain('dist does not contain forbidden Часть 1 из 5', distHtml, 'Часть 1 из 5');
    mustNotContain('dist does not contain forbidden Часть 0', distHtml, 'Часть 0');
  }

  /<main\s+id="main-content"(?:\s[^>]*)?>/.test(shell)
    ? ok('main shell renders main-content: <main id="main-content" …>')
    : bad('main shell renders main-content: missing <main id="main-content">');
  mustContain('main shell uses header', shell, 'GillSpravochnikHeaderHero');
  mustContain('main shell uses article body', shell, 'GillSpravochnikArticleBody');
  mustContain('main shell uses post article', shell, 'GillSpravochnikPostArticle');
  mustContain('body component owns article wrapper', body, '<article class="article-body" data-pagefind-body>');
  for (const component of SECTION_COMPONENTS) mustContain(`body imports ${component}`, body, component.replace(/\.astro$/, ''));
  for (const marker of ['class="gbs2-hero"', 'Джон Гилл: справочник', 'summary-card', 'id="sec-prdl"', 'id="sec-timeline"', 'id="sec-works"', 'id="sec-body-structure"', 'id="sec-network"', 'id="sec-disputes"', 'id="sec-terms"', 'id="sec-links"', 'id="sec-quiz"', 'gbs2-next', '<GillEditorialAtlas current="spravochnik" />', 'article-end-sdg-wrap']) mustContain('reconstructed body marker', reconstructed, marker);
  if (normalize(reconstructed) === normalize(legacyBody)) ok('reconstructed article matches legacy article after normalization');
  else console.log(`⚠ reconstructed article differs from legacy reference (legacyStatus=${profile.legacyStatus}; exact equality is non-blocking)`);

  const legacyWords = wordCount(legacyBody);
  const nativeWords = wordCount(reconstructed);
  if (legacyIsAuthoritative(profile)) {
    const drift = Math.abs(legacyWords - nativeWords);
    drift <= 200 ? ok(`authoritative legacy word-count within tolerance: legacy=${legacyWords}, reconstructed=${nativeWords}, drift=${drift}`) : bad(`authoritative legacy word-count drift: legacy=${legacyWords}, reconstructed=${nativeWords}`);
  } else if (profile.legacyStatus === 'reference-only') {
    nativeWords >= legacyWords ? ok(`reference-only legacy is a lower-bound safeguard: legacy=${legacyWords}, native=${nativeWords}`) : bad(`strict-native source regressed below reference-only snapshot: legacy=${legacyWords}, native=${nativeWords}`);
  } else bad(`unsupported non-authoritative legacy status: ${profile.legacyStatus || 'missing'}`);

  const legacyH2 = h2Count(legacyBody);
  if (distHtml) {
    const distArticle = articleInner(distHtml);
    if (!distArticle) bad('dist article-body scope missing');
    else {
      const editorialArticle = removeElementsByClass(distArticle, 'gb-relations-panel');
      const distH2 = h2Count(editorialArticle);
      legacyH2 === distH2 ? ok(`H2 parity (editorial article body): ${distH2}`) : bad(`H2 drift: legacy=${legacyH2}, distEditorial=${distH2}`);
    }
  } else {
    const reconstructedH2 = h2Count(reconstructed);
    Math.abs(legacyH2 - reconstructedH2) <= 1 ? ok(`H2 parity within shared-chrome tolerance: legacy=${legacyH2}, reconstructed=${reconstructedH2}`) : bad(`H2 drift: legacy=${legacyH2}, reconstructed=${reconstructedH2}`);
  }
}

console.log('');
if (problems.length) {
  console.log(`❌ Gill spravochnik strict-native audit failed: ${problems.length} issue(s)`);
  process.exit(1);
}
console.log('✅ Gill spravochnik strict-native audit passed');
