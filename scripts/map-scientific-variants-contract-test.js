#!/usr/bin/env node
/*
 * map-scientific-variants-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-scientific-variants.js (KANON-SYS-03).
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT,
  countRows,
  checkRouteScientificVariants,
  checkIshodAdapterOverrides,
  checkScientificVariantFiles,
} = require('./lib/map-scientific-variants.js');

function listRouteFiles() {
  return fs.readdirSync(path.join(ROOT, 'karty'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d.name, 'route.json')))
    .map((d) => `karty/${d.name}/route.json`)
    .sort();
}

function readRoute(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function codesOf(rel, route) {
  return new Set(checkRouteScientificVariants(rel, route).map((f) => f.code));
}

function runMapScientificVariantsContract() {
  const routeFiles = listRouteFiles();
  const repo = checkScientificVariantFiles(routeFiles);
  assert.deepEqual(repo.errors, [], `live routes must have 100% linked scientific_variants:\n${repo.errors.join('\n')}`);
  assert.equal(repo.ok, true);
  assert.equal(repo.totalKeys, repo.linkedKeys, 'every scientific_variants key must resolve to a place on its own route');
  assert.equal(repo.adapterChecks, 1, 'ishod custom Astro adapter overrides checked');

  // Historical Phase-3 pre-fix counts: 68 keys / 39 linked across all 11 routes (29 dead keys in 8 maps).
  // Post-fix expectation: 100% linked, zero dead keys, avraam (PR #2445) untouched at 19/19.
  const avraam = readRoute('karty/avraam/route.json');
  assert.equal(Object.keys(avraam.scientific_variants).length, 19);
  assert.equal(codesOf('karty/avraam/route.json', avraam).size, 0, 'locked avraam must satisfy linkage without edits');

  // RED 1: pre-fix revelation `ephesus` / `pergamos` dead keys (real historical bug).
  {
    const r = readRoute('karty/revelation/route.json');
    r.scientific_variants.ephesus = r.scientific_variants.ephesus_rev;
    delete r.scientific_variants.ephesus_rev;
    r.scientific_variants.pergamos = r.scientific_variants.pergamon;
    delete r.scientific_variants.pergamon;
    assert(codesOf('karty/revelation/route.json', r).has('sv-dead-key'), 'RED: ephesus/pergamos dead keys must fail');
  }
  // RED 2: off-route city injected into early-church (real historical bug).
  {
    const r = readRoute('karty/early-church/route.json');
    r.scientific_variants.philippi = [{ title: 'Филиппы', status: 'consensus', detail: 'off-route' }];
    const f = checkRouteScientificVariants('karty/early-church/route.json', r).find((x) => x.path === 'scientific_variants.philippi');
    assert(f && f.code === 'sv-dead-key' && /invisible/.test(f.message), 'RED: off-route philippi key must fail as invisible');
  }
  // RED 3: maccabim `bethzur` typo vs `beth_zur` place.
  {
    const r = readRoute('karty/maccabim/route.json');
    r.scientific_variants.bethzur = r.scientific_variants.beth_zur;
    delete r.scientific_variants.beth_zur;
    assert(codesOf('karty/maccabim/route.json', r).has('sv-dead-key'), 'RED: bethzur typo must fail');
  }
  // RED 4: meta.stats counts keys instead of rows (melachim has 7 keys / 14 rows).
  {
    const r = readRoute('karty/melachim/route.json');
    r.meta.stats.scientific_variants = Object.keys(r.scientific_variants).length;
    assert(codesOf('karty/melachim/route.json', r).has('sv-meta-row-mismatch'), 'RED: key-count substituted for row-count must fail');
  }
  // RED 5: divergent legacy variants alias.
  {
    const r = readRoute('karty/pavel/route.json');
    r.variants = clone(r.scientific_variants);
    delete r.variants.corinth;
    assert(codesOf('karty/pavel/route.json', r).has('sv-alias-divergence'), 'RED: divergent route.variants alias must fail');
  }
  // GREEN: identical legacy alias is tolerated.
  {
    const r = readRoute('karty/pavel/route.json');
    r.variants = clone(r.scientific_variants);
    assert.equal(codesOf('karty/pavel/route.json', r).size, 0);
  }
  // RED 6: custom Astro adapter overriding a non-place key.
  {
    const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'kanon-sv-adapter-'));
    try {
      const dir = path.join(tmp, 'src/components/karty/ishod');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'IshodMap.astro'), 'route.scientific_variants.kadesh = [];');
      fs.writeFileSync(path.join(dir, 'IshodStaticProjection.astro'), "const PLACE_OVERRIDDEN = 'dead_place';");
      const f = checkIshodAdapterOverrides(readRoute('karty/ishod/route.json'), { root: tmp });
      assert.deepEqual(new Set(f.map((x) => x.code)), new Set(['sv-adapter-orphan-override', 'sv-static-orphan-override']));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  // Validator + atlas-inventory integration witnesses.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-scientific-variants.js')"), 'validate-map-routes.js must import map-scientific-variants');
  assert(validatorSource.includes('checkScientificVariantFiles('), 'validate-map-routes.js must execute checkScientificVariantFiles');
  const atlasSource = fs.readFileSync(path.join(ROOT, 'scripts/atlas-inventory.js'), 'utf8');
  assert(/if\s*\(!placeIds\.has\(key\)\)\s*\{\s*errors\.push\(/.test(atlasSource), 'atlas-inventory.js must fail closed on unlinked scientific_variants key (no empty stub)');

  console.log(`MAP SCIENTIFIC VARIANTS CONTRACT: PASS — ${repo.files} routes, ${repo.linkedKeys}/${repo.totalKeys} keys linked (100%), ${repo.totalRows} rows, 6 RED mutations killed`);
}

if (require.main === module) {
  runMapScientificVariantsContract();
}

module.exports = { runMapScientificVariantsContract };
