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
        if (!/Karak/i.test(ph.src || '')) return;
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
]);

function checkRoutePrimarySourceFacts(rel, route) {
  const findings = [];
  for (const rule of PRIMARY_SOURCE_RULES) {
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
    for (const rule of PRIMARY_SOURCE_RULES) {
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
  PRIMARY_SOURCE_RULES,
  checkRoutePrimarySourceFacts,
  checkPrimarySourceFiles,
};
