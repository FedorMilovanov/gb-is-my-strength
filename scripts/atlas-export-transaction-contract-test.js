#!/usr/bin/env node
'use strict';

// Native process-interruption contract for the product transaction, independent
// of Playwright. All writes and kills are confined to disposable test fixtures.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { spawnSync, spawn } = require('node:child_process');
const { beginExport } = require('./lib/atlas-export-transaction');
const slug = 'ishod';
const names = [`${slug}.svg`, `${slug}-preview.png`, `${slug}-hires.png`];
const lockName = `.lock-${slug}`;
const stageName = `.stage-${slug}`;
const journalName = `.promote-${slug}.json`;

function fixture(missing) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-txn-'));
  for (const name of names) {
    if (!missing || name !== names[1]) fs.writeFileSync(path.join(dir, name), `old ${name}`);
  }
  return dir;
}
function verify(dir, generation, missing) {
  for (const name of names) {
    const file = path.join(dir, name);
    if (generation === 'old' && missing && name === names[1]) assert.ok(!fs.existsSync(file), name);
    else assert.equal(fs.readFileSync(file, 'utf8'), `${generation} ${name}`);
  }
  for (const name of [lockName, stageName, journalName, `${journalName}.tmp`]) {
    assert.ok(!fs.existsSync(path.join(dir, name)), name);
  }
}
function installKill(dir, point) {
  const stage = path.join(dir, stageName);
  const wrap = (method, identify) => {
    const original = fs[method];
    fs[method] = function (...args) {
      const result = original.apply(this, args);
      if (identify(...args) === point) {
        fs.writeSync(1, `KILL:${point}\n`);
        process.kill(process.pid, 'SIGKILL');
      }
      return result;
    };
  };
  wrap('copyFileSync', (from, to) => to.startsWith(stage + path.sep + 'old-')
    ? `backup${names.indexOf(path.basename(from))}` : null);
  wrap('renameSync', (from, to) => {
    if (to === path.join(dir, journalName)) return JSON.parse(fs.readFileSync(to, 'utf8')).phase;
    const index = names.indexOf(path.basename(to));
    if (path.dirname(to) === dir && index >= 0) {
      return `${path.basename(from).startsWith('restore-') ? 'restore' : 'promote'}${index}`;
    }
    return null;
  });
  wrap('rmSync', file => file === stage && fs.existsSync(path.join(dir, journalName)) ? 'cleanup' : null);
}
function worker(dir, action, point) {
  installKill(dir, point);
  const txn = beginExport(dir, slug);
  if (action === 'promote') {
    for (const name of names) fs.writeFileSync(path.join(txn.stage, name), `new ${name}`);
    txn.promote();
  }
  txn.close();
}
const run = (dir, action, point = '') => spawnSync(process.execPath,
  [__filename, 'worker', dir, action, point], { encoding: 'utf8', timeout: 10000 });
function killed(result, point) {
  assert.ifError(result.error);
  assert.equal(result.stdout.trim(), `KILL:${point}`);
  if (process.platform !== 'win32') assert.equal(result.signal, 'SIGKILL');
  else assert.ok(result.status !== 0 || result.signal, 'worker survived');
}
function ok(result) { assert.ifError(result.error); assert.equal(result.status, 0, result.stderr); }
function blocked(result) {
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Export lock exists/);
}
// Only the fixture owner, after waiting for its own child to exit, may unlock.
const unlock = dir => fs.rmSync(path.join(dir, lockName), { recursive: true });
const dispose = dir => fs.rmSync(dir, { recursive: true, force: true });

async function main() {
  let count = 0;
  for (const missing of [false, true]) {
    for (const point of ['backup0', ...(missing ? [] : ['backup1']), 'backup2',
      'prepared', 'promote0', 'promote1', 'promote2', 'committed', 'cleanup']) {
      const dir = fixture(missing);
      try {
        killed(run(dir, 'promote', point), point);
        blocked(run(dir, 'recover'));
        unlock(dir);
        ok(run(dir, 'recover'));
        verify(dir, ['committed', 'cleanup'].includes(point) ? 'new' : 'old', missing);
        count++;
      } finally { dispose(dir); }
    }
    for (const point of ['restore0', ...(missing ? [] : ['restore1']), 'restore2', 'rolledBack', 'cleanup']) {
      const dir = fixture(missing);
      try {
        killed(run(dir, 'promote', 'promote0'), 'promote0');
        unlock(dir);
        killed(run(dir, 'recover', point), point);
        unlock(dir);
        ok(run(dir, 'recover'));
        verify(dir, 'old', missing);
        count++;
      } finally { dispose(dir); }
    }
    const dir = fixture(missing);
    try { ok(run(dir, 'promote')); verify(dir, 'new', missing); count++; }
    finally { dispose(dir); }
  }
  console.log(`PASS ${count} native interruption / publication cases`);

  const dir = fixture(false);
  let holder;
  try {
    holder = spawn(process.execPath, [__filename, 'hold', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((resolve, reject) => {
      holder.stdout.once('data', resolve);
      holder.once('error', reject);
      holder.once('exit', code => reject(new Error(`holder exited ${code}`)));
    });
    blocked(run(dir, 'recover'));
    assert.equal(fs.readFileSync(path.join(dir, stageName, 'active'), 'utf8'), 'active');
    count++;
    console.log('PASS competing writer rejected; active stage preserved');
    const ended = new Promise(resolve => holder.once('exit', resolve));
    holder.kill('SIGKILL');
    await ended;
    blocked(run(dir, 'recover'));
    unlock(dir);
    ok(run(dir, 'recover'));
    verify(dir, 'old', false);
    count++;
    console.log('PASS stale lock fails closed; offline unlock permits recovery');
  } finally {
    if (holder && holder.exitCode === null && holder.signalCode === null) holder.kill();
    dispose(dir);
  }
  const damaged = fixture(false);
  try {
    killed(run(damaged, 'promote', 'promote0'), 'promote0');
    unlock(damaged);
    fs.writeFileSync(path.join(damaged, stageName, 'old-ishod-preview.png'), 'corrupt');
    const before = fs.readFileSync(path.join(damaged, names[0]));
    const rejected = run(damaged, 'recover');
    assert.ifError(rejected.error);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /Export generation mismatch/);
    assert.deepEqual(fs.readFileSync(path.join(damaged, names[0])), before);
    assert.ok(fs.existsSync(path.join(damaged, journalName)));
    assert.ok(fs.existsSync(path.join(damaged, stageName)));
    count++;
    console.log('PASS corrupt backup rejected before mutation; recovery evidence retained');
  } finally { dispose(damaged); }
  console.log(`PASS ${count}/31 export transaction cases`);
}
if (process.argv[2] === 'worker') worker(process.argv[3], process.argv[4], process.argv[5]);
else if (process.argv[2] === 'hold') {
  const txn = beginExport(process.argv[3], slug);
  fs.writeFileSync(path.join(txn.stage, 'active'), 'active');
  console.log('ready');
  setInterval(() => {}, 1000);
} else main().catch(error => { console.error(error); process.exitCode = 1; });
