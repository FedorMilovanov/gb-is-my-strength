/*
 * map-primary-source-facts.js — Level-0 guard for primary-source claims verified in A08 KANON Phase 2.
 *
 * Closes the §4 UNVERIFIED items that Phase 2 verified against primary publications:
 *   1) Mesha Stele (KAI 181 / ANET 320): records Mesha, Chemosh, Omri & his son, Ataroth, Nebo
 *      ("vessels of YHWH"), Jahaz and a triumphalist "Israel perished forever" (line 7). It does
 *      NOT mention the three kings, Elisha, the siege of Kir-Hareseth or the sacrifice of 4Цар 3:27,
 *      and reads "Omri king of Israel" (lines 4–5), not the quoted phrase «дом Амврия».
 *   2) el-Kerak photo: Karak_Castle_Jordan.jpg depicts the 12th-century AD Crusader castle at the
 *      traditional (contested) Kir-Hareseth site, not Iron-Age walls of "ancient Kir-Hareseth".
 *   3) Tell el-Hebua I/II (Abd el-Maksoud & Valbelle, RdE 62, 2011; Perspectives on the Ramesside
 *      Military System, 2023; Hoffmeier 2023): ḫtm n Tjaru at el-Qantara on the Ways of Horus.
 *      Equating biblical Etham with it is a hypothesis, not consensus; "1450±30", a bronze ring
 *      "'br servant of Yah" and "Anastasi I: 3 days from Pi-Ramesses to Htm" are unsupported by
 *      the excavation reports and Gardiner 1920 (27:3). Negative mention WITH explicit refutation
 *      is allowed; affirmative assertion or `consensus` status fails closed.
 *   4) Megiddo water system: bare "(XII в.)" presents the superseded early Chicago attribution as
 *      fact; Iron Age II dating with attribution of the XII-century scheme is required.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const NEGATIVE_EVIDENCE_RE = /не подтвержда|не наход|без такого|не подтвержд|опроверг/i;
// Same-sentence refutation/attribution qualifier for Phase 3 myth/conflation checks.
const REFUTED_OR_QUALIFIED_RE = /не подтвержд|опроверг|отвергнут|отвергает|отвергнута|не к Филиппам|не Баб Тума|не могут|а не |не отсюда|не путать|не было|не перестраивал|не раскопан|не доказан|недоказуема|не приняты|миф|ранее, в Самарии|уже в Листре|отверг/i;

// Sentence splitter that does NOT break on single-letter initials (Ч. Шимшек, D. Raviv)
// or section numerals (V.5.3, XIV.27) and treats HTML block tags as sentence boundaries.
function plainSentences(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, '. ')
    .split(/(?<![А-ЯЁA-Z])[.!?]+(?=\s+[А-ЯЁA-Z«])|[.!?]+\s*$|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function placeFields(place) {
  if (!place) return [];
  return ['name', 'kick', 'story', 'arch', 'he_deep', 'bible_extra', 'dispute']
    .filter((f) => typeof place[f] === 'string')
    .map((f) => [f, place[f]]);
}

const PRIMARY_SOURCE_RULES = Object.freeze([
  Object.freeze({
    id: 'mesha-stele-scope',
    route: 'karty/melachim/route.json',
    check(route) {
      const out = [];
      const place = (route.places || []).find((p) => p.id === 'kir_haraseth');
      if (!place) return [{ code: 'missing-place', path: 'places.kir_haraseth', message: 'kir_haraseth place missing' }];
      const fields = ['story', 'arch', 'he_deep', 'bible_extra'];
      const combined = fields.map((f) => place[f] || '').join('\n');
      const forbidden = [
        [/подтверждает\s+эти\s+события/i, 'claims Mesha stele confirms all events of 4Цар 3 (incl. 3:27)'],
        [/подтверждает\s+историчность\s+4\s*Цар\s*3(?![:\d])/i, 'claims Mesha stele confirms historicity of 4Цар 3 as a whole'],
        [/Стела\s+Месы\s*[—-]\s*подтверждение\s+Библии/i, 'apologetic heading overstates stele scope'],
        [/враг\s+Израиля\s+подтверждает\s+библейскую\s+историю/i, 'apologetic claim overstates stele scope'],
        [/«дом\s+Амврия»/i, 'pseudo-quotation «дом Амврия»: KAI 181 lines 4–5 read «Амврий, царь Израиля»'],
      ];
      for (const [re, why] of forbidden) {
        const field = fields.find((f) => re.test(place[f] || ''));
        if (field) out.push({ code: 'mesha-overclaim', path: `places.kir_haraseth.${field}`, message: why });
      }
      const arch = place.arch || '';
      const required = [
        [/Амврий/, 'Omri (Амврий)'],
        [/Хамос/, 'Chemosh (Хамос)'],
        [/Нево/, 'Nebo (Нево)'],
        [/Дивон|Дибан/, 'Dhiban/Dibon provenance'],
        [/не упоминает/i, 'explicit note on what the stele does NOT mention'],
        [/3:27/, 'explicit reference to 4Цар 3:27 silence'],
        [/Израиль погиб|победн/i, 'Moabite triumphalist perspective'],
      ];
      for (const [re, what] of required) {
        if (!re.test(arch)) out.push({ code: 'mesha-missing-witness', path: 'places.kir_haraseth.arch', message: `missing KAI 181 witness: ${what}` });
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'karak-castle-photo-caption',
    route: 'karty/melachim/route.json',
    check(route) {
      const out = [];
      const place = (route.places || []).find((p) => p.id === 'kir_haraseth');
      if (!place) return out;
      (place.photos || []).forEach((ph, i) => {
        // Phase 6 hardening: never key fact checks to a single URL spelling — Kerak_BW_1.JPG / Karak_Castle… / Russian label all qualify.
        if (!/(?:Karak|Kerak)/i.test(`${ph.src || ''} ${ph.label || ''} ${ph.alt || ''}`)) return;
        const text = `${ph.label || ''} ${ph.alt || ''}`;
        if (!/крестоносц/i.test(text) || !/XII/.test(text)) {
          out.push({ code: 'karak-anachronistic-caption', path: `places.kir_haraseth.photos[${i}]`, message: 'Karak Castle photo must identify the 12th-century Crusader castle, not Iron-Age Kir-Hareseth' });
        }
        if (/древний Кир-Харешет/i.test(ph.label || '') && !/традиц/i.test(ph.label || '')) {
          out.push({ code: 'karak-unqualified-identification', path: `places.kir_haraseth.photos[${i}].label`, message: 'el-Kerak = Kir-Hareseth must be marked traditional/contested, not bare «древний Кир-Харешет»' });
        }
      });
      return out;
    },
  }),
  Object.freeze({
    id: 'tell-el-hebua-variant-status',
    route: 'karty/ishod/route.json',
    check(route) {
      const out = [];
      const rows = route.scientific_variants?.etham;
      if (!Array.isArray(rows) || !rows.length) return [{ code: 'missing-variant', path: 'scientific_variants.etham', message: 'etham variant entry missing' }];
      rows.forEach((row, i) => {
        const where = `scientific_variants.etham[${i}]`;
        if (row.status === 'consensus' || row.status === 'primary') {
          out.push({ code: 'hebua-false-consensus', path: `${where}.status`, message: `Etham = Tell el-Hebua is a hypothesis, not «${row.status}»` });
        }
        const detail = String(row.detail || row.note || row.text || '');
        for (const [re, what] of [
          [/Тиару/, 'Tjaru (Тиару)'],
          [/Хебуа I/, 'Hebua I'],
          [/Хебуа II/, 'Hebua II'],
          [/Abd el-Maksoud|Абд эль-Максуд/i, 'Abd el-Maksoud excavation reports'],
          [/Hoffmeier|Хоффмайер/i, 'Hoffmeier'],
          [/Anastasi/, 'Papyrus Anastasi I primary check'],
        ]) {
          if (!re.test(detail)) out.push({ code: 'hebua-missing-witness', path: `${where}.detail`, message: `missing primary witness: ${what}` });
        }
        // Negative-evidence framing is scoped per sentence: an earlier refutation must not
        // license an affirmative claim appended in a later sentence.
        const sentences = detail.split(/[.!?](?=\s+[А-ЯЁA-Z«])|\n+/).map((s) => s.trim()).filter(Boolean);
        for (const sentence of sentences) {
          if (/озера Тимса/.test(sentence) && !/не у озера Тимса/.test(sentence)) {
            out.push({ code: 'hebua-wrong-geography', path: `${where}.detail`, message: 'Tell el-Hebua is near el-Qantara / Pelusiac distributary, not Lake Timsah' });
          }
          const unsupported = [/1450/, /петл/i, /раб[а]?\s+Яха/i, /3 дня|тр[её]хдневн/i];
          for (const re of unsupported) {
            if (re.test(sentence) && !NEGATIVE_EVIDENCE_RE.test(sentence)) {
              out.push({ code: 'hebua-unsupported-claim', path: `${where}.detail`, message: `unsupported detail ${re} asserted without same-sentence negative-evidence framing` });
            }
          }
        }
        if (/'br/.test(detail)) {
          out.push({ code: 'hebua-phantom-inscription', path: `${where}.detail`, message: "unverified bronze-ring inscription 'br must not be cited as an artifact" });
        }
      });
      return out;
    },
  }),
  Object.freeze({
    id: 'megiddo-water-system-dating',
    route: 'karty/melachim/route.json',
    check(route) {
      const place = (route.places || []).find((p) => p.id === 'megiddo_kings');
      if (!place) return [];
      const arch = String(place.arch || '');
      if (/водн[а-яё]*\s+(?:туннель|тоннель)\s*\(XII\s*в\.\)/i.test(arch)) {
        return [{ code: 'megiddo-bare-xii-water-tunnel', path: 'places.megiddo_kings.arch', message: 'bare «водный туннель (XII в.)» presents superseded Chicago dating as fact' }];
      }
      if (/XII\s*в\./.test(arch) && (!/Чикагск|ранняя схема/i.test(arch) || !/железный век II|IX|VIII/i.test(arch))) {
        return [{ code: 'megiddo-unattributed-water-dating', path: 'places.megiddo_kings.arch', message: 'XII-century water-system date requires Chicago attribution and Iron Age II context' }];
      }
      return [];
    },
  }),
  Object.freeze({
    id: 'pavel-nt-geography-epigraphy',
    route: 'karty/pavel/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      const iconium = byId('iconium');
      if (!iconium) return [{ code: 'missing-place', path: 'places.iconium', message: 'iconium missing' }];
      for (const [f, text] of placeFields(iconium)) {
        for (const s of plainSentences(text)) {
          if (/жертв/.test(s) && /бог/.test(s) && !/Листр/.test(s)) {
            out.push({ code: 'iconium-lystra-sacrifice-conflation', path: `places.iconium.${f}`, message: 'sacrifice as gods happened in Lystra (Деян 14:8–18), not Iconium (Деян 14:1–6)' });
          }
        }
      }
      const philippi = byId('philippi');
      const phiSci = route.scientific_variants?.philippi || [];
      for (const [where, text] of [...placeFields(philippi).map(([f, t]) => [`places.philippi.${f}`, t]), ...phiSci.map((r, i) => [`scientific_variants.philippi[${i}]`, `${r.title}. ${r.detail}`])]) {
        for (const s of plainSentences(text)) {
          if (/политарх|πολιτάρχ/i.test(s) && !/Фессалоник/.test(s) && !REFUTED_OR_QUALIFIED_RE.test(s)) {
            out.push({ code: 'philippi-politarch-misattribution', path: where, message: 'politarch inscription (BM 1877,0511.1) belongs to Thessalonica (Деян 17:6); Philippi was a colony under duumvirs (Деян 16)' });
          }
        }
      }
      const thess = byId('thessalonica');
      for (const [f, text] of placeFields(thess)) {
        if (/написан[ыа]?\s+отсюда/i.test(text)) {
          out.push({ code: 'thessalonica-letters-provenance', path: `places.thessalonica.${f}`, message: '1–2 Thessalonians were written from Corinth (Деян 18:1–5; 1Фес 3:1–6), not from Thessalonica' });
        }
      }
      if (thess && (!/Вардарск/.test(thess.arch || '') || !/Британск|1877,0511\.1/.test(thess.arch || ''))) {
        out.push({ code: 'thessalonica-missing-politarch-witness', path: 'places.thessalonica.arch', message: 'missing Vardar Gate / British Museum politarch primary provenance' });
      }
      const corinth = byId('corinth');
      if (corinth && /ΣΥΝ/.test(corinth.arch || '') && !/IV|поздн/i.test(corinth.arch)) {
        out.push({ code: 'corinth-lintel-anachronism', path: 'places.corinth.arch', message: 'Corinth [ΣΥΝ]ΑΓΩΓΗ lintel is late-antique (usually IV–V c. CE), not Paul’s synagogue' });
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'laodicea-water-and-bouleuterion',
    route: 'karty/revelation/route.json',
    check(route) {
      const out = [];
      const lao = (route.places || []).find((p) => p.id === 'laodicea');
      if (!lao) return [{ code: 'missing-place', path: 'places.laodicea', message: 'laodicea missing' }];
      const sciRows = route.scientific_variants?.laodicea || [];
      const surfaces = [
        ...placeFields(lao).map(([f, t]) => [`places.laodicea.${f}`, t]),
        ...sciRows.map((r, i) => [`scientific_variants.laodicea[${i}]`, `${r.title}. ${r.detail}`]),
      ];
      let hasBaspinarArch = false;
      let hasBaspinarSci = false;
      for (const [where, text] of surfaces) {
        if (/Башпынар/.test(text)) {
          if (where === 'places.laodicea.arch') hasBaspinarArch = true;
          if (where.startsWith('scientific_variants.')) hasBaspinarSci = true;
        }
        for (const s of plainSentences(text)) {
          if (/Иерапол/.test(s) && /вод|акведук|водопровод|источник/i.test(s) && !REFUTED_OR_QUALIFIED_RE.test(s)) {
            out.push({ code: 'laodicea-hierapolis-aqueduct-myth', path: where, message: 'Laodicea water came from Başpınar (~8 km south) via inverted siphon (Şimşek & Büyükkolancı, Adalya IX 2006); Hierapolis hot-spring aqueduct is refuted' });
          }
          if (/50\s*г\.\s*до\s*н\.э\./.test(s) && /крест|хризм/i.test(s) && !/позднеантич|VII в\. н\.э\./i.test(s)) {
            out.push({ code: 'laodicea-50bc-christian-anachronism', path: where, message: 'cross/Chi-Rho graffiti in the Augustan bouleuterion are late-antique, not 50 BCE Christian symbols' });
          }
        }
      }
      if (!hasBaspinarArch || !hasBaspinarSci) {
        out.push({ code: 'laodicea-missing-baspinar-witness', path: 'places.laodicea / scientific_variants.laodicea', message: 'both arch and sci must name Başpınar (Башпынар) southern spring supply' });
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'sardis-and-smyrna-facts',
    route: 'karty/revelation/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      const sardis = byId('sardis');
      const surfaces = [
        ...placeFields(sardis).map(([f, t]) => [`places.sardis.${f}`, t]),
        ...(route.scientific_variants?.sardis || []).map((r, i) => [`scientific_variants.sardis[${i}]`, `${r.title}. ${r.detail}`]),
      ];
      for (const [where, text] of surfaces) {
        if (/\b549\b|\b218\s*г/.test(text)) {
          out.push({ code: 'sardis-conflicting-capture-dates', path: where, message: 'obsolete/conflicting capture dates 549 / 218 BCE contradict 547/546 (Herodotus I.84) and 214/213 BCE (Polybius VII.15–18 / VIII.15–21)' });
        }
        if (/перс Хирей/.test(text)) {
          out.push({ code: 'sardis-hyroiades-persian-misnomer', path: where, message: 'Herodotus I.84 names the Mardian Hyroiades (Гироиад) who climbed the unguarded acropolis slope — not «перс Хирей»' });
        }
        if (/Крита Лагоры|отряд Лагоры/.test(text)) {
          out.push({ code: 'sardis-lagoras-name-misnomer', path: where, message: 'Polybius VII.15.2: Lagoras the Cretan (отряд критянина Лагораса) — old renderings «Крита Лагоры» / «отряд Лагоры» are wrong; VIII.15–21 is the separate Acheus episode' });
        }
        if (where === 'places.sardis.arch' || where.startsWith('scientific_variants.')) {
          if (!/Полибий/.test(text) || !/214/.test(text)) {
            out.push({ code: 'sardis-missing-polybius-witness', path: where, message: 'Antiochus III capture of Sardis acropolis requires Polybius attribution and 214/213 BCE date' });
          }
        }
      }
      for (const [f, text] of placeFields(byId('smyrna'))) {
        for (const s of plainSentences(text)) {
          if (/единственн/i.test(s) && /упр[её]к/i.test(s) && !/двух|Филадельф/i.test(s)) {
            out.push({ code: 'smyrna-false-uniqueness', path: `places.smyrna.${f}`, message: 'both Smyrna and Philadelphia receive no rebuke in Revelation 2–3 (not Smyrna alone)' });
          }
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'temple-gates-porch-damascus',
    route: 'karty/early-church/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      const temple = byId('temple_early');
      if (!temple) return [{ code: 'missing-place', path: 'places.temple_early', message: 'temple_early missing' }];
      const templeSurfaces = [
        ...placeFields(temple).map(([f, t]) => [`places.temple_early.${f}`, t]),
        ...(route.scientific_variants?.temple_early || []).map((r, i) => [`scientific_variants.temple_early[${i}]`, `${r.title}. ${r.detail}`]),
      ];
      for (const [where, text] of templeSurfaces) {
        if (/восточные ворота двора женщин/i.test(text)) {
          out.push({ code: 'nicanor-east-west-confusion', path: where, message: 'Nicanor gate was on the WEST of the court of Israel (Middot 2:3,6; BJ 5.5.3), not eastern' });
        }
        if (/искажени[ея]\s+названия/i.test(text)) {
          out.push({ code: 'hōraia-corruption-myth', path: where, message: 'Greek ὡραῖα means «beautiful», not a corrupted proper name' });
        }
      }
      if (!/Миддот/.test(temple.arch || '') || !/западн/i.test(temple.arch || '')) {
        out.push({ code: 'nicanor-missing-primary-witness', path: 'places.temple_early.arch', message: 'Beautiful gate arch must cite Middot and western orientation' });
      }
      for (const [i, r] of (route.scientific_variants?.temple_early || []).entries()) {
        if (/Никанор/.test(r.title) && r.status === 'consensus') {
          out.push({ code: 'beautiful-gate-false-consensus', path: `scientific_variants.temple_early[${i}].status`, message: 'Beautiful = Nicanor (vs eastern Shushan) is a candidate, not undisputed consensus' });
        }
      }
      const porch = byId('solomons_porch');
      for (const [f, text] of placeFields(porch)) {
        for (const s of plainSentences(text)) {
          if (/построен[а-яё]*\s+Иродом/i.test(s) && !REFUTED_OR_QUALIFIED_RE.test(s)) {
            out.push({ code: 'solomons-porch-herodian-misattribution', path: `places.solomons_porch.${f}`, message: 'Josephus (Ant. 15.11.5; 20.9.7; BJ 5.5.1): Herod did NOT rebuild the eastern portico' });
          }
          if (/Раскопки открыли остатки колоннады/i.test(s)) {
            out.push({ code: 'solomons-porch-phantom-excavation', path: `places.solomons_porch.${f}`, message: 'Solomon’s Porch inside Haram al-Sharif has not been excavated' });
          }
        }
      }
      for (const [f, text] of placeFields(byId('damascus'))) {
        for (const s of plainSentences(text)) {
          if (/ул\.\s*Баб Тума|Via Recta[^\n.]*Баб Тума/.test(s) && !REFUTED_OR_QUALIFIED_RE.test(s)) {
            out.push({ code: 'via-recta-bab-tuma-conflation', path: `places.damascus.${f}`, message: 'Via Recta = Sharia al-Mustaqim (Bab Sharqi → Bab al-Jabiya), not Bab Tuma (NE gate)' });
          }
        }
      }
      for (const [i, r] of (route.scientific_variants?.damascus || []).entries()) {
        for (const s of plainSentences(`${r.title}. ${r.detail}`)) {
          if (/Баб Тума/.test(s) && !/не Баб Тума/.test(s)) {
            out.push({ code: 'via-recta-bab-tuma-conflation', path: `scientific_variants.damascus[${i}]`, message: 'Via Recta must not be identified as Bab Tuma street' });
          }
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'maccabim-commanders-tribes-raviv',
    route: 'karty/maccabim/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      for (const [f, text] of placeFields(byId('beth_horon'))) {
        for (const s of plainSentences(text)) {
          if (/Аполлони/i.test(s) && /побед|разби|арми|команд|сражен/i.test(s) && !REFUTED_OR_QUALIFIED_RE.test(s)) {
            out.push({ code: 'beth-horon-apollonius-conflation', path: `places.beth_horon.${f}`, message: 'Beth-Horon victory was over Seron (Сирон, 1Макк 3:13–24); Apollonius was defeated earlier in Samaria (3:10–12)' });
          }
        }
        if (/Серон/.test(text)) {
          out.push({ code: 'non-synodal-seron-spelling', path: `places.beth_horon.${f}`, message: 'Synodal 1Макк 3:13,23 reads «Сирон», not «Серон»' });
        }
      }
      for (const p of route.places || []) {
        for (const [f, text] of placeFields(p)) {
          if (/1Макк\s*3:13[–—-]26/.test(text)) {
            out.push({ code: 'beth-horon-wrong-verse-range', path: `places.${p.id}.${f}`, message: 'Beth-Horon battle is 1Макк 3:13–24 (v.25–26 begin the aftermath/fame of Judas)' });
          }
          if (/Иосий Флавий/.test(text)) {
            out.push({ code: 'josephus-name-typo', path: `places.${p.id}.${f}`, message: '«Иосий Флавий» is a typo for «Иосиф Флавий»' });
          }
          if (/Древности\s*12\.8\.[45]|Война\s*2\.21\.3/.test(text)) {
            out.push({ code: 'josephus-maccabean-wrong-locus', path: `places.${p.id}.${f}`, message: 'Seron at Beth-Horon and Gorgias at Emmaus are in Antiquities XII.7 (Whiston), not XII.8.4–5 / BJ 2.21.3' });
          }
        }
      }
      for (const [f, text] of placeFields(byId('emmaus'))) {
        if (/Горгии[я]|Горгия и Никанора/.test(text)) {
          out.push({ code: 'emmaus-nicanor-conflation', path: `places.emmaus.${f}`, message: 'Emmaus camp was commanded by Gorgias (1Макк 4:1–25); Nicanor was defeated later at Adasa (1Макк 7:39–50)' });
        }
      }
      const bz = byId('beth_zur');
      if (bz && /Иуда Маккавей из другого колена/i.test(bz.bible_extra || '')) {
        out.push({ code: 'maccabee-jesus-identity-conflation', path: 'places.beth_zur.bible_extra', message: 'must not call Jesus «Иуда Маккавей» or conflate Levi (1Макк 2:1) with Judah/David (Мф 1)' });
      }
      if (bz && /родится в Вифлееме/i.test(bz.bible_extra || '') && (!/Левия/.test(bz.bible_extra) || !/Иисус/.test(bz.bible_extra))) {
        out.push({ code: 'maccabee-missing-tribal-distinction', path: 'places.beth_zur.bible_extra', message: 'Bethlehem note must distinguish Levi (Judah Maccabee) from Judah/David (Jesus)' });
      }
      if (route.scientific_variants?.elasa) {
        out.push({ code: 'elasa-bet-zekharya-misattribution', path: 'scientific_variants.elasa', message: 'Raviv 2025 finds at Ḥorbat Bet Zekharya concern 1Макк 6 (~163/162 BCE), not Elasa (1Макк 9, 160 BCE)' });
      }
      for (const [i, r] of (route.scientific_variants?.beth_zur || []).entries()) {
        if (/Raviv|Захари/.test(`${r.title} ${r.detail}`)) {
          if (r.status === 'consensus' || r.status === 'primary') {
            out.push({ code: 'raviv-false-consensus', path: `scientific_variants.beth_zur[${i}].status`, message: 'Raviv (2025) presents «possible evidence», not consensus' });
          }
          if (!/Israel Numismatic Research 20/.test(r.detail || '') || !/1Макк 6/.test(r.detail || '')) {
            out.push({ code: 'raviv-missing-witness', path: `scientific_variants.beth_zur[${i}].detail`, message: 'missing INR 20 (2025) citation and 1Макк 6 battle context' });
          }
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'kings-chronology-and-provenance',
    route: 'karty/melachim/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      const heb = byId('hebron_kings');
      if (heb && /гробница Давидовой династии/i.test(heb.arch || '')) {
        out.push({ code: 'machpelah-davidic-conflation', path: 'places.hebron_kings.arch', message: 'Machpelah is the patriarchs’ tomb (Быт 23; 49:29–32); Davidic kings were buried in the City of David (3Цар 2:10)' });
      }
      if (heb && /Махпела/.test(heb.arch || '') && (!/праотц|патриарх/i.test(heb.arch) || !/Городе Давидовом/.test(heb.arch))) {
        out.push({ code: 'machpelah-missing-distinction', path: 'places.hebron_kings.arch', message: 'Machpelah note must name patriarchs and City of David for Davidic burials' });
      }
      for (const [i, r] of (route.scientific_variants?.hebron_kings || []).entries()) {
        if (/Jewish Museum/i.test(r.detail || '')) {
          out.push({ code: 'lmlk-wrong-provenance', path: `scientific_variants.hebron_kings[${i}].detail`, message: 'Tel Rumeida lmlk handles come from Hammond 1964–1966 (IAA / Israel Museum / BM), not found in Jewish Museum NY' });
        }
      }
      for (const [i, r] of (route.scientific_variants?.jerusalem_kings || []).entries()) {
        const d = String(r.detail || '');
        if (/37\s*[–—-]?\s*38\s*год[а-яё]*\s*Навуходоносора\s*\(561/.test(d)) {
          out.push({ code: 'jehoiachin-regnal-vs-exile-year-conflation', path: `scientific_variants.jerusalem_kings[${i}].detail`, message: '37th regnal year of Nebuchadnezzar = 568/567 BCE; 561 BCE (4Цар 25:27) is 37th year of Jehoiachin’s exile under Evil-Merodach' });
        }
        if (/паёк|Рационные|Иехони/i.test(r.title) && (/BM\s*114789|BM\s*115338/.test(d) || !/VAT\s*16378/.test(d))) {
          out.push({ code: 'jehoiachin-wrong-museum-number', path: `scientific_variants.jerusalem_kings[${i}].detail`, message: 'Jehoiachin ration tablets are Berlin Vorderasiatisches Museum VAT 16378 etc. (Babylon 28122/28178/28186); BM 114789 is the Sippar Nebo-Sarsekim tablet' });
        }
        if (/паёк|Рационные|Иехони/i.test(r.title) && (!/592/.test(d) || !/568\/567/.test(d) || !/Weidner/.test(`${r.title} ${d}`))) {
          out.push({ code: 'jehoiachin-missing-weidner-witness', path: `scientific_variants.jerusalem_kings[${i}].detail`, message: 'Jehoiachin ration tablets require Weidner 1939 / ANET 308 dating (10th–35th regnal years, incl. 592 BCE)' });
        }
      }
      for (const [i, r] of (route.scientific_variants?.megiddo_kings || []).entries()) {
        if (/водн[а-яё]*\s+то?ннель\s+65\s*м/i.test(r.detail || '')) {
          out.push({ code: 'megiddo-sci-water-length-contradiction', path: `scientific_variants.megiddo_kings[${i}].detail`, message: 'contradicts places.megiddo_kings.arch (~25 m shaft + ~70 m tunnel)' });
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'judges-shiloh-hazor',
    route: 'karty/shoftim/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      for (const [f, text] of placeFields(byId('shiloh'))) {
        if (/до Илии/.test(text)) {
          out.push({ code: 'shiloh-eli-elijah-typo', path: `places.shiloh.${f}`, message: 'Tabernacle stood until high priest Eli (Илий), not prophet Elijah (Илия)' });
        }
        for (const s of plainSentences(text)) {
          if (/369/.test(s) && !/талмуд|Зевахим|Седер Олам/i.test(s)) {
            out.push({ code: 'shiloh-unattributed-369-years', path: `places.shiloh.${f}`, message: '369 years is rabbinic chronology (Zevachim 118b; Seder Olam 11), not Scripture or excavation data' });
          }
        }
      }
      for (const [i, r] of (route.scientific_variants?.shiloh || []).entries()) {
        if (/ворот/i.test(`${r.title} ${r.detail}`) && r.status === 'consensus') {
          out.push({ code: 'shiloh-gate-false-consensus', path: `scientific_variants.shiloh[${i}].status`, message: 'ABR Shiloh gate piers identification (1Цар 4:18) is Stripling’s preliminary hypothesis, not consensus' });
        }
        if (/ABR 2025:\s*ворот/i.test(r.detail || '')) {
          out.push({ code: 'shiloh-gate-wrong-season', path: `scientific_variants.shiloh[${i}].detail`, message: 'Shiloh gate piers were reported from the May–June 2022 season (Aug 2022), not discovered in 2025' });
        }
      }
      for (const [i, r] of (route.scientific_variants?.hazor || []).entries()) {
        for (const s of plainSentences(`${r.title}. ${r.detail}`)) {
          if (/Стратум[а-яё]*\s*2|XV\s*в\.|Тутмоса III/.test(s) && /Иисус|Навин|соответствует/.test(s) && !/не могут|доизраильск/.test(s)) {
            out.push({ code: 'hazor-yadin-stratum-conflation', path: `scientific_variants.hazor[${i}].detail`, message: 'Yadin linked Joshua to final LB II destruction ~1230 BCE (Stratum XIII / 1a), NOT Stratum 2 / XV c. / Thutmose III' });
          }
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'tribes-ebal-gad',
    route: 'karty/shvatim/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      for (const [i, r] of (route.scientific_variants?.mount_ebal || []).entries()) {
        if (/Зерталь/.test(r.title) && r.status === 'consensus') {
          out.push({ code: 'ebal-altar-false-consensus', path: `scientific_variants.mount_ebal[${i}].status`, message: 'Zertal’s Ebal altar interpretation is disputed (Finkelstein, Kempinski) and contradicts route’s own dispute block if marked consensus' });
        }
      }
      const gad = byId('gad');
      if (gad && /Рафидим/.test(gad.arch || '')) {
        out.push({ code: 'gad-rephidim-conflation', path: 'places.gad.arch', message: 'Ramoth-Gilead (Втор 4:43) must not be conflated with Sinai Rephidim (Рефидим)' });
      }
      for (const [f, text] of placeFields(byId('ephraim'))) {
        for (const s of plainSentences(text)) {
          if (/369/.test(s) && !/талмуд|Зевахим|Седер Олам/i.test(s)) {
            out.push({ code: 'shiloh-unattributed-369-years', path: `places.ephraim.${f}`, message: '369 years requires rabbinic chronology attribution' });
          }
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'yeshua-recent-finds',
    route: 'karty/yeshua/route.json',
    check(route) {
      const out = [];
      for (const [i, r] of (route.scientific_variants?.jerusalem_temple || []).entries()) {
        if (/булла|Иеда/i.test(r.title)) {
          if (r.status === 'consensus') {
            out.push({ code: 'asaiah-bulla-false-consensus', path: `scientific_variants.jerusalem_temple[${i}].status`, message: 'TMSP Yedayah b. Asayahu bulla identification with Josiah’s official is tentative (Mendel-Geberovich & Dvira 2025)' });
          }
          for (const s of plainSentences(r.detail || '')) {
            if (/отпечаток пальца/.test(s) && !/не отпечаток пальца|а не отпечаток пальца/.test(s)) {
              out.push({ code: 'asaiah-bulla-phantom-fingerprint', path: `scientific_variants.jerusalem_temple[${i}].detail`, message: 'reverse bears bag-sealing fabric/cord impressions, not a fingerprint' });
            }
          }
        }
      }
      for (const [i, r] of (route.scientific_variants?.sea_galilee || []).entries()) {
        if (/Музее Библии/i.test(r.title) && /1QIsa/.test(r.detail || '') && !/остаётся в Храме Книги/.test(r.detail)) {
          out.push({ code: 'motb-great-isaiah-misattribution', path: `scientific_variants.sea_galilee[${i}].detail`, message: '1QIsaᵃ remains in the Shrine of the Book (Jerusalem); MOTB 2025–2026 shows IAA fragments incl. 4Q58' });
        }
      }
      for (const [i, r] of (route.scientific_variants?.golgotha || []).entries()) {
        if (/Гробница I в\.\s*Однако/i.test(r.detail || '')) {
          out.push({ code: 'garden-tomb-self-contradiction', path: `scientific_variants.golgotha[${i}].detail`, message: 'cannot assert both «Гробница I в.» and «гробница железного века VIII–VII вв.» (Barkay 1986)' });
        }
      }
      // Phase 4: Cenaculum lower floor — Pixner/Bagatti hypothesis vs synagogue/cenotaph, not undisputed early-church strata.
      const jp = (route.places || []).find((p) => p.id === 'jerusalem_passion');
      if (jp && /ниже — слои древней церкви/i.test(jp.arch || '')) {
        out.push({ code: 'cenaculum-unqualified-lower-strata', path: 'places.jerusalem_passion.arch', message: 'Cenaculum upper hall is XIV c. Franciscan Gothic; lower-floor Judeo-Christian church identification is Pixner/Bagatti hypothesis, not undisputed «слои древней церкви»' });
      }
      if (jp && !/XIV/.test(jp.arch || '') && /Cenaculum/i.test(jp.arch || '')) {
        out.push({ code: 'cenaculum-missing-date', path: 'places.jerusalem_passion.arch', message: 'Cenaculum upper hall must carry its XIV c. (1330s Franciscan) date' });
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'modiin-ha-gardi-and-alexandria',
    route: 'karty/maccabim/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id);
      const mod = byId('modiin');
      if (!mod) return [{ code: 'missing-place', path: 'places.modiin', message: 'modiin missing' }];
      if (/Вердикт IAA:\s*«/i.test(mod.arch || '')) {
        out.push({ code: 'modiin-fabricated-iaa-quote', path: 'places.modiin.arch', message: 'unsourced direct Russian quotation attributed to IAA — use indirect speech with Re’em & Shachar citation' });
      }
      if (/обнаружили мавзолей[^.]*со вторым этажом/i.test(mod.arch || '')) {
        out.push({ code: 'modiin-phantom-second-floor', path: 'places.modiin.arch', message: 'second storey was Guérin’s 1870 reconstruction, not a 2015 discovery; HA-ESI 136 (2024) found corner pilasters/corbels and dates the structure Byzantine' });
      }
      if (!/HA-ESI 136|Hadashot Arkheologiyot 136|Хадашот Археологийот 136/.test(mod.arch || '') || !/византийск/i.test(mod.arch || '') || !/1Макк 13:27/.test(mod.arch || '')) {
        out.push({ code: 'modiin-missing-final-report', path: 'places.modiin.arch', message: 'must cite Re’em & Shachar final report HA-ESI 136 (2024, Aug 2015 dig), Byzantine date, and Simon’s monument 1Макк 13:27–30 / AJ XIII.6.6' });
      }
      const alex = byId('alexandria');
      if (alex && /при Птолемее II[^.]*перевод Ветхого Завета/i.test(alex.story || '')) {
        out.push({ code: 'lxx-whole-ot-under-ptolemy-ii', path: 'places.alexandria.story', message: 'under Ptolemy II (~III c. BCE) the Pentateuch (Пятикнижие) was translated; Prophets/Writings followed in III–I cc. BCE (Sirach prologue)' });
      }
      const revoltStage = (route.stages || [])[3];
      if (revoltStage && /167–142/.test(revoltStage.age || '') && /1Макк 2–9/.test(revoltStage.r || '') && !/1Макк 2–12/.test(revoltStage.r || '')) {
        out.push({ code: 'maccabim-stage4-chapter-coverage', path: 'stages[3].r', message: '167–142 BCE includes Jonathan (160–142, 1Макк 9–12); 1Макк 2–9 ends with Judas’s death in 160 BCE' });
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'lachish-ramp-and-ostracon',
    route: 'karty/melachim/route.json',
    check(route) {
      const out = [];
      const lach = (route.places || []).find((p) => p.id === 'lachish');
      if (!lach) return [{ code: 'missing-place', path: 'places.lachish', message: 'lachish missing' }];
      for (const [f, text] of placeFields(lach)) {
        if (/единственная сохранившаяся in situ в мире/i.test(text)) {
          out.push({ code: 'lachish-ramp-overclaim', path: `places.lachish.${f}`, message: 'Lachish is the only excavated ASSYRIAN siege ramp (Ussishkin); Roman siege ramps at Masada also survive — qualify «ассирийская»' });
        }
        if (/сигнальные огни Лахиша/.test(text) && !/письм[оа]\s*IV/i.test(text)) {
          out.push({ code: 'lachish-letter-iv-unattributed', path: `places.lachish.${f}`, message: 'Azekah fire-signal quote is Lachish Ostracon IV (lines 10–13), not Scripture — must name Letter IV' });
        }
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'smyrna-polycarp-witness',
    route: 'karty/revelation/route.json',
    check(route) {
      const out = [];
      const smy = (route.places || []).find((p) => p.id === 'smyrna');
      if (!smy) return [{ code: 'missing-place', path: 'places.smyrna', message: 'smyrna missing' }];
      if (/«Бедна, но богата»/.test(smy.he_deep || '')) {
        out.push({ code: 'smyrna-rev29-paraphrase', path: 'places.smyrna.he_deep', message: 'Rev 2:9 Synodal reads «нищету (впрочем ты богат)», not «Бедна, но богата»' });
      }
      if (/в 155 г\. н\.э\./.test(smy.he_deep || '') && !/155\/156/.test(smy.he_deep)) {
        out.push({ code: 'polycarp-single-date-overclaim', path: 'places.smyrna.he_deep', message: 'Polycarp’s martyrdom is traditionally 155/156 CE (Eusebius), with scholarly alternatives — do not state bare 155 CE as certain' });
      }
      if (/86 лет я служил Ему/.test(smy.he_deep || '') && !/9:3/.test(smy.he_deep)) {
        out.push({ code: 'polycarp-martyrdom-unsourced-quote', path: 'places.smyrna.he_deep', message: 'Polycarp’s prayer must cite Martyrdom of Polycarp 9:3 and match the Greek (δοῦλος/δουλεύω … τὸν σῶσάντά με)' });
      }
      return out;
    },
  }),
  Object.freeze({
    id: 'ishod-sinai-zion-and-arabia',
    route: 'karty/ishod/route.json',
    check(route) {
      const out = [];
      const sinai = (route.places || []).find((p) => p.id === 'sinai');
      if (sinai && /«вы приступили к горе Сион»/.test(sinai.bible_extra || '')) {
        out.push({ code: 'hebrews-12-sinai-zion-inversion', path: 'places.sinai.bible_extra', message: 'Heb 12 contrasts Sinai (12:18 «Вы приступили НЕ к горе, осязаемой…») with Zion (12:22 «к горе Сиону»); quoting Zion as Sinai inverts the text' });
      }
      if (sinai && /Евр 12/.test(sinai.bible_extra || '') && (!/Сиону/.test(sinai.bible_extra) || !/не к горе/i.test(sinai.bible_extra))) {
        out.push({ code: 'hebrews-12-missing-contrast', path: 'places.sinai.bible_extra', message: 'Heb 12 citation at Sinai must include both 12:18 (not to Sinai) and 12:22 (to Zion)' });
      }
      const lawz = (route.scientific_variants?.sinai || []).find((r) => /эль-Лавз/.test(r.title || ''));
      if (lawz && /Гал 4:25/.test(lawz.detail || '') && !/набатейск|Провинци|провинци/i.test(lawz.detail || '')) {
        out.push({ code: 'gal425-arabia-unqualified', path: 'scientific_variants.sinai (Jebel al-Lawz)', message: 'Gal 4:25 «Аравия» denotes Nabataean/Roman Arabia (which also bordered Sinai), not proof of Midian/Jebel al-Lawz — caveat required' });
      }
      const st0 = (route.stages || [])[0];
      if (st0 && /ДЕНЬ ПЕРВЫЙ/i.test(st0.age || '')) {
        out.push({ code: 'exodus-stage1-single-day-myth', path: 'stages[0].age', message: 'Rameses → Succoth → Etham (Исх 12:37–13:20; Числ 33:3–6) spans multiple marches from 15 Nisan, not one day (~200 km)' });
      }
      return out;
    },
  }),
]);

function checkLocusWitnesses(out, entries) {
  for (const { path: where, text = '', forbidden = [], required = [] } of entries) {
    const body = String(text);
    for (const [re, code, why] of forbidden) {
      if (re.test(body)) out.push({ code, path: where, message: why });
    }
    for (const [re, code, what] of required) {
      if (!re.test(body)) out.push({ code, path: where, message: `missing required witness: ${what}` });
    }
  }
  return out;
}

const PHASE5_PRIMARY_SOURCE_RULES = Object.freeze([
  Object.freeze({
    id: 'ishod-psalm82-sinai-helena-grammar',
    route: 'karty/ishod/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      const sv = route.scientific_variants || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.plains_moab.he_deep',
          text: byId('plains_moab').he_deep,
          forbidden: [[/Пс\s+83:10[–-]11/, 'psalm83-mt-numbering-in-synodal', 'MT numbering for the Midian/Assur verses: Synodal Пс 82:10–11 = MT 83:10–11; Synodal Пс 83 is «Как хорошо жилище Твое»'], [/Пс\s+82:10[–-]11/, 'psalm82-coalition-verses-mismatch', 'Пс 82:10–11 is Midian/Assur, not this locus: Moab is v.7 and the sons of Lot v.9 — the Plains-of-Moab witness is Synodal Пс 82:7,9']],
          required: [[/Пс\s+82:7[,–-\s]+9/, 'psalm82-missing-synodal-ref', 'Synodal Пс 82:7,9 (Moab — v.7; sons of Lot — v.9)']],
        },
        {
          path: 'places.pihahiroth.dispute',
          text: byId('pihahiroth').dispute,
          forbidden: [[/и рядом исследователей/, 'pihahiroth-genitive-typo', '«и рядом исследователей» must be genitive «и ряда исследователей»']],
          required: [[/и ряда (?:других )?исследователей/, 'pihahiroth-genitive-missing', '«и ряда исследователей»']],
        },
        {
          path: 'places.sinai.he_deep',
          text: byId('sinai').he_deep,
          forbidden: [[/Имена Пятикнижия:[^<]*Второзаконие\/3Цар/, 'pentateuch-excludes-deuteronomy', 'Deuteronomy IS part of the Pentateuch; grouping «Имена Пятикнижия: Синай … vs Хорев (Второзаконие/3Цар/Пс)» is self-contradictory']],
          required: [[/Имена в Писании/, 'sinai-horev-scope-missing', 'explicit «Имена в Писании» scope']],
        },
        {
          path: 'scientific_variants.sinai[0].detail',
          text: sv.sinai?.[0]?.detail,
          forbidden: [[/Определена Еленой/, 'sinai-helena-unqualified-certainty', 'Helena chapel at the Burning Bush is church tradition; earliest written attestation of Jebel Musa pilgrimage is Egeria (~381–384), before Justinian VI c.']],
          required: [[/Эгери/, 'sinai-egeria-missing', 'Egeria (~381–384) attestation'], [/традиц/i, 'sinai-helena-tradition-marker', 'tradition qualifier for Helena']],
        },
        {
          path: 'scientific_variants.sinai[1].detail',
          text: sv.sinai?.[1]?.detail,
          forbidden: [[/Bob Cornuke|Larry Williams/, 'latin-author-names-untransliterated', 'Bob Cornuke / Larry Williams must be transliterated into Russian in Russian prose']],
          required: [[/Корнюк/, 'cornuke-transliteration-missing', 'Боб Корнюк'], [/Уильямс/, 'williams-transliteration-missing', 'Ларри Уильямс']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'shoftim-hazor-area-and-roots',
    route: 'karty/shoftim/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.hazor (he_deep + arch)',
          text: `${byId('hazor').he_deep || ''}\n${byId('hazor').arch || ''}`,
          forbidden: [[/200\s*га/, 'hazor-acres-confused-with-hectares', 'Hazor is ~80 hectares = ~200 acres (upper mound ~12 ha / 30 acres + lower city ~70 ha / 175 acres; Univ. of Haifa / Ben-Tor / Bechar), NOT 200 ha — also contradicts hazor.arch 80 га']],
          required: [[/80\s*га/, 'hazor-80ha-missing', '80 га'], [/200\s*акров/, 'hazor-200acres-missing', '200 акров equivalence']],
        },
        {
          path: 'places.kishon.he_deep',
          text: byId('kishon').he_deep,
          forbidden: [[/«быть жёстким/, 'kishon-qsh-qsh-confusion', 'קוּשׁ (qush) = «ставить силки, ловить в сеть» (H6983/H7028); «быть жёстким» is קשה (qashah)']],
          required: [[/силк|ловить в сеть|западн/, 'kishon-snare-gloss-missing', 'snare/trap gloss of קוּשׁ']],
        },
        {
          path: 'places.sorek.he_deep',
          text: byId('sorek').he_deep,
          forbidden: [[/«свистеть, быть красным»/, 'sorek-sin-shin-root-confusion', 'שֹׂרֵק (śin, Isa 5:2; Jer 2:21) = choice noble vine; «свистеть» is שׁרק with shin']],
          required: [[/благородн[а-яё]*\s+(?:сорт\s+)?виноград/, 'sorek-choice-vine-gloss-missing', 'choice/noble vine gloss'], [/сином/, 'sorek-sin-marker-missing', 'explicit śin (שׂ) disambiguation']],
        },
        {
          path: 'places.hebron (he_deep + bible_extra)',
          text: `${byId('hebron').he_deep || ''}\n${byId('hebron').bible_extra || ''}`,
          forbidden: [
            [/Гофониил \(«лев Божий»\)/, 'othniel-etymology-overstated', 'BDB leaves עתניאל unexplained; «лев Божий» is one hypothesis (Strong’s: «сила Божия»), not certain meaning'],
            [/Его имя означает «лев Божий»/, 'othniel-etymology-overstated', 'BDB leaves עתניאל unexplained; qualify etymology'],
          ],
          required: [[/спорн|неопредел|гипотез/, 'othniel-uncertainty-missing', 'explicit etymology uncertainty'], [/сила Божия/, 'othniel-strong-gloss-missing', 'Strong’s H6274 «сила Божия»']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'shvatim-ai-preabrahamic-name',
    route: 'karty/shvatim/route.json',
    check(route) {
      const ai = (route.places || []).find((p) => p.id === 'ai') || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.ai.he_deep',
          text: ai.he_deep,
          forbidden: [[/После греха Ахана город стал грудой камней/, 'ai-name-chronological-inversion', 'הָעָי is already named in Gen 12:8 & 13:3 under Abraham (and et-Tell EB ruins ~2400 BCE predates Joshua by ~1000 yrs); the name cannot originate from Achan’s defeat']],
          required: [[/Авраам/, 'ai-abraham-witness-missing', 'Abraham witness (Быт 12:8; 13:3) inside etymology prose'], [/за[д]?олго до завоевания|до завоевания|до Иисуса Навина/i, 'ai-preconquest-marker-missing', 'pre-conquest dating of the name']],
        },
        {
          path: 'places.ai.arch',
          text: ai.arch,
          forbidden: [[/Callaway/, 'callaway-untransliterated', 'J. A. Callaway must be transliterated (Дж. Каллуэй) in Russian prose']],
          required: [[/Каллуэй/, 'callaway-transliteration-missing', 'Каллуэй']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'yeshua-nain-golgotha-qumran-citation',
    route: 'karty/yeshua/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      const sv = route.scientific_variants || {};
      const golHw = (String(byId('golgotha').he_deep || '').match(/<span class="hw"[^>]*>([^<]*)<\/span>/) || [])[1] || '';
      const out = [];
      if (golHw && (golHw.match(/ל/g) || []).length !== 2) {
        out.push({ code: 'golgotha-single-lamed-error', path: 'places.golgotha.he_deep', message: `Aramaic emphatic גֻּלְגֻּלְתָּא / גֻּלְגַּלְתָּא has TWO lameds (cf. Γολγοθᾶ); got «${golHw}»` });
      }
      return checkLocusWitnesses(out, [
        {
          path: 'places.nain.he_deep',
          text: byId('nain').he_deep,
          forbidden: [
            [/<span class="hw" lang="he">נָעִים<\/span>/, 'nain-ayin-for-aleph', 'Greek Ναΐν reflects נָאִין (aleph-yod, from נאה; Thayer G3484), not נָעִים with ayin'],
            [/«Приятный» — деревня/, 'nain-ayin-for-aleph', 'Greek Ναΐν reflects נָאִין (aleph-yod, from נאה), not נָעִים'],
          ],
          required: [[/נָאִין/, 'nain-aleph-form-missing', 'נָאִין'], [/Ναΐν/, 'nain-greek-witness-missing', 'Ναΐν']],
        },
        {
          path: 'scientific_variants.jordan_baptism[0].detail',
          text: sv.jordan_baptism?.[0]?.detail,
          forbidden: [[/северо-западу от традиционного места крещения/, 'qumran-cardinal-direction-inverted', 'Qumran (31.741N, 35.462E) lies ~15 km SOUTH-WEST of Qasr el-Yahud / Al-Maghtas (~31.838N, 35.546E), not north-west']],
          required: [[/юго-западу от традиционного места крещения/, 'qumran-southwest-missing', 'south-west bearing']],
        },
        {
          path: 'places.jordan_baptism.dispute',
          text: byId('jordan_baptism').dispute,
          forbidden: [[/Ainon near Salim/, 'aenon-english-leak', 'Synodal John 3:23 reads «при Эноне, близ Салима»']],
          required: [[/Энон/, 'aenon-synodal-name-missing', 'Энон близ Салима']],
        },
        {
          path: 'scientific_variants.jerusalem_temple[0].detail',
          text: sv.jerusalem_temple?.[0]?.detail,
          forbidden: [[/Tel Aviv 47, 2020/, 'pilgrimage-road-phantom-citation', 'Pilate Stepped Street coin study is Szanton, Hagbi, Uziel & Ariel, Tel Aviv 46(2), 2019, 147–166 (doi:10.1080/03344355.2019.1650491); 2020 report was Qadmoniot 160, not Tel Aviv 47']],
          required: [[/Tel Aviv 46/, 'pilgrimage-road-volume-missing', 'Tel Aviv 46'], [/2019/, 'pilgrimage-road-year-missing', '2019'], [/Hagbi/, 'pilgrimage-road-coauthors-missing', 'Hagbi co-author']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'early-church-tarsus-cenaculum-citation',
    route: 'karty/early-church/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      const sv = route.scientific_variants || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.tarsus.he_deep',
          text: byId('tarsus').he_deep,
          forbidden: [[/«Крыло»\s*\(от семитского корня\)/, 'tarsus-semitic-wing-folk-etymology', 'Tarsus comes from Hittite Tārša / Assyrian Tarzu (prob. Luwian storm-god Tarhunza); Greek ταρσός = sole of foot in Perseus/Bellerophon legends, NOT a Semitic «wing»']],
          required: [[/Tārša|Тарша/, 'tarsus-hittite-witness-missing', 'Hittite Tārša'], [/народная этимология|ступн|подошв/i, 'tarsus-greek-tarsos-missing', 'Greek ταρσός folk-etymology qualifier']],
        },
        {
          path: 'places.jerusalem_upper.arch',
          text: byId('jerusalem_upper').arch,
          forbidden: [[/раннехристианская община Иерусалима собиралась здесь/, 'cenaculum-early-church-unqualified-claim', 'present upper hall is XIV c. Franciscan Gothic (~1335); I c. Judeo-Christian synagogue identification (Pixner/Bagatti) is a hypothesis, not fact']],
          required: [[/XIV в\./, 'cenaculum-ec-missing-xiv-date', 'XIV c. upper hall date'], [/1335/, 'cenaculum-ec-missing-1335', '~1335 Franciscan rebuilding'], [/гипотез/i, 'cenaculum-ec-missing-hypothesis', 'hypothesis qualifier']],
        },
        {
          path: 'scientific_variants.jerusalem_upper[0].detail',
          text: sv.jerusalem_upper?.[0]?.detail,
          forbidden: [[/Здание крестоносцев \(XII в\.\)(?![^]*XIV)/, 'cenaculum-sv-xii-only-date', 'Cenaculum visible Gothic hall is XIV c. (~1335) on earlier Crusader/late-antique structures; XII c. alone misleads']],
          required: [[/XIV в\./, 'cenaculum-sv-xiv-missing', 'XIV c. date']],
        },
        {
          path: 'scientific_variants.temple_early[2].detail',
          text: sv.temple_early?.[2]?.detail,
          forbidden: [[/Tel Aviv 47, 2020/, 'pilgrimage-road-phantom-citation', 'Szanton, Hagbi, Uziel & Ariel, Tel Aviv 46(2), 2019, 147–166']],
          required: [[/Tel Aviv 46/, 'pilgrimage-road-volume-missing', 'Tel Aviv 46'], [/2019/, 'pilgrimage-road-year-missing', '2019']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'melachim-gibeah-saul-and-megiddo',
    route: 'karty/melachim/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      const sv = route.scientific_variants || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.gibeah (story + arch + he_deep)',
          text: `${byId('gibeah').story || ''}\n${byId('gibeah').arch || ''}\n${byId('gibeah').he_deep || ''}`,
          forbidden: [
            [/Здесь (?:он был|Саул был) помазан/, 'saul-anointed-in-gibeah-error', 'Samuel anointed Saul in Ramah (1Цар 10:1); 1Цар 10:26 is Saul returning HOME to Gibeah'],
            [/[Чч]етырёхкомнатн[а-яё]*\s+ворот/, 'tell-el-ful-phantom-four-chamber-gate', 'Tell el-Ful yielded a SW corner tower (~13×9 m; Albright/Sinclair/N. Lapp; Finkelstein PEQ 143, 2011), NO four-chamber gate (six-chamber gates are Hazor/Megiddo/Gezer)'],
          ],
          required: [[/в Раме/, 'saul-ramah-anointing-missing', 'anointing in Ramah (1Цар 10:1)'], [/башн/, 'tell-el-ful-tower-missing', 'corner tower witness'], [/Финкельштейн/, 'tell-el-ful-finkelstein-missing', 'Finkelstein 2011 reassessment']],
        },
        {
          path: 'scientific_variants.megiddo_kings[0].detail',
          text: sv.megiddo_kings?.[0]?.detail,
          forbidden: [[/^Ядин идентифицировал конюшни как Соломоновы \(X в\.\)\. Шестикамерные ворота/, 'megiddo-gates-stables-strata-conflated', 'Yadin placed six-chamber gates in VA–IVB (Solomon X c.) and stables in IVA; Ussishkin/Holladay showed IVA «stables» (IX–VIII c.) are later than the gates and their function is debated']],
          required: [[/VA[–—-]IVB/, 'megiddo-gate-stratum-missing', 'gate stratum VA–IVB'], [/IVA/, 'megiddo-stable-stratum-missing', 'stable stratum IVA'], [/моложе|дискуссионн/i, 'megiddo-stable-debate-missing', 'stratigraphic separation & debated function']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'maccabim-beth-zur-evidence-translation',
    route: 'karty/maccabim/route.json',
    check(route) {
      const row = route.scientific_variants?.beth_zur?.[1] || {};
      return checkLocusWitnesses([], [
        {
          path: 'scientific_variants.beth_zur[1].detail',
          text: row.detail,
          forbidden: [[/возможные \(possible evidence\) следы/, 'beth-zur-english-gloss-duple', 'untranslated English gloss «(possible evidence)» inside Russian sentence']],
          required: [[/косвенные/, 'beth-zur-indirect-evidence-missing', 'Russian «косвенные» evidence phrasing']],
        },
      ]);
    },
  }),
]);

const PHASE6_PRIMARY_SOURCE_RULES = Object.freeze([
  Object.freeze({
    id: 'shvatim-transjordan-geography-and-typos',
    route: 'karty/shvatim/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.reuben.arch',
          text: byId('reuben').arch,
          forbidden: [[/к югу от Арнона/, 'reuben-south-of-arnon-inversion', 'Reuben’s allotment (Josh 13:15–23: Aroer on Arnon, Heshbon, Dibon, Baal-Meon, Nebo) lies NORTH of the Arnon; Moab proper is south of Arnon (Deut 2:9)']],
          required: [[/к северу от Арнона/, 'reuben-north-of-arnon-missing', 'north of Arnon bearing']],
        },
        {
          path: 'places.manasseh_e.arch',
          text: byId('manasseh_e').arch,
          forbidden: [
            [/Авирам/, 'manasseh-aviram-abel-shittim-conflation', 'Abiram is a Reubenite rebel (Num 16:1) and Abel-Shittim is the Moabite-plains camp (Num 33:49) — neither belongs to eastern Manasseh (Josh 13:29–31: Mahanaim, Ashtaroth, Edrei, towns of Jair)'],
            [/Манассиии/, 'triple-cyrillic-letter-manassiya', 'typo «Манассиии»'],
          ],
          required: [[/Маханаим|Аштароф|Едреи/, 'manasseh-josh1330-towns-missing', 'Josh 13:30–31 towns (Mahanaim / Ashtaroth / Edrei)']],
        },
        {
          path: 'stages[2].age',
          text: route.stages?.[2]?.age,
          forbidden: [[/МОАВ/, 'stage3-moab-as-israelite-allotment', 'Moab proper was NOT allotted to Israel (Deut 2:9); Reuben received the Mishor / plains of Sihon north of Arnon']],
          required: [[/МИШОР|СИГОНА|АРНОНА/i, 'stage3-mishor-sihon-missing', 'Mishor / kingdom of Sihon north of Arnon']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'maccabim-masada-hyrcanus-gerasa',
    route: 'karty/maccabim/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.masada (arch + story + he_deep)',
          text: `${byId('masada').arch || ''}\n${byId('masada').story || ''}\n${byId('masada').he_deep || ''}`,
          forbidden: [
            [/Древности 13\.8\.4/, 'masada-wrong-josephus-locus', 'First fortification of Masada by “Jonathan the high priest” is Josephus, War VII.8.3 (§285), NOT Antiquities 13.8.4'],
            [/первому маккавейскому правителю/, 'masada-jonathan-first-ruler-error', 'Judas Maccabeus was the first Maccabean leader (166–160 BCE); Josephus’s “Jonathan the high priest” is debated between Alexander Jannaeus (103–76 BCE, coins found on summit) and Jonathan Maccabeus (160–142 BCE)'],
          ],
          required: [[/Войн[а-яё]*\s+(?:VII\.8\.3|7\.8\.3)/i, 'masada-war-783-missing', 'Josephus War VII.8.3'], [/Янна/, 'masada-jannaeus-debate-missing', 'Alexander Jannaeus vs Jonathan identification'], [/73\/74/, 'masada-73-74-date-missing', '73/74 CE fall date']],
        },
        {
          path: 'places.samaria_hasm (story + he_deep)',
          text: `${byId('samaria_hasm').story || ''}\n${byId('samaria_hasm').he_deep || ''}`,
          forbidden: [[/разрушил Самарию и храм на (?:горе )?Гаризим[а-яё]* \(~107 г\.\)/, 'hyrcanus-gerizim-samaria-dates-conflated', 'Mt Gerizim temple destroyed ~111–110 BCE (numismatics, Y. Magen; Josephus Ant. 13.9.1 places campaign ~128 BCE); city of Samaria razed ~108/107 BCE (Ant. 13.10.2–3)']],
          required: [[/11[01]/, 'gerizim-110bce-missing', '~111–110 BCE Gerizim destruction'], [/108\/107|~108/, 'samaria-108-107-missing', '~108/107 BCE Samaria destruction']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'ishod-aravah-elim-josephus',
    route: 'karty/ishod/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.plains_moab.he_deep',
          text: byId('plains_moab').he_deep,
          forbidden: [[/Арава \(пустыня к востоку от Мёртвого моря\)/, 'arabah-east-for-south-error', 'Wadi Arabah runs SOUTH of the Dead Sea to the Gulf of Aqaba, not east']],
          required: [[/к югу от Мёртвого моря/, 'arabah-south-bearing-missing', 'south of the Dead Sea']],
        },
        {
          path: 'places.elim.he_deep',
          text: byId('elim').he_deep,
          forbidden: [[/От <span class="hw" lang="he">אַיִל<\/span> — «овен, мощное дерево»/, 'elim-ram-terebinth-homonym-conflation', 'BDB H362/H352 IV: Elim = place of terebinths or other great trees (אַיִל IV / אֵילָה), not אַיִל I «ram»']],
          required: [[/теребинт|крупн[а-яё]* дерев/i, 'elim-trees-gloss-missing', 'terebinths / great trees gloss']],
        },
        {
          path: 'scientific_variants.kadesh_barnea[1].detail',
          text: route.scientific_variants?.kadesh_barnea?.[1]?.detail,
          forbidden: [[/IV\.7\.1 — погребение Мириами/, 'josephus-aaron-miriam-locus-swap', 'Josephus Ant. IV.4.6 (§78) buries Miriam on mount Sin; IV.4.7 / IV.7.1 (§82) narrates AARON’s death at Arce/Rekem (Petra)']],
          required: [[/Аарона/, 'josephus-aaron-petra-missing', 'Aaron’s death at Petra in IV.7.1']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'pavel-philippi-colony-date',
    route: 'karty/pavel/route.json',
    check(route) {
      const ph = (route.places || []).find((p) => p.id === 'philippi') || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.philippi.he_deep',
          text: ph.he_deep,
          forbidden: [[/Римская колония \(с 42 г\. до н\.э\.\)/, 'philippi-colony-battle-year-conflation', '42 BCE is the Battle of Philippi (Oct 42); Antony settled veterans after the victory; Octavian’s refounding in 30 BCE with the name Colonia Iulia Philippensis (Augusta from 27 BCE) is a modern reconstruction (BMCR 2020.03.34) — Dio LI.4.6 attests only the settlement of dispossessed Italics at Dyrrhachium and Philippi, not the deduction or the colony name']],
          required: [[/31\/30|30 г\. до н\.э\./, 'philippi-actium-colony-date-missing', 'post-Actium 31/30 BCE colony date'], [/битв/, 'philippi-42-battle-qualifier', '42 BCE identified as battle, not colony founding'], [/BMCR 2020\.03\.34/, 'philippi-refounding-source-missing', 'refounding-in-30-BCE reconstruction attributed to BMCR 2020.03.34, not to Dio']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'nachalo-nineveh-nimrud-iraq-ur',
    route: 'karty/nachalo/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.nineveh (arch + lex.note)',
          text: `${byId('nineveh').arch || ''}\n${byId('nineveh').lex?.note || ''}`,
          forbidden: [[/Основана, по Быт 10:11, Нимродом;/, 'gen1011-nimrod-unqualified', 'Gen 10:11 is ambiguous between Nimrod («he went out to Assyria», cf. Mic 5:5) and Asshur as subject; arch asserted Nimrod while lex.note quoted Asshur without explaining']],
          required: [[/Ботта/, 'nineveh-botta-1842-missing', 'Botta 1842–1843 vs Layard 1846/1849–1851 & Rassam 1853'], [/двусмыслен|два чтения|субъект/i, 'gen1011-ambiguity-missing', 'explicit Gen 10:11 ambiguity']],
        },
        {
          path: 'places.calah (arch + lex.note)',
          text: `${byId('calah').arch || ''}\n${byId('calah').lex?.note || ''}`,
          forbidden: [[/народная память принесла библейское имя обратно на телль/, 'nimrud-continuity-myth', 'Ancient name Kalḫu; local Arabic “Nimrud” (recorded by Niebuhr 1760) is a post-biblical Islamic-era association; medieval geographers called it Athur; Rawlinson identified Calah in 1850']],
          required: [[/Калху|Kalḫu/, 'kalhu-ancient-name-missing', 'ancient Kalḫu'], [/Нибур/, 'niebuhr-1760-missing', 'Niebuhr 1760 attestation'], [/ИГИЛ/, 'nimrud-2015-isis-missing', 'ISIS March–April 2015 destruction']],
        },
        {
          path: 'places.uruk-city.arch',
          text: byId('uruk-city').arch,
          forbidden: [[/Слово «Ирак», вероятно, до сих пор носит его имя\./, 'iraq-uruk-etymology-overstated', 'Derivation of al-ʿIrāq from Uruk is one hypothesis beside Middle Persian erāq (“lowlands”) / Arabic ʿirāq (“shore”) — qualify as disputed']],
          required: [[/гипотез/i, 'iraq-etymology-hypothesis-marker', 'hypothesis qualifier']],
        },
      ]);
    },
  }),
  Object.freeze({
    id: 'revelation-lydia-philadelphia-sardis',
    route: 'karty/revelation/route.json',
    check(route) {
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      return checkLocusWitnesses([], [
        {
          path: 'places.thyatira (arch + he_deep + sci[0])',
          text: `${byId('thyatira').arch || ''}\n${byId('thyatira').he_deep || ''}\n${route.scientific_variants?.thyatira?.[0]?.detail || ''}`,
          forbidden: [[/первой европейской христианкой|первая европейская христианка/, 'lydia-first-european-overclaim', 'Lydia was from Thyatira (Asia Minor), already a God-fearer (σεβομένη τὸν θεόν), baptized in Philippi WITH her household (Acts 16:14–15) — first named convert in Europe, not unqualified “first European Christian”']],
          required: [[/чтущая Бога|богобоязненн/i, 'lydia-god-fearer-missing', 'God-fearer status (Acts 16:14)'], [/домом|домашними/, 'lydia-household-missing', 'household baptism (Acts 16:15)']],
        },
        {
          path: 'places.philadelphia (arch + sci[0])',
          text: `${byId('philadelphia').arch || ''}\n${route.scientific_variants?.philadelphia?.[0]?.detail || ''}`,
          required: [[/Страбон/, 'philadelphia-strabo-missing', 'Strabo XIII.4.10 on residents living outside the quake-shaken city'], [/Тацит/, 'philadelphia-tacitus-missing', 'Tacitus Ann. II.47 (17 CE earthquake)']],
        },
        {
          path: 'places.sardis.he_deep',
          text: byId('sardis').he_deep,
          forbidden: [[/Антиох III \(214 г\. до н\.э\.\)/, 'sardis-214-only-date', 'Polybius VII.15–18 / VIII.15–21: siege of Achaeus spanned 214–213 BCE; arch & sci use 214/213 — he_deep must agree']],
          required: [[/214\/213/, 'sardis-214-213-missing', '214/213 BCE']],
        },
      ]);
    },
  }),
]);


// Follow-up: the live Ishod route still contradicted its own Sinai variant and
// the Synodal text after the earlier broad editorial passes. These checks are
// deliberately limited to the actual loci and claims, not archaeology in general.
const ISHOD_FOLLOWUP_RULES = Object.freeze([
  Object.freeze({
    id: 'ishod-sojourn-and-sinai-evidence',
    route: 'karty/ishod/route.json',
    check(route) {
      const out = [];
      const byId = (id) => (route.places || []).find((p) => p.id === id) || {};
      const sojourn = String(byId('rameses').story || '');
      if (/430\s+лет\s+рабства/i.test(sojourn)) {
        out.push({ code: 'ishod-430-years-slavery', path: 'places.rameses.story', message: 'Ex 12:40–41 describes a sojourn, not 430 years of slavery' });
      }
      if (/430/.test(sojourn) && /Исх\s*12:40/.test(sojourn) &&
          (!/синодальн/i.test(sojourn) || !/отц/i.test(sojourn) || !/египт/i.test(sojourn) || !/ханаан/i.test(sojourn))) {
        out.push({ code: 'ishod-synodal-sojourn-scope', path: 'places.rameses.story', message: 'Synodal Ex 12:40 includes the Israelites and their fathers dwelling in Egypt and Canaan' });
      }
      const arch = String(byId('sinai').arch || '');
      if (/монастырь\s+(?:св\.\s*)?екатерины\s+(?:IV|4)\s*в/i.test(arch)) {
        out.push({ code: 'ishod-sinai-monastery-fourth-century', path: 'places.sinai.arch', message: 'St Catherine’s fortified monastery is Justinianic (VI century), not the IV-century chapel tradition' });
      }
      if (/монастыр/i.test(arch) && !/(?:VI\s*в|юстиниан)/i.test(arch)) {
        out.push({ code: 'ishod-sinai-monastery-sixth-century-missing', path: 'places.sinai.arch', message: 'distinguish the VI-century Justinianic monastery from the earlier chapel tradition' });
      }
      if (/Корнуки/i.test(String(byId('sinai').dispute || ''))) {
        out.push({ code: 'ishod-cornuke-inconsistent', path: 'places.sinai.dispute', message: 'use the same adopted transliteration Корнюк as the alternative’s detail' });
      }
      const variant = (route.scientific_variants?.sinai || []).find((v) => /эль-Лавз/i.test(v.title || ''));
      const detail = String(variant?.detail || '');
      if (/саудовские\s+археологи\s+нашли\s+надписи\s+о\s+«пророке\s+Мусе»/i.test(detail)) {
        out.push({ code: 'ishod-cave-inscription-overclaim', path: 'scientific_variants.sinai (Jebel al-Lawz)', message: 'the claimed inscriptions were reported second-hand; do not state their discovery and attribution as established epigraphy' });
      }
      if (/Мидиани/i.test(detail)) {
        out.push({ code: 'ishod-midian-grammar', path: 'scientific_variants.sinai (Jebel al-Lawz)', message: 'use «в Мадиаме» or «в Мидиане»' });
      }
      return out;
    },
  }),
]);

const ALL_PRIMARY_SOURCE_RULES = Object.freeze([...PRIMARY_SOURCE_RULES, ...PHASE5_PRIMARY_SOURCE_RULES, ...PHASE6_PRIMARY_SOURCE_RULES, ...ISHOD_FOLLOWUP_RULES]);

function checkRoutePrimarySourceFacts(rel, route) {
  const findings = [];
  for (const rule of ALL_PRIMARY_SOURCE_RULES) {
    if (rule.route !== rel) continue;
    for (const f of rule.check(route)) findings.push({ rule: rule.id, ...f });
  }
  return findings;
}

function checkPrimarySourceFiles(routeFiles, options = {}) {
  const root = options.root || ROOT;
  const errors = [];
  let checks = 0;
  for (const file of routeFiles) {
    const abs = path.isAbsolute(file) ? file : path.join(root, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    for (const rule of ALL_PRIMARY_SOURCE_RULES) {
      if (rule.route !== rel) continue;
      checks++;
      for (const f of rule.check(route)) errors.push(`${rel} [${rule.id}] ${f.path}: ${f.message}`);
    }
  }
  return { ok: errors.length === 0, files: routeFiles.length, checks, totalFindings: errors.length, errors };
}

module.exports = {
  ROOT,
  NEGATIVE_EVIDENCE_RE,
  REFUTED_OR_QUALIFIED_RE,
  plainSentences,
  PRIMARY_SOURCE_RULES: ALL_PRIMARY_SOURCE_RULES,
  PHASE5_PRIMARY_SOURCE_RULES,
  PHASE6_PRIMARY_SOURCE_RULES,
  checkRoutePrimarySourceFacts,
  checkPrimarySourceFiles,
};
