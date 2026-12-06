#!/usr/bin/env node
/*
 * map-primary-source-facts-contract-test.js — positive/negative/mutation contract for
 * scripts/lib/map-primary-source-facts.js and its wiring into validate-map-routes.js.
 * Zero external dependencies; runs standalone and from map-capabilities-contract-test.js.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT,
  checkRoutePrimarySourceFacts,
  checkPrimarySourceFiles,
} = require('./lib/map-primary-source-facts.js');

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
  return new Set(checkRoutePrimarySourceFacts(rel, route).map((f) => f.code));
}

function runMapPrimarySourceFactsContract() {
  const routeFiles = listRouteFiles();
  const repoResult = checkPrimarySourceFiles(routeFiles);
  assert.deepEqual(repoResult.errors, [], `live routes must pass primary-source facts:\n${repoResult.errors.join('\n')}`);
  assert.equal(repoResult.ok, true);
  assert.equal(repoResult.checks, 4, 'all 4 primary-source rules must execute');

  const melachim = readRoute('karty/melachim/route.json');
  const ishod = readRoute('karty/ishod/route.json');
  const M = 'karty/melachim/route.json';
  const I = 'karty/ishod/route.json';

  // RED 1: pre-fix Mesha story claiming the stele confirms all events of 4Цар 3.
  {
    const r = clone(melachim);
    r.places.find((p) => p.id === 'kir_haraseth').story += ' Стела Месы (надпись на моавитском языке) подтверждает эти события.';
    assert(codesOf(M, r).has('mesha-overclaim'), 'RED: «подтверждает эти события» must fail');
  }
  // RED 2: pre-fix arch + bible_extra apologetic overclaim.
  {
    const r = clone(melachim);
    const kir = r.places.find((p) => p.id === 'kir_haraseth');
    kir.arch = 'Упоминает войну с Израилем, «дом Амврия» и божество Хамоса. Подтверждает историчность 4Цар 3.';
    kir.bible_extra = '<p class="bib-note"><b>Стела Месы — подтверждение Библии:</b> враг Израиля подтверждает библейскую историю.</p>';
    const codes = codesOf(M, r);
    assert(codes.has('mesha-overclaim'), 'RED: pre-fix arch/bible_extra must fail');
    assert(codes.has('mesha-missing-witness'), 'RED: stripped KAI 181 witnesses must fail');
  }
  // RED 3: Crusader castle photo mislabelled as Iron-Age Kir-Hareseth.
  {
    const r = clone(melachim);
    const ph = r.places.find((p) => p.id === 'kir_haraseth').photos[0];
    ph.label = 'Эль-Карак — древний Кир-Харешет';
    ph.alt = 'Эль-Карак';
    const codes = codesOf(M, r);
    assert(codes.has('karak-anachronistic-caption') && codes.has('karak-unqualified-identification'), 'RED: anachronistic Karak caption must fail');
  }
  // RED 4: Tell el-Hebua promoted back to consensus.
  {
    const r = clone(ishod);
    r.scientific_variants.etham[0].status = 'consensus';
    assert(codesOf(I, r).has('hebua-false-consensus'), 'RED: consensus status on Etham=Hebua must fail');
  }
  // RED 5: full pre-fix Tell el-Hebua II detail (Lake Timsah, 1450±30, 'br ring, 3-day Anastasi).
  {
    const r = clone(ishod);
    r.scientific_variants.etham[0].detail = "Крепость XIX династии 480×480 м у озера Тимса. Радиоуглерод: 1450±30 до н.э. Бронзовая петля с надписью «'br (еврей?) раб Яха». Папирус Anastasi I: 3 дня от Пи-Рамсеса до Хетама.";
    const codes = codesOf(I, r);
    for (const c of ['hebua-missing-witness', 'hebua-wrong-geography', 'hebua-unsupported-claim', 'hebua-phantom-inscription']) {
      assert(codes.has(c), `RED: pre-fix Hebua detail must trigger ${c}`);
    }
  }
  // RED 6: affirmative 1450±30 slipped into an otherwise sourced detail without negation.
  {
    const r = clone(ishod);
    r.scientific_variants.etham[0].detail += ' Радиоуглерод: 1450±30 до н.э.';
    assert(codesOf(I, r).has('hebua-unsupported-claim'), 'RED: affirmative 1450±30 must fail even beside valid sources');
  }
  // RED 7: bare XII-century Megiddo water tunnel.
  {
    const r = clone(melachim);
    const p = r.places.find((p) => p.id === 'megiddo_kings');
    p.arch = p.arch.replace(/водная система.*?XII в\.\)/, 'водный туннель (XII в.)');
    assert.notEqual(p.arch, melachim.places.find((x) => x.id === 'megiddo_kings').arch, 'mutation must change arch');
    assert(codesOf(M, r).has('megiddo-bare-xii-water-tunnel'), 'RED: bare XII-century water tunnel must fail');
  }

  // GREEN control: negative-evidence mention of unsupported claims is allowed when explicitly refuted.
  {
    const r = clone(ishod);
    r.scientific_variants.etham[0].detail += ' Предлагаемая в популярных статьях дата 1450 г. публикациями раскопок не подтверждается.';
    assert.equal(codesOf(I, r).size, 0, 'GREEN: explicitly refuted mention must not false-positive');
  }

  // Validator integration witness.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-primary-source-facts.js')"), 'validate-map-routes.js must import map-primary-source-facts');
  assert(validatorSource.includes('checkPrimarySourceFiles('), 'validate-map-routes.js must execute checkPrimarySourceFiles');

  console.log(`MAP PRIMARY SOURCE FACTS CONTRACT: PASS — ${repoResult.files} routes, ${repoResult.checks} rules, 7 RED regression mutations killed, negative-evidence GREEN control clean`);
}

if (require.main === module) {
  runMapPrimarySourceFactsContract();
}

module.exports = { runMapPrimarySourceFactsContract };
