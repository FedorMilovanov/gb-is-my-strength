#!/usr/bin/env node
/**
 * Test-wiring contract (WAVE 2 — test completeness).
 *
 * A contract/test script that nothing in CI can reach is a false inventory:
 * it exists, looks like coverage, and never gates a merge. This contract
 * asserts that every scripts/** file whose name marks it as a contract/test
 * is either
 *   (a) reachable from an entry point (.github/workflows/*.yml text or
 *       package.json scripts), directly or transitively through other
 *       reachable scripts (import/require/path composition, with or without
 *       a file extension), or
 *   (b) explicitly allowlisted in data/test-wiring-allowlist.json with a
 *       non-empty reason (stale allowlist entries fail the contract).
 *
 * Negative controls:
 *   1. add a new unwired scripts/foo-contract-test.mjs -> FAIL (listed);
 *   2. remove an allowlisted path -> FAIL (unwired);
 *   3. leave a removed/renamed path in the allowlist -> FAIL (stale).
 *
 * Env overrides (used by the negative controls):
 *   TEST_WIRING_ALLOWLIST — alternate allowlist JSON path.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWLIST = process.env.TEST_WIRING_ALLOWLIST
  ? path.resolve(process.env.TEST_WIRING_ALLOWLIST)
  : path.join(ROOT, 'data', 'test-wiring-allowlist.json');
const SCRIPTS_DIR = path.join(ROOT, 'scripts');
const ENTRY_EXTS = new Set(['.mjs', '.cjs', '.js']);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (ENTRY_EXTS.has(path.extname(name))) out.push(full);
  }
  return out;
}

const universe = walk(SCRIPTS_DIR).map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
const isTestLike = (rel) => /contract|test/.test(path.basename(rel));

// Entry points: workflow YAML text + package.json script bodies.
let entryText = '';
const wfDir = path.join(ROOT, '.github', 'workflows');
for (const name of fs.readdirSync(wfDir)) {
  if (/\.ya?ml$/.test(name)) entryText += fs.readFileSync(path.join(wfDir, name), 'utf8') + '\n';
}
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
entryText += JSON.stringify(pkg.scripts || {});

function mentions(text, relPath) {
  const base = path.basename(relPath);
  if (text.includes(base)) return true;
  const stem = base.slice(0, base.lastIndexOf('.'));
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`).test(text);
}

// Reachability fixpoint from entry points.
const reachable = new Set(universe.filter((rel) => mentions(entryText, rel)));
let changed = true;
while (changed) {
  changed = false;
  for (const rel of [...reachable]) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const other of universe) {
      if (reachable.has(other)) continue;
      if (mentions(text, other)) {
        reachable.add(other);
        changed = true;
      }
    }
  }
}

// Allowlist validation.
const problems = [];
let allowlist = { entries: [] };
if (!fs.existsSync(ALLOWLIST)) {
  problems.push(`allowlist missing: ${path.relative(ROOT, ALLOWLIST)}`);
} else {
  allowlist = JSON.parse(fs.readFileSync(ALLOWLIST, 'utf8'));
  const seen = new Set();
  for (const entry of allowlist.entries || []) {
    if (typeof entry.path !== 'string' || !entry.path) {
      problems.push(`allowlist entry without path: ${JSON.stringify(entry)}`);
      continue;
    }
    if (seen.has(entry.path)) problems.push(`duplicate allowlist entry: ${entry.path}`);
    seen.add(entry.path);
    if (typeof entry.reason !== 'string' || !entry.reason.trim()) {
      problems.push(`allowlist entry without reason: ${entry.path}`);
    }
    if (!fs.existsSync(path.join(ROOT, entry.path))) {
      problems.push(`stale allowlist entry (file missing): ${entry.path}`);
    } else if (!isTestLike(entry.path)) {
      problems.push(`allowlist entry is not a contract/test script: ${entry.path}`);
    }
    if (!universe.includes(entry.path)) {
      problems.push(`allowlist entry outside scripts/**: ${entry.path}`);
    }
  }
}

const allowed = new Set((allowlist.entries || []).map((e) => e.path));
const unwired = universe
  .filter((rel) => isTestLike(rel) && !reachable.has(rel) && !allowed.has(rel))
  .sort();
for (const rel of unwired) {
  problems.push(
    `contract/test script not reachable from CI and not allowlisted: ${rel} ` +
      `(wire it into a workflow/package.json script or add an allowlist entry with a reason)`,
  );
}

if (problems.length) {
  console.error('TEST WIRING CONTRACT: FAIL');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const testLike = universe.filter(isTestLike).length;
console.log(
  `TEST WIRING CONTRACT: PASS (${testLike} contract/test script(s); ` +
    `${testLike - allowed.size} CI-reachable, ${allowed.size} allowlisted)`,
);
