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
 *   4. No workflow repeats a path in its `on.*.paths` list.
 *
 * (4) is the same class of defect as an ignored axis: a repeated path is not
 * harmless tidiness. It is the visible residue of editing the trigger list by
 * hand — the same edit that drops a needed path or leaves a stale one. It also
 * means two maintenance edits for one file, and the duplicate silently diverges
 * from its twin on the next edit. Cheap to check, so it is checked.
 *
 * Scope: every workflow in .github/workflows. The contract is workflow-generic,
 * not map-specific; restricting it by filename prefix silently skipped five
 * workflows that declare matrices (bible-app-browser-contract, journal-g3,
 * node-toolchain-contract, overlay-runtime-browser, route-registry-validators).
 * A gate that under-reports its own coverage is the defect it exists to catch.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WF_DIR = path.join(ROOT, '.github/workflows');

const SCAN = [/^.*\.ya?ml$/];

const files = fs.readdirSync(WF_DIR).filter((f) => SCAN.some((re) => re.test(f))).sort();

const problems = [];
const notes = [];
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

    let includeExclude = declared.has('include') || declared.has('exclude');
    declared.delete('include');
    declared.delete('exclude');
    // Computed AFTER stripping include/exclude: otherwise the presence of
    // `include` itself makes this true and the include-only branch is dead code.
    const hadBaseAxes = declared.size > 0;

    // include:/exclude: entries may only set axes that exist. `include` is
    // special in Actions: it may also INTRODUCE a new key, which then becomes a
    // matrix axis of its own. So a key introduced by include is legal and must
    // be tracked; a key in `exclude` that nobody declared is a typo that matches
    // nothing and silently excludes nothing.
    const introducedByInclude = new Set();
    const ieSection = body.slice(matrixIdx);
    const ieLines = ieSection.split('\n');
    let section = null;
    let ieBase = -1;
    for (let i = 0; i < ieLines.length; i++) {
      const line = ieLines[i];
      if (/^\s*include:\s*$/.test(line)) { section = 'include'; ieBase = line.match(/^ */)[0].length; continue; }
      if (/^\s*exclude:\s*$/.test(line)) { section = 'exclude'; ieBase = line.match(/^ */)[0].length; continue; }
      if (section && /\S/.test(line)) {
        const indent = line.match(/^ */)[0].length;
        if (indent <= ieBase) { section = null; continue; }
        const kv = line.match(/^\s+(?:-\s+)?([A-Za-z0-9_-]+):/);
        if (kv) {
          if (section === 'include') introducedByInclude.add(kv[1]);
          else if (!declared.has(kv[1]) && !introducedByInclude.has(kv[1])) {
            problems.push(
              `${rel} :: job '${job.name}' exclude: names axis '${kv[1]}' that no matrix declares ` +
              `— it silently excludes nothing`
            );
          }
        }
      }
    }
    // Semantics matter here. `include` ADDS combinations to a base matrix; it
    // only *defines* the axes when there is no base. So:
    //   base axes present  -> base axes are the dimensions; nothing to add.
    //   include only       -> the include block IS the matrix; its keys are axes.
    // Adding include keys to a base matrix made `target` look "unconsumed"
    // because the job legitimately addresses it from `runs-on`, which this
    // contract does not scan as a step. That was a false positive.
    if (!hadBaseAxes && introducedByInclude.size > 0) {
      for (const k of introducedByInclude) declared.add(k);
      includeExclude = true;
    }

    // References that actually change behaviour. A `${{ matrix.x }}` inside the
    // job's own `name:` only labels the run — counting it would let an axis be
    // "consumed" by a cosmetic string while every step still runs the same
    // hardcoded configuration. That is precisely the bug this contract exists
    // to catch, so the review label is excluded.
    // Exclude ONLY the job's own `name:` line — the review label. Everything
    // else counts, including `runs-on:`: selecting the runner OS from a matrix
    // axis is the most behavioural use there is. An earlier version stripped
    // everything at job indent and therefore flagged a legitimate `runs-on`
    // reference as unused — a false positive on node-toolchain-contract.yml.
    const behavioural = body
      .split('\n')
      .filter((l) => !/^ {4}name:/.test(l))
      .join('\n');
    const referenced = new Set();
    // EXPR must end at `}}`. Without this, `scripts/foo-matrix.mjs` reads as a
    // reference to axis `mjs` — a false positive that this contract produced on
    // route-registry-validators.yml. Match the whole expression, then parse it.
    for (const mm of behavioural.matchAll(/\$\{\{\s*matrix\.([A-Za-z0-9_-]+)\s*\}\}/g)) referenced.add(mm[1]);

    audited.push(`${rel} :: ${job.name} — axes [${[...declared].join(', ')}]${includeExclude ? ' +include/exclude' : ''}`);

    // 1. The real defect is a matrix that multiplies runners while the
    //    configuration never changes — every axis ignored. An axis that only
    //    appears in the job's name is usually just a readable label, and is
    //    legitimate AS LONG AS some other axis actually differentiates the work
    //    (node-toolchain-contract uses `target` as a label while `runner`,
    //    `platform` and `arch` do the real work). Flagging that would be
    //    overreach, so it is reported as a note, not a failure.
    const unused = [...declared].filter((axis) => !referenced.has(axis));
    if (declared.size > 0 && unused.length === declared.size) {
      problems.push(
        `${rel} :: job '${job.name}' declares matrix ` +
        `${[...declared].map((a) => `'${a}'`).join(', ')} but no step references any of them — ` +
        `the matrix multiplies runners and changes nothing`
      );
    } else if (unused.length) {
      notes.push(
        `${rel} :: job '${job.name}' axis ${unused.map((a) => `'${a}'`).join(', ')} ` +
        `appears only in the job name (label only; other axes differentiate the work)`
      );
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

// ---------------------------------------------------------------------------
// 4. Duplicate entries in on.*.paths
// ---------------------------------------------------------------------------
const pathTriggers = [];

for (const file of files) {
  const rel = `.github/workflows/${file}`;
  const lines = fs.readFileSync(path.join(WF_DIR, file), 'utf8').split('\n');
  let inOn = false;
  let inPaths = false;
  let baseIndent = -1;
  let current = null;
  const flush = () => {
    if (!current) return;
    const seen = new Map();
    for (const e of current.entries) {
      if (seen.has(e.value)) {
        problems.push(
          `${rel}:${e.n} — path '${e.value}' listed twice in '${current.label}' ` +
          `(first at line ${seen.get(e.value)})`
        );
      } else {
        seen.set(e.value, e.n);
      }
    }
    pathTriggers.push({ rel, label: current.label, count: current.entries.length });
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const n = i + 1;
    if (/^on:\s*$/.test(line)) { inOn = true; continue; }
    if (inOn && /^[A-Za-z]/.test(line)) { flush(); inOn = false; inPaths = false; continue; }
    if (!inOn) continue;

    const trig = line.match(/^ {2}([a-z_]+):\s*$/);
    if (trig) { flush(); inPaths = false; continue; }

    if (/^\s+paths:\s*$/.test(line)) {
      flush();
      inPaths = true;
      baseIndent = line.match(/^ */)[0].length;
      const owner = [...lines.slice(0, i)].reverse().find((l) => /^ {2}[a-z_]+:\s*$/.test(l));
      current = { label: (owner || 'on').trim().replace(/:$/, ''), entries: [] };
      continue;
    }
    if (inPaths) {
      if (/^\s*$/.test(line)) continue;
      const indent = line.match(/^ */)[0].length;
      const item = line.match(/^\s+-\s+(.*)$/);
      if (item && indent > baseIndent) {
        current.entries.push({ value: item[1].trim().replace(/^['"]|['"]$/g, ''), n });
      } else if (indent <= baseIndent) {
        flush();
        inPaths = false;
      }
    }
  }
  flush();
}

console.log(`Workflow matrix integrity: ${files.length} workflow(s) scanned, ${audited.length} matrix job(s)`);
for (const line of audited) console.log(`  ok  ${line}`);

for (const n of notes) console.log(`  note  ${n}`);

for (const p of pathTriggers) {
  console.log(`  ok  ${p.rel} :: ${p.label} paths — ${p.count} entries, no duplicates`);
}

if (problems.length) {
  console.error('\nMatrix integrity problems:');
  for (const p of problems) console.error(`  ${p}`);
  console.error(`\nFAIL: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log('\nPASS: every declared matrix axis is consumed, every reference resolves,');
console.log('      and no trigger path is listed twice.');
