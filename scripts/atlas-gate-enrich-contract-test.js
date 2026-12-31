#!/usr/bin/env node
/**
 * atlas-gate-enrich-contract-test.js — автономный контрактный тест
 * scripts/atlas-gate.js (G1/G2/G4, read-only без записи reports/) и
 * scripts/atlas-enrich-places.js (fail-closed до записи DRAFT, идемпотентность,
 * валидация пересечения overrides/noMatch и дублей, защита от симлинков).
 *
 * Все мутации выполняются исключительно в os.tmpdir().
 * Запуск: node scripts/atlas-gate-enrich-contract-test.js
 */
'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GATE_SRC = path.join(ROOT, 'scripts', 'atlas-gate.js');
const ENRICH_SRC = path.join(ROOT, 'scripts', 'atlas-enrich-places.js');
const LABEL_AUDIT_SRC = path.join(ROOT, 'scripts', 'atlas-label-audit.js');
const { evaluateG2, evaluateG4 } = require(GATE_SRC);

function makeEnrichSandbox(tmp, { draft, mapping, ancient = [], modern = [], withCache = true } = {}) {
  fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
  fs.copyFileSync(ENRICH_SRC, path.join(tmp, 'scripts', 'atlas-enrich-places.js'));
  fs.mkdirSync(path.join(tmp, 'data', 'atlas'), { recursive: true });
  const draftPath = path.join(tmp, 'data', 'atlas', 'places-draft.json');
  fs.writeFileSync(draftPath, JSON.stringify(draft, null, 2) + '\n');
  fs.writeFileSync(path.join(tmp, 'data', 'atlas', 'openbible-mapping.json'), JSON.stringify(mapping, null, 2) + '\n');
  if (withCache) {
    fs.mkdirSync(path.join(tmp, '.cache', 'openbible'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, '.cache', 'openbible', 'ancient.jsonl'),
      ancient.map((r) => JSON.stringify(r)).join('\n') + (ancient.length ? '\n' : '')
    );
    fs.writeFileSync(
      path.join(tmp, '.cache', 'openbible', 'modern.jsonl'),
      modern.map((r) => JSON.stringify(r)).join('\n') + (modern.length ? '\n' : '')
    );
  }
  return {
    script: path.join(tmp, 'scripts', 'atlas-enrich-places.js'),
    draftPath,
    reportPath: path.join(tmp, 'reports', 'atlas-enrich.md'),
  };
}

function runAll() {
  let passed = 0;
  function test(name, fn) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ge-test-'));
    try {
      fn(tmp);
      passed++;
      console.log(`✅ ${name}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  // --- atlas-gate.js ---

  test('G2 passes on clean live maps (avraam, ishod, nachalo, pavel, revelation) and writes no reports/', () => {
    const reportPath = path.join(ROOT, 'reports', 'atlas-label-audit.md');
    const existedBefore = fs.existsSync(reportPath);
    for (const slug of ['avraam', 'ishod', 'nachalo', 'pavel', 'revelation']) {
      const route = JSON.parse(fs.readFileSync(path.join(ROOT, 'karty', slug, 'route.json'), 'utf8'));
      const g2 = evaluateG2(route, slug);
      assert.strictEqual(g2.ok, true, `expected G2 PASS for ${slug}, got: ${g2.detail}`);
      assert.match(g2.detail, /labels=0, label→marker=0, marker↔marker=0, clipped=0, safe=0$/);
    }
    assert.strictEqual(fs.existsSync(reportPath), existedBefore, 'evaluateG2 must not write reports/atlas-label-audit.md');
  });

  test('G2 fails on live map with known overlaps (yeshua) and on synthetic overlap/clipping fixture', () => {
    const yeshua = JSON.parse(fs.readFileSync(path.join(ROOT, 'karty', 'yeshua', 'route.json'), 'utf8'));
    assert.strictEqual(evaluateG2(yeshua, 'yeshua').ok, false);

    const synthetic = {
      meta: { canvas: { w: 200, h: 120 } },
      places: [
        { id: 'a', name: 'А', x: 80, y: 60, side: 'r' },
        { id: 'b', name: 'Б', x: 80, y: 60, side: 'l' },
      ],
    };
    const g2 = evaluateG2(synthetic, 'fixture');
    assert.strictEqual(g2.ok, false);
    assert.match(g2.detail, /marker↔marker=1/);
  });

  test('G4 checks bidirectional parity, skips _index.json, catches missing/mismatch/orphan/duplicate/corrupt', (tmp) => {
    const placesDir = path.join(tmp, 'places');
    fs.mkdirSync(placesDir);
    fs.writeFileSync(path.join(placesDir, '_index.json'), JSON.stringify({ count: 2, ids: ['ur', 'harran'] }));
    fs.writeFileSync(path.join(placesDir, 'ur.json'), JSON.stringify({ id: 'ur', maps: [{ slug: 'demo', localId: 'ur' }] }));
    fs.writeFileSync(path.join(placesDir, 'harran.json'), JSON.stringify({ id: 'harran', maps: [{ slug: 'demo', localId: 'harran' }] }));

    const cleanRoute = { places: [{ id: 'ur', placeId: 'ur' }, { id: 'harran', placeId: 'harran' }] };
    assert.strictEqual(evaluateG4(cleanRoute, 'demo', placesDir).ok, true);

    // missing placeId
    const rMissing = evaluateG4({ places: [{ id: 'ur' }, { id: 'harran', placeId: 'harran' }] }, 'demo', placesDir);
    assert.strictEqual(rMissing.ok, false);
    assert.match(rMissing.detail, /без placeId: ur/);

    // forward mismatch
    const rMismatch = evaluateG4({ places: [{ id: 'ur', placeId: 'wrong' }, { id: 'harran', placeId: 'harran' }] }, 'demo', placesDir);
    assert.strictEqual(rMismatch.ok, false);
    assert.match(rMismatch.detail, /расхождение: ur/);

    // reverse orphan in registry (harran absent from route)
    const rOrphan = evaluateG4({ places: [{ id: 'ur', placeId: 'ur' }] }, 'demo', placesDir);
    assert.strictEqual(rOrphan.ok, false);
    assert.match(rOrphan.detail, /лишние в реестре: harran→harran/);

    // duplicate localId claim by two place cards
    fs.writeFileSync(path.join(placesDir, 'ur-dup.json'), JSON.stringify({ id: 'ur-dup', maps: [{ slug: 'demo', localId: 'ur' }] }));
    const rDup = evaluateG4(cleanRoute, 'demo', placesDir);
    assert.strictEqual(rDup.ok, false);
    assert.match(rDup.detail, /дубли localId: ur/);
    fs.unlinkSync(path.join(placesDir, 'ur-dup.json'));

    // corrupt JSON card
    fs.writeFileSync(path.join(placesDir, 'bad.json'), '{broken');
    const rBad = evaluateG4(cleanRoute, 'demo', placesDir);
    assert.strictEqual(rBad.ok, false);
    assert.match(rBad.detail, /битые файлы: bad\.json/);
  });

  test('G4 passes on all 11 live maps against committed data/atlas/places/', () => {
    const placesDir = path.join(ROOT, 'data', 'atlas', 'places');
    const slugs = fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d.name, 'route.json')))
      .map((d) => d.name)
      .sort();
    assert.strictEqual(slugs.length, 11);
    for (const slug of slugs) {
      const route = JSON.parse(fs.readFileSync(path.join(ROOT, 'karty', slug, 'route.json'), 'utf8'));
      const g4 = evaluateG4(route, slug, placesDir);
      assert.strictEqual(g4.ok, true, `expected G4 PASS for ${slug}: ${g4.detail}`);
    }
  });

  test('atlas-gate CLI rejects path-traversal/invalid slug (exit 2) and handles invalid route JSON without crash or reports/ write', (tmp) => {
    const bad = spawnSync(process.execPath, [GATE_SRC, '../etc'], { encoding: 'utf8' });
    assert.strictEqual(bad.status, 2);
    assert.match(bad.stderr, /некорректный slug/);

    const extra = spawnSync(process.execPath, [GATE_SRC, 'ishod', 'extra'], { encoding: 'utf8' });
    assert.strictEqual(extra.status, 2);

    // Isolated sandbox with corrupt route.json
    fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
    fs.copyFileSync(GATE_SRC, path.join(tmp, 'scripts', 'atlas-gate.js'));
    fs.copyFileSync(LABEL_AUDIT_SRC, path.join(tmp, 'scripts', 'atlas-label-audit.js'));
    fs.writeFileSync(path.join(tmp, 'scripts', 'atlas-inventory.js'), 'console.log("✅ ok");');
    fs.writeFileSync(path.join(tmp, 'scripts', 'atlas-data-check.js'), 'console.log("✅ ok");');
    fs.mkdirSync(path.join(tmp, 'karty', 'demo'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'karty', 'demo', 'route.json'), '{not-json');
    fs.mkdirSync(path.join(tmp, 'data', 'atlas', 'places'), { recursive: true });

    const res = spawnSync(process.execPath, [path.join(tmp, 'scripts', 'atlas-gate.js'), 'demo'], { encoding: 'utf8' });
    assert.strictEqual(res.status, 1);
    assert.match(res.stdout, /❌ G1 .*invalid JSON/);
    assert.strictEqual(fs.existsSync(path.join(tmp, 'reports')), false);
  });

  // --- atlas-enrich-places.js ---

  test('atlas-enrich fails closed on unmapped place WITHOUT modifying places-draft.json byte-for-byte', (tmp) => {
    const sb = makeEnrichSandbox(tmp, {
      draft: {
        $comment: 'Draft.',
        stats: { occurrences: 2 },
        places: [
          { id: 'ur', names: { ru: 'Ур' }, maps: [{ slug: 'avraam', localId: 'ur' }] },
          { id: 'mystery', names: { ru: 'Неизвестно' }, maps: [{ slug: 'avraam', localId: 'mystery' }] },
        ],
      },
      mapping: { overrides: { ur: 'ur-1' }, noMatch: {} },
      ancient: [{
        url_slug: 'ur-1',
        linked_data: { w: { id: 'Q5373099' } },
        modern_associations: { m1: { name: 'Tell el-Muqayyar', score: 703, url_slug: 'tell-el-muqayyar' } },
        verses: [{ readable: 'Gen 11:28' }],
      }],
      modern: [{ id: 'm1', lonlat: '46.1031,30.9628', precision: { type: 'exact' } }],
    });
    const before = fs.readFileSync(sb.draftPath, 'utf8');

    const res = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
    assert.strictEqual(res.status, 1);
    assert.match(res.stderr, /не изменён/);
    assert.match(res.stderr, /mystery/);
    assert.strictEqual(fs.readFileSync(sb.draftPath, 'utf8'), before, 'places-draft.json must stay byte-identical on unmapped fail');
    assert.strictEqual(fs.existsSync(sb.reportPath), true, 'diagnostic report should still be generated');
    assert.match(fs.readFileSync(sb.reportPath, 'utf8'), /- mystery/);
  });

  test('atlas-enrich is byte-for-byte idempotent on rerun (no duplicate no-match or $comment)', (tmp) => {
    const sb = makeEnrichSandbox(tmp, {
      draft: {
        $comment: 'Draft.',
        stats: { occurrences: 2 },
        places: [
          { id: 'ur', names: { ru: 'Ур' }, maps: [{ slug: 'avraam', localId: 'ur' }] },
          { id: 'masada', names: { ru: 'Масада' }, notes: 'initial note', maps: [{ slug: 'maccabim', localId: 'masada' }] },
        ],
      },
      mapping: { overrides: { ur: 'ur-1' }, noMatch: { masada: 'outside protestant canon' } },
      ancient: [{
        url_slug: 'ur-1',
        linked_data: { w: { id: 'Q5373099' } },
        modern_associations: { m1: { name: 'Tell el-Muqayyar', score: 703, url_slug: 'tell-el-muqayyar' } },
        verses: [{ readable: 'Gen 11:28' }],
      }],
      modern: [{ id: 'm1', lonlat: '46.1031,30.9628', precision: { type: 'exact' } }],
    });

    const r1 = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
    assert.strictEqual(r1.status, 0, r1.stderr);
    const after1 = fs.readFileSync(sb.draftPath, 'utf8');

    const r2 = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
    assert.strictEqual(r2.status, 0, r2.stderr);
    const after2 = fs.readFileSync(sb.draftPath, 'utf8');

    assert.strictEqual(after2, after1, 'second run must produce byte-identical places-draft.json');
    const parsed = JSON.parse(after2);
    const masada = parsed.places.find((p) => p.id === 'masada');
    assert.strictEqual(masada.notes, 'initial note | no-match: outside protestant canon');
    assert.strictEqual(parsed.$comment.split('Обогащено atlas-enrich-places.js').length - 1, 1);
  });

  test('atlas-enrich preserves regional precision across ranking and repeated imports', (tmp) => {
    const previousRegion = id => ({
      id, geo: { lat: 31, lng: 35, accuracyMeters: 25000 }, sameAs: { openbible: id },
      identifications: [{ lat: 31, lng: 35, accuracyMeters: 25000, score: 370,
        sources: [{ ref: `OpenBible.info geo: ${id} → south`, level: 'B' }] }],
    });
    const regional = { name: 'southern area', score: 370, url_slug: 'south' };
    const exact = { name: 'reference site', score: 120, url_slug: 'site' };
    const sb = makeEnrichSandbox(tmp, {
      draft: { places: [
        { ...previousRegion('regional'), needsReview: true },
        { id: 'site' },
        previousRegion('no-point'),
      ] },
      mapping: {},
      ancient: [
        { url_slug: 'regional', modern_associations: { m1: exact, m2: regional } },
        { url_slug: 'site', modern_associations: { m2: regional, m1: { ...exact, score: 700 } } },
        { url_slug: 'no-point', modern_associations: { m3: regional, m4: regional, m5: regional } },
      ],
      modern: [
        { id: 'm1', lonlat: '35.2,31.4', precision: { type: 'exact' } },
        { id: 'm2', lonlat: '35.3,31.5', precision: { type: 'region', description: 'point in region' } },
        { id: 'm3', precision: { type: 'region' } },
        { id: 'm4', lonlat: '35, ', precision: { type: 'region' } },
        { id: 'm5', lonlat: '35,95', precision: { type: 'region' } },
      ],
    });
    function run() {
      const result = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
      assert.strictEqual(result.status, 0, result.stderr);
      return fs.readFileSync(sb.draftPath, 'utf8');
    }
    const first = run();
    assert.strictEqual(run(), first);
    const result = JSON.parse(first);
    assert.strictEqual(result.stats.enrichment.withGeo, 2);
    const [area, site, unknown] = result.places;
    assert.deepStrictEqual(area.geo, { lat: 31.5, lng: 35.3, precisionType: 'region' });
    assert.strictEqual(area.needsReview, true);
    assert.deepStrictEqual(area.identifications[0], {
      status: 'candidate', label: 'southern area', lat: 31.5, lng: 35.3,
      precisionType: 'region', score: 370,
      sources: [{ ref: 'OpenBible.info geo: regional → south', level: 'B' }],
    });
    assert.deepStrictEqual(site.geo, { lat: 31.4, lng: 35.2, accuracyMeters: 100 });
    assert.strictEqual(site.identifications[1].precisionType, 'region');
    assert(!Object.hasOwn(site.identifications[1], 'accuracyMeters'));
    assert(!Object.hasOwn(unknown, 'geo'));
    assert.strictEqual(unknown.identifications.length, 3);
    for (const entry of unknown.identifications) {
      assert.strictEqual(entry.precisionType, 'region');
      for (const key of ['accuracyMeters', 'lat', 'lng']) assert(!Object.hasOwn(entry, key));
    }
  });

  test('atlas-enrich rebuilds only its own geo on changed, invalid and missing associations', (tmp) => {
    const ids = ['region', 'exact', 'empty', 'missing', 'valid'];
    const ancient = ids.map(id => ({
      url_slug: id, modern_associations: { [id]: { name: id, score: 550 } },
    }));
    const modern = ids.map(id => ({ id, lonlat: '35.3,31.5', precision: { type: 'region' } }));
    const sb = makeEnrichSandbox(tmp, {
      draft: { places: ids.map(id => ({ id })) }, mapping: {}, ancient, modern,
    });
    function run() {
      const result = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
      assert.strictEqual(result.status, 0, result.stderr);
      return fs.readFileSync(sb.draftPath, 'utf8');
    }
    const first = JSON.parse(run());
    assert.strictEqual(first.stats.enrichment.withGeo, 5);
    for (const p of first.places) assert.deepStrictEqual(p.geo, { lat: 31.5, lng: 35.3, precisionType: 'region' });

    ancient[2].modern_associations = {};
    modern[0].lonlat = modern[1].lonlat = '35,95';
    modern[1].precision.type = modern[4].precision.type = 'exact';
    modern[4].lonlat = '35.2,31.9';
    modern.splice(3, 1);
    for (const [file, rows] of Object.entries({ ancient, modern })) {
      fs.writeFileSync(path.join(tmp, '.cache/openbible', file + '.jsonl'), rows.map(row => JSON.stringify(row)).join('\n'));
    }
    const second = run();
    const { places, stats } = JSON.parse(second);
    assert.deepStrictEqual(places.filter(p => p.geo).map(p => p.id), ['valid']);
    assert.strictEqual(stats.enrichment.withGeo, 1);
    assert.deepStrictEqual(places[4].geo, { lat: 31.9, lng: 35.2, accuracyMeters: 100 });
    assert(!Object.hasOwn(places[2], 'identifications'));
    for (const i of [0, 1, 3]) {
      const [candidate] = places[i].identifications;
      assert.strictEqual(candidate.score, 550);
      assert(!Object.hasOwn(candidate, 'lat') && !Object.hasOwn(candidate, 'lng'));
    }
    assert.strictEqual(run(), second);
  });

  test('atlas-enrich preserves manual coordinates across a new match, a remap and noMatch', (tmp) => {
    const manual = { lat: 33, lng: 36, accuracyMeters: 25000 };
    const corrected = { lat: 34, lng: 37, accuracyMeters: 100 };
    const sb = makeEnrichSandbox(tmp, {
      draft: { places: [{ id: 'site', geo: manual }, { id: 'edited' }, { id: 'gone' }] },
      mapping: {},
      ancient: ['site', 'edited', 'replacement', 'gone'].map(url_slug => ({
        url_slug, modern_associations: { m: { name: 'town', score: 600 } },
      })),
      modern: [{ id: 'm', lonlat: '35,32', precision: { type: 'exact' } }],
    });
    function run() {
      const result = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
      assert.strictEqual(result.status, 0, result.stderr);
      return fs.readFileSync(sb.draftPath, 'utf8');
    }
    const first = JSON.parse(run());
    assert.deepStrictEqual(first.places[0].geo, manual);
    assert.deepStrictEqual(first.places[1].geo, { lat: 32, lng: 35, accuracyMeters: 100 });
    first.places[1].geo = corrected;
    fs.writeFileSync(sb.draftPath, JSON.stringify(first));
    fs.writeFileSync(path.join(tmp, 'data/atlas/openbible-mapping.json'), JSON.stringify({
      overrides: { edited: 'replacement' }, noMatch: { gone: 'outside canon' },
    }));
    const second = run();
    const { places, stats } = JSON.parse(second);
    assert.deepStrictEqual(places.map(p => p.geo), [manual, corrected, undefined]);
    assert.strictEqual(places[1].sameAs.openbible, 'replacement');
    assert(!places[2].sameAs?.openbible && !places[2].identifications);
    assert.strictEqual(stats.enrichment.withGeo, 2);
    assert.strictEqual(run(), second);
  });

  test('atlas-enrich rejects mixed editorial evidence before replacing the draft', (tmp) => {
    const sb = makeEnrichSandbox(tmp, {
      draft: { places: [{ id: 'site', identifications: [{ sources: [{ ref: 'field survey' }] }] }] },
      mapping: {}, ancient: [{ url_slug: 'site' }],
    });
    const original = fs.readFileSync(sb.draftPath);
    const result = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
    assert.strictEqual(result.status, 1);
    assert.match(result.stderr, /site.*ручные идентификации/);
    assert.deepStrictEqual(fs.readFileSync(sb.draftPath), original);
  });

  test('OpenBible 7eb18a5 regional identifications agree in the draft and canonical atlas', () => {
    const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'atlas', file), 'utf8'));
    const draft = read('places-draft.json').places;
    const deadSea = ['south-of-the-lisan', 'north-of-the-dead-sea'];
    const regions = {
      ur: ['urartu'], sodom: deadSea, zoar: deadSea,
      pihahiroth: ['plain-near-jabal-jinayfah', 'between-maghfar-and-lake-timsah'],
    };
    for (const [id, slugs] of Object.entries(regions)) {
      const current = read(`places/${id}.json`);
      const record = draft.find(p => p.id === id);
      for (const slug of slugs) {
        const ref = `OpenBible.info geo: ${current.sameAs.openbible} → ${slug}`;
        const select = place => place.identifications.filter(i => i.sources.some(s => s.ref === ref));
        const matches = select(current);
        assert.strictEqual(matches.length, 1, ref);
        const area = matches[0];
        assert.strictEqual(area.precisionType, 'region', ref);
        assert(!Object.hasOwn(area, 'accuracyMeters'), ref);
        const proposed = select(record);
        assert.strictEqual(proposed.length, 1, ref);
        assert.strictEqual(proposed[0].precisionType, 'region', ref);
        assert(!Object.hasOwn(proposed[0], 'accuracyMeters'), ref);
        for (const place of [current, record]) {
          if (place.geo?.lat === area.lat && place.geo.lng === area.lng) {
            assert.strictEqual(place.geo.precisionType, 'region', ref);
            assert(!Object.hasOwn(place.geo, 'accuracyMeters'), ref);
          }
        }
      }
    }
  });

  test('atlas-enrich handles missing $comment and missing stats without TypeError', (tmp) => {
    const sb = makeEnrichSandbox(tmp, {
      draft: { places: [{ id: 'masada', names: { ru: 'Масада' }, maps: [] }] },
      mapping: { overrides: {}, noMatch: { masada: 'outside canon' } },
    });
    const res = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
    assert.strictEqual(res.status, 0, res.stderr);
    const parsed = JSON.parse(fs.readFileSync(sb.draftPath, 'utf8'));
    assert.match(parsed.$comment, /^Обогащено atlas-enrich-places\.js/);
    assert.strictEqual(parsed.stats.enrichment.noMatchDocumented, 1);
  });

  test('atlas-enrich rejects overlapping overrides/noMatch and duplicate draft place IDs before writing', (tmp) => {
    const sbA = makeEnrichSandbox(path.join(tmp, 'a'), {
      draft: { $comment: 'D', stats: {}, places: [{ id: 'ur', maps: [] }] },
      mapping: { overrides: { ur: 'ur-1' }, noMatch: { ur: 'conflict' } },
      ancient: [{ url_slug: 'ur-1' }],
    });
    const beforeA = fs.readFileSync(sbA.draftPath, 'utf8');
    const rA = spawnSync(process.execPath, [sbA.script], { encoding: 'utf8' });
    assert.strictEqual(rA.status, 1);
    assert.match(rA.stderr, /одновременно в overrides и noMatch/);
    assert.strictEqual(fs.readFileSync(sbA.draftPath, 'utf8'), beforeA);

    const sbB = makeEnrichSandbox(path.join(tmp, 'b'), {
      draft: { $comment: 'D', stats: {}, places: [{ id: 'ur', maps: [] }, { id: 'ur', maps: [] }] },
      mapping: { overrides: {}, noMatch: { ur: 'dup' } },
    });
    const beforeB = fs.readFileSync(sbB.draftPath, 'utf8');
    const rB = spawnSync(process.execPath, [sbB.script], { encoding: 'utf8' });
    assert.strictEqual(rB.status, 1);
    assert.match(rB.stderr, /дублирующийся id "ur"/);
    assert.strictEqual(fs.readFileSync(sbB.draftPath, 'utf8'), beforeB);
  });

  test('atlas-enrich rejects missing OpenBible cache and symlink at places-draft.json', (tmp) => {
    const sbA = makeEnrichSandbox(path.join(tmp, 'a'), {
      draft: { $comment: 'D', stats: {}, places: [{ id: 'masada', maps: [] }] },
      mapping: { overrides: {}, noMatch: { masada: 'x' } },
      withCache: false,
    });
    const beforeA = fs.readFileSync(sbA.draftPath, 'utf8');
    const rA = spawnSync(process.execPath, [sbA.script], { encoding: 'utf8' });
    assert.strictEqual(rA.status, 1);
    assert.strictEqual(fs.readFileSync(sbA.draftPath, 'utf8'), beforeA);

    const sbB = makeEnrichSandbox(path.join(tmp, 'b'), {
      draft: { $comment: 'D', stats: {}, places: [{ id: 'masada', maps: [] }] },
      mapping: { overrides: {}, noMatch: { masada: 'x' } },
    });
    const realFile = path.join(tmp, 'b', 'real-draft.json');
    fs.renameSync(sbB.draftPath, realFile);
    const beforeReal = fs.readFileSync(realFile, 'utf8');
    fs.symlinkSync(realFile, sbB.draftPath);
    const rB = spawnSync(process.execPath, [sbB.script], { encoding: 'utf8' });
    assert.strictEqual(rB.status, 1);
    assert.match(rB.stderr, /not a regular file/);
    assert.strictEqual(fs.readFileSync(realFile, 'utf8'), beforeReal);
    assert.strictEqual(
      fs.readdirSync(path.dirname(sbB.draftPath)).filter((n) => n.includes('.tmp-')).length,
      0
    );
  });

  test('atlas-enrich leaves previous draft byte-identical and cleans .tmp-* on write/rename failure', (tmp) => {
    for (const mode of ['write', 'rename']) {
      const sub = path.join(tmp, mode);
      const sb = makeEnrichSandbox(sub, {
        draft: {
          $comment: 'Previous valid draft.',
          stats: { occurrences: 1 },
          places: [{ id: 'masada', names: { ru: 'Масада' }, maps: [] }],
        },
        mapping: { overrides: {}, noMatch: { masada: 'outside canon' } },
      });
      const before = fs.readFileSync(sb.draftPath, 'utf8');
      const preload = path.join(sub, 'fail-fs.js');
      const hookBody = mode === 'write'
        ? `const fs = require('fs');
const orig = fs.writeFileSync;
fs.writeFileSync = function (p, ...rest) {
  if (String(p).includes('places-draft.json.tmp-')) {
    const err = new Error('simulated ENOSPC');
    err.code = 'ENOSPC';
    throw err;
  }
  return orig.call(this, p, ...rest);
};`
        : `const fs = require('fs');
const orig = fs.renameSync;
fs.renameSync = function (src, dst, ...rest) {
  if (String(dst).endsWith('places-draft.json')) {
    const err = new Error('simulated EIO');
    err.code = 'EIO';
    throw err;
  }
  return orig.call(this, src, dst, ...rest);
};`;
      fs.writeFileSync(preload, hookBody + '\n');

      const res = spawnSync(process.execPath, ['-r', preload, sb.script], { encoding: 'utf8' });
      assert.strictEqual(res.status, 1, `expected exit 1 on ${mode} failure`);
      assert.match(res.stderr, mode === 'write' ? /ENOSPC/ : /EIO/);
      assert.strictEqual(
        fs.readFileSync(sb.draftPath, 'utf8'),
        before,
        `places-draft.json must stay byte-identical on ${mode} failure`
      );
      assert.strictEqual(
        fs.readdirSync(path.dirname(sb.draftPath)).filter((n) => n.includes('.tmp-')).length,
        0,
        `no leftover .tmp-* files after ${mode} failure`
      );
    }
  });

  test('atlas-enrich leaves stale previously-enriched draft byte-identical when new unmapped place appears', (tmp) => {
    const sb = makeEnrichSandbox(tmp, {
      draft: {
        $comment: 'Draft. Обогащено atlas-enrich-places.js из OpenBible (old snapshot).',
        attribution: 'old-attribution',
        stats: { occurrences: 2, enrichment: { matchedAuto: 0, matchedCurated: 1, noMatchDocumented: 0, unmapped: 0, withGeo: 1, withWikidata: 1 } },
        places: [
          {
            id: 'ur',
            names: { ru: 'Ур' },
            geo: { lat: 30.96, lng: 46.1 },
            sameAs: { openbible: 'ur-1', wikidata: 'Q5373099' },
            maps: [{ slug: 'avraam', localId: 'ur' }],
          },
          { id: 'unmapped-new', names: { ru: 'Новое место' }, maps: [{ slug: 'avraam', localId: 'unmapped-new' }] },
        ],
      },
      mapping: { overrides: { ur: 'ur-1' }, noMatch: {} },
      ancient: [{
        url_slug: 'ur-1',
        linked_data: { w: { id: 'Q5373099' } },
        modern_associations: { m1: { name: 'Tell el-Muqayyar', score: 999, url_slug: 'tell-el-muqayyar' } },
        verses: [{ readable: 'Gen 11:28' }],
      }],
      modern: [{ id: 'm1', lonlat: '46.1031,30.9628', precision: { type: 'exact' } }],
    });
    const before = fs.readFileSync(sb.draftPath, 'utf8');
    const res = spawnSync(process.execPath, [sb.script], { encoding: 'utf8' });
    assert.strictEqual(res.status, 1);
    assert.strictEqual(fs.readFileSync(sb.draftPath, 'utf8'), before);
    assert.match(fs.readFileSync(sb.reportPath, 'utf8'), /- unmapped-new/);
  });

  console.log(`\n✅ atlas-gate-enrich-contract-test: ${passed}/${passed} PASS`);
  return passed;
}

if (require.main === module) {
  runAll();
} else {
  module.exports = { runAll };
}
