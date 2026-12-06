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
  assert.equal(repoResult.checks, 17, 'all 17 primary-source rules (4 Phase 2 + 9 Phase 3 + 4 Phase 4) must execute');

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

  // ===========================================================================
  // Phase 3 RED regression mutations (real pre-Phase-3 historical defects).
  // ===========================================================================
  const P = 'karty/pavel/route.json';
  const R = 'karty/revelation/route.json';
  const E = 'karty/early-church/route.json';
  const MC = 'karty/maccabim/route.json';
  const SH = 'karty/shoftim/route.json';
  const SV = 'karty/shvatim/route.json';
  const Y = 'karty/yeshua/route.json';
  let phase3Red = 0;
  function expectRed(rel, route, code, label) {
    const codes = codesOf(rel, route);
    assert(codes.has(code), `RED Phase 3 (${label}): expected ${code}, got ${[...codes].join(', ')}`);
    phase3Red++;
  }

  {
    const r = readRoute(P);
    r.places.find((p) => p.id === 'iconium').arch = '<p>Икония. Народ хотел принести им жертвы как богам.</p>';
    expectRed(P, r, 'iconium-lystra-sacrifice-conflation', 'Lystra sacrifice in Iconium');
  }
  {
    const r = readRoute(P);
    r.places.find((p) => p.id === 'philippi').arch += ' Надпись с упоминанием πολιτάρχης подтверждает точность Деян 17:6.';
    expectRed(P, r, 'philippi-politarch-misattribution', 'politarch in Philippi');
  }
  {
    const r = readRoute(P);
    r.places.find((p) => p.id === 'thessalonica').arch = '<p>Фессалоники. 1–2 Фессалоникийцам написаны отсюда.</p>';
    const codes = codesOf(P, r);
    assert(codes.has('thessalonica-letters-provenance') && codes.has('thessalonica-missing-politarch-witness'), 'RED: 1–2 Thess from Thessalonica must fail');
    phase3Red++;
  }
  {
    const r = readRoute(P);
    r.places.find((p) => p.id === 'corinth').arch = '<p>Остатки синагоги (надпись [ΣΥΝ]ΑΓΩΓΗ).</p>';
    expectRed(P, r, 'corinth-lintel-anachronism', 'undated Corinth lintel');
  }
  {
    const r = readRoute(R);
    r.places.find((p) => p.id === 'laodicea').arch = '<p>Город имел водопровод от горячих источников Иераполя, но вода остывала по пути.</p>';
    const codes = codesOf(R, r);
    assert(codes.has('laodicea-hierapolis-aqueduct-myth') && codes.has('laodicea-missing-baspinar-witness'), 'RED: Hierapolis aqueduct myth must fail');
    phase3Red++;
  }
  {
    const r = readRoute(R);
    r.scientific_variants.laodicea[0].detail = 'Башпынар. Раскопки 2025: римский зал совета (50 г. до н.э.) с раннехристианскими символами — крест и хризма.';
    expectRed(R, r, 'laodicea-50bc-christian-anachronism', '50 BCE Christian symbols');
  }
  {
    const r = readRoute(R);
    r.scientific_variants.sardis[0].detail = 'Город дважды падал из-за беспечности стражи (549 и 218 гг. до н.э.).';
    const codes = codesOf(R, r);
    assert(codes.has('sardis-conflicting-capture-dates') && codes.has('sardis-missing-polybius-witness'), 'RED: 549/218 Sardis dates must fail');
    phase3Red++;
  }
  {
    const r = readRoute(R);
    r.places.find((p) => p.id === 'smyrna').story = '<p>Смирна — единственная церковь, не получившая упрёка.</p>';
    expectRed(R, r, 'smyrna-false-uniqueness', 'Smyrna sole unrebuked church');
  }
  {
    const r = readRoute(E);
    const t = r.places.find((p) => p.id === 'temple_early');
    t.arch = '<p>Красные ворота — восточные ворота двора женщин.</p>';
    r.scientific_variants.temple_early = [{ title: 'Никаноровы ворота = Красные ворота', status: 'consensus', detail: '«Красные» (ὡραῖα) — вероятно, искажение названия.' }];
    const codes = codesOf(E, r);
    for (const c of ['nicanor-east-west-confusion', 'hōraia-corruption-myth', 'nicanor-missing-primary-witness', 'beautiful-gate-false-consensus']) {
      assert(codes.has(c), `RED: Beautiful gate pre-fix must trigger ${c}`);
    }
    phase3Red++;
  }
  {
    const r = readRoute(E);
    r.places.find((p) => p.id === 'solomons_porch').arch = '<p>Раскопки открыли остатки колоннады Ирода.</p>';
    expectRed(E, r, 'solomons-porch-phantom-excavation', 'Solomon porch phantom excavation');
  }
  {
    const r = readRoute(E);
    r.scientific_variants.damascus[0].detail = 'Прямая улица Дамаска существует до сих пор (ул. Баб Тума).';
    expectRed(E, r, 'via-recta-bab-tuma-conflation', 'Via Recta = Bab Tuma');
  }
  {
    const r = readRoute(MC);
    r.places.find((p) => p.id === 'beth_horon').story = '<p>У перевала Беф-Орон Иуда Маккавей одержал первую крупную победу над армией Селевкидов под командованием Аполлония.</p>';
    r.places.find((p) => p.id === 'beth_horon').dispute = 'Источники: 1Макк 3:13–26; Иосиф Флавий, Древности 12.8.4.';
    r.places.find((p) => p.id === 'emmaus').dispute = 'Источники: 1Макк 3:38–4:25; Иосий Флавий, Древности 12.8.5, Война 2.21.3.';
    r.places.find((p) => p.id === 'beth_zur').bible_extra = '<p>Через 200 лет Иуда Маккавей из другого колена — Иуда из рода Давида — родится в Вифлееме.</p>';
    const codes = codesOf(MC, r);
    for (const c of ['beth-horon-apollonius-conflation', 'maccabee-jesus-identity-conflation', 'beth-horon-wrong-verse-range', 'josephus-name-typo', 'josephus-maccabean-wrong-locus']) {
      assert(codes.has(c), `RED: Maccabim pre-fix must trigger ${c}, got ${[...codes].join(', ')}`);
    }
    phase3Red++;
  }
  {
    const r = readRoute(MC);
    r.scientific_variants.elasa = [{ title: 'Битва при Эласе', status: 'consensus', detail: 'Снаряды у Хорбат Бет-Захария (2025).' }];
    expectRed(MC, r, 'elasa-bet-zekharya-misattribution', 'Elasa Raviv misattribution');
  }
  {
    const r = readRoute(M);
    r.places.find((p) => p.id === 'hebron_kings').arch = '<p>Пещера Махпела — фамильная гробница Давидовой династии.</p>';
    r.scientific_variants.hebron_kings[0].detail = 'Найдены в Jewish Museum NY.';
    r.scientific_variants.jerusalem_kings[4].detail = 'Датированы 37-38 годами Навуходоносора (561-560 гг. до н.э.).';
    r.scientific_variants.megiddo_kings[2].detail = 'Водный тоннель 65 м.';
    const codes = codesOf(M, r);
    for (const c of ['machpelah-davidic-conflation', 'lmlk-wrong-provenance', 'jehoiachin-regnal-vs-exile-year-conflation', 'megiddo-sci-water-length-contradiction']) {
      assert(codes.has(c), `RED: Melachim pre-fix must trigger ${c}`);
    }
    phase3Red++;
  }
  {
    const r = readRoute(M);
    r.scientific_variants.jerusalem_kings[4].detail = r.scientific_variants.jerusalem_kings[4].detail.replace('VAT 16378', 'BM 114789');
    expectRed(M, r, 'jehoiachin-wrong-museum-number', 'Nebo-Sarsekim BM 114789 confused with Jehoiachin tablet');
  }
  {
    const r = readRoute(SH);
    r.places.find((p) => p.id === 'shiloh').story = '<p>На протяжении 369 лет (от Иисуса Навина до Илии).</p>';
    r.scientific_variants.shiloh[0] = { title: 'Силом', status: 'consensus', detail: 'Раскопки ABR 2025: воротный комплекс.' };
    r.scientific_variants.hazor[0].detail = 'Дворец/храм Стратума 2 разрушен ~XV в. до н.э. Ядин: «Хацор периода Тутмоса III» — соответствует городу, сожжённому Иисусом Навином.';
    const codes = codesOf(SH, r);
    for (const c of ['shiloh-eli-elijah-typo', 'shiloh-gate-false-consensus', 'shiloh-gate-wrong-season', 'hazor-yadin-stratum-conflation']) {
      assert(codes.has(c), `RED: Shoftim pre-fix must trigger ${c}`);
    }
    phase3Red++;
  }
  {
    const r = readRoute(SV);
    r.scientific_variants.mount_ebal[0].status = 'consensus';
    r.places.find((p) => p.id === 'gad').arch += ' Рамоф-Галаадский (Рафидим/Рамот).';
    const codes = codesOf(SV, r);
    assert(codes.has('ebal-altar-false-consensus') && codes.has('gad-rephidim-conflation'), 'RED: Shvatim Ebal consensus & Rephidim must fail');
    phase3Red++;
  }
  {
    const r = readRoute(Y);
    r.scientific_variants.jerusalem_temple[1].status = 'consensus';
    r.scientific_variants.jerusalem_temple[1].detail = 'Булла имеет отпечаток пальца на обороте.';
    r.scientific_variants.golgotha[1].detail = 'Гробница I в. Однако археологически это гробница железного века.';
    const codes = codesOf(Y, r);
    for (const c of ['asaiah-bulla-false-consensus', 'asaiah-bulla-phantom-fingerprint', 'garden-tomb-self-contradiction']) {
      assert(codes.has(c), `RED: Yeshua pre-fix must trigger ${c}`);
    }
    phase3Red++;
  }
  // Phase 4 RED regression mutations (KANON-MAP-18..20).
  {
    const r = readRoute(MC);
    r.places.find((p) => p.id === 'modiin').arch = '<p>В 2015 г. IAA обнаружили мавзолей на массивных столбах со вторым этажом и передним двором. Вердикт IAA: «археологических доказательств пока недостаточно, загадка не решена».</p>';
    r.places.find((p) => p.id === 'alexandria').story = '<p>Здесь при Птолемее II Филадельфе (285–246) был выполнен перевод Ветхого Завета на греческий — Септуагинта (LXX).</p>';
    r.stages[3].r = '1Макк 2–9; 2Макк 8–15';
    const codes = codesOf(MC, r);
    for (const c of ['modiin-fabricated-iaa-quote', 'modiin-phantom-second-floor', 'modiin-missing-final-report', 'lxx-whole-ot-under-ptolemy-ii', 'maccabim-stage4-chapter-coverage']) {
      assert(codes.has(c), `RED Phase 4 maccabim must trigger ${c}, got ${[...codes].join(', ')}`);
    }
    phase3Red++;
  }
  {
    const r = readRoute(M);
    r.places.find((p) => p.id === 'lachish').he_deep = '<p>Ассирийская осадная рампа — единственная сохранившаяся in situ в мире. Остракон: «Мы смотрим на сигнальные огни Лахиша… но Азеки уже не видно».</p>';
    const codes = codesOf(M, r);
    assert(codes.has('lachish-ramp-overclaim') && codes.has('lachish-letter-iv-unattributed'), 'RED Phase 4 lachish overclaim & unattributed Letter IV must fail');
    phase3Red++;
  }
  {
    const r = readRoute(R);
    r.places.find((p) => p.id === 'smyrna').he_deep = '<p>«Бедна, но богата». Поликарп сожжён за веру в 155 г. н.э. Его последние слова: «86 лет я служил Ему…»</p>';
    const codes = codesOf(R, r);
    for (const c of ['smyrna-rev29-paraphrase', 'polycarp-single-date-overclaim', 'polycarp-martyrdom-unsourced-quote']) {
      assert(codes.has(c), `RED Phase 4 smyrna must trigger ${c}, got ${[...codes].join(', ')}`);
    }
    phase3Red++;
  }
  {
    const rel = 'karty/ishod/route.json';
    const r = readRoute(rel);
    r.places.find((p) => p.id === 'sinai').bible_extra = '<p>Евр 12:18-24: «вы приступили к горе Сион».</p>';
    r.scientific_variants.sinai[1].detail = 'Гал 4:25: «гора Синай в Аравии».';
    r.stages[0].age = 'ДЕНЬ ПЕРВЫЙ · ПАСХА';
    const codes = codesOf(rel, r);
    for (const c of ['hebrews-12-sinai-zion-inversion', 'gal425-arabia-unqualified', 'exodus-stage1-single-day-myth']) {
      assert(codes.has(c), `RED Phase 4 ishod must trigger ${c}, got ${[...codes].join(', ')}`);
    }
    phase3Red++;
  }
  {
    const r = readRoute(Y);
    r.places.find((p) => p.id === 'jerusalem_passion').arch = '<p>Горница Тайной Вечери (Cenaculum) — Нынешнее здание позднесредневековое, ниже — слои древней церкви.</p>';
    const codes = codesOf(Y, r);
    assert(codes.has('cenaculum-unqualified-lower-strata') && codes.has('cenaculum-missing-date'), 'RED Phase 4 Cenaculum unqualified strata must fail');
    phase3Red++;
  }
  // GREEN control: same-sentence refutation of Hierapolis myth is allowed beside Başpınar witness.
  {
    const r = readRoute(R);
    assert.equal(codesOf(R, r).size, 0, 'GREEN: explicit same-sentence refutation of Hierapolis aqueduct must not false-positive');
  }

  // Validator integration witness.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-primary-source-facts.js')"), 'validate-map-routes.js must import map-primary-source-facts');
  assert(validatorSource.includes('checkPrimarySourceFiles('), 'validate-map-routes.js must execute checkPrimarySourceFiles');

  console.log(`MAP PRIMARY SOURCE FACTS CONTRACT: PASS — ${repoResult.files} routes, ${repoResult.checks} rules, ${7 + phase3Red} RED regression mutations killed (7 Phase 2 + 18 Phase 3 + ${phase3Red - 18} Phase 4), negative-evidence GREEN control clean`);
}

if (require.main === module) {
  runMapPrimarySourceFactsContract();
}

module.exports = { runMapPrimarySourceFactsContract };
