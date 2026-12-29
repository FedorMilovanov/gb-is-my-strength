#!/usr/bin/env node
/**
 * Runtime placement contract for every route with place markers.
 *
 * Truth model. This contract proves one property: the canonical
 * karty/<slug>/route.json places are rendered by the shared map engine as SVG
 * markers at exactly those coordinates, in a real browser. To that end every
 * route is mounted as a fixture in the shared engine on the /karty/ishod/
 * host page (the same shell its own lane uses).
 *
 * Native map pages are deliberately NOT mounted here, because they do not
 * render the canonical route verbatim:
 *   - /karty/avraam/ boots a re-projected stamped payload
 *     (karty/avraam/atlas-w13/route-*.json), whose marker coordinates differ
 *     from karty/avraam/route.json by design;
 *   - /karty/ishod/ applies the Pihahiroth uncertainty authority in-page and
 *     suppresses that single point by design, rendering corridors instead.
 * Asserting the canonical source against those pages compares against the
 * wrong truth. Their boot behavior is covered by their own lanes
 * (avraam-static-projection-witness, ishod-basemap-browser-test,
 * route-registry-validators). This contract stays focused on source -> engine
 * -> rendered marker fidelity, with negative controls.
 *
 * Run after a production-like build (including legacy copy):
 *   GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node scripts/atlas-placement-browser-contract.mjs
 * Checks route -> actual SVG marker coordinates, not label positions or visual QA.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const ROUTES = readdirSync(path.join(ROOT, 'karty'))
  .filter((slug) => !slug.startsWith('_') && existsSync(path.join(ROOT, 'karty', slug, 'route.json')))
  .sort();
assert.ok(ROUTES.length > 0, 'route inventory is incomplete');
assert.ok(ROUTES.includes('ishod'), 'fixture host page /karty/ishod/ is missing from the route inventory');
const VIEWPORTS = [{ width: 390, height: 844 }, { width: 1280, height: 900 }];
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

// Stale build data must not masquerade as proof about this checkout.
for (const rel of ['karty/_engine/map-engine.js', ...ROUTES.map((slug) => `karty/${slug}/route.json`)]) {
  assert.deepEqual(await readFile(path.join(DIST, rel)), await readFile(path.join(ROOT, rel)), `dist differs from source: ${rel}`);
}

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(DIST, `.${pathname}`);
    if (file !== DIST && !file.startsWith(`${DIST}${path.sep}`)) throw new Error('outside dist');
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  const executablePath = process.env.GB_PLAYWRIGHT_CHROMIUM;
  if (executablePath) assert.ok(existsSync(executablePath), `browser missing: ${executablePath}`);
  browser = await chromium.launch(executablePath ? { executablePath, headless: true } : { headless: true });
  let verified = 0;
  for (const slug of ROUTES) {
    const route = JSON.parse(await readFile(path.join(ROOT, 'karty', slug, 'route.json'), 'utf8'));
    const expected = route.places.map(({ id, x, y }) => ({ id, x, y }));
    assert.ok(expected.length > 0, `${slug}: empty fixture`);
    assert.equal(new Set(expected.map((p) => p.id)).size, expected.length, `${slug}: duplicate ids`);
    assert.ok(expected.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), `${slug}: nonnumeric coordinates`);
    for (const viewport of VIEWPORTS) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(String(error)));
      try {
        // Every route is fixture-mounted on the shared ishod host page; see header for why native pages are not used.
        const response = await page.goto(`${base}/karty/ishod/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        assert.equal(response?.status(), 200, `${slug}: host page HTTP status`);
        await page.waitForSelector('#stage[data-map-state="ready"]', { timeout: 20000 });
        await page.evaluate(async (routeSlug) => {
          const response = await fetch(`/karty/${routeSlug}/route.json`, { cache: 'no-store' });
          if (!response.ok) throw new Error(`${routeSlug}: fixture HTTP ${response.status}`);
          const route = await response.json();
          const stage = document.querySelector('#stage');
          stage.replaceChildren();
          window.__placementFixture = window.MapEngine.createMap(stage, route, { backUrl: '/karty/' });
        }, slug);
        await page.waitForFunction((n) => document.querySelectorAll('#stage [data-screen-anchor="place"]').length === n, expected.length);
        const inspect = () => page.evaluate((places) => {
          const markers = [...document.querySelectorAll('#stage [data-screen-anchor="place"]')];
          const svg = document.querySelector('#stage .me-canvas svg');
          const rootMatrix = svg?.getScreenCTM();
          const errors = [];
          if (!rootMatrix) errors.push('missing SVG screen transform');
          if (markers.length !== places.length) errors.push(`marker count ${markers.length} != ${places.length}`);
          for (const p of places) {
            const found = markers.filter((g) => g.getAttribute('data-place-id') === p.id);
            if (found.length !== 1) { errors.push(`${p.id}: marker count ${found.length}`); continue; }
            const g = found[0];
            const x = g.getAttribute('data-map-x');
            const y = g.getAttribute('data-map-y');
            const m = g.transform.baseVal.consolidate()?.matrix;
            if (x === null || y === null || x.trim() === '' || y.trim() === '' || Number(x) !== p.x || Number(y) !== p.y ||
                !m || !Number.isFinite(m.e) || !Number.isFinite(m.f) || Math.abs(m.e - p.x) > 1e-4 || Math.abs(m.f - p.y) > 1e-4 || !(m.a > 0)) {
              errors.push(`${p.id}: expected ${p.x},${p.y}; attrs ${g.getAttribute('data-map-x')},${g.getAttribute('data-map-y')}; matrix ${m?.e},${m?.f}`);
            }
            const screenMatrix = g.getScreenCTM();
            if (!rootMatrix || !screenMatrix) { errors.push(`${p.id}: missing screen transform`); continue; }
            const expectedScreen = new DOMPoint(p.x, p.y).matrixTransform(rootMatrix);
            const markerScreen = new DOMPoint(0, 0).matrixTransform(screenMatrix);
            if (![expectedScreen.x, expectedScreen.y, markerScreen.x, markerScreen.y].every(Number.isFinite) ||
                Math.abs(expectedScreen.x - markerScreen.x) > 0.02 || Math.abs(expectedScreen.y - markerScreen.y) > 0.02) {
              errors.push(`${p.id}: screen drift ${markerScreen.x - expectedScreen.x},${markerScreen.y - expectedScreen.y}`);
            }
          }
          return errors;
        }, expected);
        assert.deepEqual(await inspect(), [], `${slug}/${viewport.width}: initial placement`);
        const first = expected[0];
        await page.evaluate((id) => {
          const g = document.querySelector(`#stage [data-screen-anchor="place"][data-place-id="${CSS.escape(id)}"]`);
          g.setAttribute('data-map-x', String(Number(g.getAttribute('data-map-x')) + 1));
        }, first.id);
        assert.ok((await inspect()).some((error) => error.startsWith(`${first.id}:`)), `${slug}: negative control did not detect coordinate drift`);
        await page.evaluate(({ id, x }) => document.querySelector(`#stage [data-screen-anchor="place"][data-place-id="${CSS.escape(id)}"]`).setAttribute('data-map-x', String(x)), first);
        assert.deepEqual(await inspect(), [], `${slug}: attribute-negative-control restoration`);
        const originalTransform = await page.evaluate((id) => {
          const g = document.querySelector(`#stage [data-screen-anchor="place"][data-place-id="${CSS.escape(id)}"]`);
          const original = g.getAttribute('transform');
          const m = g.transform.baseVal.consolidate().matrix;
          g.setAttribute('transform', `matrix(${m.a},${m.b},${m.c},${m.d},${m.e + 1},${m.f})`);
          return original;
        }, first.id);
        assert.ok((await inspect()).some((error) => error.startsWith(`${first.id}:`)), `${slug}: negative control did not detect rendered displacement`);
        await page.evaluate(({ id, transform }) => document.querySelector(`#stage [data-screen-anchor="place"][data-place-id="${CSS.escape(id)}"]`).setAttribute('transform', transform), { id: first.id, transform: originalTransform });
        assert.deepEqual(await inspect(), [], `${slug}: matrix-negative-control restoration`);
        const layerTransform = await page.evaluate(() => {
          const layer = document.querySelector('#stage #me-markers');
          const original = layer.getAttribute('transform');
          layer.setAttribute('transform', 'translate(10,0)');
          return original;
        });
        assert.ok((await inspect()).some((error) => error.includes('screen drift')), `${slug}: negative control did not detect displaced marker layer`);
        await page.evaluate((original) => {
          const layer = document.querySelector('#stage #me-markers');
          if (original === null) layer.removeAttribute('transform');
          else layer.setAttribute('transform', original);
        }, layerTransform);
        assert.deepEqual(await inspect(), [], `${slug}: layer-negative-control restoration`);
        const initialView = await page.locator('#stage .me-canvas svg').getAttribute('viewBox');
        await page.locator('#stage .me-zoom-btn[data-zoom="in"]').evaluate((button) => button.click());
        await page.waitForFunction((before) => document.querySelector('#stage .me-canvas svg')?.getAttribute('viewBox') !== before, initialView);
        assert.deepEqual(await inspect(), [], `${slug}/${viewport.width}: placement after zoom`);
        assert.deepEqual(pageErrors, [], `${slug}/${viewport.width}: uncaught browser errors`);
        verified += expected.length;
        console.log(`PASS ${slug} ${viewport.width}x${viewport.height} [shared-engine fixture]: ${expected.length} markers before/after zoom; negative controls detected`);
      } finally {
        await page.close();
      }
    }
  }
  console.log(`PASS runtime placement: ${verified} marker/viewport cases; browser ${browser.version()}`);
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
