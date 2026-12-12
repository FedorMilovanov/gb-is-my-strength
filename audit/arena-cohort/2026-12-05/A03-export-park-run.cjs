#!/usr/bin/env node
'use strict';
// Reproduction helper for the A03 11-sheet export park — not a gate and not a suite.
// It serves the tree over a loopback HTTP server (the exporter resolves its panels and
// base maps through AUDIT_BASE), runs `scripts/atlas-export-sheet.js` for every map with a
// route.json, and records the same facts the handoff quotes: exit code, per-sheet SVG/
// preview/hires presence and dimensions, leftovers, and sha256 of the patched files.
//
// Usage:
//   GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-export-park-run.cjs <tree> <evidence-dir> [label]
//
// The tree must already contain the A03 patches (see apply-a03-*.sh). Nothing is written
// outside <tree>/images/atlas-export and <evidence-dir>.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const [treeArg, evidenceArg, labelArg] = process.argv.slice(2);
if (!treeArg || !evidenceArg) {
  console.error('Usage: node A03-export-park-run.cjs <tree> <evidence-dir> [label]');
  process.exit(2);
}
const ROOT = path.resolve(treeArg);
const EVIDENCE = path.resolve(evidenceArg);
const LABEL = labelArg || 'export-park';
const OUT = path.join(ROOT, 'images/atlas-export');
const MIME = {
  '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.json': 'application/json'
};
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const pngSize = (file) => {
  const buf = fs.readFileSync(file);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  const file = path.resolve(ROOT, '.' + pathname);
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const slugs = fs.readdirSync(path.join(ROOT, 'karty'))
    .filter((slug) => !slug.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', slug, 'route.json')))
    .sort();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const started = Date.now();
  const run = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/atlas-export-sheet.js'], {
      cwd: ROOT, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
  server.close();

  const entries = fs.readdirSync(OUT);
  const leftovers = entries.filter((name) =>
    /^\.stage-/.test(name) || /\.bak-\d+$/.test(name) || /^\.promote-.+\.json$/.test(name));
  const perSlug = slugs.map((slug) => {
    const info = {};
    for (const [key, name] of Object.entries({
      svg: `${slug}.svg`, preview: `${slug}-preview.png`, hires: `${slug}-hires.png`
    })) {
      const file = path.join(OUT, name);
      if (!fs.existsSync(file)) { info[key] = null; continue; }
      info[key] = { bytes: fs.statSync(file).size, sha256: sha(file) };
      if (key !== 'svg') info[key].png = pngSize(file);
    }
    const ok = !!(info.svg && info.svg.bytes > 0 &&
      info.preview && info.preview.png[0] === 1536 && info.preview.png[1] === 960 &&
      info.hires && info.hires.png[0] === 6144 && info.hires.png[1] === 3840);
    return { slug, ok, ...info };
  });
  const report = {
    generatedAt: new Date().toISOString(),
    tree: ROOT,
    scope: 'reproduction helper for the A03 handoff park; not a gate',
    patchedFiles: Object.fromEntries([
      'scripts/lib/atlas-effective-route.js',
      'scripts/atlas-export-sheet.js',
      'scripts/lib/sheet-engine.js'
    ].map((file) => [file, sha(path.join(ROOT, file))])),
    routeSha256: sha(path.join(ROOT, 'karty', 'ishod', 'route.json')),
    slugs, exitCode: run.code, signal: run.signal, durationMs: Date.now() - started,
    stdout: run.stdout.trim(), stderr: run.stderr.trim(),
    leftovers, artifactsInDir: entries.length, perSlug,
    pass: run.code === 0 && !run.signal && perSlug.every((row) => row.ok) && leftovers.length === 0
  };
  console.log(JSON.stringify({
    exitCode: report.exitCode, sheets: slugs.length,
    ok: perSlug.filter((row) => row.ok).length, leftovers, pass: report.pass
  }));
  fs.mkdirSync(EVIDENCE, { recursive: true });
  const file = path.join(EVIDENCE, `${LABEL}.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  console.log('Evidence:', file);
  if (!report.pass) process.exitCode = 1;
})().catch((error) => { console.error(error); server.close(); process.exitCode = 2; });
