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

function assertJacobFamilyAndFilteredNavigationContract() {
  const source = fs.readFileSync(GENEALOGY_TREE_SOURCE_PATH, 'utf8');
  assert.match(source, /persons\.filter\(person => person\.father === 'jacob' && person\.gender === 'm'\)/,
    'Jacob family membership must come from the publishable father relationship, not draft cluster counts');
  assert.match(source, /aria-controls="genealogy-jacob-sons"[\s\S]*Сыны Иакова · \{jacobSons\.length\}/,
    'Jacob family disclosure must expose its actual membership count');
  assert.match(source, /setNavigationNotice\(`Фильтр[\s\S]*setShowLineage\('all'\)[\s\S]*setPendingNavigationId\(personId\)/,
    'Navigation to a filtered-out family member must disclose filter reset and defer camera movement');
  assert.match(source, /if \(!node\) \{[\s\S]{0,400}setNavigationNotice\(`Фильтр/,
    'Search-driven navigation across an excluding filter must also disclose the automatic reset');
  assert.match(source, /if \(!pendingNavigationId \|\| !laidNodes\.some\(node => node\.id === pendingNavigationId\)\) return;[\s\S]*focusPerson\(pendingNavigationId/,
    'Deferred navigation must focus only after the target node is in the rendered layout');
  assert.match(source, /setNavigationNotice\(null\);[\s\S]*const active = persons\.find/,
    'An explicit lineage-filter change must clear the automatic-navigation notice');
  for (const token of ['.genealogy-family-cluster {', '.genealogy-family-cluster__groups {']) {
    const css = fs.readFileSync(GENEALOGY_TREE_CSS_PATH, 'utf8');
    assert.ok(css.includes(token), `Missing family disclosure styling: ${token}`);
  }
}

function assertOverviewAnchorsNeverCulled() {
  // L0 culling is greedy by priority. At deep zoom a compact card is far wider in
  // world units than anchor spacing, so a plain overlap test hid Noah/David in the
  // 844x390 overview. Anchors (priority 1) and the user's selection (priority 0)
  // must be exempt from collision culling for the whole priority band.
  const source = fs.readFileSync(path.join(ROOT, 'src', 'components', 'genealogy', 'semanticGraph.ts'), 'utf8');
  assert.match(source, /if \(priority\(node\) > 1 && level !== 2 &&/,
    'L0 anchor culling guard is missing: anchors and the active search target must never be hidden');
  assert.doesNotMatch(source, /if \(level !== 2 && occupied\.some/,
    'A bare overlap test hides story anchors at overview zoom');
  for (const anchor of ['adam', 'noah', 'abram', 'david', 'jesus']) {
    assert.ok(fs.readFileSync(path.join(ROOT, 'src', 'components', 'genealogy', 'theme.ts'), 'utf8')
      .includes(`'${anchor}'`), `Cosmic anchor ${anchor} disappeared from the anchor set`);
  }
}

function assertImmersiveWorkspaceScopingContract() {
  // The workspace-mode hide rule targets body's children (skip-link, mobile chrome,
  // <main>), which are rendered by other components and therefore never carry this
  // page's data-astro-cid marker. If the selector is left scoped, Astro appends
  // [data-astro-cid-…] to it, the rule never matches, and the editorial shell stays
  // visible as a second surface. Guard both the hide and the print revert.
  const routeSource = fs.readFileSync(GENEALOGY_ROUTE_SOURCE_PATH, 'utf8');
  assert.match(routeSource, /:global\(html\.genealogy-workspace-mode body > :not\(\.genealogy-workspace\)\)\s*\{\s*display: none !important;\s*\}/,
    'Workspace-mode shell hide must be :global (body children are rendered by other components)');
  assert.match(routeSource, /:global\(html\.genealogy-workspace-mode body > :not\(\.genealogy-workspace\)\)\s*\{\s*display: revert !important;\s*\}/,
    'Workspace-mode print revert must be :global for the same reason');
  assert.doesNotMatch(routeSource, /^\s*html\.genealogy-workspace-mode body > :not/m,
    'A scoped workspace-mode body-child selector silently fails to hide the editorial shell');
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

assertGospelContract();
assertGenealogyGeometryContract();
assertGenealogyFallbackThemeSourceContract();
assertJacobFamilyAndFilteredNavigationContract();
assertImmersiveWorkspaceScopingContract();
assertOverviewAnchorsNeverCulled();
const BROWSERS = { chromium, webkit, firefox };
// WebKit emits this delivery diagnostic from ReactFlow's internal observers
// during controlled viewport updates. Keep it visible in the report while
// failing on every other page exception.
const KNOWN_WEBKIT_RESIZE_DIAGNOSTIC = 'ResizeObserver loop completed with undelivered notifications.';
// CSS min-height/min-width is 44px; tolerate sub-pixel engine rounding.
const MIN_TOUCH_TARGET = 43.9;

// Environments without Playwright-managed browsers (restricted networks,
// sandboxes) may supply an external Chromium executable. The hook is inert
// unless both env vars are set; CI matrix behaviour is unchanged.
const CHROMIUM_EXECUTABLE_OVERRIDE = process.env.GENEALOGY_CHROMIUM_EXECUTABLE || '';
const EXTRA_LAUNCH_ARGS = String(process.env.GENEALOGY_LAUNCH_ARGS || '')
  .split(',').map(arg => arg.trim()).filter(Boolean);

function browserLaunchOptions(browserName) {
  const options = { headless: true };
  if (browserName === 'chromium' && CHROMIUM_EXECUTABLE_OVERRIDE) {
    options.executablePath = CHROMIUM_EXECUTABLE_OVERRIDE;
  }
  if (EXTRA_LAUNCH_ARGS.length) options.args = EXTRA_LAUNCH_ARGS;
  return options;
}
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
  // Ties on name are broken by scripture reference, so the Joseph of Luke 3:24
  // precedes the Joseph of Luke 3:26 — the order the genealogy itself reads in.
  assert.deepEqual(ambiguous.map(result => result.person.id), ['joseph_lk2', 'joseph_lk'],
    'Duplicate Joseph/Luke identities must remain deterministic and separately selectable');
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

    // A card counts as on-screen when enough of it is inside the canvas. The floor
    // used to be a fixed 4px^2 tuned on a 280px-tall canvas. On a short landscape
    // canvas (844x390) the same fully legible 144x44 label yields far less clipped
    // area, so the probe reported "no visible person cards" while the reader saw
    // them. Keep a small absolute floor and scale the rest with the canvas.
    const minVisibleArea = Math.max(0.5, canvasRect.width * canvasRect.height / 40000);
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

      // Measure the card the reader actually sees, not ReactFlow's stable
      // 172x112 world box: at deep overview zoom the compact card is a small
      // overlay centered inside it, and the box can be clipped by the canvas
      // while the label is still fully legible.
      const rect = (card ?? node).getBoundingClientRect();
      const left = Math.max(rect.left, canvasRect.left);
      const right = Math.min(rect.right, canvasRect.right);
      const top = Math.max(rect.top, canvasRect.top);
      const bottom = Math.min(rect.bottom, canvasRect.bottom);
      const area = Math.max(0, right - left) * Math.max(0, bottom - top);
      if (area > minVisibleArea) {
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
  // The primary action enters the dedicated workspace hash (#genealogy-workspace),
  // consistent with the route's workspaceHashes set and the hydration-fallback
  // witness above. #genealogy-tree is now an inner element of that workspace.
  assert.equal(await explore.getAttribute('href'), '#genealogy-workspace',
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
  const restored = await readTheme();
  assert.equal(restored.bg, light.bg, 'Theme round-trip did not restore genealogy light tokens');
}

async function assertFocusInteractions(page) {
  await page.getByRole('combobox', { name: 'Поиск по имени' }).fill('Исаак');
  await waitForViewportStable(page);
  await page.locator('.react-flow__node[data-id="isaac"]').click();
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  const details = page.locator('[data-genealogy-details]');
  const closeBox = await details.getByRole('button', { name: 'Закрыть панель' }).boundingBox();
  assert.ok(closeBox && closeBox.width >= MIN_TOUCH_TARGET && closeBox.height >= MIN_TOUCH_TARGET, 'Person close control is too small');
  assert.equal(await details.getByRole('button', { name: 'Закрыть панель' }).evaluate(node => document.activeElement === node), true,
    'Focus did not enter the person drawer');
  assert.equal(await details.evaluate(node => node.scrollWidth <= node.clientWidth), true, 'Person drawer overflows horizontally');
  await page.locator('[data-genealogy-app]').screenshot({ path: path.join(REPORT_DIR,
    `${page.context().browser().browserType().name()}-${page.viewportSize().width}x${page.viewportSize().height}-details.png`), animations: 'disabled' });

  const fatherNav = details.getByRole('button', { name: 'Открыть человека: Авраам — Отец' });
  const motherNav = details.getByRole('button', { name: 'Открыть человека: Сарра — Мать' });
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
  const backToIsaac = abrahamDetails.getByRole('button', { name: 'Открыть человека: Исаак — Сын' });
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
  await abrahamIsaacEdge.waitFor({ state: 'visible' });
  await abrahamIsaacEdge.click();
  const relationPanel = page.getByRole('complementary', { name: 'Основание связи: Авраам — Исаак' });
  await relationPanel.waitFor({ state: 'visible' });
  assert.equal(await relationPanel.getByRole('button', { name: 'Закрыть сведения о связи' })
    .evaluate(node => document.activeElement === node), true,
  'Focus did not enter the relationship inspector');
  const relationCloseBox = await relationPanel.getByRole('button', { name: 'Закрыть сведения о связи' }).boundingBox();
  assert.ok(relationCloseBox && relationCloseBox.width >= MIN_TOUCH_TARGET && relationCloseBox.height >= MIN_TOUCH_TARGET,
    'Relationship inspector close control is too small');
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
  await adamSethEdge.waitFor({ state: 'visible' });
  await adamSethEdge.click();
  const pendingPanel = page.getByRole('complementary', { name: 'Основание связи: Адам — Сиф' });
  await pendingPanel.waitFor({ state: 'visible' });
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


async function assertAtlasNavigation(page, viewport, screenshotPrefix) {
  const app = page.locator('[data-genealogy-app]');
  await app.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') === '0');
  await waitForAtlasChromeStable(page);
  const overview = await measurePersonViewport(page);
  assert.deepEqual([...overview.visibleIds].sort(), ['adam', 'noah', 'abram', 'david', 'jesus'].sort(), 'Initial L0 must show every story anchor');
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
  // A short landscape viewport is shorter than the embedded atlas, so the page
  // scrolls: reach the toolbar the way a reader does before asserting that no
  // site chrome covers it. Scrolling cannot uncover a control, so the hit-test
  // keeps its meaning.
  await app.locator('.genealogy-toolbar').scrollIntoViewIfNeeded();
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
  // Return to the map before asserting that every overview card is on screen.
  await app.locator('.genealogy-canvas').scrollIntoViewIfNeeded();
  await waitForAtlasChromeStable(page);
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

async function dismissPersonDrawer(page) {
  // Phases run on one page in sequence and several leave a person drawer open.
  // The mobile bottomsheet overlaps the toolbar, so the next phase must start from
  // a clean surface — closing it the way a reader does, not by forcing state.
  if (!await page.locator('[data-genealogy-details]').count()) return;
  await page.getByRole('button', { name: 'Закрыть панель', exact: true }).first().click();
  await page.waitForFunction(() => !document.querySelector('[data-genealogy-details]'));
}

async function assertExplicitResetContract(page, browserName, viewport) {
  // The first vertical ends with "back / reset / deep links". Focus reset and the
  // overview button are the two explicit escape hatches a reader has after drilling
  // into a person, and neither was covered by a browser assertion.
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  const app = page.locator('[data-genealogy-app]');
  await app.scrollIntoViewIfNeeded();
  // Earlier phases may leave a person drawer open; it overlays the graph.
  const closeDrawer = page.getByRole('button', { name: 'Закрыть панель', exact: true });
  if (await page.locator('[data-genealogy-details]').count()) await closeDrawer.first().click();
  await page.waitForFunction(() => !document.querySelector('[data-genealogy-details]'));

  // Reach a branch-level person the way a reader does: search brings the branch
  // into view and raises the detail level, after which cards are clickable.
  const personSearch = page.getByRole('combobox', { name: 'Поиск по имени' });
  await personSearch.fill('Исаак');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'isaac');
  await waitForViewportStable(page);
  await page.locator('.react-flow__node[data-id="isaac"]').click();
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  const resetFocus = page.locator('[data-genealogy-focus-count]');
  await resetFocus.waitFor({ state: 'visible' });
  const focusLabel = (await resetFocus.textContent()).trim();
  assert.match(focusLabel, /^Фокус: \d+ из \d+ · Сбросить$/, `${label}: focus reset control lost its count or label: "${focusLabel}"`);
  const focusBox = await resetFocus.boundingBox();
  assert.ok(focusBox && focusBox.height >= MIN_TOUCH_TARGET * 0.9, `${label}: focus reset control is too small`);
  await resetFocus.click();
  assert.equal(await page.locator('[data-genealogy-focus-count]').count(), 0,
    `${label}: focus reset left the focus counter behind`);
  assert.equal(await page.locator('[data-genealogy-details]').count(), 0,
    `${label}: focus reset left person details open`);
  assert.equal(await app.getAttribute('data-genealogy-active-person'), null,
    `${label}: focus reset left a stale active person`);

  // Now return to the overview through the explicit control. Focusing a person
  // raises the detail level above 0, which is the pre-condition the control removes.
  await personSearch.fill('Исаак');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'isaac');
  await waitForViewportStable(page);
  await page.locator('.react-flow__node[data-id="isaac"]').click();
  await page.getByRole('complementary', { name: 'Детали: Исаак' }).waitFor({ state: 'visible' });
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') !== '0');
  const overview = page.locator('[data-genealogy-overview]');
  await overview.waitFor({ state: 'visible' });
  const overviewBox = await overview.boundingBox();
  assert.ok(overviewBox && overviewBox.width >= MIN_TOUCH_TARGET * 0.9 && overviewBox.height >= MIN_TOUCH_TARGET * 0.9,
    `${label}: overview control is smaller than the touch target`);
  if (viewport.width <= 430) await overview.tap();
  else await overview.click();
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-level') === '0');
  await waitForViewportStable(page);
  const restored = await measurePersonViewport(page);
  assert.deepEqual([...restored.visibleIds].sort(), ['adam', 'noah', 'abram', 'david', 'jesus'].sort(),
    `${label}: overview control did not restore the full anchor overview`);
  assert.equal(await page.locator('[data-genealogy-details]').count(), 0,
    `${label}: overview reset left a person panel open`);
}

async function assertJacobFamilyDisclosureInBrowser(page, browserName, viewport, baseUrl) {
  // W37 acceptance in a real browser: the disclosure must be built from publishable
  // father relations (not draft cluster counts), navigation out of it must reset an
  // excluding lineage filter with an explicit notice, and Escape must close it.
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  await page.goto(`${baseUrl}/rodosloviye/`, { waitUntil: 'networkidle' });
  await page.locator('[data-genealogy-app]').waitFor({ state: 'attached' });
  const app = page.locator('[data-genealogy-app]');
  // Previous phases may leave a person drawer open; it overlays the toolbar.
  await dismissPersonDrawer(page);
  const opener = page.getByRole('button', { name: /Сыны Иакова/ });
  const panel = page.locator('#genealogy-jacob-sons');
  const openerLabel = (await opener.textContent()).trim();
  assert.match(openerLabel, /·\s*12\b/, `${label}: Jacob disclosure must expose the real 12 sons, got "${openerLabel}"`);
  assert.equal(await panel.count(), 0, `${label}: Jacob disclosure must start collapsed`);
  const ensureOpen = async () => {
    if (await opener.getAttribute('aria-expanded') !== 'true') await opener.click();
    await panel.waitFor({ state: 'visible' });
  };
  await ensureOpen();
  assert.equal(await opener.getAttribute('aria-expanded'), 'true', `${label}: opener did not expose aria-expanded=true`);
  const sonIds = await panel.locator('[data-genealogy-cluster-person]')
    .evaluateAll(nodes => nodes.map(node => node.getAttribute('data-genealogy-cluster-person')));
  assert.equal(sonIds.length, 12, `${label}: disclosure rendered ${sonIds.length} sons, expected 12`);
  for (const expected of ['judah', 'levi', 'benjamin', 'joseph']) {
    assert.ok(sonIds.includes(expected), `${label}: disclosure is missing son ${expected}`);
  }
  const groupSum = await panel.locator('section').evaluateAll(sections => sections.reduce((sum, section) => {
    const match = /\d+\s*$/.exec((section.querySelector('h4')?.textContent ?? '').trim());
    return sum + (match ? Number(match[0]) : Number.NaN);
  }, 0));
  assert.equal(groupSum, 12, `${label}: mother groups sum to ${groupSum}, not the 12 published sons`);
  for (const control of await panel.getByRole('button').all()) {
    const box = await control.boundingBox();
    assert.ok(!box || box.height >= MIN_TOUCH_TARGET * 0.9,
      `${label}: family disclosure control is smaller than the touch target: ${await control.textContent()}`);
  }
  await panel.getByRole('button', { name: 'Свернуть семью Иакова' }).click();
  await page.waitForFunction(() => !document.getElementById('genealogy-jacob-sons'));

  // Escape must close the disclosure even though focus stays on the toolbar opener.
  await dismissPersonDrawer(page);
  await ensureOpen();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('genealogy-jacob-sons'));
  assert.equal(await opener.evaluate(node => document.activeElement === node), true,
    `${label}: Escape did not restore focus to the family disclosure opener`);

  // Navigating to a non-messianic son from the disclosure must reset the filter and say so.
  await page.locator('.genealogy-filter-tools button', { hasText: 'Мессианская' }).first().click();
  await page.waitForTimeout(250);
  await dismissPersonDrawer(page);
  await ensureOpen();
  await panel.locator('[data-genealogy-cluster-person="levi"]').click();
  await page.getByRole('complementary', { name: 'Детали: Левий' }).waitFor({ state: 'visible' });
  await waitForViewportStable(page);
  assert.equal(await app.getAttribute('data-genealogy-active-person'), 'levi',
    `${label}: navigation from the family disclosure did not activate Levi`);
  const notice = page.locator('[role="status"]').filter({ hasText: 'снят' }).first();
  await notice.waitFor({ state: 'visible' });
  assert.match(await notice.textContent(), /Мессианская[\s\S]*Левий/,
    `${label}: automatic filter reset was not disclosed with filter and person names`);
  assert.equal(await page.locator('.genealogy-filter-tools button', { hasText: 'Все' }).first().getAttribute('aria-pressed'), 'true',
    `${label}: excluding lineage filter was not reset`);
  const visibleIds = await page.evaluate(() => [...document.querySelectorAll('.react-flow__node')]
    .filter(node => node.querySelector('.genealogy-node') && getComputedStyle(node).display !== 'none')
    .map(node => node.getAttribute('data-id')));
  assert.ok(visibleIds.includes('levi'), `${label}: Levi was not brought into view after the reset`);

  // The Levi drawer covers the toolbar filters.
  await dismissPersonDrawer(page);
  await page.locator('.genealogy-filter-tools button', { hasText: 'Прочие' }).first().click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[role="status"]').filter({ hasText: 'снят' }).count(), 0,
    `${label}: an explicit lineage change left the automatic-reset notice behind`);
}

async function assertPendingSpouseDisclosure(page, browserName, viewport) {
  // Rahab-Salmon is materialized by reciprocal authority before any relation-level
  // review. Both surfaces that show the pair must say so: the family group used to
  // present it as an ordinary marriage while only the relations section carried the
  // pending caveat.
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  const app = page.locator('[data-genealogy-app]');
  await app.scrollIntoViewIfNeeded();
  await dismissPersonDrawer(page);

  const search = page.getByRole('combobox', { name: 'Поиск по имени' });
  await search.fill('Салмон');
  await page.waitForFunction(() =>
    document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'salmon');
  await waitForViewportStable(page);
  await page.locator('.react-flow__node[data-id="salmon"]').click();
  const details = page.getByRole('complementary', { name: 'Детали: Салмон' });
  await details.waitFor({ state: 'visible' });

  // Surface 1 — the family group.
  const family = await details.locator('.genealogy-family-person').evaluateAll(buttons =>
    buttons.map(button => ({ text: button.textContent ?? '', label: button.getAttribute('aria-label') ?? '' })));
  const rahabSpouse = family.find(entry => entry.text.includes('Раав'));
  assert.ok(rahabSpouse, `${label}: Salmon's family group lost Rahab as a spouse`);
  assert.match(rahabSpouse.text, /ссылки проверяются/,
    `${label}: Salmon's family group presents an unreviewed marriage as ordinary: "${rahabSpouse.text}"`);
  assert.match(rahabSpouse.label, /ссылки проверяются/,
    `${label}: the pending caveat is missing from the spouse control's accessible name`);

  // Surface 2 — the relations section keeps the same caveat.
  const relationsSection = details.locator('.genealogy-person-relations');
  assert.match(await relationsSection.textContent(), /ссылки проверяются/,
    `${label}: the relations section dropped the pending caveat`);

  // Reviewed co-parent links to Boaz must survive the reciprocal-spouse materialization.
  await details.getByRole('button', { name: /Открыть человека: Вооз/ }).click();
  const boazDetails = page.getByRole('complementary', { name: 'Детали: Вооз' });
  await boazDetails.waitFor({ state: 'visible' });
  const boazFamily = await boazDetails.locator('.genealogy-family-person').evaluateAll(buttons =>
    buttons.map(button => button.textContent ?? ''));
  assert.ok(boazFamily.some(text => text.includes('Салмон')),
    `${label}: Boaz lost his father Salmon: ${JSON.stringify(boazFamily)}`);
  assert.ok(boazFamily.some(text => text.includes('Раав')),
    `${label}: Boaz lost his mother Rahab: ${JSON.stringify(boazFamily)}`);
  await dismissPersonDrawer(page);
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

  // One round-trip between this probe and the press is the tightest guarantee
  // available without synthesising the event (a synthetic click would not
  // exercise real hit-testing).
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

async function assertSingleGestureEdgePress(page, browserName, viewport) {
  // Negative witness for #2447 comment 7464860755: the FIRST verified user
  // gesture must open the inspector. An already-open panel, a later gesture,
  // or a retry that lands after a miss must never satisfy this check.
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  const search = page.getByRole('combobox', { name: 'Поиск по имени' });

  // Reviewed relation: one gesture opens the inspector with reviewed evidence.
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

  // Pending relation: the same single gesture must show pending, never reviewed.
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

async function assertImmersiveWorkspace(page, browserName, viewport, baseUrl) {
  const label = `${browserName} ${viewport.width}x${viewport.height}`;
  await page.goto(`${baseUrl}/rodosloviye/`, { waitUntil: 'networkidle' });
  await page.locator('[data-genealogy-app]').waitFor({ state: 'attached' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const app = page.locator('[data-genealogy-app]');
  await app.waitFor({ state: 'attached' });
  await dismissPersonDrawer(page);
  const search = page.getByRole('combobox', { name: 'Поиск по имени' });
  await search.fill('Исаак');
  await page.waitForFunction(() => document.querySelector('[data-genealogy-app]')?.getAttribute('data-genealogy-search-person') === 'isaac');
  await waitForViewportStable(page);
  const readZoom = () => page.locator('.react-flow__viewport').evaluate(node => {
    const transform = getComputedStyle(node).transform;
    const matrix = /^matrix\(([^,]+)/.exec(transform);
    return matrix ? Number(matrix[1]) : 1;
  });
  const zoomBefore = await readZoom();
  const nodeCount = await page.locator('.react-flow__node .genealogy-node').count();

  await page.getByRole('link', { name: 'Исследовать атлас', exact: true }).click();
  await page.waitForFunction(() => location.hash === '#genealogy-workspace' &&
    document.documentElement.classList.contains('genealogy-workspace-mode'));
  const workspace = page.locator('#genealogy-workspace');
  const workspaceBox = await workspace.boundingBox();
  assert.equal(await workspace.evaluate(node => document.activeElement === node), true,
    `${label}: entry did not move keyboard focus into the workspace region`);
  const back = page.getByRole('link', { name: 'Вернуться к описанию раздела' });
  const backBox = await back.boundingBox();
  assert.ok(workspaceBox && Math.abs(workspaceBox.width - viewport.width) <= 1 &&
    Math.abs(workspaceBox.height - viewport.height) <= 1,
  `${label}: immersive workspace does not match viewport bounds: ${JSON.stringify(workspaceBox)}`);
  assert.ok(backBox && backBox.width >= MIN_TOUCH_TARGET && backBox.height >= MIN_TOUCH_TARGET &&
    backBox.x >= 0 && backBox.y >= 0 && backBox.x + backBox.width <= viewport.width + 1 &&
    backBox.y + backBox.height <= viewport.height + 1,
  `${label}: stable workspace exit is not reachable in the viewport: ${JSON.stringify(backBox)}`);
  assert.equal(await page.locator('.genealogy-department').evaluate(node => getComputedStyle(node).display), 'none',
    `${label}: editorial shell remains exposed as a second workspace surface`);
  assert.equal(await page.locator('.react-flow__node .genealogy-node').count(), nodeCount,
    `${label}: entering workspace remounted or dropped the graph nodes`);
  await waitForViewportStable(page);
  const zoomAfter = await readZoom();
  assert.ok(Math.abs(zoomAfter - zoomBefore) < 0.001,
    `${label}: workspace resize changed the focused-camera zoom ${zoomBefore} → ${zoomAfter}`);

  await back.click();
  await page.waitForFunction(() => location.hash === '#genealogy-methodology' &&
    !document.documentElement.classList.contains('genealogy-workspace-mode'));
  assert.equal(await page.locator('.genealogy-department').evaluate(node => getComputedStyle(node).display), 'block',
    `${label}: return path did not restore the editorial shell`);
  assert.equal(await page.locator('#genealogy-methodology').evaluate(node => document.activeElement === node), true,
    `${label}: return did not move keyboard focus back to the editorial destination`);

  await page.getByRole('link', { name: 'К сравнению', exact: true }).click();
  await page.waitForFunction(() => location.hash === '#genealogy-comparison' &&
    document.documentElement.classList.contains('genealogy-workspace-mode'));
  const dialog = page.locator('dialog.genealogy-split-dialog[open]');
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('button', { name: 'Закрыть сравнение' }).click();
  await page.waitForFunction(() => location.hash === '#genealogy-workspace' &&
    !document.querySelector('dialog.genealogy-split-dialog[open]'));

  await page.locator('.genealogy-primary-tools').getByTitle('Сравнить Мф/Лк').click();
  await page.waitForFunction(() => location.hash === '#genealogy-comparison');
  await dialog.waitFor({ state: 'visible' });
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#genealogy-workspace' &&
    !document.querySelector('dialog.genealogy-split-dialog[open]'));
  await page.goForward();
  await page.waitForFunction(() => location.hash === '#genealogy-comparison');
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('button', { name: 'Закрыть сравнение' }).click();
  await page.waitForFunction(() => location.hash === '#genealogy-workspace' &&
    !document.querySelector('dialog.genealogy-split-dialog[open]'));

  await page.goto(`${baseUrl}/rodosloviye/#genealogy-comparison`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.classList.contains('genealogy-workspace-mode'));
  await page.locator('dialog.genealogy-split-dialog[open]').waitFor({ state: 'visible' });
  await page.locator('dialog.genealogy-split-dialog[open]').getByRole('button', { name: 'Закрыть сравнение' }).click();
  await page.waitForFunction(() => location.hash === '#genealogy-workspace' &&
    !document.querySelector('dialog.genealogy-split-dialog[open]'));

  await page.setViewportSize({ width: 844, height: 390 });
  await waitForViewportStable(page);
  const landscapeWorkspaceBox = await workspace.boundingBox();
  const landscapeBackBox = await back.boundingBox();
  assert.ok(landscapeWorkspaceBox && Math.abs(landscapeWorkspaceBox.width - 844) <= 1 &&
    Math.abs(landscapeWorkspaceBox.height - 390) <= 1,
  `${label}: short-landscape workspace is not viewport-sized: ${JSON.stringify(landscapeWorkspaceBox)}`);
  assert.ok(landscapeBackBox && landscapeBackBox.width >= MIN_TOUCH_TARGET &&
    landscapeBackBox.height >= MIN_TOUCH_TARGET && landscapeBackBox.y >= 0 &&
    landscapeBackBox.y + landscapeBackBox.height <= 391,
  `${label}: short-landscape exit is clipped: ${JSON.stringify(landscapeBackBox)}`);
  return { workspaceBox, backBox, landscapeWorkspaceBox, landscapeBackBox, nodeCount,
    compareHashCloseAndHistory: 'PASS', directComparisonDeepLink: 'PASS' };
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

    await page.getByRole('link', { name: 'Исследовать атлас', exact: true }).click();
    await page.waitForFunction(() => location.hash === '#genealogy-workspace' &&
      document.documentElement.classList.contains('genealogy-workspace-mode'));
    const workspaceBack = page.getByRole('link', { name: 'Вернуться к описанию раздела' });
    const workspaceBackBox = await workspaceBack.boundingBox();
    assert.ok(workspaceBackBox && workspaceBackBox.width >= MIN_TOUCH_TARGET &&
      workspaceBackBox.height >= MIN_TOUCH_TARGET && workspaceBackBox.y + workspaceBackBox.height <= viewport.height + 1,
    `${browserName}: no-hydration workspace exit is unreachable: ${JSON.stringify(workspaceBackBox)}`);
    await workspaceBack.click();
    await page.waitForFunction(() => location.hash === '#genealogy-methodology' &&
      !document.documentElement.classList.contains('genealogy-workspace-mode'));
    await fallback.waitFor({ state: 'visible' });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole('link', { name: 'Исследовать атлас', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('genealogy-workspace-mode'));
    const landscapeBackBox = await page.getByRole('link', { name: 'Вернуться к описанию раздела' }).boundingBox();
    assert.ok(landscapeBackBox && landscapeBackBox.width >= MIN_TOUCH_TARGET &&
      landscapeBackBox.height >= MIN_TOUCH_TARGET && landscapeBackBox.y >= 0 &&
      landscapeBackBox.y + landscapeBackBox.height <= 391,
    `${browserName}: no-hydration short-landscape exit is unreachable: ${JSON.stringify(landscapeBackBox)}`);
    await page.getByRole('link', { name: 'Вернуться к описанию раздела' }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('genealogy-workspace-mode'));
    await fallback.waitFor({ state: 'visible' });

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
  const browser = await browserType.launch(browserLaunchOptions(browserName));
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
    const response = await page.goto(`${baseUrl}/rodosloviye/`, { waitUntil: 'networkidle' });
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
    }
    phase = 'explicit-reset';
    await assertExplicitResetContract(page, browserName, viewport);
    phase = 'pending-spouse-disclosure';
    await assertPendingSpouseDisclosure(page, browserName, viewport);
    phase = 'single-gesture-edge-press';
    await assertSingleGestureEdgePress(page, browserName, viewport);
    phase = 'jacob-family-disclosure';
    await assertJacobFamilyDisclosureInBrowser(page, browserName, viewport, baseUrl);
    phase = 'immersive-workspace';
    const immersiveWorkspace = await assertImmersiveWorkspace(page, browserName, viewport, baseUrl);
    phase = 'final';
    const browserDiagnostics = pageErrors.filter(error => browserName === 'webkit' && error.includes(KNOWN_WEBKIT_RESIZE_DIAGNOSTIC));
    const actionablePageErrors = pageErrors.filter(error => !browserDiagnostics.includes(error));
    assert.deepEqual(actionablePageErrors, [], `${browserName} ${viewport.width}x${viewport.height}: uncaught page errors`);

    return { browser: browserName, viewport, touch, mobileEmulation: touch && browserName !== 'firefox',
      reducedMotion: process.env.GENEALOGY_REDUCED_MOTION === '1', initial, afterFit, afterSearch, immersiveWorkspace, pageErrors, browserDiagnostics };
  } finally {
    await context.close();
  }
}

async function main() {
  const { assertGenealogyFocusContract } = await import('./genealogy-focus-contract.mjs');
  assertGenealogyFocusContract();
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
        continue;
      }

      if (!SKIP_HYDRATION_FALLBACK) {
        const fallbackBrowser = await browserType.launch(browserLaunchOptions(browserName));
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
      const browser = await browserType.launch(browserLaunchOptions(browserName));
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
  process.exitCode = 1;
});
