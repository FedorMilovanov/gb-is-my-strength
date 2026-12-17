#!/usr/bin/env node
/**
 * a07-data-surface-census.mjs — round 71 measurement.
 *
 * Question: `dist/data` is copied wholesale from `data/` (minus `data/bible`)
 * and `robots.txt` says `Allow: /data/*.json`. So whatever sits there is a
 * public surface. How much of it does the built site actually read?
 *
 * For every file under dist/data we look for a consumer signal inside the
 * shipped HTML/JS (excluding dist/data itself):
 *   - path      : the literal "/data/<rel>" appears
 *   - template  : the parent directory path appears (dynamic filename)
 *   - basename  : the bare file name appears (weaker, may be a coincidence)
 *   - none      : no signal at all
 * We also flag files whose names look like internal engineering artifacts and
 * scan the payload for absolute build paths.
 *
 * Usage: node a07-data-surface-census.mjs --dist=/tmp/dist71/dist [--json]
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, basename, dirname } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};
const dist = flag('dist', '/tmp/dist71/dist');
const repo = flag('repo', null);
const asJson = flag('json', false) === true;

const dataRoot = join(dist, 'data');

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
  return out;
}

const dataFiles = walk(dataRoot).map(abs => ({
  abs,
  rel: relative(dist, abs).split('\\').join('/'),
  bytes: statSync(abs).size,
}));

// ---- consumer corpus: shipped HTML/JS, never dist/data itself -------------
const shipped = walk(dist).filter(abs => !abs.startsWith(dataRoot) && /\.(html|js|mjs|json|txt|xml)$/.test(abs));
const corpus = shipped.map(abs => readFileSync(abs, 'utf8')).join('\n');

// ---- classify -------------------------------------------------------------
const INTERNAL_NAME = /(baseline|inventory|roadmap|matrix|wave\d|draft|migration|audit|contract|report|ledger|provenance|gate|patch|todo|wip)/i;

const rows = dataFiles.map(f => {
  const dir = dirname(f.rel) + '/';
  const bytes = f.bytes;
  const exact = corpus.includes(`/${f.rel}`);
  // Root-level files sit in `/data/`, and that prefix appears everywhere, so a
  // directory hit only counts as a consumer signal for nested files.
  const nested = f.rel.split('/').length > 2;
  const template = !exact && nested && corpus.includes(`/${dir}`);
  const base = !exact && !template && corpus.includes(basename(f.rel));
  return {
    rel: f.rel,
    bytes,
    signal: exact ? 'path' : template ? 'template' : base ? 'basename' : 'none',
    internalName: INTERNAL_NAME.test(basename(f.rel)) || INTERNAL_NAME.test(dir),
  };
});

const sum = list => list.reduce((n, r) => n + r.bytes, 0);
const by = key => {
  const out = {};
  for (const r of rows) {
    const k = typeof key === 'function' ? key(r) : r[key];
    out[k] = out[k] || { files: 0, bytes: 0 };
    out[k].files++;
    out[k].bytes += r.bytes;
  }
  return out;
};

// ---- is an unread file at least named by the build machinery? -------------
let repoCorpus = null;
if (repo) {
  const codeFiles = [];
  const gather = dir => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) { if (!/node_modules|\.git|dist/.test(abs)) gather(abs); continue; }
      if (/\.(js|mjs|cjs|ts|tsx|astro|json|yml|yaml|md)$/.test(entry.name)) codeFiles.push(abs);
    }
  };
  for (const part of ['scripts', 'src', 'tests', 'config']) gather(join(repo, part));
  repoCorpus = codeFiles.map(abs => readFileSync(abs, 'utf8')).join('\n');
}
for (const r of rows) {
  r.buildRef = r.signal === 'none' && repoCorpus
    ? repoCorpus.includes(basename(r.rel))
    : false;
}

const orphans = rows.filter(r => r.signal === 'none');
const internalOrphans = orphans.filter(r => r.internalName);

// ---- absolute build paths anywhere in the public data ---------------------
const pathHits = [];
for (const f of dataFiles) {
  if (!/\.(json|md|txt|csv)$/.test(f.abs)) continue;
  const text = readFileSync(f.abs, 'utf8');
  for (const m of text.matchAll(/\/home\/[A-Za-z0-9._-]+\/[A-Za-z0-9._\/-]+/g)) {
    pathHits.push({ file: f.rel, hit: m[0] });
    break;
  }
}

const report = {
  dist,
  totals: { files: rows.length, bytes: sum(rows) },
  bySignal: by('signal'),
  bySignalBytesPct: Object.fromEntries(Object.entries(by('signal')).map(([k, v]) => [k, +(100 * v.bytes / sum(rows)).toFixed(1)])),
  byTopDir: Object.fromEntries(Object.entries(by(r => r.rel.split('/')[1] ?? '(root)'))
    .sort((a, b) => b[1].bytes - a[1].bytes)
    .slice(0, 15)),
  internalNames: { files: rows.filter(r => r.internalName).length, bytes: sum(rows.filter(r => r.internalName)) },
  orphanTop: orphans.sort((a, b) => b.bytes - a.bytes).slice(0, 15).map(r => ({ rel: r.rel, kb: +(r.bytes / 1024).toFixed(1), internal: r.internalName })),
  internalOrphanTop: internalOrphans.sort((a, b) => b.bytes - a.bytes).slice(0, 20).map(r => ({ rel: r.rel, kb: +(r.bytes / 1024).toFixed(1) })),
  absolutePathFiles: { files: pathHits.length, sample: pathHits.slice(0, 8) },
  orphans: {
    total: { files: orphans.length, bytes: sum(orphans) },
    namedByBuild: { files: orphans.filter(r => r.buildRef).length, bytes: sum(orphans.filter(r => r.buildRef)) },
    unknownToEverything: {
      files: orphans.filter(r => !r.buildRef).length,
      bytes: sum(orphans.filter(r => !r.buildRef)),
      top: orphans.filter(r => !r.buildRef).sort((a, b) => b.bytes - a.bytes).slice(0, 12)
        .map(r => ({ rel: r.rel, kb: +(r.bytes / 1024).toFixed(1) })),
    },
  },
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const r = report;
  console.log(`dist/data        ${r.totals.files} files, ${(r.totals.bytes / 1048576).toFixed(2)} MB`);
  console.log('consumer signal  ' + Object.entries(r.bySignal).map(([k, v]) => `${k} ${v.files} (${r.bySignalBytesPct[k]}% bytes)`).join('  |  '));
  console.log(`internal names   ${r.internalNames.files} files, ${(r.internalNames.bytes / 1024).toFixed(0)} KB`);
  console.log(`abs build paths  ${r.absolutePathFiles.files} files`);
  console.log(`orphans          ${r.orphans.total.files} files / ${(r.orphans.total.bytes / 1048576).toFixed(2)} MB; named by build code ${r.orphans.namedByBuild.files}, unknown to everything ${r.orphans.unknownToEverything.files} / ${(r.orphans.unknownToEverything.bytes / 1048576).toFixed(2)} MB`);
  console.log('\nbiggest orphans:');
  for (const o of r.orphanTop) console.log(`  ${String(o.kb).padStart(8)} KB  ${o.rel}${o.internal ? '  [internal-looking]' : ''}`);
}
