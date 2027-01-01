#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'visual-parity-baseline.js');
const FACADE_GUARD = path.join(ROOT, 'scripts', 'series-reader-facade-regression-test.js');
const VISUAL_CONTRACT = path.join(ROOT, 'scripts', 'visual-parity-contract.js');
const WORKFLOW = path.join(ROOT, '.github', 'workflows', 'visual-parity.yml');
const POLICY_FILE = path.join(ROOT, 'data', 'visual-parity-baseline.json');
const ARTICLES_PROFILE = path.join(ROOT, 'data', 'route-profiles', 'articles.json');
const BAPTISTY_PROFILE = path.join(ROOT, 'data', 'route-profiles', 'baptisty-rossii.json');
const HARD_TEXTS_PROFILE = path.join(ROOT, 'data', 'route-profiles', 'hard-texts.json');
const KARTY_PROFILE = path.join(ROOT, 'data', 'route-profiles', 'karty.json');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-visual-policy-'));

function write(name, value) {
  const file = path.join(temp, name);
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  return file;
}

function run(summary, baseline, extra = []) {
  const summaryFile = write(`summary-${Math.random()}.json`, summary);
  const baselineFile = write(`baseline-${Math.random()}.json`, baseline);
  return spawnSync(process.execPath, [SCRIPT, '--summary', summaryFile, '--baseline', baselineFile, ...extra], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}

const nativeSummary = {
  requestedRoutes: ['/native/'],
  routes: [{ route: '/native/', viewports: { desktop: { diffPct: 37.5 }, mobile: { diffPct: 52.25 } } }],
};
const nativeBaseline = {
  tolerancePct: 0.5,
  routeModes: {
    '/native/': {
      mode: 'native-contract',
      reason: 'The retired legacy document is not the production render owner.',
      requiredGuards: [
        'scripts/articles-visual-parity-audit.js',
        'scripts/public-surface-browser-matrix.mjs',
      ],
    },
  },
  routes: { '/native/': { desktop: 0, mobile: 0 } },
};
const native = run(nativeSummary, nativeBaseline);
assert.strictEqual(native.status, 0, `native-contract must delegate instead of failing legacy diff:\n${native.stdout}\n${native.stderr}`);
assert.match(native.stdout, /native-contract; legacy diff is diagnostic only/);

const missingGuard = run(nativeSummary, {
  ...nativeBaseline,
  routeModes: {
    '/native/': {
      ...nativeBaseline.routeModes['/native/'],
      requiredGuards: ['scripts/articles-visual-parity-audit.js', 'scripts/does-not-exist.js'],
    },
  },
});
assert.strictEqual(missingGuard.status, 1, 'native-contract with a fake guard path must fail');
assert.match(`${missingGuard.stdout}\n${missingGuard.stderr}`, /guard file does not exist/);

const legacySummary = {
  requestedRoutes: ['/legacy/'],
  routes: [{ route: '/legacy/', viewports: { desktop: { diffPct: 2 }, mobile: { diffPct: 0 } } }],
};
const legacyBaseline = { tolerancePct: 0.5, routes: { '/legacy/': { desktop: 0, mobile: 0 } } };
const legacy = run(legacySummary, legacyBaseline);
assert.strictEqual(legacy.status, 1, 'legacy-diff regression above baseline+tolerance must fail');
assert.match(`${legacy.stdout}\n${legacy.stderr}`, /2\.000% > baseline 0\.000%/);

// A historical baseline with no routeModes entry cannot override transferred authority.
const transferred = run({
  requestedRoutes: ['/about/'],
  routes: [{ ...legacySummary.routes[0], route: '/about/' }],
}, { tolerancePct: 0.5, routes: { '/about/': { desktop: 0, mobile: 0 } } });
assert.strictEqual(transferred.status, 0, transferred.stderr);
assert.match(transferred.stdout, /\/about\/: native-contract; legacy diff is diagnostic only/);

const unknown = run(nativeSummary, {
  tolerancePct: 0.5,
  routeModes: { '/native/': { mode: 'silence-the-test' } },
  routes: { '/native/': { desktop: 0, mobile: 0 } },
});
assert.strictEqual(unknown.status, 1, 'unknown comparison mode must fail');
assert.match(`${unknown.stdout}\n${unknown.stderr}`, /unknown visual comparison mode/);

const newRoute = run(
  { requestedRoutes: ['/new/'], routes: [{ route: '/new/', viewports: { desktop: { diffPct: 0 }, mobile: { diffPct: 0 } } }] },
  { tolerancePct: 0.5, routes: {} },
  ['--strict-new-routes'],
);
assert.strictEqual(newRoute.status, 1, '--strict-new-routes must make missing baselines blocking');
assert.match(`${newRoute.stdout}\n${newRoute.stderr}`, /no legacy-diff baseline entry/);

const updateWithoutApproval = run(nativeSummary, nativeBaseline, ['--update']);
assert.strictEqual(updateWithoutApproval.status, 2, 'baseline update must require explicit owner acknowledgement');
assert.match(`${updateWithoutApproval.stdout}\n${updateWithoutApproval.stderr}`, /OWNER_APPROVED=true/);

// Incomplete/invalid evidence must be rejected before native delegation or owner update.
const validPair = nativeSummary.routes[0];
const malformedEvidence = [
  ['empty results', { ...nativeSummary, routes: [] }],
  ['absent results', { requestedRoutes: ['/native/'] }],
  ['missing requested route', { ...nativeSummary, requestedRoutes: ['/native/', '/missing/'] }],
  ['duplicate actual route', { ...nativeSummary, routes: [validPair, validPair] }],
  ['duplicate expected route', { ...nativeSummary, requestedRoutes: ['/native/', '/native/'] }],
  ['unexpected actual route', { ...nativeSummary, requestedRoutes: ['/other/'] }],
  ['missing mobile', { ...nativeSummary, routes: [{ ...validPair, viewports: { desktop: { diffPct: 0 } } }] }],
  ['empty measurements', { ...nativeSummary, routes: [{ ...validPair, viewports: {} }] }],
  ['extra viewport', { ...nativeSummary, routes: [{ ...validPair, viewports: { ...validPair.viewports, tablet: { diffPct: 0 } } }] }],
  ...[undefined, null, '0', -1, 101, NaN, Infinity].map(diffPct => [
    'invalid numeric value ' + String(diffPct),
    { ...nativeSummary, routes: [{ ...validPair, viewports: { ...validPair.viewports, mobile: { diffPct } } }] },
  ]),
  ['pair error with number', { ...nativeSummary, routes: [{ ...validPair, viewports: { ...validPair.viewports, mobile: { diffPct: 0, error: 'failed' } } }] }],
  ['capture failure', { ...nativeSummary, captureFailed: 1 }],
  ['launch failure', { ...nativeSummary, failed: -1 }],
  ['fatal error', { ...nativeSummary, error: 'browser failed' }],
  ['missing inventory', { routes: nativeSummary.routes }],
  ['live Home only', { ...nativeSummary, liveHomeOnly: true }],
];
for (const [label, invalid] of malformedEvidence) {
  const result = run(invalid, nativeBaseline);
  assert.strictEqual(result.status, 2, label + ': invalid evidence must fail before policy delegation');
  assert.match(result.stderr, /invalid visual evidence/);
}
const historical = run({ routes: nativeSummary.routes }, nativeBaseline, ['--routes', '/native/']);
assert.strictEqual(historical.status, 0, 'historical summary can be checked with explicit requested inventory');
const wrongRequested = run(nativeSummary, nativeBaseline, ['--routes', '/native/,/other/']);
assert.strictEqual(wrongRequested.status, 2, 'independent requested inventory must agree with summary');
const diagnosticDifference = run({ ...nativeSummary, failed: 2, captureFailed: 0 }, nativeBaseline);
assert.strictEqual(diagnosticDifference.status, 0, 'valid native diagnostic differences remain advisory');
const badUpdateSummary = write('invalid-update-summary.json', { ...nativeSummary, routes: [] });
const badUpdateBaseline = write('invalid-update-baseline.json', nativeBaseline);
const originalBaseline = fs.readFileSync(badUpdateBaseline, 'utf8');
const badUpdate = spawnSync(process.execPath, [SCRIPT, '--summary', badUpdateSummary, '--baseline', badUpdateBaseline, '--update'], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, OWNER_APPROVED: 'true' },
});
assert.strictEqual(badUpdate.status, 2, 'even owner-approved update must reject incomplete evidence');
assert.strictEqual(fs.readFileSync(badUpdateBaseline, 'utf8'), originalBaseline, 'invalid evidence must not overwrite baseline');
console.log('Visual evidence inventory contract: PASS (' + malformedEvidence.length + ' invalid reports, explicit historical inventory, diagnostic difference, independent inventory, invalid update).');

const workflow = fs.readFileSync(WORKFLOW, 'utf8');
assert.match(workflow, /pull_request:[\s\S]*?visual-parity-screenshots\.js[\s\S]*?--warn-only[\s\S]*?visual-parity-baseline\.js/,
  'PR workflow must capture screenshots diagnostically before the policy verdict');
assert(!/threshold[^\n]*2(?:\.0)?/.test(workflow), 'workflow must not hide failures by globally raising the raw threshold');
assert.match(workflow, /visual-parity-baseline\.js --routes "\$ROUTES"/, 'workflow supplies its requested route inventory independently');
assert.match(workflow, /^ +run: node scripts\/visual-parity-baseline\.js --routes "\$ROUTES"$/m,
  'run the ownership-aware baseline directly so policy and execution errors stay blocking');
assert.doesNotMatch(workflow, /github\.head_ref|\|\| code=\$\?/, 'no branch exemption or exit-code masking');
assert.match(workflow, /result\.distCoveragePct/, 'report how much of dist was compared');
assert(!/diffPct\s*\?\?\s*0/.test(workflow), 'missing measurements must never be shown as zero difference');

const policy = JSON.parse(fs.readFileSync(POLICY_FILE, 'utf8'));
const articles = JSON.parse(fs.readFileSync(ARTICLES_PROFILE, 'utf8'));
const baptisty = JSON.parse(fs.readFileSync(BAPTISTY_PROFILE, 'utf8'));
const hardTexts = JSON.parse(fs.readFileSync(HARD_TEXTS_PROFILE, 'utf8'));
const karty = JSON.parse(fs.readFileSync(KARTY_PROFILE, 'utf8'));

for (const [route, profile, label] of [
  ['/articles/', articles, 'Articles'],
  ['/baptisty-rossii/', baptisty, 'Baptist'],
  ['/hard-texts/', hardTexts, 'Hard texts'],
]) {
  const routePolicy = policy.routeModes[route];
  assert.strictEqual(profile.visualParity.mode, 'native-contract', `${label} profile must declare native-contract`);
  assert.strictEqual(routePolicy.mode, profile.visualParity.mode, `${label} profile and central policy mode must agree`);
  assert.deepStrictEqual(routePolicy.requiredGuards, profile.visualParity.requiredGuards,
    `${label} profile and central policy must name the same blocking guards`);
  assert(profile.visualParity.requiredGuards.includes('scripts/public-surface-browser-matrix.mjs'),
    `${label} native visual ownership must retain the all-route browser guard`);
  for (const guard of routePolicy.requiredGuards) {
    assert(fs.statSync(path.join(ROOT, guard)).isFile(), `${label} guard must exist: ${guard}`);
  }
}

assert.strictEqual(policy.routeModes['/hard-texts/'].reason, hardTexts.visualParity.reason,
  'Hard texts profile and central policy must record the same ownership reason');
assert(hardTexts.visualParity.requiredGuards.includes('scripts/hard-texts-visual-parity-audit.js'),
  'Hard texts native contract must retain its route-specific source/component audit');
assert.strictEqual(policy.routes['/karty/'].mobile, karty.visualParity.mobile,
  'Karty reviewed mobile raster baseline must agree across profile and central policy');
assert.strictEqual(policy.tolerancePct, 0.5, 'global tolerance must remain 0.5%');
assert.strictEqual(policy.policy.globalToleranceWasNotRaised, true);

function runFacade(extra = []) {
  return spawnSync(process.execPath, [FACADE_GUARD, ...extra], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}

const sourceOnlyFacade = runFacade();
assert.strictEqual(
  sourceOnlyFacade.status,
  0,
  `default series facade guard must stay source-only regardless of incidental local dist:\n${sourceOnlyFacade.stdout}\n${sourceOnlyFacade.stderr}`,
);
assert.match(sourceOnlyFacade.stdout, /fragment audit registered \(source-only mode\)/);

const fragmentDist = path.join(temp, 'series-dist');
const fragmentRoute = path.join(fragmentDist, 'series');
fs.mkdirSync(fragmentRoute, { recursive: true });
fs.writeFileSync(
  path.join(fragmentRoute, 'index.html'),
  '<!doctype html><html><body><nav class="gbs2-toc"><a href="#missing-target">broken</a></nav><div id="other-target"></div></body></html>',
  'utf8',
);
const fragmentReport = path.join(temp, 'series-fragment-report.json');
const brokenFragments = runFacade(['--require-dist', `--dist=${fragmentDist}`, `--report=${fragmentReport}`]);
assert.strictEqual(brokenFragments.status, 1, 'explicit strict series fragment mode must fail broken rendered fragments');
assert.match(`${brokenFragments.stdout}\n${brokenFragments.stderr}`, /missing-target|rendered series fragment contract failed/);

fs.writeFileSync(
  path.join(fragmentRoute, 'index.html'),
  '<!doctype html><html><body><nav class="gbs2-toc"><a href="#missing-target">fixed</a></nav><div id="missing-target"></div></body></html>',
  'utf8',
);
const fixedFragments = runFacade(['--require-dist', `--dist=${fragmentDist}`, `--report=${fragmentReport}`]);
assert.strictEqual(
  fixedFragments.status,
  0,
  `explicit strict series fragment mode must pass repaired rendered fragments:\n${fixedFragments.stdout}\n${fixedFragments.stderr}`,
);
assert.match(fixedFragments.stdout, /strict fragment audit passed: 1 page\(s\), 1 unique target\(s\)/);

const visualContract = fs.readFileSync(VISUAL_CONTRACT, 'utf8');
assert.match(
  visualContract,
  /series-reader-facade-regression-test\.js['"],\s*['"]series reader façade\/fragments['"]/,
  'post-build visual parity contract must own the explicit strict series fragment audit',
);

fs.rmSync(temp, { recursive: true, force: true });
console.log('✅ Visual parity policy regression: native delegation, fake-guard rejection, legacy failure, unknown-mode, strict-new-route, owner-update, Articles/Baptist/HardTexts/Karty SSOT, and explicit series source-vs-dist authority witnesses passed');
