#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_PATH = path.join(ROOT, 'scripts', 'visual-parity-screenshots.js');
const WORKFLOW_PATH = path.join(ROOT, '.github', 'workflows', 'visual-parity.yml');

function validate(source) {
  const problems = [];
  const warm = source.indexOf('Warm up long pages twice');
  const prime = source.indexOf('await primeHomeRevealObservers(page, route);');
  const settle = source.indexOf('await settleHomeRevealState(page, route);');
  const heroSettle = source.indexOf('const heroBefore = await settleHeroCaptureState(page, route);');
  const freeze = source.indexOf('// Freeze only after observers');
  const freezeCall = source.indexOf('await freezeCaptureAnimations(page);');
  const heroValidate = source.indexOf('await validateHeroCaptureState(page, route, heroBefore);');
  const validateCapture = source.indexOf('await validateHomeCaptureState(page, route);');
  const screenshot = source.indexOf('await page.screenshot({ path: outFile');

  if (warm === -1) problems.push('warm-scroll marker missing');
  if (prime === -1) problems.push('per-section observer priming call missing');
  if (settle === -1) problems.push('home reveal settle call missing');
  if (freeze === -1) problems.push('post-settle animation freeze marker missing');
  if (validateCapture === -1) problems.push('post-freeze home capture validation missing');
  if (screenshot === -1) problems.push('screenshot call missing');
  if (heroSettle === -1 || freezeCall === -1 || heroValidate === -1) problems.push('hero pre/post capture guard missing');
  if (![warm, prime, settle, heroSettle, freeze, freezeCall, validateCapture, heroValidate, screenshot].some((index) => index === -1)
      && !(warm < prime && prime < settle && settle < heroSettle && heroSettle < freeze && freeze < freezeCall && freezeCall < validateCapture && validateCapture < heroValidate && heroValidate < screenshot)) {
    problems.push('required order is warm-scroll → per-section prime → settle → freeze → validate → screenshot');
  }

  for (const marker of [
    "document.querySelectorAll('.h-reveal')",
    "element.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' })",
    'Delayed reveal variants reach roughly 1.2s',
    "element.setAttribute('data-visual-parity-settled', '1')",
    'home reveal content hidden before animation freeze',
    '[data-visual-parity-settled="1"]',
    'home capture state lost after animation freeze',
    'home body text unexpectedly short before capture',
    'home horizontal overflow before capture',
    'hero capture content hidden or unsettled before animation freeze',
    'hero capture state lost after animation freeze',
    'animation-play-state: paused !important',
    'if (captureFailed > 0) process.exit(2);',
    'fs.copyFileSync(candidateFiles[index], file)',
    'Math.abs(item.opacity - original.opacity) > 0.005',
    'const ready = !pending && (decorative || (rendered && opacity >= 0.98))',
  ]) {
    if (!source.includes(marker)) problems.push(`missing fail-closed marker: ${marker}`);
  }

  if (/animation\s*:\s*none\s*!important/.test(source)) {
    problems.push('cancelling animations destroys settled forward-filled styles');
  }

  return problems;
}

const source = fs.readFileSync(SCREENSHOT_PATH, 'utf8');
const workflow = fs.readFileSync(WORKFLOW_PATH, 'utf8');

assert.deepEqual(validate(source), [], 'current screenshot pipeline must settle only proven-visible home reveal sections');
assert.match(workflow, /node scripts\/visual-parity-screenshot-settle-contract-test\.js --browser/, 'Visual Parity workflow must run the settle-order contract');

const mutations = [
  source.replace('await primeHomeRevealObservers(page, route);', '// mutation: per-section priming removed'),
  source.replace('await settleHomeRevealState(page, route);', '// mutation: settle removed'),
  source.replace('// Freeze only after observers', '// mutation: marker removed'),
  source.replace('await validateHomeCaptureState(page, route);', '// mutation: validation removed'),
  source.replace("element.setAttribute('data-visual-parity-settled', '1')", '// mutation: marker assignment removed'),
  source.replace('home reveal content hidden before animation freeze', 'home reveal warning only'),
  source.replace('const heroBefore = await settleHeroCaptureState(page, route);', '// mutation: hero settle removed'),
  source.replace('await validateHeroCaptureState(page, route, heroBefore);', '// mutation: hero validation removed'),
  source.replace('animation-play-state: paused !important', 'animation: none !important'),
  source.replace('if (captureFailed > 0) process.exit(2);', '// mutation: capture failure swallowed'),
  source.replace('fs.copyFileSync(candidateFiles[index], file)', 'void file'),
  source.replace('Math.abs(item.opacity - original.opacity) > 0.005', 'false'),
  source.replace('const ready = !pending && (decorative || (rendered && opacity >= 0.98))', 'const ready = !pending && rendered && opacity >= 0.98'),
];

mutations.forEach((mutation, index) => {
  assert.ok(validate(mutation).length > 0, `mutation ${index + 1} must be rejected`);
});

console.log('Visual parity screenshot settle contract: PASS (prime/order, fail-closed state, ' + mutations.length + ' mutations).');

// Run the actual production capture functions against browser fixtures, not a
// separately implemented approximation. The CI step runs after browser install.
if (process.argv.includes('--browser')) (async () => {
  const { settleHeroCaptureState, freezeCaptureAnimations, validateHeroCaptureState } = require('./visual-parity-screenshots.js');
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const fixture = `<!doctype html><style>
    .h-hero-title,.h-hero-tagline,.h-sacred-block,.h-hero-desc,.h-hero-search-wrap,.h-rule {
      opacity:0;animation:h-fade-up .1s .05s forwards;
    }
    .h-rule {height:1px;animation-name:h-fade-in}
    @keyframes h-fade-up {from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
    @keyframes h-fade-in {from{opacity:0}to{opacity:1}}
    [hidden]{display:none}
  </style><section class="h-hero"><p class="h-hero-tagline">Tagline</p><p class="h-sacred-block">Text</p><h1 class="h-hero-title">Heading</h1><p class="h-hero-desc">Description</p><div class="h-hero-search-wrap">Search</div><hr class="h-rule"><div hidden>Intentionally hidden</div></section>`;
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      try {
        await page.setContent(fixture);
        const initial = await settleHeroCaptureState(page, '/fixture/');
        assert.equal(initial.length, 6);
        // Negative control: the historical rule really destroys the rendered title.
        await page.addStyleTag({ content: '* { animation: none !important }' });
        assert.equal(await page.locator('.h-hero-title').evaluate(el => getComputedStyle(el).opacity), '0');
        await assert.rejects(validateHeroCaptureState(page, '/fixture/', initial), /hero capture state lost/);
        await page.setContent(fixture);
        const before = await settleHeroCaptureState(page, '/fixture/');
        await freezeCaptureAnimations(page);
        const after = await validateHeroCaptureState(page, '/fixture/', before);
        assert.equal(after.length, 6);
        assert(after.every(item => item.visible));
        assert.equal(await page.locator('[hidden]').evaluate(el => getComputedStyle(el).display), 'none');
        // Reproduce the actual biography false-red: another rule outside the hero
        // deliberately renders at .3. It must remain .3, not become opaque.
        await page.setContent(fixture + '<style>.archive-divider{animation:none;opacity:.3}</style><hr class="h-rule archive-divider">');
        const withDivider = await settleHeroCaptureState(page, '/biografii/');
        assert.equal(withDivider.length, 7);
        assert.equal(withDivider[6].opacity, 0.3);
        await freezeCaptureAnimations(page);
        const dividerAfter = await validateHeroCaptureState(page, '/biografii/', withDivider);
        assert.equal(dividerAfter[6].opacity, 0.3);
        await page.addStyleTag({ content: '.archive-divider{opacity:.6!important}' });
        await assert.rejects(validateHeroCaptureState(page, '/biografii/', withDivider), /hero capture state lost/);
        await page.setContent(fixture);
        const visibleHero = await settleHeroCaptureState(page, '/fixture/');
        await freezeCaptureAnimations(page);
        // A genuine product defect must stay red; the harness may not reveal it.
        await page.addStyleTag({ content: '.h-hero-title { opacity:0 !important }' });
        await assert.rejects(validateHeroCaptureState(page, '/fixture/', visibleHero), /hero capture state lost/);
        await page.setContent(fixture + '<style>.h-hero-title{animation:none;opacity:0}</style>');
        await assert.rejects(settleHeroCaptureState(page, '/fixture/', 500), /hidden or unsettled before/);
        console.log('Browser capture contract: PASS at ' + width + 'px (natural entry states, authored translucent rule, opacity drift red, old freeze red, pre/post hidden red).');
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
