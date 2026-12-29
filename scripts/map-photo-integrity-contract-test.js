#!/usr/bin/env node
/*
 * map-photo-integrity-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-photo-integrity.js (A08 KANON, Phase 6 / KANON-SYS-14).
 * Zero external dependencies & zero network calls; runs standalone and from map-capabilities-contract-test.js.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT,
  REGISTRY_REL,
  expectedMd5Prefix,
  loadCommonsRegistry,
  checkRoutePhotoIntegrity,
  checkPhotoIntegrityFiles,
} = require('./lib/map-photo-integrity.js');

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

function runMapPhotoIntegrityContract() {
  const routeFiles = listRouteFiles();
  const registry = loadCommonsRegistry(ROOT);
  const repo = checkPhotoIntegrityFiles(routeFiles);
  assert.deepEqual(repo.errors, [], `live routes must pass photo integrity:\n${repo.errors.slice(0, 10).join('\n')}`);
  assert.equal(repo.ok, true);
  assert.equal(repo.checked, 116, 'all 116 photos across the 10 free maps must be checked');
  assert.equal(repo.commonsFiles, 232, 'all 232 src+thumb endpoints must resolve to pinned Commons files');
  assert.equal(Object.keys(registry.files).length, 94, 'registry pins exactly the 94 used unique Commons files');
  for (const [title, entry] of Object.entries(registry.files)) {
    assert(Number.isInteger(entry.pageid) && entry.pageid > 0, `registry entry «${title}» must have positive pageid`);
    assert(entry.artist && entry.license, `registry entry «${title}» must pin artist & license`);
  }

  // Locked avraam (#2445) must be untouched by this gate.
  const av = checkRoutePhotoIntegrity('karty/avraam/route.json', readRoute('karty/avraam/route.json'));
  assert.equal(av.locked, true);
  assert.deepEqual(av.findings, []);

  // 1. Real MD5 prefix unit proofs (matches live Commons API URLs).
  assert.equal(expectedMd5Prefix('Beit Horon.jpg'), 'a/a1');
  assert.equal(expectedMd5Prefix('Hebron Cave of the Patriarchs.jpg'), '3/32');
  assert.equal(expectedMd5Prefix('Caesarea Maritima aqueduct.jpg'), '0/07');

  let red = 0;
  function expectCodes(route, registryOverride, expected, label) {
    const res = checkRoutePhotoIntegrity('karty/ishod/route.json', route, { registry: registryOverride || registry });
    const codes = new Set(res.findings.map((f) => f.code));
    for (const c of expected) {
      assert(codes.has(c), `RED (${label}): expected ${c}, got ${[...codes].join(', ') || 'NONE'}`);
    }
    red++;
  }

  // 2. Real pre-fix ishod:rameses hallucination: nonexistent file + fake MD5 + anonymous credit.
  {
    const r = readRoute('karty/ishod/route.json');
    const ph = r.places.find((p) => p.id === 'rameses').photos[0];
    ph.src = 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Qantir_Pi-Ramesses.jpg/640px-Qantir_Pi-Ramesses.jpg';
    ph.thumb = 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Qantir_Pi-Ramesses.jpg/200px-Qantir_Pi-Ramesses.jpg';
    ph.credit = 'Wikimedia Commons';
    expectCodes(r, null, ['photo-md5-mismatch', 'photo-unverified-commons-file', 'photo-anonymous-credit'], 'pre-fix Qantir hallucination');
  }
  // 3. Existing file but fabricated MD5 prefix (real Beit_Horon.jpg `/5/5e/` vs true `/a/a1/`).
  {
    const r = readRoute('karty/ishod/route.json');
    const ph = r.places.find((p) => p.id === 'rameses').photos[0];
    ph.src = 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Beit_Horon.jpg/640px-Beit_Horon.jpg';
    expectCodes(r, null, ['photo-md5-mismatch'], 'fabricated MD5 on existing Commons file');
  }
  // 4. Even a CORRECT MD5 direct upload URL fails: authored routes must use redirect-safe Special:FilePath.
  {
    const r = readRoute('karty/ishod/route.json');
    const ph = r.places.find((p) => p.id === 'rameses').photos[0];
    ph.src = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Beit_Horon.jpg/640px-Beit_Horon.jpg';
    expectCodes(r, null, ['photo-unpinned-upload-url'], 'direct upload URL with valid MD5 still unpinned');
  }
  // 5. Real pre-fix nachalo:babylon dead filename via Special:FilePath — fail closed without network.
  {
    const r = readRoute('karty/ishod/route.json');
    const ph = r.places.find((p) => p.id === 'rameses').photos[0];
    ph.src = 'https://commons.wikimedia.org/wiki/Special:FilePath/Ruins_of_Etemenanki_ziggurat.jpg?width=1280';
    expectCodes(r, null, ['photo-unverified-commons-file'], 'dead Commons filename via Special:FilePath');
  }
  // 6. Missing alt & anonymous/empty credit.
  {
    const r = readRoute('karty/ishod/route.json');
    const ph = r.places.find((p) => p.id === 'rameses').photos[0];
    ph.alt = '';
    ph.credit = '';
    expectCodes(r, null, ['photo-missing-alt', 'photo-anonymous-credit'], 'missing alt and empty credit');
  }
  // 7. Missing local file & arbitrary unpinned external URL.
  {
    const r = readRoute('karty/ishod/route.json');
    const ph = r.places.find((p) => p.id === 'rameses').photos[0];
    ph.src = '/images/karty/does-not-exist.jpg';
    expectCodes(r, null, ['photo-missing-local-file'], 'missing local file');
    ph.src = 'https://evil.example.com/photo.jpg';
    expectCodes(r, null, ['photo-unverified-external-url'], 'unpinned external non-Commons host');
  }
  // 8. Registry anti-substitution: zeroing pageid must fail even if filename key still exists.
  {
    const r = readRoute('karty/ishod/route.json');
    const badReg = clone(registry);
    badReg.files['Kolossalstatue Qantir.JPG'].pageid = 0;
    expectCodes(r, badReg, ['photo-unverified-commons-file'], 'zeroed pageid anti-substitution');
  }
  // Phase 7: four real bypasses in the Phase-6 gate, proven against its committed version.
  // The old substring regex incorrectly recognized arbitrary hosts carrying the Commons path.
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].src =
      'https://evil.example/commons.wikimedia.org/wiki/Special:FilePath/Kolossalstatue_Qantir.JPG?width=1280';
    expectCodes(r, null, ['photo-unverified-external-url'], 'foreign host with Commons URL embedded in path');
  }
  // Distinct, individually pinned files for src and thumb are not a valid photo pair.
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].thumb =
      'https://commons.wikimedia.org/wiki/Special:FilePath/Mount_Nebo_View.jpg?width=320';
    expectCodes(r, null, ['photo-src-thumb-mismatch'], 'cross-object src/thumbnail substitution');
  }
  // Merely mentioning a license was not verified against the pinned Commons artist and terms.
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].credit = 'Imaginary photographer · CC0 · Wikimedia Commons';
    expectCodes(r, null, ['photo-credit-registry-mismatch'], 'false attribution');
  }
  // A positive pageid alone is insufficient: missing artist/license voids the pin.
  {
    const r = readRoute('karty/ishod/route.json');
    const badReg = clone(registry);
    badReg.files['Kolossalstatue Qantir.JPG'].artist = '';
    expectCodes(r, badReg, ['photo-unverified-commons-file'], 'incomplete registry attribution');
  }
  // Same host, but malformed path/query, scheme, or dimensions must not pass canonical URL checks.
  for (const url of [
    'http://commons.wikimedia.org/wiki/Special:FilePath/Kolossalstatue_Qantir.JPG?width=1280',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kolossalstatue_Qantir.JPG?width=1280&download=1',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kolossalstatue_Qantir.JPG?width=1280#untrusted',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kolossalstatue_Qantir.JPG%2Fextra?width=1280',
  ]) {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].src = url;
    expectCodes(r, null, ['photo-unverified-external-url'], `noncanonical Commons URL ${url}`);
  }
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].thumb =
      'https://commons.wikimedia.org/wiki/Special:FilePath/Kolossalstatue_Qantir.JPG?width=1280';
    expectCodes(r, null, ['photo-invalid-width'], 'thumbnail requesting full-size image');
  }

  // A pinned Commons original paired with an unrelated, but existing, local
  // image used to pass: the local branch did not populate refs.thumb. The
  // reverse mixed pair must fail too; equality cannot be established offline.
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].thumb = '/images/home/directions/maps-biblical-atlas.png';
    expectCodes(r, null, ['photo-src-thumb-mismatch'], 'pinned Commons original with unrelated local thumbnail');
  }
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].src = '/images/home/directions/maps-biblical-atlas.png';
    expectCodes(r, null, ['photo-src-thumb-mismatch'], 'local original with Commons thumbnail');
  }

  // 9. A repository source file is not a deployable photo: only public/ files may back local URLs.
  for (const url of ['/karty/ishod/route.json', '/scripts/validate-map-routes.js',
    '/public/images/home/directions/maps-biblical-atlas.png',
    '/images/../../scripts/validate-map-routes.js', '/images']) {
    const r = { places: [{ id: 'local', photos: [{ src: url, alt: 'Атлас', credit: 'Проектный ассет' }] }] };
    expectCodes(r, null, ['photo-missing-local-file'], `non-deployable local source ${url}`);
  }

  // GREEN controls: a local public asset works both alone and with a same-URL thumbnail.
  {
    const r = { places: [{ id: 'local', photos: [{ src: '/images/home/directions/maps-biblical-atlas.png', alt: 'Атлас', credit: 'Проектный ассет' }] }] };
    let res = checkRoutePhotoIntegrity('karty/ishod/route.json', r, { registry });
    assert.deepEqual(res.findings, [], `GREEN local public asset must pass: ${JSON.stringify(res.findings)}`);
    r.places[0].photos[0].thumb = r.places[0].photos[0].src;
    res = checkRoutePhotoIntegrity('karty/ishod/route.json', r, { registry });
    assert.deepEqual(res.findings, [], `GREEN same local src/thumbnail must pass: ${JSON.stringify(res.findings)}`);
  }

  // Caption fields are plain text by contract. The interactive modal writes
  // label/credit into .me-photo-modal__caption via innerHTML (map-engine
  // openPhoto + swipe), and the print sheet embeds them in a <script> JSON
  // payload; a jsdom repro executed an inline onerror handler from a route
  // photo label through the data-label roundtrip. Raw '<' must fail closed.
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].label = '<img src=x onerror="window.__pwned=1">';
    expectCodes(r, null, ['photo-caption-raw-html'], 'HTML in photo label reaches modal innerHTML sink');
  }
  {
    const r = readRoute('karty/ishod/route.json');
    r.places.find((p) => p.id === 'rameses').photos[0].credit = 'Author <script>window.__pwned=1</script>';
    expectCodes(r, null, ['photo-caption-raw-html'], 'HTML in photo credit reaches modal innerHTML sink');
  }

  // 10. Validator & capabilities integration witnesses.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-photo-integrity.js')"), 'validate-map-routes.js must import map-photo-integrity');
  assert(validatorSource.includes('checkPhotoIntegrityFiles('), 'validate-map-routes.js must execute checkPhotoIntegrityFiles');
  assert(fs.existsSync(path.join(ROOT, REGISTRY_REL)), `${REGISTRY_REL} must exist`);

  console.log(`MAP PHOTO INTEGRITY CONTRACT: PASS — ${repo.checked} photos / ${repo.commonsFiles} pinned Commons endpoints (${Object.keys(registry.files).length} unique verified files), ${red} RED mutations killed, 2 GREEN local controls clean, avraam locked`);
}

if (require.main === module) {
  runMapPhotoIntegrityContract();
}

module.exports = { runMapPhotoIntegrityContract };
