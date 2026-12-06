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

// Complete 66-book canonical inventory + 1/2 Maccabees (A08 KANON Phase 4, KANON-SYS-06).
// Phase 2–3 listed only the ~22 full genitive labels seen in <div class="verse"><span>…</span>;
// ~44 standard short abbreviations used in prose (Евр, Флп, 1Фес, Ис, Иона, Рим, 1Кор, Иак…) were
// missing and silently skipped by the inline scanner. Every canonical USFM must exist in RUSSYN.
const USFM_BOOK_NAMES = Object.freeze({
  GEN: ['бытие', 'быт'],
  EXO: ['исход', 'исх'],
  LEV: ['левит', 'лев'],
  NUM: ['числа', 'числ', 'чис'],
  DEU: ['второзаконие', 'втор'],
  JOS: ['иисус навин', 'иисуса навина', 'ис нав', 'иис нав', 'нав'],
  JDG: ['судей', 'судьи', 'суд'],
  RUT: ['руфь', 'руф'],
  '1SA': ['1царств', '1царства', '1цар'],
  '2SA': ['2царств', '2царства', '2цар'],
  '1KI': ['3царств', '3царства', '3цар'],
  '2KI': ['4царств', '4царства', '4цар'],
  '1CH': ['1паралипоменон', '1пар'],
  '2CH': ['2паралипоменон', '2пар'],
  EZR: ['ездра', 'ездры', 'ездр', 'езд'],
  NEH: ['неемия', 'неемии', 'неем'],
  EST: ['есфирь', 'есф'],
  JOB: ['иов', 'иова'],
  PSA: ['псалом', 'псалмы', 'псалтирь', 'пс'],
  PRO: ['притчи', 'притча', 'притч'],
  ECC: ['екклезиаст', 'екклезиаста', 'еккл'],
  SNG: ['песнь песней', 'песни песней', 'песн'],
  ISA: ['исаия', 'исаии', 'исайя', 'исайи', 'исайю', 'исаию', 'ис'],
  JER: ['иеремия', 'иеремии', 'иер'],
  LAM: ['плач иеремии', 'плач'],
  EZK: ['иезекииль', 'иезекииля', 'иез'],
  DAN: ['даниил', 'даниила', 'дан'],
  HOS: ['осия', 'осии', 'ос'],
  JOL: ['иоиль', 'иоиля', 'иоил'],
  AMO: ['амос', 'амоса', 'ам'],
  OBA: ['авдий', 'авдия', 'авд'],
  JON: ['иона', 'ионы', 'ион'],
  MIC: ['михей', 'михея', 'мих'],
  NAM: ['наум', 'наума'],
  HAB: ['аввакум', 'аввакума', 'авв'],
  ZEP: ['софония', 'софонии', 'соф'],
  HAG: ['аггей', 'аггея', 'агг'],
  ZEC: ['захария', 'захарии', 'зах'],
  MAL: ['малахия', 'малахии', 'мал'],
  MAT: ['матфея', 'матфей', 'мф'],
  MRK: ['марка', 'марк', 'мк'],
  LUK: ['луки', 'лука', 'лк'],
  JHN: ['иоанна', 'иоанн', 'ин'],
  ACT: ['деяния', 'деян'],
  ROM: ['римлянам', 'рим'],
  '1CO': ['1коринфянам', '1кор'],
  '2CO': ['2коринфянам', '2кор'],
  GAL: ['галатам', 'гал'],
  EPH: ['ефесянам', 'еф'],
  PHP: ['филиппийцам', 'флп', 'фил'],
  COL: ['колоссянам', 'кол'],
  '1TH': ['1фессалоникийцам', '1фес', '1сол'],
  '2TH': ['2фессалоникийцам', '2фес', '2сол'],
  '1TI': ['1тимофею', '1тим'],
  '2TI': ['2тимофею', '2тим'],
  TIT: ['титу', 'тит'],
  PHM: ['филимону', 'флм'],
  HEB: ['евреям', 'евр'],
  JAS: ['иакова', 'иаков', 'иак'],
  '1PE': ['1петра', '1петр', '1пет'],
  '2PE': ['2петра', '2петр', '2пет'],
  '1JN': ['1иоанна', '1ин'],
  '2JN': ['2иоанна', '2ин'],
  '3JN': ['3иоанна', '3ин'],
  JUD: ['иуды', 'иуда', 'иуд'],
  REV: ['откровение', 'откр', 'отк', 'апокалипсис'],
  '1MACC': ['1маккавейская', '1макк', '1мак'],
  '2MACC': ['2маккавейская', '2макк', '2мак'],
});

const BOOK_ALIASES = Object.freeze(Object.fromEntries(
  Object.entries(USFM_BOOK_NAMES).flatMap(([usfm, names]) =>
    names.map((name) => [name, usfm.endsWith('MACC') ? Object.freeze({ deuterocanonical: usfm }) : usfm]),
  ),
));

// Pinned Russian Synodal text (non-canonical for RUSSYN; sourced from Synodal 1 Maccabees,
// txt.drevle.ru/bible/1makkavei & only.bible rst78). Every word is checked with the same
// ordered token-sequence rule as canonical RUSSYN. Any deuterocanonical verse outside this
// pinned witness fails closed with `unverified-deuterocanonical` (never silently skipped).
const DEUTEROCANONICAL_SYNODAL_WITNESS = Object.freeze({
  '1MACC': Object.freeze({
    '2:26': 'И возревновал он по законе, как это сделал Финеес с Замврием, сыном Салома.',
    '2:27': 'И воскликнул Маттафия в городе громким голосом: всякий, кто ревнует по законе и стоит в завете, да идет вслед за мною!',
    '3:23': 'Перестав говорить, он внезапно бросился на них, и поражен был Сирон и войско его перед ним.',
    '3:24': 'И они преследовали его по спуску Вефорона до самой равнины; и пало из них до восьмисот мужей, прочие же убежали в землю Филистимскую.',
    '4:16': 'И возвратился Иуда и войско его от преследования их',
    '4:17': 'и сказал народу: не бросайтесь на добычу, ибо война еще предстоит нам;',
  }),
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

// Inline «…» (Book ch:v) quotations outside <div class="verse"> (Phases 3–4).
// Only quotations of >= 3 words are treated as verbatim claims (1–2-word labels/toponyms are prose).
// Locked avraam (#2445) carries exactly 14 pre-existing inline defects once all 66 book aliases,
// prefix refs, lex.note, ctx and campaign surfaces are scanned (Phase 3 saw only 3 due to KANON-SYS-06).
// Every locus is fingerprinted: any new defect OR substitution at equal count fails.
const LEGACY_INLINE_QUOTE_DEBT = Object.freeze({
  'karty/avraam/route.json': Object.freeze({
    max: 14,
    ownerPr: 2445,
    allow: Object.freeze([
      'places.bethel.lex.note|GEN:12:8',
      'places.bethel.lex.note|GEN:13:3-4',
      'places.dan.he_deep|GEN:30:6',
      'places.salem.arch|1KI:8:6-21',
      'places.salem.he_deep|PSA:76:3',
      'places.sodom.arch|ZEP:2:9',
      'places.sodom.lex.note|HOS:11:8',
      'places.zoar.he_deep|GEN:19:20',
      'places.zoar.lex.note|GEN:19:20-22',
      'places.kadesh.arch|GEN:20:1',
      'places.lahairoi.lex.note|GEN:16:13-14',
      'ctx.5.d|GEN:19:30',
      'ctx.6.d|JOS:11:10',
      'campaign.places[4].lex.note|GEN:14:6',
    ]),
  }),
});

const INLINE_QUOTE_MIN_WORDS = 3;
// Single source of truth: derive book alternation from BOOK_ALIASES so regex cannot drift from parser.
const INLINE_BOOK_STEMS = Object.freeze([...new Set(
  Object.keys(BOOK_ALIASES).map((a) => a.replace(/^\d/, '').split(' ')[0]),
)].sort((a, b) => b.length - a.length));
const INLINE_BOOK_GROUP = '(?:' + INLINE_BOOK_STEMS.map((w) => w[0].toUpperCase() + w.slice(1)).join('|') + ')';
const INLINE_REF_BODY = '\\d?\\s*' + INLINE_BOOK_GROUP + '[А-Яа-яЁё]*(?:\\s+[А-Яа-яЁё]+)?\\s+\\d+:[\\d,\\s\\-–]+';
const INLINE_QUOTE_RE = new RegExp('«([^»]+)»\\s*[—–-]?\\s*\\((' + INLINE_REF_BODY + ')\\)', 'g');
const INLINE_PREFIX_RE = new RegExp('(^|[\\s>;])(?:<b>)?(' + INLINE_REF_BODY + ')\\s*[:—–-]\\s*(?:</b>\\s*)?«([^»]+)»', 'g');
// Generic «…» (Something 12:3) detector: unknown book abbreviations must FAIL CLOSED, never skip.
const INLINE_ANY_REF_RE = /«([^»]+)»\s*[—–-]?\s*\((\d?\s*[А-Яа-яЁё]+(?:\s+[А-Яа-яЁё]+)?\s+\d+:[\d,\s\-–]+)\)/g;
const VERSE_BLOCK_RE = /<div class="verse">[\s\S]*?<\/div>/gi;

function normalizeRef(ref) {
  return String(ref).replace(/\s+/g, ' ').trim();
}

function parseVerseRef(refText) {
  const ref = normalizeRef(refText);
  const m = ref.match(/^(\d?\s?[А-Яа-яЁё]+(?:\s+[А-Яа-яЁё]+)?)\s+(\d+):([\d,\s\-–]+)$/u);
  if (!m) return { ok: false, code: 'unparsed-ref', ref };
  const bookKey = m[1].replace(/^(\d)\s+/, '$1').replace(/\s+/g, ' ').toLowerCase();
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
    // NUM chapter 13 places printed Synodal 12:16 as JSON 13:1 (MT versification): JSON 13:33 == printed Synodal 13:32.
    const shift = parsed.usfm === 'JOS' && parsed.chapter === 6 ? 1
      : parsed.usfm === 'NUM' && parsed.chapter === 13 ? -1
      : 0;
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

function getDeuterocanonicalVerses(parsed) {
  const book = DEUTEROCANONICAL_SYNODAL_WITNESS[parsed.deuterocanonical];
  const texts = [];
  const missing = [];
  for (const v of parsed.verses || []) {
    const key = `${parsed.chapter}:${v}`;
    const text = book && book[key];
    if (typeof text !== 'string') missing.push(`${parsed.deuterocanonical} ${key}`);
    else texts.push(text);
  }
  if (missing.length) {
    return {
      ok: false,
      code: 'unverified-deuterocanonical',
      missing,
      message: `no pinned Synodal witness for ${missing.join(', ')} — deuterocanonical quotes are fail-closed (not skipped)`,
    };
  }
  return { ok: true, text: texts.join(' ') };
}

function checkVerseQuote(quoteHtml, refText, corpus) {
  const parsed = parseVerseRef(refText);
  if (!parsed.ok) return { ok: false, code: parsed.code, ref: parsed.ref, message: `cannot parse reference «${refText}» (${parsed.code})` };
  const isDeut = Boolean(parsed.deuterocanonical);
  const cv = isDeut ? getDeuterocanonicalVerses(parsed) : getCorpusVerses(parsed, corpus);
  if (!cv.ok) {
    return {
      ok: false,
      code: cv.code,
      ref: parsed.ref,
      deuterocanonical: isDeut,
      message: cv.message || `corpus missing ${cv.missing.join(', ')}`,
    };
  }

  let quote = stripTags(quoteHtml).replace(/\s+/g, ' ').trim();
  if (quote.startsWith('«')) quote = quote.slice(1);
  if (/»\.?$/.test(quote)) quote = quote.replace(/»\.?$/, '');
  if (!/[«»]/.test(quoteHtml) && !/[«»]/.test(String(quoteHtml))) {
    // A verse block with a Scripture ref must actually mark the quotation.
    return { ok: false, code: 'unquoted-verse', ref: parsed.ref, deuterocanonical: isDeut, message: 'verse block lacks «…» quotation marks' };
  }

  const rawFragments = quote.split(/…|\.\.\./);
  const fragments = rawFragments.map((f) => ({ raw: f.trim(), tokens: tokenizeWords(f) })).filter((f) => f.tokens.length > 0);
  if (!fragments.length) return { ok: false, code: 'empty-quote', ref: parsed.ref, deuterocanonical: isDeut, message: 'empty quotation' };

  const corpusTokens = tokenizeWords(cv.text);
  const sourceName = isDeut ? 'pinned Synodal deuterocanonical witness' : 'RUSSYN';
  let cursor = 0;
  for (const frag of fragments) {
    const at = findTokenSequence(corpusTokens, frag.tokens, cursor);
    if (at < 0) {
      const retry = findTokenSequence(corpusTokens, frag.tokens, 0);
      return {
        ok: false,
        code: retry >= 0 ? 'fragment-order' : 'word-mismatch',
        ref: parsed.ref,
        deuterocanonical: isDeut,
        fragment: frag.raw,
        message: retry >= 0
          ? `fragment «${frag.raw}» appears out of order in ${parsed.ref}`
          : `fragment «${frag.raw}» is not verbatim ${parsed.ref} in ${sourceName}`,
      };
    }
    cursor = at + frag.tokens.length;
  }
  return { ok: true, ref: parsed.ref, usfm: isDeut ? parsed.deuterocanonical : parsed.usfm, deuterocanonical: isDeut };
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
      if (res.deuterocanonical || res.usfm === '1MACC' || res.usfm === '2MACC') deuterocanonical++;
      else checked++;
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

function canonicalLocus(parsed) {
  const book = parsed.deuterocanonical || parsed.usfm;
  return `${book}:${parsed.chapter}:${parsed.verses[0]}${parsed.verses.length > 1 ? `-${parsed.verses[parsed.verses.length - 1]}` : ''}`;
}

const INLINE_SKIP_KEYS = new Set([
  'publication', 'capabilities', 'photos', 'verified_waypoints', 'overlays', 'leader', 'labelAnchor',
  'id', 'placeId', 'x', 'y', 'w', 'h', 'dx', 'dy', 'src', 'thumb', 'credit', 'alt', 'archetype', 'signature',
]);

function collectInlineSurfaces(node, path, out) {
  if (typeof node === 'string') {
    if (node.includes('«')) out.push([path || 'route', node]);
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((v, i) => collectInlineSurfaces(v, `${path}[${i}]`, out));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (INLINE_SKIP_KEYS.has(k)) continue;
      collectInlineSurfaces(v, path ? `${path}.${k}` : k, out);
    }
  }
}

function scanRouteInlineVerseQuotes(route, corpus) {
  const findings = [];
  let checked = 0;
  const surfaces = [];
  collectInlineSurfaces(route, '', surfaces);
  for (const [rawWhere, rawText] of surfaces) {
    // <div class="verse"> blocks are checked by scanRouteVerseQuotes.
    const text = rawText.replace(VERSE_BLOCK_RE, ' ');
    const where = rawWhere
      .replace(/^places\[(\d+)\]/, (_, idx) => {
        const p = (route.places || [])[Number(idx)];
        return `places.${(p && p.id) || idx}`;
      })
      .replace(/^ctx\[(\d+)\]/, (_, idx) => {
        const c = (route.ctx || [])[Number(idx)];
        return `ctx.${(c && c.id) || idx}`;
      });
    const seenSpans = [];
    const candidates = [];
    for (const m of text.matchAll(INLINE_QUOTE_RE)) {
      candidates.push({ quote: m[1], ref: normalizeRef(m[2]), start: m.index, end: m.index + m[0].length });
    }
    for (const m of text.matchAll(INLINE_PREFIX_RE)) {
      const quoteStart = m.index + m[0].lastIndexOf('«');
      const overlap = candidates.some((c) => quoteStart >= c.start && quoteStart < c.end);
      if (!overlap) candidates.push({ quote: m[3], ref: normalizeRef(m[2]), start: quoteStart, end: m.index + m[0].length });
    }
    for (const c of candidates) seenSpans.push([c.start, c.end]);
    // Fail-closed unknown-book check on any «…» (Word 1:2) outside already-handled spans.
    for (const m of text.matchAll(INLINE_ANY_REF_RE)) {
      if (seenSpans.some(([a, b]) => m.index >= a && m.index < b)) continue;
      if (tokenizeWords(m[1]).length < INLINE_QUOTE_MIN_WORDS) continue;
      const ref = normalizeRef(m[2]);
      const parsed = parseVerseRef(ref);
      checked++;
      findings.push({
        baseKey: `${where}|UNRESOLVED:${ref}`,
        where,
        ref,
        code: parsed.code || 'unparsed-ref',
        message: `inline ${where} [${ref}]: unresolved book reference (${parsed.code || 'unparsed-ref'}) — fail-closed`,
      });
    }
    for (const c of candidates) {
      if (tokenizeWords(c.quote).length < INLINE_QUOTE_MIN_WORDS) continue;
      checked++;
      const res = checkVerseQuote(`«${c.quote}»`, c.ref, corpus);
      if (!res.ok) {
        const parsed = parseVerseRef(c.ref);
        const locus = parsed.ok ? canonicalLocus(parsed) : `UNRESOLVED:${c.ref}`;
        findings.push({
          baseKey: `${where}|${locus}`,
          where,
          ref: c.ref,
          code: res.code,
          message: `inline ${where} [${c.ref}]: ${res.message}`,
        });
      }
    }
  }
  return { findings, checked };
}

function evaluateInlineFindings(rel, findings) {
  const errors = [];
  const debt = LEGACY_INLINE_QUOTE_DEBT[rel];
  if (!debt) {
    for (const f of findings) errors.push(`${rel}: ${f.message}`);
    return { errors };
  }
  if (findings.length > debt.max) {
    errors.push(`${rel}: inline verse-quote debt ${findings.length} exceeds budget ${debt.max} (PR #${debt.ownerPr})`);
  }
  const allow = new Set(debt.allow);
  for (const f of findings) {
    if (!allow.has(f.baseKey)) {
      errors.push(`${rel}: novel inline verse-quote defect «${f.baseKey}» (${f.code}) — anti-substitution guard: ${f.message}`);
    }
  }
  return { errors };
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
  let inlineChecked = 0;
  let inlineFindings = 0;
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

    const inline = scanRouteInlineVerseQuotes(route, corpus);
    inlineChecked += inline.checked;
    inlineFindings += inline.findings.length;
    errors.push(...evaluateInlineFindings(rel, inline.findings).errors);
  }
  return {
    ok: errors.length === 0,
    files: routeFiles.length,
    checked,
    deuterocanonical,
    proseWithoutRef,
    totalFindings,
    inlineChecked,
    inlineFindings,
    errors,
    warnings,
  };
}

module.exports = {
  ROOT,
  CORPUS_REL,
  USFM_BOOK_NAMES,
  BOOK_ALIASES,
  DEUTEROCANONICAL_SYNODAL_WITNESS,
  LEGACY_VERSE_QUOTE_DEBT,
  LEGACY_INLINE_QUOTE_DEBT,
  normalizeRef,
  parseVerseRef,
  loadCorpus,
  getCorpusVerses,
  getDeuterocanonicalVerses,
  tokenizeWords,
  findTokenSequence,
  checkVerseQuote,
  scanRouteVerseQuotes,
  evaluateVerseFindings,
  canonicalLocus,
  scanRouteInlineVerseQuotes,
  evaluateInlineFindings,
  checkRouteVerseFiles,
};
