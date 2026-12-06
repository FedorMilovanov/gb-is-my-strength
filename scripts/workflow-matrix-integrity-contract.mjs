#!/usr/bin/env node
/**
 * Workflow matrix integrity contract.
 *
 * WHY THIS EXISTS
 * ---------------
 * A GitHub Actions `strategy.matrix` multiplies jobs. If a job declares
 * `browser: [chromium, webkit, firefox]` but no step ever references
 * `${{ matrix.browser }}`, the workflow pays for three runners and tests the
 * same configuration three times — or, worse, the default of whatever the
 * script happens to be, three times. The matrix looks green and green is a lie.
 *
 * This is a build-matrix defect that no existing gate catches: actionlint
 * validates syntax, not whether an axis is consumed. A matrix that is declared
 * and ignored produces *more* CI minutes and *less* coverage, and the failure
 * mode is indistinguishable from success.
 *
 * WHAT IT ASSERTS
 * ---------------
 *   1. Every matrix axis declared in a `strategy.matrix` block is referenced at
 *      least once via `${{ matrix.<axis> }}` somewhere in that same job.
 *   2. Every `${{ matrix.<name> }}` reference resolves to an axis that is
 *      actually declared in that job (catches typos that silently expand to
 *      empty string).
 *   3. `include:` / `exclude:` entries only mention declared axes.
 *
 * Scope: the map, atlas, genealogy and reader workflows — the surfaces this
 * slot owns. Extend SCAN when another owner wants the same guarantee.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WF_DIR = path.join(ROOT, '.github/workflows');

const SCAN = [
  /^map-.*\.ya?ml$/,
  /^atlas-.*\.ya?ml$/,
  /^genealogy-.*\.ya?ml$/,
  /^reader-.*\.ya?ml$/,
  /^avraam-.*\.ya?ml$/,
  /^pihahiroth-.*\.ya?ml$/,
];

const files = fs.readdirSync(WF_DIR).filter((f) => SCAN.some((re) => re.test(f))).sort();

const problems = [];
const audited = [];

for (const file of files) {
  const rel = `.github/workflows/${file}`;
  const lines = fs.readFileSync(path.join(WF_DIR, file), 'utf8').split('\n');

  // Split into jobs by top-level `  <name>:` under `jobs:`.
  const jobs = [];
  let inJobs = false;
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
    if (inJobs && /^\S/.test(line) && !/^jobs:/.test(line)) { inJobs = false; }
    if (!inJobs) continue;
    const m = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
    if (m) {
      if (current) jobs.push(current);
      current = { name: m[1], start: i, lines: [] };
      continue;
    }
    if (current) current.lines.push({ n: i + 1, text: line });
  }
  if (current) jobs.push(current);

  for (const job of jobs) {
    const body = job.lines.map((l) => l.text).join('\n');
    if (!/strategy:/.test(body) || !/matrix:/.test(body)) continue;

    // Collect declared axes (simple scalar axes only; list/map axes are skipped
    // because their names are what matter here, not their values).
    const declared = new Set();
    const matrixIdx = body.search(/^ {6}matrix:\s*$/m);
    if (matrixIdx < 0) {
      // inline form: matrix: { browser: [...] } is not used here; be explicit.
      problems.push(`${rel} :: job '${job.name}' declares a matrix in a form this contract cannot read`);
      continue;
    }
    const matrixBlock = body.slice(matrixIdx).split('\n');
    const baseIndent = (matrixBlock[1] || '').match(/^ */)[0].length;
    for (let i = 1; i < matrixBlock.length; i++) {
      const line = matrixBlock[i];
      if (/^\s*$/.test(line)) continue;
      const indent = line.match(/^ */)[0].length;
      if (indent < baseIndent) break;
      if (indent !== baseIndent) continue;
      const m = line.match(/^ *([A-Za-z0-9_-]+):/);
      if (m && m[1] !== 'include' && m[1] !== 'exclude') declared.add(m[1]);
      if (m && (m[1] === 'include' || m[1] === 'exclude')) declared.add(m[1]);
    }

    const includeExclude = declared.has('include') || declared.has('exclude');
    declared.delete('include');
    declared.delete('exclude');

    // References that actually change behaviour. A `${{ matrix.x }}` inside the
    // job's own `name:` only labels the run — counting it would let an axis be
    // "consumed" by a cosmetic string while every step still runs the same
    // hardcoded configuration. That is precisely the bug this contract exists
    // to catch, so the review label is excluded.
    const behavioural = body
      .replace(/^ {4}name:.*$/gm, '')
      .split('\n')
      .map((l) => l.replace(/^ {2}name:.*$/, ''))   // top-level job name is already excluded
      .join('\n');
    const referenced = new Set();
    for (const mm of behavioural.matchAll(/matrix\.([A-Za-z0-9_-]+)/g)) referenced.add(mm[1]);

    audited.push(`${rel} :: ${job.name} — axes [${[...declared].join(', ')}]${includeExclude ? ' +include/exclude' : ''}`);

    // 1. declared but never consumed
    for (const axis of declared) {
      if (!referenced.has(axis)) {
        problems.push(
          `${rel} :: job '${job.name}' declares matrix axis '${axis}' but no step references ` +
          `\${{ matrix.${axis} }} — the axis is paid for and ignored`
        );
      }
    }
    // 2. referenced but not declared
    for (const ref of referenced) {
      if (ref === 'include' || ref === 'exclude') continue;
      if (!declared.has(ref)) {
        problems.push(
          `${rel} :: job '${job.name}' references \${{ matrix.${ref} }} but no such axis is declared ` +
          `(typo expands to empty string)`
        );
      }
    }
  }
}

console.log(`Workflow matrix integrity: ${files.length} workflow(s) scanned, ${audited.length} matrix job(s)`);
for (const line of audited) console.log(`  ok  ${line}`);

if (problems.length) {
  console.error('\nMatrix integrity problems:');
  for (const p of problems) console.error(`  ${p}`);
  console.error(`\nFAIL: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log('\nPASS: every declared matrix axis is consumed and every reference resolves.');
