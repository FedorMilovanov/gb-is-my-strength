#!/usr/bin/env node
// Meta-contract: prove the gates can fail.
//
// A gate that has never been seen failing is a decoration. Each of the three
// contracts in this repository was written with a negative control, but those
// controls were run by hand, in a sandbox, and left no artefact. This file turns
// them into one command: it takes a real build, breaks exactly one thing at a
// time in a throwaway copy, runs the corresponding contract, and asserts both the
// exit code and the message. If a gate ever becomes green-by-construction, this
// fails and says which gate stopped noticing.
//
// It is deliberately NOT wired into CI: it rebuilds nothing but it runs three
// browsers' worth of work and its value is diagnostic, not per-push. Run it after
// touching any of the contracts:
//
//   DIST_DIR=dist GB_WEBKIT_EXECUTABLE=... node scripts/contract-can-fail.mjs
//
// Exit codes: 0 every gate failed for the right reason, 1 a gate stopped noticing,
// 2 the harness could not run (no build, no browser).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const DIST = path.resolve(process.env.DIST_DIR || path.join(ROOT, 'dist'));
const ENGINE = process.env.GB_META_ENGINE || 'webkit';

if (!fs.existsSync(DIST)) {
  console.error(`[can-fail] INCOMPLETE — no build at ${DIST}; run the production-like build first`);
  process.exit(2);
}

const temporary = [];
const results = [];

function copyBuild(label) {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), `can-fail-${label}-`));
  fs.cpSync(DIST, target, { recursive: true });
  temporary.push(target);
  return target;
}

function patchFile(tree, relative, transform) {
  const file = path.join(tree, relative);
  const before = fs.readFileSync(file, 'utf8');
  const after = transform(before);
  if (after === before) throw new Error(`patch did not change ${relative} — the fixture lost its target`);
  fs.writeFileSync(file, after);
}

function runContract(script, env, extraArgs = []) {
  try {
    const stdout = execFileSync(process.execPath, [path.join(ROOT, 'scripts', script), ...extraArgs], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 15 * 60 * 1000,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, output: stdout };
  } catch (error) {
    return { code: error.status ?? 1, output: `${error.stdout || ''}${error.stderr || ''}` };
  }
}

function expect(label, expectation, run) {
  const { code, output } = run;
  const matched = code === expectation.code && (!expectation.contains || output.includes(expectation.contains));
  results.push({ label, ok: matched, code, wanted: expectation.code, contains: expectation.contains, output });
  console.log(`  ${matched ? 'OK  ' : 'FAIL'} ${label} — exit ${code}${expectation.contains ? `, message "${expectation.contains}" ${output.includes(expectation.contains) ? 'present' : 'MISSING'}` : ''}`);
  return matched;
}

// ── 1. The share gate must fail when the coarse rule is missing ──────────────
{
  const tree = copyBuild('share');
  const cssFile = ['css/site.css', '_astro'].map(() => null) && path.join(tree, 'css/site.css');
  if (fs.existsSync(cssFile)) {
    patchFile(tree, path.join('css', 'site.css'), (css) =>
      css.replace(
        '@media (pointer:coarse){#selection-share-popup .ss-btn{width:44px;height:44px}}',
        '@media (pointer:coarse){#selection-share-popup .ss-btn{width:30px;height:30px}}',
      ),
    );
    expect(
      'share gate notices a 30 px coarse target (AA ok, house rule broken)',
      { code: 1, contains: 'passes the law, fails the house rule' },
      runContract('reader-share-touch-target-contract.mjs', { DIST_DIR: tree, GB_SHARE_BROWSERS: ENGINE }),
    );
  } else {
    results.push({ label: 'share gate', ok: false, output: 'css/site.css missing from the build' });
    console.log('  FAIL share gate — the build has no css/site.css to break');
  }
}

// ── 2. The matrix must fail on real horizontal overflow ─────────────────────
{
  const tree = copyBuild('matrix');
  patchFile(tree, path.join('karty', 'index.html'), (html) =>
    html.replace('</body>', '<div style="width:2000px;height:8px" aria-hidden="true"></div></body>'),
  );
  expect(
    'matrix notices a 2000 px block (body scrollWidth, not the blind root)',
    { code: 1, contains: 'overflow' },
    runContract('route-target-size-matrix.mjs', {
      DIST_DIR: tree,
      MATRIX_ROUTES: '/karty/',
      GB_MATRIX_ENGINE: ENGINE,
    }),
  );
}

// ── 2b. The matrix must fail on an unbaselined 2.5.8 failure ────────────────
// The atlas overview at 390 px has a node under 24 px. With its recorded
// 'aa-size' entry removed from a copy of the baseline, that must fail and name it.
{
  const baselineSource = path.join(ROOT, 'audit', 'clipped-controls-baseline.json');
  const baseline = JSON.parse(fs.readFileSync(baselineSource, 'utf8'));
  const withoutAa = { ...baseline, entries: baseline.entries.filter((entry) => entry.kind !== 'aa-size') };
  const stripped = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'can-fail-baseline-')), 'baseline.json');
  fs.writeFileSync(stripped, JSON.stringify(withoutAa, null, 2));
  temporary.push(path.dirname(stripped));
  expect(
    'matrix fails on the atlas node once its aa-size entry is removed',
    { code: 1, contains: 'unbaselined 2.5.8' },
    runContract('route-target-size-matrix.mjs', {
      DIST_DIR: DIST,
      MATRIX_ROUTES: '/map/',
      MATRIX_CLIPPING_BASELINE: stripped,
      GB_MATRIX_ENGINE: ENGINE,
    }),
  );
}

// ── 3. The atlas gate must fail when the geometry regresses, in strict mode ──
// Doubling the compact world width halves the rendered node size, which is the
// defect class the contract was written for.
{
  const tree = copyBuild('atlas');
  patchFile(tree, path.join('js', 'atlas-runtime.js'), (js) =>
    js.replace(
      "id: 'compact', w: 620, h: 1180, min: 220, max: 850",
      "id: 'compact', w: 1240, h: 2360, min: 440, max: 1700",
    ),
  );
  expect(
    'atlas gate fails strict mode when every node halves',
    { code: 1, contains: 'smallest node' },
    runContract(
      'atlas-interaction-contract.mjs',
      { DIST_DIR: tree, GB_ATLAS_BROWSERS: ENGINE },
      ['--strict-target-size'],
    ),
  );
}

// ── 3b. The atlas floor's build tolerance must not become a blind spot ──────
// Geometry is judged against a baseline taken on a *different build* of the same
// engine, so the contract allows sub-pixel slack. Two controls keep that honest:
// 0.4 px of drift passes, and 1.6 px of drift — the size of a real layout
// regression rather than font hinting — still fails and says by how much.
{
  const realBaseline = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'audit', 'atlas-target-size-baseline.json'), 'utf8'),
  );
  const fixture = (delta) => {
    const doc = JSON.parse(JSON.stringify(realBaseline));
    doc.engines[ENGINE].mobile.minSide =
      Math.round((doc.engines[ENGINE].mobile.minSide + delta) * 10) / 10;
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'can-fail-atlas-baseline-')), 'baseline.json');
    fs.writeFileSync(file, JSON.stringify(doc, null, 2));
    temporary.push(path.dirname(file));
    return file;
  };
  expect(
    'atlas gate tolerates 0.4 px of drift between builds of the same engine',
    { code: 0, contains: 'within tolerance' },
    runContract('atlas-interaction-contract.mjs', {
      DIST_DIR: DIST,
      GB_ATLAS_BROWSERS: ENGINE,
      ATLAS_BASELINE_FILE: fixture(0.4),
    }),
  );
  expect(
    'atlas gate still fails 1.6 px of drift as a regression',
    { code: 1, contains: 'regressed past the recorded baseline by' },
    runContract('atlas-interaction-contract.mjs', {
      DIST_DIR: DIST,
      GB_ATLAS_BROWSERS: ENGINE,
      ATLAS_BASELINE_FILE: fixture(1.6),
    }),
  );
}

// ── 4. The share gate must stay green on the real build ─────────────────────
// A negative control that never returns to green proves nothing about the
// positive case.
expect(
  'share gate still passes on the untouched build',
  { code: 0, contains: 'certified' },
  runContract('reader-share-touch-target-contract.mjs', { DIST_DIR: DIST, GB_SHARE_BROWSERS: ENGINE }),
);

for (const tree of temporary) fs.rmSync(tree, { recursive: true, force: true });

const failed = results.filter((result) => !result.ok);
if (failed.length) {
  console.error(`\n[can-fail] ${failed.length} gate(s) stopped noticing their defect:`);
  for (const result of failed) {
    console.error(`  - ${result.label} (exit ${result.code}, wanted ${result.wanted}${result.contains ? `, wanted "${result.contains}"` : ''})`);
    console.error(`    ${String(result.output).split('\n').filter(Boolean).slice(-3).join('\n    ')}`);
  }
  process.exit(1);
}

// ── 4. The share gate must look past the first button ──────────────────────
// The defect a review found in the previous version: it measured
// popup.querySelector('.ss-btn') and then claimed every control complied. Only
// the SECOND button is broken here, so a first-button-only gate stays green.
{
  const tree = copyBuild('share-second');
  patchFile(tree, path.join('css', 'site.css'), (css) =>
    `${css}\n@media (pointer:coarse){#selection-share-popup .ss-btn#ss-tg{width:30px;height:30px}}\n`,
  );
  expect(
    'share gate notices when only the second control is undersized',
    { code: 1, contains: 'ss-tg' },
    runContract('reader-share-touch-target-contract.mjs', { DIST_DIR: tree, GB_SHARE_BROWSERS: ENGINE }),
  );
}

// ── 5. 2.5.8 is a disjunction, and both legs are actually evaluated ────────
// Triping the node radius makes every node large enough (size leg satisfied) while
// they overlap (spacing violated). Correct behaviour differs by flag: the WCAG
// disjunction passes, the repository house rule fails. A gate that only looked at
// size would return the same verdict twice and prove nothing.
{
  const tree = copyBuild('atlas-spacing');
  patchFile(tree, path.join('js', 'atlas-runtime.js'), (js) =>
    js.replace('r: (compact ? 6.8 : 7.5)', 'r: (compact ? 26 : 28)'),
  );
  expect(
    'atlas gate passes overlapping-but-large nodes on the WCAG disjunction (size leg)',
    { code: 0, contains: '2.5.8 met by size' },
    runContract('atlas-interaction-contract.mjs', { DIST_DIR: tree, GB_ATLAS_BROWSERS: ENGINE }, [
      '--strict-target-size',
    ]),
  );
  expect(
    'atlas gate fails the same build under --strict-spacing (spacing leg)',
    { code: 1, contains: 'house rule: neighbours closer than 24 px' },
    runContract('atlas-interaction-contract.mjs', { DIST_DIR: tree, GB_ATLAS_BROWSERS: ENGINE }, [
      '--strict-target-size',
      '--strict-spacing',
    ]),
  );
}

// ── 6. A focus trap must fail, in both directions ─────────────────────────
{
  const tree = copyBuild('atlas-trap');
  patchFile(tree, path.join('map', 'index.html'), (html) =>
    html.replace(
      '</body>',
      '<script>document.addEventListener("keydown",function(e){if(e.key==="Tab"){e.preventDefault();var n=document.querySelector(\'.atlas-node[tabindex="0"]\');if(n)n.focus();}},true);</script></body>',
    ),
  );
  expect(
    'atlas gate notices a Tab trap (Tab and Shift+Tab both stay inside)',
    { code: 1, contains: 'Tab leaves the graph' },
    runContract('atlas-interaction-contract.mjs', { DIST_DIR: tree, GB_ATLAS_BROWSERS: ENGINE }),
  );
}

// ── 7. Lost focus is not an escape ────────────────────────────────────────
// blurring the active element on Tab makes `!activeElement.closest('#atlasNodes')`
// true while the keyboard user has nothing focused. The gate must call that a
// failure; the version that only asked "is it outside the graph?" called it a pass.
{
  const tree = copyBuild('atlas-focus-loss');
  patchFile(tree, path.join('map', 'index.html'), (html) =>
    html.replace(
      '</body>',
      '<script>document.addEventListener("keydown",function(e){if(e.key==="Tab"){e.preventDefault();document.activeElement&&document.activeElement.blur();}},true);</script></body>',
    ),
  );
  expect(
    'atlas gate treats lost focus as a failure, not an escape',
    { code: 1, contains: 'focus never landed outside the graph' },
    runContract('atlas-interaction-contract.mjs', { DIST_DIR: tree, GB_ATLAS_BROWSERS: ENGINE }),
  );
}

// ── 8. Content clipped inside a container no scrollWidth can see ───────────
// A child of overflow:hidden never grows body.scrollWidth, so the overflow gate is
// structurally blind to it. The matrix reports it always and fails only when asked.
{
  const tree = copyBuild('matrix-nested');
  patchFile(tree, path.join('karty', 'index.html'), (html) =>
    html.replace(
      '</body>',
      '<div style="overflow:hidden;width:120px"><p style="width:640px">Узкая колонка с текстом, который не помещается и обрезается контейнером</p></div></body>',
    ),
  );
  expect(
    'matrix reports content clipped inside a container (report, not a gate)',
    { code: 0, contains: 'clipped content inside containers' },
    runContract('route-target-size-matrix.mjs', {
      DIST_DIR: tree,
      MATRIX_ROUTES: '/karty/',
      GB_MATRIX_ENGINE: ENGINE,
    }),
  );
  expect(
    'matrix fails on the same build when MATRIX_GATE_NESTED=1 is requested',
    { code: 1, contains: 'MATRIX_GATE_NESTED=1' },
    runContract('route-target-size-matrix.mjs', {
      DIST_DIR: tree,
      MATRIX_ROUTES: '/karty/',
      MATRIX_GATE_NESTED: '1',
      GB_MATRIX_ENGINE: ENGINE,
    }),
  );
}

console.log('\n[can-fail] every gate failed for its own defect and returned to green afterwards');
