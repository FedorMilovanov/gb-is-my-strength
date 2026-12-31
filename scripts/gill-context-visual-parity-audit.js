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
const ROUTE = '/articles/dzhon-gill-istoricheskiy-kontekst/';
const LEGACY_REL = 'articles/dzhon-gill-istoricheskiy-kontekst/index.html';
const PAGE_REL = 'src/pages/articles/dzhon-gill-istoricheskiy-kontekst/index.astro';
const BASE_REL = 'src/components/article-pilots/gill-context';
const SHARED_CHROME_REL = 'src/components/article-pilots/_shared/series/SeriesReaderChrome.astro';
const REQUIRED = {
  pageHead: `${BASE_REL}/GillContextPageHead.astro`,
  pageChrome: `${BASE_REL}/GillContextPageChrome.astro`,
  shell: `${BASE_REL}/GillContextMainShell.astro`,
  header: `${BASE_REL}/GillContextHeaderHero.astro`,
  body: `${BASE_REL}/GillContextArticleBody.astro`,
  post: `${BASE_REL}/GillContextPostArticle.astro`,
};
const SECTION_COMPONENTS = [
  'GillContextSectionSummaryIntro.astro',
  'GillContextSectionFromPuritansToBaptists.astro',
  'GillContextSectionParticularVsGeneral.astro',
  'GillContextSectionGreatEjection.astro',
  'GillContextSectionClarendon.astro',
  'GillContextSectionAcademies.astro',
  'GillContextSectionSaltersHall.astro',
  'GillContextSectionCoffeeHouse.astro',
  'GillContextSectionSouthwark.astro',
  'GillContextSectionBooks.astro',
  'GillContextSectionConclusion.astro',
  'GillContextSectionSourcesAndSeriesTail.astro',
];
const FORBIDDEN = ['loadLegacyFullDocument', 'headHtml', 'bodyHtml', 'bodyAttributes', '?raw', 'set:html', '_legacy'];
const REQUIRE_DIST = process.argv.includes('--require-dist');
const DIST_REL = 'dist/articles/dzhon-gill-istoricheskiy-kontekst/index.html';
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
    throw new Error('Gill context reference contract: consumer did not read the resolver-selected physical storage path');
  }
  if (resolved.html !== '<body>resolver-backed-reference</body>') {
    throw new Error('Gill context reference contract: resolver-backed bytes were not consumed');
  }

  let identityFailure = null;
  try {
    readResolvedLegacy(
      { ...profile, legacyPath: 'articles/wrong-context/index.html' },
      { resolveReferenceForRoute: resolver, readFile: () => '' }
    );
  } catch (error) {
    identityFailure = error;
  }
  if (!identityFailure || !/identity mismatch/.test(String(identityFailure.message))) {
    throw new Error('Gill context reference contract: profile/ledger identity mismatch did not fail closed');
  }
  ok('Gill context reference storage contract: resolved physical path + identity fail-closed');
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
function bodyInner(html) { return html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || ''; }
function articleInner(html) {
  return String(html || '').match(/<article\b[^>]*class=["'][^"']*\barticle-body\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/i)?.[1] || '';
}
function hasScriptSource(html, fileName) {
  const escaped = String(fileName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<script\\b[^>]*\\bsrc=["'][^"']*(?:^|/)${escaped}(?:[?#][^"']*)?["'][^>]*>`, 'i').test(String(html || ''));
}
function stripFrontmatter(source) {
  return String(source || '').replace(/^---[\s\S]*?---\s*/, '');
}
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
function editorialH2Count(html) {
  // The postbuild relation engine owns a labelled navigation landmark, not
  // editorial prose. Exclude only its own route-specific heading, not an
  // arbitrary added heading or all headings inside nav.
  const generated = /<nav\b(?=[^>]*\bclass="gb-relations-panel")(?=[^>]*\bdata-relation-engine="1")(?=[^>]*\bdata-relation-source="dzhon-gill-istoricheskiy-kontekst")(?=[^>]*\baria-labelledby="gbRelationsTitle-dzhon-gill-istoricheskiy-kontekst")[^>]*>[\s\S]*?<\/nav>/gi;
  const matches = [...String(html).matchAll(generated)];
  if (matches.length > 1) throw new Error('Duplicate Gill context relation owner');
  if (!matches.length) return h2Count(html);
  const panel = matches[0][0];
  const heading = /<h2\b(?=[^>]*\bid="gbRelationsTitle-dzhon-gill-istoricheskiy-kontekst")[^>]*>[\s\S]*?<\/h2>/gi;
  if (h2Count(panel) !== 1 || [...panel.matchAll(heading)].length !== 1) {
    throw new Error('Unexpected Gill context relation heading structure');
  }
  return h2Count(html) - 1;
}
function assertEditorialH2Contract() {
  const h = '<h2>Editorial</h2>';
  const nav = '<nav class="gb-relations-panel" data-relation-engine="1" data-relation-source="dzhon-gill-istoricheskiy-kontekst" aria-labelledby="gbRelationsTitle-dzhon-gill-istoricheskiy-kontekst"><h2 id="gbRelationsTitle-dzhon-gill-istoricheskiy-kontekst">Relation</h2></nav>';
  const assert = require('node:assert/strict');
  assert.equal(editorialH2Count(h), 1);
  assert.equal(editorialH2Count(h + nav), 1);
  assert.equal(editorialH2Count(h + nav + h), 2);
  assert.equal(editorialH2Count(h + nav.replace('data-relation-engine="1"', 'data-relation-engine="0"')), 2);
  assert.throws(() => editorialH2Count(nav + nav), /Duplicate/);
  assert.throws(() => editorialH2Count(nav.replace('</nav>', h + '</nav>')), /Unexpected/);
  ok('Editorial H2 projection contract: 6 positive/negative fixtures');
}
assertEditorialH2Contract();
function themeBtn(cls) {
  const c = [cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" aria-label="Переключить тему" title="Тема" aria-pressed="false" data-gbs2-theme=""><span class="theme-icon-sun" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.5"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path></svg></span><span class="theme-icon-moon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></svg></span></button>`;
}
function searchBtn(cls) {
  const c = [cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" aria-label="Поиск" title="Поиск" data-gbs2-search=""><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4.3-4.3"></path></svg></button>`;
}
function shareBtn(cls) {
  const c = [cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" aria-label="Поделиться" title="Поделиться" data-gbs2-share=""><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="M8.59 13.51l6.83 3.98"></path><path d="M15.41 6.51L8.59 10.49"></path></svg></button>`;
}
function fontBtn(cls, kind, label, text) {
  const c = [cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" aria-label="${label}" title="${label}" data-gbs2-font="${kind}">${text}</button>`;
}
function playBtn(cls) {
  const c = ['gb-ember', cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" data-fc-action="play" data-audio-state="none" aria-label="Озвучка" aria-disabled="true"><span aria-hidden="true" class="gb-ember__ring-svg"></span><svg aria-hidden="true" class="gb-ember__glyph" viewBox="0 0 24 24"><path d="M8 5.5v13l10-6.5z"></path></svg><svg aria-hidden="true" class="gb-ember__pause" viewBox="0 0 24 24"><path d="M9 6v12"></path><path d="M15 6v12"></path></svg><svg aria-hidden="true" class="gb-ember__check" viewBox="0 0 24 24"><path d="M12 5.5v3"></path><path d="M12 15.5v3"></path><path d="M5.5 12h3"></path><path d="M15.5 12h3"></path></svg></button>`;
}
function saveBtn(cls) {
  const c = ['gb-save', cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" data-fc-action="save" aria-label="Сохранить" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg></button>`;
}
function offlineBtn(cls) {
  const c = [cls].filter(Boolean).join(' ');
  return `<button type="button" class="${c}" aria-label="Сохранить серию офлайн" title="Офлайн" data-gbs2-offline="">↓</button>`;
}
function mobileControlsMarkup() {
  return `<div class="gbs2-mobile-actions" data-fc-root data-fc-variant="gill" role="group" aria-label="Быстрые действия серии">${themeBtn('gbs2-mctl')}${searchBtn('gbs2-mctl')}${playBtn('gbs2-mctl')}${saveBtn('gbs2-mctl')}</div>`;
}
function railControlsMarkup() {
  const cls = 'gbs2-ctl';
  return `<div class="gbs2-rfoot" data-fc-root data-fc-variant="gill" role="group" aria-label="Управление серией">${themeBtn(cls)}${searchBtn(cls)}${shareBtn(cls)}${fontBtn(cls, 'down', 'Шрифт меньше', 'A\u2212')}${fontBtn(cls, 'up', 'Шрифт больше', 'A+')}${playBtn(cls)}${saveBtn(cls)}${offlineBtn(cls)}<a class="gbs2-home" href="../../biografii/">\u2190 Назад</a></div>`;
}
function expandChromeHelpers(html, roman) {
  return String(html || '')
    .replace(/<GillRailControls\s+context="mobile"\s+audioState="none"\s+includeStyles=\{true\}\s*\/>/g, mobileControlsMarkup())
    .replace(/<GillRailControls\s+context="rail"\s+audioState="none"\s+homeHref="\.\.\/\.\.\/biografii\/"\s*\/>/g, railControlsMarkup())
    .replace(new RegExp(`<RomanNumeral\\s+value="${roman}"\\s*\\/>`, 'g'), `<span aria-hidden="true" class="gb-roman">${roman}</span>`);
}

console.log('GILL CONTEXT STRICT-NATIVE AUDIT');
assertReferenceStorageContract();
mustExist('Astro route', PAGE_REL);
for (const [label, rel] of Object.entries(REQUIRED)) mustExist(label, rel);
mustNotExist('legacy context directory retired', `${BASE_REL}/_legacy`);
for (const comp of SECTION_COMPONENTS) mustExist(`section component ${comp}`, `${BASE_REL}/${comp}`);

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
  const pageChromeContract = pageChrome + '\n' + sharedChrome;
  const shell = read(REQUIRED.shell);
  const header = read(REQUIRED.header);
  const body = read(REQUIRED.body);
  const post = read(REQUIRED.post);
  const legacy = legacyHtml;
  const legacyBody = bodyInner(legacy);
  let distHtml = '';
  if (exists(DIST_REL)) {
    distHtml = read(DIST_REL);
    ok('dist page present for runtime parity');
  } else if (REQUIRE_DIST) {
    bad(`dist page required but missing: ${DIST_REL}`);
  } else {
    console.log('ℹ️ dist not built — dist-level assertions skipped (use --require-dist after strangler:build:production-like for full proof)');
  }
  const sectionHtml = SECTION_COMPONENTS.map((name) => read(`${BASE_REL}/${name}`)).join('');
  const article = `<article class="article-body" data-pagefind-body>${sectionHtml}</article>`;
  const main = `<main id="main-content">${header}${article}${post}</main>`;
  const reconstructed = expandChromeHelpers(stripFrontmatter(sharedChrome).replace('<slot />', main), 'I');
  const scopeText = [page, pageHead, pageChrome, sharedChrome, shell, header, body, post, ...SECTION_COMPONENTS.map((name) => read(`${BASE_REL}/${name}`))].join('\n');

  for (const token of FORBIDDEN) mustNotContain('strict-native source scope', scopeText, token);

  // Intentional editorial map migration: verify native ownership, not a retired CSS marker.
  const atlasPath = 'src/components/article-pilots/gill-series/GillEditorialAtlas.astro';
  mustExist('shared editorial atlas', atlasPath);
  const atlasTail = read(BASE_REL + '/GillContextSectionSourcesAndSeriesTail.astro');
  mustContain('tail imports canonical atlas', atlasTail, "import GillEditorialAtlas from '../gill-series/GillEditorialAtlas.astro';");
  const mounts = [...atlasTail.matchAll(/<GillEditorialAtlas\b[^>]*\/>/g)];
  if (mounts.length !== 1 || mounts[0][0] !== '<GillEditorialAtlas current="context" />') bad('exactly one route-correct native atlas mount required');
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

  mustContain('route imports native page head', page, 'GillContextPageHead');
  mustContain('route imports native page chrome', page, 'GillContextPageChrome');
  mustContain('route imports native main shell', page, 'GillContextMainShell');
  mustContain('route sets explicit body class', page, 'class="gbs-world"');
  mustContain('route sets explicit series key', page, 'data-gbs2-series="dzhon-gill"');
  if (page.includes('data-gbs2-part-min="16"') || page.includes('data-gbs2-part-min={pageData.readingProgressPartMin}')) ok('route sets explicit minutes metadata'); else bad('route sets explicit minutes metadata missing');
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
  hasScriptSource(pageChromeContract, 'site.js')
    ? bad('page chrome must not restore legacy site.js ownership')
    : ok('page chrome excludes legacy site.js ownership');
  if (distHtml) {
    mustContain('dist keeps v16 toc popup', distHtml, 'toc-overlay');
    mustContain('dist keeps bookmark runtime', distHtml, 'bookmark-engine.js');
    mustContain('dist keeps shared site utilities', distHtml, 'site-utils.js');
    mustContain('dist keeps glossary runtime', distHtml, 'glossary.js');
    hasScriptSource(distHtml, 'site.js')
      ? bad('dist must not restore legacy site.js ownership')
      : ok('dist excludes legacy site.js ownership');
    /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=/i.test(distHtml)
      ? ok('dist contains native module runtime')
      : bad('dist native module runtime missing');
    mustContain('dist has data-gill-v16 marker', distHtml, 'data-gill-v16');
    mustContain('dist has label series mark', distHtml, 'gb-series-mark--label');
    mustNotContain('dist does not contain forbidden Часть 1 из 5', distHtml, 'Часть 1 из 5');
    mustNotContain('dist does not contain forbidden Часть 0', distHtml, 'Часть 0');
  }
  /<main\s+id="main-content"(?:\s[^>]*)?>/.test(shell)
    ? ok('main shell renders main-content: <main id="main-content" …>')
    : bad('main shell renders main-content: missing <main id="main-content">');
  mustContain('main shell uses header', shell, 'GillContextHeaderHero');
  mustContain('main shell uses article body', shell, 'GillContextArticleBody');
  mustContain('main shell uses post article', shell, 'GillContextPostArticle');
  mustContain('body component owns article wrapper', body, '<article class="article-body" data-pagefind-body>');
  for (const comp of SECTION_COMPONENTS) mustContain(`body imports ${comp}`, body, comp.replace(/\.astro$/, ''));
  for (const marker of ['class="gbs2-hero"', 'Джон Гилл: исторический контекст', 'summary-card', 'id="sec-from-puritans-to-baptists"', 'id="sec-clarendon"', 'id="sec-books"', 'gbs2-next', '<GillEditorialAtlas current="context" />', 'article-end-sdg-wrap']) {
    mustContain('reconstructed body marker', reconstructed, marker);
  }
  if (normalize(reconstructed) === normalize(legacyBody)) ok('reconstructed body matches legacy body after normalization');
  else console.log(`⚠ reconstructed body differs from legacy reference (legacyStatus=${profile.legacyStatus}; exact equality is non-blocking)`);

  const lw = wordCount(legacyBody);
  const rw = wordCount(reconstructed);
  if (legacyIsAuthoritative(profile)) {
    const drift = Math.abs(lw - rw);
    drift <= 200
      ? ok(`authoritative legacy word-count within tolerance: legacy=${lw}, reconstructed=${rw}, drift=${drift}`)
      : bad(`authoritative legacy word-count drift: legacy=${lw}, reconstructed=${rw}`);
  } else if (profile.legacyStatus === 'reference-only') {
    rw >= lw
      ? ok(`reference-only legacy is a lower-bound safeguard: legacy=${lw}, native=${rw}`)
      : bad(`strict-native source regressed below reference-only snapshot: legacy=${lw}, native=${rw}`);
  } else {
    bad(`unsupported non-authoritative legacy status: ${profile.legacyStatus || 'missing'}`);
  }

  // Compare editorial article with editorial article, not legacy page chrome.
  const legacyArticle = articleInner(legacy);
  if (!legacyArticle) bad('legacy article-body scope missing');
  else {
    const lh = h2Count(legacyArticle);
    if (distHtml) {
      const distArticle = articleInner(distHtml);
      if (!distArticle) bad('dist article-body scope missing');
      else {
        const dh = editorialH2Count(distArticle);
        lh === dh ? ok(`H2 parity (dist article body): ${dh}`) : bad(`H2 drift: legacyArticle=${lh}, distArticle=${dh}`);
      }
    } else {
      const rh = h2Count(sectionHtml);
      lh === rh ? ok(`H2 parity (native editorial sections): ${rh}`) : bad(`H2 drift: legacyArticle=${lh}, nativeSections=${rh}`);
    }
  }
}

console.log('');
if (problems.length) {
  console.log(`❌ Gill context strict-native audit failed: ${problems.length} issue(s)`);
  process.exit(1);
}
console.log('✅ Gill context strict-native audit passed');
