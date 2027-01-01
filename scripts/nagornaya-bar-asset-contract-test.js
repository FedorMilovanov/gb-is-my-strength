#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const {
  loadRouteProfile,
  resolveDeclaredLegacyReference,
} = require('./lib/legacy-source-authority');

const ROOT = path.resolve(__dirname, '..');
const ASSET = 'js/nagornaya-bar-extras.js';
const COMPACT_COMPONENT = 'src/components/nagornaya/_shared/NagornayaCompactBottomBar.astro';
const RUNTIME_COMPONENT = 'src/components/nagornaya/_shared/NagornayaPageFooterRuntime.astro';
const CHAST3_PAGE = 'src/pages/nagornaya/chast-3/index.astro';
const COMPACT_IMPORT = "import NagornayaCompactBottomBar from '@/components/nagornaya/_shared/NagornayaCompactBottomBar.astro';";
const RUNTIME_IMPORT = "import NagornayaPageFooterRuntime from '@/components/nagornaya/_shared/NagornayaPageFooterRuntime.astro';";
const assetAbs = path.join(ROOT, ASSET);
const expectedHash = crypto.createHash('md5').update(fs.readFileSync(assetAbs)).digest('hex').slice(0, 8);

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readLegacyRoute(route) {
  const { profile } = loadRouteProfile(route);
  assert(profile, `${route}: route profile missing`);
  assert.strictEqual(profile.legacyStatus, 'reference-only', `${route}: legacy witness must remain reference-only`);
  const reference = resolveDeclaredLegacyReference(profile, { route });
  assert(reference?.absolutePath, `${route}: declared legacy reference missing`);
  return fs.readFileSync(reference.absolutePath, 'utf8');
}

function assertAssetContract(label, source = read(label)) {
  const escaped = ASSET.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const refs = [...source.matchAll(new RegExp(`(?:\\.\\.\\/)*${escaped}\\?v=([a-f0-9]{8})`, 'g'))];
  if (label === RUNTIME_COMPONENT) {
    assert.strictEqual(source.split("assetUrl('js/nagornaya-bar-extras.js')").length - 1, 1,
      label + ': expected one assetUrl owner');
    assert.strictEqual(refs.length, 0, label + ': no literal revision alongside canonical owner');
    assert(read('src/lib/asset-version.js').includes("'js/nagornaya-bar-extras.js': '" + expectedHash + "'"),
      label + ': registry revision must match asset bytes');
  } else {
    assert.strictEqual(refs.length, 1, label + ': expected one retained reference');
    // Reference-only legacy HTML is intentionally not rewritten by cache-bust.
    assert.strictEqual(refs[0][1], '3c7e0bdd', label + ': protected reference revision changed');
  }
  assert(!source.includes(ASSET + '?v=1'), label + ': legacy v=1 must never return');

  const mobile = source.indexOf('nagornaya-mobile-toc.js');
  const bar = source.indexOf('nagornaya-bar-extras.js');
  const directFloating = source.indexOf('floating-cluster-controller.js');
  // Native Astro routes mount the canonical JS owner through its component;
  // retained legacy references still load the script directly. In either
  // representation, enforce the actual order and single ownership.
  const floatingMount = source.indexOf('<ReaderFloatingControlsRuntime />');
  const hasCanonicalOwner = floatingMount >= 0 &&
    source.includes("import ReaderFloatingControlsRuntime from '@/components/reader-platform/ReaderFloatingControlsRuntime.astro';");
  const floating = hasCanonicalOwner ? floatingMount : directFloating;
  assert(!(hasCanonicalOwner && directFloating >= 0),
    `${label}: floating controls must not be loaded twice`);
  assert(mobile >= 0 && bar > mobile && floating > bar,
    `${label}: required order is mobile-toc -> bar-extras -> floating-cluster (direct or canonical owner)`);
}

function assertCompactFooterContract(rel) {
  const source = read(rel);
  assert(source.includes(COMPACT_IMPORT), `${rel}: compact bottom-bar component import is missing`);
  assert(source.includes('<NagornayaCompactBottomBar />'), `${rel}: compact bottom-bar component mount is missing`);
}

function assertRuntimeFooterContract(rel) {
  const source = read(rel);
  assert(source.includes(RUNTIME_IMPORT), `${rel}: canonical footer runtime import is missing`);
  assert(source.includes('<NagornayaPageFooterRuntime />'), `${rel}: canonical footer runtime mount is missing`);
  assert(!source.includes(ASSET), `${rel}: shared runtime assets must not be duplicated in route footers`);
}

const compact = read(COMPACT_COMPONENT) + '\n' + read('css/series-nagornaya.css');
const chast3Page = read(CHAST3_PAGE);
assert.match(chast3Page, /<body\s+class="[^"]*\bnagornaya-chast-3-page\b/, `${CHAST3_PAGE}: Part III route owner class is missing`);
assert.match(compact, /\.gtip:not\(\.gb-floating-tip\)[\s\S]*?display:\s*none\s*!important/, `${COMPACT_COMPONENT}: closed glossary cards must not contribute layout width`);
assert.match(compact, /@media\s*\(max-width:\s*359px\)/, `${COMPACT_COMPONENT}: 320px media contract is missing`);
for (const selector of ['.bar-progress', '.bar-divider', '#barUpBtn', '#barShareBtn']) {
  assert(compact.includes(selector), `${COMPACT_COMPONENT}: compact priority rule is missing ${selector}`);
}
assert.doesNotMatch(compact, /body\.nagornaya-page(?:,|\s|#main-content)[\s\S]{0,220}?overflow-x:\s*(?:hidden|clip)/, `${COMPACT_COMPONENT}: page-root overflow must not be hidden to mask local layout defects`);
assert.match(compact, /#main-content \.overflow-x-auto[\s\S]*?contain:\s*inline-size\s+layout\s+paint/, `${COMPACT_COMPONENT}: wide table wrappers must own intrinsic width and paint overflow in WebKit`);
assert.match(compact, /#main-content \.overflow-x-auto[\s\S]*?overflow-x:\s*auto\s*!important/, `${COMPACT_COMPONENT}: local wide tables must retain an explicit horizontal scrollport`);
assert.match(compact, /#main-content \.overflow-x-auto[\s\S]*?overflow-y:\s*hidden/, `${COMPACT_COMPONENT}: table scrollports must not leak secondary-axis overflow`);
assert.match(compact, /#main-content \.overflow-x-auto > table\.min-w-96[\s\S]*?min-inline-size:\s*100%\s*!important/, `${COMPACT_COMPONENT}: legacy 384px comparison tables must collapse to the available width on iPhone 320`);
assert.match(compact, /#main-content \.overflow-x-auto > table\.min-w-96[\s\S]*?table-layout:\s*fixed/, `${COMPACT_COMPONENT}: narrow two-column comparison tables need deterministic column geometry`);
assert.match(compact, /table\.min-w-96 th,[\s\S]*?table\.min-w-96 td[\s\S]*?overflow-wrap:\s*anywhere/, `${COMPACT_COMPONENT}: narrow comparison cells must wrap rather than enlarge the root document`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.grid\.grid-cols-3\.bg-stone-900[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/, `${COMPACT_COMPONENT}: Part III matrix header must use three shrinkable columns`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.grid\.grid-cols-3\.bg-stone-900 > \*[\s\S]*?padding-inline:\s*8px[\s\S]*?overflow-wrap:\s*anywhere/, `${COMPACT_COMPONENT}: Part III matrix header cells must shrink and wrap at 320px`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.grid\.grid-cols-3:not\(\.bg-stone-900\)[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/, `${COMPACT_COMPONENT}: Part III matrix records must stack to one column at 320px`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.grid\.grid-cols-3:not\(\.bg-stone-900\) > \*[\s\S]*?min-inline-size:\s*0[\s\S]*?overflow-wrap:\s*anywhere/, `${COMPACT_COMPONENT}: Part III stacked matrix cells must own and wrap their inline width`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.bg-purple-800 \.space-y-4 > \.flex[\s\S]*?flex-direction:\s*column[\s\S]*?gap:\s*4px/, `${COMPACT_COMPONENT}: Part III summary rows must stack at 320px`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.bg-purple-800 \.space-y-4 > \.flex > span[\s\S]*?max-inline-size:\s*100%[\s\S]*?overflow-wrap:\s*anywhere/, `${COMPACT_COMPONENT}: Part III summary text must remain within the viewport`);
assert.match(compact, /body\.nagornaya-chast-3-page #main-content \.bg-purple-800 \.space-y-4 > \.flex > \.w-32[\s\S]*?inline-size:\s*auto/, `${COMPACT_COMPONENT}: Part III summary labels must release their fixed 128px width`);
assert.match(compact, /#main-content \.group > \.flex > h2[\s\S]*?min-width:\s*0/, `${COMPACT_COMPONENT}: long flex headings must be shrinkable`);
assert.match(compact, /#main-content \.group > \.flex > h2[\s\S]*?overflow-wrap:\s*anywhere/, `${COMPACT_COMPONENT}: long section headings need a narrow-screen wrap fallback`);
assert.match(compact, /#main-content \.group > p\.ml-14[\s\S]*?margin-left:\s*0\s*!important/, `${COMPACT_COMPONENT}: decorative subtitle indentation must collapse on iPhone 320`);
assert.match(compact, /#main-content \.group > p\.ml-14[\s\S]*?inline-size:\s*100%/, `${COMPACT_COMPONENT}: narrow subtitles must own the full available inline width`);
assert.match(compact, /#main-content \.group > p\.ml-14[\s\S]*?overflow-wrap:\s*anywhere/, `${COMPACT_COMPONENT}: glossary-enhanced subtitles must wrap on iPhone 320`);
assert.match(compact, /\.nag-bar-controls[\s\S]*?padding:\s*0\s*!important/, `${COMPACT_COMPONENT}: cloned controls must shed sidebar padding`);
assert.match(compact, /\.gb-ember-expand[\s\S]*?position:\s*fixed\s*!important/, `${COMPACT_COMPONENT}: narrow speed sheet must be viewport-fixed`);
assert.match(compact, /\.gb-ember-expand[\s\S]*?left:[\s\S]*?right:/, `${COMPACT_COMPONENT}: narrow speed sheet must be bounded on both viewport edges`);
assert.match(compact, /\.gb-ember-expand[\s\S]*?transform:\s*none\s*!important/, `${COMPACT_COMPONENT}: narrow speed sheet must cancel the desktop centering transform`);

assertAssetContract(RUNTIME_COMPONENT);
for (let part = 1; part <= 5; part += 1) {
  const footer = `src/components/nagornaya/chast-${part}/NagornayaChast${part}PageFooter.astro`;
  const route = `/nagornaya/chast-${part}/`;
  const chapter = read('src/pages' + route + 'index.astro');
  assert.match(chapter, /<SeriesReaderChrome\s+pageId=\{page.id\} config=\{series\}>/);
  assert(chapter.includes('css/series-nagornaya.css'));
  assert.doesNotMatch(chapter, /PageChrome|PageFooter|nagornaya-bar-extras/);
  assertRuntimeFooterContract(footer);
  assertCompactFooterContract(footer);
  assertAssetContract(`${route} retained reference`, readLegacyRoute(route));
}

const adversarial = path.join(ROOT, 'src', '__nagornaya_bar_revision_adversarial.astro');
try {
  fs.writeFileSync(adversarial, '<script src="/js/nagornaya-bar-extras.js?v=1"></script>\n');
  const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts/cache-bust.js')], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  assert.notStrictEqual(result.status, 0, 'cache-bust must reject arbitrary stale Astro revisions');
  assert(output.includes('src/__nagornaya_bar_revision_adversarial.astro'),
    'cache-bust negative witness must identify the adversarial Astro source');
} finally {
  fs.rmSync(adversarial, { force: true });
}

const clean = spawnSync(process.execPath, [path.join(ROOT, 'scripts/cache-bust.js')], {
  cwd: ROOT,
  encoding: 'utf8',
});
assert.strictEqual(clean.status, 0, `clean cache-bust failed:\n${clean.stdout}\n${clean.stderr}`);

console.log(`✅ Nagornaya bar asset contract: 5 shared Reader chapters, legacy footer isolated, 5 resolver-backed retained references, revision ${expectedHash}, shared glossary, <=359px heading/subtitle/table containment, Part III matrix/summary stacking, priority and speed-sheet contracts, adversarial v=1 rejected`);
