/*
 * map-reference-bounds.js — Level-0 fail-closed chapter/verse bounds guard for prose Scripture
 * references in karty/<slug>/route.json (A08 KANON, Phase 5 / KANON-SYS-09).
 *
 * Root cause addressed: map-verse-quotes.js validates the words of «…» quotations and resolves
 * only verses actually quoted; references in he-refs, lex.refs, stages[].r, timeline, dispute,
 * arch, story and scientific_variants were never checked against chapter/verse bounds. As a result
 * `Деян 19:1-41` survived although Acts 19 has 40 verses in RUSSYN/Synodal.
 *
 * Rules:
 *   RB-1 ref-chapter-out-of-bounds — chapter exceeds book chapter count (canonical RUSSYN / pinned 1–2 Macc).
 *   RB-2 ref-verse-out-of-bounds   — verse exceeds chapter verse count (incl. cross-chapter ranges 18:20–19:29,
 *                                    inherited book after `;` / `,` / `и`, and single-chapter books `Иуд 7` = v.7).
 *   RB-3 ref-unknown-book          — Cyrillic `Book ch:v` token whose book is neither a canonical/Synodal
 *                                    alias nor an explicit external witness — fail closed, never silently skip.
 *
 * Versification notes (printed Russian Synodal vs RUSSYN JSON keys):
 *   - PSA is ALREADY LXX/Synodal numbering in public-domain-russyn.json — NO global Psalm shift.
 *   - JOS ch.6: JSON 6:1..6:26 == printed Synodal 6:2..6:27 (printed max verse = JSON max + 1).
 *   - NUM ch.13: JSON 13:1 == printed 12:16; JSON 13:2..34 == printed 13:1..33 (printed max = JSON max - 1).
 *
 * Scope of legacy budget: ONLY karty/avraam/route.json (locked by PR #2445), exactly one pinned
 * unknown-book token (`places.4.he_deep|Иоан 4:5` — non-Synodal short form of John). RB-1/RB-2 have
 * ZERO budget on all 11 routes, avraam included.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { ROOT, BOOK_ALIASES, loadCorpus } = require('./map-verse-quotes.js');

const SINGLE_CHAPTER_USFM = Object.freeze(new Set(['OBA', 'PHM', '2JN', '3JN', 'JUD']));

// Pinned printed-Synodal chapter counts & verified chapter verse counts (txt.drevle.ru/bible/1makkavei,
// /2makkavei; Azbyka Synodal 1–2 Macc). Only pinned chapters bound verses; unpinned chapters are
// bounded by maxCh and reported as non-fatal warnings so future chapters can be pinned explicitly.
const DEUTEROCANONICAL_CHAPTER_BOUNDS = Object.freeze({
  '1MACC': Object.freeze({
    maxCh: 16,
    verses: Object.freeze({ 1: 64, 2: 70, 3: 60, 4: 61, 5: 68, 6: 63, 7: 50, 9: 73, 12: 53, 13: 53, 16: 24 }),
  }),
  '2MACC': Object.freeze({
    maxCh: 15,
    verses: Object.freeze({ 4: 50, 6: 31, 8: 36, 12: 45, 15: 39 }),
  }),
});

// Non-biblical works cited in `Work ch:v` form; explicitly listed so RB-3 stays fail-closed for typos.
const EXTERNAL_WITNESS_NAMES = Object.freeze([
  'миддот', 'берешит рабба', 'книга юбилеев', 'юбилеи', 'юбилеев', 'коран',
]);
// Stop-words before `ch:v` in inherited references («Быт 16:14 и 20:1», «в 4:5») are NOT book names.
const NON_BOOK_WORDS = Object.freeze(new Set([
  'и', 'или', 'в', 'во', 'на', 'с', 'со', 'по', 'от', 'до', 'у', 'к', 'о', 'об', 'за', 'из', 'не',
  'см', 'ср', 'сравни', 'смотри', 'стих', 'стиха', 'стихе', 'стихи', 'стихов', 'гл', 'глава', 'главы', 'главе', 'текст', 'тексту',
]));

const LEGACY_REF_UNKNOWN_BOOK_DEBT = Object.freeze({
  'karty/avraam/route.json': Object.freeze({
    max: 1,
    ownerPr: 2445,
    allow: Object.freeze(['places.4.he_deep|Иоан 4:5']),
  }),
});

const SKIP_KEYS = Object.freeze(new Set(['src', 'thumb', 'credit', 'x', 'y']));

const ALL_BOOK_ALIASES = Object.freeze(
  [...new Set([...Object.keys(BOOK_ALIASES), ...EXTERNAL_WITNESS_NAMES])].sort((a, b) => b.length - a.length),
);
const BOOK_ALT = ALL_BOOK_ALIASES
  .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'))
  .join('|');
// Sequential reference tokenizer:
//   [Book] ch[:v[–[ch2:]v2][,v[–v]]…]   with optional inherited [Book] when preceded by `;`, `,`, `–` or `и`.
// A comma followed by ch:v starts a new inherited reference, not another verse
// of the previous chapter (e.g. the live «Деян 9:11, 22:3»). The digit check
// also prevents regex backtracking from consuming just the first digit of 22.
const REF_TOKEN_RE = new RegExp(
  `(?:(?<![А-Яа-яЁё0-9])(\\d\\s*)?(${BOOK_ALT})(?![а-яё])\\s+)?` +
  `(\\d+)(?::(\\d+)(?:\\s*[–-]\\s*(?:(\\d+):)?(\\d+))?((?:\\s*,\\s*\\d+(?:\\s*[–-]\\s*\\d+)?(?![0-9:]))*))?(?![0-9])`,
  'gi',
);
const UNKNOWN_BOOK_RE = /(?<![А-Яа-яЁё0-9])((?:\d\s*)?[А-Яа-яЁё]+(?:\s+[А-Яа-яЁё]+)?)\s+(\d+):(\d+)/g;

const CANONICAL_CHAPTER_CACHE = new Map();
function canonicalChapterStats(usfm, corpus) {
  if (CANONICAL_CHAPTER_CACHE.has(usfm)) return CANONICAL_CHAPTER_CACHE.get(usfm);
  const book = corpus[usfm];
  if (!book || typeof book !== 'object') return null;
  let maxCh = 0;
  const maxVerseByCh = new Map();
  for (const key of Object.keys(book)) {
    const [c, v] = key.split(':').map(Number);
    if (!Number.isInteger(c) || !Number.isInteger(v)) continue;
    if (c > maxCh) maxCh = c;
    if (v > (maxVerseByCh.get(c) || 0)) maxVerseByCh.set(c, v);
  }
  // Printed-Synodal boundary adjustments where RUSSYN JSON versification is shifted.
  if (usfm === 'JOS' && maxVerseByCh.has(6)) maxVerseByCh.set(6, maxVerseByCh.get(6) + 1);
  if (usfm === 'NUM' && maxVerseByCh.has(13)) maxVerseByCh.set(13, maxVerseByCh.get(13) - 1);
  const stats = Object.freeze({ maxCh, maxVerseByCh });
  CANONICAL_CHAPTER_CACHE.set(usfm, stats);
  return stats;
}

/**
 * Bounds of one printed-Synodal chapter.
 * Returns { maxCh, maxVerse: number|null, pinned: boolean }.
 */
function chapterVerseBounds(usfm, chapter, corpus) {
  const deut = DEUTEROCANONICAL_CHAPTER_BOUNDS[usfm];
  if (deut) {
    const maxVerse = deut.verses[chapter] ?? null;
    return { maxCh: deut.maxCh, maxVerse, pinned: maxVerse !== null };
  }
  const stats = canonicalChapterStats(usfm, corpus);
  if (!stats) return { maxCh: 0, maxVerse: null, pinned: false };
  const maxVerse = stats.maxVerseByCh.get(chapter) ?? null;
  return { maxCh: stats.maxCh, maxVerse, pinned: maxVerse !== null };
}

function resolveBookName(rawBook) {
  const key = String(rawBook).replace(/^(\d)\s+/, '$1').replace(/\s+/g, ' ').trim().toLowerCase();
  if (EXTERNAL_WITNESS_NAMES.includes(key)) return 'EXTERNAL';
  const entry = BOOK_ALIASES[key];
  if (!entry) return null;
  return typeof entry === 'object' ? entry.deuterocanonical : entry;
}

function displayPath(route, rawPath) {
  return rawPath.replace(/^places\[(\d+)\]/, (_, idx) => {
    const p = (route.places || [])[Number(idx)];
    return `places.${(p && p.id) || idx}`;
  });
}

function scanRouteReferenceBounds(route, corpus) {
  const findings = [];
  const warnings = [];
  let checkedRefs = 0;
  let checkedBooks = 0;
  const add = (code, path, raw, message, extra = {}) => findings.push({ code, path, raw, message, ...extra });

  function checkPoint(usfm, chapter, verse, where, raw) {
    const b = chapterVerseBounds(usfm, chapter, corpus);
    if (!b.maxCh) {
      add('rb0-missing-book-corpus', where, raw, `book ${usfm} absent from corpus — fail closed`);
      return;
    }
    if (chapter < 1 || chapter > b.maxCh) {
      add('rb1-ref-chapter-out-of-bounds', where, raw, `${usfm} chapter ${chapter} out of bounds 1..${b.maxCh}`, { usfm, chapter });
      return;
    }
    if (verse == null) return;
    checkedRefs++;
    if (!b.pinned) {
      warnings.push(`${where}: ${usfm} ${chapter}:${verse} — deuterocanonical chapter verse count not pinned`);
      return;
    }
    if (verse < 1 || verse > b.maxVerse) {
      add('rb2-ref-verse-out-of-bounds', where, raw, `${usfm} ${chapter}:${verse} out of bounds 1..${b.maxVerse}`, { usfm, chapter, verse, maxVerse: b.maxVerse });
    }
  }

  function scanString(rawValue, rawPath) {
    const plain = String(rawValue).replace(/<[^>]+>/g, ' ');
    const where = displayPath(route, rawPath);
    // RB-3: any Cyrillic `Word ch:v` not starting with a known/external alias must fail closed.
    for (const m of plain.matchAll(UNKNOWN_BOOK_RE)) {
      const two = m[1].replace(/^(\d)\s+/, '$1').replace(/\s+/g, ' ').toLowerCase();
      const parts = two.split(' ');
      const one = parts[parts.length - 1];
      const known = resolveBookName(m[1]) || resolveBookName(one) || EXTERNAL_WITNESS_NAMES.includes(two) || EXTERNAL_WITNESS_NAMES.includes(one);
      if (!known && !NON_BOOK_WORDS.has(one)) {
        add('rb3-ref-unknown-book', where, m[0], `unrecognized book «${m[1]}» in «${m[0]}» — fail closed (add USFM_BOOK_NAMES or EXTERNAL_WITNESS_NAMES)`, { baseKey: `${where}|${m[0]}` });
      }
    }

    let curBook = null;
    let lastEnd = -1;
    REF_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = REF_TOKEN_RE.exec(plain)) !== null) {
      const hasBook = Boolean(m[2]);
      if (hasBook) {
        curBook = resolveBookName((m[1] || '') + m[2]);
        lastEnd = m.index + m[0].length;
        if (!curBook || curBook === 'EXTERNAL') continue;
        checkedBooks++;
      } else {
        const gap = plain.slice(lastEnd < 0 ? 0 : lastEnd, m.index).trim();
        const inherit = curBook && curBook !== 'EXTERNAL' && lastEnd >= 0 && /^(?:[;,–—\s)]+|[;,–—\s)]*(?:и|или)[;,–—\s)]*)$/.test(gap);
        lastEnd = m.index + m[0].length;
        if (!inherit) continue;
      }
      if (!curBook || curBook === 'EXTERNAL') continue;
      const ch = Number(m[3]);
      if (!m[4]) {
        if (SINGLE_CHAPTER_USFM.has(curBook)) checkPoint(curBook, 1, ch, where, m[0]);
        else if (hasBook) checkPoint(curBook, ch, null, where, m[0]);
        continue;
      }
      const v1 = Number(m[4]);
      checkPoint(curBook, ch, v1, where, m[0]);
      if (m[5]) {
        // Cross-chapter range ch1:v1–ch2:v2: v2 belongs to ch2, not ch1.
        checkPoint(curBook, Number(m[5]), Number(m[6]), where, m[0]);
      } else if (m[6]) {
        checkPoint(curBook, ch, Number(m[6]), where, m[0]);
      }
      if (m[7]) {
        // In a cross-chapter range `6:8–8:13, 26–40` the comma list continues in ch2 (8), not ch1 (6).
        const listCh = m[5] ? Number(m[5]) : ch;
        for (const seg of m[7].matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?/g)) {
          checkPoint(curBook, listCh, Number(seg[1]), where, m[0]);
          if (seg[2]) checkPoint(curBook, listCh, Number(seg[2]), where, m[0]);
        }
      }
    }
  }

  function walk(node, p) {
    if (typeof node === 'string') { scanString(node, p || 'route'); return; }
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (SKIP_KEYS.has(k)) continue;
      walk(v, p ? `${p}.${k}` : k);
    }
  }
  walk(route, '');
  return { findings, warnings, checkedRefs, checkedBooks };
}

function evaluateReferenceBounds(rel, scan) {
  const errors = [];
  const warnings = [...scan.warnings];
  const unknown = scan.findings.filter((f) => f.code === 'rb3-ref-unknown-book');
  const boundsErrors = scan.findings.filter((f) => f.code !== 'rb3-ref-unknown-book');
  for (const f of boundsErrors) errors.push(`${rel} [${f.code}] ${f.path} «${f.raw}»: ${f.message}`);

  const debt = LEGACY_REF_UNKNOWN_BOOK_DEBT[rel];
  if (!debt) {
    for (const f of unknown) errors.push(`${rel} [${f.code}] ${f.path} «${f.raw}»: ${f.message}`);
  } else {
    if (unknown.length > debt.max) {
      errors.push(`${rel}: unknown-book reference debt ${unknown.length} exceeds budget ${debt.max} (PR #${debt.ownerPr})`);
    }
    const allow = new Set(debt.allow);
    for (const f of unknown) {
      if (!allow.has(f.baseKey)) {
        errors.push(`${rel} [${f.code}] novel unknown-book reference «${f.baseKey}» — anti-substitution guard: ${f.message}`);
      }
    }
    if (unknown.length < debt.max) {
      warnings.push(`${rel}: unknown-book reference debt reduced ${debt.max} → ${unknown.length} (tighten after PR #${debt.ownerPr})`);
    }
  }
  return { errors, warnings };
}

function checkReferenceBoundsFiles(routeFiles, options = {}) {
  const root = options.root || ROOT;
  const corpus = options.corpus || loadCorpus(root);
  const errors = [];
  const warnings = [];
  let checkedRefs = 0;
  let checkedBooks = 0;
  for (const file of routeFiles) {
    const abs = path.isAbsolute(file) ? file : path.join(root, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const scan = scanRouteReferenceBounds(route, corpus);
    checkedRefs += scan.checkedRefs;
    checkedBooks += scan.checkedBooks;
    const res = evaluateReferenceBounds(rel, scan);
    errors.push(...res.errors);
    warnings.push(...res.warnings);
  }
  return { ok: errors.length === 0, files: routeFiles.length, checkedRefs, checkedBooks, totalFindings: errors.length, errors, warnings };
}

module.exports = {
  ROOT,
  SINGLE_CHAPTER_USFM,
  DEUTEROCANONICAL_CHAPTER_BOUNDS,
  EXTERNAL_WITNESS_NAMES,
  LEGACY_REF_UNKNOWN_BOOK_DEBT,
  chapterVerseBounds,
  resolveBookName,
  scanRouteReferenceBounds,
  evaluateReferenceBounds,
  checkReferenceBoundsFiles,
};
