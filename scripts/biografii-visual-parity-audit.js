#!/usr/bin/env node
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

const legacy = read('biografii/index.html');
const page = read('src/pages/biografii/index.astro');
const main = read('src/components/biografii/BiografiiMain.astro');
const recent = read('src/components/biografii/BiografiiRecentSection.astro');

mustNot(page, "loadLegacyFullDocument", "Astro /biografii/ MUST NOT use loadLegacyFullDocument");
must(page, 'BiografiiPageChrome', 'Astro /biografii/ uses BiografiiPageChrome component');
must(page, 'BiografiiMain', 'Astro /biografii/ uses extracted BiografiiMain component');
must(page, 'BiografiiPageFooter', 'Astro /biografii/ uses BiografiiPageFooter component');

mustExist('src/components/biografii/BiografiiMain.astro', 'BiografiiMain.astro component file');
mustExist('src/components/biografii/BiografiiPageChrome.astro', 'BiografiiPageChrome.astro component file');
mustExist('src/components/biografii/BiografiiPageFooter.astro', 'BiografiiPageFooter.astro component file');

const sectionFiles = [
  'BiografiiRecentSection.astro','BiografiiFocusSection.astro','BiografiiEraSection.astro',
  'BiografiiAwakeningSection.astro','BiografiiEpigraphSection.astro','BiografiiArticleEndBlock.astro'
];
for (const rel of sectionFiles) {
  const component = `src/components/biografii/${rel}`;
  mustExist(component, rel);
  if (exists(component)) mustNot(read(component), 'h-reveal', `${rel} cannot delegate SSR visibility to reveal runtime`);
}

must(main, '<main id="main-content" data-pagefind-body data-gb-relations-owner="catalog">', 'BiografiiMain preserves semantic main and search wrapper');
must(legacy, 'Последние добавленные материалы', 'legacy evidence retains the biography shelf reference');
must(recent, 'aria-labelledby="biografiiRecentTitle"', 'canonical shelf has an accessible list label');
must(recent, '<p id="biografiiRecentTitle"', 'canonical shelf preserves its labelled title anchor');
mustNot(recent, 'aria-label="Последние добавленные материалы"', 'duplicate recent biography shelf aria-label');
const recentCardHeadings = (recent.match(/<h3 class="h-article-title" aria-label="[^"]+">/g) || []).length;
recentCardHeadings === 6
  ? ok('recent biography shelf keeps six H3 card titles')
  : bad(`recent biography shelf must keep six H3 card titles, found ${recentCardHeadings}`);

const printCaptionRule = /@media\s+print\s*\{\s*\.bio-library-cover\s+\.bio-library-cover__caption\s*\{[^}]*\bposition:\s*static\s*;/;
printCaptionRule.test(page)
  ? ok('biography cover caption returns to normal flow for print')
  : bad('biography cover caption must remain in normal flow for print');

// Protect the recovered native historical archive and its two complete shelves.
const era = read('src/components/biografii/BiografiiEraSection.astro');
const awakening = read('src/components/biografii/BiografiiAwakeningSection.astro');
must(main, 'class="bio-archive-intro"', 'archive introduction is present');
must(era, 'class="bio-era-entry"', 'historical era is a compact native entry');
must(era, 'Материалы в подготовке', 'unpublished eras explicitly labelled');
must(era, 'Материалы опубликованы', 'published eras explicitly labelled');
must(era, "const published = Astro.slots.has('default')", 'publication status derives from actual content slot');
must(era, '<slot />', 'published content uses the same era component');
must(awakening, '<BiografiiEraSection badge="XVIII в." id="era-awakening"', 'published eighteenth century uses common era bookplate');
mustNot(awakening, 'class="bio-era__head"', 'no second incompatible era header');
must(era, '.bio-era-entry[data-era-state="pending"]{break-inside:avoid}', 'only pending entries are indivisible in print');
mustNot(era, 'class="bio-stub"', 'no retired decorative placeholder');
const eraIds = [...main.matchAll(/<BiografiiEraSection\b[^>]*\bid="([^"]+)"/g)].map(m => m[1]);
const expectedEraIds = ['era-ancient','era-medieval','era-reformation','era-modern','era-contemporary'];
JSON.stringify(eraIds) === JSON.stringify(expectedEraIds) ? ok('five canonical unpublished era IDs in historical order') : bad('historical era inventory/order drift');
must(recent, 'class="h-article-list bio-study-list"', 'canonical shelf uses archive layout');
const canonicalTitles = [...recent.matchAll(/<a\s+href="[^"]+"\s+class="h-article-card"\s+aria-label="([^"]+)"/g)].map(m=>m[1]);
const expectedTitles = ["Джон Гилл (1697–1771). Часть I: Человек — детство, призвание, семья","Джон Гилл (1697–1771). Часть II: Учёный — экзегеза, система, иврит","Джон Гилл (1697–1771). Часть III: Экзегет — метод и спорные тексты","Джон Гилл (1697–1771). Часть IV: Наследие — полемика, память, наука","Джон Гилл: исторический контекст — диссентеры, Саутварк, книги","Джон Гилл: справочник — хронология, труды, источники"];
JSON.stringify(canonicalTitles) === JSON.stringify(expectedTitles) ? ok('all full canonical article titles preserved as accessible link names') : bad('canonical accessible title drift');
(recent.match(/Автор-редактор: Фёдор Милованов/g) || []).length === 1 ? ok('common author credit appears once') : bad('common author credit missing or duplicated');
const canonicalCards = [...recent.matchAll(/<a\s+href="([^"]+)"\s+class="h-article-card"/g)].map(m => m[1]);
const expectedCards = ["../articles/dzhon-gill-chast-1-chelovek/","../articles/dzhon-gill-chast-2-uchenyi/","../articles/dzhon-gill-chast-4-ekzeget/","../articles/dzhon-gill-chast-3-nasledie/","../articles/dzhon-gill-istoricheskiy-kontekst/","../articles/dzhon-gill-spravochnik/"];
JSON.stringify(canonicalCards) === JSON.stringify(expectedCards) && new Set(canonicalCards).size === 6 ? ok('all six canonical article links preserved exactly once, in editorial order') : bad('canonical biography inventory/order drift');
must(awakening, '<BiografiiRecentSection />', 'published era renders the canonical shelf');
mustNot(awakening, 'class="h-article-card"', 'no duplicate inline publication shelf');
mustNot(main, '<BiografiiRecentSection />', 'no duplicate standalone publication shelf');
must(main, 'data-bio-archive', 'native archive root');
must(main, 'data-bio-era-nav', 'progressive enhancement era navigation');
must(main, 'data-bio-pager', 'bounded pagination');
must(main, '.bio-era-entry[hidden]){display:block!important}', 'print exposes inactive eras');
must(main, '.bio-study-list > li[hidden]){display:list-item!important}', 'print exposes all pages');
for (const selector of ['.bio-study-list .h-article-card','.bio-study-list .h-article-title','.bio-study-list .h-article-abstract']) must(main, selector, 'archive shelf style: '+selector);
must(page, 'class="bio-library-cover"', 'cover has its own local normal-flow layout');
must(page, 'class="bio-library-cover__caption"', 'caption belongs to local cover');
must(page, 'min-height:28px;padding-block:4px;margin-block:-4px;', 'breadcrumb retains touch-target repair');

console.log('\nBIOGRAFII VISUAL PARITY AUDIT');
if (problems.length) {
  console.log(`❌ ${problems.length} problem(s).`);
  process.exit(1);
}
ok('/biografii/ Astro migration is 100% native, SSR-visible, and heading hierarchy is guarded');
