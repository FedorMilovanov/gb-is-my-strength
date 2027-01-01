#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE_REL = 'src/pages/baptisty-rossii/index.astro';
const BASE_REL = 'src/components/baptisty-rossii';
const BODY_REL = `${BASE_REL}/BaptistyRossiiBookLanding.astro`;
const OLD_BODY_REL = `${BASE_REL}/BaptistyRossiiBody.astro`;
const HEAD_REL = `${BASE_REL}/BaptistyRossiiPageHead.astro`;
const SOVIET_PAGE_REL = 'src/pages/baptisty-rossii/sovetskaya-noch/index.astro';
const SOVIET_BODY_REL = `${BASE_REL}/BaptistyRossiiSovetskayaNochBody.astro`;
const SOVIET_EVIDENCE_REL = `${BASE_REL}/BaptistyRossiiSovetskayaNochEvidence.astro`;
const SOVIET_EVIDENCE_ASSET_REL = 'images/baptisty-rossii/facsimiles/revolyutsiya-i-tserkov-1920-9-12-p100.jpg';
const BOOK_CONFIG_REL = 'src/components/article-pilots/_shared/series/baptistSeriesConfig.ts';
const FLAT_CONFIG_REL = 'src/components/article-pilots/_shared/series/baptistFlatSeriesConfig.ts';
const LANDING_PROFILE_REL = 'data/route-profiles/baptisty-rossii.json';
const ARTICLE_SLUGS = [
  'noch-na-kure', 'yuzhnaya-shtunda', 'dva-sezda-1884',
  'peterburgskaya-liniya', 'goneniya-i-sovest',
  'sovetskaya-noch', 'vsehib-1944',
  'iniciativnaya-gruppa', 'podpolnaya-pechat', 'spravochnik',
];
const FORBIDDEN = ['loadLegacyFullDocument', 'headHtml', 'bodyHtml', 'bodyAttributes', '?raw', 'set:html', '_legacy'];
const STALE_FLAT_COPY = ['9 частей + справочник', 'обзор · 10 материалов', 'Все десять частей', 'Части серии'];
const STALE_BOOK_TERMINOLOGY = ['четыре книжные части', '4 части ·', 'семнадцать глав', '17 глав'];
const problems = [];
function ok(msg){ console.log(`✅ ${msg}`); }
function bad(msg){ problems.push(msg); console.log(`❌ ${msg}`); }
function read(rel){ return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel){ return fs.existsSync(path.join(ROOT, rel)); }
function mustContain(label, text, needle){ String(text).includes(needle) ? ok(`${label}: contains ${needle}`) : bad(`${label}: missing ${needle}`); }
function mustNotContain(label, text, needle){ !String(text).includes(needle) ? ok(`${label}: no ${needle}`) : bad(`${label}: forbidden ${needle}`); }
function mustExist(rel, label){ exists(rel) ? ok(label || rel) : bad(`missing file: ${label || rel}`); }
function stripTags(html){ return String(html||'').replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<svg[\s\S]*?<\/svg>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&[a-z0-9#]+;/gi,' ').replace(/\s+/g,' ').trim(); }
function wordCount(html){ return (stripTags(html).match(/[A-Za-zА-Яа-яЁё0-9]{2,}/g)||[]).length; }

console.log('BAPTISTY-ROSSII NATIVE BOOK LANDING AUDIT');
const page = read(PAGE_REL);
const body = read(BODY_REL);
const head = read(HEAD_REL);
const sovietPage = read(SOVIET_PAGE_REL);
const sovietBody = read(SOVIET_BODY_REL);
const sovietEvidence = read(SOVIET_EVIDENCE_REL);
const bookConfig = read(BOOK_CONFIG_REL);
const flatConfig = read(FLAT_CONFIG_REL);
const landingProfile = JSON.parse(read(LANDING_PROFILE_REL));
const articleProfiles = ARTICLE_SLUGS.map((slug) => ({
  slug,
  value: JSON.parse(read(`data/route-profiles/baptisty-rossii-${slug}.json`)),
}));

mustExist(BODY_REL, 'BaptistyRossiiBookLanding.astro');
mustExist(OLD_BODY_REL, 'retained diagnostic legacy-faithful body witness');
mustExist(HEAD_REL, 'BaptistyRossiiPageHead.astro');
mustExist(BOOK_CONFIG_REL, 'Baptist public book config');
mustExist(FLAT_CONFIG_REL, 'Baptist preserved publication inventory');
if (exists(`${BASE_REL}/_legacy`)) bad('landing _legacy directory must be retired'); else ok('landing _legacy directory retired');
for (const token of FORBIDDEN) mustNotContain('landing route/body/head scope', [page,body,head].join('\n'), token);

mustContain('route imports native head', page, 'BaptistyRossiiPageHead');
mustContain('route imports config-derived book body', page, 'BaptistyRossiiBookLanding');
mustNotContain('route retires flat body from production', page, 'BaptistyRossiiBody');
mustContain('route explicit body class', page, 'class="gbs-world"');
// Read the finished HTML with --dist. Raw Astro contains component calls,
// while the rendered text also includes evidence and captions from imports.
function checkBuiltArticle(slug) {
  const { parse } = require('parse5');
  const doc = parse(read('dist/baptisty-rossii/' + slug + '/index.html'));
  const attr = (node, key) => node.attrs?.find(a => a.name === key)?.value;
  const articles = [], headings = [], sections = [];
  function collect(node, inArticle = false, inContents = false) {
    if (node.tagName === 'article' && attr(node, 'data-pagefind-body') !== undefined) {
      articles.push(node);
      inArticle = true;
    }
    if (attr(node, 'id') === 'gbs2PartToc') inContents = true;
    if (inArticle && ['h2', 'h3'].includes(node.tagName) && attr(node, 'id')) headings.push(node);
    // Links to other articles in the accordion have a path before the fragment.
    if (inContents && node.tagName === 'a' && attr(node, 'href')?.startsWith('#')) sections.push(node);
    for (const child of node.childNodes || []) collect(child, inArticle, inContents);
  }
  collect(doc);
  if (articles.length !== 1) throw new Error(slug + ': expected one article[data-pagefind-body]');
  const skip = new Set(['style', 'script', 'template', 'svg', 'noscript', 'nav', 'button', 'sup']);
  const chrome = /(?:^|\s)(?:reading-list-section|gtip|author-card|gbs2-vignette|gbs2-timeline|gbs2-tl|gbs2-atlas|gbs2-next|gbs2-book-nav|gbs2-footer|footnotes)\b/;
  const block = /^(p|article|section|h[1-6]|li|figure|blockquote|dl|dd|dt|tr|th|td|div|br|summary|details|figcaption)$/;
  function prose(node) {
    if (node.nodeName === '#text') return node.value;
    if (skip.has(node.tagName) || attr(node, 'hidden') !== undefined ||
        attr(node, 'aria-hidden') === 'true' || chrome.test(attr(node, 'class') || '')) return '';
    const inner = (node.childNodes || []).map(prose).join('');
    return block.test(node.tagName) ? ' ' + inner + ' ' : inner;
  }
  // Compare the entire sequence. Checking only link targets misses omitted sections.
  const label = node => prose(node).replace(/\s+/g, ' ').trim();
  const ids = headings.map(node => attr(node, 'id'));
  if (!ids.length || new Set(ids).size !== ids.length) bad(slug + ': missing or duplicate section IDs');
  const mismatch = headings.findIndex((heading, i) => !sections[i] ||
    attr(sections[i], 'href') !== '#' + ids[i] || label(sections[i]) !== label(heading));
  if (mismatch >= 0 || headings.length !== sections.length) {
    const i = mismatch < 0 ? headings.length : mismatch;
    const expected = headings[i] ? '#' + ids[i] + ' ' + label(headings[i]) : '(end)';
    const actual = sections[i] ? attr(sections[i], 'href') + ' ' + label(sections[i]) : '(end)';
    bad(slug + ': TOC entry ' + (i + 1) + ' expected ' + expected + ', found ' + actual);
  } else if (ids.length) ok(slug + ': TOC matches ' + ids.length + ' sections');
  // Core prose and expandable explanations, without reference lists or reader UI.
  const words = (prose(articles[0]).match(/[\p{L}\p{N}]+(?:[-‑][\p{L}\p{N}]+)*/gu) || []).length;
  return { words, minutes: Math.ceil(words / 200) };
}

function checkBookTime() {
  const parts = JSON.parse(read('data/series.json'))['russian-baptism'].parts;
  const search = JSON.parse(read('data/search-manifest.json')).items;
  const checkDist = process.argv.includes('--dist');
  if (parts.map(part => part.slug).join('/') !== ARTICLE_SLUGS.join('/') ||
      parts.some(part => !Number.isInteger(part.readingTime) || part.readingTime < 1)) {
    bad('invalid reading times or order in russian-baptism');
    return;
  }
  const total = parts.reduce((sum, part) => sum + part.readingTime, 0);
  function checkRoute(slug, before, minutes) {
    const url = '/baptisty-rossii/' + (slug ? slug + '/' : '');
    const cards = search.filter(item => item.url === url);
    if (cards.length !== 1 || cards[0].readTime !== (slug ? minutes : total)) bad(url + ' search minutes');
    const files = ['src/pages' + url + 'index.astro'];
    if (checkDist) files.push('dist' + url + 'index.html');
    for (const file of files) {
      const tag = read(file).match(/<body\b[^>]*>/)?.[0] || '';
      for (const [key, count] of Object.entries({ done: before, part: minutes, total })) {
        if (!tag.includes('data-gbs2-' + key + '-min="' + count + '"')) bad(file + ': incorrect ' + key + ' minutes');
      }
    }
  }
  checkRoute('', 0, 0);
  const [items, pages] = flatConfig.split('const BAPTIST_PAGES:');
  let done = 0;
  for (const { slug, readingTime } of parts) {
    checkRoute(slug, done, readingTime);
    const id = "id: '" + slug + "',";
    const item = items.split(id)[1]?.split('\n  },')[0];
    const chrome = pages?.split(id)[1]?.split('\n  },')[0];
    if (!item?.includes("readingTime: '" + readingTime + " мин'")) bad(slug + ': wrong article minutes');
    for (const [key, count] of Object.entries({ Done: done, Part: readingTime, Total: total })) {
      if (!chrome?.includes('readingProgress' + key + 'Min: ' + count + ',')) bad(slug + ': wrong ' + key + ' progress');
    }
    if (checkDist) {
      const { words, minutes } = checkBuiltArticle(slug);
      if (minutes !== readingTime) bad(slug + ': expected ' + minutes + ' min for ' + words + ' words, found ' + readingTime);
      else ok(slug + ': ' + words + ' words, ' + minutes + ' min');
    }
    done += readingTime;
  }
}
checkBookTime();
mustContain('route pagefind body marker', body, 'data-pagefind-body');
for (const marker of ['rel="canonical"','window.SITE_CONFIG','application/ld+json','mc.yandex.ru']) mustContain('head contract', head, marker);
for (const marker of ['gbs2-mobile-head','gbs2-rail','gbs2-hero','article-body','gbs2-bbar','gbs2-sheet']) mustContain('landing body marker', body, marker);
for (const stale of STALE_FLAT_COPY) mustNotContain('book landing rejects stale flat copy', body, stale);
for (const stale of STALE_BOOK_TERMINOLOGY) mustNotContain('book landing rejects stale hierarchy', body, stale);

console.log('\nCONFIG-DERIVED BOOK CONTRACT');
mustContain('landing imports public book config', body, 'BAPTIST_SERIES');
mustContain('landing imports canonical book metadata', body, 'BAPTIST_BOOK_META');
mustContain('landing renders canonical title metadata', body, 'BAPTIST_BOOK_META.title');
mustContain('landing imports canonical chapter registry', body, 'BAPTIST_BOOK_CHAPTERS');
mustContain('landing renders chapter registry', body, 'BAPTIST_BOOK_CHAPTERS.map');
mustContain('landing renders chapter articles', body, 'chapter.articles.map');
mustContain('landing preserves reference endpaper', body, "itemById.get('spravochnik')");
mustContain('landing states published inventory honestly', body, 'девять самостоятельных исторических статей');
mustContain('landing distinguishes future publishing plans', body, 'В плане расширения книги предусмотрено 17–20 статей');
mustContain('landing separates plans from current inventory', body, 'Сейчас доступны девять статей и справочник');
mustContain('landing links to the dated epilogue', body, 'href="spravochnik/#november-1992"');
mustContain('landing states media verification gate', body, 'проверку прав на публикацию');

mustContain('public config uses canonical book shape', bookConfig, "shape: 'book'");
mustContain('public config has literal series identity', bookConfig, "seriesId: 'russian-baptism'");
mustContain('public config defines canonical public title', bookConfig, "title: 'Баптисты России'");
mustContain('public config defines published hierarchy', bookConfig, "publishedLabel: '4 главы · 9 статей + справочник'");
mustContain('public config defines evidence-sized roadmap', bookConfig, "roadmapLabel: 'Расширяемая редакционная архитектура · 17–20 статей'");
mustContain('public config validates through engine', bookConfig, 'defineSeriesConfig({');
mustContain('public config exports landing metadata', bookConfig, 'export const BAPTIST_BOOK_META');
mustContain('public config exports chapter registry', bookConfig, 'export const BAPTIST_BOOK_CHAPTERS');
mustContain('public config preserves flat source inventory', bookConfig, "from './baptistFlatSeriesConfig'");
for (const id of [
  'origins-and-first-brotherhood',
  'awakening-unions-and-conscience',
  'soviet-night-and-one-union',
  'conscience-split-and-underground-memory',
]) mustContain('book chapter registry', bookConfig, id);
for (const slug of ARTICLE_SLUGS.slice(0, -1)) mustContain('published article retained', bookConfig, slug);
mustContain('book articles use Arabic marks', bookConfig, "mark: { kind: 'arabic'");
mustContain('reference endpaper retained', bookConfig, "requireFlatItem('spravochnik')");

if (landingProfile.routeType === 'series-landing' && landingProfile.surface === 'series' && landingProfile.seriesShape === 'book') {
  ok('landing profile resolves as series-landing/book');
} else {
  bad(`landing profile: expected series-landing/book, found ${landingProfile.routeType}/${landingProfile.seriesShape}`);
}
for (const { slug, value } of articleProfiles) {
  if (value.routeType === 'series-article' && value.surface === 'series' && value.seriesShape === 'book') {
    ok(`article profile ${slug}: seriesShape=book`);
  } else {
    bad(`article profile ${slug}: expected series-article/book`);
  }
}

console.log('\nVERIFIED MASTER EVIDENCE CONTRACT');
mustExist(SOVIET_EVIDENCE_REL, 'route-local Soviet evidence component');
mustExist(SOVIET_EVIDENCE_ASSET_REL, 'local verified journal facsimile');
mustNotContain('Soviet route has no client-side evidence relocation', sovietPage, 'document.getElementById');
mustContain('Soviet body imports evidence component', sovietBody, 'BaptistyRossiiSovetskayaNochEvidence');
mustContain('Soviet body owns evidence before target section', sovietBody, '<BaptistyRossiiSovetskayaNochEvidence />\n<h2 id="enemy-image">');
mustContain('Soviet evidence stable identity', sovietEvidence, 'revchurch-1920-9-12-p100');
mustContain('Soviet evidence uses local asset', sovietEvidence, SOVIET_EVIDENCE_ASSET_REL.replace(/^images\//, '../../images/'));
mustContain('Soviet evidence identifies issue', sovietEvidence, '№ 9–12, 1920');
mustContain('Soviet evidence identifies printed page', sovietEvidence, 'печ. с. 100');
mustContain('Soviet evidence states document title', sovietEvidence, 'Как проводится декрет об отделении церкви от государства на местах');
mustContain('Soviet evidence limits interpretation', sovietEvidence, 'не является\n    свидетельством о конкретной баптистской общине');
mustContain('Soviet evidence records rights status', sovietEvidence, 'Public domain');
mustContain('Soviet evidence records physical verification', sovietEvidence, 'SHA-256 сверены по MASTER');
mustContain('Soviet evidence links canonical source page', sovietEvidence, 'commons.wikimedia.org/wiki/File:');
mustNotContain('Soviet evidence never hotlinks image bytes', sovietEvidence, 'src="https://');
mustNotContain('Soviet evidence does not expose private Drive link', sovietEvidence, 'drive.google.com');
if (exists(SOVIET_EVIDENCE_ASSET_REL)) {
  const size = fs.statSync(path.join(ROOT, SOVIET_EVIDENCE_ASSET_REL)).size;
  if (size >= 10000 && size <= 500000) ok(`facsimile asset publication size (${size} bytes)`);
  else bad(`facsimile asset size outside publication range (${size} bytes)`);
}

const words = wordCount(body);
if (words >= 500) ok(`native book landing content floor (${words} words)`);
else bad(`native book landing is editorially thin (${words} words; expected >=500)`);

console.log('\nBAPTISTY-ROSSII BOOK LANDING AUDIT');
if (problems.length){
  console.log(`❌ ${problems.length} problem(s). /baptisty-rossii/ native book contract violated.`);
  process.exit(1);
}
console.log('✅ /baptisty-rossii/ is config-derived, book-shaped and evidence-guarded');
