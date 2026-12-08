#!/usr/bin/env node
/**
 * atlas-labels-contract-test.js — автономный контрактный тест scripts/atlas-labels.js
 * и паритета data/atlas/generated/labels-levant.json.
 *
 * Все мутации выполняются исключительно в os.tmpdir().
 * Запуск: node scripts/atlas-labels-contract-test.js
 */
'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LABELS_SCRIPT = path.join(ROOT, 'scripts', 'atlas-labels.js');
const COMMITTED_OUT = path.join(ROOT, 'data', 'atlas', 'generated', 'labels-levant.json');
const {
  DEFAULT_RANK,
  effectiveRank,
  markerR,
  buildLabelsPayload,
} = require(LABELS_SCRIPT);

function makePlace(id, x, y, extra = {}) {
  return {
    id,
    names: { ru: extra.nameRu || id },
    type: extra.type || 'city',
    placements: { levant: { x, y } },
    maps: extra.maps || [{ slug: 'avraam', localId: id }],
    ...(Object.prototype.hasOwnProperty.call(extra, 'rank') ? { rank: extra.rank } : {}),
  };
}

function makeSandbox(tmp, { places, routes = [], existingOut = null }) {
  fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
  fs.copyFileSync(LABELS_SCRIPT, path.join(tmp, 'scripts', 'atlas-labels.js'));
  fs.mkdirSync(path.join(tmp, 'data', 'atlas', 'places'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'data', 'atlas', 'routes'), { recursive: true });
  for (const p of places) {
    fs.writeFileSync(path.join(tmp, 'data', 'atlas', 'places', `${p.id}.json`), JSON.stringify(p, null, 2) + '\n');
  }
  for (const r of routes) {
    fs.writeFileSync(path.join(tmp, 'data', 'atlas', 'routes', `${r.id}.json`), JSON.stringify(r, null, 2) + '\n');
  }
  const outPath = path.join(tmp, 'data', 'atlas', 'generated', 'labels-levant.json');
  if (existingOut !== null) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, existingOut);
  }
  return {
    script: path.join(tmp, 'scripts', 'atlas-labels.js'),
    outPath,
  };
}

function runAll() {
  let passed = 0;
  function test(name, fn) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-labels-test-'));
    try {
      fn(tmp);
      passed++;
      console.log(`✅ ${name}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  test('effectiveRank normalizes undefined/null to DEFAULT_RANK=3 and rejects invalid values', () => {
    assert.strictEqual(DEFAULT_RANK, 3);
    assert.strictEqual(effectiveRank({ id: 'a', rank: 1 }), 1);
    assert.strictEqual(effectiveRank({ id: 'a', rank: 2 }), 2);
    assert.strictEqual(effectiveRank({ id: 'a', rank: 3 }), 3);
    assert.strictEqual(effectiveRank({ id: 'a' }), 3);
    assert.strictEqual(effectiveRank({ id: 'a', rank: undefined }), 3);
    assert.strictEqual(effectiveRank({ id: 'a', rank: null }), 3);
    assert.strictEqual(markerR({ id: 'a' }), 3.8);
    assert.strictEqual(markerR({ id: 'a', rank: 2 }), 5);
    assert.strictEqual(markerR({ id: 'a', rank: 1 }), 6.5);

    for (const bad of [0, 4, -1, 1.5, NaN, Infinity, '1', '3', true, false, {}, []]) {
      assert.throws(() => effectiveRank({ id: 'bad', rank: bad }), /invalid rank/);
    }
  });

  test('placement order is strictly monotonic by effectiveRank and invariant to input order (no NaN TimSort drift)', () => {
    const base = [
      makePlace('z-r1', 300, 300, { rank: 1 }),
      makePlace('a-unranked', 600, 300),
      makePlace('m-r3', 900, 300, { rank: 3 }),
      makePlace('s-r2', 1200, 300, { rank: 2 }),
      makePlace('t-r2', 1500, 300, { rank: 2 }),
      makePlace('b-unranked', 600, 700),
      makePlace('c-r1', 900, 700, { rank: 1 }),
    ];
    const ref = JSON.stringify(buildLabelsPayload(base, []).payload);
    const reversed = JSON.stringify(buildLabelsPayload([...base].reverse(), []).payload);
    const rotated = JSON.stringify(buildLabelsPayload([...base.slice(3), ...base.slice(0, 3)], []).payload);
    assert.strictEqual(reversed, ref);
    assert.strictEqual(rotated, ref);

    const parsed = JSON.parse(ref);
    assert.deepStrictEqual(
      parsed.labels.map((l) => [l.id, l.rank]),
      [
        ['c-r1', 1],
        ['z-r1', 1],
        ['s-r2', 2],
        ['t-r2', 2],
        ['a-unranked', 3],
        ['b-unranked', 3],
        ['m-r3', 3],
      ]
    );
  });

  test('unranked place within Jerusalem CLUSTER_R joins cluster (rank>=2 parity), rank=1 does not', () => {
    const places = [
      makePlace('jerusalem', 650, 800, { rank: 1, nameRu: 'Иерусалим' }),
      makePlace('near-unranked', 660, 805, { nameRu: 'Близкое' }),
      makePlace('near-r1', 640, 795, { rank: 1, nameRu: 'Важное' }),
      makePlace('far-unranked', 900, 800, { nameRu: 'Дальнее' }),
    ];
    const { payload } = buildLabelsPayload(places, []);
    assert.strictEqual(payload.clusters.length, 1);
    assert.deepStrictEqual(payload.clusters[0].memberIds, ['near-unranked']);
    const farLabel = payload.labels.find((l) => l.id === 'far-unranked');
    assert.strictEqual(farLabel.rank, 3);
    assert.strictEqual(farLabel.zbucket, 'close');
  });

  test('unplaced unranked place goes to hiddenAtStatic (rank=3), while unplaced r1/r2 fails gate', () => {
    // Label wider than viewBox (1900u) guarantees all 16 anchors fail inFrame() cleanly
    const wide = 'Д'.repeat(200);
    const blockedUnranked = makePlace('edge-u', 950, 700, { nameRu: wide });
    const rU = buildLabelsPayload([blockedUnranked], []).payload.report;
    assert.deepStrictEqual(rU.hiddenAtStatic, ['edge-u']);
    assert.deepStrictEqual(rU.unresolved, []);

    const blockedR2 = makePlace('edge-r2', 950, 700, { rank: 2, nameRu: wide });
    const r2 = buildLabelsPayload([blockedR2], []).payload.report;
    assert.deepStrictEqual(r2.hiddenAtStatic, []);
    assert.deepStrictEqual(r2.unresolved, ['edge-r2']);
  });

  test('CLI fails closed on unresolved r1/r2 collision without modifying existing labels-levant.json', (tmp) => {
    const prev = '{"sentinel":"keep-me"}\n';
    const sb = makeSandbox(tmp, {
      places: [makePlace('edge-r1', 950, 700, { rank: 1, nameRu: 'Д'.repeat(200) })],
      existingOut: prev,
    });
    const res = spawnSync(process.execPath, [sb.script, '--gate'], { encoding: 'utf8' });
    assert.strictEqual(res.status, 1);
    assert.match(res.stderr, /не изменён/);
    assert.strictEqual(fs.readFileSync(sb.outPath, 'utf8'), prev);
  });

  test('CLI fails closed on invalid rank without modifying existing labels-levant.json', (tmp) => {
    const prev = '{"sentinel":"keep-me"}\n';
    const sb = makeSandbox(tmp, {
      places: [makePlace('bad', 500, 500, { rank: 4 })],
      existingOut: prev,
    });
    const res = spawnSync(process.execPath, [sb.script, '--gate'], { encoding: 'utf8' });
    assert.strictEqual(res.status, 1);
    assert.match(res.stderr, /invalid rank/);
    assert.strictEqual(fs.readFileSync(sb.outPath, 'utf8'), prev);
  });

  test('CLI rejects symlink and cleans .tmp-* on rename failure leaving previous file byte-identical', (tmp) => {
    const sbA = makeSandbox(path.join(tmp, 'sym'), {
      places: [makePlace('ok', 500, 500, { nameRu: 'Ур' })],
      existingOut: '{"orig":1}\n',
    });
    const realFile = path.join(tmp, 'sym', 'real.json');
    fs.renameSync(sbA.outPath, realFile);
    fs.symlinkSync(realFile, sbA.outPath);
    const rA = spawnSync(process.execPath, [sbA.script, '--gate'], { encoding: 'utf8' });
    assert.strictEqual(rA.status, 1);
    assert.match(rA.stderr, /not a regular file/);
    assert.strictEqual(fs.readFileSync(realFile, 'utf8'), '{"orig":1}\n');
    assert.strictEqual(fs.readdirSync(path.dirname(sbA.outPath)).filter((n) => n.includes('.tmp-')).length, 0);

    const sbB = makeSandbox(path.join(tmp, 'eio'), {
      places: [makePlace('ok', 500, 500, { nameRu: 'Ур' })],
      existingOut: '{"orig":2}\n',
    });
    const preload = path.join(tmp, 'eio', 'fail-rename.js');
    fs.writeFileSync(preload, `const fs = require('fs');
const orig = fs.renameSync;
fs.renameSync = function (s, d, ...rest) {
  if (String(d).endsWith('labels-levant.json')) {
    const e = new Error('simulated EIO'); e.code = 'EIO'; throw e;
  }
  return orig.call(this, s, d, ...rest);
};\n`);
    const rB = spawnSync(process.execPath, ['-r', preload, sbB.script, '--gate'], { encoding: 'utf8' });
    assert.strictEqual(rB.status, 1);
    assert.match(rB.stderr, /EIO/);
    assert.strictEqual(fs.readFileSync(sbB.outPath, 'utf8'), '{"orig":2}\n');
    assert.strictEqual(fs.readdirSync(path.dirname(sbB.outPath)).filter((n) => n.includes('.tmp-')).length, 0);
  });

  test('committed labels-levant.json matches live data byte-for-byte with valid monotonic rank and no fabricated card rank', () => {
    const placesDir = path.join(ROOT, 'data', 'atlas', 'places');
    const routesDir = path.join(ROOT, 'data', 'atlas', 'routes');
    const load = (dir) => fs.readdirSync(dir)
      .filter((f) => f.endsWith('.json') && f !== '_index.json')
      .sort((a, b) => a.localeCompare(b))
      .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));

    const expected = JSON.stringify(buildLabelsPayload(load(placesDir), load(routesDir)).payload, null, 2) + '\n';
    const actual = fs.readFileSync(COMMITTED_OUT, 'utf8');
    assert.strictEqual(actual, expected, 'data/atlas/generated/labels-levant.json is stale; run node scripts/atlas-labels.js --gate');

    const parsed = JSON.parse(actual);
    assert.strictEqual(parsed.report.unresolved.length, 0);
    for (let i = 0; i < parsed.labels.length; i++) {
      const l = parsed.labels[i];
      assert.ok([1, 2, 3].includes(l.rank), `label "${l.id}" must have integer rank 1|2|3, got ${JSON.stringify(l.rank)}`);
      if (i > 0) {
        assert.ok(parsed.labels[i - 1].rank <= l.rank, `rank order broken between ${parsed.labels[i - 1].id} (${parsed.labels[i - 1].rank}) and ${l.id} (${l.rank})`);
      }
    }
    const mariCard = JSON.parse(fs.readFileSync(path.join(placesDir, 'mari.json'), 'utf8'));
    const mari = parsed.labels.find((l) => l.id === 'mari');
    assert.ok(mari, 'mari must be placed in labels-levant.json');
    assert.strictEqual(mari.rank, effectiveRank(mariCard));
  });

  console.log(`\n✅ atlas-labels-contract-test: ${passed}/${passed} PASS`);
  return passed;
}

if (require.main === module) {
  runAll();
} else {
  module.exports = { runAll };
}
