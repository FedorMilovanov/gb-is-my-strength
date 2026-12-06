#!/usr/bin/env node
'use strict';
// A03 independent verification of the published-geometry visibility witness.
//
// The witness is a pixel delta on the published standalone SVG: for every governed
// corridor path and its label the exporter captures the element region, hides exactly
// that element and captures again. A geometry that is clipped away, drawn under an
// opaque layer (the cartouche plate) or absent produces no delta and fails the export.
//
// This harness builds a disposable patched copy from the exact #2448 base tree, seeds a
// real publication, calibrates the anti-aliasing noise floor, and then runs the negative
// fixtures the owner asked for:
//   1. geometry fully outside the sheet;
//   2. bbox intersects the sheet, but the outline is hidden under the cartouche plate
//      (the bbox-only false positive);
//   3/4/5. label clipped by the sheet edge, label hidden under the cartouche, label
//      fully outside the sheet.
// Every failure must keep the previous trio byte for byte and leave no .stage-*/.bak-*.
//
// Usage:
//   GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-export-visibility-verify.cjs \
//     <base-snapshot> <evidence-dir>
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const { PNG } = require('pngjs');

const [baseArg, evidenceArg] = process.argv.slice(2);
const executablePath = process.env.GB_PLAYWRIGHT_CHROMIUM;
if (!baseArg || !evidenceArg || !executablePath) {
  console.error('Usage: GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-export-visibility-verify.cjs <base-snapshot> <evidence-dir>');
  process.exit(2);
}
const BASE = path.resolve(baseArg);
const EVIDENCE = path.resolve(evidenceArg);
const HERE = __dirname;
const PATCHES = path.join(HERE, 'patches');
const AA_NOISE = 24;
const SLUG = 'ishod';
const TRIO = [`${SLUG}.svg`, `${SLUG}-preview.png`, `${SLUG}-hires.png`];
const AUTHORITY = path.join('karty', SLUG, 'pihahiroth-authority.json');

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
};

const FIXTURES = [
  {
    name: 'geometry-outside-sheet',
    spec: { d: 'M5000,5000 L5100,5000 L5100,5100 Z' },
    expect: 'PH-CAND-NORTH path: outside sheet viewBox'
  },
  {
    name: 'geometry-behind-cartouche-bbox-only',
    spec: { d: 'M100,560 L300,560 L300,640 L100,640 Z' },
    expect: 'PH-CAND-NORTH path: not painted in published SVG'
  },
  {
    name: 'label-clipped-by-sheet-edge',
    spec: { labelPos: [20, 900] },
    expect: 'PH-CAND-NORTH label: clipped by sheet viewBox'
  },
  {
    name: 'label-behind-cartouche',
    spec: { labelPos: [200, 600] },
    expect: 'PH-CAND-NORTH label: not painted in published SVG'
  },
  {
    name: 'label-outside-sheet',
    spec: { labelPos: [2000, 900] },
    expect: 'PH-CAND-NORTH label: outside sheet viewBox'
  }
];

function pngDelta(aBuf, bBuf) {
  const a = PNG.sync.read(aBuf);
  const b = PNG.sync.read(bBuf);
  if (a.width !== b.width || a.height !== b.height) return -1;
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i] - b.data[i]) > AA_NOISE ||
        Math.abs(a.data[i + 1] - b.data[i + 1]) > AA_NOISE ||
        Math.abs(a.data[i + 2] - b.data[i + 2]) > AA_NOISE) changed++;
  }
  return changed;
}

async function calibrateNoise() {
  // Same-page repeat capture of a real sheet: any difference would be pure capture noise.
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1536, height: 960 }, deviceScaleFactor: 1 });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f5edd8"/><path d="M10,10 C40,20 60,20 90,10 L90,90 L10,90 Z" fill="#7a5" fill-opacity=".26" stroke="#584c3d" stroke-width="1.5"/><text x="50" y="60" font-family="Georgia,serif" font-size="9">шум</text></svg>`;
  await page.setContent(`<body style="margin:0">${svg}</body>`, { waitUntil: 'load' });
  const clip = { x: 0, y: 0, width: 400, height: 300 };
  const a = await page.screenshot({ clip });
  const b = await page.screenshot({ clip });
  await browser.close();
  return { repeatCaptureDelta: pngDelta(a, b), aaNoiseThreshold: AA_NOISE };
}

(async () => {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'a03-visibility-'));
  const work = path.join(workRoot, 'snapshot');
  fs.cpSync(BASE, work, { recursive: true });

  const report = {
    generatedAt: new Date().toISOString(),
    node: process.version,
    base: BASE,
    work,
    patches: {},
    noise: null,
    positiveControl: null,
    fixtures: [],
    pass: false
  };

  // 1. Apply the three handoff patches in order; helpers refuse anything unexpected.
  for (const helper of ['apply-a03-corridor-gate.sh', 'apply-a03-export-transaction.sh', 'apply-a03-export-visibility.sh']) {
    const r = run('bash', [path.join(PATCHES, helper), work], work);
    report.patches[helper] = { exit: r.code, stdout: r.stdout.trim(), stderr: r.stderr.trim() };
    if (r.code !== 0) { console.error(`patch ${helper} failed:\n${r.stderr}`); fs.writeFileSync(path.join(EVIDENCE, 'export-visibility-verification.json'), JSON.stringify(report, null, 1)); process.exit(1); }
  }
  report.patchedFiles = {
    'scripts/lib/atlas-effective-route.js': sha256(path.join(work, 'scripts/lib/atlas-effective-route.js')),
    'scripts/atlas-export-sheet.js': sha256(path.join(work, 'scripts/atlas-export-sheet.js'))
  };
  // Applying the visibility helper twice must be refused.
  const again = run('bash', [path.join(PATCHES, 'apply-a03-export-visibility.sh'), work], work);
  report.patches['apply-a03-export-visibility.sh (repeat)'] = { exit: again.code, stderr: again.stderr.trim() };

  // 2. Noise calibration before any export.
  report.noise = await calibrateNoise();

  // 3. Positive control: the real authority must publish the full trio.
  const outDir = path.join(work, 'images/atlas-export');
  const exportOnce = () => run(process.execPath, ['scripts/atlas-export-sheet.js', SLUG], work);
  const trioState = () => Object.fromEntries(TRIO.map((n) => {
    const file = path.join(outDir, n);
    return [n, fs.existsSync(file) ? { bytes: fs.statSync(file).size, sha256: sha256(file) } : null];
  }));
  const leftovers = () => fs.readdirSync(outDir).filter((n) => n.startsWith('.stage-') || /\.bak-\d+$/.test(n));

  const seed = exportOnce();
  report.positiveControl = {
    exit: seed.code,
    stderr: seed.stderr.trim(),
    stdout: seed.stdout.trim().split('\n').slice(-2).join(' | '),
    trio: trioState(),
    leftovers: leftovers()
  };
  if (seed.code !== 0) {
    console.error('positive control failed:\n' + seed.stderr);
    fs.writeFileSync(path.join(EVIDENCE, 'export-visibility-verification.json'), JSON.stringify(report, null, 1));
    process.exit(1);
  }
  const seeded = JSON.stringify(trioState());

  // 4. Negative fixtures, each on a restored authority.
  const authorityPath = path.join(work, AUTHORITY);
  const pristine = fs.readFileSync(authorityPath, 'utf8');
  for (const fixture of FIXTURES) {
    fs.writeFileSync(authorityPath, pristine);
    const authority = JSON.parse(pristine);
    const corridor = authority.corridors.find((c) => c.featureId === 'PH-CAND-NORTH');
    Object.assign(corridor, fixture.spec);
    fs.writeFileSync(authorityPath, JSON.stringify(authority, null, 1));

    const result = exportOnce();
    const state = trioState();
    report.fixtures.push({
      name: fixture.name,
      spec: fixture.spec,
      exit: result.code,
      diagnostic: (result.stderr.match(/Visibility: .*$/m) || [''])[0].trim(),
      expectedDiagnostic: fixture.expect,
      diagnosticMatches: (result.stderr || '').includes(fixture.expect),
      trioPreservedByteForByte: JSON.stringify(state) === seeded,
      leftovers: leftovers(),
      pass: result.code === 1 && (result.stderr || '').includes(fixture.expect) && JSON.stringify(state) === seeded && leftovers().length === 0
    });
  }

  // 5. Restore the real authority and republish.
  fs.writeFileSync(authorityPath, pristine);
  const final = exportOnce();
  report.finalExport = {
    exit: final.code,
    trio: trioState(),
    leftovers: leftovers(),
    svgStable: (trioState())[`${SLUG}.svg`]?.sha256 === JSON.parse(seeded)[`${SLUG}.svg`]?.sha256
  };

  report.pass = report.positiveControl.exit === 0
    && report.fixtures.every((f) => f.pass)
    && report.finalExport.exit === 0
    && report.finalExport.leftovers.length === 0
    && report.finalExport.svgStable
    && report.noise.repeatCaptureDelta === 0
    && report.patches['apply-a03-export-visibility.sh (repeat)'].exit === 1;

  fs.writeFileSync(path.join(EVIDENCE, 'export-visibility-verification.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({
    noise: report.noise,
    positiveControl: { exit: report.positiveControl.exit, leftoverCount: report.positiveControl.leftovers.length },
    fixtures: report.fixtures.map((f) => ({ name: f.name, exit: f.exit, diagnosticMatches: f.diagnosticMatches, trioPreserved: f.trioPreservedByteForByte, leftovers: f.leftovers.length, pass: f.pass })),
    finalExport: { exit: report.finalExport.exit, svgStable: report.finalExport.svgStable },
    repeatApplyRefused: report.patches['apply-a03-export-visibility.sh (repeat)'].exit === 1,
    pass: report.pass
  }, null, 1));
  console.log('Evidence: ' + path.join(EVIDENCE, 'export-visibility-verification.json'));
  process.exit(report.pass ? 0 : 1);
})();
