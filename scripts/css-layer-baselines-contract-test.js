#!/usr/bin/env node
/*
 * css-layer-baselines-contract-test.js — ratchet contract for
 * SYS-CSS-CASCADE-GOVERNANCE: per-root layered floors are enforced, genesis
 * floors can only move up, schema errors fail closed.
 */
'use strict';
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const VALIDATOR = path.join(ROOT, 'scripts', 'css-layer-validator.js');

function writeFixture(dir, layeredChars, unlayeredChars) {
  const file = path.join(dir, 'fixture.css');
  const layered = `@layer components{${'.a{color:red}'.repeat(Math.ceil(layeredChars / 13)).slice(0, layeredChars)}}`;
  const unlayered = '.b{color:blue}'.repeat(Math.ceil(unlayeredChars / 15)).slice(0, unlayeredChars);
  fs.writeFileSync(file, `${layered}\n${unlayered}\n`);
  return file;
}

function run(cwd, args) {
  return cp.spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'css-layer-validator.js'), ...args], {
    cwd,
    encoding: 'utf8',
  });
}

// 1. Fixture above the explicit floor → PASS
let dir = fs.mkdtempSync(path.join(os.tmpdir(), 'css-ratchet-'));
let css = writeFixture(dir, 600, 400); // 60% layered
let result = run(dir, [css, '--single', '--floor=50']);
assert.equal(result.status, 0, `above floor must pass: ${result.stdout}${result.stderr}`);
assert.match(result.stdout, /ratchet floor 50%: OK/);

// 2. Fixture below the explicit floor → FAIL (negative witness: the ratchet bites)
result = run(dir, [css, '--single', '--floor=70']);
assert.equal(result.status, 1, `below floor must fail: ${result.stdout}`);
assert.match(result.stdout, /under the ratchet floor 70%/);

// 3. Invalid floor value → exit 2
result = run(dir, [css, '--single', '--floor=abc']);
assert.equal(result.status, 2, `invalid floor must exit 2: ${result.status}`);

// 4. Malformed baselines file in a repo-like cwd → exit 2 (fail closed)
dir = fs.mkdtempSync(path.join(os.tmpdir(), 'css-ratchet-'));
fs.mkdirSync(path.join(dir, 'css'));
fs.mkdirSync(path.join(dir, 'data'));
css = writeFixture(dir, 600, 400);
fs.writeFileSync(path.join(dir, 'data', 'css-cascade-baselines.json'), '{ not json');
result = run(dir, [css, '--single']);
assert.equal(result.status, 2, `malformed baselines must exit 2: ${result.status}`);
assert.match(result.stderr, /invalid JSON/);

// 5. Baselines root unknown to the governed set → exit 2
fs.writeFileSync(path.join(dir, 'data', 'css-cascade-baselines.json'), JSON.stringify({
  schemaVersion: 1,
  roots: {
    'css/site.css': { layeredFloorPct: 18.0, importantCeiling: 200 },
    'css/home.css': { layeredFloorPct: 35.3, importantCeiling: 52 },
    'css/floating-cluster.css': { layeredFloorPct: 10.1, importantCeiling: 524 },
    'css/rogue.css': { layeredFloorPct: 1.0, importantCeiling: 0 },
  },
}));
result = run(dir, [css, '--single']);
assert.equal(result.status, 2, `rogue baseline root must exit 2: ${result.status}`);
assert.match(result.stderr, /not a governed @layer root/);

// 6. Real governed roots pass their ratchet floors (current repo state)
for (const [file, floor] of [['css/site.css', 18.0], ['css/home.css', 35.3], ['css/floating-cluster.css', 10.1]]) {
  result = run(ROOT, [file, '--single']);
  assert.equal(result.status, 0, `${file} must pass its floor ${floor}: ${result.stdout}${result.stderr}`);
  assert.match(result.stdout, new RegExp(`ratchet floor ${String(floor).replace('.', '\\.')}%: OK`));
}

// 7. A governed root below its floor fails even when the ceiling passes
// (negative witness against a synthetic regression of the real file)
dir = fs.mkdtempSync(path.join(os.tmpdir(), 'css-ratchet-'));
const regressed = path.join(dir, 'site-like.css');
const site = fs.readFileSync(path.join(ROOT, 'css', 'site.css'), 'utf8');
fs.writeFileSync(regressed, `${site}\n${'.x{color:red}'.repeat(5000)}\n`); // dilutes layered %
result = run(dir, [regressed, '--single', '--floor=18.0']);
assert.equal(result.status, 1, `diluted layering must fail the 18.0 floor: ${result.stdout.slice(-200)}`);


/*
 * Project-level witnesses use real governed CSS, copied to an isolated
 * fixture. No source CSS or working-tree bytes are changed.
 */
const governedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'css-priority-ratchet-'));
try {
  const governed = ['css/site.css', 'css/home.css', 'css/floating-cluster.css'];
  const registry = 'data/css-cascade-baselines.json';
  for (const file of [...governed, registry]) {
    const target = path.join(governedDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(ROOT, file), target);
  }
  const registryFile = path.join(governedDir, registry);
  const original = fs.readFileSync(registryFile);
  const caps = JSON.parse(original).roots;
  const projectArgs = ['css/site.css', '--ceiling=200'];
  const siteFile = path.join(governedDir, 'css/site.css');

  function count(file) {
    return (fs.readFileSync(file, 'utf8').match(/!important/g) || []).length;
  }
  function exceed(file) {
    const target = path.join(governedDir, file);
    const cap = caps[file].importantCeiling;
    const additions = cap - count(target) + 1;
    assert.ok(additions > 0, 'positive control must be within its ceiling');
    fs.appendFileSync(target, '\n@layer components {' + '.priority-negative{color:red!important}'.repeat(additions) + '}\n');
    return '!important count ' + (cap + 1) + ' exceeds ceiling ' + cap;
  }

  // 8. Positive project control: every existing root has an effective cap.
  result = run(governedDir, projectArgs);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const file of governed) {
    const single = run(governedDir, [file, '--single']);
    assert.equal(single.status, 0, single.stdout + single.stderr);
    assert.match(single.stdout, /!important ceiling \d+: OK/);
  }

  // 9. Home's first excess priority fails the actual project command.
  const homeMessage = exceed('css/home.css');
  result = run(governedDir, projectArgs);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(result.stdout.includes(homeMessage), result.stdout);
  fs.copyFileSync(path.join(ROOT, 'css/home.css'), path.join(governedDir, 'css/home.css'));

  // 10. Neither --single nor a larger explicit ceiling may bypass the cap.
  const siteMessage = exceed('css/site.css');
  for (const args of [['css/site.css', '--single'], ['css/site.css', '--single', '--ceiling=999']]) {
    result = run(governedDir, args);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.ok(result.stdout.includes(siteMessage), result.stdout);
  }
  fs.copyFileSync(path.join(ROOT, 'css/site.css'), siteFile);

  // 11. Missing, null, non-integer, negative and loosened ceilings fail closed.
  for (const bad of [undefined, null, '200', 1.5, -1, 201]) {
    const data = JSON.parse(original);
    data.roots['css/site.css'].importantCeiling = bad;
    fs.writeFileSync(registryFile, JSON.stringify(data));
    result = run(governedDir, projectArgs);
    assert.equal(result.status, 2, String(bad) + ': ' + result.stdout + result.stderr);
    assert.match(result.stderr, /importantCeiling/);
  }
  fs.writeFileSync(registryFile, original);

  // 12. The canonical registry may tighten a cap; the old CLI flag cannot undo it.
  if (count(siteFile) === 0) {
    fs.appendFileSync(siteFile, '\n@layer components { .priority-negative{color:red!important} }\n');
  }
  const measured = count(siteFile);
  const tighter = JSON.parse(original);
  tighter.roots['css/site.css'].importantCeiling = measured - 1;
  fs.writeFileSync(registryFile, JSON.stringify(tighter));
  result = run(governedDir, projectArgs);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(result.stdout.includes('!important count ' + measured + ' exceeds ceiling ' + (measured - 1)), result.stdout);
  fs.copyFileSync(path.join(ROOT, 'css/site.css'), siteFile);
  fs.writeFileSync(registryFile, original);

  // 13. A newly discovered top-level layer root must be registered.
  const unregistered = path.join(governedDir, 'css/priority-unregistered.css');
  fs.writeFileSync(unregistered, '@layer components { .x {color:red} }');
  for (const args of [projectArgs, ['css/priority-unregistered.css', '--single']]) {
    result = run(governedDir, args);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /Discovered @layer root lacks a cascade baseline/);
  }
  fs.unlinkSync(unregistered);

  // 14. An isolated governed file without a registry is not a legacy fixture.
  fs.unlinkSync(siteFile);
  fs.unlinkSync(registryFile);
  result = run(governedDir, ['css/home.css', '--single']);
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /governed root css\/home\.css lacks a baseline/);

  // 15. Malformed explicit limits are rejected, not parsed as partial integers.
  result = run(ROOT, ['css/site.css', '--single', '--ceiling=200junk']);
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /Invalid --ceiling value/);
} finally {
  fs.rmSync(governedDir, { recursive: true, force: true });
}

console.log('PASS css layer baselines contract test (15 groups, incl. priority and discovery negative witnesses)');
