#!/usr/bin/env node
'use strict';
// A03 independent geometry/export witness for PR #2448 at exact HEAD 71b2d960.
// Disposable evidence harness only: it copies the snapshot to a temp dir, mutates the
// copy's authority sidecar and runs the product's own exporter. It is not a runtime fix,
// not a test integration into #2448's lane and never writes to the source snapshot.
//
// Run (pinned env used for the 2026-12-05 evidence):
//   NODE_PATH=/tmp/a03-geometry-deps/node_modules \
//   LD_LIBRARY_PATH=/tmp/a03-geometry-deps/libs/lib \
//   GB_PLAYWRIGHT_CHROMIUM=/tmp/chromium \
//   node audit/arena-cohort/2026-12-05/A03-geometry-witness.cjs <exact-sha-snapshot> [evidence-dir]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright-core');
const { PNG } = require('pngjs');

const source = process.argv[2] && path.resolve(process.argv[2]);
const evidenceDir = process.argv[3] && path.resolve(process.argv[3]);
const executablePath = process.env.GB_PLAYWRIGHT_CHROMIUM;
if (!source || !executablePath || !fs.existsSync(path.join(source, 'scripts/atlas-export-sheet.js'))) {
  console.error('Usage: GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-geometry-witness.cjs /path/to/exact-sha-snapshot [/evidence-dir]');
  process.exit(2);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'a03-geometry-witness-'));
const ROOT = path.join(temp, 'snapshot');
fs.cpSync(source, ROOT, { recursive: true, filter: p => !['.git', 'node_modules'].includes(path.basename(p)) });

const AUTHORITY = path.join(ROOT, 'karty/ishod/pihahiroth-authority.json');
const OUTDIR = path.join(ROOT, 'images/atlas-export');
const FILES = ['ishod.svg', 'ishod-preview.png', 'ishod-hires.png'];
const CORRIDOR_ID = 'PH-CAND-NORTH';
const original = JSON.parse(fs.readFileSync(AUTHORITY, 'utf8'));
const seed = original.corridors.find(c => c.featureId === CORRIDOR_ID || c.featureId === 'PH-CAND-NORTH');
if (!seed) throw new Error(`Missing ${CORRIDOR_ID} in the authority sidecar`);

const CASES = [
  { case: 'valid-control', d: seed.d, expected: 'export' },
  { case: 'valid-repeat', d: seed.d, expected: 'export', repeatOf: 'valid-control' },
  { case: 'zero-contour', d: 'M292,866 L292,866 L292,866 Z', expected: 'refuse' },
  { case: 'malformed-path', d: 'M1Z', expected: 'refuse' }
];

const mime = { '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  const file = path.resolve(ROOT, '.' + pathname);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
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

const readPng = file => PNG.sync.read(fs.readFileSync(file));
const crypto = require('node:crypto');
function pngHeader(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
function artifactInfo(dir) {
  return Object.fromEntries(FILES.map(name => {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) return [name, null];
    const buf = fs.readFileSync(file);
    return [name, {
      bytes: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      png: name.endsWith('.png') ? pngHeader(file) : null
    }];
  }));
}
function diffPng(a, b, threshold = 24) {
  const out = { threshold, changed: 0, maxChannelDifference: 0, bbox: null, comparable: a.width === b.width && a.height === b.height };
  if (!out.comparable) return out;
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      let d = 0;
      for (let j = 0; j < 3; j++) d = Math.max(d, Math.abs(a.data[i + j] - b.data[i + j]));
      if (d > out.maxChannelDifference) out.maxChannelDifference = d;
      if (d > threshold) {
        out.changed++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (out.changed) out.bbox = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  return out;
}
function crop(src, dest, x0, y0, w, h) {
  const p = readPng(src), o = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * p.width + (x + x0)) * 4, j = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) o.data[j + k] = p.data[i + k];
  }
  fs.writeFileSync(dest, PNG.sync.write(o));
}

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  const results = [];
  try {
    for (const c of CASES) {
      const authority = structuredClone(original);
      authority.corridors.find(x => x.featureId === CORRIDOR_ID).d = c.d;
      fs.writeFileSync(AUTHORITY, JSON.stringify(authority, null, 2) + '\n');
      fs.mkdirSync(OUTDIR, { recursive: true });
      for (const name of FILES) fs.rmSync(path.join(OUTDIR, name), { force: true });

      const execution = await exec(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
        cwd: ROOT, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
      });
      const files = Object.fromEntries(FILES.map(n => [n, fs.existsSync(path.join(OUTDIR, n))]));

      let svg = null;
      if (files['ishod.svg']) {
        const page = await browser.newPage({ javaScriptEnabled: false });
        const errors = [];
        page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(`${base}/images/atlas-export/ishod.svg`, { waitUntil: 'load' });
        svg = await page.evaluate(id => {
          const groups = [...document.querySelectorAll(`[data-uncertainty-corridor="${CSS.escape(id)}"]`)];
          const g = groups[0];
          const p = g && g.querySelector('path');
          let length = null, bbox = null, error = null;
          if (p) {
            try {
              length = p.getTotalLength();
              const b = p.getBBox();
              bbox = { x: b.x, y: b.y, width: b.width, height: b.height };
            } catch (e) { error = String(e); }
          }
          return {
            groupCount: groups.length,
            corridorIds: [...document.querySelectorAll('[data-uncertainty-corridor]')].map(n => n.getAttribute('data-uncertainty-corridor')),
            attributes: g ? { status: g.getAttribute('data-status'), confidence: g.getAttribute('data-confidence'), rights: g.getAttribute('data-rights'), evidenceClass: g.getAttribute('data-evidence-class') } : null,
            path: p ? p.getAttribute('d') : null,
            title: g && g.querySelector('title') ? g.querySelector('title').textContent : null,
            label: g && g.querySelector('text') ? g.querySelector('text').textContent : null,
            length, bbox, error
          };
        }, CORRIDOR_ID);
        svg.browserErrors = errors;
        await page.close();
      }

      const result = { case: c.case, expected: c.expected, inputPath: c.d, execution, files, svg };
      if (files['ishod-preview.png']) {
        const dest = path.join(temp, c.case);
        fs.mkdirSync(dest, { recursive: true });
        for (const name of FILES) if (files[name]) fs.copyFileSync(path.join(OUTDIR, name), path.join(dest, name));
        result.previewPath = path.join(dest, 'ishod-preview.png');
        result.artifacts = artifactInfo(dest);
        crop(result.previewPath, path.join(dest, 'corridor-crop.png'), 270, 100, 620, 560);
      }
      results.push(result);
    }

    // Control relationships: repeat-render noise, and how each artifact reflects the mutation.
    const byName = Object.fromEntries(results.map(r => [r.case, r]));
    const control = byName['valid-control'];
    const controlPng = control.previewPath && fs.existsSync(control.previewPath) ? readPng(control.previewPath) : null;
    const zero = byName['zero-contour'];
    const zeroPng = zero.previewPath && fs.existsSync(zero.previewPath) ? readPng(zero.previewPath) : null;
    for (const r of results) {
      if (!r.previewPath || !fs.existsSync(r.previewPath)) continue;
      const png = readPng(r.previewPath);
      r.pngSize = { width: png.width, height: png.height };
      if (controlPng && r.case !== 'valid-control') r.diffVsControl = diffPng(png, controlPng);
      if (zeroPng && r.case !== 'zero-contour') r.diffVsZeroContour = diffPng(png, zeroPng);
      delete r.previewPath;
    }

    const noise = byName['valid-repeat'].diffVsControl;
    const repeatArtifactsMatch = FILES.every(n => byName['valid-repeat'].files[n] === byName['valid-control'].files[n]);
    const determinism = {
      svgIdentical: !!(byName['valid-repeat'].svg && control.svg && byName['valid-repeat'].svg.path === control.svg.path && byName['valid-repeat'].svg.length === control.svg.length),
      repeatArtifactsMatch,
      pngChangedPixels: noise ? noise.changed : null,
      pngMaxChannelDifference: noise ? noise.maxChannelDifference : null,
      pass: !!(noise && noise.comparable && noise.changed <= 20 && noise.maxChannelDifference <= 24 && repeatArtifactsMatch)
    };

    const geometryValid = r => !!(r.svg && r.svg.groupCount === 1 && r.svg.path === r.inputPath && r.svg.length > 0 &&
      r.svg.bbox && r.svg.bbox.width > 0 && r.svg.bbox.height > 0 && !r.svg.error && r.svg.label && r.svg.label.length > 0);
    const outputComplete = r => r.execution.code === 0 && !r.execution.signal && FILES.every(n => r.files[n]) &&
      r.pngSize && r.pngSize.width === 1536 && r.pngSize.height === 960;
    const positiveEvidence = diff => !!(diff && diff.comparable && diff.changed > 1000);

    for (const r of results) {
      if (r.case === 'valid-control') {
        r.checks = {
          exitZero: r.execution.code === 0 && !r.execution.signal,
          artifactsComplete: outputComplete(r),
          exactIdentifier: !!(r.svg && r.svg.groupCount === 1 && r.svg.corridorIds.filter(id => id === CORRIDOR_ID).length === 1),
          pathRoundTrip: !!(r.svg && r.svg.path === r.inputPath),
          nonZeroLength: !!(r.svg && r.svg.length > 0),
          nonZeroBBox: !!(r.svg && r.svg.bbox && r.svg.bbox.width > 0 && r.svg.bbox.height > 0),
          browserParsesWithoutError: !!(r.svg && r.svg.browserErrors.length === 0 && !r.svg.error),
          labelPresent: !!(r.svg && r.svg.label && r.svg.title),
          pngReflectsBand: !!(r.diffVsZeroContour && r.diffVsZeroContour.comparable && r.diffVsZeroContour.changed > 1000)
        };
        r.contractPass = Object.values(r.checks).every(Boolean) && determinism.pass;
      } else if (r.case === 'valid-repeat') {
        r.contractPass = determinism.pass;
      } else {
        // Fail-closed contract: refuse before writing any artifact and explain why.
        r.checks = {
          nonZeroExit: Number.isInteger(r.execution.code) && r.execution.code !== 0 && !r.execution.signal,
          noArtifacts: FILES.every(n => !r.files[n]),
          diagnostic: /corridor|geometry|path|bbox|length/i.test(r.execution.stdout + r.execution.stderr),
          // Evidence of the current (non-conforming) behaviour, not acceptance criteria:
          headExportsAnyway: outputComplete(r),
          headKeepsLabel: !!(r.svg && r.svg.label),
          headPngLosesBand: positiveEvidence(r.diffVsControl)
        };
        r.contractPass = r.checks.nonZeroExit && r.checks.noArtifacts && r.checks.diagnostic;
      }
    }

    const report = {
      generatedAt: new Date().toISOString(),
      source,
      evidenceDirectory: temp,
      environment: { browser: browser.version(), node: process.version, playwright: require('playwright-core/package.json').version },
      corridor: CORRIDOR_ID,
      determinism,
      results,
      summary: Object.fromEntries(results.map(r => [r.case, r.contractPass ? 'PASS' : 'FAIL']))
    };
    if (evidenceDir) {
      fs.mkdirSync(evidenceDir, { recursive: true });
      fs.writeFileSync(path.join(evidenceDir, 'results.json'), JSON.stringify(report, null, 2) + '\n');
      for (const r of results) {
        const cropSrc = path.join(temp, r.case, 'corridor-crop.png');
        if (fs.existsSync(cropSrc)) fs.copyFileSync(cropSrc, path.join(evidenceDir, `${r.case}-corridor-crop.png`));
      }
    }
    console.log(JSON.stringify(report.summary));
    console.log(`Evidence: ${path.join(temp, 'results.json')}`);
    if (results.some(r => !r.contractPass)) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch(e => { console.error(e); server.close(); process.exitCode = 2; });
