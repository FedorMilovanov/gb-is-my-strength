#!/usr/bin/env node
// A07 — one command for the whole verification set.
// Runs every A07 checker against the given repo root and prints one table plus an overall verdict.
// Each checker writes its own JSON next to this file, so the numbers stay auditable.
// Usage: node audit/arena-cohort/2026-12-05/a07-verify-all.mjs [repoRoot]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();

const checks = [
  ['index invariants', 'a07-index-invariants.mjs', 'a07-index-invariants.json', j => j.verdict],
  ['reader keys', 'a07-reader-key-collisions.mjs', 'a07-reader-key-collisions.json',
    j => `${j.verdict} (${j.references} labels -> ${j.distinctLooseKeys} keys, ${j.collisions.length} collisions)`],
  ['anchor targets', 'a07-anchor-target-kind.mjs', 'a07-anchor-target-kind.json',
    j => `${j.verdict} (text ${j.byKind.text?.pairs ?? 0}/${j.distinctPairs}, figure ${j.byKind.figure?.pairs ?? 0}, control ${j.byKind.control?.pairs ?? 0}, container ${j.byKind.container?.pairs ?? 0})`],
  ['index text', 'a07-index-text-integrity.mjs', 'a07-index-text-integrity.json',
    j => `${j.verdict} (urls ${j.urls.verdict}, exact duplicates ${j.duplicates.exactDuplicates})`],
  ['mdx footnotes', 'a07-mdx-footnote-gap.mjs', 'a07-mdx-footnote-gap.json',
    j => `${j.totals.filesWithFootnoteDefinitions} files, ${j.totals.definitions} defs, ${j.totals.canonicalRefs} refs, ${j.totals.coveredPairs} covered, ${j.totals.newPairs} new`],
  ['anchor resolution', 'a07-anchor-resolution.mjs', 'a07-anchor-resolution.json',
    j => `${j.verdict} (${j.counts.distinctRouteAnchorPairs} pairs, unresolved ${j.counts.unresolved})`],
  ['attribution', 'a07-occurrence-attribution.mjs', 'a07-occurrence-attribution.json',
    j => `${j.verdict} (literal ${j.counts.literalMatch}, normalised ${j.counts.matchAfterNormalisation}, metadata ${j.counts.metadataOwned}, not found ${j.counts.notFound})`],
];

const GOOD = /ok|resolve|clean|unique|trace/i;
const rows = [];
let failed = 0;
for (const [label, script, json, summarise] of checks) {
  const scriptPath = path.join(HERE, script);
  if (!fs.existsSync(scriptPath)) { rows.push({ label, status: 'MISSING' }); failed += 1; continue; }
  let status = 'ok';
  try {
    execFileSync(process.execPath, [scriptPath, ROOT], { stdio: 'pipe' });
  } catch (error) {
    status = 'script-exit-nonzero';
    failed += 1;
  }
  const jsonPath = path.join(HERE, json);
  let summary = status;
  if (fs.existsSync(jsonPath)) {
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    summary = summarise(data);
    if (status === 'ok' && !GOOD.test(String(data.verdict || ''))) {
      // A checker may legitimately report findings (collisions, figure anchors) and still be a
      // valid run; only a crash or a missing artefact counts as a failure here.
      status = 'findings';
    }
  }
  rows.push({ label, status, summary });
}

const width = Math.max(...rows.map(r => r.label.length));
for (const row of rows) {
  console.log(`${row.label.padEnd(width)}  ${row.status.padEnd(5)}  ${row.summary ?? ''}`);
}
console.log(`\nroot: ${ROOT}`);
console.log(`overall: ${failed === 0 ? 'all-checkers-ran' : `${failed} checker(s) failed to run`}`);
process.exit(failed === 0 ? 0 : 1);
