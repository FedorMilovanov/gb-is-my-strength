#!/usr/bin/env node
/**
 * atlas-promote-places-contract-test.js — автономный контрактный тест
 * single-writer crash recovery (включая реальный SIGKILL в child-процессе),
 * fail-closed защиты W127–129 и паритета data/atlas/places/_index.json.
 *
 * Все мутации выполняются исключительно в изолированном каталоге os.tmpdir().
 * Запуск: node scripts/atlas-promote-places-contract-test.js
 */
'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT_SRC = path.join(ROOT, 'scripts', 'atlas-promote-places.js');
const promote = require(SCRIPT_SRC);

let passed = 0;
function test(name, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-promote-test-'));
  try {
    fn(tmp);
    passed++;
    console.log(`✅ ${name}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function makePlace(id, overrides = {}) {
  return {
    id,
    names: { ru: `Место ${id}`, he: 'עִיר' },
    type: 'city',
    needsReview: false,
    geo: { lat: 31.7767, lng: 35.2342 },
    sameAs: { openbible: id, wikidata: 'Q1218' },
    maps: [{ slug: 'avraam', localId: id }],
    identifications: [
      { status: 'consensus', label: `Site ${id}`, lat: 31.7767, lng: 35.2342, score: 950 },
      { status: 'alternative', label: `Alt ${id}`, lat: 31.8, lng: 35.2, score: 150 },
    ],
    bibleRefs: ['Gen 12:1'],
    notes: `verified ${id}`,
    ...overrides,
  };
}

function writeCatalog(dir, places) {
  fs.mkdirSync(dir, { recursive: true });
  const sorted = [...places].sort((a, b) => a.id.localeCompare(b.id));
  for (const p of sorted) {
    fs.writeFileSync(path.join(dir, `${p.id}.json`), JSON.stringify(p, null, 2) + '\n');
  }
  const index = promote.buildIndex(sorted);
  fs.writeFileSync(path.join(dir, '_index.json'), JSON.stringify(index, null, 2) + '\n');
  return index;
}

function snapshotDir(dir) {
  const names = fs.readdirSync(dir).sort();
  const out = {};
  for (const n of names) {
    out[n] = fs.readFileSync(path.join(dir, n), 'utf8');
  }
  return out;
}

function listLeftovers(parentDir) {
  return fs.readdirSync(parentDir)
    .filter((n) =>
      n.startsWith(promote.TX_PREFIX) ||
      n.startsWith(promote.LEGACY_STAGE_PREFIX) ||
      n.startsWith(promote.LEGACY_BACKUP_PREFIX))
    .sort();
}

function makeSandboxRepo(tmp, { places = [], routeIds = null, withCache = true, draftPlaces = null, review = {}, mapping = { overrides: {}, notes: {}, noMatch: {} } } = {}) {
  fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
  fs.copyFileSync(SCRIPT_SRC, path.join(tmp, 'scripts', 'atlas-promote-places.js'));
  fs.mkdirSync(path.join(tmp, 'data', 'atlas'), { recursive: true });
  const outDir = path.join(tmp, 'data', 'atlas', 'places');
  if (places !== null) writeCatalog(outDir, places);

  const rIds = routeIds || (places || []).map((p) => p.id);
  fs.mkdirSync(path.join(tmp, 'karty', 'avraam'), { recursive: true });
  fs.writeFileSync(
    path.join(tmp, 'karty', 'avraam', 'route.json'),
    JSON.stringify({ places: rIds.map((id) => ({ id })) }, null, 2) + '\n'
  );

  const dPlaces = draftPlaces || (places || []);
  const occCount = dPlaces.reduce((sum, p) => sum + (p.maps || []).length, 0);
  fs.writeFileSync(
    path.join(tmp, 'data', 'atlas', 'places-draft.json'),
    JSON.stringify({ stats: { occurrences: occCount }, places: dPlaces }, null, 2) + '\n'
  );
  fs.writeFileSync(path.join(tmp, 'data', 'atlas', 'review-decisions.json'), JSON.stringify(review, null, 2) + '\n');
  fs.writeFileSync(path.join(tmp, 'data', 'atlas', 'openbible-mapping.json'), JSON.stringify(mapping, null, 2) + '\n');

  if (withCache) {
    fs.mkdirSync(path.join(tmp, '.cache', 'openbible'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.cache', 'openbible', 'ancient.jsonl'), '');
    fs.writeFileSync(path.join(tmp, '.cache', 'openbible', 'modern.jsonl'), '');
  }
  return { script: path.join(tmp, 'scripts', 'atlas-promote-places.js'), outDir, parentDir: path.join(tmp, 'data', 'atlas') };
}

function runKillAtHook(outDir, nextPlaces, hookName) {
  const helper = `
    const promote = require(${JSON.stringify(SCRIPT_SRC)});
    const next = ${JSON.stringify(nextPlaces)};
    const idx = promote.buildIndex(next);
    promote.publishCatalogAtomically(${JSON.stringify(outDir)}, next, idx, {
      ${hookName}() { process.kill(process.pid, 'SIGKILL'); }
    });
  `;
  const res = spawnSync(process.execPath, ['-e', helper], { encoding: 'utf8' });
  assert.strictEqual(res.signal, 'SIGKILL', `expected SIGKILL at ${hookName}, got status=${res.status} signal=${res.signal} stderr=${res.stderr}`);
}

// --- 1. Реальные kernel SIGKILL сценарии на каждой фазе ---

test('SIGKILL before backup rename: discards tx dir and preserves old catalog byte-for-byte', (tmp) => {
  const outDir = path.join(tmp, 'places');
  const oldPlaces = [makePlace('ur'), makePlace('harran')];
  const newPlaces = [makePlace('ur'), makePlace('harran'), makePlace('bethel')];
  writeCatalog(outDir, oldPlaces);
  const before = snapshotDir(outDir);

  runKillAtHook(outDir, newPlaces, 'onBeforeBackupRename');
  assert.strictEqual(listLeftovers(tmp).length, 1);

  const rec = promote.recoverInterruptedPromotion(outDir);
  assert.strictEqual(rec.status, 'recovered');
  assert.deepStrictEqual(listLeftovers(tmp), []);
  assert.deepStrictEqual(snapshotDir(outDir), before);
});

test('SIGKILL mid-swap (after outDir->prev, before stage->outDir): restores old catalog byte-for-byte even when next run fails on missing cache', (tmp) => {
  const oldPlaces = [makePlace('ur'), makePlace('harran')];
  const newPlaces = [makePlace('ur'), makePlace('harran'), makePlace('bethel')];
  const { script, outDir, parentDir } = makeSandboxRepo(tmp, { places: oldPlaces, withCache: false });
  const before = snapshotDir(outDir);

  runKillAtHook(outDir, newPlaces, 'onAfterBackupRename');
  assert.strictEqual(fs.existsSync(outDir), false, 'outDir must be absent right after mid-swap SIGKILL');
  assert.strictEqual(listLeftovers(parentDir).length, 1);

  const res = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.strictEqual(res.status, 1, 'missing cache must still fail closed');
  assert.match(res.stdout, /recovery: restored places byte-for-byte/);
  assert.deepStrictEqual(listLeftovers(parentDir), []);
  assert.deepStrictEqual(snapshotDir(outDir), before);
});

test('SIGKILL mid-swap + next run with stale draft: restores old catalog FIRST so W127-129 loss guard CANNOT be bypassed', (tmp) => {
  const oldPlaces = [makePlace('ur'), makePlace('harran')];
  const staleDraft = [makePlace('ur')]; // теряет harran
  const { script, outDir, parentDir } = makeSandboxRepo(tmp, {
    places: oldPlaces,
    routeIds: ['ur'], // даже если route.json тоже урезан, потеря коммиченного harran должна заблокироваться!
    draftPlaces: staleDraft,
    withCache: true,
  });
  const before = snapshotDir(outDir);

  runKillAtHook(outDir, [makePlace('ur'), makePlace('harran'), makePlace('bethel')], 'onAfterBackupRename');
  assert.strictEqual(fs.existsSync(outDir), false);

  const res = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.strictEqual(res.status, 1);
  assert.match(res.stderr, /missingIds \(1\): harran/);
  assert.deepStrictEqual(listLeftovers(parentDir), []);
  assert.deepStrictEqual(snapshotDir(outDir), before);
});

test('SIGKILL post-swap before committed marker: verifies stageDigest and cleans up tx dir', (tmp) => {
  const outDir = path.join(tmp, 'places');
  const oldPlaces = [makePlace('ur')];
  const newPlaces = [makePlace('ur'), makePlace('harran')];
  writeCatalog(outDir, oldPlaces);

  runKillAtHook(outDir, newPlaces, 'onAfterStageRename');
  assert.strictEqual(fs.existsSync(outDir), true);
  assert.strictEqual(listLeftovers(tmp).length, 1);

  const rec = promote.recoverInterruptedPromotion(outDir);
  assert.strictEqual(rec.status, 'recovered');
  assert.deepStrictEqual(listLeftovers(tmp), []);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(outDir, '_index.json'), 'utf8')).count, 2);
});

test('SIGKILL post-swap with tampered outDir: fails closed and preserves prev/ backup', (tmp) => {
  const outDir = path.join(tmp, 'places');
  writeCatalog(outDir, [makePlace('ur')]);

  runKillAtHook(outDir, [makePlace('ur'), makePlace('harran')], 'onAfterStageRename');
  fs.writeFileSync(path.join(outDir, 'harran.json'), JSON.stringify(makePlace('harran', { notes: 'tampered' }), null, 2) + '\n');

  assert.throws(() => promote.recoverInterruptedPromotion(outDir), /post-swap digest mismatch/);
  assert.strictEqual(listLeftovers(tmp).length, 1, 'backup must be preserved on digest mismatch');
});

test('SIGKILL after committed marker before cleanup: verifies stageDigest and removes tx dir', (tmp) => {
  const outDir = path.join(tmp, 'places');
  writeCatalog(outDir, [makePlace('ur')]);

  runKillAtHook(outDir, [makePlace('ur'), makePlace('bethel')], 'onAfterCommitted');
  assert.strictEqual(listLeftovers(tmp).length, 1);

  const rec = promote.recoverInterruptedPromotion(outDir);
  assert.strictEqual(rec.status, 'recovered');
  assert.deepStrictEqual(listLeftovers(tmp), []);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(outDir, '_index.json'), 'utf8')).count, 2);
});

test('SIGKILL after committed marker with missing outDir: fails closed and preserves prev/', (tmp) => {
  const outDir = path.join(tmp, 'places');
  writeCatalog(outDir, [makePlace('ur')]);

  runKillAtHook(outDir, [makePlace('ur'), makePlace('bethel')], 'onAfterCommitted');
  fs.rmSync(outDir, { recursive: true, force: true });

  assert.throws(() => promote.recoverInterruptedPromotion(outDir), /inconsistent committed state/);
  assert.strictEqual(listLeftovers(tmp).length, 1);
});

test('SIGKILL during initial create (no pre-existing outDir): cleans pre-swap and finalizes post-swap', (tmp) => {
  const outA = path.join(tmp, 'a', 'places');
  fs.mkdirSync(path.dirname(outA), { recursive: true });
  runKillAtHook(outA, [makePlace('ur')], 'onBeforeBackupRename');
  assert.strictEqual(promote.recoverInterruptedPromotion(outA).status, 'recovered');
  assert.strictEqual(fs.existsSync(outA), false);
  assert.deepStrictEqual(listLeftovers(path.dirname(outA)), []);

  const outB = path.join(tmp, 'b', 'places');
  fs.mkdirSync(path.dirname(outB), { recursive: true });
  runKillAtHook(outB, [makePlace('ur')], 'onAfterStageRename');
  assert.strictEqual(promote.recoverInterruptedPromotion(outB).status, 'recovered');
  assert.strictEqual(fs.existsSync(path.join(outB, 'ur.json')), true);
  assert.deepStrictEqual(listLeftovers(path.dirname(outB)), []);
});

// --- 2. Неоднозначность, повреждённый журнал и legacy backup ---

test('Ambiguous multiple tx/backup directories: fails closed with zero mutations (no mtime heuristic)', (tmp) => {
  const tx1 = path.join(tmp, '.places-tx-aaa');
  const tx2 = path.join(tmp, '.places-tx-bbb');
  writeCatalog(path.join(tx1, 'prev'), [makePlace('ur')]);
  writeCatalog(path.join(tx2, 'prev'), [makePlace('harran')]);

  assert.throws(() => promote.recoverInterruptedPromotion(path.join(tmp, 'places')), /ambiguous multiple/);
  assert.deepStrictEqual(listLeftovers(tmp), ['.places-tx-aaa', '.places-tx-bbb']);
  assert.strictEqual(fs.existsSync(path.join(tmp, 'places')), false);
});

test('Corrupt tx.json: fails closed without removing backup', (tmp) => {
  const txDir = path.join(tmp, '.places-tx-bad');
  writeCatalog(path.join(txDir, 'prev'), [makePlace('ur')]);
  fs.writeFileSync(path.join(txDir, 'tx.json'), '{not-json');

  assert.throws(() => promote.recoverInterruptedPromotion(path.join(tmp, 'places')), /corrupt transaction journal/);
  assert.strictEqual(fs.existsSync(path.join(txDir, 'prev', 'ur.json')), true);
});

test('Legacy .places-backup-*/prev: restores when outDir missing, fails closed when outDir also exists', (tmp) => {
  const dirA = path.join(tmp, 'a');
  const outA = path.join(dirA, 'places');
  const old = [makePlace('ur'), makePlace('harran')];
  writeCatalog(path.join(dirA, '.places-backup-old1', 'prev'), old);
  fs.mkdirSync(path.join(dirA, '.places-stage-old1'), { recursive: true });
  const rec = promote.recoverInterruptedPromotion(outA);
  assert.strictEqual(rec.status, 'recovered');
  assert.deepStrictEqual(listLeftovers(dirA), []);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(outA, '_index.json'), 'utf8')).count, 2);

  const dirB = path.join(tmp, 'b');
  const outB = path.join(dirB, 'places');
  writeCatalog(outB, [makePlace('bethel')]);
  writeCatalog(path.join(dirB, '.places-backup-old2', 'prev'), old);
  assert.throws(() => promote.recoverInterruptedPromotion(outB), /unjournaled legacy backup/);
  assert.strictEqual(fs.existsSync(path.join(dirB, '.places-backup-old2', 'prev', 'ur.json')), true);
});

// --- 3. Runtime rollback при EACCES на втором renameSync ---

test('Runtime renameSync failure on stage->outDir rolls back prev->outDir byte-for-byte', (tmp) => {
  const outDir = path.join(tmp, 'places');
  const oldPlaces = [makePlace('ur'), makePlace('harran')];
  const newPlaces = [makePlace('ur'), makePlace('harran'), makePlace('bethel')];
  writeCatalog(outDir, oldPlaces);
  const before = snapshotDir(outDir);

  let renameCalls = 0;
  const mockFs = {
    ...fs,
    renameSync(src, dst) {
      if (src.endsWith(path.sep + 'stage') && dst === outDir) {
        renameCalls++;
        const err = new Error('simulated EACCES');
        err.code = 'EACCES';
        throw err;
      }
      return fs.renameSync(src, dst);
    },
  };

  assert.throws(
    () => promote.publishCatalogAtomically(outDir, newPlaces, promote.buildIndex(newPlaces), { fs: mockFs, throwOnError: true }),
    /simulated EACCES/
  );
  assert.strictEqual(renameCalls, 1);
  assert.deepStrictEqual(listLeftovers(tmp), []);
  assert.deepStrictEqual(snapshotDir(outDir), before);
});

// --- 4. Защита W127-129 в subprocess (happy path + ключевые мутации) ---

test('Happy-path promotion writes valid catalog and 0 leftovers; unknown CLI flag exits 2', (tmp) => {
  const places = [makePlace('ur'), makePlace('harran')];
  const { script, outDir, parentDir } = makeSandboxRepo(tmp, { places, withCache: true });

  const badFlag = spawnSync(process.execPath, [script, '--bogus'], { encoding: 'utf8' });
  assert.strictEqual(badFlag.status, 2);

  const ok = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.deepStrictEqual(listLeftovers(parentDir), []);
  assert.strictEqual(promote.computeCatalogDigest(outDir).ok, true);

  const recOnly = spawnSync(process.execPath, [script, '--recover-only'], { encoding: 'utf8' });
  assert.strictEqual(recOnly.status, 0, recOnly.stderr);
  assert.match(recOnly.stdout, /recovery: clean/);
});

test('W127-129 mutations blocked before swap: 2nd identification, duplicate idRenames, invalid id, greekInHe', (tmp) => {
  const base = [makePlace('ur'), makePlace('harran')];

  // 2nd candidate score change
  const t1 = path.join(tmp, 'm1');
  const changed = [makePlace('ur'), makePlace('harran')];
  changed[0].identifications[1].score = 151;
  const s1 = makeSandboxRepo(t1, { places: base, draftPlaces: changed });
  const r1 = spawnSync(process.execPath, [s1.script], { encoding: 'utf8' });
  assert.strictEqual(r1.status, 1);
  assert.match(r1.stderr, /identificationsChanged \(1\): ur/);

  // colliding idRenames
  const t2 = path.join(tmp, 'm2');
  const s2 = makeSandboxRepo(t2, { places: base, review: { idRenames: { harran: 'ur' } } });
  const r2 = spawnSync(process.execPath, [s2.script], { encoding: 'utf8' });
  assert.strictEqual(r2.status, 1);
  assert.match(r2.stderr, /duplicateIds \(1\): ur \(x2\)/);

  // path traversal invalid id
  const t3 = path.join(tmp, 'm3');
  const s3 = makeSandboxRepo(t3, { places: base, review: { idRenames: { harran: '../escape' } } });
  const r3 = spawnSync(process.execPath, [s3.script], { encoding: 'utf8' });
  assert.strictEqual(r3.status, 1);
  assert.match(r3.stderr, /invalidIds \(1\)/);

  // Greek script leaked in names.he
  const t4 = path.join(tmp, 'm4');
  const greek = [makePlace('ur', { names: { ru: 'Место ur', he: 'Σαλαμίς' } }), makePlace('harran')];
  const s4 = makeSandboxRepo(t4, { places: base, draftPlaces: greek });
  const r4 = spawnSync(process.execPath, [s4.script], { encoding: 'utf8' });
  assert.strictEqual(r4.status, 1);
  assert.match(r4.stderr, /greekInHe \(1\): ur/);
});

// --- 5. --sync-index контракт + проверка живого репозитория (read-only) ---

test('--sync-index rebuilds stale _index.json without altering place files and rejects corrupt cards', (tmp) => {
  const places = [makePlace('ur'), makePlace('harran', { type: 'spring', needsReview: true })];
  const { script, outDir } = makeSandboxRepo(tmp, { places, withCache: false });
  const urBefore = fs.readFileSync(path.join(outDir, 'ur.json'), 'utf8');
  fs.writeFileSync(path.join(outDir, '_index.json'), JSON.stringify({ count: 1, ids: ['ur'], rank: 3 }) + '\n');

  const res = spawnSync(process.execPath, [script, '--sync-index'], { encoding: 'utf8' });
  assert.strictEqual(res.status, 0, res.stderr);
  const idx = JSON.parse(fs.readFileSync(path.join(outDir, '_index.json'), 'utf8'));
  assert.strictEqual(idx.count, 2);
  assert.strictEqual(idx.reviewed, 1);
  assert.strictEqual(idx.needsReview, 1);
  assert.deepStrictEqual(idx.byType, { city: 1, spring: 1 });
  assert.deepStrictEqual(idx.ids, ['harran', 'ur']);
  assert.strictEqual('rank' in idx, false);
  assert.strictEqual(fs.readFileSync(path.join(outDir, 'ur.json'), 'utf8'), urBefore);

  // Mismatched id fails closed without touching _index.json
  const idxBefore = fs.readFileSync(path.join(outDir, '_index.json'), 'utf8');
  fs.writeFileSync(path.join(outDir, 'harran.json'), JSON.stringify(makePlace('wrong-id')) + '\n');
  const bad = spawnSync(process.execPath, [script, '--sync-index'], { encoding: 'utf8' });
  assert.strictEqual(bad.status, 1);
  assert.strictEqual(fs.readFileSync(path.join(outDir, '_index.json'), 'utf8'), idxBefore);
});

test('SIGKILL after committed marker with partial prev/ removal finishes cleanup safely', (tmp) => {
  const outDir = path.join(tmp, 'places');
  writeCatalog(outDir, [makePlace('ur'), makePlace('harran')]);

  runKillAtHook(outDir, [makePlace('ur'), makePlace('harran'), makePlace('bethel')], 'onAfterCommitted');
  const txName = listLeftovers(tmp)[0];
  // Симулируем SIGKILL посередине ordered cleanup: prev/ частично удалён, tx.json ещё на месте.
  fs.rmSync(path.join(tmp, txName, 'prev', 'ur.json'));

  const rec = promote.recoverInterruptedPromotion(outDir);
  assert.strictEqual(rec.status, 'recovered');
  assert.deepStrictEqual(listLeftovers(tmp), []);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(outDir, '_index.json'), 'utf8')).count, 3);
});

test('SIGKILL pre-swap & mid-swap with tampered prevDigest: both fail closed preserving disk state', (tmp) => {
  const dirA = path.join(tmp, 'pre');
  const outA = path.join(dirA, 'places');
  writeCatalog(outA, [makePlace('ur')]);
  runKillAtHook(outA, [makePlace('ur'), makePlace('harran')], 'onBeforeBackupRename');
  fs.writeFileSync(path.join(outA, 'ur.json'), JSON.stringify(makePlace('ur', { notes: 'mutated' }), null, 2) + '\n');
  assert.throws(() => promote.recoverInterruptedPromotion(outA), /pre-swap digest mismatch/);
  assert.strictEqual(listLeftovers(dirA).length, 1);

  const dirB = path.join(tmp, 'mid');
  const outB = path.join(dirB, 'places');
  writeCatalog(outB, [makePlace('ur')]);
  runKillAtHook(outB, [makePlace('ur'), makePlace('harran')], 'onAfterBackupRename');
  const txB = listLeftovers(dirB)[0];
  fs.writeFileSync(path.join(dirB, txB, 'prev', 'ur.json'), JSON.stringify(makePlace('ur', { notes: 'corrupt-backup' }), null, 2) + '\n');
  assert.throws(() => promote.recoverInterruptedPromotion(outB), /backup digest mismatch/);
  assert.strictEqual(fs.existsSync(outB), false);
  assert.strictEqual(listLeftovers(dirB).length, 1);
});

test('Missing tx.json: cleans empty pre-journal stage when outDir intact, fails closed when prev/ present', (tmp) => {
  const dirA = path.join(tmp, 'a');
  const outA = path.join(dirA, 'places');
  writeCatalog(outA, [makePlace('ur')]);
  fs.mkdirSync(path.join(dirA, '.places-tx-pre', 'stage'), { recursive: true });
  fs.writeFileSync(path.join(dirA, '.places-tx-pre', 'tx.json.tmp-1-abc'), '{partial');
  assert.strictEqual(promote.recoverInterruptedPromotion(outA).status, 'recovered');
  assert.deepStrictEqual(listLeftovers(dirA), []);

  const dirB = path.join(tmp, 'b');
  const outB = path.join(dirB, 'places');
  writeCatalog(path.join(dirB, '.places-tx-orphan', 'prev'), [makePlace('ur')]);
  assert.throws(() => promote.recoverInterruptedPromotion(outB), /missing tx\.json/);
  assert.strictEqual(fs.existsSync(outB), false);
});

test('Symlink at outDir fails closed in recovery, publish, and --sync-index', (tmp) => {
  const realTarget = path.join(tmp, 'real-places');
  writeCatalog(realTarget, [makePlace('ur')]);
  const linkOut = path.join(tmp, 'places');
  fs.symlinkSync(realTarget, linkOut);

  assert.throws(() => promote.recoverInterruptedPromotion(linkOut), /not a regular directory/);
  assert.throws(
    () => promote.publishCatalogAtomically(linkOut, [makePlace('ur')], promote.buildIndex([makePlace('ur')]), { throwOnError: true }),
    /not a regular directory/
  );
  assert.throws(() => promote.syncIndexOnly(linkOut), /not a regular directory/);
});

test('Double-SIGKILL during recovery cleanup (phase=swapping, neither prev/ nor stage/ left) is idempotent and fail-closed on tamper', (tmp) => {
  // (a) Interrupted right after rollback (prev->outDir, stage/ removed, tx.json still present)
  const dirA = path.join(tmp, 'rb');
  const outA = path.join(dirA, 'places');
  const oldPlaces = [makePlace('ur'), makePlace('harran')];
  const newPlaces = [makePlace('ur'), makePlace('harran'), makePlace('bethel')];
  writeCatalog(outA, oldPlaces);
  const oldSnap = snapshotDir(outA);
  runKillAtHook(outA, newPlaces, 'onAfterBackupRename');
  const txA = listLeftovers(dirA)[0];
  fs.renameSync(path.join(dirA, txA, 'prev'), outA);
  fs.rmSync(path.join(dirA, txA, 'stage'), { recursive: true, force: true });
  const recA = promote.recoverInterruptedPromotion(outA);
  assert.strictEqual(recA.status, 'recovered');
  assert.match(recA.actions[0], /prevDigest verified/);
  assert.deepStrictEqual(listLeftovers(dirA), []);
  assert.deepStrictEqual(snapshotDir(outA), oldSnap);

  // (b) Interrupted right after post-swap finalize (prev/ removed, tx.json still present)
  const dirB = path.join(tmp, 'fw');
  const outB = path.join(dirB, 'places');
  writeCatalog(outB, oldPlaces);
  runKillAtHook(outB, newPlaces, 'onAfterStageRename');
  const txB = listLeftovers(dirB)[0];
  fs.rmSync(path.join(dirB, txB, 'prev'), { recursive: true, force: true });
  const recB = promote.recoverInterruptedPromotion(outB);
  assert.strictEqual(recB.status, 'recovered');
  assert.match(recB.actions[0], /stageDigest verified/);
  assert.deepStrictEqual(listLeftovers(dirB), []);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(outB, '_index.json'), 'utf8')).count, 3);

  // (c) Tampered outDir matching neither prevDigest nor stageDigest fails closed
  const dirC = path.join(tmp, 'bad');
  const outC = path.join(dirC, 'places');
  writeCatalog(outC, oldPlaces);
  runKillAtHook(outC, newPlaces, 'onAfterStageRename');
  const txC = listLeftovers(dirC)[0];
  fs.rmSync(path.join(dirC, txC, 'prev'), { recursive: true, force: true });
  fs.writeFileSync(path.join(outC, 'bethel.json'), JSON.stringify(makePlace('bethel', { notes: 'tampered' }), null, 2) + '\n');
  assert.throws(() => promote.recoverInterruptedPromotion(outC), /post-cleanup digest mismatch/);
  assert.strictEqual(listLeftovers(dirC).length, 1);
});

test('Committed data/atlas/places/_index.json matches canonical place cards (read-only)', () => {
  const realDir = path.join(ROOT, 'data', 'atlas', 'places');
  const check = promote.computeCatalogDigest(realDir);
  assert.strictEqual(check.ok, true, `real catalog check failed: ${check.reason}`);
  const placeFiles = fs.readdirSync(realDir).filter((f) => f.endsWith('.json') && f !== '_index.json').sort();
  const realPlaces = placeFiles.map((f) => JSON.parse(fs.readFileSync(path.join(realDir, f), 'utf8')));
  const expected = promote.buildIndex(realPlaces);
  const committed = JSON.parse(fs.readFileSync(path.join(realDir, '_index.json'), 'utf8'));
  assert.deepStrictEqual(committed, expected);
  assert.strictEqual('rank' in committed, false);
});

test('applyReviewStatus honors post-idRenames curatedConfirm.exceptions including openbible===finalId', () => {
  const review = {
    idRenames: {
      'salem--гора-мория': 'salem-moriah',
      'sinai--гора-хорив': 'mount-sinai',
      'cyprus--саламин': 'salamis',
      'jerusalem--горница': 'jerusalem-upper-room',
    },
    confirmedMerges: {
      'jerusalem--горница': 'подтверждённое слияние',
    },
    curatedConfirm: {
      exceptions: {
        'salem-moriah': 'двойная привязка Шалем/Мория',
        'mount-sinai': 'P0-досье в Research',
        'auto-hold': 'исключение для autoMatched',
      },
    },
  };
  const mapping = {
    overrides: {
      'salem--гора-мория': 'salem',
      'sinai--гора-хорив': 'mount-sinai',
      'cyprus--саламин': 'salamis-1',
    },
  };

  const salem = makePlace('salem--гора-мория', { needsReview: true, notes: 'SUB-LOCATION', sameAs: { openbible: 'salem' } });
  const sinai = makePlace('sinai--гора-хорив', { needsReview: true, notes: 'SUB-LOCATION', sameAs: { openbible: 'mount-sinai' } });
  const salamis = makePlace('cyprus--саламин', { needsReview: true, notes: 'SUB-LOCATION', sameAs: { openbible: 'salamis-1' } });
  const autoHold = makePlace('auto-hold', { needsReview: true, notes: '', sameAs: { openbible: 'auto-hold' } });
  const upperRoom = makePlace('jerusalem--горница', {
    needsReview: true,
    notes: '',
    maps: [{ slug: 'yeshua', localId: 'u1' }, { slug: 'early-church', localId: 'u2' }],
  });

  promote.applyReviewStatus(salem, review, mapping);
  promote.applyReviewStatus(sinai, review, mapping);
  promote.applyReviewStatus(salamis, review, mapping);
  promote.applyReviewStatus(autoHold, review, mapping);
  promote.applyReviewStatus(upperRoom, review, mapping);

  assert.strictEqual(salem.needsReview, true);
  assert.strictEqual(salem.notes, 'SUB-LOCATION | review-hold: двойная привязка Шалем/Мория');
  assert.strictEqual(sinai.needsReview, true);
  assert.strictEqual(sinai.notes, 'SUB-LOCATION | review-hold: P0-досье в Research');
  assert.strictEqual(salamis.needsReview, false);
  assert.strictEqual(salamis.notes, 'SUB-LOCATION');
  assert.strictEqual(autoHold.needsReview, true);
  assert.strictEqual(autoHold.notes, 'review-hold: исключение для autoMatched');
  assert.strictEqual(upperRoom.needsReview, false);
  assert.strictEqual(upperRoom.notes, 'review: подтверждённое слияние');
});

test('applyReviewStatus handles post-rename dossierConfirmed/noMatchConfirmedTypes, ignores $comment and rejects duplicates', () => {
  const review = {
    idRenames: { 'a--ru': 'alpha', 'b--ru': 'beta' },
    curatedConfirm: {
      noMatchConfirmedTypes: ['alpha'],
      noMatchConfirmedNote: 'племенной удел',
    },
    dossierConfirmed: {
      $comment: 'metadata comment must be ignored',
      beta: 'подтверждено досье',
    },
  };
  const a = makePlace('a--ru', { needsReview: true, notes: '', sameAs: {} });
  const b = makePlace('b--ru', { needsReview: true, notes: '', sameAs: {} });
  const proto = makePlace('constructor', { needsReview: true, notes: '', sameAs: {} });

  promote.applyReviewStatus(a, review, { overrides: {} });
  promote.applyReviewStatus(b, review, { overrides: {} });
  promote.applyReviewStatus(proto, review, { overrides: {} });

  assert.strictEqual(a.needsReview, false);
  assert.strictEqual(a.notes, 'племенной удел');
  assert.strictEqual(b.needsReview, false);
  assert.strictEqual(b.notes, 'review: досье — подтверждено досье');
  assert.strictEqual(proto.needsReview, true);

  const dupReview = {
    idRenames: { 'salem--гора-мория': 'salem-moriah' },
    curatedConfirm: { exceptions: { 'salem--гора-мория': 'pre', 'salem-moriah': 'post' } },
  };
  assert.throws(
    () => promote.applyReviewStatus(makePlace('salem--гора-мория', { needsReview: true }), dupReview, {}),
    /конфликтующие ключи/
  );
});

test('CLI fails closed on unknown review-decisions status key without mutating OUT_DIR', (tmp) => {
  const existing = [makePlace('ur')];
  const sb = makeSandboxRepo(tmp, {
    places: existing,
    draftPlaces: existing,
    review: {
      curatedConfirm: {
        exceptions: { 'nonexistent-typo': 'should fail closed' },
        noMatchConfirmedTypes: ['ghost-tribe'],
      },
      dossierConfirmed: { $comment: 'ok', 'ghost-dossier': 'bad' },
    },
  });
  const before = snapshotDir(sb.outDir);
  const res = spawnSync(process.execPath, [sb.script], { cwd: tmp, encoding: 'utf8' });
  assert.strictEqual(res.status, 1);
  assert.match(res.stderr, /curatedConfirm\.exceptions: неизвестный id "nonexistent-typo"/);
  assert.match(res.stderr, /curatedConfirm\.noMatchConfirmedTypes: неизвестный id "ghost-tribe"/);
  assert.match(res.stderr, /dossierConfirmed: неизвестный id "ghost-dossier"/);
  assert.deepStrictEqual(snapshotDir(sb.outDir), before);
  assert.deepStrictEqual(listLeftovers(sb.parentDir), []);
});

test('CLI preserves review-hold on renamed place end-to-end and blocks silent needsReview flip', (tmp) => {
  const dirA = path.join(tmp, 'e2e');
  const sbA = makeSandboxRepo(dirA, {
    places: null,
    routeIds: ['salem', 'sinai'],
    draftPlaces: [
      makePlace('salem--гора-мория', {
        needsReview: true,
        notes: 'SUB-LOCATION: проверить parentId',
        parentId: 'salem',
        maps: [{ slug: 'avraam', localId: 'salem' }],
        sameAs: { openbible: 'salem', wikidata: 'Q4377375' },
      }),
      makePlace('sinai--гора-хорив', {
        needsReview: true,
        notes: 'SUB-LOCATION: проверить parentId',
        parentId: 'sinai',
        maps: [{ slug: 'avraam', localId: 'sinai' }],
        sameAs: { openbible: 'mount-sinai', wikidata: 'Q377485' },
      }),
    ],
    mapping: {
      overrides: { 'salem--гора-мория': 'salem', 'sinai--гора-хорив': 'mount-sinai' },
      notes: {},
      noMatch: {},
    },
    review: {
      idRenames: { 'salem--гора-мория': 'salem-moriah', 'sinai--гора-хорив': 'mount-sinai' },
      curatedConfirm: {
        exceptions: {
          'salem-moriah': 'hold salem',
          'mount-sinai': 'hold sinai',
        },
      },
    },
  });
  const ok = spawnSync(process.execPath, [sbA.script], { cwd: dirA, encoding: 'utf8' });
  assert.strictEqual(ok.status, 0, ok.stderr);
  const outSalem = JSON.parse(fs.readFileSync(path.join(sbA.outDir, 'salem-moriah.json'), 'utf8'));
  const outSinai = JSON.parse(fs.readFileSync(path.join(sbA.outDir, 'mount-sinai.json'), 'utf8'));
  assert.strictEqual(outSalem.needsReview, true);
  assert.strictEqual(outSalem.notes, 'SUB-LOCATION: проверить parentId | review-hold: hold salem | parent-candidate: salem (записи нет — место самостоятельное)');
  assert.strictEqual(outSinai.needsReview, true);
  assert.strictEqual(outSinai.notes, 'SUB-LOCATION: проверить parentId | review-hold: hold sinai | parent-candidate: sinai (записи нет — место самостоятельное)');

  // Now attempt a promote that silently flips needsReview: true -> false without changing notes
  const dirB = path.join(tmp, 'flip');
  const sbB = makeSandboxRepo(dirB, {
    places: [makePlace('ur', { needsReview: true, notes: 'hold note' })],
    draftPlaces: [makePlace('ur', { needsReview: true, notes: 'hold note', sameAs: { openbible: 'ur', wikidata: 'Q1218' } })],
  });
  const beforeB = snapshotDir(sbB.outDir);
  const blocked = spawnSync(process.execPath, [sbB.script], { cwd: dirB, encoding: 'utf8' });
  assert.strictEqual(blocked.status, 1);
  assert.match(blocked.stderr, /needsReviewChanged \(1\): ur: true -> false/);
  assert.deepStrictEqual(snapshotDir(sbB.outDir), beforeB);
});

test('Committed curatedConfirm.exceptions match canonical place cards and review-decisions keys validate (read-only)', () => {
  const realDir = path.join(ROOT, 'data', 'atlas', 'places');
  const review = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'atlas', 'review-decisions.json'), 'utf8'));
  const draft = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'atlas', 'places-draft.json'), 'utf8'));
  const renames = review.idRenames || {};
  const mergeInto = review.mergeInto || {};
  const confirmedFinal = new Set(
    Object.keys(review.confirmedMerges || {})
      .filter((k) => !k.startsWith('$'))
      .map((k) => promote.resolveFinalId(k, mergeInto, renames))
  );

  // Validate review status keys against committed draft after mergeInto + splits
  const draftAfterMerge = draft.places
    .filter((p) => !Object.prototype.hasOwnProperty.call(mergeInto, p.id))
    .concat((review.splits || []).map((s) => ({ id: s.newId })));
  assert.deepStrictEqual(promote.validateReviewStatusKeys(draftAfterMerge, review), []);

  // Every declared curatedConfirm.exception must carry review-hold: in its canonical card
  // and retain needsReview: true unless explicitly cleared via confirmedMerges or dossierConfirmed
  const dossierFinal = new Set(
    Object.keys(review.dossierConfirmed || {})
      .filter((k) => !k.startsWith('$'))
      .map((k) => promote.resolveFinalId(k, mergeInto, renames))
  );
  const exceptions = (review.curatedConfirm && review.curatedConfirm.exceptions) || {};
  for (const [key, reason] of Object.entries(exceptions)) {
    if (key.startsWith('$')) continue;
    const finalId = promote.resolveFinalId(key, mergeInto, renames);
    const cardPath = path.join(realDir, `${finalId}.json`);
    assert.ok(fs.existsSync(cardPath), `missing canonical card for exception "${key}" -> ${finalId}.json`);
    const card = JSON.parse(fs.readFileSync(cardPath, 'utf8'));
    assert.ok(
      typeof card.notes === 'string' && card.notes.includes(`review-hold: ${reason}`),
      `${finalId}.json missing review-hold note from review-decisions.json`
    );
    if (!confirmedFinal.has(finalId) && !dossierFinal.has(finalId)) {
      assert.strictEqual(card.needsReview, true, `${finalId}.json must preserve needsReview: true`);
    }
  }
});

console.log(`\n✅ atlas-promote-places-contract-test: ${passed}/${passed} PASS`);
