import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8'));
assert.equal(manifest.files.length, 12, 'W57 source owner count');
for (const file of manifest.files) {
  const bytes = readFileSync(join(root, 'assets', file.name));
  assert.equal(bytes.length, file.bytes, file.name + ' length changed');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256,
    file.name + ' differs from accepted local W57');
}
const css = readFileSync(join(root, 'assets', 'reader_w57.css'), 'utf8');
const js = readFileSync(join(root, 'assets', 'reader_w57.js'), 'utf8');
const shell = readFileSync(join(root, 'preview.py'), 'utf8');
const preview = readFileSync(join(root, 'assets', 'reader_universal_preview.js'), 'utf8');
assert.match(preview, /const initiallyFolded=previewPanel!=='open'/,
  'right research panel must start folded on desktop by default');
assert.match(preview, /const previewPanel=new URLSearchParams\(location\.search\)\.get\('panel'\)/,
  'explicit preview-state deep link owner required');
assert.match(preview, /let manualRightChoice=!isMobile\(\)&&\['open','closed'\]\.includes\(previewPanel\)/,
  'panel=open/closed deep links must override width defaults on desktop');

assert.match(css, /W57 VISUAL CLOSURE 2026-11-20/, 'source alignment wave absent');
assert.match(css, /right:calc\(5vw - 2px\)!important/,
  'fold SVG and Library use the same right edge as the 40px reading toolbar');
assert.doesNotMatch(css, /left:calc\(var\(--np-w57-axis-x/,
  'do not mix vw-based left position with right-aligned native controls');
assert.doesNotMatch(js, /setProperty\('--np-w57-axis-x'/,
  'no obsolete JS left-axis that ignores classic vertical scrollbar width');
assert.doesNotMatch(js, /ResizeObserver\(schedule\)/, 'avoid per-frame toggle-derived geometry');
assert.match(css, /W57 MOBILE LIBRARY PLAIN SVG 2026-11-20/, 'unframed mobile book required');
assert.match(css, /W57 mobile FAB source specificity: 2026-11-20/, 'two-ID legacy mobile plate must be overridden');
assert.match(css, /W57 SINGLE COLUMN 2026-11-20/, 'fold button and divider must share reading actions axis');
assert.match(css, /W57 SERIES PLAY ON-AXIS 2026-11-20/, 'series Play circle must be centered in 40px rail');
assert.match(css, /gbs-rail-playwrap\s*>\s*\.gb-ember-wrap\s*>\s*\.gb-ember\.gbs-rail-ember\s*\{\s*left:4px!important;/, '32px Play circle should offset 4px inside 40px rail');
assert.match(css, /#npURightEdgeRail::after/, 'fold/reading-tool separator required');
assert.match(css, /#gb-hl-fab:is\(:hover,:active,:focus-visible\)/,
  'no moving or painted library hover');
assert.match(css, /#npUEdgeToggle:is\(:hover,:focus-visible,:active\)/,
  'no giant circular hover on panel fold control');
const notes = readFileSync(join(root, 'assets', 'reader_w57_annotations.js'), 'utf8');
assert.match(js, /npW58FontFamily/, 'font family belongs to native LEFT settings');
assert.doesNotMatch(js, /reading\.id='npW57ReadingDetails'/,
  'no duplicate right-side reading settings accordion');
assert.match(js, /canon\.set\(\{fontFamily\}/,
  'canonical preferences must own font family');
assert.match(notes, /rightScroll\.insertBefore\(section,rightScroll\.firstElementChild\)/,
  'notes remain on the right');
assert.match(notes, /enforceOneCard/,
  'right research card expansion must be exclusive');
assert.match(css, /W58 native settings modal: suspend the Library FAB/,
  'Library must not intercept native mobile settings');
assert.match(css, /W58 lift the ORIGINAL Gill settings overlay stacking context/,
  'modal must be above ARGON mobile bar');
assert.match(css, /W58 dark typography cards/,
  'font cards must respect dark theme');

assert.match(shell, /reader-pilot/, 'preview must be explicit opt-in');
assert.match(shell, /127\.0\.0\.1/, 'preview must bind to localhost');
assert.match(shell, /No production mutation/, 'draft-only safety banner required');
console.log('Reader W57 source/manifests/axis/pilot contracts: PASS (12 assets)');
