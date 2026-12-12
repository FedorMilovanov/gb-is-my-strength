/*
 * map-copy-integrity.js — Level-0 Unicode/editorial copy guard for karty/<slug>/route.json.
 *
 * Root cause addressed: validate-map-routes.js previously checked only three exact
 * fixture tokens (Аварон, Чекy, <em>hе</em>), so mixed-script words (Кенyon, Элияhу,
 * Газa), precomposed Latin acute vowels inside Cyrillic (Арарáт U+00E1, матóк U+00F3),
 * leaked CJK ideographs (叙述, 河) and intra-node repeated words (восток восток)
 * passed `npm run maps:validate` with exit=0.
 *
 * Scope of legacy budget: ONLY karty/avraam/route.json (exclusively owned by open PR
 * #2445). The budget is an upper bound PLUS an exact lexeme allowlist: swapping one
 * known defect for a new one still fails, and fixing defects in #2445 cannot break CI.
 * Every other route has a zero budget for every rule.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

// Latin acute vowels that homoglyphically replace Cyrillic stressed vowels.
const LATIN_ACUTE_CLASS = 'ÁÉÍÓÚáéíóú';
const WORD_CHAR_CLASS = `A-Za-zА-Яа-яЁё\\u0301\\-${LATIN_ACUTE_CLASS}`;
const WORD_RE = new RegExp(`[${WORD_CHAR_CLASS}]+`, 'g');
const EXPLICIT_CJK_SPAN_RE = /<([a-zA-Z0-9]+)\b[^>]*\blang\s*=\s*["'](?:zh|zh-Hans|zh-Hant|cmn|ja)["'][^>]*>[\s\S]*?<\/\1>/gi;

const COPY_INTEGRITY_RULES = Object.freeze([
  Object.freeze({
    id: 'mixed-cyrillic-latin',
    // Checked per text node so adjacent HTML tags (e.g. <em>he</em>מרר) do not create false boundaries.
    pattern: /[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/g,
    perTextNode: true,
    why: 'ASCII Latin letter adjacent to Cyrillic inside one word',
  }),
  Object.freeze({
    id: 'latin-acute-in-cyrillic',
    pattern: new RegExp(`[А-Яа-яЁё][${LATIN_ACUTE_CLASS}]|[${LATIN_ACUTE_CLASS}][А-Яа-яЁё]`, 'g'),
    perTextNode: true,
    why: 'precomposed Latin acute vowel inside Cyrillic word; use Cyrillic base + combining U+0301',
  }),
  Object.freeze({
    id: 'cjk-ideograph',
    pattern: /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF]/g,
    perTextNode: false,
    stripExplicitCjk: true,
    why: 'unmarked CJK ideograph/kana leaked into Russian map copy',
  }),
  Object.freeze({
    id: 'english-editorial-leak',
    // Internal authoring jargon, untranslated English glosses/quotes and `vs` between Russian words
    // (Phase 5 / KANON-SYS-11). Legitimate Latin titles/terms (Gordon vs. Saggs, Tel Aviv, LXX) are untouched.
    pattern: /(?<![A-Za-z])(?:scaffold|possible evidence|piers|what we think|Ainon near Salim)(?![A-Za-z])|(?<=[А-Яа-яЁё)\s])vs\.?\s+(?=[А-Яа-яЁё(])/gi,
    perTextNode: true,
    rawPhrase: true,
    why: 'internal English jargon / untranslated English gloss or `vs` between Russian words in Russian copy',
  }),
  Object.freeze({
    id: 'triple-cyrillic-letter',
    // Phase 6 / KANON-SYS-13: no native Russian word has three identical Cyrillic letters in a row
    // («Земля Манассиии» in shvatim). Roman numerals III/VIII/XIII and www are Latin, never matched.
    pattern: /([а-яё])\1\1/gi,
    perTextNode: true,
    rawPhrase: true,
    why: 'three identical Cyrillic letters in a row (typo in Russian copy)',
  }),
  Object.freeze({
    id: 'repeated-cyrillic-word',
    // Per text node: <b>Ханука:</b> Ханука — «освящение» spans two nodes and is legitimate.
    // JS \b is ASCII-only; use explicit Cyrillic lookarounds so Russian words match.
    pattern: /(?<![А-Яа-яЁё])([А-Яа-яЁё]{3,})\s+\1(?![А-Яа-яЁё])/gi,
    perTextNode: true,
    why: 'same Cyrillic word (3+ letters) repeated consecutively inside one text node',
  }),
]);

const ZERO_BUDGET = Object.freeze(Object.fromEntries(
  COPY_INTEGRITY_RULES.map((rule) => [rule.id, Object.freeze({ max: 0, allowedWords: Object.freeze([]) })]),
));

const LEGACY_ROUTE_COPY_DEBT = Object.freeze({
  'karty/avraam/route.json': Object.freeze({
    ownerPr: 2445,
    maxByRule: Object.freeze({
      'mixed-cyrillic-latin': ZERO_BUDGET['mixed-cyrillic-latin'],
      'latin-acute-in-cyrillic': Object.freeze({
        max: 22,
        allowedWords: Object.freeze([
          'Аштерóт-Карнáим',
          'Бавéль',
          'Беэ́р-Шéва',
          'Беэ́р-лахáй-рои́',
          'Герáр',
          'Кадéш',
          'Мáри',
          'Мицрáим',
          'Харáн',
          'Хацацóн-Тамáр',
          'Хеврóн',
          'Ховá',
          'Цóар',
          'Шавэ́-Кирьятáим',
          'Шалéм',
          'ва-Аморá',
          'нишбá',
          'эль-Хаммáм',
          'Эль-Парáн',
          'Эн-Мишпáт',
        ]),
      }),
      'cjk-ideograph': Object.freeze({ max: 1, allowedWords: Object.freeze(['河']) }),
      'repeated-cyrillic-word': Object.freeze({ max: 1, allowedWords: Object.freeze(['восток восток']) }),
      // Phase 5: urfa/shechem/hammam/beersheba .dispute use English 'vs' between Russian words (handoff #2445).
      'english-editorial-leak': Object.freeze({ max: 4, allowedWords: Object.freeze(['vs']) }),
    }),
  }),
});

function relPosix(file) {
  return path.relative(ROOT, path.resolve(file)).replace(/\\/g, '/');
}

function containingWord(text, start, end) {
  let left = start;
  let right = end;
  const isWordChar = (ch) => ch !== undefined && new RegExp(`^[${WORD_CHAR_CLASS}]$`).test(ch);
  while (left > 0 && isWordChar(text[left - 1])) left--;
  while (right < text.length && isWordChar(text[right])) right++;
  const slice = text.slice(left, right);
  return slice || text.slice(start, end);
}

/**
 * Scan one authored string (plain text or inline HTML).
 * Returns [{ rule, match, word }].
 */
function scanString(value) {
  if (typeof value !== 'string' || !value) return [];
  const findings = [];
  for (const rule of COPY_INTEGRITY_RULES) {
    let source = rule.stripExplicitCjk ? value.replace(EXPLICIT_CJK_SPAN_RE, ' ') : value;
    const segments = rule.perTextNode ? source.split(/<[^>]+>/) : [source];
    for (const segment of segments) {
      if (!segment) continue;
      const re = new RegExp(rule.pattern.source, rule.pattern.flags);
      let m;
      while ((m = re.exec(segment)) !== null) {
        const raw = m[0];
        const word = rule.id === 'repeated-cyrillic-word' || rule.rawPhrase
          ? raw.replace(/\s+/g, ' ').trim().toLowerCase()
          : rule.id === 'cjk-ideograph'
            ? raw
            : containingWord(segment, m.index, m.index + raw.length);
        findings.push({ rule: rule.id, match: raw, word, why: rule.why });
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    }
  }
  return findings;
}

/**
 * Walk every string value of a parsed route.json.
 * Returns [{ path, rule, match, word, why }].
 */
function scanRouteValue(route, basePath = '$') {
  const out = [];
  const seen = new Set();
  function walk(node, p) {
    if (typeof node === 'string') {
      for (const f of scanString(node)) out.push({ path: p, ...f });
      return;
    }
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach((item, idx) => walk(item, `${p}[${idx}]`));
    } else {
      for (const [k, v] of Object.entries(node)) walk(v, `${p}.${k}`);
    }
  }
  walk(route, basePath);
  return out;
}

function budgetFor(relFile, debt = LEGACY_ROUTE_COPY_DEBT) {
  const entry = debt[relFile];
  if (!entry) return { ownerPr: null, maxByRule: ZERO_BUDGET };
  return { ownerPr: entry.ownerPr, maxByRule: { ...ZERO_BUDGET, ...entry.maxByRule } };
}

/**
 * Evaluate findings of one file against its budget.
 * Fails on ANY count above max OR any lexeme outside allowedWords (anti-substitution).
 * Emits a non-fatal warning when debt shrinks so the ratchet can be tightened after #2445 merges.
 */
function evaluateFindings(relFile, findings, debt = LEGACY_ROUTE_COPY_DEBT) {
  const { ownerPr, maxByRule } = budgetFor(relFile, debt);
  const errors = [];
  const warnings = [];
  const byRule = new Map(COPY_INTEGRITY_RULES.map((r) => [r.id, []]));
  for (const f of findings) {
    if (!byRule.has(f.rule)) byRule.set(f.rule, []);
    byRule.get(f.rule).push(f);
  }
  for (const rule of COPY_INTEGRITY_RULES) {
    const list = byRule.get(rule.id) || [];
    const limit = maxByRule[rule.id] || { max: 0, allowedWords: [] };
    const allowed = new Set(limit.allowedWords);
    const novel = list.filter((f) => !allowed.has(f.word));
    if (list.length > limit.max) {
      errors.push(
        `${relFile}: ${rule.id} count ${list.length} exceeds budget ${limit.max}` +
        (ownerPr ? ` (legacy PR #${ownerPr})` : '') +
        ` — ${rule.why}; first at ${list[limit.max]?.path ?? list[0]?.path} «${list[limit.max]?.word ?? list[0]?.word}»`,
      );
    } else if (list.length < limit.max) {
      warnings.push(
        `${relFile}: ${rule.id} debt reduced ${limit.max} → ${list.length}` +
        (ownerPr ? ` (tighten/remove LEGACY_ROUTE_COPY_DEBT once PR #${ownerPr} lands)` : ''),
      );
    }
    if (novel.length) {
      const sample = novel[0];
      errors.push(
        `${relFile}: ${rule.id} novel lexeme «${sample.word}» at ${sample.path} is outside allowed debt` +
        ` — ${rule.why}`,
      );
    }
  }
  return { errors, warnings, counts: Object.fromEntries([...byRule].map(([k, v]) => [k, v.length])) };
}

function checkRouteFiles(files, { root = ROOT, debt = LEGACY_ROUTE_COPY_DEBT } = {}) {
  const errors = [];
  const warnings = [];
  let totalFindings = 0;
  for (const file of [...files].sort()) {
    const abs = path.resolve(root, file);
    const relFile = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const findings = scanRouteValue(route);
    totalFindings += findings.length;
    const res = evaluateFindings(relFile, findings, debt);
    errors.push(...res.errors);
    warnings.push(...res.warnings);
  }
  return { ok: errors.length === 0, errors, warnings, totalFindings, files: files.length };
}

module.exports = {
  ROOT,
  COPY_INTEGRITY_RULES,
  LEGACY_ROUTE_COPY_DEBT,
  ZERO_BUDGET,
  relPosix,
  scanString,
  scanRouteValue,
  evaluateFindings,
  checkRouteFiles,
};
