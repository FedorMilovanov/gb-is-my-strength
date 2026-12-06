/*
 * map-verse-quotes.js — Level-0 verbatim Scripture quotation guard for karty/<slug>/route.json.
 *
 * Root cause addressed (A08 KANON, Phase 2): blocks `<div class="verse">«…»<span>REF</span></div>`
 * presented editorial paraphrases — and even substituted words/proper names — inside direct
 * quotation marks as if they were the Synodal text:
 *   Быт 49:10 «придёт» instead of «приидет»;
 *   3Цар 9:15 «о налоге… и Асор» instead of «о подати… Гацор»;
 *   Исх 15:23 «Марра» instead of «Мерра»; Втор 34:10 «лицом к лицу» instead of «лицем к лицу»;
 *   Суд 5:21 «поток древний» instead of «поток Кедумим»;
 *   Нав 5:6 an MT-based «сорок лет» paraphrase where the Synodal (LXX) reads «сорок два года».
 * Neither validate-map-routes.js nor map-copy-integrity.js compared quote words with the corpus.
 *
 * Comparison rule: case, ё/е and punctuation/dashes are normalized (standard Russian quotation
 * freedom when starting mid-verse or using ё), but EVERY word token and its order must match
 * data/bible/public-domain-russyn.json verbatim. Ellipses («…» or «...») split a quote into
 * ordered contiguous whole-word fragments.
 *
 * Scope of legacy budget: ONLY karty/avraam/route.json (exclusively owned by open PR #2445),
 * capped at 11 findings AND pinned to the exact 11 place|ref keys (anti-substitution). Every
 * other governed route has a ZERO budget.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const CORPUS_REL = 'data/bible/public-domain-russyn.json';

// Complete book-label inventory across all 11 governed routes (uppercase/lowercase insensitive).
const BOOK_ALIASES = Object.freeze({
  'бытие': 'GEN', 'быт': 'GEN',
  'исход': 'EXO', 'исх': 'EXO',
  'левит': 'LEV', 'лев': 'LEV',
  'числа': 'NUM', 'числ': 'NUM',
  'второзаконие': 'DEU', 'втор': 'DEU',
  'иисус навин': 'JOS', 'нав': 'JOS',
  'судей': 'JDG', 'суд': 'JDG',
  'руфь': 'RUT', 'руф': 'RUT',
  '1царств': '1SA', '1цар': '1SA',
  '2царств': '2SA', '2цар': '2SA',
  '3царств': '1KI', '3цар': '1KI',
  '4царств': '2KI', '4цар': '2KI',
  '1паралипоменон': '1CH', '1пар': '1CH',
  '2паралипоменон': '2CH', '2пар': '2CH',
  'псалом': 'PSA', 'пс': 'PSA',
  'иеремия': 'JER', 'иер': 'JER',
  'иезекииль': 'EZK', 'иез': 'EZK',
  'даниил': 'DAN', 'дан': 'DAN',
  'матфея': 'MAT', 'мф': 'MAT',
  'марка': 'MRK', 'мк': 'MRK',
  'луки': 'LUK', 'лк': 'LUK',
  'иоанна': 'JHN', 'ин': 'JHN',
  'деяния': 'ACT', 'деян': 'ACT',
  'откровение': 'REV', 'откр': 'REV',
  // Deuterocanonical books are absent from the 66-book public-domain RUSSYN corpus.
  // They are counted explicitly (never silently ignored) and left to separate LXX verification.
  '1маккавейская': { deuterocanonical: '1MACC' },
  '2маккавейская': { deuterocanonical: '2MACC' },
});

// karty/avraam/route.json is locked by PR #2445. Keys are `${placeId}|${normalizedRef}`.
const LEGACY_VERSE_QUOTE_DEBT = Object.freeze({
  'karty/avraam/route.json': Object.freeze({
    max: 11,
    ownerPr: 2445,
    allow: Object.freeze([
      'ur|БЫТИЕ 11:31',
      'harran|БЫТИЕ 12:1,4',
      'damascus|БЫТИЕ 15:2',
      'shechem|БЫТИЕ 12:6–7',
      'egypt|БЫТИЕ 13:1–2',
      'hebron|БЫТИЕ 18:1',
      'hebron|БЫТИЕ 23:17–18',
      'salem|БЫТИЕ 22:2',
      'zoar|БЫТИЕ 19:22',
      'beersheba|БЫТИЕ 21:31,33',
      'kadesh|БЫТИЕ 16:13–14',
    ]),
  }),
});

function normalizeRef(ref) {
  return String(ref).replace(/\s+/g, ' ').trim();
}

function parseVerseRef(refText) {
  const ref = normalizeRef(refText);
  const m = ref.match(/^(\d?\s?[А-Яа-яЁё]+(?:\s+[А-Яа-яЁё]+)?)\s+(\d+):([\d,\s\-–]+)$/u);
  if (!m) return { ok: false, code: 'unparsed-ref', ref };
  const bookKey = m[1].replace(/\s+/g, ' ').toLowerCase();
  const entry = BOOK_ALIASES[bookKey];
  if (!entry) return { ok: false, code: 'unknown-book', ref, book: m[1] };
  const chapter = Number(m[2]);
  const verses = [];
  for (const part of m[3].split(',')) {
    const vm = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!vm) return { ok: false, code: 'unparsed-verses', ref };
    const from = Number(vm[1]);
    const to = vm[2] ? Number(vm[2]) : from;
    if (from < 1 || to < from || to - from > 200) return { ok: false, code: 'bad-verse-range', ref };
    for (let v = from; v <= to; v++) verses.push(v);
  }
  if (typeof entry === 'object' && entry.deuterocanonical) {
    return { ok: true, deuterocanonical: entry.deuterocanonical, ref, chapter, verses };
  }
  return { ok: true, usfm: entry, ref, chapter, verses };
}

function loadCorpus(root = ROOT) {
  const books = JSON.parse(fs.readFileSync(path.join(root, CORPUS_REL), 'utf8')).books;
  if (!books || typeof books !== 'object') throw new Error(`${CORPUS_REL}: missing .books`);
  return books;
}

function getCorpusVerses(parsed, corpus) {
  const book = corpus[parsed.usfm];
  if (!book) return { ok: false, code: 'missing-book', missing: [parsed.usfm] };
  const texts = [];
  const missing = [];
  for (const v of parsed.verses) {
    // public-domain-russyn.json JOS chapter 6 is shifted by -1: JSON 6:19 == printed Synodal 6:20.
    const shift = parsed.usfm === 'JOS' && parsed.chapter === 6 ? 1 : 0;
    const key = `${parsed.chapter}:${v - shift}`;
    const text = book[key];
    if (typeof text !== 'string') missing.push(key);
    else texts.push(text);
  }
  if (missing.length) return { ok: false, code: 'missing-verse', missing };
  return { ok: true, text: texts.join(' ') };
}

function tokenizeWords(text) {
  return String(text)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-яa-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function findTokenSequence(haystack, needle, fromIndex) {
  if (!needle.length || needle.length > haystack.length) return -1;
  outer: for (let i = Math.max(0, fromIndex); i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function stripTags(html) {
  return String(html).replace(/<[^>]+>/g, ' ');
}

function checkVerseQuote(quoteHtml, refText, corpus) {
  const parsed = parseVerseRef(refText);
  if (!parsed.ok) return { ok: false, code: parsed.code, ref: parsed.ref, message: `cannot parse reference «${refText}» (${parsed.code})` };
  if (parsed.deuterocanonical) {
    return { ok: true, skipped: 'deuterocanonical', usfm: parsed.deuterocanonical, ref: parsed.ref };
  }
  const cv = getCorpusVerses(parsed, corpus);
  if (!cv.ok) return { ok: false, code: cv.code, ref: parsed.ref, message: `corpus missing ${cv.missing.join(', ')}` };

  let quote = stripTags(quoteHtml).replace(/\s+/g, ' ').trim();
  if (quote.startsWith('«')) quote = quote.slice(1);
  if (/»\.?$/.test(quote)) quote = quote.replace(/»\.?$/, '');
  if (!/[«»]/.test(quoteHtml) && !/[«»]/.test(String(quoteHtml))) {
    // A verse block with a canonical ref must actually mark the quotation.
    return { ok: false, code: 'unquoted-verse', ref: parsed.ref, message: 'verse block lacks «…» quotation marks' };
  }

  const rawFragments = quote.split(/…|\.\.\./);
  const fragments = rawFragments.map((f) => ({ raw: f.trim(), tokens: tokenizeWords(f) })).filter((f) => f.tokens.length > 0);
  if (!fragments.length) return { ok: false, code: 'empty-quote', ref: parsed.ref, message: 'empty quotation' };

  const corpusTokens = tokenizeWords(cv.text);
  let cursor = 0;
  for (const frag of fragments) {
    const at = findTokenSequence(corpusTokens, frag.tokens, cursor);
    if (at < 0) {
      const retry = findTokenSequence(corpusTokens, frag.tokens, 0);
      return {
        ok: false,
        code: retry >= 0 ? 'fragment-order' : 'word-mismatch',
        ref: parsed.ref,
        fragment: frag.raw,
        message: retry >= 0
          ? `fragment «${frag.raw}» appears out of order in ${parsed.ref}`
          : `fragment «${frag.raw}» is not verbatim ${parsed.ref} in RUSSYN`,
      };
    }
    cursor = at + frag.tokens.length;
  }
  return { ok: true, ref: parsed.ref, usfm: parsed.usfm };
}

function scanRouteVerseQuotes(route, corpus) {
  const findings = [];
  let checked = 0;
  let deuterocanonical = 0;
  let proseWithoutRef = 0;
  for (const place of route.places || []) {
    const bible = String(place.bible || '');
    const blocks = bible.split(/<div class="verse">/).slice(1);
    blocks.forEach((chunk, idx) => {
      const end = chunk.indexOf('</div>');
      const seg = end >= 0 ? chunk.slice(0, end) : chunk;
      const spanM = seg.match(/<span>([\s\S]*?)<\/span>/);
      if (!spanM) { proseWithoutRef++; return; }
      const ref = normalizeRef(spanM[1]);
      const quoteHtml = seg.replace(/<span>[\s\S]*?<\/span>/, '');
      const res = checkVerseQuote(quoteHtml, ref, corpus);
      if (res.skipped === 'deuterocanonical') { deuterocanonical++; return; }
      checked++;
      if (!res.ok) {
        findings.push({
          key: `${place.id}|${ref}#${idx}`,
          baseKey: `${place.id}|${ref}`,
          placeId: place.id,
          blockIndex: idx,
          ref,
          code: res.code,
          message: `${place.id} [${ref}]: ${res.message}`,
        });
      }
    });
  }
  return { findings, checked, deuterocanonical, proseWithoutRef };
}

function evaluateVerseFindings(rel, findings) {
  const errors = [];
  const warnings = [];
  const debt = LEGACY_VERSE_QUOTE_DEBT[rel];
  if (!debt) {
    for (const f of findings) errors.push(`${rel}: ${f.message}`);
    return { ok: errors.length === 0, errors, warnings };
  }
  if (findings.length > debt.max) {
    errors.push(`${rel}: verse-quote debt ${findings.length} exceeds budget ${debt.max} (PR #${debt.ownerPr})`);
  }
  const allow = new Set(debt.allow);
  const seen = new Set();
  for (const f of findings) {
    if (!allow.has(f.baseKey)) {
      errors.push(`${rel}: novel verse-quote defect «${f.baseKey}» (${f.code}) — anti-substitution guard: ${f.message}`);
    }
    seen.add(f.baseKey);
  }
  if (findings.length < debt.max || seen.size < allow.size) {
    warnings.push(`${rel}: verse-quote debt ${findings.length}/${debt.max} (${seen.size}/${allow.size} allowlisted keys) — tighten LEGACY_VERSE_QUOTE_DEBT after PR #${debt.ownerPr}`);
  }
  return { ok: errors.length === 0, errors, warnings };
}

function checkRouteVerseFiles(routeFiles, options = {}) {
  const root = options.root || ROOT;
  const corpus = options.corpus || loadCorpus(root);
  const errors = [];
  const warnings = [];
  let checked = 0;
  let deuterocanonical = 0;
  let proseWithoutRef = 0;
  let totalFindings = 0;
  for (const file of routeFiles) {
    const abs = path.isAbsolute(file) ? file : path.join(root, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const scan = scanRouteVerseQuotes(route, corpus);
    checked += scan.checked;
    deuterocanonical += scan.deuterocanonical;
    proseWithoutRef += scan.proseWithoutRef;
    totalFindings += scan.findings.length;
    const ev = evaluateVerseFindings(rel, scan.findings);
    errors.push(...ev.errors);
    warnings.push(...ev.warnings);
  }
  return {
    ok: errors.length === 0,
    files: routeFiles.length,
    checked,
    deuterocanonical,
    proseWithoutRef,
    totalFindings,
    errors,
    warnings,
  };
}

module.exports = {
  ROOT,
  CORPUS_REL,
  BOOK_ALIASES,
  LEGACY_VERSE_QUOTE_DEBT,
  normalizeRef,
  parseVerseRef,
  loadCorpus,
  getCorpusVerses,
  tokenizeWords,
  findTokenSequence,
  checkVerseQuote,
  scanRouteVerseQuotes,
  evaluateVerseFindings,
  checkRouteVerseFiles,
};
