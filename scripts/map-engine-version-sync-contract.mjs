#!/usr/bin/env node
/**
 * MapEngine version-sync contract.
 *
 * WHY THIS EXISTS
 * ---------------
 * `karty/_engine/map-engine.js` declares its release identity in exactly two
 * places inside the engine itself:
 *
 *   line 2   doc header:  `map-engine.js v0.60`
 *   near end `version:'0.60.0',buildDate:'2026-09-15'`
 *
 * Six independent consumers in this repository assert that identity with their
 * own hardcoded literals. Nothing derives it. So every engine release requires
 * a manual sweep of six files across three directories — and a missed file
 * fails a CI gate that has no obvious relationship to the engine change.
 *
 * That is the root cause of the PR #2454 red: the engine was bumped to 0.61.0,
 * two consumers were updated, four were not, and three gates failed for a
 * reason unrelated to the change's actual semantics.
 *
 * WHAT IT ASSERTS
 * ---------------
 *   1. The engine's two self-declarations agree with each other.
 *   2. Every consumer that pins the engine version pins that same version.
 *   3. The consumer inventory is complete — a NEW hardcoded pin anywhere in the
 *      scanned surfaces fails this contract until it is registered here, so the
 *      class of defect cannot silently return through a freshly added file.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 * It never rewrites 0.60.0 to 0.61.0. Syncing an assertion to code and proving
 * the assertions still describe the code are different acts; this contract only
 * does the second. It cannot make a semantically wrong gate pass — it only
 * makes version drift *legible* and force it to be an explicit, one-place
 * decision instead of a six-file scavenger hunt.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = 'karty/_engine/map-engine.js';

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ---------------------------------------------------------------------------
// 1. Engine self-declaration
// ---------------------------------------------------------------------------
const engine = read(ENGINE);

const header = engine.match(/map-engine\.js v(\d+\.\d+(?:\.\d+)?)/);
if (!header) throw new Error(`version-sync: ${ENGINE} has no 'map-engine.js vX.Y' doc header`);
const headerVersion = header[1];

const runtime = engine.match(/version:'(\d+\.\d+\.\d+)',buildDate:'(\d{4}-\d{2}-\d{2})'/);
if (!runtime) throw new Error(`version-sync: ${ENGINE} has no version:'X.Y.Z',buildDate:'...' declaration`);
const [, runtimeVersion, buildDate] = runtime;

// A two-part pin names a release line; a three-part pin names an exact release.
function matchesRelease(pin, runtime) {
  if (/^\d+\.\d+$/.test(pin)) return pin === runtime.split('.').slice(0, 2).join('.');
  return pin === runtime;
}

for (const [pin, expected] of [['0.60', true], ['0.60.0', true], ['0.60.9', false], ['0.6', false], ['0.600', false], ['1.60.0', false]]) {
  assert.equal(matchesRelease(pin, '0.60.0'), expected, `release comparison: ${pin}`);
}

if (!matchesRelease(headerVersion, runtimeVersion)) {
  throw new Error(
    `version-sync: engine self-declarations disagree — header v${headerVersion} vs runtime ${runtimeVersion}`
  );
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(buildDate)) {
  throw new Error(`version-sync: malformed buildDate '${buildDate}'`);
}

// ---------------------------------------------------------------------------
// 2. Registered consumers — every hardcoded pin in the repo
// ---------------------------------------------------------------------------
// A consumer is { file, kind }. `exists:false` documents a consumer that is
// currently ABSENT so that its later introduction must be a deliberate act.
const CONSUMERS = [
  { file: 'scripts/map-capabilities-contract-test.js', kind: 'js' },
  { file: 'scripts/map-archaeology-projection-contract-test.mjs', kind: 'js' },
  { file: 'scripts/map-layers-theme-regression-test.js', kind: 'js' },
  { file: 'scripts/map-authored-paths-browser-test.js', kind: 'js' },
  { file: 'scripts/avraam-map-audit.js', kind: 'js' },
  { file: '.github/workflows/map-keyboard-contract.yml', kind: 'yaml' },
];

const failures = [];
const ok = [];

for (const { file, kind } of CONSUMERS) {
  const abs = path.join(ROOT, file);
  if (!fs.existsSync(abs)) {
    failures.push(`${file}: registered consumer is missing`);
    continue;
  }
  const source = read(file);
  // Inspect only engine declarations in workflow code, not Node/action versions.
  const src = kind === 'yaml'
    ? source.split('\n').filter((line) => /map-engine\.js v|buildDate:/.test(line)).join('\n')
    : source;

  // Version pins appear as '0.60.0' / "0.60.0" / v0.60 / '2026-09-15'.
  const pinned = new Set();
  for (const m of src.matchAll(/['"](\d+\.\d+\.\d+)['"]/g)) pinned.add(m[1]);
  for (const m of src.matchAll(/\bv(\d+\.\d+(?:\.\d+)?)\b/g)) pinned.add(m[1]);
  for (const m of src.matchAll(/buildDate:\s*['"](\d{4}-\d{2}-\d{2})['"]/g)) pinned.add(m[1]);

  const engineVersions = [...pinned].filter((v) => /^\d+\.\d+(\.\d+)?$/.test(v));
  const dates = [...pinned].filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));

  if (!engineVersions.length && !dates.length) {
    failures.push(`${file}: registered consumer has no release pin`);
    continue;
  }

  for (const v of engineVersions) {
    const matchesRuntime = matchesRelease(v, runtimeVersion);
    if (!matchesRuntime) {
      failures.push(`${file}: pins engine '${v}' but engine declares '${runtimeVersion}'`);
    }
  }
  for (const d of dates) {
    if (d !== buildDate) {
      failures.push(`${file}: pins buildDate '${d}' but engine declares '${buildDate}'`);
    }
  }
  if (engineVersions.length || dates.length) {
    ok.push(`${file}: pins ${[...engineVersions, ...dates].sort().join(', ')}`);
  }
}

// ---------------------------------------------------------------------------
// 3. Inventory completeness — catch a NEW unregistered hardcoded pin
// ---------------------------------------------------------------------------
const SCAN_ROOTS = ['scripts', '.github/workflows', 'src/components/karty'];
const registered = new Set(CONSUMERS.map((c) => c.file));
const unregistered = [];

const walk = (rel) => {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const childRel = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) { walk(childRel); continue; }
    if (!/\.(js|mjs|cjs|yml|yaml|astro)$/.test(entry.name)) continue;
    // Never scan this contract itself: its own documentation quotes the pin
    // patterns it exists to detect.
    if (registered.has(childRel)) continue;
    if (childRel === 'scripts/map-engine-version-sync-contract.mjs') continue;
    const src = read(childRel);

    // A file that IMPORTS the engine is a consumer by definition, whether or not
    // it happens to put the version on the same line as the word "MapEngine".
    // The old rule required both on one line, so
    //     const MapEngine = require('../karty/_engine/map-engine.js');
    //     const EXPECTED_VERSION = '0.60.0';
    // slipped through unregistered. Confirmed by control, now closed.
    // Importing alone is not a pin: map-initial-state-*.js import the engine and
    // never assert its version, and flagging them would be noise that trains
    // people to ignore the contract. The signal is import AND a version literal.
    // Two independent names/lines is still a consumer.
    const importsEngine = /require\(\s*['"][^'"]*map-engine\.js['"]\s*\)|from\s+['"][^'"]*map-engine\.js['"]/.test(src);
    const hasVersionLiteral = /['"]0\.\d+\.\d+['"]|\bv0\.\d+\b|buildDate\s*:/.test(src);
    if (importsEngine && hasVersionLiteral && !registered.has(childRel)) {
      unregistered.push(`${childRel}: imports ${ENGINE} and carries a version literal but is not a registered consumer`);
      continue;
    }

    // Otherwise, count a pin only when the version sits next to engine vocabulary,
    // so unrelated semvers elsewhere in the tree are not false positives.
    for (const line of src.split('\n')) {
      if (!/MapEngine|map-engine/.test(line)) continue;
      if (/['"]0\.\d+\.\d+['"]|\bv0\.\d+\b|buildDate:/.test(line)) {
        unregistered.push(`${childRel}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
};
for (const root of SCAN_ROOTS) walk(root);

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
console.log(`MapEngine version-sync contract`);
console.log(`  engine header      : v${headerVersion}`);
console.log(`  engine runtime     : ${runtimeVersion} (${buildDate})`);
console.log(`  registered consumers: ${CONSUMERS.length}`);
for (const line of ok) console.log(`    ok  ${line}`);

if (unregistered.length) {
  console.error('\nUNREGISTERED version pins — add them to CONSUMERS or remove the pin:');
  for (const line of unregistered) console.error(`  ${line}`);
}
if (failures.length) {
  console.error('\nVersion drift detected:');
  for (const line of failures) console.error(`  ${line}`);
}
if (failures.length || unregistered.length) {
  console.error(
    `\nFAIL: ${failures.length} drift(s), ${unregistered.length} unregistered pin(s).`
  );
  process.exit(1);
}
console.log('\nPASS: engine self-declaration consistent and all registered consumers agree.');
