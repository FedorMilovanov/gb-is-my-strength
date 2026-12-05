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
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPORTS = join(ROOT, 'reports', 'bible-app-browser');
const engine = String(process.env.GB_APP_BROWSER || '').trim().toLowerCase();
if (!['chromium', 'webkit'].includes(engine)) throw new Error(`Unsupported engine: ${engine}`);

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

const ignored = raw.failures.filter((failure) => isEnvironmentNoise(failure));
const actionable = raw.failures.filter((failure) => !isEnvironmentNoise(failure));
const adjudicated = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  engine,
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
