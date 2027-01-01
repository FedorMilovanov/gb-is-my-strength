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
  const prime = source.indexOf('await primeRevealObservers(page, route);');
  const settle = source.indexOf('const revealsBefore = await settleRevealState(page, route);');
  const heroSettle = source.indexOf('const heroBefore = await settleHeroCaptureState(page, route);');
  const freeze = source.indexOf('// Freeze only after observers');
  const freezeCall = source.indexOf('await freezeCaptureAnimations(page);');
  const heroValidate = source.indexOf('await validateHeroCaptureState(page, route, heroBefore);');
  const validateCapture = source.indexOf('await validateRevealCaptureState(page, route, revealsBefore);');
  const mediaSettle = source.indexOf('const mediaBefore = await settleMediaCaptureState(page, route);');
  const mediaValidate = source.indexOf('await validateMediaCaptureState(page, route, mediaBefore);');
  const screenshot = source.indexOf('await page.screenshot({ path: outFile');

  if (warm === -1) problems.push('warm-scroll marker missing');
  if (prime === -1) problems.push('per-section observer priming call missing');
  if (settle === -1) problems.push('route reveal settle call missing');
  if (freeze === -1) problems.push('post-settle animation freeze marker missing');
  if (validateCapture === -1) problems.push('post-freeze route capture validation missing');
  if (screenshot === -1) problems.push('screenshot call missing');
  if (heroSettle === -1 || freezeCall === -1 || heroValidate === -1) problems.push('hero pre/post capture guard missing');
  if (!(heroSettle < mediaSettle && mediaSettle < freezeCall && heroValidate < mediaValidate && mediaValidate < screenshot)) problems.push('media readiness must be proven before freeze and revalidated before PNG');
  if (![warm, prime, settle, heroSettle, freeze, freezeCall, validateCapture, heroValidate, screenshot].some((index) => index === -1)
      && !(warm < prime && prime < settle && settle < heroSettle && heroSettle < freeze && freeze < freezeCall && freezeCall < validateCapture && validateCapture < heroValidate && heroValidate < screenshot)) {
    problems.push('required order is warm-scroll → per-section prime → settle → freeze → validate → screenshot');
  }

  for (const marker of [
    "document.querySelectorAll('.h-reveal')",
    "element.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' })",
    'await page.waitForFunction(revealCaptureProbe,',
    'reveal content hidden before animation freeze',
    'reveal capture state lost after animation freeze',
    'after.total !== before.total',
    'item.transform !== original.transform',
    'home reveal inventory incomplete before capture',
    'home body text unexpectedly short before capture',
    'home horizontal overflow before capture',
    'hero capture content hidden or unsettled before animation freeze',
    'hero capture state lost after animation freeze',
    'animation-play-state: paused !important',
    'if (captureFailed > 0) process.exit(2);',
    'io.copyFileSync(chosenFiles[index], file)',
    'best = await captureBestPair(',
    'throw new Error(\'capture pair failed: ',
    'Math.abs(item.opacity - original.opacity) > 0.005',
    'const ready = !pending && (decorative || (rendered && opacity >= 0.98))',
    'media not ready before capture',
    'media decode failed before capture',
    'await images[index].decode()',
    'assertMediaCaptureState(route, before, after)',
  ]) {
    if (!source.includes(marker)) problems.push(`missing fail-closed marker: ${marker}`);
  }

  if (/animation\s*:\s*none\s*!important/.test(source)) {
    problems.push('cancelling animations destroys settled forward-filled styles');
  }

  if (/data-visual-parity-settled|\.classList\.add\(['"]h-in['"]\)/.test(source)) {
    problems.push('capture must not manufacture reveal visibility');
  }
  const primeSource = source.slice(source.indexOf('async function primeRevealObservers('), source.indexOf('function revealCaptureProbe('));
  if (/if\s*\(route\s*!==\s*['"]\/['"]\)/.test(primeSource)) problems.push('priming must cover non-home routes');

  const opacityComparison = 'Math.abs(item.opacity - original.opacity) > 0.005';
  for (const [start, end] of [['async function validateRevealCaptureState(', '// Measure real authored entry effects;'], ['async function validateHeroCaptureState(', 'async function screenshot(']]) {
    if (!source.slice(source.indexOf(start), source.indexOf(end)).includes(opacityComparison)) problems.push('missing exact opacity comparison: ' + start);
  }
  return problems;
}

const source = fs.readFileSync(SCREENSHOT_PATH, 'utf8');
const workflow = fs.readFileSync(WORKFLOW_PATH, 'utf8');

assert.deepEqual(validate(source), [], 'current screenshot pipeline must settle real reveal sections on every applicable route');
assert.match(workflow, /node scripts\/visual-parity-screenshot-settle-contract-test\.js --browser/, 'Visual Parity workflow must run the settle-order contract');

const mutations = [
  source.replace('await primeRevealObservers(page, route);', '// mutation: per-section priming removed'),
  source.replace('const revealsBefore = await settleRevealState(page, route);', '// mutation: settle removed'),
  source.replace('// Freeze only after observers', '// mutation: marker removed'),
  source.replace('await validateRevealCaptureState(page, route, revealsBefore);', '// mutation: validation removed'),
  source.replace('async function primeRevealObservers(page, route) {', "async function primeRevealObservers(page, route) { if (route !== '/') return null;"),
  source.replace('reveal content hidden before animation freeze', 'reveal warning only'),
  source.replace('element.scrollIntoView(', "element.classList.add('h-in'); element.scrollIntoView("),
  source.replace('after.total !== before.total', 'false'),
  source.replace('item.transform !== original.transform', 'false'),
  source.replace('const heroBefore = await settleHeroCaptureState(page, route);', '// mutation: hero settle removed'),
  source.replace('await validateHeroCaptureState(page, route, heroBefore);', '// mutation: hero validation removed'),
  source.replace('animation-play-state: paused !important', 'animation: none !important'),
  source.replace('if (captureFailed > 0) process.exit(2);', '// mutation: capture failure swallowed'),
  source.replace('io.copyFileSync(chosenFiles[index], file)', 'void file'),
  source.replace('best = await captureBestPair(', 'best = await unverifiedCapture('),
  source.replace('Math.abs(item.opacity - original.opacity) > 0.005', 'false'),
  source.replace('|| Math.abs(item.opacity - original.opacity) > 0.005;\n  })) {', '|| false;\n  })) {'),
  source.replace('const ready = !pending && (decorative || (rendered && opacity >= 0.98))', 'const ready = !pending && rendered && opacity >= 0.98'),
  source.replace('const mediaBefore = await settleMediaCaptureState(page, route);', '// removed media settle'),
  source.replace('await validateMediaCaptureState(page, route, mediaBefore);', '// removed media revalidation'),
  source.replace('await images[index].decode()', 'void images[index]'),
];

mutations.forEach((mutation, index) => {
  assert.ok(validate(mutation).length > 0, `mutation ${index + 1} must be rejected`);
});

console.log('Visual parity screenshot settle contract: PASS (prime/order, fail-closed state, ' + mutations.length + ' mutations).');

async function testCapturePublication(captureBestPair) {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-capture-publication-'));
  const files = ['legacy.png', 'dist.png', 'diff.png'].map(name => path.join(dir, name));
  const assertClean = expected => {
    assert.deepEqual(fs.readdirSync(dir).sort(), expected.slice().sort());
  };
  const writeAttempt = async (candidateFiles, attempt) => {
    candidateFiles.forEach((file, index) => fs.writeFileSync(file, `${attempt}:${index}`));
    return { diffPct: attempt === 1 ? 2 : 1 };
  };
  try {
    const best = await captureBestPair(files, 3, 1, writeAttempt);
    assert.deepEqual(best, { diffPct: 1, selectedAttempt: 2, attempts: 2 });
    assert.deepEqual(files.map(file => fs.readFileSync(file, 'utf8')), ['2:0', '2:1', '2:2']);
    assertClean(files.map(file => path.basename(file)));
    const first = await captureBestPair(files, 2, 0, async (candidateFiles, attempt) => {
      if (attempt === 2) throw new Error('capture retry failed');
      return writeAttempt(candidateFiles, attempt);
    });
    assert.deepEqual(first, { diffPct: 2, selectedAttempt: 1, attempts: 2 });
    assert.deepEqual(files.map(file => fs.readFileSync(file, 'utf8')), ['1:0', '1:1', '1:2']);
    const immediate = await captureBestPair(files, 3, 1, writeAttempt, fs, true);
    assert.deepEqual(immediate, { diffPct: 2, selectedAttempt: 1, attempts: 1 },
      'stop after the first valid diagnostic pair even above threshold');
    const diagnostic = await captureBestPair(files, 3, 1, async (candidateFiles, attempt) => {
      if (attempt === 1) throw new Error('transient capture failure');
      return writeAttempt(candidateFiles, 1);
    }, fs, true);
    assert.deepEqual(diagnostic, {
      diffPct: 2, selectedAttempt: 2, attempts: 2,
      attemptFailures: [{ attempt: 1, message: 'transient capture failure' }],
    },
      'retry a failed capture, never retry a valid diagnostic difference');
    for (const failAt of [1, 2, 3]) {
      let copies = 0;
      let attempts = 0;
      const io = { ...fs, copyFileSync(from, to) {
        if (++copies === failAt) throw Object.assign(new Error('injected EIO'), { code: 'EIO' });
        return fs.copyFileSync(from, to);
      } };
      await assert.rejects(captureBestPair(files, 3, 1, async (...args) => {
        attempts++;
        assert(files.every(file => !fs.existsSync(file)), 'no publication before selection');
        return writeAttempt(...args);
      }, io), /capture pair failed: injected EIO/);
      assert.equal(attempts, 2);
      assert.equal(copies, failAt);
      assertClean([]);
    }
    await assert.rejects(captureBestPair(files, 2, 1, async candidateFiles => {
      fs.writeFileSync(candidateFiles[0], 'partial');
      throw new Error('all captures failed');
    }), /capture pair failed: all captures failed/);
    assertClean([]);
    console.log('Capture publication contract: PASS (best attempt, failed retry, EIO on each final file, all captures failed; no mixed or partial evidence).');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function testDiagnosticCapture() {
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gb-pixel-diagnostic-'));
  try {
    for (const [side, color, height] of [['legacy', 'black', 1000], ['dist', 'white', 2000]]) {
      fs.mkdirSync(path.join(dir, side, 'changed'), { recursive: true });
      fs.writeFileSync(path.join(dir, side, 'changed', 'index.html'),
        `<!doctype html><style>body{margin:0;background:${color};height:${height}px}</style>`);
    }
    const result = spawnSync(process.execPath, [SCREENSHOT_PATH, '--warn-only',
      '--legacy', path.join(dir, 'legacy'), '--dist', path.join(dir, 'dist'),
      '--routes', '/changed/,/missing/', '--out', dir], {
      encoding: 'utf8', env: { ...process.env, GITHUB_EVENT_NAME: 'pull_request' },
    });
    assert.equal(result.status, 2, result.stdout + result.stderr);
    const summary = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8'));
    assert.equal(summary.aboveThreshold, 2);
    assert.equal(summary.captureFailed, 2);
    assert.equal(summary.failed, 2, 'only broken captures count as diagnostic failures');
    for (const viewport of ['desktop', 'mobile']) {
      const changed = summary.routes[0].viewports[viewport];
      assert.equal(changed.distCoveragePct, 50);
      // A real browser may recover from a capture error. A valid difference
      // must still stop immediately, with evidence for every earlier failure.
      assert.ok(Number.isInteger(changed.attempts) && changed.attempts >= 1 && changed.attempts <= 3);
      assert.equal(changed.selectedAttempt, changed.attempts);
      const failures = changed.attemptFailures ?? [];
      assert.equal(failures.length, changed.attempts - 1);
      failures.forEach((failure, index) => {
        assert.equal(failure.attempt, index + 1);
        assert.ok(failure.message.trim());
      });
      assert.equal(changed.withinThreshold, false);
      assert.equal(changed.pass, true);
      assert.match(summary.routes[1].viewports[viewport].error, /HTTP 404 .*\/missing\//);
    }
    assert.deepEqual(fs.readdirSync(path.join(dir, 'missing')), []);
    console.log('Diagnostic capture contract: PASS (partial coverage, valid drift, matched HTTP 404).');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// Run the actual production capture functions against browser fixtures, not a
// separately implemented approximation. The CI step runs after browser install.
if (process.argv.includes('--browser')) (async () => {
  const { captureBestPair, primeRevealObservers, settleRevealState, validateRevealCaptureState, settleHeroCaptureState, freezeCaptureAnimations, validateHeroCaptureState, settleMediaCaptureState, validateMediaCaptureState } = require('./visual-parity-screenshots.js');
  await testCapturePublication(captureBestPair);
  testDiagnosticCapture();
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
        // Real IntersectionObserver, not an injected class or opacity override.
        await page.setContent(`<!doctype html><style>
          html{scroll-behavior:smooth} .spacer{height:1600px}
          .h-reveal{min-height:180px;opacity:0;transform:translateY(18px);transition:opacity .12s,transform .12s}
          .h-reveal.h-in{opacity:1;transform:translateY(0)} [hidden]{display:none}
        </style><div class="spacer"></div><section id="shelf" class="h-reveal">Shelf</section>
        <div class="spacer"></div><section id="stats" class="h-reveal">Stats</section>
        <section class="h-reveal" hidden>Optional hidden content</section>
        <script>window.revealed=[];const io=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){window.revealed.push(entry.target.id);entry.target.classList.add('h-in');io.unobserve(entry.target)}}},{threshold:.08,rootMargin:'0px 0px -40px 0px'});document.querySelectorAll('.h-reveal').forEach(el=>io.observe(el));</script>`);
        await assert.rejects(settleRevealState(page, '/hard-texts/', 250), /reveal content hidden before/);
        await primeRevealObservers(page, '/hard-texts/');
        const revealed = await settleRevealState(page, '/hard-texts/');
        assert.equal(revealed.total, 2);
        assert.deepEqual((await page.evaluate(() => window.revealed)).sort(), ['shelf', 'stats']);
        await freezeCaptureAnimations(page);
        const settled = await validateRevealCaptureState(page, '/hard-texts/', revealed);
        assert.equal(settled.hidden.length, 0);
        assert.equal(await page.locator('[hidden]').evaluate(el => getComputedStyle(el).display), 'none');
        await page.locator('#stats').evaluate(el => el.classList.remove('h-in'));
        await assert.rejects(validateRevealCaptureState(page, '/hard-texts/', revealed), /reveal capture state lost/);
        // Actual image elements: load/decode failure, hidden cover, optional
        // closed media and post-freeze source drift must not be a green capture.
        const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24"><rect width="32" height="24" fill="red"/></svg>');
        const cover = '<div class="h-featured-img-wrap" style="width:160px;height:120px"><img id="cover" width="160" height="120" src="' + image + '"></div>';
        await page.setContent(cover + '<div hidden><img src="data:image/png;base64,invalid"></div>');
        const media = await settleMediaCaptureState(page, '/fixture/', true, 1000);
        assert.equal(media.images.length, 1);
        assert.equal(media.images[0].cover, true);
        await freezeCaptureAnimations(page);
        await validateMediaCaptureState(page, '/fixture/', media, true);
        await page.locator('#cover').evaluate(img => img.style.opacity = '0');
        await assert.rejects(validateMediaCaptureState(page, '/fixture/', media, true), /media capture state changed/);
        await assert.rejects(settleMediaCaptureState(page, '/fixture/', true, 250), /media not ready/);
        await page.setContent(cover.replace(image, 'data:image/png;base64,invalid'));
        await assert.rejects(settleMediaCaptureState(page, '/fixture/', true, 250), /media not ready/);
        await page.setContent(cover);
        await page.locator('#cover').evaluate(img => { img.decode = () => Promise.reject(new Error('decode failure fixture')); });
        await assert.rejects(settleMediaCaptureState(page, '/fixture/', true, 1000), /media decode failed/);
        await page.setContent(cover);
        const intact = await settleMediaCaptureState(page, '/fixture/', true, 1000);
        await page.locator('#cover').evaluate(img => img.src = 'data:image/png;base64,invalid');
        await assert.rejects(validateMediaCaptureState(page, '/fixture/', intact, true), /media capture state changed/);
        await page.setContent('<img width="40" height="40" data-broken-ok="1" src="data:image/png;base64,invalid">');
        assert.equal((await settleMediaCaptureState(page, '/fixture/', true, 1000)).images.length, 1);
        await page.setContent(cover.replace('id="cover"', 'id="cover" data-broken-ok="1"').replace(image, 'data:image/png;base64,invalid'));
        await assert.rejects(settleMediaCaptureState(page, '/fixture/', true, 250), /media not ready/);
        console.log('Media capture contract: PASS at ' + width + 'px (decoded cover, hidden optional, missing/broken cover, decode rejection, post-freeze drift, scoped explicit exemption).');
        // Keep Home's stricter inventory and body contract as a real witness.
        await page.setContent('<section class="h-reveal" style="opacity:1">one</section>');
        await assert.rejects(settleRevealState(page, '/', 300), /home reveal inventory incomplete/);
        await page.setContent('<style>body{margin:0}.h-reveal{height:100px;opacity:1}</style>' + Array.from({ length: 6 }, (_, index) => '<section class="h-reveal" id="h' + index + '">' + 'word '.repeat(180) + '</section>').join(''));
        const homeBefore = await settleRevealState(page, '/');
        assert.equal(homeBefore.total, 6);
        await freezeCaptureAnimations(page);
        assert.equal((await validateRevealCaptureState(page, '/', homeBefore)).total, 6);
        console.log('Browser capture contract: PASS at ' + width + 'px (entry animations, authored translucent rule, opacity drift, hidden-title controls, non-home real observer, hidden-section controls, Home inventory).');
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
