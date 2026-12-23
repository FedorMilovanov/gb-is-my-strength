#!/usr/bin/env node
/**
 * Adjudicate the raw Bible App browser report without hiding product failures.
 *
 * The deep contract intentionally runs with outbound Telegram and telemetry
 * isolated from the public network. Telegram is fulfilled with a local HTML
 * document, so popup creation and exact popup URL are mandatory in both engines.
 * Only the two known WebKit environment diagnostics are excluded here;
 * all geometry, navigation, href/startapp, focus, page/runtime and asset
 * failures remain fail-closed.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPORTS = join(ROOT, 'reports', 'bible-app-browser');
const engine = String(process.env.GB_APP_BROWSER || '').trim().toLowerCase();
if (!['chromium', 'webkit'].includes(engine)) throw new Error(`Unsupported engine: ${engine}`);

function reportIdentity(engine) {
  const checkoutSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const runId = process.env.GITHUB_RUN_ID || null;
  const runAttempt = process.env.GITHUB_RUN_ATTEMPT || null;
  if (!/^[0-9a-f]{40}$/.test(checkoutSha) ||
      (process.env.GITHUB_ACTIONS === 'true' &&
        (!/^[1-9][0-9]*$/.test(runId || '') || !/^[1-9][0-9]*$/.test(runAttempt || '')))) {
    throw new Error('Bible App report identity unavailable');
  }
  return { checkoutSha, runId, runAttempt, engine };
}

const identity = reportIdentity(engine);
const inCI = process.env.GITHUB_ACTIONS === 'true';
const rawStatus = process.env.GB_APP_RAW_STATUS;
if ((inCI || rawStatus !== undefined) && !['0', '42'].includes(rawStatus)) {
  throw new Error('Bible App producer did not supply an accepted exit status');
}
const rawPath = join(REPORTS, `bible-app-browser-${engine}.json`);
const raw = JSON.parse(await readFile(rawPath, 'utf8'));

function isEnvironmentNoise(failure, browser = engine) {
  const contract = String(failure.contract || '');
  const diagnostics = failure.diagnostics;

  // Preserve event boundaries. A joined display string is not a diagnostic:
  // one known warning must never waive a different error in the same row.
  if (browser !== 'webkit' || !Array.isArray(diagnostics) || diagnostics.length === 0 ||
      diagnostics.some((message) => typeof message !== 'string' || !message) ||
      failure.detail !== diagnostics.join(' | ')) return false;

  if (contract === 'runtime:pageerror') {
    // WebKit can serialize https:// as "https: /". Accept only a complete
    // individual denied Yandex watch request, never a prefix of a mixed row.
    return diagnostics.every((message) =>
      /^XMLHttpRequest cannot load https: ?\/{1,2}mc\.yandex\.(?:ru|com)\/watch\/\d+(?:\?[^\s|]*)?(?: due to access control checks\.)?$/i.test(message));
  }
  if (contract === 'runtime:console-error') {
    return diagnostics.every((message) =>
      message === 'Viewport argument key "interactive-widget" not recognized and ignored.');
  }
  return false;
}

function verifyDiagnosticAdjudication() {
  const viewport = 'Viewport argument key "interactive-widget" not recognized and ignored.';
  const telemetry = 'XMLHttpRequest cannot load https: /mc.yandex.com/watch/108353327?wmode=7';
  const typeError = 'TypeError: application failure';
  const row = (contract, diagnostics) => ({ contract, diagnostics, detail: diagnostics.join(' | ') });
  const fixtures = [
    [row('runtime:console-error', [viewport, viewport]), 'webkit', true],
    [row('runtime:pageerror', [telemetry]), 'webkit', true],
    [row('runtime:pageerror', [telemetry, telemetry.replace('https: /', 'https://') + ' due to access control checks.']), 'webkit', true],
    [row('runtime:console-error', [viewport, typeError]), 'webkit', false],
    [row('runtime:console-error', [typeError, viewport]), 'webkit', false],
    [row('runtime:pageerror', [telemetry, typeError]), 'webkit', false],
    [row('runtime:pageerror', [typeError, telemetry]), 'webkit', false],
    [row('runtime:console-error', [typeError + ' interactive-widget']), 'webkit', false],
    [row('runtime:pageerror', [telemetry + ' | ' + typeError]), 'webkit', false],
    [row('runtime:pageerror', [telemetry.replace('mc.yandex.com', 'mc.yandex.com.evil.example')]), 'webkit', false],
    [row('runtime:pageerror', [telemetry.replace('/watch/108353327', '/watch/108353327evil')]), 'webkit', false],
    [row('runtime:console-error', [viewport]), 'chromium', false],
    [row('app:hero-launch:popup', [viewport]), 'webkit', false],
    [{ contract: 'runtime:console-error', detail: viewport }, 'webkit', false],
    [{ ...row('runtime:console-error', [viewport]), detail: viewport + ' | ' + typeError }, 'webkit', false],
  ];
  for (const [index, [failure, browser, expected]] of fixtures.entries()) {
    if (isEnvironmentNoise(failure, browser) !== expected) {
      throw new Error('Bible App diagnostic adjudication fixture failed: ' + (index + 1));
    }
  }
  console.log('Bible App diagnostic adjudication: ' + fixtures.length + '/' + fixtures.length + ' controls PASS');
}
verifyDiagnosticAdjudication();

// The adjudicator is an independent witness of the required scenario matrix.
const requiredViewports = [
  { id: 'mobile-320', width: 320, height: 760, mobile: true },
  { id: 'mobile-390', width: 390, height: 844, mobile: true },
  { id: 'desktop-1440', width: 1440, height: 900, mobile: false },
];
const requiredRoutes = ['/', '/app/', '/hard-texts/duhi-v-temnice-noi-kreshchenie-pobeda/', '/hard-texts/blagovestie-mertvym-1-petra-4-5-6/'];
const genericContracts = ['document:status', 'runtime:pageerror', 'runtime:console-error', 'assets:same-origin', 'layout:no-horizontal-overflow', 'document:title', 'document:h1'];
const launchContracts = (name) => ['visible', 'href', 'target-blank', 'noopener', 'noreferrer', 'touch-target', 'inside-viewport', 'focusable', 'visible-focus', 'popup', 'popup-url'].map((suffix) => `${name}:${suffix}`);
const internalContracts = (name) => [`${name}:visible`, `${name}:route`];
const rowKey = ({ viewport, route, contract }) => JSON.stringify([viewport, route, contract]);
const requiredRows = requiredViewports.flatMap((vp) => requiredRoutes.flatMap((route, index) => {
  const specific = index === 0 ? [
    ...(vp.mobile ? ['home:mobile-menu-trigger', 'home:mobile-menu-open'] : []),
    'home:app-entry-visible', 'home:app-entry-target-height', 'home:app-entry-route',
  ] : index === 1 ? [
    'app:preview-visible', 'app:preview-three-modes',
    ...['app:hero-launch', 'app:chapter3-launch', 'app:chapter4-launch'].flatMap(launchContracts),
    ...['app:brand-home', 'app:chapter3-research', 'app:chapter4-research'].flatMap(internalContracts),
  ] : [
    'chapter:cta-count', 'chapter:compact-after-header', 'chapter:full-after-prose', 'chapter:cta-visible',
    'chapter:first-variant-compact', 'chapter:start-param', 'chapter:study-flow-copy', ...launchContracts('chapter:launch'),
  ];
  return [...genericContracts, ...specific].map((contract) => ({ viewport: vp.id, route, contract }));
}));
const requiredKeys = new Set(requiredRows.map(rowKey));

const diagnosticContracts = new Set(['runtime:pageerror', 'runtime:console-error', 'assets:same-origin']);
const diagnosticType = (contract) => {
  const name = contract.startsWith('unmapped:') ? contract.slice('unmapped:'.length) : contract;
  return diagnosticContracts.has(name) ? name : null;
};

function validateDiagnosticLedger(row, reject) {
  const type = diagnosticType(row.contract);
  if (!type) {
    if (Object.hasOwn(row, 'events')) reject('event ledger on non-diagnostic row');
    return;
  }
  if (!Array.isArray(row.events) || !Array.isArray(row.diagnostics) ||
      row.events.some((event) => !event || event.contract !== type ||
        typeof event.message !== 'string' || typeof event.sourceUrl !== 'string' ||
        ['documentUrl', 'startedPhase', 'observedPhase'].some((key) =>
          typeof event[key] !== 'string' || !event[key]))) reject('malformed diagnostic event ledger');
  // The classification input is a lossless projection of the retained events.
  // Never allow an environment-only verdict on a different diagnostic subset.
  if (!isDeepStrictEqual(row.diagnostics, row.events.map((event) => event.message)) ||
      row.detail !== row.diagnostics.join(' | ') ||
      row.ok !== (row.events.length === 0)) reject('diagnostic event ledger mismatch');
}

function validateRawReport(report, browser, expectedIdentity, observedExit) {
  const reject = (reason) => { throw new Error(`Invalid Bible App ${browser} report: ${reason}`); };
  if (report?.schemaVersion !== 3 || report.engine !== browser) reject('schema or engine mismatch');
  if (!isDeepStrictEqual(report.identity, expectedIdentity) || expectedIdentity.engine !== browser) reject('producer identity mismatch');
  if (report.completed !== true || ![0, 42].includes(report.producerExit) ||
      (observedExit !== undefined && report.producerExit !== observedExit)) reject('producer completion or exit mismatch');
  if (!isDeepStrictEqual(report.routes, requiredRoutes) || !isDeepStrictEqual(report.viewports, requiredViewports)) reject('route or viewport matrix mismatch');
  if (!Array.isArray(report.results) || !Array.isArray(report.failures)) reject('missing result or failure rows');
  const seen = new Set();
  for (const row of report.results) {
    if (!row || row.engine !== browser || !requiredViewports.some((vp) => vp.id === row.viewport) ||
        typeof row.route !== 'string' || typeof row.contract !== 'string' || !row.contract ||
        typeof row.ok !== 'boolean' || typeof row.detail !== 'string') reject('malformed result row');
    validateDiagnosticLedger(row, reject);
    const key = rowKey(row);
    if (seen.has(key)) reject(`duplicate result ${key}`);
    if (row.ok && !requiredKeys.has(key)) reject(`unexpected successful result ${key}`);
    seen.add(key);
  }
  const failures = report.results.filter((row) => !row.ok);
  if (report.contracts !== report.results.length || report.failed !== failures.length ||
      report.passed !== report.results.length - failures.length || !isDeepStrictEqual(report.failures, failures)) reject('inconsistent counters or failure rows');
  if (report.producerExit !== (failures.length ? 42 : 0)) reject('producer exit inconsistent with rows');
  for (const key of requiredKeys) if (!seen.has(key)) reject(`missing mandatory result ${key}`);
}

function verifyReportValidation() {
  const fixtureIdentity = { checkoutSha: 'a'.repeat(40), runId: '123', runAttempt: '2', engine: 'chromium' };
  const fixture = () => ({ schemaVersion: 3, identity: { ...fixtureIdentity }, completed: true, producerExit: 0, engine: 'chromium', routes: requiredRoutes, viewports: requiredViewports,
    contracts: requiredRows.length, passed: requiredRows.length, failed: 0, failures: [],
    results: requiredRows.map((row) => ({ ...row, engine: 'chromium', ok: true, detail: '',
      ...(diagnosticType(row.contract) ? { diagnostics: [], events: [] } : {}) })) });
  const recount = (report) => {
    report.contracts = report.results.length;
    report.failures = report.results.filter((row) => !row.ok);
    report.failed = report.failures.length;
    report.passed = report.contracts - report.failed;
    report.producerExit = report.failed ? 42 : 0;
  };
  validateRawReport(fixture(), 'chromium', fixtureIdentity, 0);
  const failure = fixture();
  failure.results[0].ok = false;
  recount(failure);
  validateRawReport(failure, 'chromium', fixtureIdentity, 42);
  const mutations = [
    (r) => { r.results = []; recount(r); },
    (r) => { r.engine = 'webkit'; r.failed = 6; r.results = []; },
    (r) => { r.results[0].engine = 'webkit'; },
    (r) => { r.results.pop(); recount(r); },
    (r) => { r.results[r.results.length - 1] = r.results[0]; },
    (r) => { r.failed = 6; },
    (r) => { r.results[0].ok = false; r.passed--; r.failed++; },
    (r) => { r.results[0].ok = 'true'; },
    (r) => { r.results[0].contract = 'unexpected'; },
    (r) => { r.routes = []; },
    (r) => { r.viewports = []; },
    (r) => { r.identity.checkoutSha = 'b'.repeat(40); },
    (r) => { r.identity.runId = '124'; },
    (r) => { r.identity.runAttempt = '3'; },
    (r) => { r.identity.engine = 'webkit'; },
    (r) => { delete r.identity; },
    (r) => { r.completed = false; },
    (r) => { r.producerExit = 1; },
    (r) => { r.producerExit = 42; },
  ];
  for (const [index, mutate] of mutations.entries()) {
    const report = fixture();
    mutate(report);
    let rejected = false;
    try { validateRawReport(report, 'chromium', fixtureIdentity, 0); } catch { rejected = true; }
    if (!rejected) throw new Error(`Bible App report validation fixture ${index + 1} accepted invalid evidence`);
  }
  const diagnosticFixture = () => {
    const report = fixture();
    const row = report.results.find((item) => item.contract === 'runtime:console-error');
    const messages = ['Viewport argument key "interactive-widget" not recognized and ignored.', 'TypeError: application failure'];
    row.ok = false;
    row.events = messages.map((message) => ({ contract: row.contract, message,
      documentUrl: 'http://127.0.0.1:1234/', sourceUrl: '', startedPhase: 'interact:/', observedPhase: 'interact:/' }));
    row.diagnostics = [...messages];
    row.detail = messages.join(' | ');
    recount(report);
    return { report, row };
  };
  validateRawReport(diagnosticFixture().report, 'chromium', fixtureIdentity, 42);
  const eventMutations = [
    (r, row) => { row.diagnostics.pop(); row.detail = row.diagnostics.join(' | '); },
    (r, row) => { row.events[1].message = 'different retained error'; },
    (r, row) => { delete row.events; },
    (r, row) => { delete row.events[0].observedPhase; },
    (r, row) => { row.events[0].contract = 'runtime:pageerror'; },
    (r, row) => { row.ok = true; },
    (r, row) => { delete row.diagnostics; },
    (r) => { r.results[0].events = []; },
  ];
  for (const [index, mutate] of eventMutations.entries()) {
    const { report, row } = diagnosticFixture();
    mutate(report, row);
    recount(report);
    let rejected = false;
    try { validateRawReport(report, 'chromium', fixtureIdentity, report.producerExit); } catch { rejected = true; }
    if (!rejected) throw new Error('Bible App event ledger fixture ' + (index + 1) + ' accepted invalid evidence');
  }
  const count = mutations.length + eventMutations.length + 3;
  console.log(`Bible App report validation: ${count}/${count} controls PASS (${requiredKeys.size} required results)`);
}
verifyReportValidation();
validateRawReport(raw, engine, identity, rawStatus === undefined ? undefined : Number(rawStatus));

const ignored = raw.failures.filter((failure) => isEnvironmentNoise(failure));
const actionable = raw.failures.filter((failure) => !isEnvironmentNoise(failure));
const adjudicated = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  engine,
  identity: raw.identity,
  producerExit: raw.producerExit,
  rawContracts: raw.contracts,
  rawPassed: raw.passed,
  rawFailed: raw.failed,
  ignoredEnvironmentNoise: ignored.length,
  actionableFailures: actionable.length,
  ignored,
  failures: actionable,
};

await writeFile(join(REPORTS, `bible-app-browser-${engine}-adjudicated.json`), `${JSON.stringify(adjudicated, null, 2)}\n`);
await writeFile(join(REPORTS, `bible-app-browser-${engine}-adjudicated.md`), [
  `# Bible App browser adjudication — ${engine}`,
  '',
  `- Raw: **${raw.passed}/${raw.contracts} PASS**`,
  `- Browser-environment noise excluded: **${ignored.length}**`,
  `- Actionable failures: **${actionable.length}**`,
  '',
  ...(actionable.length
    ? ['## Actionable failures', '', ...actionable.map((f) => `- \`${f.viewport}\` · \`${f.route}\` · **${f.contract}** — ${f.detail || 'failed'}`)]
    : ['✅ No actionable product failures remain after environment adjudication.']),
  '',
].join('\n'));

for (const f of actionable) console.error(`ACTIONABLE [${f.viewport}] ${f.route} ${f.contract} :: ${f.detail}`);
console.log(`BIBLE APP ADJUDICATED ${engine.toUpperCase()}: ${actionable.length} actionable failure(s); ${ignored.length} environment-only failure(s)`);
if (actionable.length) process.exitCode = 1;
