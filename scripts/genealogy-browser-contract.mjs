#!/usr/bin/env node

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium, webkit, firefox } from 'playwright';
import { assertGenealogyGeometryContract } from './genealogy-geometry-contract.mjs';
import { assertGospelContract } from './genealogy-gospel-contract.mjs';
import { getGospelComparison } from '../src/components/genealogy/gospelSequences.ts';
import { adaptPublishableGenealogy } from '../src/components/genealogy/publishableAdapter.mjs';
import {
  automaticGenealogySearchResult,
  searchGenealogyPeople,
} from '../src/components/genealogy/search.ts';

function assertGenealogyFallbackThemeSourceContract() {
  const source = fs.readFileSync(GENEALOGY_TREE_SOURCE_PATH, 'utf8');
  const css = fs.readFileSync(GENEALOGY_TREE_CSS_PATH, 'utf8');
  const routeSource = fs.readFileSync(GENEALOGY_ROUTE_SOURCE_PATH, 'utf8');
  const marker = 'className="genealogy-fallback"';
  const markerIndex = source.indexOf(marker);
  assert.ok(markerIndex >= 0, 'Genealogy crash fallback lost its canonical CSS class');

  const fallbackSource = source.slice(Math.max(0, markerIndex - 300), markerIndex + 2600);
  for (const forbidden of [
    '#1a1510',
    '#0d0a06',
    '#050402',
    '#e8d5b0',
    '#ffd700',
    'rgba(232,213,176',
    'rgba(255,215,0',
  ]) {
    assert.equal(fallbackSource.includes(forbidden), false,
      `Genealogy fallback reintroduced hard-coded dark theme token: ${forbidden}`);
  }
  assert.equal(/style=\{\{/.test(fallbackSource), false,
    'Genealogy crash fallback must not own inline theme styling');

  for (const selector of [
    '.genealogy-fallback {',
    '.genealogy-fallback__title {',
    '.genealogy-fallback__copy {',
    '.genealogy-fallback__retry {',
  ]) {
    assert.ok(css.includes(selector), `Missing genealogy fallback selector: ${selector}`);
  }
  for (const token of [
    'var(--color-canvas)',
    'var(--color-text)',
    'var(--color-text-muted)',
    'var(--color-accent)',
  ]) {
    assert.ok(css.includes(token), `Genealogy fallback lost canonical site theme token: ${token}`);
  }

  const retryBlockStart = css.indexOf('.genealogy-fallback__retry {');
  const retryBlock = css.slice(retryBlockStart, retryBlockStart + 700);
  assert.match(retryBlock, /min-height:\s*44px/,
    'Genealogy fallback retry control must retain a 44px minimum touch target');

  assert.ok(source.includes('maskColor="var(--genealogy-minimap-mask)"'),
    'Genealogy MiniMap must use the canonical theme mask token');
  assert.equal(source.includes('maskColor="rgba(12,12,14,0.6)"'), false,
    'Genealogy MiniMap reintroduced a hard-coded dark mask');
  assert.match(css, /--genealogy-minimap-mask:\s*rgba\(244,239,229,\.72\)/,
    'Genealogy light theme lost its MiniMap mask value');
  assert.match(css, /html\.dark \.genealogy-app[\s\S]*--genealogy-minimap-mask:\s*rgba\(12,12,14,\.60\)/,
    'Genealogy dark theme lost its MiniMap mask value');

  assert.ok(routeSource.includes('slot="fallback"'),
    'Genealogy client:only island must provide Astro fallback content');
  assert.ok(routeSource.includes('class="genealogy-island-fallback"'),
    'Genealogy client:only fallback lost its stable source marker');
  assert.ok(routeSource.includes('var(--color-canvas)') &&
    routeSource.includes('var(--color-text)') &&
    routeSource.includes('var(--color-text-muted)') &&
    routeSource.includes('var(--color-accent)'),
  'Genealogy client:only fallback must use canonical site theme tokens');
  assert.match(routeSource, /\.genealogy-island-fallback a \{[\s\S]*min-height:\s*44px/,
    'Genealogy client:only fallback link must retain a 44px minimum touch target');
  assert.equal(/genealogy-island-fallback[\s\S]{0,2500}<script/i.test(routeSource), false,
    'Genealogy client:only fallback must remain native Astro content without a custom loader script');
}

const ROOT = path.resolve(process.cwd());
const DIST = path.join(ROOT, 'dist');
const REPORT_DIR = process.env.GENEALOGY_REPORT_DIR
  ? path.resolve(process.env.GENEALOGY_REPORT_DIR)
  : path.join(ROOT, 'reports', 'genealogy-browser-contract');
const PUBLISHABLE_PERSONS_PATH = path.join(ROOT, 'data', 'genealogy', 'v2', 'publishable', 'persons.json');
const PUBLISHABLE_RELATIONS_PATH = path.join(ROOT, 'data', 'genealogy', 'v2', 'publishable', 'relations.json');
const GENEALOGY_TREE_SOURCE_PATH = path.join(ROOT, 'src', 'components', 'genealogy', 'GenealogyTree.tsx');
const GENEALOGY_TREE_CSS_PATH = path.join(ROOT, 'src', 'components', 'genealogy', 'GenealogyTree.css');
const GENEALOGY_ROUTE_SOURCE_PATH = path.join(ROOT, 'src', 'pages', 'rodosloviye', 'index.astro');

// Relationship edges must remain reachable by pointer at every camera zoom.
// React Flow's BaseEdge defaults interactionWidth to 20 CSS px and that value is
// rendered inside the zoom transform, so the band a finger actually has to hit is
// 20 * zoom screen pixels - 5.2 px at the 0.26 overview fit on a 768x1024 tablet,
// against the 43.9 px minimum this contract enforces everywhere else. Measured in
// the failing Deploy Candidate run and reproduced arithmetically here, so the check
// is static and does not need a browser to regress.
function assertGenealogyEdgePointerTargetContract() {
  const source = fs.readFileSync(GENEALOGY_TREE_SOURCE_PATH, 'utf8');
  assert.ok(/interactionWidth=\{interactionWidth \?\? 44\}/.test(source),
    'Routed genealogy edge must floor its pointer target at 44 CSS px instead of inheriting the 20 px default');
  assert.ok(/interactionWidth:\s*Math\.max\(44,\s*44 \/ camera\.zoom\)/.test(source),
    'Genealogy edge pointer target must be compensated by camera zoom so zooming out cannot shrink it below 44 screen px');
  // Guard the invariant itself, not just the literal: for the whole zoom range this
  // graph runs at, the compensated band must stay at or above the contract minimum.
  for (const zoom of [1.2, 1, 0.7, 0.5, 0.36, 0.3, 0.26]) {
    const screenBand = Math.max(44, 44 / zoom) * zoom;
    assert.ok(screenBand >= MIN_TOUCH_TARGET,
      `Genealogy edge pointer band collapses to ${screenBand.toFixed(1)}px at zoom ${zoom}`);
    // Negative control: the previous default must be shown to fail, otherwise this
    // assertion could pass for a reason unrelated to the fix.
    assert.ok(20 * zoom < MIN_TOUCH_TARGET,
      `Negative control broken: the 20 px default would have sufficed at zoom ${zoom}`);
  }
}

// CSS min-height/min-width is 44px; tolerate sub-pixel engine rounding.
const MIN_TOUCH_TARGET = 43.9;

// Static source contracts fail before any browser starts. They must still be
// diagnosable: a throw here happens during module evaluation, so it never
// reaches the main().catch() below, and the step would surface only "exit code
// 1" while the real reason stayed inside unreachable run logs.
function runStaticContracts() {
  assertGospelContract();
  assertGenealogyGeometryContract();
  assertGenealogyFallbackThemeSourceContract();
  assertGenealogyEdgePointerTargetContract();
}

try {
  runStaticContracts();
} catch (error) {
  const reason = String(error?.message || error).replace(/[\r\n]/g, ' ').slice(0, 900);
  console.log(`::error title=Genealogy static source contract::${reason}`);
  console.error(error);
  process.exit(1);
}

const BROWSERS = { chromium, webkit, firefox };
// WebKit emits this delivery diagnostic from ReactFlow's internal observers
// during controlled viewport updates. Keep it visible in the report while
// failing on every other page exception.
const KNOWN_WEBKIT_RESIZE_DIAGNOSTIC = 'ResizeObserver loop completed with undelivered notifications.';
const browserNames = String(process.env.GENEALOGY_BROWSERS || 'chromium,webkit')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const VIEWPORTS = String(process.env.GENEALOGY_VIEWPORTS || '390x844,1440x1000').split(',').map(value => {
  const match = /^(\d+)x(\d+)$/.exec(value.trim());
  assert.ok(match, `Invalid genealogy viewport: ${value}`);
  return { width: Number(match[1]), height: Number(match[2]) };
});
const MATRIX_WORKER = process.env.GENEALOGY_MATRIX_WORKER === '1';
const MUTATION = process.env.GENEALOGY_CONTRACT_MUTATION || '';
assert.ok(!MUTATION || MUTATION === 'legal-relation-touch-target',
  `Unknown genealogy contract mutation: ${MUTATION}`);
assert.ok(!MUTATION || MATRIX_WORKER, 'Mutations must run in a dedicated negative-witness worker');
const SKIP_HYDRATION_FALLBACK = process.env.GENEALOGY_SKIP_HYDRATION_FALLBACK === '1';
const WEBKIT_PROCESS_CHUNK_SIZE = Math.max(
  1,
  Number(process.env.GENEALOGY_WEBKIT_PROCESS_CHUNK_SIZE || 1),
);

function viewportToken(viewport) {
  return `${viewport.width}x${viewport.height}`;
}

async function installMutationFixture(page) {
  if (!MUTATION) return;
  // Test-only browser state: no source/dist file is changed. Keep the relation
  // text visible so the existing touch-target assertion is the failing guard.
  await page.addStyleTag({ content: `.genealogy-app .genealogy-person-relation {
    min-height: 20px !important; height: 20px !important; max-height: 20px !important;
    padding: 0 !important; box-sizing: border-box !important; overflow: visible !important;
  }` });
}

function runNegativeWitnesses() {
  const witnesses = [];
  for (const browserName of browserNames) {
    const workerDir = path.join(REPORT_DIR, 'negative-workers', browserName);
    fs.rmSync(workerDir, { recursive: true, force: true });
    const child = spawnSync(process.execPath, [process.argv[1]], {
      cwd: ROOT,
      env: {
        ...process.env,
        GENEALOGY_MATRIX_WORKER: '1',
        GENEALOGY_CONTRACT_MUTATION: 'legal-relation-touch-target',
        GENEALOGY_BROWSERS: browserName,
        GENEALOGY_VIEWPORTS: viewportToken(VIEWPORTS[0]),
        GENEALOGY_REPORT_DIR: workerDir,
      },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    const reportPath = path.join(workerDir, 'result.json');
    assert.ok(fs.existsSync(reportPath),
      `${browserName}: negative witness produced no report; ${child.error || child.stderr}`);
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    // A browser crash, timeout, missing executable or earlier assertion failure
    // must not count as proof that this particular guard rejected the mutation.
    assert.equal(child.status, 1, `${browserName}: legal-relation mutation was not rejected`);
    assert.equal(report.conclusion, 'failure');
    assert.match(report.error, /Person relation evidence control is smaller than the 44px touch target/,
      `${browserName}: negative witness failed for the wrong reason`);
    witnesses.push({ browser: browserName, viewport: VIEWPORTS[0],
      mutation: 'legal-relation-touch-target', conclusion: 'expected-rejection',
      report: path.relative(REPORT_DIR, reportPath) });
    console.log(`[genealogy] ${browserName}: legal-relation touch-target mutation rejected`);
  }
  return witnesses;
}

function copyWorkerArtifacts(workerDir) {
  if (!fs.existsSync(workerDir)) return;
  for (const entry of fs.readdirSync(workerDir, { withFileTypes: true })) {
    if (entry.name === 'result.json') continue;
    fs.cpSync(
      path.join(workerDir, entry.name),
      path.join(REPORT_DIR, entry.name),
      { recursive: true, force: true },
    );
  }
}

function runIsolatedWebKitMatrix() {
  const hydrationFallbackResults = [];
  const results = [];
  const workerRoot = path.join(REPORT_DIR, 'workers');
  fs.mkdirSync(workerRoot, { recursive: true });

  for (let offset = 0; offset < VIEWPORTS.length; offset += WEBKIT_PROCESS_CHUNK_SIZE) {
    const chunk = VIEWPORTS.slice(offset, offset + WEBKIT_PROCESS_CHUNK_SIZE);
    const chunkLabel = chunk.map(viewportToken).join('__');
    const workerIndex = String(offset / WEBKIT_PROCESS_CHUNK_SIZE + 1).padStart(2, '0');
    const workerDir = path.join(workerRoot, `webkit-${workerIndex}-${chunkLabel}`);
    fs.rmSync(workerDir, { recursive: true, force: true });

    const child = spawnSync(process.execPath, [process.argv[1]], {
      cwd: ROOT,
      env: {
        ...process.env,
        GENEALOGY_MATRIX_WORKER: '1',
        GENEALOGY_BROWSERS: 'webkit',
        GENEALOGY_VIEWPORTS: chunk.map(viewportToken).join(','),
        GENEALOGY_REPORT_DIR: workerDir,
        GENEALOGY_SKIP_HYDRATION_FALLBACK: offset === 0 ? '0' : '1',
      },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });

    if (child.stdout) process.stdout.write(child.stdout);
    if (child.stderr) process.stderr.write(child.stderr);

    const workerResultPath = path.join(workerDir, 'result.json');
    if (child.status !== 0) {
      let workerError = `exit ${child.status}`;
      if (fs.existsSync(workerResultPath)) {
        try {
          workerError = JSON.parse(fs.readFileSync(workerResultPath, 'utf8')).error || workerError;
        } catch {}
      }
      throw new Error(`Isolated WebKit worker failed for ${chunkLabel}: ${workerError}`);
    }

    assert.ok(fs.existsSync(workerResultPath),
      `Isolated WebKit worker produced no result.json for ${chunkLabel}`);
    const workerResult = JSON.parse(fs.readFileSync(workerResultPath, 'utf8'));
    assert.equal(workerResult.conclusion, 'success',
      `Isolated WebKit worker did not report success for ${chunkLabel}`);
    assert.deepEqual(workerResult.browsers, ['webkit'],
      `Isolated worker unexpectedly changed browser scope for ${chunkLabel}`);
    assert.equal(workerResult.results.length, chunk.length,
      `Isolated WebKit worker lost viewport results for ${chunkLabel}`);
    for (const [index, result] of workerResult.results.entries()) {
      assert.equal(result.browser, 'webkit');
      assert.deepEqual(result.viewport, chunk[index], 'WebKit worker changed its requested viewport');
      assert.deepEqual(result.interactionPhases?.map(phase => phase.phase),
        ['focus-and-controls', 'legal-relations'],
        `Isolated WebKit worker lost interaction phases for ${viewportToken(chunk[index])}`);
    }

    hydrationFallbackResults.push(...(workerResult.hydrationFallbackResults || []));
    results.push(...workerResult.results);
    copyWorkerArtifacts(workerDir);
  }

  assert.equal(results.length, VIEWPORTS.length,
    'Isolated WebKit process matrix did not preserve every requested viewport');
  assert.equal(
    new Set(results.map(result => viewportToken(result.viewport))).size,
    VIEWPORTS.length,
    'Isolated WebKit process matrix duplicated or lost a viewport',
  );
  assert.equal(
    hydrationFallbackResults.length,
    1,
    'Isolated WebKit process matrix must execute the no-hydration fallback witness exactly once',
  );

  return { hydrationFallbackResults, results };
}

function readRuntimePersons() {
  const persons = JSON.parse(fs.readFileSync(PUBLISHABLE_PERSONS_PATH, 'utf8'));
  const relations = JSON.parse(fs.readFileSync(PUBLISHABLE_RELATIONS_PATH, 'utf8'));
  const adapted = adaptPublishableGenealogy({ persons, relations });
  assert.ok(adapted.length > 0, 'publishable genealogy runtime has no persons');
  return adapted;
}

const RUNTIME_PERSONS = readRuntimePersons();
const EXPECTED_PERSON_NODES = RUNTIME_PERSONS.length;

function assertGenealogySearchContract() {
  const ambiguous = searchGenealogyPeople(RUNTIME_PERSONS, 'Иосиф (Лк)');
  // Assert the SET of results and the STABILITY of the order, not one frozen
  // ordering. searchGenealogyPeople() sorts score -> name.ru -> ref -> id, so for
  // two people sharing a name the `ref` string decides their relative order. Both
  // Joseph/Luke identities currently carry the coarse 'Лк 3:26-30', which is why
  // the tie falls through to id - and a legitimate ref correction flips the pair,
  // turning a correct data fix into a false red gate.
  assert.deepEqual(ambiguous.map(result => result.person.id).sort(), ['joseph_lk', 'joseph_lk2'],
    'Duplicate Joseph/Luke identities must both remain separately selectable');
  assert.deepEqual(ambiguous.map(result => result.person.id),
    searchGenealogyPeople(RUNTIME_PERSONS, 'Иосиф (Лк)').map(result => result.person.id),
    'Duplicate identity search order must stay deterministic across calls');
  // Repeating the same call only proves the comparator is not randomised per
  // invocation. It does not prove order-independence of the input, which is what
  // a caller actually relies on: the same corpus in a different array order must
  // still produce the same ranking. Reverse the input and require an identical
  // result order.
  assert.deepEqual(
    searchGenealogyPeople([...RUNTIME_PERSONS].reverse(), 'Иосиф (Лк)').map(result => result.person.id),
    ambiguous.map(result => result.person.id),
    'Search order must not depend on input array order');
  assert.equal(automaticGenealogySearchResult(ambiguous, 'Иосиф (Лк)'), null,
    'Ambiguous exact duplicate name must not auto-select the first dataset row');

  const isaac = searchGenealogyPeople(RUNTIME_PERSONS, 'Исаак');
  assert.equal(automaticGenealogySearchResult(isaac, 'Исаак')?.id, 'isaac',
    'Unique exact search must still resolve directly');

  const israel = searchGenealogyPeople(RUNTIME_PERSONS, 'Израиль');
  assert.equal(automaticGenealogySearchResult(israel, 'Израиль')?.id, 'jacob',
    'Curated alternate name must resolve Jacob deterministically');

  const noMatch = searchGenealogyPeople(RUNTIME_PERSONS, 'несуществующий-персонаж');
  assert.deepEqual(noMatch, [], 'Unknown search must remain empty');
}

assertGenealogySearchContract();

function contentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
  }[extension] || 'application/octet-stream';
}

function resolveRequestPath(urlValue) {
  const url = new URL(urlValue || '/', 'http://127.0.0.1');
  const decoded = decodeURIComponent(url.pathname);
  const relative = decoded.endsWith('/') ? `${decoded}index.html` : decoded;
  const candidate = path.resolve(DIST, `.${relative}`);
  assert.ok(candidate === DIST || candidate.startsWith(`${DIST}${path.sep}`), 'request escaped dist root');
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  const indexCandidate = path.join(candidate, 'index.html');
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) return indexCandidate;
  return null;
}

async function startServer() {
  assert.ok(fs.existsSync(path.join(DIST, 'rodosloviye', 'index.html')), 'dist/rodosloviye/index.html is missing; build production-like dist first');
  const server = http.createServer((request, response) => {
    try {
      const filePath = resolveRequestPath(request.url);
      response.setHeader('Cache-Control', 'no-store');
      if (!filePath) {
        response.statusCode = 404;
        response.end('Not found');
        return;
      }
      response.setHeader('Content-Type', contentType(filePath));
      fs.createReadStream(filePath).pipe(response);
    } catch (error) {
      response.statusCode = 400;
      response.end(error.message);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function waitForViewportStable(page) {
  await page.evaluate(async () => {
    const viewport = document.querySelector('.react-flow__viewport');
    if (!viewport) throw new Error('ReactFlow viewport is missing');
    await new Promise((resolve, reject) => {
      let last = '';
      let stableFrames = 0;
      let frames = 0;
      const tick = () => {
        const current = viewport.getAttribute('style') || getComputedStyle(viewport).transform || '';
        stableFrames = current && current === last ? stableFrames + 1 : 0;
        last = current;
        frames += 1;
        if (stableFrames >= 6) return resolve();
        if (frames > 600) return reject(new Error('ReactFlow viewport did not settle'));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
}

async function waitForAtlasChromeStable(page) {
  await page.evaluate(async () => {
    const selector = '.genealogy-primary-tools button, .genealogy-primary-tools input';
    await new Promise((resolve, reject) => {
      let last = '';
      let stableFrames = 0;
      let frames = 0;
      const tick = () => {
        const current = [...document.querySelectorAll(selector)].map((element) => {
          const rect = element.getBoundingClientRect();
          return [rect.left, rect.top, rect.width, rect.height].join(',');
        }).join('|');
        stableFrames = current && current === last ? stableFrames + 1 : 0;
        last = current;
        frames += 1;
        if (stableFrames >= 4) return resolve();
        if (frames > 600) return reject(new Error('Atlas controls did not settle'));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
}

async function measurePersonViewport(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('.react-flow');
    if (!canvas) throw new Error('ReactFlow root is missing');
    const canvasRect = canvas.getBoundingClientRect();
    const nodes = [...document.querySelectorAll('.react-flow__node')]
      .filter((node) => node.querySelector('.genealogy-node'));

    const visibleIds = [];
    let visibleArea = 0;
    for (const node of nodes) {
      const style = getComputedStyle(node);
      const card = node.querySelector('.genealogy-node');
      const cardStyle = card ? getComputedStyle(card) : null;
      if (
        style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity || '1') <= 0
        || !cardStyle || cardStyle.display === 'none' || cardStyle.visibility === 'hidden'
      ) continue;

      const rect = node.getBoundingClientRect();
      const left = Math.max(rect.left, canvasRect.left);
      const right = Math.min(rect.right, canvasRect.right);
      const top = Math.max(rect.top, canvasRect.top);
      const bottom = Math.min(rect.bottom, canvasRect.bottom);
      const area = Math.max(0, right - left) * Math.max(0, bottom - top);
      if (area > 4) {
        visibleIds.push(node.getAttribute('data-id') || node.textContent?.trim().slice(0, 60) || 'unknown');
        visibleArea += area;
      }
    }

    return {
      mountedPersonNodes: nodes.length,
      visiblePersonCards: visibleIds.length,
      visibleIds,
      visibleArea,
      transform: document.querySelector('.react-flow__viewport')?.getAttribute('style') || '',
    };
  });
}

async function pressFocused(page, locator, key, label) {
  await locator.waitFor({ state: 'visible' });
  await locator.evaluate(node => node.focus({ preventScroll: true }));
  assert.equal(await locator.evaluate(node => document.activeElement === node), true,
    `${label} did not receive DOM focus before ${key}`);
  // Dispatch through the browser keyboard once focus is proven. Using
  // locator.press() here can re-enter Playwright actionability waits while
  // ReactFlow is replacing the same controlled node during WebKit renders.
  await page.keyboard.press(key);
}

async function assertSplitLifecycle(page, touch) {
  const opener = page.getByTitle('Сравнить Мф/Лк');
  const tour = page.getByTitle('Тур');

  if (touch) await opener.tap();
  else await pressFocused(page, opener, 'Enter', 'Split View opener');
  const dialog = page.getByRole('dialog', { name: 'Две родословные Христа' });
  await dialog.waitFor({ state: 'visible' });
  assert.equal(await dialog.evaluate(node =>
    getComputedStyle(node).getPropertyValue('--split-bg').trim()), '#f8f2e7',
  'Split View did not inherit canonical light theme');

  const persons = RUNTIME_PERSONS;
  const screenshotPrefix = `${page.context().browser().browserType().name()}-${page.viewportSize().width}x${page.viewportSize().height}`;
  for (const range of ['david', 'full']) {
    await dialog.getByRole('button', { name: range === 'david' ? 'От Давида' : 'Полностью', exact: true }).click();
    for (const line of getGospelComparison(persons, range).lines) {
      const entries = dialog.locator(`[data-gospel="${line.id}"] [data-gospel-entry]`);
      assert.deepEqual(await entries.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-person-id'))),
        line.entries.map(entry => entry.personId), `${line.id}/${range}: rendered sequence/order is wrong`);
      assert.deepEqual(await dialog.locator(`[data-gospel="${line.id}"] .genealogy-split-person`).allTextContents(),
        line.entries.map(entry => entry.name), `${line.id}/${range}: displayed names differ from the source`);
    }
    await dialog.screenshot({ path: path.join(REPORT_DIR, `${screenshotPrefix}-${range}.png`), animations: 'disabled' });
  }
  const dialogBounds = await dialog.evaluate(node => ({ scrollWidth: node.scrollWidth, clientWidth: node.clientWidth }));
  assert.ok(dialogBounds.scrollWidth <= dialogBounds.clientWidth, 'comparison overflows horizontally');
  for (const button of await dialog.locator('button').all()) {
    if (!await button.isVisible()) continue;
    const bounds = await button.boundingBox();
    assert.ok(bounds && bounds.width >= MIN_TOUCH_TARGET && bounds.height >= MIN_TOUCH_TARGET, 'comparison button is smaller than 44 CSS px');
  }
  const mobileSwitch = dialog.getByRole('group', { name: 'Показать родословную' });
  if (await mobileSwitch.isVisible()) {
    await mobileSwitch.getByRole('button', { name: 'Лука', exact: true }).click();
    assert.equal(await dialog.getByRole('region', { name: 'Родословие по Матфею' }).isVisible(), false);
    assert.equal(await dialog.getByRole('region', { name: 'Родословие по Луке' }).isVisible(), true);
    await mobileSwitch.getByRole('button', { name: 'Матфей', exact: true }).click();
    assert.equal(await dialog.getByRole('region', { name: 'Родословие по Луке' }).isVisible(), false);
    await mobileSwitch.getByRole('button', { name: 'Обе линии', exact: true }).click();
  }

  assert.equal(await page.evaluate(() => {
    const current = document.activeElement;
    const openDialog = document.querySelector('dialog.genealogy-split-dialog[open]');
    return Boolean(openDialog && current && openDialog.contains(current));
  }), true, 'Split View focus did not enter the modal comparison');

  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press('Tab');
    const focusState = await page.evaluate(() => {
      const current = document.activeElement;
      const openDialog = document.querySelector('dialog.genealogy-split-dialog[open]');
      return {
        inside: Boolean(openDialog && current && openDialog.contains(current)),
        title: current instanceof HTMLElement ? current.getAttribute('title') : null,
      };
    });
    assert.equal(focusState.inside, true, `Split View Tab ${index + 1} escaped to the covered page`);
    assert.notEqual(focusState.title, 'Тур', `Split View Tab ${index + 1} reached the covered Tour control`);
  }
  assert.equal(await tour.evaluate((node) => document.activeElement === node), false, 'covered Tour control became focused');

  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await opener.evaluate((node) => document.activeElement === node), true, 'Escape did not restore focus to Split View opener');

  const themeToggle = page.locator('#themeToggle');
  await themeToggle.evaluate(button => button.click());
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));

  await pressFocused(page, opener, 'Enter', 'Split View opener');
  const reopened = page.getByRole('dialog', { name: 'Две родословные Христа' });
  await reopened.waitFor({ state: 'visible' });
  assert.equal(await reopened.evaluate(node =>
    getComputedStyle(node).getPropertyValue('--split-bg').trim()), '#191711',
  'Split View did not follow canonical dark theme');
  await reopened.getByRole('button', { name: 'Закрыть сравнение' }).click();
  await reopened.waitFor({ state: 'detached' });
  assert.equal(await opener.evaluate((node) => document.activeElement === node), true, 'explicit Split View close did not restore focus to opener');

  await themeToggle.evaluate(button => button.click());
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
}

async function assertDepartmentShell(page, browserName, viewport) {
  const main = page.locator('#main-content.genealogy-department');
  await main.waitFor({ state: 'visible' });
  await page.getByRole('heading', { level: 1, name: 'От Адама до Христа' }).waitFor({ state: 'visible' });
  await page.getByRole('heading', { level: 2, name: 'Три входа в исследование' }).waitFor({ state: 'visible' });
  await page.getByRole('heading', { level: 2, name: 'Что именно утверждает линия' }).waitFor({ state: 'visible' });

  assert.equal(await page.getByRole('heading', { name: 'Коротко', exact: true }).count(), 0,
    'Legacy article summary remained in the genealogy department shell');

  const explore = page.getByRole('link', { name: 'Исследовать атлас', exact: true });
  const methodology = page.getByRole('link', { name: 'Как читать связи', exact: true });
  const bibleApp = page.getByRole('link', { name: 'Открыть приложение', exact: true });
  assert.equal(await explore.getAttribute('href'), '#genealogy-tree',
    'Department primary action does not target the atlas');
  assert.equal(await methodology.getAttribute('href'), '#genealogy-methodology',
    'Department methodology action does not target the evidence explanation');
  assert.equal(await bibleApp.getAttribute('href'), '/app/',
    'Department shell lost the canonical Bible App entrypoint');

  for (const heading of ['Исследовать', 'Сравнить', 'Проверить основание']) {
    assert.equal(await main.getByRole('heading', { level: 3, name: heading, exact: true }).count(), 1,
      `Department mode card missing or duplicated: ${heading}`);
  }

  for (const heading of ['Редакторски проверено', 'Интерпретация', 'На проверке']) {
    assert.equal(await main.getByRole('heading', { level: 3, name: heading, exact: true }).count(), 1,
      `Evidence methodology state missing or duplicated: ${heading}`);
  }

  const shellMetrics = await main.evaluate(node => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }));
  assert.ok(shellMetrics.scrollWidth <= shellMetrics.clientWidth,
    `${browserName} ${viewport.width}x${viewport.height}: department shell overflows horizontally`);

  await main.screenshot({
    path: path.join(REPORT_DIR, `${browserName}-${viewport.width}x${viewport.height}-department-shell.png`),
    animations: 'disabled',
  });
}

async function assertGenealogyThemeLifecycle(page, browserName, viewport) {
  async function checkAnchors(theme) {
    await waitForViewportStable(page);
    const view = await measurePersonViewport(page);
    assert.deepEqual([...view.visibleIds].sort(), ['adam', 'noah', 'abram', 'david', 'jesus'].sort(),
      `${browserName} ${viewport.width}x${viewport.height}: ${theme} must retain every L0 story anchor`);
  }
  const app = page.locator('[data-genealogy-app]');
  const toggle = page.locator('#themeToggle');
  await toggle.waitFor({ state: 'attached' });

  const readTheme = () => app.evaluate(node => {
    const style = getComputedStyle(node);
    return {
      dark: document.documentElement.classList.contains('dark'),
      bg: style.getPropertyValue('--genealogy-bg').trim(),
      panel: style.getPropertyValue('--genealogy-panel').trim(),
      text: style.getPropertyValue('--genealogy-text').trim(),
      nodeText: style.getPropertyValue('--genealogy-node-text').trim(),
      actualBg: style.backgroundColor,
      color: style.color,
    };
  });

  const light = await readTheme();
  assert.equal(light.dark, false,
    `${browserName} ${viewport.width}x${viewport.height}: genealogy did not start in canonical light theme`);
  assert.equal(light.bg, '#f4efe5');
  assert.equal(light.panel, '#fffaf2');
  assert.equal(light.text, '#30271d');
  assert.equal(light.nodeText, '#33291f');
  await app.screenshot({
    path: path.join(REPORT_DIR, `${browserName}-${viewport.width}x${viewport.height}-theme-light.png`),
    animations: 'disabled',
  });

  await toggle.evaluate(button => button.click());
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await checkAnchors('dark theme');
  const dark = await readTheme();
  assert.equal(dark.dark, true);
  assert.equal(dark.bg, '#171816');
  assert.equal(dark.panel, '#23251f');
  assert.equal(dark.text, '#ede6d5');
  assert.equal(dark.nodeText, '#f0e3c9');
  assert.notEqual(dark.actualBg, light.actualBg,
    `${browserName} ${viewport.width}x${viewport.height}: atlas background did not change with site theme`);
  assert.notEqual(dark.color, light.color,
    `${browserName} ${viewport.width}x${viewport.height}: atlas text did not change with site theme`);
  await app.screenshot({
    path: path.join(REPORT_DIR, `${browserName}-${viewport.width}x${viewport.height}-theme-dark.png`),
    animations: 'disabled',
  });

  await toggle.evaluate(button => button.click());
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  await checkAnchors('restored light theme');
  const restored = await readTheme();
  assert.equal(restored.bg, light.bg, 'Theme round-trip did not restore genealogy light tokens');
}

// SVG paths are not rectangular buttons: their bounding-box centre can be
// empty or at a crossing. Locate an exposed point on the actual stroke and
// perform an ordinary pointer click. A fully obscured edge fails the contract.
// React Flow renders edges inside the zoom transform and dispatches onEdgeClick
// from a real 'click' on the <g>. A browser only emits 'click' when pointerdown
// and pointerup land within the same element chain, so pressing while the camera
// is still animating can produce a verified pointerdown that never becomes a
// click. Wait for the viewport transform to stop changing before measuring.
async function waitForCameraStable(page, quietMs = 250, timeoutMs = 6000) {
  const started = Date.now();
  let previous = null;
  let stableSince = Date.now();
  while (Date.now() - started < timeoutMs) {
    const current = await page.evaluate(() =>
      document.querySelector('.react-flow__viewport')?.getAttribute('style') ?? '').catch(() => '');
    if (current !== previous) {
      previous = current;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= quietMs) {
      return true;
    }
    await page.waitForTimeout(60);
  }
  return false;
}

async function clickVisibleGenealogyEdge(page, edge) {
  await edge.waitFor({ state: 'visible' });
  const edgeTestId = await edge.evaluate(node =>
    node.closest('[data-testid]')?.getAttribute('data-testid') ?? null);

  // The camera settles asynchronously, so a point measured one round-trip before
  // the press can already be stale: on 320x760 the press landed on rf__wrapper
  // at the coordinate that had just been verified as the edge. Rather than guess
  // a settle delay, the interaction retries itself: measure the exposed point,
  // press, and confirm a pointerdown actually reached THIS edge. Only a press
  // that provably landed on the edge counts; retries are bounded and a failure
  // after exhausting them is still a failure.
  let lastDiagnostic = null;
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    // locator.click() scrolls before dispatching; a manual mouse click does not.
    // The atlas is 100dvh tall and starts below the page header, so a
    // full-detail edge can sit entirely below the fold - its whole bounding box
    // was y 1218..1324 against a 1024 px viewport. Points outside the viewport
    // yield null from elementFromPoint, which looks identical to "obscured".
    // Order matters: scroll, then let the camera settle, and only then measure.
    // Waiting for stability *after* measuring re-introduces exactly the stale
    // coordinate this loop exists to eliminate - the press landed on the sibling
    // rf__edge-eve->abel at a point that had just been verified as adam->seth.
    await edge.scrollIntoViewIfNeeded();
    await waitForCameraStable(page);
    const point = await edge.evaluate(path => {
      const length = path.getTotalLength();
      const matrix = path.getScreenCTM();
      if (!matrix || !length) return null;
      const fractions = [0.5];
      for (let i = 1; i < 25; i++) fractions.push(0.5 - i / 50, 0.5 + i / 50);
      for (const fraction of fractions) {
        const p = path.getPointAtLength(length * fraction).matrixTransform(matrix);
        if (p.x < 0 || p.y < 0 || p.x >= innerWidth || p.y >= innerHeight) continue;
        if (document.elementFromPoint(p.x, p.y) === path) return { x: p.x, y: p.y };
      }
      return null;
    });
    if (!point) {
      lastDiagnostic = await edge.evaluate(path => {
        const length = path.getTotalLength(), matrix = path.getScreenCTM();
        const bounds = path.getBoundingClientRect();
        const hits = matrix ? [0.1, 0.3, 0.5, 0.7, 0.9].map(fraction => {
          const p = path.getPointAtLength(length * fraction).matrixTransform(matrix);
          const hit = document.elementFromPoint(p.x, p.y);
          return { x: Math.round(p.x), y: Math.round(p.y),
            hit: hit?.closest('[data-testid], [data-id]')?.getAttribute('data-testid') ??
              hit?.closest('[data-id]')?.getAttribute('data-id') ?? hit?.tagName ?? null };
        }) : [];
        // Distinguish "off-screen" from "obscured": both make elementFromPoint
        // return null, and only one of them is a reachability defect.
        const points = matrix ? [0.1, 0.3, 0.5, 0.7, 0.9].map(f =>
          path.getPointAtLength(length * f).matrixTransform(matrix)) : [];
        const outside = points.filter(p => p.x < 0 || p.y < 0 || p.x >= innerWidth || p.y >= innerHeight).length;
        return { bounds: bounds.toJSON(), viewport: [innerWidth, innerHeight],
          scrollY: Math.round(scrollY), outsideViewportPoints: `${outside}/${points.length}`, hits };
      });
      await page.waitForTimeout(120);
      continue;
    }
    await page.evaluate(() => {
      window.__gbPress = [];
      if (window.__gbPressCapture) return;
      window.__gbPressCapture = true;
      // Record all three phases: a pointerdown that never becomes a click means
      // the camera moved between press and release, which is a different defect
      // from a press that misses the edge entirely.
      for (const type of ['pointerdown', 'pointerup', 'click']) {
        document.addEventListener(type, event => {
          const node = event.target;
          window.__gbPress.push({
            type,
            testid: node?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? null,
          });
        }, { capture: true });
      }
    });
    // Re-assert the point still belongs to this edge immediately before pressing.
    // Gap between this probe and the press is one CDP round-trip, which is the
    // tightest guarantee available without synthesising the event (a synthetic
    // click would not exercise real hit-testing).
    const stillExposed = await edge.evaluate((path, p) => document.elementFromPoint(p.x, p.y) === path, point);
    if (!stillExposed) {
      await page.waitForTimeout(120);
      continue;
    }
    await page.mouse.click(point.x, point.y);
    const pressed = await page.evaluate(() => window.__gbPress ?? []);
    if (pressed.some(entry => entry.type === 'click' && entry.testid && entry.testid === edgeTestId)) return;
    lastDiagnostic = { point, viewport: await page.evaluate(() => [innerWidth, innerHeight]),
      pressed: pressed.slice(-3), attempt };
    await page.waitForTimeout(120);
  }
  assert.fail(`Relationship ${edgeTestId} could not be reliably pressed: ` + JSON.stringify(lastDiagnostic));
}

// A verified press proves the press landed; it does not by itself prove the app
// re-rendered in the same frame. When the inspector is still closed, press again
// through the same self-checking path, bounded, then report what is actually open.
async function pressEdgeUntilInspectorOpens(page, edge, panel, label) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    if (await panel.isVisible().catch(() => false)) return;
    await clickVisibleGenealogyEdge(page, edge);
    if (await panel.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false)) return;
  }
  const open = await page.locator('[role="complementary"]').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('aria-label')));
  assert.fail(`${label} inspector did not open after verified presses. Open: ` + JSON.stringify(open));
}

// A single user gesture must be enough. Locator clicks and retry loops can mask
// a camera that is still moving: a press that misses, followed by a retry that
// lands, reads as a pass. This witness performs exactly one press and reports
// what that one gesture actually did. Preparation (scroll, camera settle, point
// measurement) is not part of the gesture and may repeat; the gesture may not.
async function measureExposedEdgePoint(page, edge) {
  await edge.scrollIntoViewIfNeeded();
  await waitForViewportStable(page);
  return edge.evaluate(path => {
    const length = path.getTotalLength();
    const matrix = path.getScreenCTM();
    if (!matrix || !length) return null;
    const fractions = [0.5];
    for (let i = 1; i < 25; i += 1) fractions.push(0.5 - i / 50, 0.5 + i / 50);
    for (const fraction of fractions) {
      const point = path.getPointAtLength(length * fraction).matrixTransform(matrix);
      if (point.x < 0 || point.y < 0 || point.x >= innerWidth || point.y >= innerHeight) continue;
      if (document.elementFromPoint(point.x, point.y) === path) return { x: point.x, y: point.y };
    }
    return null;
  });
}

async function pressEdgeExactlyOnce(page, edge, label) {
  const point = await measureExposedEdgePoint(page, edge);
  assert.ok(point, `${label}: no exposed point on the edge after the camera settled`);
  const edgeTestId = await edge.evaluate(node =>
    node.closest('[data-testid]')?.getAttribute('data-testid') ?? null);

  await page.evaluate(() => {
    window.__gbSinglePress = [];
    if (window.__gbSinglePressCapture) return;
    window.__gbSinglePressCapture = true;
    // All three phases matter: a pointerdown without a click means the camera
    // moved between press and release, which is a different defect from a press
    // that misses the edge entirely.
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      document.addEventListener(type, event => {
        window.__gbSinglePress.push({
          type,
          testid: event.target?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? null,
        });
      }, { capture: true });
    }
  });

  const stillExposed = await edge.evaluate((path, p) => document.elementFromPoint(p.x, p.y) === path, point);
  assert.ok(stillExposed, `${label}: the measured point left the edge before the single press`);

  const touch = (page.viewportSize()?.width ?? 999) <= 430;
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);

  const phases = await page.evaluate(() => window.__gbSinglePress ?? []);
  const reached = type => phases.some(entry => entry.type === type && entry.testid === edgeTestId);
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    assert.ok(reached(type), `${label}: the single ${touch ? 'tap' : 'click'} did not reach this edge (${type}). ` +
      `Phases: ${JSON.stringify(phases.slice(-6))}`);
  }
  return { phases, edgeTestId, touch };
}

async function closePersonDrawer(page) {
  await page.keyboard.press('Escape');
  await page.locator('[data-genealogy-details]').waitFor({ state: 'detached' }).catch(() => {});
}

async function assertPendingParentDisclosure(page, browserName, viewport) {
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  const search = page.getByRole('combobox', { name: 'Поиск по имени' });
  const fixtures = [
    { personId: 'reuben', search: 'Рувим', parentName: 'Иаков', relation: 'Отец', pending: true },
    { personId: 'jacob', search: 'Иаков', parentName: 'Исаак', relation: 'Отец', pending: false },
    { personId: 'esau', search: 'Исав', parentName: 'Исаак', relation: 'Отец', pending: true },
  ];

  for (const fixture of fixtures) {
    await search.fill(fixture.search);
    await page.waitForFunction(personId => {
      const app = document.querySelector('[data-genealogy-app]');
      return app?.getAttribute('data-genealogy-search-person') === personId
        || document.getElementById(`genealogy-search-option-${personId}`) !== null;
    }, fixture.personId);
    if (await page.locator('[data-genealogy-app]').getAttribute('data-genealogy-search-person') !== fixture.personId) {
      const option = page.locator(`#genealogy-search-option-${fixture.personId}`);
      await option.waitFor({ state: 'visible' });
      await option.click();
      await page.waitForFunction(personId =>
        document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === personId,
      fixture.personId);
    }

    await waitForViewportStable(page);
    await page.locator(`.react-flow__node[data-id="${fixture.personId}"]`).click();
    const details = page.locator('[data-genealogy-details]');
    await details.waitFor({ state: 'visible' });
    const parents = details.locator('.genealogy-family__group').filter({ hasText: 'Родители' });
    assert.equal(await parents.count(), 1, `${label}: ${fixture.personId} has no unique parents group`);
    const parentEntry = parents.locator('.genealogy-family-person').filter({ hasText: fixture.parentName });
    assert.equal(await parentEntry.count(), 1,
      `${label}: ${fixture.personId} has no unique ${fixture.relation} entry for ${fixture.parentName}`);
    const summary = await parentEntry.textContent() ?? '';
    const accessibleName = await parentEntry.getAttribute('aria-label') ?? '';
    assert.match(summary, new RegExp(fixture.relation),
      `${label}: ${fixture.personId}'s parent summary lost its ${fixture.relation} label`);
    assert.match(accessibleName, new RegExp(fixture.relation),
      `${label}: ${fixture.personId}'s parent control lost its accessible ${fixture.relation} label`);

    if (fixture.pending) {
      assert.match(summary, /ссылки проверяются/,
        `${label}: ${fixture.parentName}→${fixture.personId} pending evidence is missing from the visible parent summary`);
      assert.match(accessibleName, /ссылки проверяются/,
        `${label}: ${fixture.parentName}→${fixture.personId} pending evidence is missing from the accessible name`);
    } else {
      assert.doesNotMatch(summary, /ссылки проверяются/,
        `${label}: reviewed ${fixture.parentName}→${fixture.personId} was mislabeled pending`);
      assert.doesNotMatch(accessibleName, /ссылки проверяются/,
        `${label}: reviewed ${fixture.parentName}→${fixture.personId} has a false pending accessible label`);
    }
    await closePersonDrawer(page);
  }
}

async function assertPendingSpouseDisclosure(page, browserName, viewport) {
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  const search = page.getByRole('combobox', { name: 'Поиск по имени' });
  await search.fill('Салмон');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'salmon');
  await waitForViewportStable(page);
  await page.locator('.react-flow__node[data-id="salmon"]').click();
  const details = page.getByRole('complementary', { name: 'Детали: Салмон' });
  await details.waitFor({ state: 'visible' });

  const family = await details.locator('.genealogy-family-person').evaluateAll(buttons =>
    buttons.map(button => ({ text: button.textContent ?? '', label: button.getAttribute('aria-label') ?? '' })));
  const rahabSpouse = family.find(entry => entry.text.includes('Раав'));
  assert.ok(rahabSpouse, `${label}: Salmon's family group lost Rahab as a spouse`);
  assert.match(rahabSpouse.text, /ссылки проверяются/,
    `${label}: Salmon's family group presents an unreviewed marriage as ordinary: "${rahabSpouse.text}"`);
  assert.match(rahabSpouse.label, /ссылки проверяются/,
    `${label}: the pending caveat is missing from the spouse control's accessible name`);

  const relationsSection = details.locator('.genealogy-person-relations');
  assert.match(await relationsSection.textContent(), /ссылки проверяются/,
    `${label}: the relations section dropped the pending caveat`);

  await details.locator('.genealogy-family-person', { hasText: 'Вооз' }).click();
  const boazDetails = page.getByRole('complementary', { name: 'Детали: Вооз' });
  await boazDetails.waitFor({ state: 'visible' });
  const boazFamily = await boazDetails.locator('.genealogy-family-person').evaluateAll(buttons =>
    buttons.map(button => button.textContent ?? ''));
  assert.ok(boazFamily.some(text => text.includes('Салмон')),
    `${label}: Boaz lost his father Salmon: ${JSON.stringify(boazFamily)}`);
  assert.ok(boazFamily.some(text => text.includes('Раав')),
    `${label}: Boaz lost his mother Rahab: ${JSON.stringify(boazFamily)}`);
  await closePersonDrawer(page);
}

async function assertSingleGestureEdgePress(page, browserName, viewport) {
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  const search = page.getByRole('combobox', { name: 'Поиск по имени' });

  await search.fill('Исаак');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'isaac');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') === '2');
  await waitForViewportStable(page);
  const reviewedEdge = page.locator('[data-testid="rf__edge-abram->isaac"] .react-flow__edge-interaction');
  await reviewedEdge.waitFor({ state: 'visible' });
  const reviewedPanel = page.getByRole('complementary', { name: 'Основание связи: Авраам — Исаак' });
  assert.equal(await reviewedPanel.isVisible().catch(() => false), false,
    `${label}: the relation inspector was already open before the single gesture`);
  const reviewedPress = await pressEdgeExactlyOnce(page, reviewedEdge, 'Abraham-Isaac single gesture');
  await reviewedPanel.waitFor({ state: 'visible' });
  assert.equal(await reviewedPanel.getByText('Редакторски проверено · прямой текст', { exact: true }).isVisible(), true,
    `${label}: one verified ${reviewedPress.touch ? 'tap' : 'click'} did not open reviewed evidence`);
  await page.keyboard.press('Escape');
  await reviewedPanel.waitFor({ state: 'detached' });

  await search.fill('Сиф');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'seth');
  await waitForViewportStable(page);
  const pendingEdge = page.locator('[data-testid="rf__edge-adam->seth"] .react-flow__edge-interaction');
  await pendingEdge.waitFor({ state: 'visible' });
  const pendingPanel = page.getByRole('complementary', { name: 'Основание связи: Адам — Сиф' });
  assert.equal(await pendingPanel.isVisible().catch(() => false), false,
    `${label}: the pending inspector was already open before the single gesture`);
  const pendingPress = await pressEdgeExactlyOnce(page, pendingEdge, 'Adam-Seth single gesture');
  await pendingPanel.waitFor({ state: 'visible' });
  assert.equal(await pendingPanel.getByText('Ссылки к самой связи ещё не проверены', { exact: true }).isVisible(), true,
    `${label}: one verified ${pendingPress.touch ? 'tap' : 'click'} did not open the pending caveat`);
  assert.equal(await pendingPanel.getByText('Редакторски проверено · прямой текст', { exact: true }).count(), 0,
    `${label}: the single gesture on a pending relation produced reviewed evidence`);
  await page.keyboard.press('Escape');
  await pendingPanel.waitFor({ state: 'detached' });
}

async function assertFamilyMiniatures(page) {
  const portraits = await page.locator('[data-g09-miniature]').evaluateAll(nodes => nodes.map(node => {
    const card = node.closest('[data-g09-family-person]');
    const art = node.getBoundingClientRect();
    const obscured = [...card.querySelectorAll('text')].filter(label => {
      const text = label.getBoundingClientRect();
      return text.right > art.left && text.left < art.right && text.bottom > art.top && text.top < art.bottom;
    });
    return { id: node.dataset.g09Miniature, owner: card.dataset.g09FamilyPerson,
      visible: art.width > 0 && art.height > 0, obscured: obscured.map(el => el.textContent) };
  }));
  assert.deepEqual(portraits.map(p => p.id).sort(),
    ['abram', 'bethuel', 'esau', 'isaac', 'jacob', 'leah', 'rachel', 'rebekah', 'sarah']);
  for (const p of portraits) {
    assert.equal(p.id, p.owner);
    assert.ok(p.visible && !p.obscured.length, JSON.stringify(p));
  }
}

async function assertDrawerCloseHit(button) {
  // A trial click waits for stability and can hide a focused control that
  // starts outside the viewport while its parent slides in.
  const initial = await button.evaluate(el => {
    const { left, right } = el.getBoundingClientRect();
    return { left, right, viewport: window.innerWidth, name: el.getAttribute('aria-label') };
  });
  assert.ok(initial.left >= 0 && initial.right <= initial.viewport,
    'Drawer close button starts off screen: ' + JSON.stringify(initial));
  await button.click({ trial: true });
  const measure = () => button.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const misses = [];
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
      const x = rect.x + rect.width * fx;
      const y = rect.y + rect.height * fy;
      const hit = document.elementFromPoint(x, y);
      if (!el.contains(hit)) misses.push({ x, y, tag: hit?.tagName, id: hit?.id, class: hit?.getAttribute('class') });
    }
    return misses;
  });
  const missed = await measure();
  assert.deepEqual(missed, [], 'Drawer close button is covered: ' + JSON.stringify(missed));
  const page = button.page();
  // No trial click here. The old absolute close target slipped behind
  // site search after 52px on desktop and off screen on small phones.
  for (const offset of page.viewportSize().width >= 640 ? [52, 136] : [220]) {
    const before = await page.evaluate(() => window.scrollY);
    try {
      // Switching the site header on a phone can re-anchor the document
      // (220 requested, 209 observed). Cross that boundary, let layout settle,
      // then verify the exact test offset before probing all nine points.
      await page.evaluate(async top => {
        window.scrollTo({ top, behavior: 'instant' });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        window.scrollTo({ top, behavior: 'instant' });
      }, offset);
      await page.waitForFunction(top => Math.abs(window.scrollY - top) < 1, offset, { timeout: 2500 });
      const scrolled = await measure();
      assert.deepEqual(scrolled, [], 'Scrolled close button is covered: ' + JSON.stringify(scrolled));
    } finally {
      await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), before);
    }
  }
}

async function assertFocusInteractions(page) {
  await page.getByRole('combobox', { name: 'Поиск по имени' }).fill('Исаак');
  await waitForViewportStable(page);
  await page.locator('.react-flow__node[data-id="isaac"]').click();
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  const details = page.locator('[data-genealogy-details]');
  const closeBox = await details.getByRole('button', { name: 'Закрыть панель' }).boundingBox();
  assert.ok(closeBox && closeBox.width >= MIN_TOUCH_TARGET && closeBox.height >= MIN_TOUCH_TARGET, 'Person close control is too small');
  await assertDrawerCloseHit(details.getByRole('button', { name: 'Закрыть панель' }));
  assert.equal(await details.getByRole('button', { name: 'Закрыть панель' }).evaluate(node => document.activeElement === node), true,
    'Focus did not enter the person drawer');
  assert.equal(await details.evaluate(node => node.scrollWidth <= node.clientWidth), true, 'Person drawer overflows horizontally');
  await page.locator('[data-genealogy-app]').screenshot({ path: path.join(REPORT_DIR,
    `${page.context().browser().browserType().name()}-${page.viewportSize().width}x${page.viewportSize().height}-details.png`), animations: 'disabled' });

  const fatherNav = details.getByRole('button', { name: 'Авраам Отец — открыть человека' });
  const motherNav = details.getByRole('button', { name: 'Сарра Мать — открыть человека' });
  for (const control of [fatherNav, motherNav]) {
    await control.waitFor({ state: 'visible' });
    const box = await control.boundingBox();
    assert.ok(box && box.height >= MIN_TOUCH_TARGET,
      'Family navigation control is smaller than the 44px touch target');
  }

  if ((page.viewportSize()?.width ?? 999) <= 430) await fatherNav.tap();
  else await fatherNav.click();
  await page.getByRole('complementary', { name: 'Детали: Авраам' }).waitFor({ state: 'visible' });
  await waitForViewportStable(page);
  assert.equal(await page.locator('[data-genealogy-app]').getAttribute('data-genealogy-active-person'), 'abram',
    'Family navigation did not update the active genealogy person to Abraham');
  assert.ok((await measurePersonViewport(page)).visibleIds.includes('abram'),
    'Family navigation did not center Abraham into the useful viewport');

  const abrahamDetails = page.getByRole('complementary', { name: 'Детали: Авраам' });
  const backToIsaac = abrahamDetails.getByRole('button', { name: 'Исаак Сын — открыть человека' });
  await backToIsaac.waitFor({ state: 'visible' });
  if ((page.viewportSize()?.width ?? 999) <= 430) await backToIsaac.tap();
  else await backToIsaac.click();
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  await waitForViewportStable(page);
  assert.equal(await page.locator('[data-genealogy-app]').getAttribute('data-genealogy-active-person'), 'isaac',
    'Reverse family navigation did not restore Isaac as the active person');
  assert.ok((await measurePersonViewport(page)).visibleIds.includes('isaac'),
    'Reverse family navigation did not center Isaac into the useful viewport');

  for (const id of ['abram', 'sarah']) {
    await page.waitForFunction(personId => {
      const node = document.querySelector(`.react-flow__node[data-id="${personId}"] .genealogy-node`);
      return node && Number.parseFloat(getComputedStyle(node).opacity) > 0.5;
    }, id);
  }
  await page.getByRole('button', { name: 'Закрыть панель', exact: true }).click();
  const isaacNode = page.locator('.react-flow__node[data-id="isaac"]');
  await page.evaluate(() => {
    window.__genealogyKeyTrace = [];
    document.addEventListener('keydown', event => {
      window.__genealogyKeyTrace.push({ type: event.type, key: event.key, composing: event.isComposing,
        target: event.target instanceof Element ? event.target.closest('.react-flow__node')?.getAttribute('data-id') : null,
        focused: document.activeElement?.getAttribute('data-id') });
    }, true);
    document.addEventListener('focusin', event => {
      window.__genealogyKeyTrace.push({ type: event.type,
        target: event.target instanceof Element ? event.target.closest('.react-flow__node')?.getAttribute('data-id') : null });
    }, true);
  });
  const assertNodeFocus = async (id, message) => {
    // Observe React's completed focus/selection update; do not assume that
    // returning from the browser key dispatch also flushed its render queue.
    await page.waitForFunction(expected => document.activeElement?.getAttribute('data-id') === expected
      && document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-active-person') === expected,
    id, { timeout: 5000 }).catch(() => undefined);
    const state = await page.evaluate(expected => {
      const node = document.querySelector(`.react-flow__node[data-id="${expected}"]`);
      return { focused: document.activeElement?.getAttribute('data-id'),
        selected: document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-active-person'),
        target: node ? { style: node.getAttribute('style'), tabIndex: node.getAttribute('tabindex'),
          visibility: getComputedStyle(node).visibility, width: node.getBoundingClientRect().width,
          height: node.getBoundingClientRect().height } : null,
        keys: window.__genealogyKeyTrace };
    }, id);
    assert.equal(state.focused, id, `${message}; focus state: ${JSON.stringify(state)}`);
    assert.equal(state.selected, id, 'Keyboard focus and selected genealogy person disagree');
  };
  await pressFocused(page, isaacNode, 'ArrowUp', 'Isaac genealogy node');
  await assertNodeFocus('abram', 'ArrowUp left keyboard focus on Isaac');
  await page.keyboard.press('ArrowUp');
  await assertNodeFocus('terah', 'A second family-navigation key did not reach Terah');
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.react-flow__node').count(), EXPECTED_PERSON_NODES, 'Read-only atlas allowed a person to be deleted');
  await page.keyboard.press('Enter');
  await page.getByRole('complementary', { name: 'Детали: Фарра' }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Закрыть панель', exact: true }).focus();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-genealogy-details]').count(), 0, 'Escape in person details did not close the panel');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'terah', 'Person details did not restore node focus');
  await pressFocused(page, isaacNode, 'Enter', 'Isaac genealogy node');
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Закрыть панель', exact: true }).click();
  const opener = page.getByTitle('Сравнить Мф/Лк');
  await pressFocused(page, opener, 'Enter', 'Split View opener');
  const dialog = page.getByRole('dialog', { name: 'Две родословные Христа' });
  await dialog.waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-genealogy-details]').count(), 0, 'Enter on comparison reopened person details');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await opener.evaluate(node => document.activeElement === node), true);
  const filter = page.getByRole('button', { name: 'Каинова', exact: true });
  // A native close event is queued. Move to the next control in the same
  // task as close(), before the callback runs, to reproduce rapid tabbing.
  await opener.click();
  await dialog.waitFor({ state: 'visible' });
  await filter.evaluate(button => {
    document.querySelector('[data-genealogy-app] dialog[open]').close();
    button.focus();
  });
  await page.locator('[data-genealogy-app] dialog').waitFor({ state: 'detached' });
  assert.equal(await filter.evaluate(button => document.activeElement === button), true,
    'Delayed comparison close stole focus from the next toolbar control');
  await filter.focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.querySelector('.genealogy-filter-tools button[aria-pressed="true"]')?.textContent === 'Каинова');
  assert.equal(await filter.getAttribute('aria-pressed'), 'true', 'Space did not activate the filter');
  assert.equal(await page.locator('[data-genealogy-focus-count]').count(), 0, 'Excluded person left stale focus');
  assert.equal(await page.locator('[data-genealogy-details]').count(), 0, 'Excluded person left stale details');
  // Search must reveal a person even when the active filter excludes them.
  await page.getByRole('combobox', { name: 'Поиск по имени' }).fill('Исаак');
  await page.waitForFunction(() => document.querySelector('.genealogy-filter-tools button[aria-pressed="true"]')?.textContent === 'Все');
  await page.waitForFunction(() => document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') === '2');
  await waitForViewportStable(page);
  await pressFocused(page, isaacNode, 'Enter', 'Isaac genealogy node');
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Закрыть панель', exact: true }).click();

  // A direct family edge opens evidence; a folded semantic path is tested
  // separately by navigation and must never masquerade as one direct relation.
  const abrahamIsaacEdge = page.locator('[data-testid="rf__edge-abram->isaac"] .react-flow__edge-interaction');
  const relationPanel = page.getByRole('complementary', { name: 'Основание связи: Авраам — Исаак' });
  await pressEdgeUntilInspectorOpens(page, abrahamIsaacEdge, relationPanel, 'Abraham-Isaac');
  await relationPanel.waitFor({ state: 'visible', timeout: 10000 }).catch(async () => {
    const complementaries = await page.locator('[role="complementary"]')
      .evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label') ?? n.getAttribute('data-genealogy-relation-details') ?? n.className));
    assert.fail('Relation inspector did not open after a press that reached the edge. ' +
      JSON.stringify({ openComplementaries: complementaries, url: page.url() }));
  });
  assert.equal(await relationPanel.getByRole('button', { name: 'Закрыть сведения о связи' })
    .evaluate(node => document.activeElement === node), true,
  'Focus did not enter the relationship inspector');
  const relationCloseBox = await relationPanel.getByRole('button', { name: 'Закрыть сведения о связи' }).boundingBox();
  assert.ok(relationCloseBox && relationCloseBox.width >= MIN_TOUCH_TARGET && relationCloseBox.height >= MIN_TOUCH_TARGET,
    'Relationship inspector close control is too small');
  await assertDrawerCloseHit(relationPanel.getByRole('button', { name: 'Закрыть сведения о связи' }));
  assert.equal(await relationPanel.getByText('Редакторски проверено · прямой текст', { exact: true }).isVisible(), true,
    'Reviewed Matthew relation status is not visible to the user');
  assert.equal(await relationPanel.getByText('Мф 1:2', { exact: true }).isVisible(), true,
    'Reviewed Abraham–Isaac relation omitted its exact source');
  assert.ok((await relationPanel.locator('text=Матфей').count()) + (await relationPanel.locator('text=Лука').count()) > 0,
    'Relationship inspector omitted Gospel textual adjacency context');
  assert.equal(await relationPanel.evaluate(node => node.scrollWidth <= node.clientWidth), true,
    'Relationship inspector overflows horizontally');
  await page.keyboard.press('Escape');
  await relationPanel.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'abram',
    'Relationship inspector did not restore focus to the source genealogy node');

  // Preserve the pending-status browser witness after Abraham–Isaac is reviewed.
  // Gospel adjacency alone does not certify the Adam–Seth family relation.
  await page.getByRole('combobox', { name: 'Поиск по имени' }).fill('Сиф');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'seth');
  await waitForViewportStable(page);
  const adamSethEdge = page.locator('[data-testid="rf__edge-adam->seth"] .react-flow__edge-interaction');
  const pendingPanel = page.getByRole('complementary', { name: 'Основание связи: Адам — Сиф' });
  await pressEdgeUntilInspectorOpens(page, adamSethEdge, pendingPanel, 'Adam-Seth');
  assert.equal(await pendingPanel.getByText('Ссылки к самой связи ещё не проверены', { exact: true }).isVisible(), true,
    'Pending relation-level review status is not visible to the user');
  assert.ok((await pendingPanel.locator('text=Лука').count()) > 0,
    'Pending relation omitted its Gospel textual adjacency context');
  assert.equal(await pendingPanel.getByText('Редакторски проверено · прямой текст', { exact: true }).count(), 0,
    'Pending relation falsely claims reviewed direct-text evidence');
  assert.equal(await pendingPanel.evaluate(node => node.scrollWidth <= node.clientWidth), true,
    'Pending relationship inspector overflows horizontally');
  await page.keyboard.press('Escape');
  await pendingPanel.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'adam',
    'Pending relation inspector did not restore focus to its source person');

  // Both parents must remain independently clickable. On a narrow viewport,
  // searching the child need not expose the mother's entire incoming route.
  // Use the ordinary search UI to bring the mother into view, and test the
  // actual SVG pointer target (not a synthetic dispatch or force click).
  await page.getByRole('combobox', { name: 'Поиск по имени' }).fill('Ева');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'eve');
  await waitForViewportStable(page);
  await page.getByRole('button', { name: 'Отдалить', exact: true }).click();
  await waitForViewportStable(page);
  assert.equal(await page.locator('[data-genealogy-app]').getAttribute('data-genealogy-level'), '2',
    'Mother relation pointer test must remain in full-detail mode');
  const eveSethEdge = page.locator('[data-testid="rf__edge-eve->seth"] .react-flow__edge-interaction');
  const motherPanel = page.getByRole('complementary', { name: 'Основание связи: Ева — Сиф' });
  await pressEdgeUntilInspectorOpens(page, eveSethEdge, motherPanel, 'Eve-Seth (mother)');
  assert.equal(await motherPanel.getByText('Мать → ребёнок', { exact: true }).isVisible(), true);
  assert.equal(await motherPanel.getByText('Редакторски проверено · прямой текст', { exact: true }).isVisible(), true);
  assert.equal(await motherPanel.getByText('Быт 4:25', { exact: true }).isVisible(), true);
  await page.keyboard.press('Escape');
  await motherPanel.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'eve',
    'Maternal relation inspector did not restore focus to its source person');

}

async function assertLegalRelationInteractions(page) {
    const personSearch = page.getByRole('combobox', { name: 'Поиск по имени' });
    await personSearch.fill('Иосиф (Обручник)');
    await page.waitForFunction(() =>
      document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'joseph_nt');
    await waitForViewportStable(page);
    await page.locator('.react-flow__node[data-id="joseph_nt"]').click();

    const josephDetails = page.getByRole('complementary', { name: 'Детали: Иосиф (Обручник)' });
    await josephDetails.waitFor({ state: 'visible' });
    const legalRelation = josephDetails.getByRole('button', {
      name: 'Открыть основание связи: Иосиф (Обручник) — Иисус Христос',
    });
    await legalRelation.waitFor({ state: 'visible' });
    // GBS-GENEALOGY-RELATION-LABEL-DIRECTION: the short role belongs to the
    // SELECTED person, so the peer's name alone was ambiguous. Require the
    // explicit data direction on both ends of the same relation.
    assert.equal(await legalRelation.getAttribute('data-relation-direction'), 'Иосиф (Обручник) → Иисус Христос',
      'Joseph relation lost its explicit subject → object direction');
    assert.equal(await legalRelation.getByText('Иосиф (Обручник) → Иисус Христос', { exact: true }).isVisible(), true,
      'Joseph relation direction is not visible to the reader');
    assert.equal(await legalRelation.getByText('Юридический родитель', { exact: true }).isVisible(), true,
      'Joseph detail drawer did not expose the legal-parent relation');
    assert.equal(await legalRelation.getByText('прямой текст', { exact: true }).isVisible(), true,
      'Joseph legal-parent relation lost its evidence status');
    const legalRelationBox = await legalRelation.boundingBox();
    assert.ok(legalRelationBox && legalRelationBox.height >= MIN_TOUCH_TARGET,
      'Person relation evidence control is smaller than the 44px touch target');
    if ((page.viewportSize()?.width ?? 999) <= 430) await legalRelation.tap();
    else await legalRelation.click();

    const legalPanel = page.getByRole('complementary', {
      name: 'Основание связи: Иосиф (Обручник) — Иисус Христос',
    });
    await legalPanel.waitFor({ state: 'visible' });
    assert.equal(await legalPanel.getByText('Связь квалифицирована как юридическая / небиологическая.', { exact: true }).isVisible(), true,
      'Legal-parent inspector did not expose non-biological qualification');
    assert.equal(await legalPanel.getByText('Мф 1:18–25', { exact: true }).isVisible(), true,
      'Legal-parent inspector omitted reviewed virgin-birth evidence');
    await page.keyboard.press('Escape');
    await legalPanel.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'joseph_nt',
      'Legal-parent inspector did not restore focus to Joseph');

    await personSearch.fill('Иисус Христос');
    await page.waitForFunction(() =>
      document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'jesus');
    await waitForViewportStable(page);
    await page.locator('.react-flow__node[data-id="jesus"]').click();

    const jesusDetails = page.getByRole('complementary', { name: 'Детали: Иисус Христос' });
    await jesusDetails.waitFor({ state: 'visible' });
    const childSideLegalRelation = jesusDetails.getByRole('button', {
      name: 'Открыть основание связи: Иисус Христос — Иосиф (Обручник)',
    });
    await childSideLegalRelation.waitFor({ state: 'visible' });
    assert.equal(await childSideLegalRelation.getAttribute('data-relation-direction'), 'Иосиф (Обручник) → Иисус Христос',
      'Reverse-side relation must keep the same canonical data direction');
    assert.equal(await childSideLegalRelation.getByText('Иосиф (Обручник) → Иисус Христос', { exact: true }).isVisible(), true,
      'Reverse-side relation direction is not visible to the reader');
    assert.equal(await childSideLegalRelation.getByText('Юридический ребёнок', { exact: true }).isVisible(), true,
      'Jesus detail drawer did not expose the reverse side of legal parentage');
    if ((page.viewportSize()?.width ?? 999) <= 430) await childSideLegalRelation.tap();
    else await childSideLegalRelation.click();

    const childSidePanel = page.getByRole('complementary', {
      name: 'Основание связи: Иосиф (Обручник) — Иисус Христос',
    });
    await childSidePanel.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await childSidePanel.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'jesus',
      'Relation inspector returned focus to relation.from instead of the person who opened it');

    // Father/mother/spouse directions must be equally explicit from the
    // child-side card: Cain used to read «Ребёнок / Адам», implying Adam was
    // the child. The direction line now removes that misreading.
    await personSearch.fill('Каин');
    await page.waitForFunction(() =>
      document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'cain');
    await waitForViewportStable(page);
    await page.locator('.react-flow__node[data-id="cain"]').click();
    const cainDetails = page.getByRole('complementary', { name: 'Детали: Каин' });
    await cainDetails.waitFor({ state: 'visible' });
    const adamRelation = cainDetails.getByRole('button', {
      name: 'Открыть основание связи: Каин — Адам',
    });
    await adamRelation.waitFor({ state: 'visible' });
    assert.equal(await adamRelation.getAttribute('data-relation-direction'), 'Адам → Каин',
      'Cain/Adam relation lost its explicit father → child direction');
    assert.equal(await adamRelation.getByText('Адам → Каин', { exact: true }).isVisible(), true,
      'Cain/Adam relation direction is not visible to the reader');
    const eveRelation = cainDetails.getByRole('button', {
      name: 'Открыть основание связи: Каин — Ева',
    });
    assert.equal(await eveRelation.getAttribute('data-relation-direction'), 'Ева → Каин',
      'Cain/Eve relation lost its explicit mother → child direction');
}


async function assertGraphKeyboard(page, screenshotPrefix) {
  const graph = page.locator('.genealogy-canvas');
  const search = page.getByRole('combobox', { name: 'Поиск по имени' });
  const reset = page.getByRole('button', { name: 'Обзор древа', exact: true });
  const edgeStop = graph.locator('.react-flow__edge[tabindex="0"]');
  const cardStop = graph.locator('.react-flow__node[tabindex="0"]');
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-id'));
  const press = key => page.keyboard.press(key);
  const level = n => page.waitForFunction(value =>
    document.querySelector('[data-genealogy-app]')?.dataset.genealogyLevel === value, String(n), { timeout: 5000 });
  assert.equal(await edgeStop.count(), 1);
  assert.equal(await cardStop.count(), 1);
  await edgeStop.focus();
  await press('Home');
  assert.match(await focused(), /^folded:/);
  await press('Enter');
  await level(2);
  await page.waitForFunction(() => document.activeElement?.matches('.react-flow__node'), undefined, { timeout: 5000 });
  assert.equal(await page.locator('[data-genealogy-relation-details]').count(), 0, 'A folded path is not a direct parent link');
  await reset.click();
  await level(0);
  await search.fill('Адам');
  await level(2);
  await waitForViewportStable(page);
  assert.equal(await edgeStop.count(), 1);
  assert.equal(await cardStop.count(), 1);
  assert.equal(await cardStop.getAttribute('data-id'), 'adam');
  const all = await graph.locator('.react-flow__edge').evaluateAll(edges =>
    edges.map(g => g.getAttribute('aria-label')));
  assert.ok(all.length > 150 && all.every(label => label && /[А-Яа-яЁё]/.test(label) && !label.startsWith('Edge from ')));
  await search.focus();
  for (let i = 0; i < 16 && !await edgeStop.evaluate(e => e === document.activeElement); i++) await press('Tab');
  assert.ok(await edgeStop.evaluate(e => e === document.activeElement), 'Search must reach the relation stop in one pass over the toolbar');
  const first = await focused();
  await press('ArrowRight');
  assert.notEqual(await focused(), first, 'Next relation did not move focus');
  await press('ArrowLeft');
  assert.equal(await focused(), first);
  for (let i = 0; i < 6 && await focused() !== 'adam->seth'; i++) await press('ArrowRight');
  assert.equal(await focused(), 'adam->seth');
  await graph.screenshot({ path: path.join(REPORT_DIR, screenshotPrefix + '-relation-keys.png'), animations: 'disabled' });
  const panel = page.getByRole('complementary', { name: 'Основание связи: Адам — Сиф' });
  for (const key of ['Enter', 'Space']) {
    await press(key);
    await panel.waitFor({ state: 'visible', timeout: 5000 });
    await press('Escape');
    await panel.waitFor({ state: 'detached', timeout: 5000 });
    assert.equal(await focused(), 'adam->seth', 'Escape must restore the keyboard connection');
  }
  await press('Tab');
  assert.equal(await focused(), 'adam', 'Tab must skip the remaining edges');
  await press('PageDown');
  await page.waitForFunction(() => document.activeElement?.matches('.react-flow__node:not([data-id="adam"])'),
    undefined, { timeout: 5000 });
  await press('PageUp');
  await page.waitForFunction(() => document.activeElement?.matches('.react-flow__node[data-id="adam"]'),
    undefined, { timeout: 5000 });
  await reset.click();
  await level(0);
  await waitForViewportStable(page);
}

async function assertAtlasNavigation(page, viewport, screenshotPrefix) {
  const app = page.locator('[data-genealogy-app]');
  await app.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') === '0');
  await waitForAtlasChromeStable(page);
  const overview = await measurePersonViewport(page);
  assert.deepEqual([...overview.visibleIds].sort(), ['adam', 'noah', 'abram', 'david', 'jesus'].sort(), 'Initial L0 must show every story anchor');
  if (viewport.width === 320) {
    // A remount at the very same dimensions still needs a fresh camera.
    await app.locator('[data-genealogy-atlas-toggle]').click();
    await app.locator('[data-g09-exit-spatial]').click();
    await app.locator('.react-flow__node .genealogy-node').first().waitFor({ state: 'attached' });
    await waitForViewportStable(page);
    const remount = await measurePersonViewport(page);
    assert.deepEqual([...remount.visibleIds].sort(), [...overview.visibleIds].sort(),
      'Classic anchors after returning from the atlas: ' + remount.transform);
  }
  const storyAnchorGeometry = await app.evaluate(() => {
    const ids = ['adam', 'noah', 'abram', 'david', 'jesus'];
    return ids.map(id => {
      const node = document.querySelector(`.react-flow__node[data-id="${id}"]`);
      const card = node?.querySelector('.genealogy-landmark');
      const rect = card?.getBoundingClientRect();
      return {
        id,
        visible: Boolean(card && rect && rect.width > 0 && rect.height > 0 && getComputedStyle(card).visibility !== 'hidden'),
        box: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null,
      };
    });
  });
  assert.deepEqual(storyAnchorGeometry.filter(item => item.visible).map(item => item.id).sort(),
    ['adam', 'noah', 'abram', 'david', 'jesus'].sort(), 'All five story-anchor cards must be visibly rendered');
  const canvas = await app.locator('.genealogy-canvas').boundingBox();
  assert.ok(canvas, 'Overview canvas must have a measurable viewport');
  for (const { id, box } of storyAnchorGeometry) {
    assert.ok(box && box.left >= canvas.x - 1 && box.right <= canvas.x + canvas.width + 1
      && box.top >= canvas.y - 1 && box.bottom <= canvas.y + canvas.height + 1,
    `L0 anchor clipped: ${JSON.stringify({ id, box, canvas })}`);
  }
  for (let i = 0; i < storyAnchorGeometry.length; i++) {
    for (let j = i + 1; j < storyAnchorGeometry.length; j++) {
      const a = storyAnchorGeometry[i].box;
      const b = storyAnchorGeometry[j].box;
      assert.ok(a && b, 'Every visible story anchor must have measurable card geometry');
      const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.equal(overlap, false, `Story-anchor cards overlap: ${storyAnchorGeometry[i].id} / ${storyAnchorGeometry[j].id}`);
    }
  }
  const layout = await page.evaluate(() => ({
    width: window.innerWidth, documentWidth: document.documentElement.scrollWidth,
    appWidth: document.querySelector('[data-genealogy-app]').getBoundingClientRect().width,
  }));
  assert.ok(layout.documentWidth <= layout.width, `Page overflow: ${JSON.stringify(layout)}`);
  for (const button of await app.locator('.genealogy-toolbar button, .genealogy-navigation button').all()) {
    if (!await button.isVisible()) continue;
    const box = await button.boundingBox();
    if (!box || box.width < MIN_TOUCH_TARGET || box.height < MIN_TOUCH_TARGET) {
      throw new Error(`Atlas primary control smaller than 44px: ${JSON.stringify({ text: await button.textContent(), box })}`);
    }
  }
  await page.waitForFunction(() => {
    const controls = [...document.querySelectorAll('.genealogy-primary-tools button, .genealogy-primary-tools input')];
    return controls.length > 0 && controls.every(control => {
      const r = control.getBoundingClientRect();
      return [0.2, 0.5, 0.8].every(fraction => {
        const hit = document.elementFromPoint(r.left + r.width * fraction, r.top + r.height / 2);
        return hit === control || control.contains(hit);
      });
    });
  }, undefined, { polling: 'raf', timeout: 3000 });
  const controlObstructions = await app.locator('.genealogy-primary-tools button, .genealogy-primary-tools input').evaluateAll(controls =>
    controls.flatMap(control => {
      const r = control.getBoundingClientRect();
      return [0.2, 0.5, 0.8].flatMap(fraction => {
        const hit = document.elementFromPoint(r.left + r.width * fraction, r.top + r.height / 2);
        return hit && (hit === control || control.contains(hit)) ? [] : [control.getAttribute('title') || control.getAttribute('aria-label')];
      });
    }));
  assert.deepEqual(controlObstructions, [], 'Site controls obscure atlas search or actions');
  const labels = await app.locator('.react-flow__node .genealogy-node').evaluateAll(cards => cards
    .filter(card => getComputedStyle(card).visibility !== 'hidden')
    .map(card => { const r = card.getBoundingClientRect(); return { width: r.width, height: r.height }; }));
  assert.ok(labels.every(r => r.width >= 143.9 && r.height >= 43.9), 'Overview labels became microscopic');
  const obstructed = await app.locator('.react-flow__node').evaluateAll(nodes => nodes.flatMap(node => {
    const card = node.querySelector('.genealogy-node');
    if (!card || getComputedStyle(card).visibility === 'hidden') return [];
    const r = card.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return ['offscreen:' + node.getAttribute('data-id')];
    const hit = document.elementFromPoint(x, y);
    return hit?.closest('.react-flow__node') === node ? [] : [node.getAttribute('data-id')];
  }));
  assert.deepEqual(obstructed, [], 'Overview card is covered by controls or outside the screen');

  await app.screenshot({ path: path.join(REPORT_DIR, `${screenshotPrefix}-overview.png`), animations: 'disabled' });
  await assertGraphKeyboard(page, screenshotPrefix);
  const mini = app.getByRole('button', { name: 'Мини-карта', exact: true });
  if (viewport.width < 640) {
    await mini.tap();
    assert.equal(await mini.getAttribute('aria-expanded'), 'true');
    assert.equal(await app.locator('.react-flow__minimap').isVisible(), true, 'Mobile minimap did not open');
    await mini.tap();
  } else {
    assert.equal(await app.locator('.react-flow__minimap').isVisible(), true);
  }
  await page.locator('.react-flow__node[data-id="noah"]').click();
  await page.waitForFunction(() => document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') === '2');
  await waitForViewportStable(page);
  assert.ok((await measurePersonViewport(page)).visibleIds.includes('noah'), 'Overview did not open Noah in the detail graph');
  await app.screenshot({ path: path.join(REPORT_DIR, `${screenshotPrefix}-branch.png`), animations: 'disabled' });
  await app.getByRole('button', { name: 'Обзор древа', exact: true }).click();
  await waitForViewportStable(page);
  assert.equal(await app.getAttribute('data-genealogy-level'), '0');
  // Reach L1 through the actual shipped zoom control.
  for (let i = 0; i < 32 && await app.getAttribute('data-genealogy-level') === '0'; i++) {
    await app.locator('.react-flow__controls-zoomin').click();
    await waitForViewportStable(page);
  }
  assert.equal(await app.getAttribute('data-genealogy-level'), '1', 'Zoom controls skip or cannot reach L1');
  await app.getByRole('combobox', { name: 'Перейти к эпохе' }).selectOption('kings');
  await waitForViewportStable(page);
  assert.ok((await measurePersonViewport(page)).visiblePersonCards > 0, 'Era navigation produced an empty viewport');
  await app.getByRole('button', { name: 'Обзор древа', exact: true }).click();
  await waitForViewportStable(page);
  const tour = app.getByTitle('Тур', { exact: true });
  if (viewport.width <= 430) await tour.tap(); else await tour.click();
  await app.getByRole('group', { name: 'Путешествие по родословию' }).waitFor({ state: 'visible' });
  await waitForViewportStable(page);
  assert.ok((await measurePersonViewport(page)).visibleIds.includes('adam'), 'Tour did not reach its first person');
  await app.getByRole('button', { name: 'Закрыть тур' }).click();
  await app.getByRole('button', { name: 'Обзор древа', exact: true }).click();
  await waitForViewportStable(page);

}

async function assertHydrationFallback(browserName, browser, baseUrl) {
  const viewport = { width: 390, height: 844 };
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: browserName !== 'firefox',
    colorScheme: 'light',
  });
  let blockedIslandScripts = 0;
  await context.route('**/*', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.resourceType() === 'script' && pathname.startsWith('/_astro/')) {
      blockedIslandScripts += 1;
      await route.abort('blockedbyclient');
      return;
    }
    await route.continue();
  });
  const page = await context.newPage();

  try {
    const response = await page.goto(`${baseUrl}/rodosloviye/`, { waitUntil: 'domcontentloaded' });
    assert.ok(response?.ok(), `${browserName}: no-hydration /rodosloviye/ did not load successfully`);

    const fallback = page.locator('.genealogy-island-fallback');
    await fallback.waitFor({ state: 'visible' });
    assert.ok(blockedIslandScripts > 0,
      `${browserName}: no Astro island script was actually blocked in the hydration fallback witness`);
    assert.equal(await page.locator('[data-genealogy-app]').count(), 0,
      `${browserName}: genealogy app hydrated even though Astro island scripts were blocked`);

    await fallback.getByRole('heading', { name: 'Загружаем интерактивный атлас' }).waitFor({ state: 'visible' });
    const methodology = fallback.getByRole('link', { name: 'Как читать связи', exact: true });
    const linkBox = await methodology.boundingBox();
    assert.ok(linkBox && linkBox.width >= MIN_TOUCH_TARGET && linkBox.height >= MIN_TOUCH_TARGET,
      `${browserName}: no-hydration methodology link is smaller than 44 CSS px`);
    assert.equal(await methodology.getAttribute('href'), '#genealogy-methodology',
      `${browserName}: no-hydration fallback lost its methodology target`);
    assert.equal(await page.locator('#genealogy-methodology').count(), 1,
      `${browserName}: methodology content disappeared with the client island unavailable`);

    const readTheme = () => fallback.evaluate((node) => {
      const root = getComputedStyle(document.documentElement);
      const style = getComputedStyle(node);
      return {
        bg: root.getPropertyValue('--color-canvas').trim(),
        text: root.getPropertyValue('--color-text').trim(),
        muted: root.getPropertyValue('--color-text-muted').trim(),
        accent: root.getPropertyValue('--color-accent').trim(),
        computedText: style.color,
      };
    });
    const lightTheme = await readTheme();
    for (const [token, value] of Object.entries(lightTheme)) {
      assert.ok(value, `${browserName}: hydration fallback has empty light theme value for ${token}`);
    }

    await page.locator('#themeToggle').evaluate(button => button.click());
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    const darkTheme = await readTheme();
    assert.notEqual(darkTheme.bg, lightTheme.bg,
      `${browserName}: hydration fallback did not follow canonical light/dark background tokens`);
    assert.notEqual(darkTheme.text, lightTheme.text,
      `${browserName}: hydration fallback did not follow canonical light/dark text tokens`);
    await fallback.waitFor({ state: 'visible' });

    await page.screenshot({
      path: path.join(REPORT_DIR, `${browserName}-390x844-no-hydration-fallback.png`),
      fullPage: false,
      animations: 'disabled',
    });

    return { browser: browserName, viewport, blockedIslandScripts, lightTheme, darkTheme };
  } finally {
    await context.close();
  }
}

async function runIsolatedInteractionPhase(browserName, browserType, baseUrl, viewport, phaseName, assertion) {
  const touch = viewport.width <= 430;
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch && browserName !== 'firefox',
    colorScheme: 'light',
    reducedMotion: process.env.GENEALOGY_REDUCED_MOTION === '1' ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const pageErrors = [];
  const lifecycle = [];
  page.on('crash', () => lifecycle.push('page-crash'));
  page.on('close', () => lifecycle.push('page-close'));
  browser.on('disconnected', () => lifecycle.push('browser-disconnected'));
  page.on('pageerror', (error) => pageErrors.push(`[${phaseName}] ${String(error?.stack || error)}`));

  try {
    const response = await page.goto(`${baseUrl}/rodosloviye/?atlas=classic`, { waitUntil: 'networkidle' });
    assert.ok(response?.ok(),
      `${browserName} ${viewport.width}x${viewport.height}: isolated ${phaseName} witness did not load successfully`);
    await installMutationFixture(page);
    await page.locator('.react-flow__node .genealogy-node').first().waitFor({ state: 'attached' });
    await waitForViewportStable(page);
    await assertion(page);

    const browserDiagnostics = pageErrors.filter(error =>
      browserName === 'webkit' && error.includes(KNOWN_WEBKIT_RESIZE_DIAGNOSTIC));
    const actionablePageErrors = pageErrors.filter(error => !browserDiagnostics.includes(error));
    assert.deepEqual(actionablePageErrors, [],
      `${browserName} ${viewport.width}x${viewport.height}: isolated ${phaseName} witness has uncaught page errors`);
    return { phase: phaseName, pageErrors, browserDiagnostics };
  } catch (error) {
    const diagnosticPath = path.join(REPORT_DIR,
      `${browserName}-${viewportToken(viewport)}-${phaseName}-failure.json`);
    const diagnostic = {
      phase: phaseName, viewport, browser: browserName,
      error: String(error?.stack || error), pageErrors,
      lifecycle: [...lifecycle], pageClosed: page.isClosed(), browserConnected: browser.isConnected(),
    };
    fs.writeFileSync(diagnosticPath, `${JSON.stringify(diagnostic, null, 2)}\n`);
    console.error(`[genealogy] ${phaseName} failure lifecycle: ${JSON.stringify(diagnostic)}`);
    throw error;
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
}

async function runFocusInteractionsInFreshBrowser(browserName, browserType, baseUrl, viewport) {
  const focus = await runIsolatedInteractionPhase(
    browserName,
    browserType,
    baseUrl,
    viewport,
    'focus-and-controls',
    assertFocusInteractions,
  );
  const legalRelations = await runIsolatedInteractionPhase(
    browserName,
    browserType,
    baseUrl,
    viewport,
    'legal-relations',
    assertLegalRelationInteractions,
  );
  return [focus, legalRelations];
}

async function waitForTreeLayout(page, mode) {
  // Wait for the responsive SVG viewBox and camera to replace the hydration defaults.
  await page.waitForFunction(mode => {
    const svg = document.querySelector('[data-g09-stage-mode="' + mode + '"] .g09-svg');
    return svg && Math.abs(svg.viewBox.baseVal.width - svg.clientWidth) <= 1 &&
      Math.abs(svg.viewBox.baseVal.height - svg.clientHeight) <= 1;
  }, mode);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function assertTreeLanding(page, label) {
  const overview = page.locator('[data-g09-spatial]');
  await overview.waitFor({ state: 'visible' });
  assert.equal(await overview.getAttribute('data-g09-level'), 'l0');
  assert.equal(await overview.locator('[data-g09-anchor]').count(), 10);
  assert.equal(await overview.locator('[data-g09-cluster-node]').count(), 10);
  assert.equal(new URL(page.url()).searchParams.has('atlas'), false, 'Public overview must not need a mode parameter');
  const strokes = await overview.locator('[data-g09-spine-segment] > line:first-child').evaluateAll(lines =>
    lines.map(line => {
      const css = getComputedStyle(line);
      const box = line.getBBox();
      const ref = css.stroke.match(/#([^")]+)/);
      // A segment parallel to either axis has no object bounding area. A
      // gradient must use scene coordinates or it will silently paint nothing.
      const brush = ref && document.getElementById(ref[1]);
      return css.stroke !== 'none' && parseFloat(css.strokeWidth) > 0 && Number(css.strokeOpacity) > 0 &&
        line.getTotalLength() > 0 && (!ref || (brush && (box.width * box.height > 0 ||
          brush.getAttribute('gradientUnits') === 'userSpaceOnUse')));
    }));
  assert.deepEqual(strokes, Array(9).fill(true), 'Every overview segment must use a drawable stroke');
  const layout = await page.evaluate(() => {
    const svg = document.querySelector('.g09-svg').getBoundingClientRect();
    const visible = [...document.querySelectorAll('[data-g09-anchor]')].filter(el => {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return el.contains(document.elementFromPoint(x, y));
    });
    return { top: scrollY, height: innerHeight, stage: svg.height, visible: visible.length,
      guide: document.getElementById('genealogy-guide').getBoundingClientRect().top };
  });
  assert.equal(layout.top, 0, 'Landing must not scroll past introductory material by script');
  assert.ok(layout.guide >= layout.height - 2 && layout.stage >= layout.height * 0.48 && layout.visible >= 1,
    label + ' must open with usable genealogy anchors above the guide ' + JSON.stringify(layout));
  if (page.viewportSize().width >= 1440) {
    await waitForTreeLayout(page, 'desktop');
    const sizes = await overview.locator('[data-g09-anchor] > text:first-of-type').evaluateAll(nodes =>
      nodes.map(node => parseFloat(getComputedStyle(node).fontSize) * node.getScreenCTM().a));
    assert.equal(sizes.length, 10);
    assert.ok(Math.min(...sizes) >= 12, 'Desktop names too small in the initial overview: ' + sizes.join(', '));
  }
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-tree-landing.png'), animations: 'disabled' });

  const svg = overview.locator('.g09-svg');
  const before = await svg.evaluate(el => history.state.camera);
  const box = await svg.boundingBox();
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  const touch = (type, pointerId, clientX) =>
    svg.dispatchEvent(type, { pointerType: 'touch', pointerId, clientX, clientY: y, bubbles: true });
  await touch('pointerdown', 11, x - 40);
  await touch('pointerdown', 12, x + 40);
  await touch('pointermove', 12, x + 80);
  await page.waitForFunction(z => Math.abs(history.state.camera.zoom - z * 1.5) < 0.001, before.zoom);
  const after = await svg.evaluate(el => history.state.camera);
  const px = x - box.x, py = y - box.y;
  assert.ok(Math.abs((px - before.x) * 1.5 + after.x - px - 20) < 1, 'Pinch slipped horizontally');
  assert.ok(Math.abs((py - before.y) * 1.5 + after.y - py) < 1, 'Pinch slipped vertically');
  await touch('pointerup', 12, x + 80);
  await touch('pointermove', 11, x - 28);
  await touch('pointercancel', 11, x - 28);
  await touch('pointermove', 11, x + 20);
  await page.waitForFunction(prev => Math.abs(history.state.camera.x - prev.x - 12) < 0.01, after);
  assert.equal(await overview.getAttribute('data-g09-level'), 'l0', 'Pinch opened a card');
  await svg.press('0');
  await page.waitForFunction(prev => history.state.camera.zoom === prev.zoom, before);
  await overview.locator('[data-g09-exit-spatial]').click();
  await page.locator('[data-genealogy-atlas-toggle]').waitFor({ state: 'visible' });
  assert.equal(new URL(page.url()).searchParams.get('atlas'), 'classic');
}

async function runViewport(browserName, browser, baseUrl, viewport, { skipFocus = false } = {}) {
  const touch = viewport.width <= 430;
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch && browserName !== 'firefox',
    colorScheme: 'light',
    reducedMotion: process.env.GENEALOGY_REDUCED_MOTION === '1' ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const pageErrors = [];
  let phase = 'navigation';
  page.on('pageerror', (error) => pageErrors.push(`[${phase}] ${String(error?.stack || error)}`));

  try {
    const response = await page.goto(`${baseUrl}/rodosloviye/`, { waitUntil: 'networkidle' });
    assert.ok(response?.ok(), `${browserName} ${viewport.width}x${viewport.height}: /rodosloviye/ did not load successfully`);
    phase = 'tree-landing';
    await assertTreeLanding(page, browserName + '-' + viewportToken(viewport));
    await installMutationFixture(page);

    phase = 'department-shell';
    await assertDepartmentShell(page, browserName, viewport);

    phase = 'initial-settle';
    await page.locator('.react-flow__node .genealogy-node').first().waitFor({ state: 'attached' });
    await waitForViewportStable(page);

    const initial = await measurePersonViewport(page);
    await assertGenealogyThemeLifecycle(page, browserName, viewport);
    assert.equal(initial.mountedPersonNodes, EXPECTED_PERSON_NODES, `${browserName} ${viewport.width}x${viewport.height}: genealogy dataset mount count diverged from certified publishable runtime`);
    assert.ok(initial.visiblePersonCards > 0, `${browserName} ${viewport.width}x${viewport.height}: settled initial viewport contains no visible person cards`);
    assert.ok(initial.visibleArea > 0, `${browserName} ${viewport.width}x${viewport.height}: settled initial viewport has no useful person-card area`);

    phase = 'atlas-navigation';
    await assertAtlasNavigation(page, viewport, `${browserName}-${viewport.width}x${viewport.height}`);
    phase = 'fit-view';
    const fitButton = page.locator('.react-flow__controls-fitview');
    await fitButton.waitFor({ state: 'visible' });
    await fitButton.click();
    await waitForViewportStable(page);
    const afterFit = await measurePersonViewport(page);
    assert.equal(afterFit.mountedPersonNodes, EXPECTED_PERSON_NODES, `${browserName} ${viewport.width}x${viewport.height}: Fit View changed mounted person count relative to certified publishable runtime`);
    assert.ok(afterFit.visiblePersonCards > 0, `${browserName} ${viewport.width}x${viewport.height}: canonical Fit View contains no visible person cards`);
    assert.ok(afterFit.visibleArea > 0, `${browserName} ${viewport.width}x${viewport.height}: canonical Fit View has no useful person-card area`);

    phase = 'search';
    const search = page.getByRole('combobox', { name: 'Поиск по имени' });
    await search.fill('Адам');
    await waitForViewportStable(page);
    const afterSearch = await measurePersonViewport(page);
    assert.ok(afterSearch.visibleIds.includes('adam'), `${browserName} ${viewport.width}x${viewport.height}: search did not center Adam into the useful viewport`);
    await page.getByText('Все детали', { exact: true }).waitFor({ state: 'visible' });
    const disclosure = page.locator('.genealogy-status [role="status"][aria-atomic="true"]');
    assert.match(await disclosure.innerText(), /Все детали/);
    assert.ok((await disclosure.innerText()).includes('из ' + EXPECTED_PERSON_NODES));

    await page.locator('[data-genealogy-app]').screenshot({ path: path.join(REPORT_DIR, `${browserName}-${viewport.width}x${viewport.height}-search.png`), animations: 'disabled' });

    phase = 'ambiguous-search';
    await search.fill('Иосиф (Лк)');
    const app = page.locator('[data-genealogy-app]');
    await page.waitForFunction(() => {
      const root = document.querySelector('[data-genealogy-app]');
      return root?.getAttribute('data-genealogy-search-query') === 'Иосиф (Лк)';
    });
    const searchState = await app.evaluate(root => ({
      query: root.getAttribute('data-genealogy-search-query'),
      resultCount: Number(root.getAttribute('data-genealogy-search-result-count')),
      needsChoice: root.getAttribute('data-genealogy-search-needs-choice'),
      selection: root.getAttribute('data-genealogy-search-selection'),
      resolved: root.getAttribute('data-genealogy-search-person'),
    }));
    assert.deepEqual(searchState, {
      query: 'Иосиф (Лк)',
      resultCount: 2,
      needsChoice: 'true',
      selection: null,
      resolved: null,
    }, `${browserName} ${viewport.width}x${viewport.height}: ambiguous search state diverged: ${JSON.stringify(searchState)}`);

    const searchList = page.locator('#genealogy-person-search-results');
    await searchList.waitFor({ state: 'attached' });
    const searchListGeometry = await searchList.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const parent = node.parentElement;
      const parentRect = parent?.getBoundingClientRect();
      const parentStyle = parent ? getComputedStyle(parent) : null;
      return {
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        client: { width: node.clientWidth, height: node.clientHeight },
        scroll: { width: node.scrollWidth, height: node.scrollHeight },
        style: {
          display: style.display,
          visibility: style.visibility,
          opacity: style.opacity,
          position: style.position,
          overflow: style.overflow,
        },
        parent: parentRect && parentStyle ? {
          rect: { x: parentRect.x, y: parentRect.y, width: parentRect.width, height: parentRect.height },
          display: parentStyle.display,
          visibility: parentStyle.visibility,
          overflow: parentStyle.overflow,
        } : null,
      };
    });
    await app.screenshot({
      path: path.join(REPORT_DIR, `${browserName}-${viewport.width}x${viewport.height}-ambiguous-search.png`),
      animations: 'disabled',
    });
    assert.ok(
      searchListGeometry.rect.width > 0 &&
      searchListGeometry.rect.height > 0 &&
      searchListGeometry.style.display !== 'none' &&
      searchListGeometry.style.visibility !== 'hidden' &&
      Number(searchListGeometry.style.opacity) > 0,
      `${browserName} ${viewport.width}x${viewport.height}: chooser has no visible geometry: ${JSON.stringify(searchListGeometry)}`,
    );
    await searchList.waitFor({ state: 'attached', timeout: 3000 });
    const ambiguousOptions = searchList.getByRole('option');
    await ambiguousOptions.first().waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await ambiguousOptions.count(), 2,
      `${browserName} ${viewport.width}x${viewport.height}: ambiguous chooser must render exactly two Joseph options`);
    for (const option of await ambiguousOptions.all()) {
      const box = await option.boundingBox();
      assert.ok(box && box.width > 0 && box.height >= MIN_TOUCH_TARGET,
        `${browserName} ${viewport.width}x${viewport.height}: visible search option lacks >=44px geometry`);
    }
    assert.equal(await searchList.getAttribute('role'), 'listbox',
      `${browserName} ${viewport.width}x${viewport.height}: chooser lost listbox role`);
    assert.equal(await searchList.getAttribute('aria-label'), 'Люди с похожим именем',
      `${browserName} ${viewport.width}x${viewport.height}: chooser lost accessible label`);
    assert.equal(await search.getAttribute('aria-expanded'), 'true',
      `${browserName} ${viewport.width}x${viewport.height}: ambiguous search did not expose listbox`);
    const ambiguousIds = await ambiguousOptions.evaluateAll(options =>
      options.map(option => option.getAttribute('data-person-id')));
    // Corrected Luke references reorder the duplicate Joseph candidates:
    // joseph_lk2 (Лк 3:24) now sorts before joseph_lk (Лк 3:26-30).
    assert.deepEqual(ambiguousIds, ['joseph_lk2', 'joseph_lk'],
      `${browserName} ${viewport.width}x${viewport.height}: duplicate Joseph candidates were collapsed or reordered`);
    assert.equal(await page.locator('[data-genealogy-app]').getAttribute('data-genealogy-search-person'), null,
      `${browserName} ${viewport.width}x${viewport.height}: ambiguous search silently selected a person`);
    await search.press('ArrowDown');
    assert.equal(await search.getAttribute('aria-activedescendant'), 'genealogy-search-option-joseph_lk2',
      `${browserName} ${viewport.width}x${viewport.height}: ArrowDown did not expose active search option`);
    await search.press('Enter');
    await page.waitForFunction(() =>
      document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'joseph_lk2');
    assert.equal(await search.getAttribute('aria-expanded'), 'false',
      `${browserName} ${viewport.width}x${viewport.height}: explicit search selection did not close listbox`);
    await waitForViewportStable(page);
    assert.ok((await measurePersonViewport(page)).visibleIds.includes('joseph_lk2'),
      `${browserName} ${viewport.width}x${viewport.height}: chosen duplicate Joseph was not centered into view`);

    await search.fill('');
    await search.fill('Иосиф (Лк)');
    await searchList.waitFor({ state: 'attached' });
    await searchList.getByRole('option').first().waitFor({ state: 'visible' });
    await search.press('ArrowUp');
    assert.equal(await search.getAttribute('aria-activedescendant'), 'genealogy-search-option-joseph_lk',
      `${browserName} ${viewport.width}x${viewport.height}: ArrowUp did not wrap to the last duplicate candidate`);
    await search.press('Escape');
    assert.equal(await search.inputValue(), '',
      `${browserName} ${viewport.width}x${viewport.height}: Escape did not clear ambiguous search`);
    assert.equal(await searchList.count(), 0,
      `${browserName} ${viewport.width}x${viewport.height}: Escape left stale search choices mounted`);

    await search.fill('Иосиф (Лк)');
    await searchList.waitFor({ state: 'attached' });
    await searchList.getByRole('option').first().waitFor({ state: 'visible' });
    const secondJoseph = searchList.getByRole('option').nth(1);
    if (touch) await secondJoseph.tap();
    else await secondJoseph.click();
    await page.waitForFunction(() =>
      document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'joseph_lk');
    assert.equal(await search.getAttribute('aria-expanded'), 'false',
      `${browserName} ${viewport.width}x${viewport.height}: pointer selection left ambiguous listbox open`);
    await waitForViewportStable(page);
    assert.ok((await measurePersonViewport(page)).visibleIds.includes('joseph_lk'),
      `${browserName} ${viewport.width}x${viewport.height}: pointer-selected second Joseph was not centered`);
    await search.fill('');

    if (process.env.GENEALOGY_REDUCED_MOTION === '1') {
      const running = await page.locator('[data-genealogy-app]').evaluate(root =>
        root.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length);
      assert.equal(running, 0, 'Reduced-motion atlas still runs animations');
    }
    phase = 'split-view';
    await assertSplitLifecycle(page, touch);
    if (!skipFocus) {
      phase = 'focus-and-controls';
      await assertFocusInteractions(page);
      phase = 'legal-relations';
      await assertLegalRelationInteractions(page);
      phase = 'pending-parent-disclosure';
      await assertPendingParentDisclosure(page, browserName, viewport);
      phase = 'pending-spouse-disclosure';
      await assertPendingSpouseDisclosure(page, browserName, viewport);
      phase = 'single-gesture-edge-press';
      await assertSingleGestureEdgePress(page, browserName, viewport);
    }
    phase = 'final';
    const browserDiagnostics = pageErrors.filter(error => browserName === 'webkit' && error.includes(KNOWN_WEBKIT_RESIZE_DIAGNOSTIC));
    const actionablePageErrors = pageErrors.filter(error => !browserDiagnostics.includes(error));
    assert.deepEqual(actionablePageErrors, [], `${browserName} ${viewport.width}x${viewport.height}: uncaught page errors`);

    return { browser: browserName, viewport, touch, mobileEmulation: touch && browserName !== 'firefox',
      reducedMotion: process.env.GENEALOGY_REDUCED_MOTION === '1', initial, afterFit, afterSearch, pageErrors, browserDiagnostics };
  } finally {
    await context.close();
  }
}

async function assertTribeNumbers(page) {
  const values = await page.locator('[data-g09-tribe-son]').evaluateAll(nodes => {
    const light = el => {
      const rgb = getComputedStyle(el).fill.match(/[\d.]+/g).slice(0, 3).map(Number);
      return rgb.map(n => n / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    };
    return nodes.map(node => {
      const numeral = node.querySelector('[data-g09-order]');
      const a = light(numeral);
      const b = light(numeral.previousElementSibling);
      return { id: node.dataset.g09TribeSon, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
  });
  assert.equal(values.length, 12);
  for (const { id, ratio } of values) assert.ok(ratio >= 4.5, 'Low number contrast for ' + id + ': ' + ratio);
}

async function assertStarNames(page, id) {
  const layer = page.locator('.g09-star-names');
  await layer.locator(`[data-g09-label="${id}"]`).waitFor({ state: 'visible', timeout: 5000 });
  const labels = await layer.evaluate(group => {
    const svg = group.ownerSVGElement;
    const stage = svg.getBoundingClientRect();
    return [...group.querySelectorAll('[data-g09-label]')].map(g => {
      const key = g.dataset.g09Label;
      const box = g.querySelector('rect').getBoundingClientRect();
      const text = g.querySelector('text');
      const source = svg.querySelector(`[data-g09-stop="${key}"]`);
      const dot = source.querySelector('.g09-star').getBoundingClientRect();
      const matrix = text.getScreenCTM();
      return { key, name: text.textContent, source: source.getAttribute('aria-label'),
        dx: Math.abs(box.x + box.width / 2 - dot.x - dot.width / 2),
        dy: Math.abs(box.y + box.height / 2 - dot.y - dot.height / 2),
        hit: [.18, .5, .82].every(t => g.contains(document.elementFromPoint(box.x + t * box.width, box.y + box.height / 2))),
        upright: Math.abs(matrix.b) < .001 && Math.abs(matrix.c) < .001 && Math.abs(matrix.a - 1) < .02,
        fits: text.getComputedTextLength() + 6 < box.width && box.left >= stage.left && box.top >= stage.top
          && box.right <= stage.right && box.bottom <= stage.bottom,
        x: box.x, y: box.y, width: box.width, height: box.height };
    });
  });
  assert.ok(labels.length >= 3 && labels.length <= 20, 'Expected a bounded set of readable names');
  assert.equal(new Set(labels.map(l => l.key)).size, labels.length);
  for (const [i, a] of labels.entries()) {
    const attached = (a.dy < 1 && a.dx <= a.width / 2 + 51) || (a.dx < 17 && Math.abs(a.dy - 25) < 1);
    assert.ok(a.source.includes(a.name) && a.name && a.upright && a.fits && attached && a.height >= 23, JSON.stringify(a));
    assert.ok(a.hit, 'A star or connection steals the name hit area: ' + a.key);
    for (const b of labels.slice(0, i)) {
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        `Name collision: ${a.key} and ${b.key}`);
    }
  }
}

// On the narrow Abraham scene the ink of one name can sit over a
// different card or an evidence path. Exercise an actual off-centre tap.
async function assertNameTap(page, baseUrl) {
  const stage = page.locator('.g09-svg');
  const selector = page.locator('[data-g09-stepper] select');
  await page.goto(baseUrl + '/rodosloviye/?cluster=abraham-family', { waitUntil: 'load' });
  await selector.selectOption('jacob');
  await page.waitForFunction(() => document.querySelector('[data-g09-stop="jacob"][aria-current]')
    && !document.querySelector('.g09-scene-camera')?.getAnimations().length);
  for (let i = 0; i < 10; i++) await stage.press('-');
  await page.waitForFunction(() => history.state.camera.zoom < .3);
  await assertStarNames(page, 'jacob');
  const point = await stage.evaluate(svg => {
    const targets = [];
    for (const rect of svg.querySelectorAll('[data-g09-label]:not([data-g09-label="jacob"]) rect')) {
      const box = rect.getBoundingClientRect();
      const id = rect.parentElement.dataset.g09Label;
      for (const t of [.18, .82, .5]) {
        const x = box.x + t * box.width, y = box.y + box.height / 2;
        const covered = document.elementsFromPoint(x, y).some(el => {
          const hit = el.closest('[data-spatial-hit]');
          return hit && hit.dataset.g09Stop !== id;
        });
        targets.push({ x, y, id, covered });
      }
    }
    return targets.find(t => t.covered) ?? targets[0];
  });
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(id => document.activeElement?.getAttribute('data-g09-stop') === id &&
    document.activeElement.getAttribute('aria-current') === 'location', point.id, { timeout: 5000 });
  assert.equal(await selector.inputValue(), point.id);
  assert.equal(await stage.getAttribute('data-g09-detail'), 'cards');
  assert.equal(await page.locator('[data-genealogy-relation-details], [data-genealogy-details]').count(), 0);
}

async function assertSceneNavigator(page, baseUrl, label) {
  const mobile = page.viewportSize().width < 520;
  const mode = mobile ? 'portrait' : 'desktop';
  const selector = page.locator('[data-g09-stepper] select');
  const center = async (target) => {
    await page.waitForFunction(sel => {
      const rect = document.querySelector(sel + ' > rect')?.getBoundingClientRect();
      const svg = document.querySelector('.g09-svg')?.getBoundingClientRect();
      if (!svg || !rect) return false;
      const x = svg.x + svg.width / 2;
      const y = svg.y + svg.height / 2;
      return rect.width > 44 && rect.height > 44 &&
        Math.abs(rect.x + rect.width / 2 - x) < 1 && Math.abs(rect.y + rect.height / 2 - y) < 1 &&
        document.querySelector(sel).contains(document.elementFromPoint(x, y));
    }, target, { timeout: 5000 });
    assert.equal(await page.locator('[data-genealogy-details]').count(), 0, 'Moving the camera opened a drawer');
  };
  await page.goto(baseUrl + '/rodosloviye/', { waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  const historyLength = await page.evaluate(() => history.length);
  const stepper = page.locator('[data-g09-stepper]');
  const checkControls = await stepper.locator('button,select').evaluateAll(elements => elements.map(el => {
    const r = el.getBoundingClientRect();
    return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
  }));
  assert.deepEqual(checkControls, [true, true, true], 'Every stepper control must be a clear touch target');
  assert.equal(await selector.locator('option:not(:disabled)').count(), 10);
  await selector.selectOption('jacob');
  await center('[data-g09-anchor="jacob"]');
  const project = page.locator('[data-g09-projection]');
  const viewButton = mode => page.locator('[data-g09-plane="' + mode + '"]:visible');
  const currentCamera = () => page.evaluate(() => JSON.stringify(history.state.camera));
  const parked = await currentCamera();
  assert.equal(await project.getAttribute('data-g09-projection'), '3d');
  assert.equal(await project.locator('[data-g09-anchor] .g09-relief').count(), 10);
  await viewButton('2d').click();
  await center('[data-g09-anchor="jacob"]');
  assert.equal(await project.locator('.g09-relief').count(), 0);
  assert.equal(await viewButton('2d').getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-jacob-plane.png'), animations: 'disabled' });
  await page.reload({ waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  await center('[data-g09-anchor="jacob"]');
  assert.equal(await viewButton('2d').getAttribute('aria-pressed'), 'true', '2D choice lost on reload');
  assert.equal(await currentCamera(), parked);
  await viewButton('3d').click();
  if (mobile) await page.locator('[data-g09-nav-toggle]').click();
  const turn = page.getByRole('slider', { name: /Поворот/ });
  const pitch = page.getByRole('slider', { name: /Наклон/ });
  // Exercise an input burst without waiting for React between samples.
  const burst = await turn.evaluate(async input => {
    const group = document.querySelector('.g09-scene-camera');
    const card = group.querySelector('[data-g09-anchor="jacob"] .g09-relief');
    const map = document.querySelector('[data-g09-map-window]');
    const before = [group.getAttribute('transform'), map.getAttribute('points')];
    const old = card.outerHTML;
    for (const degrees of [7, 16, -24]) {
      input.valueAsNumber = degrees;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise(resolve => requestAnimationFrame(resolve));
    return {
      moved: before[0] !== group.getAttribute('transform'),
      mapped: before[1] !== map.getAttribute('points'),
      sameGeometry: old === card.outerHTML, readout: input.getAttribute('aria-valuetext'),
    };
  });
  assert.deepEqual(burst, { moved: true, mapped: true, sameGeometry: true, readout: '-24°' });
  await turn.press('End');
  await pitch.press('End');
  assert.equal(await turn.inputValue(), '32');
  assert.equal(await pitch.inputValue(), '35');
  if (mobile) await page.locator('[data-g09-nav-toggle]').click();
  await center('[data-g09-anchor="jacob"]');
  const matrix = await page.locator('[data-g09-anchor="jacob"] > rect').evaluate(e => {
    const { a, b, d } = e.getScreenCTM();
    return { a, b, d };
  });
  assert.ok(matrix.b > 0 && matrix.a > matrix.d, 'camera rotation must change the actual projected plane');
  assert.equal(await currentCamera(), parked);
  const depthOrigin = await page.locator('[data-g09-anchor="jacob"]').evaluate(group => {
    const rear = group.querySelector('.g09-relief path').getScreenCTM();
    const front = group.querySelector(':scope > rect').getScreenCTM();
    return { x: rear.e - front.e, y: rear.f - front.f };
  });
  assert.ok(depthOrigin.x < -1 && depthOrigin.y > 1, 'rear face must move with the light and camera');
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-jacob-relief.png'), animations: 'disabled' });
  await page.reload({ waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  await center('[data-g09-anchor="jacob"]');
  assert.deepEqual(await page.evaluate(() => history.state.pose), { relief: true, yaw: 32, tilt: 35 });
  assert.equal(await currentCamera(), parked);
  if (!mobile) {
    const at = await page.locator('.g09-svg').evaluate(svg => {
      const r = svg.getBoundingClientRect();
      for (let x = r.left + 130; x < r.right - 20; x += 22) {
        const y = r.top + 52;
        const el = document.elementFromPoint(x, y);
        if (el && svg.contains(el) && !el.closest('[data-spatial-hit]')) return { x, y };
      }
    });
    assert.ok(at, 'empty stage area for Shift-drag');
    await page.mouse.move(at.x, at.y);
    await page.keyboard.down('Shift');
    try {
      await page.mouse.down();
      await page.mouse.move(at.x - 100, at.y + 52, { steps: 6 });
      await page.mouse.up();
    } finally { await page.keyboard.up('Shift'); }
    await page.waitForFunction(() => history.state.pose?.yaw === 7 && history.state.pose?.tilt === 22);
    await center('[data-g09-anchor="jacob"]');
    assert.equal(await currentCamera(), parked, 'Shift-drag must not pan');
    assert.equal(await turn.inputValue(), '7');
    assert.equal(await pitch.inputValue(), '22');
  }
  if (mobile) await page.locator('[data-g09-nav-toggle]').click();
  await page.getByRole('button', { name: 'Исходный ракурс' }).click();
  if (mobile) await page.locator('[data-g09-nav-toggle]').click();
  await center('[data-g09-anchor="jacob"]');
  const next = stepper.getByRole('button', { name: 'Следующая карточка' });
  if (mobile) await next.tap();
  else await next.press('Enter');
  await center('[data-g09-anchor="judah"]');
  assert.equal(await selector.inputValue(), 'judah');
  await selector.selectOption('jesus');
  await center('[data-g09-anchor="jesus"]');
  assert.ok(await next.isDisabled());
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-spine-focus.png'), animations: 'disabled' });

  // Exercise the real viewport frame. Desktop's SVG is letterboxed by its
  // max-height. The centre of the frame must land at the input screen point.
  if (mobile) await page.locator('[data-g09-nav-toggle]').click();
  const map = page.locator('.g09-minimap');
  await map.scrollIntoViewIfNeeded();
  const at = await map.evaluate((svg, narrow) => {
    const p = new DOMPoint(narrow ? 98 : 128, 78).matrixTransform(svg.getScreenCTM());
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }, mobile);
  const frameCenter = () => map.locator('[data-g09-map-window]').evaluate(el => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const expectFrame = async (point) => {
    await page.waitForFunction(({ x, y }) => {
      const r = document.querySelector('[data-g09-map-window]').getBoundingClientRect();
      return Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y) < 1.6;
    }, point, { timeout: 3000 });
  };
  if (mobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  await expectFrame(at);
  if (!mobile) {
    await page.mouse.move(at.x + 5, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x - 7, at.y - 6, { steps: 4 });
    await page.mouse.up();
    await expectFrame({ x: at.x - 12, y: at.y - 6 });
    const before = await frameCenter();
    await map.press('ArrowDown');
    await page.waitForFunction(y => {
      const r = document.querySelector('[data-g09-map-window]').getBoundingClientRect();
      return r.y + r.height / 2 > y + 1;
    }, before.y);
  }
  await map.press('0');
  if (mobile) await page.locator('[data-g09-nav-toggle]').click();
  assert.equal(await page.evaluate(() => history.length), historyLength, 'Camera movement must not create history entries');
  await page.goto(baseUrl + '/rodosloviye/?cluster=abraham-family', { waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  assert.equal(await selector.locator('option:not(:disabled)').count(), 21);
  await selector.selectOption('benjamin');
  await center('[data-g09-family-person="benjamin"]');
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-branch-focus.png'), animations: 'disabled' });
  await page.reload({ waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  await center('[data-g09-family-person="benjamin"]');
  assert.equal(await selector.inputValue(), 'benjamin');

  // A mode switch is one navigation step, even on a deep-linked branch.
  // Restoring that entry must retain the user's viewport and not push again.
  const toGraph = page.locator('[data-g09-exit-spatial]');
  const toAtlas = page.locator('[data-genealogy-atlas-toggle]');
  await viewButton('2d').click();
  await center('[data-g09-family-person="benjamin"]');
  const branchUrl = page.url();
  const savedCamera = await currentCamera();
  const assertBranchRestored = async () => {
    await waitForTreeLayout(page, mode);
    await center('[data-g09-family-person="benjamin"]');
    assert.equal(page.url(), branchUrl);
    assert.equal(await currentCamera(), savedCamera);
    assert.equal(await selector.inputValue(), 'benjamin');
    assert.equal(await viewButton('2d').getAttribute('aria-pressed'), 'true');
    assert.ok(await toGraph.evaluate(el => el === document.activeElement), 'Atlas toggle lost focus');
  };
  await toGraph.click();
  await toAtlas.waitFor({ state: 'visible' });
  const graphUrl = new URL(page.url());
  assert.equal(graphUrl.searchParams.get('atlas'), 'classic');
  for (const key of ['person', 'cluster', 'extent']) assert.equal(graphUrl.searchParams.has(key), false);
  const stackSize = await page.evaluate(() => history.length);
  await page.goBack();
  await assertBranchRestored();
  await page.goForward();
  await toAtlas.waitFor({ state: 'visible' });
  assert.equal(page.url(), graphUrl.href);
  assert.ok(await toAtlas.evaluate(el => el === document.activeElement), 'Graph toggle lost focus');
  await toAtlas.click();
  await assertBranchRestored();
  await toGraph.click();
  await toAtlas.waitFor({ state: 'visible' });
  await toAtlas.click();
  await assertBranchRestored();
  assert.equal(await page.evaluate(() => history.length), stackSize, 'Repeated toggles inflated history');
  const atlasStage = page.locator('.g09-svg');
  for (let i = 0; i < 10; i++) await atlasStage.press('-');
  await page.waitForFunction(() => history.state.camera.zoom < .3);
  await assertStarNames(page, 'benjamin');
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-branch-names.png'), animations: 'disabled' });
  const benjamin = atlasStage.locator('[data-g09-label="benjamin"] rect');
  if (mobile) await benjamin.tap();
  else await benjamin.click();
  await center('[data-g09-family-person="benjamin"]');
  assert.equal(await atlasStage.locator('.g09-star-names').isVisible(), false);
  await viewButton('3d').click();
  await center('[data-g09-family-person="benjamin"]');
  // Family composition and the larger curated branch are different views
  // of a single cluster. Preserve an overlapping person's screen position.
  const extent = page.locator('[data-g09-family-extent]');
  const cards = page.locator('[data-g09-card]');
  const before = await page.evaluate(() => history.state.camera);
  await extent.click();
  await page.waitForURL(url => url.searchParams.get('extent') === 'full');
  await center('[data-g09-card="benjamin"]');
  assert.equal(await cards.count(), 102);
  assert.equal(await selector.locator('option:not(:disabled)').count(), 102);
  assert.equal(await page.locator('[data-g09-branch-edge]').count(), 105);
  assert.equal(await page.locator('[data-g09-branch-edge="legal"]').count(), 1);
  assert.equal(await page.locator('[data-g09-evidence="disputed"]').count(), 1);
  assert.match(await page.locator('[data-g09-card="mary"] [data-g09-card-note]').textContent(), /Илий · спорная связь/);
  assert.match(await page.locator('[data-g09-card="jesus"] [data-g09-card-note]').textContent(), /Иосиф · по закону/);
  assert.match(await page.locator('[data-g09-card="jesus"]').getAttribute('aria-label'),
    /Иосиф \(Обручник\) · по закону/, 'Accessible name must distinguish Joseph from other namesakes');
  assert.equal(await page.locator('[data-g09-card-note]').evaluateAll(nodes =>
    nodes.every(node => node.getBBox().width + 16 <= node.parentElement.querySelector('rect').getBBox().width)), true);
  await page.goBack();
  await center('[data-g09-family-person="benjamin"]');
  assert.deepEqual(await page.evaluate(() => history.state.camera), before);
  await page.goForward();
  await center('[data-g09-card="benjamin"]');
  await selector.selectOption('mary');
  await center('[data-g09-card="mary"]');
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-branch-evidence.png'), animations: 'disabled' });
  await page.locator('[data-g09-card="mary"]').click();
  await page.locator('[data-genealogy-details]').waitFor();
  await page.reload({ waitUntil: 'load' });
  await page.locator('[data-genealogy-details]').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('extent'), 'full');
  await page.getByRole('button', { name: 'Закрыть панель', exact: true }).click();
  await page.locator('[data-genealogy-details]').waitFor({ state: 'hidden' });
  await center('[data-g09-card="mary"]');
  await extent.click();
  await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor();
  assert.equal(await page.locator('[data-g09-family-person]').count(), 21);
  assert.equal(new URL(page.url()).searchParams.has('extent'), false);
  await page.goto(baseUrl + '/rodosloviye/?cluster=luke-3&extent=full', { waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  assert.equal(new URL(page.url()).searchParams.has('extent'), false);
  assert.equal(await page.locator('[data-g09-branch-edge="sequence"]').count(), 75);
  assert.equal(await page.locator('[data-g09-branch-edge="father"]').count(), 0);
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-luke-order.png'), animations: 'disabled' });
  await page.goto(baseUrl + '/rodosloviye/?cluster=nations-of-noah', { waitUntil: 'load' });
  await waitForTreeLayout(page, mode);
  await selector.selectOption('nahor_haran');
  const younger = '[data-g09-card="nahor_haran"]';
  await center(younger);
  const card = page.locator(younger);
  assert.deepEqual(await card.locator('text').allTextContents(), ['Нахор', 'брат Авраама', 'Быт 11:26–29']);
  assert.ok(await card.evaluate(node => {
    const rect = node.querySelector('rect').getBBox();
    let bottom = rect.y;
    return Array.from(node.querySelectorAll('text')).every(line => {
      const box = line.getBBox();
      const fits = box.width > 0 && box.height > 0 && box.x >= rect.x && box.y >= bottom &&
        box.x + box.width <= rect.x + rect.width && box.y + box.height <= rect.y + rect.height;
      bottom = box.y + box.height;
      return fits;
    });
  }), 'Namesake qualifier, name and passage must fit without overlapping');
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-nahor-branch.png'), animations: 'disabled' });
}

async function assertFamilyPaths(page, baseUrl, label) {
  await assertSceneNavigator(page, baseUrl, label);
  if (page.viewportSize().width === 390) await assertNameTap(page, baseUrl);
  const panel = page.locator('[data-genealogy-path]');
  const choices = panel.getByRole('combobox', { name: 'С кем проследить связь' });
  const steps = panel.locator('[data-path-kind]');
  const open = async id => {
    await page.goto(baseUrl + '/rodosloviye/?person=' + id, { waitUntil: 'load' });
    await assertDrawerCloseHit(page.getByRole('button', { name: 'Закрыть панель', exact: true }));
    await panel.locator('summary').click();
    await choices.waitFor();
    const options = await choices.locator('option').allTextContents();
    assert.equal(options.length, EXPECTED_PERSON_NODES, 'One prompt and all other people must be available');
    assert.equal(new Set(options).size, options.length, 'Same-name people must have distinct reference labels');
    assert.equal(await choices.locator('option[value="' + id + '"]').count(), 0);
  };
  await open('nahor_haran');
  for (const [id, name] of [['laban', 'Лаван'], ['rebekah', 'Ревекка']]) {
    await choices.selectOption(id);
    assert.deepEqual(await steps.locator('strong').allTextContents(),
      ['Нахор (брат Авраама) → Вафуил', 'Вафуил → ' + name]);
    assert.deepEqual(await steps.locator('span').allTextContents(),
      ['Отец · прямой текст', 'Отец · прямой текст']);
  }
  // A sibling walk climbs to a shared parent, then descends. Inspecting
  // either direction must return to the same step, not dismiss the whole path.
  await open('laban');
  await choices.selectOption('rebekah');
  const siblingPath = ['Лаван ← Вафуил', 'Вафуил → Ревекка'];
  assert.deepEqual(await steps.locator('strong').allTextContents(), siblingPath);
  assert.deepEqual(await steps.locator('small').allTextContents(), ['Быт 28:5', 'Быт 22:23']);
  const pathUrl = page.url();
  const inspector = page.locator('[data-genealogy-relation-details]');
  for (const [index, direction] of ['up', 'down'].entries()) {
    const step = steps.nth(index);
    assert.equal(await step.getAttribute('data-path-direction'), direction);
    assert.ok((await step.boundingBox()).height >= MIN_TOUCH_TARGET);
    if (page.viewportSize().width < 520) await step.tap();
    else await step.click();
    await inspector.waitFor();
    assert.equal(await panel.isVisible(), false, 'The path must yield to the evidence panel');
    if (index === 0) await page.keyboard.press('Escape');
    else await inspector.getByRole('button', { name: 'Закрыть сведения о связи' }).click();
    await inspector.waitFor({ state: 'detached' });
    await step.waitFor();
    assert.equal(await choices.inputValue(), 'rebekah');
    assert.equal(page.url(), pathUrl);
    assert.deepEqual(await steps.locator('strong').allTextContents(), siblingPath);
    assert.ok(await step.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return document.activeElement === button &&
        button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }), 'Return focus to the visible step, even when the drawer has scrolled');
  }
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-sibling-walk.png'), animations: 'disabled' });
  // A generation count must unfold to the published people, with both
  // endpoints and no shortcuts through spouses or legal parents.
  await page.goto(baseUrl + '/rodosloviye/', { waitUntil: 'load' });
  const portrait = page.viewportSize().width < 520;
  const gaps = page.locator('[data-g09-gap]');
  await waitForTreeLayout(page, portrait ? 'portrait' : 'desktop');
  assert.equal(await gaps.count(), 3);
  const links = [
    ['adam', 'noah', 8, 'Адам', 'Ной'],
    ['shem', 'abram', 8, 'Сим', 'Авраам'],
    ['judah', 'david', 9, 'Иуда', 'Давид'],
  ];
  for (const [id, target, skipped, start, end] of links) {
    // Closing a drawer also resizes the stage when its navigation rail returns.
    if (id !== 'adam') await waitForTreeLayout(page, portrait ? 'portrait' : 'desktop');
    const gap = page.locator('[data-g09-gap="' + id + '"]');
    assert.match(await gap.getAttribute('aria-label'), new RegExp(skipped + ' поколений'));
    const rect = await gap.boundingBox();
    assert.ok(rect.height >= (portrait ? MIN_TOUCH_TARGET : 24), 'Generation control is too small');
    if (portrait && id !== 'adam') continue;
    if (portrait) await gap.tap();
    else if (id === 'adam') await gap.click();
    else await gap.press(id === 'shem' ? 'Enter' : 'Space');
    await choices.waitFor();
    assert.equal(await choices.inputValue(), target);
    assert.equal(await steps.count(), skipped + 1);
    assert.equal(await panel.locator('[data-path-kind="parent"]').count(), skipped + 1);
    const names = (await steps.locator('strong').allTextContents()).map(text => text.split(' → '));
    assert.ok(names[0][0].startsWith(start) && names.at(-1)[1].startsWith(end));
    for (let i = 1; i < names.length; i++) assert.equal(names[i - 1][1], names[i][0]);
    if (id === 'adam') {
      const title = page.locator('.g09-topbar__titles strong');
      assert.ok(await title.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Atlas title is clipped');
      await page.screenshot({ path: path.join(REPORT_DIR, label + '-generations.png'), animations: 'disabled' });
    }
    await page.locator('[data-genealogy-details] button[aria-label="Закрыть панель"]').click();
    await panel.waitFor({ state: 'hidden' });
    await page.waitForFunction(selector => document.activeElement?.matches(selector), '[data-g09-gap="' + id + '"]');
  }
  await open('abram');
  await choices.selectOption('jacob');
  assert.deepEqual(await steps.locator('strong').allTextContents(), ['Авраам → Исаак', 'Исаак → Иаков']);
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.screenshot({ path: path.join(REPORT_DIR, label + '-family-path.png'), animations: 'disabled' });
  await choices.selectOption('sarah');
  assert.equal(await steps.count(), 1);
  assert.equal(await steps.getAttribute('data-path-kind'), 'spouse');
  assert.equal(await steps.getAttribute('data-path-direction'), 'pair');
  await open('jesus');
  await choices.selectOption('joseph_nt');
  assert.equal(await steps.count(), 1);
  assert.equal(await steps.getAttribute('data-path-kind'), 'legal-parent');
  assert.equal(await steps.getAttribute('data-path-direction'), 'up');
  assert.match(await steps.textContent(), /Юридическая связь/);
  await steps.click();
  await page.locator('[data-genealogy-relation-details]').waitFor({ state: 'visible' });
  await assertDrawerCloseHit(page.getByRole('button', { name: 'Закрыть сведения о связи', exact: true }));
}

async function assertSpatialAtlasBrowserContract(browser, baseUrl, browserName = 'chromium') {
  const shotPrefix = browserName === 'chromium' ? '' : `${browserName}-`;
  const actionableErrors = errs =>
    errs.filter(e => !(browserName === 'webkit' && e.includes(KNOWN_WEBKIT_RESIZE_DIAGNOSTIC)));

  async function assertPrintedOverview(page) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    });
    const result = await page.evaluate(() => {
      const shown = el => !!el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
      const svg = document.querySelector('[data-g09-stage] .g09-svg');
      const box = svg.getBoundingClientRect();
      const cards = [...svg.querySelectorAll('[data-g09-anchor], [data-g09-cluster-node]')];
      const clipped = cards.filter(el => {
        const r = el.getBoundingClientRect();
        return !r.width || !r.height || r.left < box.left - 2 || r.right > box.right + 2 ||
          r.top < box.top - 2 || r.bottom > box.bottom + 2;
      }).map(el => el.dataset.g09Anchor || el.dataset.g09ClusterNode);
      return {
        count: cards.length, clipped,
        legend: shown(document.querySelector('.g09-legend')),
        scope: shown(document.querySelector('[data-g09-unpopulated-footnote="stage"]')),
        controls: [...document.querySelectorAll('#gbFloatingControls button, .g09-topbar button, .g09-landscape-nav button')].filter(shown).length,
      };
    });
    assert.deepEqual(result, { count: 20, clipped: [], legend: true, scope: true, controls: 0 },
      'Paper must include the complete L0 scene and its key without screen controls: ' + JSON.stringify(result));
  }

  const overlap = (a, b) =>
    a.x < b.x + b.width - 1 &&
    a.x + a.width - 1 > b.x &&
    a.y < b.y + b.height - 1 &&
    a.y + a.height - 1 > b.y;

  const assertNoSvgTextCollisions = async (page, label) => {
    const collisions = await page.evaluate(() => {
      const boxOverlap = (a, b) =>
        a.x < b.x + b.width - 0.5 &&
        a.x + a.width - 0.5 > b.x &&
        a.y < b.y + b.height - 0.5 &&
        a.y + a.height - 0.5 > b.y;
      const out = [];
      const cards = document.querySelectorAll(
        '[data-g09-anchor], [data-g09-cluster-node], [data-g09-fan-person], [data-g09-fan-more], [data-g09-tribe-son], [data-g09-family-person]',
      );
      for (const card of cards) {
        const cardId =
          card.getAttribute('data-g09-anchor') ||
          card.getAttribute('data-g09-cluster-node') ||
          card.getAttribute('data-g09-fan-person') ||
          card.getAttribute('data-g09-fan-more') ||
          card.getAttribute('data-g09-tribe-son') ||
          card.getAttribute('data-g09-family-person') ||
          'card';
        const texts = [...card.querySelectorAll('text')]
          .map(t => {
            const r = t.getBoundingClientRect();
            return { text: (t.textContent || '').trim(), x: r.x, y: r.y, width: r.width, height: r.height };
          })
          .filter(t => t.width > 0 && t.height > 0);
        for (let i = 0; i < texts.length; i++) {
          for (let j = i + 1; j < texts.length; j++) {
            if (boxOverlap(texts[i], texts[j])) {
              out.push({ cardId, a: texts[i].text, b: texts[j].text });
            }
          }
        }
      }
      return out;
    });
    assert.deepEqual(collisions, [], `${label}: SVG text collisions inside cards: ${JSON.stringify(collisions)}`);
  };

  const assertVisibleGlobalControlsClear = async (page, label) => {
    await page.locator('#themeToggle:visible, .gb-fc-theme:visible').first().waitFor({ state: 'visible', timeout: 5000 });
    const audit = await page.evaluate(() => {
      const box = el => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          text: (el.getAttribute('aria-label') || el.textContent || el.id || el.className || '').toString().trim().slice(0, 48),
          id: el.id || '',
          cls: typeof el.className === 'string' ? el.className : '',
          display: cs.display,
          visibility: cs.visibility,
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
        };
      };
      const isVisibleControl = c =>
        c.display !== 'none' &&
        c.visibility !== 'hidden' &&
        c.width >= 20 &&
        c.height >= 20 &&
        c.x + c.width > 0 &&
        c.x < window.innerWidth &&
        c.y + c.height > 0 &&
        c.y < window.innerHeight;

      const themeControls = [...document.querySelectorAll('#themeToggle, .gb-fc-theme')]
        .map(box)
        .filter(isVisibleControl);
      const globalControls = [
        ...document.querySelectorAll(
          '#themeToggle, #gbFloatingControls button, .mobile-chrome.is-shown .mcp-top a, .mobile-chrome.is-shown .mcp-top button',
        ),
      ]
        .map(box)
        .filter(isVisibleControl);
      const atlasChrome = [
        ...document.querySelectorAll(
          '.g09-topbar button, .g09-topbar [data-g09-level-badge], .g09-topbar__titles, .g09-left-rail button, .g09-right-rail button, .g09-rail-header, .g09-minimap-box, .g09-nav-label, .g09-draft-footnote, .g09-landscape-nav button',
        ),
      ]
        .map(box)
        .filter(isVisibleControl);
      const drawerContainers = [
        ...document.querySelectorAll('[data-genealogy-details], [data-genealogy-relation-details]'),
      ]
        .map(box)
        .filter(isVisibleControl);
      const drawerControls = [
        ...document.querySelectorAll('[data-genealogy-details] button, [data-genealogy-relation-details] button'),
      ]
        .map(box)
        .filter(isVisibleControl);

      return { themeControls, globalControls, atlasChrome, drawerContainers, drawerControls };
    });

    assert.ok(audit.themeControls.length >= 1, `${label}: expected at least one genuinely visible theme toggle with non-zero viewport box`);
    for (const tc of audit.themeControls) {
      assert.ok(tc.width >= 36 && tc.height >= 36, `${label}: visible theme control undersized: ${JSON.stringify(tc)}`);
    }
    for (let i = 0; i < audit.globalControls.length; i++) {
      for (let j = i + 1; j < audit.globalControls.length; j++) {
        assert.equal(overlap(audit.globalControls[i], audit.globalControls[j]), false,
          `${label}: global chrome collision: ${audit.globalControls[i].text} vs ${audit.globalControls[j].text}`);
      }
      for (const ac of audit.atlasChrome) {
        assert.equal(overlap(audit.globalControls[i], ac), false,
          `${label}: global control "${audit.globalControls[i].text}" overlaps atlas chrome "${ac.text}"`);
      }
      for (const dc of audit.drawerContainers) {
        assert.equal(overlap(audit.globalControls[i], dc), false,
          `${label}: global control "${audit.globalControls[i].text}" overlaps drawer surface`);
      }
    }
    for (const dc of audit.drawerControls) {
      for (const ac of audit.atlasChrome) {
        assert.equal(overlap(dc, ac), false,
          `${label}: drawer control "${dc.text}" overlaps atlas chrome "${ac.text}"`);
      }
    }
    return audit;
  };

  const reducedMotionMode = process.env.GENEALOGY_REDUCED_MOTION === '1' ? 'reduce' : 'no-preference';

  // 1. Desktop 1440x1000: Classic -> Toggle Spatial -> L0 -> L1 Tribes 12 -> L2 DetailPanel -> Back -> Abraham L1
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: reducedMotionMode });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    try {
      await page.goto(`${baseUrl}/rodosloviye/`, { waitUntil: 'load' });
      const app = page.locator('[data-genealogy-app]');
      await app.waitFor({ state: 'visible' });
      await assertTreeLanding(page, shotPrefix + 'desktop');
      assert.equal(await app.getAttribute('data-genealogy-atlas-mode'), 'classic');

      await page.locator('[data-genealogy-atlas-toggle]').click();
      const spatial = page.locator('[data-g09-spatial]');
      await spatial.waitFor({ state: 'visible' });
      await page.evaluate(() => {
        document.querySelector('[data-g09-spatial]')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await spatial.getAttribute('data-g09-level'), 'l0');
      assert.equal(await page.locator('[data-g09-anchor]').count(), 10, 'Spatial L0 must render 10 spine anchors');
      assert.equal(await page.locator('[data-g09-cluster-node]').count(), 10, 'Spatial L0 must render 10 populated cluster nodes');
      assert.equal(await page.locator('[data-g09-spine-segment]').count(), 9, 'Spatial L0 must render 9 typed spine segments');
      assert.equal(await page.locator('[data-g09-legal-spine="solomon-jesus"]').count(), 1, 'Spatial L0 must mark Solomon->Jesus legal spine');
      assert.deepEqual(await page.locator('[data-g09-legal-spine] text tspan').allTextContents(),
        ['… → Иосиф', 'по закону · Мф 1:16'], 'The overview must name Joseph and show the gap after Solomon');
      assert.equal(await page.locator('[data-g09-era]').count(), 6, 'Spatial L0 must render 6 eras');

      // Accessibility semantics: SVG scene must expose interactive buttons (not role="img")
      assert.equal(await page.locator('[data-g09-stage] .g09-svg').getAttribute('role'), 'group',
        'Interactive spatial SVG must use grouping semantics (role="group") so child buttons remain in the accessibility tree');
      const stageLocator = page.locator('[data-g09-stage]');
      assert.equal(await stageLocator.getByRole('button', { name: /Юридическая связь Иосиф → Иисус/ }).count(), 1,
        'Legal-final spine control must be exposed as a named button in the accessibility tree');
      assert.ok(await stageLocator.getByRole('button', { name: /12 колен Израиля/ }).count() >= 1,
        'Cluster actions must be exposed as named buttons in the accessibility tree');
      assert.ok(await stageLocator.getByRole('button', { name: /открыть сведения/ }).count() >= 10,
        'Person leaves and anchors must be exposed as named buttons in the accessibility tree');

      const desktopL0Boxes = await page.locator('[data-g09-anchor], [data-g09-cluster-node], [data-g09-fan-leaf-rect], [data-g09-fan-more-rect]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return {
            id:
              el.getAttribute('data-g09-anchor') ||
              el.getAttribute('data-g09-cluster-node') ||
              `fan-person:${el.getAttribute('data-g09-fan-leaf-rect')}` ||
              `fan-more:${el.getAttribute('data-g09-fan-more-rect')}`,
            kind: el.hasAttribute('data-g09-anchor')
              ? 'anchor'
              : el.hasAttribute('data-g09-cluster-node')
                ? 'cluster'
                : el.hasAttribute('data-g09-fan-leaf-rect')
                  ? 'fan-person'
                  : 'fan-more',
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          };
        }));
      const fanLeafBoxes = desktopL0Boxes.filter(b => b.kind === 'fan-person');
      const fanMoreBoxes = desktopL0Boxes.filter(b => b.kind === 'fan-more');
      const fanPersonCount = fanLeafBoxes.length;
      const fanMoreCount = fanMoreBoxes.length;
      assert.ok(fanPersonCount >= 10, `Desktop L0 must render real admitted person fan leaves (got ${fanPersonCount})`);
      assert.ok(fanMoreCount >= 5, `Desktop L0 must render honest +N expand chips (got ${fanMoreCount})`);
      const uniqueFanIds = new Set(fanLeafBoxes.map(b => b.id));
      assert.ok(uniqueFanIds.size >= 12,
        `Desktop L0 fan leaves must surface diverse semantic members instead of repeating the same names alphabetically (got ${uniqueFanIds.size} unique of ${fanPersonCount})`);
      for (const leaf of fanLeafBoxes) {
        assert.ok(leaf.height >= 34, `Desktop fan leaf rect ${leaf.id} too small: height=${leaf.height}`);
      }
      for (let i = 0; i < desktopL0Boxes.length; i++) {
        for (let j = i + 1; j < desktopL0Boxes.length; j++) {
          assert.equal(overlap(desktopL0Boxes[i], desktopL0Boxes[j]), false,
            `Desktop L0 overlap: ${desktopL0Boxes[i].id} vs ${desktopL0Boxes[j].id}`);
        }
      }
      await assertNoSvgTextCollisions(page, 'desktop-l0-light');

      // F-C2 desktop: real visible theme/search controls and topbar controls must not collide, and Jesus must clear .g09-legend
      const desktopClearance = await page.evaluate(() => {
        const items = [...document.querySelectorAll('.g09-topbar button, .g09-topbar [data-g09-level-badge]')].map(el => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim(), x: r.x, y: r.y, width: r.width, height: r.height };
        });
        const legend = document.querySelector('.g09-legend')?.getBoundingClientRect();
        const jesus = document.querySelector('[data-g09-anchor="jesus"]')?.getBoundingClientRect();
        return {
          items,
          legendTop: legend?.top ?? null,
          jesusBottom: jesus?.bottom ?? null,
        };
      });
      await assertVisibleGlobalControlsClear(page, 'desktop-l0-light');
      for (let i = 0; i < desktopClearance.items.length; i++) {
        for (let j = i + 1; j < desktopClearance.items.length; j++) {
          assert.equal(overlap(desktopClearance.items[i], desktopClearance.items[j]), false,
            `Desktop header collision: ${desktopClearance.items[i].text} vs ${desktopClearance.items[j].text}`);
        }
      }
      if (desktopClearance.legendTop !== null && desktopClearance.jesusBottom !== null) {
        assert.ok(desktopClearance.jesusBottom <= desktopClearance.legendTop,
          `Jesus anchor bottom (${desktopClearance.jesusBottom}) overlaps legend (${desktopClearance.legendTop})`);
      }

      const overflowDesktop = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflowDesktop, false, 'Spatial L0 desktop horizontal overflow');
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l0-1440x1000-light.png`), animations: 'disabled' });

      // Toggle dark theme using the real visible theme button & verify dark L0 clearance + screenshot
      await page.locator('#themeToggle:visible, .gb-fc-theme:visible').first().click();
      await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
      await page.waitForTimeout(80);
      await assertVisibleGlobalControlsClear(page, 'desktop-l0-dark');
      await assertNoSvgTextCollisions(page, 'desktop-l0-dark');
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l0-1440x1000-dark.png`), animations: 'disabled' });
      await page.locator('#themeToggle:visible, .gb-fc-theme:visible').first().click();
      await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
      await page.waitForTimeout(60);

      // Observe the actual SVG camera as well as the persisted navigation entry.
      const spatialEntry = async () => page.evaluate(() => {
        const svg = document.querySelector('.g09-svg');
        return {
          index: history.state.index,
          length: history.length,
          camera: history.state.camera,
          rendered: ['x', 'y', 'zoom'].map(key => svg.getAttribute('data-g09-camera-' + key)),
        };
      });
      const assertRestoredEntry = async (saved, focus, step) => {
        await page.waitForFunction(selector => document.activeElement?.closest(selector), focus);
        const actual = await spatialEntry();
        assert.deepEqual(actual, saved, step + ': camera, SVG transform and history entry must survive traversal');
        assert.deepEqual(actual.rendered, [
          String(Math.round(actual.camera.x)), String(Math.round(actual.camera.y)), actual.camera.zoom.toFixed(3),
        ], step + ': the rendered camera must agree with the stored one');
      };
      const l0Entry = await spatialEntry();
      // L0 -> L2 preservation & exact opener focus restoration (Anchor + Fan Person, Escape + Back)
      await page.locator('[data-g09-anchor="abram"]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l2');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-g09-scene="l0"]').isVisible(), true,
        'L0 -> L2 person detail must keep [data-g09-scene="l0"] rendered instead of blanking stage');
      assert.equal(await spatial.getAttribute('data-g09-scene-level'), 'l0');
      assert.equal(new URL(page.url()).searchParams.get('person'), 'abram',
        'L0 -> L2 must add the selected person to the browser history URL');
      const map = page.locator('[data-genealogy-map="abram"]');
      assert.equal(await map.getAttribute('href'), '/karty/avraam/?place=hebron');
      assert.equal(await map.getAttribute('target'), '_blank');
      assert.ok((await map.boundingBox()).height >= MIN_TOUCH_TARGET);
      const abramEntry = await spatialEntry();
      assert.equal(abramEntry.index, l0Entry.index + 1, 'opening Abram must create exactly one entry');
      const returnToL0 = { ...l0Entry, length: abramEntry.length };
      await page.goBack();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l0');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'detached' });
      assert.equal(new URL(page.url()).searchParams.get('person'), null,
        'Browser Back from L0 -> L2 must restore L0 without a person parameter');
      await assertRestoredEntry(returnToL0, '[data-g09-anchor="abram"]', 'L0 Back');
      await page.goForward();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l2');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(new URL(page.url()).searchParams.get('person'), 'abram',
        'Browser Forward must restore the same L2 person');
      await assertRestoredEntry(abramEntry, '[data-genealogy-details]', 'L0 Forward');
      await page.reload({ waitUntil: 'load' });
      await spatial.waitFor({ state: 'visible' });
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(await spatial.getAttribute('data-g09-level'), 'l2',
        'Reload must preserve the active L2 person drawer');
      await assertRestoredEntry(abramEntry, '[data-genealogy-details]', 'L2 reload');
      assert.equal(new URL(page.url()).searchParams.get('person'), 'abram');
      await page.locator('[data-g09-back]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l0');
      assert.equal(new URL(page.url()).searchParams.get('person'), null,
        'In-app Back after reload must traverse the existing browser history entry');
      await assertRestoredEntry(returnToL0, '[data-g09-anchor="abram"]', 'in-app Back after reload');
      await page.goForward();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l2');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(new URL(page.url()).searchParams.get('person'), 'abram',
        'Browser Forward after in-app Back post-reload must restore the same L2 person');
      await assertRestoredEntry(abramEntry, '[data-genealogy-details]', 'Forward after in-app Back');
      await page.keyboard.press('Escape');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'detached' });
      assert.equal(await spatial.getAttribute('data-g09-level'), 'l0');
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('data-g09-anchor')),
        'abram',
        'Escape from L0->L2 person detail must restore focus to [data-g09-anchor="abram"]',
      );

      const firstFanPerson = page.locator('[data-g09-fan-person]').first();
      const fanPersonId = await firstFanPerson.getAttribute('data-g09-fan-person');
      await firstFanPerson.click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l2');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-g09-scene="l0"]').isVisible(), true,
        'L0 fan person -> L2 must keep [data-g09-scene="l0"] visible');
      await page.locator('[data-g09-back]').click();
      await page.locator('[data-genealogy-details]').waitFor({ state: 'detached' });
      assert.equal(await spatial.getAttribute('data-g09-level'), 'l0');
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('data-g09-fan-person')),
        fanPersonId,
        'Back from L0->L2 fan person detail must restore focus to the opener fan person',
      );

      // Legal spine coordinate-level hit ownership & click witness: Solomon -> Jesus (legal-final) -> RelationshipInspector -> Escape restores focus & level
      const legalSpine = page.locator('[data-g09-legal-spine="solomon-jesus"]');
      await page.evaluate(() => {
        document.querySelector('[data-g09-spatial]')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await legalSpine.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const legalSpineHit = await legalSpine.evaluate(el => {
        const rect = el.querySelector('rect')?.getBoundingClientRect() ?? el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        return {
          cx,
          cy,
          innerHeight: window.innerHeight,
          spatialTop: document.querySelector('[data-g09-spatial]')?.getBoundingClientRect().top ?? null,
          ownsHit: Boolean(hit && (hit === el || el.contains(hit))),
          hitTag: hit?.tagName ?? null,
        };
      });
      assert.equal(legalSpineHit.ownsHit, true,
        `Legal spine center point must belong to [data-g09-legal-spine="solomon-jesus"], got ${JSON.stringify(legalSpineHit)}`);
      await page.mouse.click(legalSpineHit.cx, legalSpineHit.cy);
      const legalInspector = page.getByRole('complementary', {
        name: 'Основание связи: Иосиф (Обручник) — Иисус Христос',
      });
      await legalInspector.waitFor({ state: 'visible' });
      assert.equal(await legalInspector.getByText('Юридическая родительская связь', { exact: true }).isVisible(), true,
        'Legal spine inspector must state legal parentage');
      assert.equal(await legalInspector.getByText('Связь квалифицирована как юридическая / небиологическая.', { exact: true }).isVisible(), true,
        'Legal spine inspector must state non-biological qualification');
      await page.keyboard.press('Escape');
      await legalInspector.waitFor({ state: 'detached' });
      assert.equal(await spatial.getAttribute('data-g09-level'), 'l0',
        'Closing legal spine inspector with Escape must preserve L0 level');
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('data-g09-legal-spine')),
        'solomon-jesus',
        'Escape on legal spine inspector must restore focus to [data-g09-legal-spine="solomon-jesus"]',
      );

      // Print media check & A4 PDF export verification
      await page.emulateMedia({ media: 'print' });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForTimeout(80);
      await assertPrintedOverview(page);
      const printState = await page.evaluate(() => {
        const hiddenSelectors = [
          '.g09-topbar__breadcrumbs',
          '.g09-topbar__actions',
          '.g09-left-rail',
          '.g09-right-rail',
          '#themeToggle',
        ];
        const hiddenOk = hiddenSelectors.every(sel => {
          const el = document.querySelector(sel);
          return !el || getComputedStyle(el).display === 'none';
        });
        const svg = document.querySelector('[data-g09-stage] .g09-svg');
        const svgRect = svg?.getBoundingClientRect();
        const textCount = svg ? svg.querySelectorAll('text').length : 0;
        const pathCount = svg ? svg.querySelectorAll('path, line').length : 0;
        const stage = document.querySelector('[data-g09-stage]')?.getBoundingClientRect();
        const anchorOutsideStage = [...document.querySelectorAll('[data-g09-anchor]')].some(el => {
          if (!stage) return true;
          const r = el.getBoundingClientRect();
          return r.left < stage.left - 2 || r.right > stage.right + 2 || r.top < stage.top - 2 || r.bottom > stage.bottom + 2;
        });
        return {
          hiddenOk,
          svgW: svgRect?.width ?? 0,
          svgH: svgRect?.height ?? 0,
          textCount,
          pathCount,
          anchorOutsideStage,
        };
      });
      const breaks = await page.locator('#genealogy-tree').evaluate(el => {
        const style = getComputedStyle(el);
        return [style.breakBefore, style.breakAfter];
      });
      assert.notEqual(breaks[0], 'page', 'The site masthead must stay on the atlas sheet');
      assert.equal(breaks[1], 'page', 'The reading guide must follow the atlas on a fresh sheet');
      assert.equal(printState.hiddenOk, true, 'Print media must hide spatial interactive controls and theme toggle');
      assert.ok(printState.svgW >= 500 && printState.svgH >= 400,
        `Print vector SVG stage unexpectedly small: ${JSON.stringify(printState)}`);
      assert.ok(printState.textCount >= 40 && printState.pathCount >= 20,
        `Print SVG must retain vector text & path primitives: ${JSON.stringify(printState)}`);
      assert.equal(printState.anchorOutsideStage, false,
        `Print stage clipped L0 spine anchor(s): ${JSON.stringify(printState)}`);
      let printPdfBytes = 0;
      let pdfPages = 0;
      if (browserName === 'chromium') {
        const pdfPath = path.join(REPORT_DIR, 'spatial-l0-a4-print.pdf');
        const pdfBytes = await page.pdf({ path: pdfPath, format: 'A4', printBackground: true });
        const pdfText = pdfBytes.toString('latin1');
        assert.equal(pdfText.startsWith('%PDF-'), true, 'Generated print artifact is not a valid PDF');
        pdfPages = (pdfText.match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length;
        assert.ok(pdfPages >= 2 && pdfPages <= 4,
          `Spatial A4 PDF page count (${pdfPages}) out of expected 2..4 range`);
        assert.ok(pdfBytes.length > 10000, `Spatial print PDF unexpectedly small: ${pdfBytes.length} bytes`);
        printPdfBytes = pdfBytes.length;
      }
      await page.emulateMedia({ media: 'screen' });
      await page.evaluate(() => {
        document.querySelector('[data-g09-spatial]')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForTimeout(80);
      console.log(`[genealogy] ${browserName} spatial-atlas desktop metrics:`, JSON.stringify({
        l0Items: desktopL0Boxes.length,
        fanPersonCount,
        fanMoreCount,
        headerControls: desktopClearance.items.length,
        jesusBottom: Math.round(desktopClearance.jesusBottom ?? 0),
        legendTop: Math.round(desktopClearance.legendTop ?? 0),
        printPdfBytes,
        pdfPages,
        printSvg: `${Math.round(printState.svgW)}x${Math.round(printState.svgH)}`,
        printPrimitives: { text: printState.textCount, path: printState.pathCount },
      }));

      // Drill into Jacob 12 Tribes (REF06) & verify destination receives meaningful focus (not BODY)
      await page.locator('[data-g09-cluster-node="tribes-12"]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l1' &&
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-cluster') === 'tribes-12');
      assert.equal(
        await page.evaluate(() => document.activeElement?.hasAttribute('data-g09-back')),
        true,
        'Entering L1 cluster must move focus to [data-g09-back] instead of dropping to BODY',
      );
      assert.equal(await page.locator('[data-g09-tribe-son]').count(), 12, 'Jacob L1 must render all 12 sons');
      const sonBoxes = await page.locator('[data-g09-tribe-son]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-tribe-son'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      for (let i = 0; i < sonBoxes.length; i++) {
        for (let j = i + 1; j < sonBoxes.length; j++) {
          assert.equal(overlap(sonBoxes[i], sonBoxes[j]), false,
            `Desktop L1 tribe overlap: ${sonBoxes[i].id} vs ${sonBoxes[j].id}`);
        }
      }
      const tribesMissingTabindex = await page.evaluate(() =>
        [...document.querySelectorAll('.g09-node--interactive')].filter(el => el.getAttribute('tabindex') === null).length);
      assert.equal(tribesMissingTabindex, 0, 'Every interactive Tribes 12 node/link must remain keyboard focusable');
      await assertTribeNumbers(page);
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-tribes-1440x1000-light.png`), animations: 'disabled' });

      // L1 biological relation click -> RelationshipInspector -> Escape restores focus to relation hit (not BODY)
      const firstTribeRelationHit = page.locator('[data-g09-relation-hit]').first();
      const relationHitId = await firstTribeRelationHit.getAttribute('data-g09-relation-hit');
      await firstTribeRelationHit.click();
      await page.locator('[data-genealogy-relation-details]').waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await page.locator('[data-genealogy-relation-details]').waitFor({ state: 'detached' });
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('data-g09-relation-hit')),
        relationHitId,
        'Escape on L1 biological relation inspector must restore focus to the relation hit element',
      );

      // Drill into Judah L2 DetailPanel and test Back preserving L1 context & right-rail yielding
      const l1Entry = await spatialEntry();
      await page.locator('[data-g09-tribe-son="judah"]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l2');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(new URL(page.url()).searchParams.get('cluster'), 'tribes-12');
      assert.equal(new URL(page.url()).searchParams.get('person'), 'judah',
        'L1 -> L2 must preserve the cluster and add the selected person to the URL');
      const judahEntry = await spatialEntry();
      assert.equal(judahEntry.index, l1Entry.index + 1, 'opening Judah must create exactly one entry');
      await page.goBack();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l1');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'detached' });
      assert.equal(new URL(page.url()).searchParams.get('cluster'), 'tribes-12');
      assert.equal(new URL(page.url()).searchParams.get('person'), null);
      await assertRestoredEntry({ ...l1Entry, length: judahEntry.length }, '[data-g09-tribe-son="judah"]', 'L1 Back');
      await page.goForward();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l2');
      await page.locator('[data-genealogy-details]').waitFor({ state: 'visible' });
      assert.equal(new URL(page.url()).searchParams.get('person'), 'judah',
        'Browser Forward must restore the same L2 person inside its L1 cluster');
      await assertRestoredEntry(judahEntry, '[data-genealogy-details]', 'L1 Forward');
      assert.equal(await page.locator('.g09-right-rail').count(), 0,
        'Opening L2 DetailPanel must yield .g09-right-rail so drawer controls never collide with rail buttons');
      await assertVisibleGlobalControlsClear(page, 'desktop-l2-judah');
      await app.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l2-judah-1440x1000-light.png`), animations: 'disabled' });

      await page.locator('[data-g09-back]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l1' &&
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-cluster') === 'tribes-12');

      // Return to L0 via Back -> verify focus returns to original opener [data-g09-cluster-node="tribes-12"]
      await page.locator('[data-g09-back]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l0');
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('data-g09-cluster-node')),
        'tribes-12',
        'Back from L1 to L0 must restore focus to the original cluster opener',
      );

      // Open Abraham Family (REF09) via quick cluster -> check all 21 persons (12 sons), zero relation-hit crossings, light & dark
      await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
      await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor({ state: 'visible' });
      await assertFamilyMiniatures(page);
      const familyStage = page.locator('.g09-svg');
      const jacobNode = familyStage.locator('[data-g09-family-person="jacob"]');
      await jacobNode.focus();
      await jacobNode.press('ArrowRight');
      await page.waitForFunction(() => document.activeElement?.getAttribute('data-g09-stop') === 'esau'
        && document.activeElement?.getAttribute('aria-current') === 'location');
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(() => document.activeElement?.getAttribute('data-g09-stop') === 'jacob'
        && document.activeElement?.getAttribute('aria-current') === 'location');
      await familyStage.focus();
      for (let i = 0; i < 10; i++) await familyStage.press('-');
      await page.waitForFunction(() => document.querySelector('.g09-svg')?.dataset.g09Detail === 'stars'
        && history.state.camera.zoom < .52);
      const star = jacobNode.locator('.g09-star');
      assert.ok(await star.isVisible(), 'star must remain visible for Jacob');
      await assertStarNames(page, 'jacob');
      await page.screenshot({ path: path.join(REPORT_DIR, shotPrefix + 'spatial-family-stars.png'), animations: 'disabled' });
      await familyStage.locator('[data-g09-label="jacob"] rect').click();
      await page.waitForFunction(() => document.querySelector('.g09-svg')?.dataset.g09Detail === 'cards'
        && document.querySelector('[data-g09-family-person="jacob"]')?.getAttribute('aria-current') === 'location');
      assert.equal(await page.locator('[data-g09-spatial]').getAttribute('data-g09-level'), 'l1');
      await familyStage.press('0');
      await page.waitForFunction(() => !document.querySelector('.g09-scene-camera')?.getAnimations().length
        && !document.querySelector('[data-g09-family-person="jacob"][aria-current]'));
      const desktopAbrahamBoxes = await page.locator('[data-g09-family-person]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-family-person'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      assert.equal(desktopAbrahamBoxes.length, 21, 'Desktop REF09 must render all 9 core figures + 12 sons');
      for (let i = 0; i < desktopAbrahamBoxes.length; i++) {
        for (let j = i + 1; j < desktopAbrahamBoxes.length; j++) {
          assert.equal(overlap(desktopAbrahamBoxes[i], desktopAbrahamBoxes[j]), false,
            `Desktop REF09 person overlap: ${desktopAbrahamBoxes[i].id} vs ${desktopAbrahamBoxes[j].id}`);
        }
      }
      const desktopAbrahamRelBoxes = await page.locator('[data-g09-scene="l1-abraham-family"] [data-g09-relation-hit]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-relation-hit'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      for (let i = 0; i < desktopAbrahamRelBoxes.length; i++) {
        for (let j = i + 1; j < desktopAbrahamRelBoxes.length; j++) {
          assert.equal(overlap(desktopAbrahamRelBoxes[i], desktopAbrahamRelBoxes[j]), false,
            `Desktop REF09 relation-hit crossing: ${desktopAbrahamRelBoxes[i].id} vs ${desktopAbrahamRelBoxes[j].id}`);
        }
      }
      await assertNoSvgTextCollisions(page, 'desktop-l1-abraham-light');
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-abraham-1440x1000-light.png`), animations: 'disabled' });
      await page.locator('#themeToggle:visible, .gb-fc-theme:visible').first().click();
      await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
      await page.waitForTimeout(80);
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-abraham-1440x1000-dark.png`), animations: 'disabled' });

      // Deep-link ?cluster=abraham-family hydrates straight into L1 abraham-descendants
      await page.goto(`${baseUrl}/rodosloviye/?atlas=svg&cluster=abraham-family`, { waitUntil: 'load' });
      await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-g09-spatial]').getAttribute('data-g09-level'), 'l1');
      assert.equal(await page.locator('[data-g09-spatial]').getAttribute('data-g09-cluster'), 'abraham-descendants');
      // The scene mounts before the React effect replaces the legacy URL.
      // Require the canonical address AND matching navigation state after hydration.
      await page.waitForURL(url => url.searchParams.get('cluster') === 'abraham-descendants', { timeout: 3500 });
      assert.equal(new URL(page.url()).searchParams.get('cluster'), 'abraham-descendants');
      assert.equal(await page.evaluate(() => history.state?.nav?.clusterId), 'abraham-descendants');

      // Browser history Back/Forward + Reload preservation
      await page.locator('[data-g09-back]').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l0');
      assert.equal(new URL(page.url()).searchParams.get('cluster'), null);
      // Firefox may report a transformed SVG group's unscaled center. Hit the painted card.
      const tribesPoint = await page.locator('[data-g09-cluster-node="tribes-12"]').evaluate(node => {
        const rect = node.querySelector(':scope > rect').getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        return { x, y, ownsHit: node.contains(document.elementFromPoint(x, y)) };
      });
      assert.ok(tribesPoint.ownsHit, '12 tribes card must own the hit after leaving the Abraham deep link');
      await page.mouse.click(tribesPoint.x, tribesPoint.y);
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-cluster') === 'tribes-12');
      assert.equal(new URL(page.url()).searchParams.get('cluster'), 'tribes-12');
      await page.goBack();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level') === 'l0');
      assert.equal(new URL(page.url()).searchParams.get('cluster'), null);
      await page.goForward();
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-cluster') === 'tribes-12');
      assert.equal(new URL(page.url()).searchParams.get('cluster'), 'tribes-12');
      await page.reload({ waitUntil: 'load' });
      await page.locator('[data-g09-spatial]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-g09-spatial]').getAttribute('data-g09-cluster'), 'tribes-12');

      // Desktop large L1 branch readability (house-of-david) & L1 lineage filtering empty-state recovery (matthew-1)
      await page.locator('[data-g09-quick-cluster="house-of-david"]').click();
      await page.locator('[data-g09-scene="l1-house-of-david"]').waitFor({ state: 'visible' });
      const desktopDavidBoxes = await page.locator('[data-g09-card]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-card'), width: r.width, height: r.height };
        }));
      assert.equal(desktopDavidBoxes.length, 70, 'Desktop House of David must render all 70 admitted persons');
      for (const box of desktopDavidBoxes) {
        assert.ok(box.width >= 100 && box.height >= 36,
          `Desktop House of David card ${box.id} shrunk below readable size: ${JSON.stringify(box)}`);
      }
      await page.locator('[data-g09-quick-cluster="matthew-1"]').click();
      await page.locator('[data-g09-scene="l1-matthew-1"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-g09-card]').count(), 42);
      await page.locator('.g09-chip', { hasText: 'Прочие' }).click();
      await page.locator('[data-g09-empty-filter]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-g09-card]').count(), 0,
        'Matthew 1 under neutral lineage filter must render 0 cards with honest notice');
      await page.locator('[data-g09-empty-filter] button').click();
      await page.waitForFunction(() => document.querySelectorAll('[data-g09-card]').length === 42);

      await assertFamilyPaths(page, baseUrl, shotPrefix + 'desktop');
      assert.deepEqual(actionableErrors(errors), [], `${browserName} spatial desktop page errors`);
    } finally {
      await ctx.close();
    }
  }

  // 2. Mobile 390x844 (Light & Dark) + 12 Tribes compact layout
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: reducedMotionMode });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    try {
      await page.goto(`${baseUrl}/rodosloviye/?atlas=svg`, { waitUntil: 'load' });
      const spatial = page.locator('[data-g09-spatial]');
      await spatial.waitFor({ state: 'visible' });
      await page.evaluate(() => {
        document.querySelector('[data-g09-spatial]')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForTimeout(350);
      assert.equal(await spatial.getAttribute('data-g09-level'), 'l0');
      const mobileL0Boxes = await page.locator('[data-g09-anchor], [data-g09-cluster-node]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return {
            id: el.getAttribute('data-g09-anchor') || el.getAttribute('data-g09-cluster-node'),
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          };
        }));
      assert.equal(mobileL0Boxes.length, 20, 'Mobile L0 must render 10 anchors + 10 populated clusters');
      for (const box of mobileL0Boxes) {
        assert.ok(box.height >= 40, `Mobile L0 card ${box.id} too small: height=${box.height}`);
      }
      for (let i = 0; i < mobileL0Boxes.length; i++) {
        for (let j = i + 1; j < mobileL0Boxes.length; j++) {
          assert.equal(overlap(mobileL0Boxes[i], mobileL0Boxes[j]), false,
            `Mobile L0 overlap: ${mobileL0Boxes[i].id} vs ${mobileL0Boxes[j].id}`);
        }
      }
      const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflowMobile, false, 'Spatial L0 mobile horizontal overflow');

      // Exercise both the public landing and the site bar that follows real page scroll.
      await assertVisibleGlobalControlsClear(page, 'mobile-tree-at-top');
      await page.evaluate(() => window.scrollTo({ top: 180, behavior: 'instant' }));
      await page.locator('.mobile-chrome.is-shown .mcp-top').waitFor({ state: 'visible', timeout: 3000 });
      const mobileDuplicateSearchHidden = await page.evaluate(() => {
        const fcSearch = document.querySelector('#gbFloatingControls .gb-fc-search');
        return !fcSearch || getComputedStyle(fcSearch).display === 'none';
      });
      assert.equal(mobileDuplicateSearchHidden, true,
        'Mobile floating search button must stay hidden while .mobile-chrome.is-shown .mcp-top renders site search');
      await assertVisibleGlobalControlsClear(page, 'mobile-l0-light');
      await assertNoSvgTextCollisions(page, 'mobile-l0-light');
      const mobileTopCheck = await page.evaluate(() => {
        const mcpTop = document.querySelector('.mobile-chrome.is-shown .mcp-top')?.getBoundingClientRect() ?? null;
        const items = [...document.querySelectorAll('.g09-topbar__titles, .g09-topbar button, .g09-topbar [data-g09-level-badge]')].map(el => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim().slice(0, 32), x: r.x, y: r.y, width: r.width, height: r.height };
        });
        return {
          mcpTop: mcpTop ? { x: mcpTop.x, y: mcpTop.y, width: mcpTop.width, height: mcpTop.height } : null,
          items,
        };
      });
      for (const item of mobileTopCheck.items) {
        if (mobileTopCheck.mcpTop) {
          assert.equal(overlap(item, mobileTopCheck.mcpTop), false,
            `Mobile topbar item overlaps .mcp-top: ${item.text}`);
        }
      }

      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.locator('.mobile-chrome.is-shown .mcp-top').waitFor({ state: 'hidden' });
      await assertVisibleGlobalControlsClear(page, 'mobile-tree-after-scroll');

      // Open Navigator on mobile -> verify #g09-spatial-search clears H1 and topbar titles -> close Navigator
      await page.locator('[data-g09-nav-toggle]').click();
      await page.locator('#g09-spatial-search').waitFor({ state: 'visible' });
      const searchClearance = await page.evaluate(() => {
        const search = document.querySelector('#g09-spatial-search')?.getBoundingClientRect();
        const h1 = document.querySelector('#genealogy-department-title')?.getBoundingClientRect();
        const titles = document.querySelector('.g09-topbar__titles')?.getBoundingClientRect();
        return {
          search: search ? { x: search.x, y: search.y, width: search.width, height: search.height } : null,
          h1: h1 ? { x: h1.x, y: h1.y, width: h1.width, height: h1.height } : null,
          titles: titles ? { x: titles.x, y: titles.y, width: titles.width, height: titles.height } : null,
        };
      });
      assert.ok(searchClearance.search && searchClearance.search.height >= 40, 'Mobile #g09-spatial-search missing or undersized');
      if (searchClearance.h1) {
        assert.equal(overlap(searchClearance.search, searchClearance.h1), false,
          'Mobile #g09-spatial-search overlaps H1');
      }
      if (searchClearance.titles) {
        assert.equal(overlap(searchClearance.search, searchClearance.titles), false,
          'Mobile #g09-spatial-search overlaps .g09-topbar__titles');
      }
      await page.locator('[data-g09-nav-toggle]').click();

      console.log('[genealogy] spatial-atlas mobile metrics:', JSON.stringify({
        l0Items: mobileL0Boxes.length,
        minCardHeight: Math.round(Math.min(...mobileL0Boxes.map(b => b.height))),
        mcpShown: Boolean(mobileTopCheck.mcpTop),
        topbarItems: mobileTopCheck.items.length,
      }));
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l0-390x844-light.png`), animations: 'disabled' });
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForTimeout(80);
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l0-390x844-dark.png`), animations: 'disabled' });
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.waitForTimeout(60);

      // Expanded generation controls change the distance to the tribes. Pan the
      // canvas itself until the entire card is reachable, without page scrolling.
      const tribes = page.locator('[data-g09-cluster-node="tribes-12"]');
      const stageBox = await page.locator('[data-g09-stage] .g09-svg').evaluate(el => el.getBoundingClientRect().toJSON());
      const tribesBox = () => tribes.locator(':scope > rect').evaluate(el => el.getBoundingClientRect().toJSON());
      assert.ok(stageBox, 'Missing mobile spatial stage');
      const center = stageBox.y + stageBox.height / 2;
      const beforePan = await tribesBox();
      assert.ok(beforePan && beforePan.y > center, 'Tribes must require a pan from the start');
      const startScroll = await page.evaluate(() => scrollY);
      for (let swipe = 0; swipe < 3; swipe++) {
        const card = await tribesBox();
        const distance = card.y + card.height / 2 - center;
        if (distance <= 2) break;
        const dy = Math.min(distance, stageBox.height * 0.6);
        const x = stageBox.x + 14;
        const y = stageBox.y + stageBox.height * 0.8;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y - dy, { steps: 8 });
        await page.mouse.up();
        await page.waitForFunction(expected => {
          const box = document.querySelector('[data-g09-cluster-node="tribes-12"] > rect').getBoundingClientRect();
          return Math.abs(box.top - expected) < 3;
        }, card.y - dy);
      }
      const target = await tribesBox();
      assert.ok(Math.abs(target.y + target.height / 2 - center) < 3, 'Pan must center the tribes');
      assert.equal(await page.evaluate(() => scrollY), startScroll, 'Page moved during in-tree pan');
      assert.ok(await tribes.evaluate(node => {
        const box = node.querySelector(':scope > rect').getBoundingClientRect();
        return [0.2, 0.5, 0.8].every(y => node.contains(document.elementFromPoint(
          box.left + box.width / 2, box.top + box.height * y)));
      }), 'Global controls or footer cover the tribes after panning');
      await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
      await page.waitForFunction(() =>
        document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-cluster') === 'tribes-12');
      assert.equal(await page.locator('[data-g09-tribe-son]').count(), 12);
      const mobileBoxes = await page.locator('[data-g09-tribe-son]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-tribe-son'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      for (let i = 0; i < mobileBoxes.length; i++) {
        for (let j = i + 1; j < mobileBoxes.length; j++) {
          assert.equal(overlap(mobileBoxes[i], mobileBoxes[j]), false,
            `Mobile L1 tribe overlap: ${mobileBoxes[i].id} vs ${mobileBoxes[j].id}`);
        }
      }
      await assertTribeNumbers(page);
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-tribes-390x844-light.png`), animations: 'disabled' });

      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForTimeout(80);
      await assertTribeNumbers(page);
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-tribes-390x844-dark.png`), animations: 'disabled' });
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.waitForTimeout(60);

      // Mobile REF09 (Abraham Family): verify compact vertical layout fills viewport width with readable cards (light & dark)
      await page.locator('[data-g09-nav-toggle]').click();
      await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
      await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor({ state: 'visible' });
      await page.waitForTimeout(80);
      await assertFamilyMiniatures(page);
      const mobileAbrahamBoxes = await page.locator('[data-g09-family-person]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-family-person'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      assert.equal(mobileAbrahamBoxes.length, 21, 'Mobile REF09 must render all 9 core figures + 12 sons');
      for (const box of mobileAbrahamBoxes) {
        assert.ok(box.width >= 135 && box.height >= 58,
          `Mobile REF09 card ${box.id} must be readable in first viewport: ${JSON.stringify(box)}`);
      }
      for (let i = 0; i < mobileAbrahamBoxes.length; i++) {
        for (let j = i + 1; j < mobileAbrahamBoxes.length; j++) {
          assert.equal(overlap(mobileAbrahamBoxes[i], mobileAbrahamBoxes[j]), false,
            `Mobile REF09 overlap: ${mobileAbrahamBoxes[i].id} vs ${mobileAbrahamBoxes[j].id}`);
        }
      }
      const mobileAbrahamRelBoxes = await page.locator('[data-g09-scene="l1-abraham-family"] [data-g09-relation-hit]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-relation-hit'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      for (let i = 0; i < mobileAbrahamRelBoxes.length; i++) {
        for (let j = i + 1; j < mobileAbrahamRelBoxes.length; j++) {
          assert.equal(overlap(mobileAbrahamRelBoxes[i], mobileAbrahamRelBoxes[j]), false,
            `Mobile REF09 relation-hit crossing: ${mobileAbrahamRelBoxes[i].id} vs ${mobileAbrahamRelBoxes[j].id}`);
        }
      }
      await assertNoSvgTextCollisions(page, 'mobile-l1-abraham-light');
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-abraham-390x844-light.png`), animations: 'disabled' });
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForTimeout(80);
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l1-abraham-390x844-dark.png`), animations: 'disabled' });
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.waitForTimeout(60);

      // Mobile L1 branch readability (luke-3): 76 cards must stay readable (>= 135x54px) with zero overlaps
      // Capture the first painted card, before a later resize can conceal
      // desktop defaults or a stale viewBox in a narrow viewport.
      await page.addInitScript(() => {
        if (new URL(location.href).searchParams.get('cluster') !== 'luke-3') return;
        function readFrame() {
          const card = document.querySelector('[data-g09-card="adam"] > rect');
          if (!card) return requestAnimationFrame(readFrame);
          const rect = card.getBoundingClientRect();
          const svg = card.ownerSVGElement;
          window.__firstLukeFrame = {
            width: rect.width, height: rect.height,
            mode: card.closest('[data-g09-stage-mode]').dataset.g09StageMode,
            dw: Math.abs(svg.viewBox.baseVal.width - svg.clientWidth),
            dh: Math.abs(svg.viewBox.baseVal.height - svg.clientHeight),
          };
        }
        requestAnimationFrame(readFrame);
      });
      await page.goto(`${baseUrl}/rodosloviye/?atlas=svg&cluster=luke-3`, { waitUntil: 'load' });
      await page.locator('[data-g09-scene="l1-luke-3"]').waitFor({ state: 'visible' });
      await spatial.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForFunction(() => window.__firstLukeFrame);
      const firstLuke = await page.evaluate(() => window.__firstLukeFrame);
      assert.ok(firstLuke.mode === 'portrait' && firstLuke.dw <= 1 && firstLuke.dh <= 1 &&
        firstLuke.width >= 135 && firstLuke.height >= 54, 'Unfitted first Luke frame: ' + JSON.stringify(firstLuke));
      await waitForTreeLayout(page, 'portrait');
      const mobileLukeBoxes = await page.locator('[data-g09-card]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-card'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      assert.equal(mobileLukeBoxes.length, 76, 'Mobile Luke 3 must render all 76 admitted persons');
      for (const box of mobileLukeBoxes) {
        assert.ok(box.width >= 135 && box.height >= 54,
          `Mobile Luke 3 card ${box.id} shrunk below readable size: ${JSON.stringify(box)}`);
      }
      for (let i = 0; i < mobileLukeBoxes.length; i++) {
        for (let j = i + 1; j < mobileLukeBoxes.length; j++) {
          assert.equal(overlap(mobileLukeBoxes[i], mobileLukeBoxes[j]), false,
            `Mobile Luke 3 overlap: ${mobileLukeBoxes[i].id} vs ${mobileLukeBoxes[j].id}`);
        }
      }

      // A URL opened from outside the atlas has no saved camera. Neither
      // Close nor Back may restore the virtual desktop centre or add history.
      const assertMobileOverviewReturn = async size => {
        await page.locator('[data-g09-scene="l0"]').waitFor();
        await waitForTreeLayout(page, 'portrait');
        const result = await page.locator('[data-g09-anchor="adam"]').evaluate(el => {
          const r = el.querySelector('rect').getBoundingClientRect();
          return { length: history.length, hit: el.contains(document.elementFromPoint(
            r.left + r.width / 2, r.top + r.height / 2)), inside: r.left >= 0 && r.right <= innerWidth,
            active: document.activeElement === el, level: history.state.nav.level };
        });
        assert.deepEqual(result, { length: size, hit: true, inside: true, active: true, level: 'l0' });
      };
      const entrySize = await page.evaluate(() => history.length);
      await page.locator('[data-g09-back]').tap();
      await assertMobileOverviewReturn(entrySize);
      await page.goto(baseUrl + '/rodosloviye/?cluster=tribes-12&person=judah', { waitUntil: 'load' });
      await page.locator('[data-genealogy-details]').waitFor();
      await waitForTreeLayout(page, 'portrait');
      const deepEntry = await page.evaluate(() => ({ size: history.length, camera: history.state.camera }));
      await page.getByRole('button', { name: 'Закрыть панель', exact: true }).tap();
      await page.waitForURL(url => !url.searchParams.has('person'));
      assert.equal(new URL(page.url()).searchParams.get('cluster'), 'tribes-12');
      assert.deepEqual(await page.evaluate(() => history.state.camera), deepEntry.camera);
      await page.locator('[data-g09-back]').tap();
      await assertMobileOverviewReturn(deepEntry.size);

      // A phone has a deliberately cropped, pannable camera. Paper has no pan.
      // Exercise a fresh L0 entry after completing the normal touch journey.
      await page.goto(`${baseUrl}/rodosloviye/?atlas=svg`, { waitUntil: 'load' });
      await spatial.waitFor({ state: 'visible' });
      await spatial.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForFunction(() => document.querySelector('[data-g09-stage-mode="portrait"]'));
      await page.emulateMedia({ media: 'print' });
      await assertPrintedOverview(page);
      await page.emulateMedia({ media: null });
      const screenCamera = () => page.locator('.g09-svg').evaluate(async svg => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
        return [svg.dataset.g09CameraX, svg.dataset.g09CameraY, svg.dataset.g09CameraZoom];
      });
      const beforePaper = await screenCamera();
      if (browserName === 'chromium') {
        const mobilePdf = await page.pdf({
          path: path.join(REPORT_DIR, 'spatial-l0-mobile-a4.pdf'), format: 'A4', printBackground: true,
        });
        assert.ok(mobilePdf.length > 10000 && mobilePdf.toString('ascii', 0, 5) === '%PDF-', 'Missing mobile atlas PDF');
      }
      assert.deepEqual(await screenCamera(), beforePaper, 'Print changed the screen camera');

      await assertFamilyPaths(page, baseUrl, shotPrefix + 'mobile');
      assert.deepEqual(actionableErrors(errors), [], `${browserName} spatial mobile page errors`);
    } finally {
      await ctx.close();
    }
  }

  // The global theme control used to intercept the right edge of Graph
  // on short phones and the middle of Back on portrait tablets.
  for (const viewport of [{ width: 568, height: 320 }, { width: 768, height: 1024 }]) {
    const page = await browser.newPage({ viewport, hasTouch: true, reducedMotion: reducedMotionMode });
    try {
      await page.goto(baseUrl + '/rodosloviye/?cluster=abraham-descendants', { waitUntil: 'load' });
      await page.locator('[data-g09-family-extent]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const extent of ['family', 'full']) {
        const label = browserName + ' ' + viewport.width + ' ' + extent;
        await assertVisibleGlobalControlsClear(page, label);
        const misses = await page.locator('.g09-topbar button').evaluateAll(nodes => nodes.filter(node => {
          const r = node.getBoundingClientRect();
          return r.width < 44 || r.height < 44 || [0.12, 0.5, 0.88].some(u => [0.12, 0.5, 0.88].some(v =>
            !node.contains(document.elementFromPoint(r.left + u * r.width, r.top + v * r.height))));
        }).map(node => node.textContent));
        assert.deepEqual(misses, [], label + ' toolbar has undersized or occluded touch controls');
        if (extent === 'family') {
          await page.locator('[data-g09-family-extent]').tap();
          await page.locator('[data-g09-card="mary"]').waitFor({ state: 'attached' });
        }
      }
    } finally { await page.close(); }
  }

  // 3. Short Landscape 844x390: horizontal timeline + pointer-pan + negative hit-node drag + jump-to-Jesus legal spine
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, reducedMotion: reducedMotionMode });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    try {
      await page.goto(`${baseUrl}/rodosloviye/?atlas=svg`, { waitUntil: 'load' });
      const spatial = page.locator('[data-g09-spatial]');
      await spatial.waitFor({ state: 'visible' });
      await page.evaluate(() => {
        document.querySelector('[data-g09-spatial]')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await page.waitForTimeout(250);
      assert.equal(await spatial.getAttribute('data-g09-stage-mode'), 'landscape',
        '844x390 viewport must activate dedicated landscape stage mode');
      const stageBox = await page.locator('[data-g09-stage]').boundingBox();
      assert.ok(stageBox && stageBox.height >= 260 && stageBox.height <= 390,
        `Short landscape stage height must fit 390px viewport with compact topbar: ${JSON.stringify(stageBox)}`);

      const landscapeMetrics = await page.evaluate(() => {
        const stage = document.querySelector('[data-g09-stage]')?.getBoundingClientRect();
        const items = [...document.querySelectorAll('[data-g09-anchor], [data-g09-cluster-node]')].map(el => {
          const r = el.getBoundingClientRect();
          const inViewport = Boolean(
            stage &&
            r.right > stage.left &&
            r.left < stage.right &&
            r.bottom > stage.top &&
            r.top < stage.bottom,
          );
          return {
            id: el.getAttribute('data-g09-anchor') || el.getAttribute('data-g09-cluster-node'),
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            inViewport,
          };
        });
        return { items, visibleCount: items.filter(i => i.inViewport).length };
      });
      const landscapeL0Boxes = landscapeMetrics.items;
      assert.equal(landscapeL0Boxes.length, 20, 'Short landscape L0 must render 10 anchors + 10 populated clusters');
      assert.ok(landscapeMetrics.visibleCount >= 4 && landscapeMetrics.visibleCount < landscapeL0Boxes.length,
        `Short landscape initial viewport must honestly report subset visible (${landscapeMetrics.visibleCount}/${landscapeL0Boxes.length})`);
      for (const box of landscapeL0Boxes) {
        assert.ok(box.height >= 42 && box.width >= 140,
          `Short landscape L0 card ${box.id} undersized: ${JSON.stringify(box)}`);
      }
      for (let i = 0; i < landscapeL0Boxes.length; i++) {
        for (let j = i + 1; j < landscapeL0Boxes.length; j++) {
          assert.equal(overlap(landscapeL0Boxes[i], landscapeL0Boxes[j]), false,
            `Short landscape L0 overlap: ${landscapeL0Boxes[i].id} vs ${landscapeL0Boxes[j].id}`);
        }
      }
      const overflowLand = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflowLand, false, 'Spatial landscape horizontal overflow');
      await assertVisibleGlobalControlsClear(page, 'landscape-l0-light');
      await assertNoSvgTextCollisions(page, 'landscape-l0-light');
      const landscapeActionButtons = await page.locator('.g09-topbar__actions button').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim(), left: r.left, right: r.right, width: r.width };
        }));
      for (const btn of landscapeActionButtons) {
        assert.ok(btn.left >= 0 && btn.right <= 844,
          `Short landscape topbar button clipped viewport edge: ${JSON.stringify(btn)}`);
      }
      assert.equal(await page.locator('[data-g09-landscape-nav]').isVisible(), true,
        'Short landscape L0 must expose compact camera navigation controls');
      await spatial.screenshot({ path: path.join(REPORT_DIR, `${shotPrefix}spatial-l0-844x390-light.png`), animations: 'disabled' });

      // Negative pan assertion: dragging a [data-spatial-hit] node must NOT pan the camera
      const svgLocator = page.locator('[data-g09-stage] .g09-svg');
      const camBeforeHitDrag = Number(await svgLocator.getAttribute('data-g09-camera-x'));
      const adamBox = await page.locator('[data-g09-anchor="adam"]').boundingBox();
      assert.ok(adamBox, 'Missing Adam anchor in short landscape');
      await page.mouse.move(adamBox.x + adamBox.width / 2, adamBox.y + adamBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(adamBox.x + adamBox.width / 2 - 80, adamBox.y + adamBox.height / 2, { steps: 4 });
      const camDuringHitDrag = Number(await svgLocator.getAttribute('data-g09-camera-x'));
      await page.mouse.up();
      assert.equal(camDuringHitDrag, camBeforeHitDrag,
        'Dragging a [data-spatial-hit] node must not pan the stage camera');
      if (await page.locator('[data-genealogy-details]').count() > 0) {
        await page.locator('[data-genealogy-details] .genealogy-close, [data-genealogy-details] button[aria-label*="Закрыть"]').first().click();
        await page.locator('[data-genealogy-details]').waitFor({ state: 'detached' });
      }

      // Positive pointer-pan assertion: dragging an empty SVG corridor MUST move camera transform
      const corridor = await page.evaluate(() => {
        const svg = document.querySelector('[data-g09-stage] .g09-svg');
        const r = svg.getBoundingClientRect();
        const minX = Math.max(r.left, 0) + 180;
        const maxX = Math.min(r.right, window.innerWidth) - 24;
        const minY = Math.max(r.top, 0) + 20;
        const maxY = Math.min(r.bottom, window.innerHeight) - 16;
        const candidateYs = [maxY, (minY + maxY) / 2, minY + 8];
        const candidateXs = [Math.min(maxX, r.left + r.width * 0.65), Math.min(maxX, r.left + r.width * 0.5), maxX];
        let picked = null;
        for (const y of candidateYs) {
          for (const x of candidateXs) {
            if (x < minX || y < minY) continue;
            const hit = document.elementFromPoint(x, y);
            if (hit && hit.closest('.g09-svg') && !hit.closest('[data-spatial-hit]')) {
              picked = {
                x,
                y,
                blocked: false,
                inSvg: true,
                hitTag: hit.tagName,
                svgRect: { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) },
                innerHeight: window.innerHeight,
              };
              break;
            }
          }
          if (picked) break;
        }
        return picked ?? {
          x: candidateXs[0],
          y: candidateYs[0],
          blocked: true,
          inSvg: false,
          hitTag: document.elementFromPoint(candidateXs[0], candidateYs[0])?.tagName ?? null,
          svgRect: { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) },
          innerHeight: window.innerHeight,
        };
      });
      assert.equal(corridor.inSvg && !corridor.blocked, true,
        `Expected visible empty SVG pan corridor in landscape stage: ${JSON.stringify(corridor)}`);
      const cameraLayer = svgLocator.locator(':scope > .g09-scene-camera');
      const transformBefore = await cameraLayer.getAttribute('transform');
      assert.ok(transformBefore, 'Missing world transform before pan');
      await page.mouse.move(corridor.x, corridor.y);
      await page.mouse.down();
      await page.mouse.move(corridor.x - 160, corridor.y, { steps: 6 });
      await page.mouse.up();
      await page.waitForFunction(before => {
        const svg = document.querySelector('[data-g09-stage] .g09-svg');
        return svg && Number(svg.dataset.g09CameraX) <= before - 100;
      }, camBeforeHitDrag, { timeout: 5000 });
      const camAfterPan = Number(await svgLocator.getAttribute('data-g09-camera-x'));
      const transformAfter = await cameraLayer.getAttribute('transform');
      assert.ok(camAfterPan <= camBeforeHitDrag - 100 && transformAfter && transformBefore !== transformAfter,
        `Empty-corridor pointer pan did not shift camera: before=${camBeforeHitDrag} after=${camAfterPan} corridor=${JSON.stringify(corridor)}`);

      // Jump to final legal anchor -> verify Jesus + legal spine in viewport & activate it
      await page.locator('[data-g09-jump-jesus]').click();
      await page.waitForTimeout(80);
      const jesusInStage = await page.evaluate(() => {
        const s = document.querySelector('[data-g09-stage]').getBoundingClientRect();
        const j = document.querySelector('[data-g09-anchor="jesus"]').getBoundingClientRect();
        const l = document.querySelector('[data-g09-legal-spine="solomon-jesus"]');
        const lr = l?.querySelector('rect')?.getBoundingClientRect() ?? l?.getBoundingClientRect();
        const hit = lr ? document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2) : null;
        return {
          jesusVisible: Boolean(j.right > s.left && j.left < s.right && j.bottom > s.top && j.top < s.bottom),
          legalCx: lr ? lr.left + lr.width / 2 : 0,
          legalCy: lr ? lr.top + lr.height / 2 : 0,
          legalOwnsHit: Boolean(hit && l && (hit === l || l.contains(hit))),
        };
      });
      assert.equal(jesusInStage.jesusVisible, true, 'Jump control did not bring Jesus anchor into landscape viewport');
      assert.equal(jesusInStage.legalOwnsHit, true, 'Legal spine center point occluded in landscape viewport');
      await page.mouse.click(jesusInStage.legalCx, jesusInStage.legalCy);
      const landInspector = page.getByRole('complementary', {
        name: 'Основание связи: Иосиф (Обручник) — Иисус Христос',
      });
      await landInspector.waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await landInspector.waitFor({ state: 'detached' });

      console.log(`[genealogy] ${browserName} spatial-atlas landscape metrics:`, JSON.stringify({
        stageHeight: Math.round(stageBox.height),
        visibleInitial: `${landscapeMetrics.visibleCount}/${landscapeL0Boxes.length}`,
        minCardWidth: Math.round(Math.min(...landscapeL0Boxes.map(b => b.width))),
        minCardHeight: Math.round(Math.min(...landscapeL0Boxes.map(b => b.height))),
        panDeltaX: camAfterPan - camBeforeHitDrag,
      }));

      // Short landscape L1 (tribes-12): cards must stay readable (>= 135x54px) with zero overlaps
      await page.goto(`${baseUrl}/rodosloviye/?atlas=svg&cluster=tribes-12`, { waitUntil: 'load' });
      await page.locator('[data-g09-scene="l1-tribes-12"]').waitFor({ state: 'visible' });
      await spatial.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForTimeout(120);
      const landTribesBoxes = await page.locator('[data-g09-tribe-son]').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-g09-tribe-son'), x: r.x, y: r.y, width: r.width, height: r.height };
        }));
      assert.equal(landTribesBoxes.length, 12, 'Landscape Tribes 12 must render all 12 sons');
      for (const box of landTribesBoxes) {
        assert.ok(box.width >= 135 && box.height >= 54,
          `Landscape Tribes 12 card ${box.id} undersized: ${JSON.stringify(box)}`);
      }
      for (let i = 0; i < landTribesBoxes.length; i++) {
        for (let j = i + 1; j < landTribesBoxes.length; j++) {
          assert.equal(overlap(landTribesBoxes[i], landTribesBoxes[j]), false,
            `Landscape Tribes 12 overlap: ${landTribesBoxes[i].id} vs ${landTribesBoxes[j].id}`);
        }
      }

      assert.deepEqual(actionableErrors(errors), [], `${browserName} spatial landscape page errors`);
    } finally {
      await ctx.close();
    }
  }
}

async function main() {
  const { assertGenealogyFocusContract } = await import('./genealogy-focus-contract.mjs');
  const { assertGenealogySpatialContract } = await import('./genealogy-spatial-contract.mjs');
  assertGenealogyFocusContract();
  assertGenealogySpatialContract();
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const server = await startServer();
  const hydrationFallbackResults = [];
  const results = [];
  try {
    for (const browserName of browserNames) {
      const browserType = BROWSERS[browserName];
      assert.ok(browserType, `unsupported browser: ${browserName}`);

      // Preserve the complete WebKit viewport matrix, but release native
      // Playwright/WebKit resources at a process boundary for every viewport by
      // default. Hosted WebKit can stall the next ReactFlow interaction even
      // after one otherwise-green viewport. Worker processes never recurse.
      if (
        browserName === 'webkit' &&
        VIEWPORTS.length > WEBKIT_PROCESS_CHUNK_SIZE &&
        !MATRIX_WORKER
      ) {
        const isolated = runIsolatedWebKitMatrix();
        hydrationFallbackResults.push(...isolated.hydrationFallbackResults);
        results.push(...isolated.results);
        const spatialWebKitBrowser = await browserType.launch({ headless: true });
        try {
          await assertSpatialAtlasBrowserContract(spatialWebKitBrowser, server.baseUrl, 'webkit');
          console.log('[genealogy] webkit spatial-atlas vertical slice (1440x1000, 390x844 light/dark, 844x390): PASS');
        } finally {
          await spatialWebKitBrowser.close();
        }
        continue;
      }

      if (!SKIP_HYDRATION_FALLBACK) {
        const fallbackBrowser = await browserType.launch({ headless: true });
        try {
          hydrationFallbackResults.push(
            await assertHydrationFallback(browserName, fallbackBrowser, server.baseUrl),
          );
        } finally {
          await fallbackBrowser.close();
        }
      }

      // Keep the WebKit focus/control witness strict, but give it a fresh
      // browser process after the long navigation/search/split lifecycle.
      // This is phase isolation, not a retry: either phase still fails the worker.
      const isolateWebKitFocus = browserName === 'webkit';
      const browser = await browserType.launch({ headless: true });
      try {
        for (const viewport of VIEWPORTS) {
          const result = await runViewport(
            browserName,
            browser,
            server.baseUrl,
            viewport,
            { skipFocus: isolateWebKitFocus },
          );
          results.push(result);
          console.log(`[genealogy] ${browserName} ${viewport.width}x${viewport.height}: expected=${EXPECTED_PERSON_NODES}, initial=${result.initial.visiblePersonCards}, fit=${result.afterFit.visiblePersonCards}, search=${result.afterSearch.visiblePersonCards}`);
        }
        if ((browserName === 'chromium' || browserName === 'webkit') && !MATRIX_WORKER) {
          await assertSpatialAtlasBrowserContract(browser, server.baseUrl, browserName);
          console.log(`[genealogy] ${browserName} spatial-atlas vertical slice (1440x1000, 390x844 light/dark, 844x390): PASS`);
        }
      } finally {
        await browser.close();
      }

      if (isolateWebKitFocus) {
        for (const viewport of VIEWPORTS) {
          const interactionPhases = await runFocusInteractionsInFreshBrowser(browserName, browserType, server.baseUrl, viewport);
          const result = results.find(item => item.browser === browserName &&
            item.viewport.width === viewport.width && item.viewport.height === viewport.height);
          assert.ok(result, `Missing core result for isolated ${browserName} ${viewportToken(viewport)}`);
          result.interactionPhases = interactionPhases;
        }
      }
    }
  } finally {
    await server.close();
  }

  const report = {
    schemaVersion: 1,
    conclusion: 'success',
    sha: process.env.SOURCE_SHA || '',
    route: '/rodosloviye/',
    expectedPersonNodes: EXPECTED_PERSON_NODES,
    expectedPersonNodesAuthority: 'data/genealogy/v2/publishable/persons.json via adaptPublishableGenealogy',
    browsers: browserNames,
    viewports: VIEWPORTS,
    hydrationFallbackResults,
    results,
    negativeWitnesses: MATRIX_WORKER ? [] : runNegativeWitnesses(),
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log('Genealogy browser contract: PASS');
}

main().catch((error) => {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const report = {
    schemaVersion: 1,
    conclusion: 'failure',
    sha: process.env.SOURCE_SHA || '',
    route: '/rodosloviye/',
    expectedPersonNodes: EXPECTED_PERSON_NODES,
    expectedPersonNodesAuthority: 'data/genealogy/v2/publishable/persons.json via adaptPublishableGenealogy',
    error: String(error?.stack || error),
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.error(error);
  // Surface the failure reason through an Actions annotation. Run logs and
  // artifacts live behind a blob host that is not reachable from every
  // environment, but annotations are readable over the API, so the exact
  // assertion that failed must travel in one.
  const reason = String(error?.message || error).split('\n').slice(0, 12).join(' | ');
  console.log(`::error title=Genealogy browser contract::${reason.replace(/[\r\n]/g, ' ').slice(0, 900)}`);
  process.exitCode = 1;
});
