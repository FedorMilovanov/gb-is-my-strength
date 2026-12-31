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

// A matching tag in Astro frontmatter or a comment is not a keyboard destination.
const markup = main.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
const landmarks = require('parse5').parseFragment(markup).childNodes.filter(node => node.tagName === 'main');
const attrs = new Map(landmarks[0]?.attrs.map(({ name, value }) => [name, value]));
if (landmarks.length === 1 && attrs.get('id') === 'main-content' &&
    attrs.get('tabindex') === '-1' && attrs.has('data-pagefind-body')) {
  ok('one searchable main landmark receives skip-link focus');
} else {
  bad('expected one main#main-content with tabindex="-1" and data-pagefind-body');
}
must(legacy, 'Последние добавленные материалы', 'legacy evidence retains the biography shelf reference');
must(recent, 'aria-labelledby="biografiiRecentTitle"', 'recent biography shelf is labelled by its semantic heading');
must(recent, '<h2 id="biografiiRecentTitle"', 'recent biography shelf exposes an H2 owner');
mustNot(recent, 'aria-label="Последние добавленные материалы"', 'duplicate recent biography shelf aria-label');
const recentCardHeadings = (recent.match(/<h3 class="h-article-title">/g) || []).length;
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
const introPrint = /@media\s+print\s*\{\s*\.bio-archive-intro\s*\{([^}]*)\}/.exec(main)?.[1] || '';
/(?:^|;)\s*break-inside\s*:\s*avoid\s*(?:;|$)/.test(introPrint)
  ? ok('archive introduction stays together on paper')
  : bad('archive introduction can split across printed pages');
must(era, 'class="bio-era-entry"', 'historical era is a compact native entry');
must(era, 'Материалы в подготовке', 'unpublished eras explicitly labelled');
must(era, 'Материалы опубликованы', 'published eras explicitly labelled');
must(era, "const published = Astro.slots.has('default')", 'publication status derives from actual content slot');
must(era, '<slot />', 'published content uses the same era component');
must(awakening, '<BiografiiEraSection badge="XVIII в." id="era-awakening"', 'published eighteenth century uses common era bookplate');
mustNot(awakening, 'class="bio-era__head"', 'no second incompatible era header');
must(era, '.bio-era-entry[data-era-state="pending"]{break-inside:avoid}', 'only pending entries are indivisible in print');
const eraPrint = era.replace(/\/\*[\s\S]*?\*\//g, '').match(/@media\s+print\s*\{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1] || '';
must(eraPrint, '.bio-era-entry[data-era-state="published"]{break-before:page}', 'published era starts on a fresh sheet');
mustNot(era, 'class="bio-stub"', 'no retired decorative placeholder');
const eraIds = [...main.matchAll(/<BiografiiEraSection\b[^>]*\bid="([^"]+)"/g)].map(m => m[1]);
const expectedEraIds = ['era-ancient','era-medieval','era-reformation','era-modern','era-contemporary'];
JSON.stringify(eraIds) === JSON.stringify(expectedEraIds) ? ok('five canonical unpublished era IDs in historical order') : bad('historical era inventory/order drift');
for (const [label, shelf, count] of [['recent',recent,6],['awakening',awakening,4]]) {
  must(shelf, 'class="h-article-list bio-study-list"', label + ' uses archive shelf layout');
  const cards = [...shelf.matchAll(/<a\s+href="([^"]+)"\s+class="h-article-card"/g)].map(m => m[1]);
  cards.length === count && new Set(cards).size === count ? ok(label + ' retains ' + count + ' distinct cards') : bad(label + ' card inventory drift');
}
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
