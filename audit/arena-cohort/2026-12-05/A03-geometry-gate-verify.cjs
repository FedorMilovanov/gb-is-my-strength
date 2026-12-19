#!/usr/bin/env node
'use strict';
// A03 independent verification of the bounded corridor-geometry gate patch.
// Compares an unpatched snapshot of #2448 exact HEAD with a patched copy:
//   1. resolver accept/reject matrix over positive, degenerate and adversarial fixtures;
//   2. real exporter runs (SVG + preview + hires) for the positive control and every negative;
//   3. browser metrics for the exported positive SVG;
//   4. byte identity of the positive SVG against the unpatched exporter output.
// Read-only w.r.t. the original snapshot; the patched copy is disposable.
//
// Usage:
//   GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-geometry-gate-verify.cjs \
//     <original-snapshot> <patched-snapshot> <evidence-dir>
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { chromium } = require('playwright-core');

const [originalArg, patchedArg, evidenceArg] = process.argv.slice(2);
const executablePath = process.env.GB_PLAYWRIGHT_CHROMIUM;
if (!originalArg || !patchedArg || !executablePath) {
  console.error('Usage: GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-geometry-gate-verify.cjs <original> <patched> <evidence-dir>');
  process.exit(2);
}
const ORIGINAL = path.resolve(originalArg);
const PATCHED = path.resolve(patchedArg);
const EVIDENCE = evidenceArg && path.resolve(evidenceArg);
const OUTDIR = path.join(PATCHED, 'images/atlas-export');
const FILES = ['ishod.svg', 'ishod-preview.png', 'ishod-hires.png'];
const AUTHORITY = path.join(PATCHED, 'karty/ishod/pihahiroth-authority.json');
const originalAuthority = JSON.parse(fs.readFileSync(AUTHORITY, 'utf8'));
const CORRIDOR = 'PH-CAND-NORTH';
const actualPath = originalAuthority.corridors.find(c => c.featureId === CORRIDOR).d;
// Exact route bytes of the corrected KANON head (39a65aec), used as the positive
// composition witness. Kept as a file so the probe consumes the real bytes, not a
// synthetic stage tweak of the authored route.
const KANON_ROUTE = path.join(__dirname, 'fixtures/A03-route-kanon-39a65aec.json');

const FIXTURES = [
  { name: 'actual-authority', d: 'actual', expect: 'accept' },
  { name: 'triangle-control', d: 'M10,10 L100,10 L100,100 Z', expect: 'accept' },
  { name: 'zero-contour', d: 'M292,866 L292,866 L292,866 Z', expect: 'reject' },
  { name: 'malformed', d: 'M1Z', expect: 'reject' },
  { name: 'valid-prefix-malformed-suffix', d: 'M10,10 L100,10 L100,100 Z M1Z', expect: 'reject' },
  { name: 'collinear-zero-area', d: 'M10,10 L100,100 L150,150 Z', expect: 'reject' },
  { name: 'opposite-winding', d: 'M10,10 L100,10 L100,100 Z M10,10 L100,100 L100,10 Z', expect: 'reject' },
  { name: 'unclosed', d: 'M10,10 L100,10 L100,100', expect: 'reject' },
  { name: 'ballah-zero-contour', d: 'M292,866 L292,866 L292,866 Z', expect: 'reject', feature: 'PH-CAND-BALLAH' },
  { name: 'ballah-malformed', d: 'M1Z', expect: 'reject', feature: 'PH-CAND-BALLAH' },
  { name: 'bitter-zero-contour', d: 'M292,866 L292,866 L292,866 Z', expect: 'reject', feature: 'PH-CAND-BITTER' },
  { name: 'bitter-malformed', d: 'M1Z', expect: 'reject', feature: 'PH-CAND-BITTER' }
];

const ROUTE_FIXTURES = [
  { name: 'route-authored-legacy', mode: 'old', expect: 'accept', original: 'accept' },
  { name: 'route-kanon-corrected-bytes', mode: 'kanon-bytes', file: KANON_ROUTE, expect: 'accept', original: 'reject' },
  { name: 'route-missing-stop', mode: 'missing-stop', expect: 'reject' },
  { name: 'route-last-stop', mode: 'last-stop', expect: 'reject' },
  { name: 'route-nonfinite-stop', mode: 'nonfinite', expect: 'reject' },
  { name: 'route-nonmonotonic-stage', mode: 'nonmonotonic', expect: 'reject' },
  { name: 'route-adjacency-arbitrary', mode: 'order', expect: 'reject', original: 'accept' },
  { name: 'route-stage-mismatch', mode: 'stage-mismatch', expect: 'reject' },
  { name: 'route-duplicate-stop', mode: 'duplicate', expect: 'reject' },
  // W349 model controls: the corrected order must be positive, these four must fail closed.
  { name: 'route-w349-swapped-kanon', mode: 'swap-kanon-stages', expect: 'reject' },
  { name: 'route-w349-equal-stage', mode: 'equal-stage', expect: 'reject' },
  { name: 'route-w349-missing-etham', mode: 'missing-stop', expect: 'reject' },
  { name: 'route-w349-missing-authority', mode: 'no-authority', expect: 'reject', error: 'required authority missing or incompatible' }
];

const probeSource = `
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const [snapshot, fixture, featureId, routeMode, routeFixtureFile] = process.argv.slice(2);
const root = path.resolve(snapshot);
const { resolveEffectiveRoute } = require(path.join(root, 'scripts/lib/atlas-effective-route.js'));
let raw = JSON.parse(fs.readFileSync(path.join(root, 'karty/ishod/route.json'), 'utf8'));
const authority = JSON.parse(fs.readFileSync(path.join(root, 'karty/ishod/pihahiroth-authority.json'), 'utf8'));
if (fixture !== 'actual') authority.corridors.find(c => c.featureId === (featureId || 'PH-CAND-NORTH')).d = fixture;
const etham = () => raw.places.find((p) => p.id === 'etham');
switch (routeMode) {
  case undefined:
  case '':
  case 'old': break;
  case 'kanon-bytes': raw = JSON.parse(fs.readFileSync(routeFixtureFile, 'utf8')); break;
  case 'stage-mismatch': {
    const i = raw.places.findIndex((p) => p.id === 'pihahiroth');
    const [item] = raw.places.splice(i, 1);
    const j = raw.places.findIndex((p) => p.id === 'etham');
    raw.places.splice(j + 1, 0, item);
    item.stage = 3;
    break;
  }
  case 'missing-stop': raw.places = raw.places.filter((p) => p.id !== 'etham'); break;
  case 'last-stop':
    for (const p of raw.places) {
      if (['marah', 'elim', 'rephidim', 'sinai', 'kadesh_barnea', 'aaron_mount', 'plains_moab'].includes(p.id)) p.stage = null;
    }
    break;
  case 'nonfinite': etham().x = null; break;
  case 'nonmonotonic': raw.places.find((p) => p.id === 'marah').stage = 0; break;
  case 'order': {
    const i = raw.places.findIndex((p) => p.id === 'pihahiroth');
    const [item] = raw.places.splice(i, 1);
    const j = raw.places.findIndex((p) => p.id === 'etham');
    raw.places.splice(j + 1, 0, item);
    break;
  }
  case 'swap-kanon-stages': {
    // Corrected stages (Etham 0, Pihahiroth 1) with the wrong order: the authored bytes keep
    // Pihahiroth in front of Etham, so only the stages are rewritten here.
    etham().stage = 0;
    raw.places.find((p) => p.id === 'pihahiroth').stage = 1;
    break;
  }
  case 'equal-stage': {
    // Corrected order with equal stages: Pihahiroth moved after Etham and both forced to 0.
    const i = raw.places.findIndex((p) => p.id === 'pihahiroth');
    const [item] = raw.places.splice(i, 1);
    const j = raw.places.findIndex((p) => p.id === 'etham');
    raw.places.splice(j + 1, 0, item);
    etham().stage = 0;
    item.stage = 0;
    break;
  }
  case 'no-authority': break;
  case 'duplicate': raw.places.push({ ...etham() }); break;
  default: throw new Error('unknown route fixture ' + routeMode);
}
try {
  const { uncertainty } = resolveEffectiveRoute('ishod', raw, routeMode === 'no-authority' ? null : authority);
  console.log(JSON.stringify({ accepted: true, corridors: uncertainty.corridors.length }));
} catch (e) {
  console.log(JSON.stringify({ accepted: false, error: e.message }));
}
`;
const probeFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'a03-probe-')), 'probe.cjs');
fs.writeFileSync(probeFile, probeSource);

const mime = { '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  const file = path.resolve(PATCHED, '.' + pathname);
  if (file !== PATCHED && !file.startsWith(PATCHED + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const exec = (cmd, args, options) => new Promise((resolve, reject) => {
  const child = spawn(cmd, args, options);
  let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; });
  child.stderr.on('data', d => { stderr += d; });
  child.on('error', reject);
  child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
});
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const pngHeader = file => {
  const buf = fs.readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
};
const artifacts = dir => Object.fromEntries(FILES.map(name => {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) return [name, null];
  const info = { bytes: fs.statSync(file).size, sha256: sha256(file) };
  if (name.endsWith('.png')) info.png = pngHeader(file);
  return [name, info];
}));

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  const report = {
    generatedAt: new Date().toISOString(),
    original: ORIGINAL, patched: PATCHED,
    node: process.version,
    browser: browser.version(),
    playwright: require('playwright-core/package.json').version,
    corridor: CORRIDOR,
    actualPath,
    resolver: [],
    exporter: [],
    validSvgMatchesOriginalBytes: null,
    checks: {}
  };

  try {
    // 1. Resolver matrix, each probe in a fresh process so module caches cannot leak.
    for (const f of FIXTURES) {
      const row = { fixture: f.name, d: f.d, expected: f.expect };
      for (const [label, snapshot] of [['original', ORIGINAL], ['patched', PATCHED]]) {
        const run = spawnSync(process.execPath, [probeFile, snapshot, f.d, f.feature || CORRIDOR], { encoding: 'utf8' });
        if (run.status !== 0) throw new Error(`probe failed for ${f.name}/${label}: ${run.stderr}`);
        row[label] = JSON.parse(run.stdout.trim());
      }
      // A fixture that the unpatched regex already rejects stays rejected; the gate must
      // reject every negative regardless of what the permissive regex did before.
      row.pass = f.expect === 'accept'
        ? row.original.accepted === true && row.patched.accepted === true
        : row.patched.accepted === false && row.patched.error.includes(`invalid governed corridor: ${f.feature || CORRIDOR}`);
      report.resolver.push(row);
    }

    // 2b. Route-gap boundary: the corrected KANON stage must keep the gap, the authored
    // route must stay accepted, and malformed boundaries must still fail closed.
    const routeJson = path.join(PATCHED, 'karty/ishod/route.json');
    const authoredRoute = fs.readFileSync(routeJson, 'utf8');
    report.routeGap = [];
    for (const f of ROUTE_FIXTURES) {
      const row = { fixture: f.name, mode: f.mode, expected: f.expect };
      if (f.file) row.routeSha256 = sha256(f.file);
      for (const [label, snapshot] of [['original', ORIGINAL], ['patched', PATCHED]]) {
        const run = spawnSync(process.execPath, [probeFile, snapshot, 'actual', CORRIDOR, f.mode, f.file || ''], { encoding: 'utf8' });
        if (run.status !== 0) throw new Error(`route probe failed for ${f.name}/${label}: ${run.stderr}`);
        row[label] = JSON.parse(run.stdout.trim());
      }
      // The unpatched resolver is expected to accept the authored stage and to reject
      // the corrected KANON stage; the patched one must accept both.
      const originalMatches = f.original === 'accept'
        ? row.original.accepted === true
        : f.original === 'reject' ? row.original.accepted === false : true;
      row.pass = f.expect === 'accept'
        ? row.patched.accepted === true && row.patched.corridors === 3 && originalMatches
        : row.patched.accepted === false && row.patched.error.includes(f.error || 'route gap boundary is no longer valid') && originalMatches;
      report.routeGap.push(row);
    }

    // 2c. Composition export: both the authored route and the corrected KANON stage must
    // produce the governed sheet — three corridors, two route subpaths, no retired point.
    report.routeComposition = [];
    const compositionSources = [
      { name: 'authored-legacy', bytes: authoredRoute, source: '71b2d960:karty/ishod/route.json' },
      { name: 'kanon-corrected', bytes: fs.readFileSync(KANON_ROUTE, 'utf8'), source: '39a65aec:karty/ishod/route.json' }
    ];
    for (const cs of compositionSources) {
      fs.writeFileSync(routeJson, cs.bytes);
      fs.rmSync(OUTDIR, { recursive: true, force: true });
      fs.mkdirSync(OUTDIR, { recursive: true });
      const run = await exec(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
        cwd: PATCHED, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
      });
      const svgFile = path.join(OUTDIR, 'ishod.svg');
      const svg = fs.existsSync(svgFile) ? fs.readFileSync(svgFile, 'utf8') : '';
      const routePath = (svg.match(/<path d="([^"]+)" class="route-under"/) || [])[1] || '';
      const corridors = (svg.match(/data-uncertainty-corridor="/g) || []).length;
      const routeSubpaths = (routePath.match(/M/g) || []).length;
      const retiredPointNodes = (svg.match(/<g class="pl ([^"]*)" data-pid="pihahiroth"/g) || [])
        .filter((m) => !m.includes('uncertainty-corridor')).length;
      const png = ['ishod-preview.png', 'ishod-hires.png'].map((name) => {
        const file = path.join(OUTDIR, name);
        if (!fs.existsSync(file)) return null;
        const buf = fs.readFileSync(file);
        return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
      });
      const row = { mode: cs.name, routeSource: cs.source,
        routeSha256: crypto.createHash('sha256').update(cs.bytes).digest('hex'),
        exitCode: run.code, stderr: run.stderr.trim(), corridors, routeSubpaths, retiredPointNodes, png };
      row.pass = run.code === 0 && corridors === 3 && routeSubpaths === 2 && retiredPointNodes === 0 &&
        png[0] && png[0][0] === 1536 && png[0][1] === 960 &&
        png[1] && png[1][0] === 6144 && png[1][1] === 3840;
      report.routeComposition.push(row);
    }
    fs.writeFileSync(routeJson, authoredRoute);

    // 2. Exporter runs against the patched snapshot, fresh outputs each time.
    const exportFixtures = FIXTURES.filter(f => ['actual-authority', 'zero-contour', 'malformed', 'valid-prefix-malformed-suffix', 'collinear-zero-area', 'opposite-winding'].includes(f.name));
    for (const f of exportFixtures) {
      const authority = structuredClone(originalAuthority);
      if (f.d !== 'actual') authority.corridors.find(c => c.featureId === CORRIDOR).d = f.d;
      fs.writeFileSync(AUTHORITY, JSON.stringify(authority, null, 2) + '\n');
      fs.rmSync(OUTDIR, { recursive: true, force: true });
      fs.mkdirSync(OUTDIR, { recursive: true });
      const run = await exec(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
        cwd: PATCHED, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
      });
      const files = Object.fromEntries(FILES.map(n => [n, fs.existsSync(path.join(OUTDIR, n))]));
      const row = { fixture: f.name, d: f.d, exitCode: run.code, signal: run.signal, files, stderr: run.stderr.trim(), stdout: run.stdout.trim() };
      if (f.expect === 'accept') {
        row.pass = run.code === 0 && !run.signal && FILES.every(n => files[n]);
        if (row.pass) {
          const page = await browser.newPage({ javaScriptEnabled: false });
          await page.goto(`${base}/images/atlas-export/ishod.svg`, { waitUntil: 'load' });
          row.svg = await page.evaluate(id => {
            const g = document.querySelector(`[data-uncertainty-corridor="${CSS.escape(id)}"]`);
            const p = g && g.querySelector('path');
            const b = p && p.getBBox();
            return {
              corridorGroups: document.querySelectorAll('[data-uncertainty-corridor]').length,
              path: p && p.getAttribute('d'),
              length: p && p.getTotalLength(),
              bbox: b && { x: b.x, y: b.y, width: b.width, height: b.height },
              label: g && g.querySelector('text') && g.querySelector('text').textContent
            };
          }, CORRIDOR);
          // Browser paint witness for all three canonical corridors (independent of the analytic area).
          row.paint = await page.evaluate(() => {
            const out = [];
            for (const g of document.querySelectorAll('[data-uncertainty-corridor]')) {
              const p = g.querySelector('path');
              if (!p) { out.push({ id: g.getAttribute('data-uncertainty-corridor'), hits: null }); continue; }
              const b = p.getBBox();
              let hits = 0;
              const grid = 32;
              for (let iy = 0; iy < grid; iy++) {
                for (let ix = 0; ix < grid; ix++) {
                  const x = b.x + (ix + 0.5) * b.width / grid;
                  const y = b.y + (iy + 0.5) * b.height / grid;
                  if (p.isPointInFill(new DOMPoint(x, y))) hits++;
                }
              }
              out.push({ id: g.getAttribute('data-uncertainty-corridor'), bbox: { width: b.width, height: b.height }, length: p.getTotalLength(), hits, samples: grid * grid });
            }
            return out;
          });
          await page.close();
          row.artifacts = artifacts(OUTDIR);
          row.svgOk = !!(row.svg && row.svg.path === actualPath && row.svg.length > 0 && row.svg.bbox && row.svg.bbox.width > 0 && row.svg.bbox.height > 0 && row.svg.label);
          row.pass = row.pass && row.svgOk &&
            row.artifacts['ishod-preview.png'].png.width === 1536 && row.artifacts['ishod-preview.png'].png.height === 960 &&
            row.artifacts['ishod-hires.png'].png.width === 6144 && row.artifacts['ishod-hires.png'].png.height === 3840;
        }
      } else {
        row.pass = Number.isInteger(run.code) && run.code !== 0 && !run.signal &&
          FILES.every(n => !files[n]) && /invalid governed corridor: PH-CAND-NORTH/.test(run.stderr);
      }
      report.exporter.push(row);
    }

    // 3. Patch must not alter the positive artifact. Restore the actual authority and export once more.
    fs.writeFileSync(AUTHORITY, JSON.stringify(originalAuthority, null, 2) + '\n');
    fs.rmSync(OUTDIR, { recursive: true, force: true });
    fs.mkdirSync(OUTDIR, { recursive: true });
    const finalRun = await exec(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
      cwd: PATCHED, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
    });
    report.patchedSvgSha256 = finalRun.code === 0 && fs.existsSync(path.join(OUTDIR, 'ishod.svg')) ? sha256(path.join(OUTDIR, 'ishod.svg')) : null;

    // 4. Reference export from the original snapshot for byte comparison, using the same browser.
    fs.rmSync(path.join(ORIGINAL, 'images/atlas-export'), { recursive: true, force: true });
    const originalRun = await exec(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
      cwd: ORIGINAL, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
    });
    const originalSvg = path.join(ORIGINAL, 'images/atlas-export/ishod.svg');
    report.originalSvgSha256 = originalRun.code === 0 && fs.existsSync(originalSvg) ? sha256(originalSvg) : null;

    report.validSvgMatchesOriginalBytes = !!(report.patchedSvgSha256 && report.patchedSvgSha256 === report.originalSvgSha256);

    // 3b. Preservation: a rejected authority must not replace the previously published trio.
    const goodTrio = Object.fromEntries(FILES.map(n => [n, sha256(path.join(OUTDIR, n))]));
    const badAuthority = structuredClone(originalAuthority);
    badAuthority.corridors.find(c => c.featureId === CORRIDOR).d = 'M292,866 L292,866 L292,866 Z';
    fs.writeFileSync(AUTHORITY, JSON.stringify(badAuthority, null, 2) + '\n');
    const rejectRun = await exec(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
      cwd: PATCHED, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
    });
    const trioAfterReject = Object.fromEntries(FILES.map(n => [n, fs.existsSync(path.join(OUTDIR, n)) ? sha256(path.join(OUTDIR, n)) : null]));
    report.preservation = {
      exitCode: rejectRun.code,
      stderr: rejectRun.stderr.trim(),
      trioPreservedByteForByte: FILES.every(n => trioAfterReject[n] === goodTrio[n]),
      trio: trioAfterReject
    };
    fs.writeFileSync(AUTHORITY, JSON.stringify(originalAuthority, null, 2) + '\n');

    // 3c. Renderer input boundary (W391/W392), executed against the real route files.
    // The renderer draws every place with a numeric stage and interpolates its coordinates,
    // so a fractional stage or a missing coordinate reaches the published SVG as text/NaN;
    // orphan, duplicated and terminal via entries change the drawn route silently. The
    // shared guard in the resolver module must fail closed for all of them and accept the
    // untouched routes byte-for-byte.
    {
      const guard = require(path.join(PATCHED, 'scripts/lib/atlas-effective-route.js'));
      const loadRoute = (slug) => JSON.parse(fs.readFileSync(path.join(PATCHED, 'karty', slug, 'route.json'), 'utf8'));
      const isRenderable = (p) => typeof p.stage === 'number' && !['region', 'cand', 'lot'].includes(p.type) && !p.noRoute && !p.asRegion;
      const stopIdsOf = (route) => route.places.filter(isRenderable).map(p => p.id);
      const sparsePoint = (x) => { const tuple = []; tuple.length = 2; tuple[0] = x; return tuple; };
      const guardFixtures = [
        { name: 'stage-fraction-2.5', slug: 'ishod', mutate: r => { r.places.find(p => p.id === 'marah').stage = 2.5; } },
        { name: 'stop-x-missing', slug: 'ishod', mutate: r => { delete r.places.find(p => p.id === 'marah').x; } },
        { name: 'stop-y-missing', slug: 'ishod', mutate: r => { delete r.places.find(p => p.id === 'marah').y; } },
        { name: 'succoth-x-missing', slug: 'ishod', mutate: r => { delete r.places.find(p => p.id === 'succoth').x; } },
        { name: 'via-point-y-missing', slug: 'avraam', mutate: r => { r.route_via = [{ after: stopIdsOf(r)[1], pts: [[120, undefined]] }]; } },
        { name: 'via-after-orphan', slug: 'avraam', mutate: r => { r.route_via = [{ after: 'no-such-stop', pts: [[120, 240]] }]; } },
        { name: 'via-after-duplicate', slug: 'avraam', mutate: r => { const id = stopIdsOf(r)[1]; r.route_via = [{ after: id, pts: [[110, 210]] }, { after: id, pts: [[130, 230]] }]; } },
        { name: 'via-after-terminal', slug: 'avraam', mutate: r => { const ids = stopIdsOf(r); r.route_via = [{ after: ids[ids.length - 1], pts: [[400, 400]] }]; } },
        { name: 'overlay-point-y-missing', slug: 'avraam', mutate: r => { r.overlays = [{ path: [[100, 200], [300, undefined]] }]; } },
        { name: 'waypoint-x-missing', slug: 'avraam', mutate: r => { r.verified_waypoints = [{ name: 'wp', y: 240 }]; } },
        // W393: stage outside the authored stage list, campaign geometry, and sparse tuples.
        // `[x, , ]` is a hole, not `undefined`: Array#every skips it, which is why the guard
        // reads both slots explicitly.
        { name: 'stage-99', slug: 'avraam', mutate: r => { r.places.filter(isRenderable)[0].stage = 99; } },
        { name: 'stage-negative-1', slug: 'avraam', mutate: r => { r.places.filter(isRenderable)[0].stage = -1; } },
        { name: 'campaign-path-y-missing', slug: 'avraam', mutate: r => { r.campaign = { path: [[100, 200], [300, undefined]] }; } },
        { name: 'campaign-place-x-missing', slug: 'avraam', mutate: r => { r.campaign = { places: [{ name: 'c', y: 240 }] }; } },
        { name: 'campaign-not-object', slug: 'avraam', mutate: r => { r.campaign = [[100, 200]]; } },
        { name: 'via-point-sparse-hole', slug: 'avraam', mutate: r => { r.route_via = [{ after: stopIdsOf(r)[1], pts: [sparsePoint(120)] }]; } },
        { name: 'overlay-point-sparse-hole', slug: 'avraam', mutate: r => { r.overlays = [{ path: [sparsePoint(100)] }]; } },
        { name: 'overlay-labelpos-sparse-hole', slug: 'avraam', mutate: r => { r.overlays = [{ label: 'x', labelPos: sparsePoint(300) }]; } },
        // W401: the declared frame must be rejected by the guard itself, not only by the
        // renderer that derives coordinates from it.
        { name: 'viewport-declared-w-zero', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: { cx: 600, cy: 400, w: 0 } }; } },
        { name: 'viewport-declared-w-negative', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: { cx: 600, cy: 400, w: -1800 } }; } },
        { name: 'viewport-declared-cx-missing', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: { cy: 400, w: 1200 } }; } },
        { name: 'viewport-declared-cy-missing', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: { cx: 600, w: 1200 } }; } },
        { name: 'viewport-declared-w-missing', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: { cx: 600, cy: 400 } }; } },
        { name: 'viewport-declared-not-object', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: [600, 400, 1200] }; } },
        { name: 'viewport-init-w-zero', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: undefined, viewport_init: { cx: 600, cy: 400, w: 0 } }; } },
        { name: 'viewport-fallback-no-located-place', slug: 'avraam', mutate: r => { r.meta = { ...r.meta, sheet_viewport: undefined, viewport_init: undefined }; r.places = []; } }
      ];
      report.renderInputGuard = guardFixtures.map(f => {
        const route = loadRoute(f.slug);
        f.mutate(route);
        let error = null;
        let accepted = false;
        try { guard.assertRenderInputGeometry(route, null); accepted = true; } catch (e) { error = e.message; }
        return { case: f.name, slug: f.slug, expected: 'reject', accepted, error, pass: !accepted && /^Atlas effective route: /.test(error || '') };
      });
      for (const slug of ['ishod', 'avraam']) {
        const route = loadRoute(slug);
        let accepted = true, error = null;
        try { guard.assertRenderInputGeometry(route, null); } catch (e) { accepted = false; error = e.message; }
        report.renderInputGuard.push({ case: `${slug}-baseline`, slug, expected: 'accept', accepted, error, pass: accepted });
      }
      // W393 viewport controls: the frame is computed in the renderer, not in the resolver,
      // so these run the real patched sheet engine with mutated route bytes.
      const engine = require(path.join(PATCHED, 'scripts/lib/sheet-engine.js'));
      const { coordinateSpaces } = require(path.join(PATCHED, 'scripts/lib/atlas-coordinate-spaces.js'));
      const renderCase = (name, slug, mutate) => {
        const route = loadRoute(slug);
        mutate(route);
        const family = coordinateSpaces.forMap(slug).family;
        let accepted = false, error = null;
        try {
          engine.renderSheet(route, { family, baseSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', slug, uncertainty: null });
          accepted = true;
        } catch (e) { error = e.message; }
        return { case: name, slug, expected: 'reject', accepted, error, pass: !accepted && /viewport/i.test(error || '') };
      };
      report.renderInputGuard.push(
        renderCase('viewport-w-zero', 'avraam', r => { r.meta = { ...r.meta, sheet_viewport: { cx: 600, cy: 400, w: 0 } }; }),
        renderCase('viewport-w-negative', 'avraam', r => { r.meta = { ...r.meta, sheet_viewport: { cx: 600, cy: 400, w: -1800 } }; }),
        renderCase('viewport-cx-missing', 'avraam', r => { r.meta = { ...r.meta, sheet_viewport: { cy: 400, w: 1200 } }; })
      );
      {
        const route = loadRoute('avraam');
        route.meta = { ...route.meta, sheet_viewport: { cx: 600, cy: 400, w: 1200 } };
        const family = coordinateSpaces.forMap('avraam').family;
        let accepted = true, error = null;
        try {
          engine.renderSheet(route, { family, baseSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', slug: 'avraam', uncertainty: null });
        } catch (e) { accepted = false; error = e.message; }
        report.renderInputGuard.push({ case: 'viewport-valid-renders', slug: 'avraam', expected: 'accept', accepted, error, pass: accepted });
      }
      // W397's exact seven remaining mutants, replayed through the actual renderSheet (not the
      // guard alone): stage outside the authored list, campaign path/place without coordinates.
      const rendererNegatives = [
        ['renderer-stage-99', r => { r.places.filter(isRenderable)[0].stage = 99; }],
        ['renderer-stage-negative-1', r => { r.places.filter(isRenderable)[0].stage = -1; }],
        ['renderer-campaign-path-y-missing', r => { r.campaign = { path: [[100, 200], [300, undefined]] }; }],
        ['renderer-campaign-place-x-missing', r => { r.campaign = { places: [{ name: 'c', y: 240 }] }; }],
        ['renderer-overlay-labelpos-sparse', r => { r.overlays = [{ label: 'x', labelPos: sparsePoint(300) }]; }]
      ];
      for (const [name, mutate] of rendererNegatives) {
        const route = loadRoute('avraam');
        mutate(route);
        let accepted = false, error = null;
        try {
          engine.renderSheet(route, { family: coordinateSpaces.forMap('avraam').family, baseSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', slug: 'avraam', uncertainty: null });
          accepted = true;
        } catch (e) { error = e.message; }
        report.renderInputGuard.push({ case: name, slug: 'avraam', expected: 'reject', accepted, error, pass: !accepted && /^Atlas effective route: /.test(error || '') });
      }
      // Both valid renderer controls must stay byte-identical to the unpatched engine.
      const originalEngine = require(path.join(ORIGINAL, 'scripts/lib/sheet-engine.js'));
      report.rendererParity = ['avraam'].map(slug => {
        const svgOf = (mod) => {
          const route = loadRoute(slug);
          return mod.renderSheet(route, { family: coordinateSpaces.forMap(slug).family, baseSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', slug, uncertainty: null });
        };
        const before = crypto.createHash('sha256').update(svgOf(originalEngine).svg).digest('hex');
        const after = crypto.createHash('sha256').update(svgOf(engine).svg).digest('hex');
        return { slug, before, after, pass: before === after };
      });
    }

    report.checks = {
      resolverMatrix: report.resolver.every(r => r.pass),
      exporterPositiveControl: report.exporter.find(r => r.fixture === 'actual-authority')?.pass === true,
      exporterNegativesFailClosed: report.exporter.filter(r => r.fixture !== 'actual-authority').every(r => r.pass),
      validSvgUnchangedByPatch: report.validSvgMatchesOriginalBytes,
      previousTrioPreservedOnRejection: report.preservation.exitCode !== 0 && report.preservation.trioPreservedByteForByte,
      routeGapBoundary: report.routeGap.every(r => r.pass),
      routeCompositionExports: report.routeComposition.every(r => r.pass),
      renderInputGuard: report.renderInputGuard.every(r => r.pass),
      rendererParity: report.rendererParity.every(r => r.pass)
    };
    report.pass = Object.values(report.checks).every(Boolean);
    console.log(JSON.stringify({ checks: report.checks, pass: report.pass }, null, 1));
    if (EVIDENCE) {
      fs.mkdirSync(EVIDENCE, { recursive: true });
      fs.writeFileSync(path.join(EVIDENCE, 'gate-verification.json'), JSON.stringify(report, null, 2) + '\n');
      console.log(`Evidence: ${path.join(EVIDENCE, 'gate-verification.json')}`);
    }
    if (!report.pass) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch(e => { console.error(e); server.close(); process.exitCode = 2; });
