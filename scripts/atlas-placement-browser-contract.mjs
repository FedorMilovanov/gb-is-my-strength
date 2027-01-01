#!/usr/bin/env node
/**
 * Runtime placement contract for every route with place markers.
 *
 * Truth model. This contract proves one property: the canonical
 * karty/<slug>/route.json places are rendered by the shared map engine as SVG
 * markers at exactly those coordinates or, for explicitly linked regional
 * dossiers, by the authored outline without a second point. Every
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
import { regionLinks } from './lib/regions-grammar.js';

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

// Page-side marker inspection plus the atomic negative controls. Serialised into the page by
// page.evaluate, so it must stay self-contained (no outer-scope references). Modes:
//   read          — inspect only (same assertions the positive checks use);
//   mutate-attr   — data-map-x +1, inspect, restore attribute, all in one task;
//   mutate-matrix — transform replaced with consolidated matrix at x+1, inspect, restore;
//   mutate-layer  — #me-markers transform translated by 10px, inspect, restore.
// The mutation, the read-back and the restore are one synchronous task so no engine render can
// slip in between (the engine rewrites marker transforms from its own model every frame).
function stageMarkerAssertion({ places, mode, id }) {
  const inspect = () => {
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
  };
  if (mode === 'read') return inspect();
  if (mode === 'mutate-attr' || mode === 'mutate-matrix') {
    const g = document.querySelector(`#stage [data-screen-anchor="place"][data-place-id="${CSS.escape(id)}"]`);
    if (mode === 'mutate-attr') {
      const original = g.getAttribute('data-map-x');
      g.setAttribute('data-map-x', String(Number(original) + 1));
      const errors = inspect();
      g.setAttribute('data-map-x', original);
      return errors;
    }
    const original = g.getAttribute('transform');
    const m = g.transform.baseVal.consolidate().matrix;
    g.setAttribute('transform', `matrix(${m.a},${m.b},${m.c},${m.d},${m.e + 1},${m.f})`);
    const errors = inspect();
    g.setAttribute('transform', original);
    return errors;
  }
  if (mode === 'mutate-layer') {
    const layer = document.querySelector('#stage #me-markers');
    const original = layer.getAttribute('transform');
    layer.setAttribute('transform', 'translate(10,0)');
    const errors = inspect();
    if (original === null) layer.removeAttribute('transform');
    else layer.setAttribute('transform', original);
    return errors;
  }
  throw new Error(`unknown stageMarkerAssertion mode: ${mode}`);
}

// Audit the data-to-SVG link independently of MapEngine's projection.
// Compare both authored path data and screen transforms before and after zoom.
function regionAssertion({ outlines, corrupt = false }) {
  const svg = document.querySelector('#stage .me-canvas svg');
  const controls = [...svg.querySelectorAll('.region[data-rid][data-place-id]')];
  const errors = [];
  if (controls.length !== outlines.length) errors.push('regional control count');
  for (const { id, dossierId, d } of outlines) {
    const matches = controls.filter(el => el.dataset.rid === id && el.dataset.placeId === dossierId);
    if (matches.length !== 1) { errors.push(id + ': missing or duplicate region'); continue; }
    const fill = matches[0].querySelector('.region-fill');
    if (!fill) { errors.push(id + ': missing fill'); continue; }
    const original = fill.getAttribute('d');
    const mutate = corrupt && id === outlines[0].id;
    try {
      if (mutate) fill.setAttribute('d', 'M0 0L1 1Z');
      if (fill.getAttribute('d') !== d) errors.push(id + ': changed outline');
      const root = svg.getScreenCTM(), actual = fill.getScreenCTM();
      if (!root || !actual || ['a','b','c','d','e','f'].some(k => Math.abs(root[k] - actual[k]) > 1e-4))
        errors.push(id + ': displaced outline');
    } finally {
      if (mutate) fill.setAttribute('d', original);
    }
  }
  return errors;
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
  let verified = 0, areas = 0;
  for (const slug of ROUTES) {
    const route = JSON.parse(await readFile(path.join(ROOT, 'karty', slug, 'route.json'), 'utf8'));
    const links = regionLinks(route);
    const outlines = (route.regions || []).filter(r => links.has(r.id))
      .map(({ id, dossierId, d }) => ({ id, dossierId, d }));
    const regionalIds = new Set(outlines.map(r => r.dossierId));
    const expected = route.places.filter(p => !regionalIds.has(p.id)).map(({ id, x, y }) => ({ id, x, y }));
    assert.ok(expected.length || outlines.length, `${slug}: empty fixture`);
    assert.equal(new Set(route.places.map(p => p.id)).size, route.places.length, `${slug}: duplicate ids`);
    assert.equal(expected.length + outlines.length, route.places.length, `${slug}: incomplete placement coverage`);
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
        const inspect = () => page.evaluate(stageMarkerAssertion, { places: expected, mode: 'read' });
        assert.deepEqual(await inspect(), [], `${slug}/${viewport.width}: initial placement`);
        const checkRegions = (corrupt = false) => page.evaluate(regionAssertion, { outlines, corrupt });
        assert.deepEqual(await checkRegions(), [], `${slug}: initial regions`);
        if (outlines.length) {
          assert.deepEqual(await checkRegions(true), [outlines[0].id + ': changed outline']);
          assert.deepEqual(await checkRegions(), [], `${slug}: region restoration`);
        }
        if (expected.length) {
          const first = expected[0];
          // Negative controls mutate, inspect and restore inside ONE evaluate. The shared map
          // engine re-derives marker transforms from its model between frames, so a mutation
          // observed across two evaluate calls is silently reverted and the control turns into a
          // race. A single synchronous task cannot be pre-empted by rAF, a timer or an observer.
          const attributeDrift = await page.evaluate(stageMarkerAssertion, { places: expected, mode: 'mutate-attr', id: first.id });
          assert.ok(attributeDrift.some((error) => error.startsWith(`${first.id}:`)), `${slug}: negative control did not detect coordinate drift`);
          assert.deepEqual(await inspect(), [], `${slug}: attribute-negative-control restoration`);
          const matrixDrift = await page.evaluate(stageMarkerAssertion, { places: expected, mode: 'mutate-matrix', id: first.id });
          assert.ok(matrixDrift.some((error) => error.startsWith(`${first.id}:`)), `${slug}: negative control did not detect rendered displacement`);
          assert.deepEqual(await inspect(), [], `${slug}: matrix-negative-control restoration`);
          const layerDrift = await page.evaluate(stageMarkerAssertion, { places: expected, mode: 'mutate-layer' });
          assert.ok(layerDrift.some((error) => error.includes('screen drift')), `${slug}: negative control did not detect displaced marker layer`);
          assert.deepEqual(await inspect(), [], `${slug}: layer-negative-control restoration`);
        }
        const initialView = await page.locator('#stage .me-canvas svg').getAttribute('viewBox');
        await page.locator('#stage .me-zoom-btn[data-zoom="in"]').evaluate((button) => button.click());
        await page.waitForFunction((before) => document.querySelector('#stage .me-canvas svg')?.getAttribute('viewBox') !== before, initialView);
        assert.deepEqual(await inspect(), [], `${slug}/${viewport.width}: placement after zoom`);
        assert.deepEqual(await checkRegions(), [], `${slug}: regions after zoom`);
        areas += outlines.length;
        assert.deepEqual(pageErrors, [], `${slug}/${viewport.width}: uncaught browser errors`);
        verified += expected.length;
        console.log(`PASS ${slug} ${viewport.width}x${viewport.height} [shared-engine fixture]: ${expected.length} markers and ${outlines.length} outlines before/after zoom; negative controls detected`);
      } finally {
        await page.close();
      }
    }
  }
  console.log(`PASS runtime placement: ${verified} marker and ${areas} outline/viewport cases; browser ${browser.version()}`);
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
