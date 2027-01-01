#!/usr/bin/env node
/*
 * Guard /hard-texts/ 100% native Astro book-landing contract.
 *
 * The route is a strict-native `seriesShape=book` landing:
 *   - <head> is native Astro markup (no loadLegacyFullDocument);
 *   - body chrome before/after <main> lives in HardTextsPageChrome /
 *     HardTextsPageFooter (no _legacy/body-segment-*.html?raw);
 *   - <main id="main-content"> is composed from named leaf components;
 *   - visible counters and JSON-LD inventory derive from the active
 *     HARD_TEXTS_SERIES contract;
 *   - the _legacy/*.html transport files are deleted.
 *
 * This audit forbids regression to legacy transport, generic shells or the
 * retired three-part pilot vocabulary.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const problems = [];
function read(rel){ return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel){ return fs.existsSync(path.join(ROOT, rel)); }
function ok(msg){ console.log('✅ ' + msg); }
function bad(msg){ problems.push(msg); console.log('❌ ' + msg); }
function must(haystack, needle, label){ haystack.includes(needle) ? ok(label || needle) : bad(`missing: ${label || needle}`); }
function mustNot(haystack, needle, label){ !haystack.includes(needle) ? ok(`no ${label || needle}`) : bad(`forbidden present: ${label || needle}`); }
function mustExist(rel, label){ exists(rel) ? ok(label || rel) : bad(`missing file: ${label || rel}`); }
function mustNotExist(rel, label){ !exists(rel) ? ok(`no ${label || rel}`) : bad(`forbidden file present: ${label || rel}`); }

const page   = read('src/pages/hard-texts/index.astro');
const main   = read('src/components/hard-texts/HardTextsMain.astro');
const chrome = read('src/components/hard-texts/HardTextsPageChrome.astro');
const footer = read('src/components/hard-texts/HardTextsPageFooter.astro');
const cards      = read('src/components/hard-texts/HardTextsCardsSection.astro');
const stats      = read('src/components/hard-texts/HardTextsStatsSection.astro');
const seriesmap  = read('src/components/hard-texts/HardTextsSeriesMapSection.astro');
const articleend = read('src/components/hard-texts/HardTextsArticleEndBlock.astro');
const profile    = read('data/route-profiles/hard-texts.json');
const heartConfig = read('src/components/article-pilots/_shared/series/hardTextsSeriesConfig.ts');
const heartData   = read('src/components/article-pilots/_shared/heartSeriesData.ts');
const tmaBody     = read('src/components/article-pilots/tma-na-serdce/TmaNaSerdceBody.astro');
const tmaMdx      = read('src/content/articles/tma-na-serdce.mdx');
const tmaHead     = read('src/components/article-pilots/tma-na-serdce/TmaNaSerdcePageHead.astro');
const tmaRoute    = read('src/pages/articles/tma-na-serdce/index.astro');
const tmaRouteProfile = JSON.parse(read('data/route-profiles/articles-tma-na-serdce.json'));
const heartSearchManifest = JSON.parse(read('data/search-manifest.json'));


// ── Page composition contract ────────────────────────────────────────────────
must(page, 'HardTextsPageChrome', 'Astro /hard-texts/ imports HardTextsPageChrome');
must(page, 'HardTextsMain', 'Astro /hard-texts/ imports HardTextsMain');
must(page, 'HardTextsPageFooter', 'Astro /hard-texts/ imports HardTextsPageFooter');
must(page, 'HARD_TEXTS_SERIES', 'landing imports active book config');
must(page, 'hasPart: publishedPages', 'JSON-LD inventory derives from book config');

mustNot(page, 'loadLegacyFullDocument', 'no loadLegacyFullDocument (no shadow-wrap)');
mustNot(page, '_legacy/', 'no _legacy fragment import');
mustNot(page, '?raw', 'no raw HTML ?raw import');

// ── Surface ownership contract ──────────────────────────────────────────────
must(profile, '"surface": "series"', 'route profile declares series surface');
must(profile, '"seriesShape": "book"', 'route profile declares book shape');
must(profile, '"routeType": "series-landing"', 'route profile declares series landing');

// ── Component files present ──────────────────────────────────────────────────
mustExist('src/components/hard-texts/HardTextsPageChrome.astro', 'HardTextsPageChrome.astro');
mustExist('src/components/hard-texts/HardTextsPageFooter.astro', 'HardTextsPageFooter.astro');
mustExist('src/components/hard-texts/HardTextsMain.astro', 'HardTextsMain.astro');
mustExist('src/components/hard-texts/HardTextsCardsSection.astro', 'HardTextsCardsSection.astro');
mustExist('src/components/hard-texts/HardTextsStatsSection.astro', 'HardTextsStatsSection.astro');
mustExist('src/components/hard-texts/HardTextsSeriesMapSection.astro', 'HardTextsSeriesMapSection.astro');
mustExist('src/components/hard-texts/HardTextsArticleEndBlock.astro', 'HardTextsArticleEndBlock.astro');

// ── Legacy transport must be gone ────────────────────────────────────────────
mustNotExist('src/components/hard-texts/_legacy/main.html', '_legacy/main.html removed');
mustNotExist('src/components/hard-texts/_legacy/body-segment-0.html', '_legacy/body-segment-0.html removed');
mustNotExist('src/components/hard-texts/_legacy/body-segment-1.html', '_legacy/body-segment-1.html removed');

// ── Native head contract ─────────────────────────────────────────────────────
must(page, '<title>', 'page carries native <title>');
must(page, '<meta name="description"', 'page carries native meta description');
must(page, '<link rel="canonical"', 'page carries native canonical link');
must(page, 'application/ld+json', 'page carries native JSON-LD');
must(page, "page: { type: 'series', id: 'hard-texts'", 'page carries native SITE_CONFIG');
must(page, "import { assetUrl }", 'cache-busted assets use shared assetUrl contract');

// ── Main composition contract ────────────────────────────────────────────────
must(main, '<main id="main-content">', 'HardTextsMain preserves semantic main wrapper');
must(main, 'HardTextsCardsSection', 'HardTextsMain uses cards component');
must(main, 'HardTextsStatsSection', 'HardTextsMain uses stats component');
must(main, 'HardTextsSeriesMapSection', 'HardTextsMain uses book timeline component');
must(main, 'HardTextsArticleEndBlock', 'HardTextsMain uses terminal SDG block component');
mustNot(main, "import legacyHtml from './_legacy/main.html?raw'", 'raw monolithic main import removed');

// ── Body chrome / footer markers ─────────────────────────────────────────────
must(chrome, 'class="h-navbar"', 'HardTextsPageChrome preserves navbar chrome');
must(chrome, 'class="home-v20"', 'HardTextsPageChrome owns home-v20 shell');
must(chrome, 'class="home-content"', 'HardTextsPageChrome owns home-content shell');
must(chrome, 'class="h-hero"', 'HardTextsPageChrome preserves hero section');
must(chrome, 'Тайны человеческого', 'HardTextsPageChrome preserves hero title');
must(chrome, 'Книга выстроена в четырёх главах', 'hero states four-chapter architecture');
must(chrome, '<slot', 'HardTextsPageChrome exposes default slot for Main+Footer');
must(chrome, 'class="h-scroll-top"', 'HardTextsPageChrome preserves scroll-top button');
must(chrome, 'is:inline', 'HardTextsPageChrome keeps runtime scripts is:inline');
must(footer, 'class="h-footer"', 'HardTextsPageFooter preserves footer');
must(footer, 'class="gb-accuracy-block"', 'HardTextsPageFooter preserves accuracy aside');

// ── Book content markers ─────────────────────────────────────────────────────
for (const marker of [
  'Основа книги',
  'Крайне ли испорчено моё сердце — если я уже верующий?',
  'Римлянам 7: верующий, неверующий или человек под законом?',
  'Новое сердце: как Бог меняет то, что мы не смогли исправить',
  'Сердце и Дух: как Бог живёт в том, что Сам оживил',
]) {
  must(cards, marker, `content marker (cards): ${marker}`);
}
must(stats, 'HARD_TEXTS_SERIES', 'stats derive from active series config');
must(seriesmap, 'Карта книги', 'content marker (series map): Карта книги');
must(seriesmap, 'Глава IV', 'book map includes fourth chapter');
must(articleend, 'Soli Deo Gloria', 'content marker (article end): Soli Deo Gloria');

for (const stale of ['3 части', '2 опубликованы', '53 минуты', 'Карта серии']) {
  mustNot(`${cards}\n${stats}\n${seriesmap}\n${chrome}`, stale, `retired pilot marker: ${stale}`);
}


// ── Heart book source-of-truth contract ─────────────────────────────────────
const expectedTmaToc = [
  ['#pered-bogom', 'Сначала — человек перед Богом'],
  ['#ditya-sveta-vo-tme', 'Дитя света, ходящее во тьме'],
  ['#psalmopevec-sporit', 'Псалмопевец спорит с собственной душой'],
  ['#ne-odin-diagnoz', 'Одна тьма — несколько уровней вопроса'],
  ['#kogda-tma-bolezn', 'Болезнь души — но не вне тела'],
  ['#iliya-pod-mozhzhevelnikom', 'Илия под можжевельником'],
  ['#kogda-vina-realna', 'Когда тьма связана с реальной виной: Давид'],
  ['#oblichenie-i-obvinenie', 'Обличение и обвинение — не одно и то же'],
  ['#tverdo-ne-dubinkoy', 'Твёрдо, но не дубинкой'],
  ['#so-svoej-tmoj', 'Как быть с собственной тьмой'],
  ['#vyhod', 'Выход: не свет по требованию, а верность в темноте'],
  ['#istochniki', 'Источники и сверка'],
];

const tmaTocBlock = heartConfig.match(/  tma: \[([\s\S]*?)  \],\s+skorb:/)?.[1] ?? '';
const actualTmaToc = [...tmaTocBlock.matchAll(/href: '([^']+)', label: '([^']+)'/g)]
  .map((match) => [match[1], match[2]]);
if (JSON.stringify(actualTmaToc) === JSON.stringify(expectedTmaToc)) ok('tma shared TOC matches the exact 12-section article order');
else bad(`tma shared TOC drift: ${JSON.stringify(actualTmaToc)}`);
const currentRows = [...tmaTocBlock.matchAll(/current: true/g)].length;
if (currentRows === 1 && /href: '#pered-bogom'[\s\S]*?current: true/.test(tmaTocBlock)) ok('tma TOC has exactly one current row on #pered-bogom');
else bad('tma TOC current-row contract failed');

const bodyH2 = [...tmaBody.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)]
  .map((match) => [`#${match[1]}`, match[2]])
  .filter(([href]) => href !== '#summary-title-auto');
if (tmaBody.includes('<section class="sources-block" id="istochniki">')) bodyH2.push(['#istochniki', 'Источники и сверка']);
if (JSON.stringify(bodyH2) === JSON.stringify(expectedTmaToc)) ok('tma body H2 anchors and labels match the shared TOC');
else bad(`tma body/shared TOC mismatch: ${JSON.stringify(bodyH2)}`);

must(heartConfig, "{ id: 'tma', slug: 'tma-na-serdce', minutes: 34,", 'tma canonical series time is 34 minutes');
must(tmaMdx, 'readingTime: 34', 'reference-only Tma MDX mirrors the canonical 34-minute duration');
mustNot(tmaMdx, 'readingTime: 26', 'retired Tma MDX duration');
must(tmaBody, '<span data-pagefind-meta="readTime" hidden>34</span>', 'tma Pagefind time is 34 minutes');
must(tmaBody, '<span>⏱ 34 мин</span>', 'tma visible article time is 34 minutes');
must(tmaHead, 'readingTime: 34', 'tma SITE_CONFIG time is 34 minutes');
must(tmaRoute, "HARD_TEXTS_SERIES.pages['tma']", 'tma route reads progress from canonical series page data');
if (
  tmaRouteProfile.contentSourceMode === 'astro-native-entry' &&
  tmaRouteProfile.metadataSourceMode === 'astro-head-import' &&
  tmaRouteProfile.hasMDX === false &&
  tmaRouteProfile.mdxStatus === 'reference-only'
) ok('tma native Astro route remains the sole publication owner; reference MDX is non-publishing');
else bad('tma route profile no longer proves native Astro publication ownership');
const tmaSearchItem = heartSearchManifest.items.find((item) => item.id === 'tma-na-serdce');
if (tmaSearchItem?.readTime === 34) ok('tma published search manifest uses the native 34-minute owner');
else bad('tma search manifest must use the native 34-minute owner');

// The satellite contributes its own reading time to every subsequent page.
const svobodaBody = read('src/components/article-pilots/svoboda-vo-hriste/SvobodaVoHristeBody.astro');
const svobodaHead = read('src/components/article-pilots/svoboda-vo-hriste/SvobodaVoHristePageHead.astro');
const svobodaMdx = read('src/content/articles/svoboda-vo-hriste.mdx');
must(heartConfig, "{ id: 'svoboda', slug: 'svoboda-vo-hriste', minutes: 18,", 'svoboda canonical reading time');
must(svobodaBody, '<span data-pagefind-meta="readTime" hidden>18</span>', 'svoboda Pagefind time');
must(svobodaBody, '<span>⏱ 18 мин</span>', 'svoboda visible reading time');
must(svobodaHead, 'readingTime: 18', 'svoboda SITE_CONFIG time');
must(svobodaMdx, 'readingTime: 18', 'svoboda reference MDX time');
if (heartSearchManifest.items.find(item => item.id === 'svoboda-vo-hriste')?.readTime === 18) ok('svoboda search time');
else bad('svoboda search time must match the 18-minute article');

// The illustrated essays share the reader and one cover record per essay.
const essayCovers = JSON.parse(read('src/components/article-pilots/_shared/heart/heartArticleCovers.json'));
for (const [id, dir, stem, slug, minutes] of [
  ['religioznoe', 'religioznoe', 'Religioznoe', 'religioznoe-serdce', 14],
  ['sokrovishche', 'serdce-sokrovishche', 'SerdceSokrovishche', 'serdce-i-sokrovishche', 16],
  ['strah', 'strah-bozhij', 'StrahBozhij', 'strah-bozhij-rabskij-ili-synovnij', 16],
  ['telo', 'serdce-telo', 'SerdceTelo', 'serdce-i-telo', 19],
  ['skorb', 'serdce-skorb', 'SerdceSkorb', 'serdce-pod-skorbyu', 20],
  ['iskushenie', 'serdce-iskushenie', 'SerdceIskushenie', 'serdce-i-iskushenie', 20],
  ['hranit', 'kak-hranit', 'KakHranit', 'kak-hranit-serdce', 18],
  ['odinochku', 'ne-v-odinochku', 'NeVOdinochku', 'serdce-ne-v-odinochku', 20],
]) {
  const component = 'src/components/article-pilots/' + dir + '/' + stem;
  const body = read(component + 'Body.astro').replace(/\r\n/g, '\n');
  const head = read(component + 'PageHead.astro');
  const mdx = read('src/content/articles/' + slug + '.mdx');
  const page = read('src/pages/articles/' + slug + '/index.astro');
  const item = heartSearchManifest.items.find(entry => entry.id === slug);
  const cover = essayCovers[id];
  must(heartConfig, "{ id: '" + id + "', slug: '" + slug + "', minutes: " + minutes + ',', id + ' book time');
  must(body, '<span data-pagefind-meta="readTime" hidden>' + minutes + '</span>', id + ' Pagefind time');
  must(body, '<span>⏱ ' + minutes + ' мин</span>', id + ' visible time');
  must(head, 'readingTime: ' + minutes, id + ' SITE_CONFIG time');
  must(mdx, 'readingTime: ' + minutes, id + ' reference MDX time');
  must(body, 'const cover = covers.' + id + ';', id + ' hero binding');
  must(body, 'src={cover.image}', id + ' hero source');
  must(body, 'alt={cover.alt}', id + ' hero description');
  must(page, 'cover={covers.' + id + '}', id + ' social image binding');
  if (cover?.alt?.trim() && cover.source && cover.image !== cover.thumb &&
      [cover.image, cover.thumb].every(url => url?.startsWith('/images/') && exists(url.slice(1))) &&
      item?.image === cover.image && item.readTime === minutes) ok(id + ' image files and search metadata');
  else bad(id + ' missing cover assets, provenance or search metadata');
  const toc = heartConfig.split('  ' + id + ': [')[1]?.split('  ],')[0] ?? '';
  const links = [...toc.matchAll(/href: '#([^']+)', label: '([^']+)'/g)].map(([, key, label]) => [key, label]);
  const headings = [...body.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map(([, key, label]) => [key, label]);
  if (body.includes('<section class="sources-block" id="istochniki">\n<h2>Источники и сверка</h2>')) {
    headings.push(['istochniki', 'Источники и сверка']);
  }
  if (headings.length && JSON.stringify(links) === JSON.stringify(headings)) ok(id + ' TOC labels and anchors');
  else bad(id + ' TOC differs from the article');
}

const svobodaToc = heartConfig.match(/  svoboda: \[([\s\S]*?)\n  \],/)?.[1] ?? '';
const svobodaLinks = [...svobodaToc.matchAll(/href: '#([^']+)', label: '([^']+)'/g)].map(([, id, text]) => [id, text]);
const svobodaH2 = [...svobodaBody.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map(([, id, text]) => [id, text]);
if (svobodaBody.replace(/\r\n/g, '\n').includes('<section class="sources-block" id="istochniki">\n<h2>Источники и сверка</h2>')) {
  svobodaH2.push(['istochniki', 'Источники и сверка']);
}
if (svobodaLinks.length === 10 && JSON.stringify(svobodaH2) === JSON.stringify(svobodaLinks)) ok('svoboda headings match the ten TOC entries in order');
else bad('svoboda body and TOC differ');

mustNot(heartConfig, 'heartProgress(ch.lead)', 'no chapter-lead progress reused for extra articles');
mustNot(heartConfig, 'readingProgressTotalMin: HEART_TOTAL_MIN', 'no core-only total for extra articles');
must(heartConfig, 'heartBookProgress(sat.id)', 'extra articles use their own cumulative progress');

function parseMinuteMap(source, entryPattern) {
  const out = new Map();
  for (const match of source.matchAll(entryPattern)) out.set(match[1], Number(match[2]));
  return out;
}
const coreMinutes = parseMinuteMap(heartData, /\{\s+id: '([^']+)',[\s\S]*?\n\s+minutes: (\d+),[\s\S]*?\n\s+\},/g);
const satelliteMinutes = parseMinuteMap(heartConfig, /\{ id: '([^']+)', slug: '[^']+', minutes: (\d+),/g);
const chapterBlock = heartConfig.match(/const HEART_CHAPTERS:[\s\S]*?= \[([\s\S]*?)\n\];/)?.[1] ?? '';
const chapters = [...chapterBlock.matchAll(/lead: '([^']+)',\s+extras: \[([^\]]*)\]/g)].map((match) => ({
  lead: match[1],
  extras: [...match[2].matchAll(/'([^']+)'/g)].map((entry) => entry[1]),
}));
const bookSequence = [{ id: 'prolog', minutes: coreMinutes.get('prolog') }];
for (const chapter of chapters) {
  bookSequence.push({ id: chapter.lead, minutes: coreMinutes.get(chapter.lead) });
  for (const id of chapter.extras) bookSequence.push({ id, minutes: satelliteMinutes.get(id) });
}
bookSequence.push({ id: 'spravochnik', minutes: coreMinutes.get('spravochnik') });
const missingMinutes = bookSequence.filter((pageDef) => !Number.isInteger(pageDef.minutes));
if (missingMinutes.length === 0) ok('all 24 heart-book pages have canonical integer minutes');
else bad(`missing book-page minutes: ${missingMinutes.map((pageDef) => pageDef.id).join(', ')}`);
const uniqueIds = new Set(bookSequence.map((pageDef) => pageDef.id));
if (bookSequence.length === 24 && uniqueIds.size === 24) ok('book sequence contains 24 unique pages and no chapter headings');
else bad(`book sequence shape drift: ${bookSequence.length} entries / ${uniqueIds.size} unique`);
let doneMin = 0;
let monotonic = true;
for (const pageDef of bookSequence) {
  if (pageDef.minutes <= 0) monotonic = false;
  const nextDone = doneMin + pageDef.minutes;
  if (nextDone <= doneMin) monotonic = false;
  doneMin = nextDone;
}
if (monotonic) ok('book progress is strictly cumulative across every article');
else bad('book progress is not strictly cumulative');
if (doneMin === 656) ok('full heart-book reading total is exactly 656 minutes');
else bad(`heart-book total drift: ${doneMin} minutes (expected 656)`);
const lastPage = bookSequence.at(-1);
if (lastPage?.id === 'spravochnik' && doneMin - lastPage.minutes === 633 && doneMin === 656) ok('last page completes progress exactly at 656 minutes');
else bad(`last-page progress contract failed: ${JSON.stringify(lastPage)} / ${doneMin}`);

// Route wrappers must use the same book owner, not the old six-page
// denominator. Derive slugs from the same two sources as the sequence.
const routeById = new Map([
  ...heartData.matchAll(/\{\s+id: '([^']+)',\s+slug: '([^']+)',/g),
  ...heartConfig.matchAll(/\{ id: '([^']+)', slug: '([^']+)', minutes: \d+,/g),
].map(match => [match[1], match[2]]));
let expectedDone = 0, sourceMatches = 0, distMatches = 0;
const hasDist = process.argv.includes('--require-dist');
if (hasDist && !exists('dist')) bad('dist required for built book progress parity');
for (const pageDef of bookSequence) {
  const slug = routeById.get(pageDef.id);
  if (!slug) { bad('missing book route slug: ' + pageDef.id); continue; }
  const routeFile = 'src/pages/articles/' + slug + '/index.astro';
  if (!exists(routeFile)) { bad('missing book wrapper: ' + routeFile); continue; }
  const wrapper = read(routeFile);
  const body = wrapper.match(/<body\b[^>]*>/)?.[0] || '';
  const required = [
    'data-gbs2-series="hard-texts"',
    'data-gbs2-done-min={p.readingProgressDoneMin}',
    'data-gbs2-part-min={p.readingProgressPartMin}',
    'data-gbs2-total-min={p.readingProgressTotalMin}',
  ];
  if (wrapper.includes("import { HARD_TEXTS_SERIES } from '@/components/article-pilots/_shared/series/hardTextsSeriesConfig';")
      && wrapper.includes("const p = HARD_TEXTS_SERIES.pages['" + pageDef.id + "'];")
      && !wrapper.includes('heartProgress(') && required.every(attr => body.includes(attr))) sourceMatches++;
  else bad('book wrapper progress authority drift: ' + routeFile);

  // The dist publication gate explicitly requests the built carriers. The source
  // audit remains useful without dist, but never reports a rendered pass.
  if (hasDist) {
    const distFile = 'dist/articles/' + slug + '/index.html';
    if (!exists(distFile)) bad('missing built book route: ' + distFile);
    else {
      const body = read(distFile).match(/<body\b[^>]*>/)?.[0] || '';
      const expected = {
        'data-gbs2-series': 'hard-texts',
        'data-gbs2-done-min': String(expectedDone),
        'data-gbs2-part-min': String(pageDef.minutes),
        'data-gbs2-total-min': String(doneMin),
      };
      const matches = Object.entries(expected).every(([name, value]) => {
        const found = [...body.matchAll(new RegExp('\\s' + name + '="([^"]*)"', 'g'))];
        return found.length === 1 && found[0][1] === value;
      });
      if (matches) distMatches++;
      else bad('built book progress drift: ' + slug + ' expected ' + JSON.stringify(expected));
    }
  }
  expectedDone += pageDef.minutes;
}
if (sourceMatches === bookSequence.length) ok('all 24 book wrappers use the canonical progress owner');
if (hasDist && distMatches === bookSequence.length) ok('all 24 built book progress carriers match the cumulative sequence');
if (!hasDist) console.log('NOT RUN: built book progress parity (use --require-dist after build)');

// Compare the two real menus with the headings, and the cards with their
// destination pages. A book menu omits only the leading Roman ordinal.
if (hasDist) {
  const { parse } = require('parse5');
  const attr = (node, key) => node.attrs?.find(a => a.name === key)?.value;
  const hasClass = (node, name) => attr(node, 'class')?.split(/\s+/).includes(name);
  function* walk(node) {
    yield node;
    for (const child of node.childNodes ?? []) yield* walk(child);
  }
  function textOf(node) {
    if (!node) return '';
    return [...walk(node)].filter(n => n.nodeName === '#text').map(n => n.value).join('').trim();
  }
  const byRoute = new Map(bookSequence.map(entry => ['/articles/' + routeById.get(entry.id) + '/', entry]));
  const before = problems.length;
  for (const route of byRoute.keys()) {
    const file = 'dist' + route + 'index.html';
    if (!exists(file)) continue; // already reported by the progress check
    const nodes = [...walk(parse(read(file)))];
    const byId = new Map(nodes.filter(n => attr(n, 'id')).map(n => [attr(n, 'id'), n]));
    function menu(id) {
      const root = byId.get(id);
      if (!root) return [];
      return [...walk(root)].filter(n => n.tagName === 'a' && attr(n, 'href')?.startsWith('#'))
        .map(n => [attr(n, 'href').slice(1), textOf(n)]);
    }
    const rail = menu('gbs2Toc');
    if (!rail.length || JSON.stringify(rail) !== JSON.stringify(menu('gbs2PartToc')))
      bad(route + ' desktop and mobile section links must match');
    for (const [id, label] of rail) {
      const target = byId.get(id);
      const heading = target && [...walk(target)].find(n => /^h[23]$/.test(n.tagName));
      if (!heading || textOf(heading).replace(/^[IVXLC]+\.\s+/, '') !== label)
        bad(route + '#' + id + ' heading and menu differ');
    }
    for (const card of nodes.filter(n => hasClass(n, 'related-articles__item'))) {
      const children = [...walk(card)];
      const href = attr(children.find(n => n.tagName === 'a') ?? {}, 'href');
      if (!href) { bad(route + ' empty related link'); continue; }
      const target = new URL(href, 'https://gospod-bog.ru' + route);
      const dest = byRoute.get(target.pathname);
      if (target.origin !== 'https://gospod-bog.ru' || !dest) continue;
      const tag = textOf(children.find(n => hasClass(n, 'related-articles__tag')));
      const time = tag.match(/(\d+)\s*мин(?:\s|$)/u);
      if (Number(time?.[1]) !== dest.minutes) bad(route + ' stale duration for ' + href);
      const thumb = essayCovers[dest.id]?.thumb;
      const image = children.find(n => n.tagName === 'img');
      if (thumb && new URL(attr(image ?? {}, 'src') ?? '', 'https://gospod-bog.ru' + route).pathname !== thumb)
        bad(route + ' stale cover for ' + href);
    }
  }
  if (problems.length === before) ok('heart menus match headings and related cards match their destinations');
}

// ── tma editorial dateline parity contract ──────────────────────────────────
must(tmaBody, '<span>Обн. 30 июля 2026</span>', 'tma visible modified date is 30 July 2026');
mustNot(tmaBody, '<span>Обн. 29 июля 2026</span>', 'retired visible modified date');
const tmaModifiedTimestamp = '2026-07-30T00:00:00+03:00';
const tmaModifiedTimestampCount = tmaHead.split(tmaModifiedTimestamp).length - 1;
if (tmaModifiedTimestampCount === 2) ok('tma Open Graph and JSON-LD modified timestamps agree on 30 July 2026');
else bad(`tma machine modified timestamp count drift: ${tmaModifiedTimestampCount} (expected 2)`);
must(tmaHead, "modified: '2026-07-30'", 'tma SITE_CONFIG modified date is 30 July 2026');
mustNot(tmaHead, '2026-07-29T00:00:00+03:00', 'retired machine modified timestamp');
mustNot(tmaHead, "modified: '2026-07-29'", 'retired SITE_CONFIG modified date');

// ── Rogers 1691 scan-first provenance contract ──────────────────────────────
must(tmaBody, 'горячкой или плевритом', 'Rogers Pleurisie is translated as плеврит');
mustNot(tmaBody, 'горячкой или чахоткой', 'retired mistranslation of Pleurisie');
must(tmaBody, 'https://books.google.com/books?id=yMRjAAAAcAAJ&amp;printsec=frontcover', 'Rogers 1691 Google Books scan is primary provenance');
must(tmaBody, 'совет 1, печ. с. ii, PDF с. 17', 'Rogers advice 1 has printed and PDF locator');
must(tmaBody, 'совет 5, печ. с. xii, PDF с. 27', 'Rogers advice 5 has printed and PDF locator');
must(tmaBody, 'совет 6, печ. с. xiv, PDF с. 29', 'Rogers advice 6 has printed and PDF locator');
must(tmaBody, 'транскрипция EEBO-TCP Университета Мичигана', 'Michigan EEBO-TCP is classified as a transcription aid');
must(tmaBody, 'не подменяют provenance открытого скана', 'Michigan transcription does not replace scan provenance');
mustExist('docs/ROGERS-1691-SCAN-PROVENANCE.md', 'durable Rogers scan provenance record');

// ── Forbidden generic shells ─────────────────────────────────────────────────
for (const marker of ['import BaseLayout', '<BaseLayout', 'astro-card-grid']) {
  mustNot(page, marker, `forbidden page marker: ${marker}`);
  mustNot(main, marker, `forbidden main marker: ${marker}`);
}

console.log('\nHARD-TEXTS VISUAL PARITY AUDIT');
if (problems.length) { console.log(`❌ ${problems.length} problem(s).`); process.exit(1); }
ok('/hard-texts/ is a strict-native book landing with no legacy transport or retired three-part markers');
