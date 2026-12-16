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
  assert.equal(repoResult.checks, 31, 'all 30 existing primary-source rules and the Ishod follow-up must execute');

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

  // ===========================================================================
  // Phase 5 RED regression mutations — restore the exact pre-fix text into each of the 7 new rules.
  // ===========================================================================
  let phase5Red = 0;
  function expectCodes(rel, route, expected, label) {
    const codes = codesOf(rel, route);
    for (const c of expected) {
      assert(codes.has(c), `RED Phase 5 (${label}): expected ${c}, got ${[...codes].join(', ')}`);
    }
    phase5Red++;
  }
  {
    const r = readRoute(I);
    r.places.find((p) => p.id === 'plains_moab').he_deep = r.places.find((p) => p.id === 'plains_moab').he_deep.replace('Пс 82:7,9', 'Пс 83:10-11 · Пс 82:10–11');
    r.places.find((p) => p.id === 'pihahiroth').dispute = r.places.find((p) => p.id === 'pihahiroth').dispute.replace('и ряда других исследователей', 'и рядом исследователей');
    r.places.find((p) => p.id === 'sinai').he_deep = 'Имена Пятикнижия: Синай (Исход/Числа/Левит) vs Хорев (Второзаконие/3Цар/Пс).';
    r.scientific_variants.sinai[0].detail = 'Определена Еленой, матерью Константина, в IV в.';
    r.scientific_variants.sinai[1].detail = 'Обследования Bob Cornuke, Larry Williams и др.';
    expectCodes(I, r, [
      'psalm83-mt-numbering-in-synodal', 'psalm82-coalition-verses-mismatch', 'psalm82-missing-synodal-ref',
      'pihahiroth-genitive-typo', 'pihahiroth-genitive-missing',
      'pentateuch-excludes-deuteronomy', 'sinai-horev-scope-missing',
      'sinai-helena-unqualified-certainty', 'sinai-egeria-missing', 'sinai-helena-tradition-marker',
      'latin-author-names-untransliterated', 'cornuke-transliteration-missing', 'williams-transliteration-missing',
    ], 'ishod Ps 82 / genitive / Horev scope / Egeria / transliteration');
  }
  {
    const r = readRoute(SH);
    r.places.find((p) => p.id === 'hazor').he_deep = 'Крупнейший ханаанский город (200 га с нижним городом).';
    r.places.find((p) => p.id === 'kishon').he_deep = 'От <span class="hw" lang="he">קוש</span> — «быть жёстким, извилистым».';
    r.places.find((p) => p.id === 'sorek').he_deep = 'От <span class="hw" lang="he">שרק</span> — «свистеть, быть красным».';
    r.places.find((p) => p.id === 'hebron').he_deep = 'Гофониил («лев Божий»), племянник Халева.';
    r.places.find((p) => p.id === 'hebron').bible_extra = 'Племянник Халева. Его имя означает «лев Божий».';
    expectCodes(SH, r, [
      'hazor-acres-confused-with-hectares', 'hazor-200acres-missing',
      'kishon-qsh-qsh-confusion', 'kishon-snare-gloss-missing',
      'sorek-sin-shin-root-confusion', 'sorek-choice-vine-gloss-missing', 'sorek-sin-marker-missing',
      'othniel-etymology-overstated', 'othniel-uncertainty-missing', 'othniel-strong-gloss-missing',
    ], 'shoftim Hazor 80ha=200ac / Kishon / Sorek / Othniel');
  }
  {
    const r = readRoute(SV);
    r.places.find((p) => p.id === 'ai').he_deep = '«Груда развалин» — название говорит о результате. После греха Ахана город стал грудой камней.';
    r.places.find((p) => p.id === 'ai').arch = r.places.find((p) => p.id === 'ai').arch.replace('Дж. Каллуэй (раскопки 1964–1972 гг.)', '(Callaway, 1960-е)');
    expectCodes(SV, r, [
      'ai-name-chronological-inversion', 'ai-abraham-witness-missing', 'ai-preconquest-marker-missing',
      'callaway-untransliterated', 'callaway-transliteration-missing',
    ], 'shvatim Ai pre-Abrahamic name & Callaway');
  }
  {
    const r = readRoute(Y);
    r.places.find((p) => p.id === 'nain').he_deep = '<div class="he-row"><span class="hw" lang="he">נָעִים</span><span class="he-tr">Наим</span></div><div class="he-etym">«Приятный» — деревня в Галилее</div>';
    r.places.find((p) => p.id === 'golgotha').he_deep = r.places.find((p) => p.id === 'golgotha').he_deep.replace('גֻּלְגֻּלְתָּא</span>', 'גָּלְגָּתָא</span>');
    r.scientific_variants.jordan_baptism[0].detail = r.scientific_variants.jordan_baptism[0].detail.replace('юго-западу от традиционного места крещения', 'северо-западу от традиционного места крещения');
    r.places.find((p) => p.id === 'jordan_baptism').dispute = 'против Ainon near Salim (Ин 3:23)';
    r.scientific_variants.jerusalem_temple[0].detail = '(Szanton & Uziel, Tel Aviv 47, 2020)';
    expectCodes(Y, r, [
      'golgotha-single-lamed-error',
      'nain-ayin-for-aleph', 'nain-aleph-form-missing', 'nain-greek-witness-missing',
      'qumran-cardinal-direction-inverted', 'qumran-southwest-missing',
      'aenon-english-leak', 'aenon-synodal-name-missing',
      'pilgrimage-road-phantom-citation', 'pilgrimage-road-volume-missing', 'pilgrimage-road-year-missing', 'pilgrimage-road-coauthors-missing',
    ], 'yeshua Nain / Golgotha / Qumran SW / Aenon / Tel Aviv 46(2) 2019');
  }
  {
    const r = readRoute(E);
    r.places.find((p) => p.id === 'tarsus').he_deep = '«Крыло» (от семитского корня).';
    r.places.find((p) => p.id === 'jerusalem_upper').arch = 'Cenaculum — традиционная локализация; раннехристианская община Иерусалима собиралась здесь.';
    r.scientific_variants.jerusalem_upper[0].detail = 'Здание крестоносцев (XII в.) на месте более ранних структур.';
    r.scientific_variants.temple_early[2].detail = '(Szanton & Uziel, Tel Aviv 47, 2020)';
    expectCodes(E, r, [
      'tarsus-semitic-wing-folk-etymology', 'tarsus-hittite-witness-missing', 'tarsus-greek-tarsos-missing',
      'cenaculum-early-church-unqualified-claim', 'cenaculum-ec-missing-xiv-date', 'cenaculum-ec-missing-1335', 'cenaculum-ec-missing-hypothesis',
      'cenaculum-sv-xii-only-date', 'cenaculum-sv-xiv-missing',
      'pilgrimage-road-phantom-citation', 'pilgrimage-road-volume-missing', 'pilgrimage-road-year-missing',
    ], 'early-church Tarsus / Cenaculum XIV c. / Tel Aviv 46(2) 2019');
  }
  {
    const r = readRoute(M);
    const gib = r.places.find((p) => p.id === 'gibeah');
    gib.story = 'Здесь он был помазан на царство.';
    gib.arch = 'Четырёхкомнатные ворота.';
    gib.he_deep = 'Здесь Саул был помазан на царство (1Цар 10:26). Крепость с четырёхкомнатными воротами.';
    r.scientific_variants.megiddo_kings[0].detail = 'Ядин идентифицировал конюшни как Соломоновы (X в.). Шестикамерные ворота в Мегиддо, Асоре и Газере.';
    expectCodes(M, r, [
      'saul-anointed-in-gibeah-error', 'tell-el-ful-phantom-four-chamber-gate',
      'saul-ramah-anointing-missing', 'tell-el-ful-tower-missing', 'tell-el-ful-finkelstein-missing',
      'megiddo-gates-stables-strata-conflated', 'megiddo-gate-stratum-missing', 'megiddo-stable-stratum-missing', 'megiddo-stable-debate-missing',
    ], 'melachim Gibeah anointing/tower & Megiddo strata');
  }
  {
    const r = readRoute(MC);
    r.scientific_variants.beth_zur[1].detail = r.scientific_variants.beth_zur[1].detail.replace('косвенные, предварительные возможные следы', 'возможные (possible evidence) следы');
    expectCodes(MC, r, ['beth-zur-english-gloss-duple', 'beth-zur-indirect-evidence-missing'], 'maccabim Beth-Zur English gloss');
  }
  assert.equal(phase5Red, 7, 'all 7 Phase-5 primary-source rules must be killed by RED fixtures');

  // ===========================================================================
  // Phase 6 RED regression mutations — restore exact pre-fix text into each of the 6 new rules.
  // ===========================================================================
  let phase6Red = 0;
  {
    const rel = SV;
    const r = readRoute(rel);
    r.places.find((p) => p.id === 'reuben').arch = '<p>Удел Рувима (Нав 13:15–23) — за Иорданом, к югу от Арнона. Есевон, Дивон.</p>';
    r.places.find((p) => p.id === 'manasseh_e').arch = '<p>Авирам (Абел-Шиттим), Голаны. Земля Манассиии на востоке простиралась до горы Ермон.</p>';
    r.stages[2].age = '2½ КОЛЕНА · ГАЛААД, ВАСАН, МОАВ';
    expectCodes(rel, r, [
      'reuben-south-of-arnon-inversion', 'reuben-north-of-arnon-missing',
      'manasseh-aviram-abel-shittim-conflation', 'triple-cyrillic-letter-manassiya', 'manasseh-josh1330-towns-missing',
      'stage3-moab-as-israelite-allotment', 'stage3-mishor-sihon-missing',
    ], 'shvatim Reuben north of Arnon / Manasseh towns / no Moab allotment');
    phase6Red++;
  }
  {
    const rel = MC;
    const r = readRoute(rel);
    const mas = r.places.find((p) => p.id === 'masada');
    mas.story = '<p>В 73 г. н.э. стала последним оплотом.</p>';
    mas.arch = '<p>Иосиф Флавий приписывает её первое укрепление Ионатану Хасмонею (Древности 13.8.4) — первому маккавейскому правителю; позже перестроена Иродом.</p>';
    mas.he_deep = '<p>В 73 г. н.э. стала последним оплотом.</p>';
    const sam = r.places.find((p) => p.id === 'samaria_hasm');
    sam.story = '<p>разрушил Самарию и храм на горе Гаризим (~107 г.).</p>';
    sam.he_deep = '<p>разрушил Самарию и храм на Гаризиме (~107 г.).</p>';
    expectCodes(rel, r, [
      'masada-wrong-josephus-locus', 'masada-jonathan-first-ruler-error', 'masada-war-783-missing', 'masada-jannaeus-debate-missing', 'masada-73-74-date-missing',
      'hyrcanus-gerizim-samaria-dates-conflated', 'gerizim-110bce-missing', 'samaria-108-107-missing',
    ], 'maccabim Masada War VII.8.3 / Jannaeus / 73-74 & Hyrcanus dates');
    phase6Red++;
  }
  {
    const rel = I;
    const r = readRoute(rel);
    const pm = r.places.find((p) => p.id === 'plains_moab');
    pm.he_deep = pm.he_deep.replace('Арава (рифтовая долина к югу от Мёртвого моря до залива Эйлат/Акаба)', 'Арава (пустыня к востоку от Мёртвого моря)');
    r.places.find((p) => p.id === 'elim').he_deep = '<div class="he-block"><div class="he-etym">От <span class="hw" lang="he">אַיִל</span> — «овен, мощное дерево». 12 источников = 12 колен.</div></div>';
    r.scientific_variants.kadesh_barnea[1].detail = 'Отождествление Кадеса с Рекем (Петрой) восходит к Иосифу Флавию (Древности IV.4.7; IV.7.1 — погребение Мириами).';
    expectCodes(rel, r, [
      'arabah-east-for-south-error', 'arabah-south-bearing-missing',
      'elim-ram-terebinth-homonym-conflation', 'elim-trees-gloss-missing',
      'josephus-aaron-miriam-locus-swap', 'josephus-aaron-petra-missing',
    ], 'ishod Arabah south / Elim trees / Josephus Aaron vs Miriam');
    phase6Red++;
  }
  {
    const rel = P;
    const r = readRoute(rel);
    const ph = r.places.find((p) => p.id === 'philippi');
    ph.he_deep = ph.he_deep.replace(/Римская колония с ius Italicum:[\s\S]*?Philippensis\)\./, 'Римская колония (с 42 г. до н.э.) с привилегиями.');
    expectCodes(rel, r, ['philippi-colony-battle-year-conflation', 'philippi-actium-colony-date-missing', 'philippi-42-battle-qualifier', 'philippi-refounding-source-missing'], 'pavel Philippi colony after Actium 31/30 BCE');
    phase6Red++;
  }
  {
    const rel = 'karty/nachalo/route.json';
    const r = readRoute(rel);
    r.places.find((p) => p.id === 'nineveh').arch = '<p>Основана, по Быт 10:11, Нимродом; раскопки Лэйарда.</p>';
    r.places.find((p) => p.id === 'nineveh').lex.note = '«Из сей земли вышел Ассур и построил Ниневию» (Быт 10:11).';
    r.places.find((p) => p.id === 'calah').arch = '<p>Телль до сих пор называется Нимруд.</p>';
    r.places.find((p) => p.id === 'calah').lex.note = 'Город Быт 10:11 носит сегодня имя самого Нимрода — Нимруд: редкий случай, когда народная память принесла библейское имя обратно на телль.';
    r.places.find((p) => p.id === 'uruk-city').arch = '<p>Слово «Ирак», вероятно, до сих пор носит его имя.</p>';
    expectCodes(rel, r, [
      'gen1011-nimrod-unqualified', 'nineveh-botta-1842-missing', 'gen1011-ambiguity-missing',
      'nimrud-continuity-myth', 'kalhu-ancient-name-missing', 'niebuhr-1760-missing', 'nimrud-2015-isis-missing',
      'iraq-uruk-etymology-overstated', 'iraq-etymology-hypothesis-marker',
    ], 'nachalo Gen 10:11 / Kalhu-Nimrud / Iraq etymology');
    phase6Red++;
  }
  {
    const rel = R;
    const r = readRoute(rel);
    const th = r.places.find((p) => p.id === 'thyatira');
    th.arch = '<p>Лидия, продавщица багряницы из Фиатиры, была первой европейской христианкой (Деян 16:14).</p>';
    th.he_deep = '<p>Лидия, продавщица багряницы, первая европейская христианка, была из Фиатиры (Деян 16:14).</p>';
    r.scientific_variants.thyatira[0].detail = 'Лидия была из Фиатиры.';
    r.places.find((p) => p.id === 'philadelphia').arch = '<p>Город, основанный Атталом II Филадельфом (II в. до н.э.). Жители часто жили вне города.</p>';
    r.scientific_variants.philadelphia[0].detail = 'Разрушен в 17 г. н.э.';
    const sd = r.places.find((p) => p.id === 'sardis');
    sd.he_deep = sd.he_deep.replace('214/213 г. до н.э.', '214 г. до н.э.');
    // W383: exact pre-fix bytes (7d5cdcf4) of both visible Sardis surfaces must
    // be rejected by the existing sardis-and-smyrna-facts rule (name regressions).
    sd.arch = '<p>Сардис — столица древней Лидии, город царя Крёза, на отрогах горы Тмол. Его почти неприступный акрополь дважды брался через неохраняемый крутой склон: персами Кира II в 547/546 г. до н.э. (Геродот I.84) и войсками Антиоха III через отряд Лагоры в 214/213 г. до н.э. (Полибий VII.15–18 / VIII.15–21). Храм Артемиды (IV в. до н.э.), гимнасий и величественная синагога III–IV вв. н.э.</p>';
    r.scientific_variants.sardis[0].detail = 'Бывшая столица Лидии (Крёз). Акрополь дважды пал из-за беспечности стражи: при Кире II в 547/546 г. до н.э. (Геродот I.84 — перс Хирей) и при Антиохе III в 214/213 г. до н.э. (Полибий VII.15–18 / VIII.15–21 — отряд Крита Лагоры) — исторический фон призыва «бодрствуй» (Откр 3:2). Синагога в гимнасии (III–IV вв. н.э.) свидетельствует о крупной еврейской общине.';
    expectCodes(rel, r, [
      'lydia-first-european-overclaim', 'lydia-god-fearer-missing', 'lydia-household-missing',
      'philadelphia-strabo-missing', 'philadelphia-tacitus-missing',
      'sardis-214-only-date', 'sardis-214-213-missing',
      'sardis-hyroiades-persian-misnomer', 'sardis-lagoras-name-misnomer',
    ], 'revelation Lydia / Strabo & Tacitus Philadelphia / Sardis 214-213 + old name bytes');
    phase6Red++;
  }
  assert.equal(phase6Red, 6, 'all 6 Phase-6 primary-source rules must be killed by RED fixtures');

  // Ishod follow-up: reproduce the exact live defects found after Phase 6.
  // The Synodal witness is a sojourn of the Israelites AND their fathers in
  // Egypt and Canaan, not a statement that slavery lasted 430 years.
  let ishodFollowupRed = 0;
  {
    const r = clone(ishod);
    r.places.find((p) => p.id === 'rameses').story =
      '<p>Отсюда вышли сыны Израилевы из Египта после 430 лет рабства (Исх 12:40-41).</p>';
    const codes = codesOf(I, r);
    for (const code of ['ishod-430-years-slavery', 'ishod-synodal-sojourn-scope']) assert(codes.has(code), `RED old 430-year claim: missing ${code}`);
    ishodFollowupRed++;
  }
  {
    const r = clone(ishod);
    r.places.find((p) => p.id === 'sinai').arch = '<p>Джебель Муса, монастырь Св. Екатерины IV в.</p>';
    const codes = codesOf(I, r);
    for (const code of ['ishod-sinai-monastery-fourth-century', 'ishod-sinai-monastery-sixth-century-missing']) assert(codes.has(code), `RED old Sinai monastery date: missing ${code}`);
    ishodFollowupRed++;
  }
  {
    const r = clone(ishod);
    const place = r.places.find((p) => p.id === 'sinai');
    place.dispute = place.dispute.replace('Боб Корнюк', 'Боб Корнуки');
    assert(codesOf(I, r).has('ishod-cornuke-inconsistent'), 'RED old alternative-name spelling must fail');
    ishodFollowupRed++;
  }
  {
    const r = clone(ishod);
    const variant = r.scientific_variants.sinai.find((v) => /эль-Лавз/.test(v.title));
    variant.detail += ' Саудовские археологи нашли надписи о «пророке Мусе» в пещерах.';
    assert(codesOf(I, r).has('ishod-cave-inscription-overclaim'), 'RED unqualified cave-inscription claim must fail');
    ishodFollowupRed++;
  }
  {
    const r = clone(ishod);
    const variant = r.scientific_variants.sinai.find((v) => /эль-Лавз/.test(v.title));
    variant.detail = variant.detail.replace('в Мидиане', 'в Мидиани');
    assert(codesOf(I, r).has('ishod-midian-grammar'), 'RED old Midian grammatical form must fail');
    ishodFollowupRed++;
  }
  const sinai = ishod.places.find((p) => p.id === 'sinai');
  const lawz = ishod.scientific_variants.sinai.find((v) => /эль-Лавз/.test(v.title));
  assert(/VI\s*в/.test(sinai.arch) && /предание.*IV\s*в/i.test(sinai.arch), 'GREEN monastery versus earlier chapel must stay distinct');
  assert(/Сторонники.*сообщение работника/.test(lawz.detail) && /публикация и датировка.*не указаны/.test(lawz.detail), 'GREEN cave inscription must remain attributed and unverified');
  assert.equal(ishodFollowupRed, 5);

  // Validator integration witness.
  const validatorSource = fs.readFileSync(path.join(ROOT, 'scripts/validate-map-routes.js'), 'utf8');
  assert(validatorSource.includes("require('./lib/map-primary-source-facts.js')"), 'validate-map-routes.js must import map-primary-source-facts');
  assert(validatorSource.includes('checkPrimarySourceFiles('), 'validate-map-routes.js must execute checkPrimarySourceFiles');

  console.log(`MAP PRIMARY SOURCE FACTS CONTRACT: PASS — ${repoResult.files} routes, ${repoResult.checks} rules, ${7 + 18 + 5 + 7 + phase6Red + ishodFollowupRed} RED regression mutation groups killed (including ${ishodFollowupRed} Ishod follow-up), negative-evidence GREEN controls clean`);
}

if (require.main === module) {
  runMapPrimarySourceFactsContract();
}

module.exports = { runMapPrimarySourceFactsContract };
