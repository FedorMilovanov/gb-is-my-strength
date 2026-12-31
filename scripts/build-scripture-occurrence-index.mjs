#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_REPOSITORY_ROOT,
  loadBibleCorpus,
  loadBibleRegistry,
  normalizeBookAlias,
  normalizeVerseKey,
  parseBibleReference,
  parseBibleReferenceSpan,
  resolveBibleReference,
} from '../src/lib/bible-reference-core.mjs';
import { createPublicSynodalResolver } from '../src/lib/public-synodal-reference.mjs';

const require = createRequire(import.meta.url);
const { loadRouteRecords } = require('./lib/route-source-contract.js');
const { getKartyHubInventory } = require('../src/lib/karty-hub-inventory.cjs');

export const ROOT = DEFAULT_REPOSITORY_ROOT;
export const OUTPUT_FILE = path.join(ROOT, 'data/scripture-search-index.json');
const MANIFEST_FILE = path.join(ROOT, 'data/search-manifest.json');
const SOURCE_EXTENSIONS = new Set(['.astro', '.mdx', '.html']);
// A source id is a section jump only on a native section or heading. Keep
// unrelated ids (FAQ controls, captions, wrappers, etc.) out of the index.
// The rendered DOM contract separately checks visibility and duplicate ids.
const SECTION_TAG = /^<(?:section|h[1-6])(?=[\s/>])/u;
const SAFE_ANCHOR = /^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9_:.-]{0,127}$/u;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function repoRelative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function normalizeRoute(value) {
  const raw = String(value || '').trim();
  const [withoutHash, hash = ''] = raw.split('#', 2);
  let route = withoutHash || '/';
  if (!route.startsWith('/')) route = `/${route}`;
  if (!path.posix.extname(route) && !route.endsWith('/')) route += '/';
  return { route, anchor: hash && SAFE_ANCHOR.test(hash) ? hash : null };
}

function replaceWithSpaces(value) {
  return String(value || '').replace(/[^\n]/g, ' ');
}

function maskRange(source, start, end) {
  return source.slice(0, start) + replaceWithSpaces(source.slice(start, end)) + source.slice(end);
}

function preserveMarkdownLabel(match, label) {
  const start = match.indexOf(label);
  if (start < 0) return replaceWithSpaces(match);
  return replaceWithSpaces(match.slice(0, start)) + label + replaceWithSpaces(match.slice(start + label.length));
}

function maskMarkdownNonVisibleSyntax(source) {
  let masked = source;
  masked = masked.replace(/^[ \t]{0,3}\[[^\]\n]+\]:[^\n]*(?:\n|$)/gm, (match) => replaceWithSpaces(match));
  masked = masked.replace(/!\[[^\]\n]*\]\([^\n)]*\)/g, (match) => replaceWithSpaces(match));
  masked = masked.replace(/\[([^\]\n]+)\]\([^\n)]*\)/g, (match, label) => preserveMarkdownLabel(match, label));
  masked = masked.replace(/\[([^\]\n]+)\]\[[^\]\n]*\]/g, (match, label) => preserveMarkdownLabel(match, label));
  return masked;
}

export function projectVisibleSource(source, extension) {
  let masked = String(source || '').replace(/\r\n/g, '\n');
  if (extension === '.astro' || extension === '.mdx') {
    const frontmatter = masked.match(/^---\n[\s\S]*?\n---\n?/);
    if (frontmatter) masked = maskRange(masked, 0, frontmatter[0].length);
  }

  const blockPatterns = [
    /<!--[\s\S]*?-->/g,
    /<script\b[^>]*>[\s\S]*?<\/script>/gi,
    /<style\b[^>]*>[\s\S]*?<\/style>/gi,
  ];
  if (extension === '.mdx') {
    blockPatterns.push(/```[\s\S]*?```/g, /~~~[\s\S]*?~~~/g, /`[^`\n]*`/g);
  }
  for (const pattern of blockPatterns) {
    masked = masked.replace(pattern, (match) => replaceWithSpaces(match));
  }

  if (extension === '.mdx') masked = maskMarkdownNonVisibleSyntax(masked);

  // S1 indexes only literal prose that can become visible route text. Imports,
  // component props, HTML/JSX attributes and Astro/MDX expressions remain
  // provenance inputs, but they are not occurrences until a dedicated carrier
  // contract proves that they render text on the current route.
  masked = masked
    .replace(/<[^>]*>/g, (match) => replaceWithSpaces(match))
    .replace(/\{[\s\S]*?\}/g, (match) => replaceWithSpaces(match));
  return masked;
}

function aliasPattern(alias) {
  const clean = String(alias || '').trim().replace(/\.$/, '');
  let output = '';
  for (const char of clean) {
    if (/\s/u.test(char)) output += '\\s*';
    else if (/[‐‑‒–—−-]/u.test(char)) output += '[‐‑‒–—−-]';
    else output += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return output + '\\.?';
}

function createReferenceRegex(registry) {
  const aliases = [];
  for (const book of Object.values(registry.books || {})) aliases.push(...(book.aliases || []));
  const unique = [...new Set(aliases.map((alias) => String(alias).trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length || a.localeCompare(b, 'ru'));
  const books = unique.map(aliasPattern).join('|');
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?<alias>${books})\\s+(?<chapter>\\d{1,3})(?:(?::\\s*(?<start>\\d{1,3}[а-яa-z]?)(?:\\s*[‐‑‒–—−-]\\s*(?<end>\\d{1,3}[а-яa-z]?(?::\\s*\\d{1,3}[а-яa-z]?)?))?)|(?:\\s*[‐‑‒–—−-]\\s*(?<chapterEnd>\\d{1,3})))?`,
    'giu',
  );
}

function parseCandidate(match, registry) {
  const raw = match[0].replace(/\s+/g, ' ').trim();
  const groups = match.groups || {};
  if (groups.chapterEnd) {
    const startParsed = parseBibleReference(`${groups.alias} ${groups.chapter}`, registry);
    const endParsed = parseBibleReference(`${groups.alias} ${groups.chapterEnd}`, registry);
    if (!startParsed.ok || !endParsed.ok || startParsed.bookId !== endParsed.bookId) return null;
    if (endParsed.chapter < startParsed.chapter) return null;
    return {
      raw,
      parsed: startParsed,
      bookId: startParsed.bookId,
      key: normalizeVerseKey(`${startParsed.chapter}–${endParsed.chapter}`),
      kind: 'chapter-range',
      chapterEnd: endParsed.chapter,
    };
  }

  if (String(groups.end || '').includes(':')) {
    const parsed = parseBibleReferenceSpan(raw, registry);
    if (!parsed.ok || parsed.kind !== 'cross-chapter') return null;
    return {
      raw, parsed, bookId: parsed.bookId, key: parsed.key,
      kind: 'cross-chapter', chapterEnd: parsed.endChapter,
    };
  }

  const parsed = parseBibleReference(raw, registry);
  if (!parsed.ok) return null;
  return {
    raw,
    parsed,
    bookId: parsed.bookId,
    key: parsed.key,
    kind: parsed.wholeChapter ? 'chapter' : parsed.end ? 'verse-range' : 'verse',
    chapterEnd: null,
  };
}

function decodeEntities(value) {
  const named = new Map([
    ['nbsp', ' '], ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"],
    ['laquo', '«'], ['raquo', '»'], ['ndash', '–'], ['mdash', '—'],
  ]);
  return String(value || '')
    .replace(/&#(\d+);/g, (_m, number) => String.fromCodePoint(Number(number)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, number) => String.fromCodePoint(Number.parseInt(number, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => named.get(name.toLowerCase()) ?? match);
}

function cleanContext(value, extension) {
  let cleaned = decodeEntities(value);
  if (extension === '.mdx') {
    cleaned = cleaned
      .replace(/(^|\n)[ \t]{0,3}(?:#{1,6}[ \t]+|>[ \t]?|[-+*][ \t]+|\d+[.)][ \t]+)/g, '$1')
      .replace(/[*_~|]+/g, ' ');
  }
  return cleaned
    .replace(/<[^>]+>/g, ' ')
    .replace(/[{}\[\]`]/g, ' ')
    .replace(/\b(?:class|data-[\w-]+|aria-[\w-]+|href|src|id)\s*=\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function contextAroundVisible(projectedSource, start, end, extension) {
  const before = Math.max(0, start - 180);
  const after = Math.min(projectedSource.length, end + 220);
  let context = cleanContext(projectedSource.slice(before, after), extension);
  if (context.length > 360) context = `${context.slice(0, 357).trimEnd()}…`;
  return context;
}

function maskAnchorNoise(source, extension) {
  let masked = String(source || '').replace(/\r\n/g, '\n');
  if (extension === '.astro' || extension === '.mdx') {
    const frontmatter = masked.match(/^---\n[\s\S]*?\n---\n?/);
    if (frontmatter) masked = maskRange(masked, 0, frontmatter[0].length);
  }
  const patterns = [
    /<!--[\s\S]*?-->/g,
    /<script\b[^>]*>[\s\S]*?<\/script>/gi,
    /<style\b[^>]*>[\s\S]*?<\/style>/gi,
  ];
  if (extension === '.mdx') patterns.push(/```[\s\S]*?```/g, /~~~[\s\S]*?~~~/g, /`[^`\n]*`/g);
  for (const pattern of patterns) masked = masked.replace(pattern, (match) => replaceWithSpaces(match));
  return masked.replace(/\{[\s\S]*?\}/g, (match) => replaceWithSpaces(match));
}

function literalIdAttribute(tag) {
  let index = 1;
  while (index < tag.length && !/[\s/>]/u.test(tag[index])) index += 1;

  while (index < tag.length) {
    while (index < tag.length && /\s/u.test(tag[index])) index += 1;
    if (index >= tag.length || tag[index] === '>' || (tag[index] === '/' && tag[index + 1] === '>')) break;

    const nameStart = index;
    while (index < tag.length && !/[\s=/>]/u.test(tag[index])) index += 1;
    const name = tag.slice(nameStart, index).toLowerCase();
    while (index < tag.length && /\s/u.test(tag[index])) index += 1;

    let value = null;
    let valueEnd = index;
    if (tag[index] === '=') {
      index += 1;
      while (index < tag.length && /\s/u.test(tag[index])) index += 1;
      const quote = tag[index];
      if (quote === '"' || quote === "'") {
        index += 1;
        const valueStart = index;
        while (index < tag.length && tag[index] !== quote) index += 1;
        value = tag.slice(valueStart, index);
        if (index < tag.length) index += 1;
        valueEnd = index;
      } else {
        const valueStart = index;
        while (index < tag.length && !/[\s>]/u.test(tag[index])) index += 1;
        value = tag.slice(valueStart, index);
        valueEnd = index;
      }
    }

    if (name === 'id' && value !== null) return { value: value.trim(), end: valueEnd };
  }
  return null;
}

export function nearestExplicitAnchor(source, offset, extension) {
  if (!['.astro', '.mdx', '.html'].includes(extension)) return null;
  const start = Math.max(0, offset - 1800);
  const prefix = maskAnchorNoise(source.slice(start, offset), extension);
  // Match whole tags before filtering so a component prop is never a DOM id.
  const tagPattern = /<[A-Za-z][^<>]*>/gu;
  let match;
  let last = null;
  while ((match = tagPattern.exec(prefix))) {
    if (!SECTION_TAG.test(match[0])) continue;
    const attribute = literalIdAttribute(match[0]);
    if (!attribute) continue;
    const value = attribute.value;
    if (!SAFE_ANCHOR.test(value)) continue;
    last = { value, end: match.index + attribute.end };
  }
  if (!last) return null;
  if (prefix.length - last.end > 1200) return null;
  return last.value;
}

function sourceKind(file) {
  const extension = path.extname(file).toLowerCase();
  if (extension === '.astro') return 'astro-source';
  if (extension === '.mdx') return 'mdx-source';
  if (extension === '.html') return 'html-source';
  return 'module-source';
}

function canonicalLabel(candidate, registry) {
  const book = registry.books[candidate.bookId];
  const alias = (book.aliases || []).find((value) => !String(value).endsWith('.')) || book.aliases?.[0] || candidate.bookId;
  return `${alias} ${candidate.key}`;
}

function canonicalPayload(candidate, corpus) {
  if (candidate.kind === 'chapter-range' || candidate.kind === 'cross-chapter' || candidate.parsed.wholeChapter) return { text: null, source: null };
  const record = resolveBibleReference(candidate.parsed, corpus);
  if (!record) return { text: null, source: null };
  return {
    text: record.text || null,
    source: {
      translation: record.translation || null,
      source: record.source || null,
      sourceUrl: record.sourceUrl || null,
      rights: record.rights || null,
      rightsState: record.rightsState || null,
      publicationState: record.publicationState || null,
      holds: record.holds || [],
      completeness: record.completeness || null,
      file: record.file || null,
    },
  };
}

function referenceSortKey(reference, bookOrder) {
  const chapter = Number(String(reference.key).match(/^\d+/)?.[0] || 0);
  const verse = Number(String(reference.key).match(/:(\d+)/)?.[1] || 0);
  return [bookOrder.get(reference.bookId) ?? 999, chapter, verse, reference.key];
}

function compareTuples(left, right) {
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const a = left[index];
    const b = right[index];
    if (a === b) continue;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a ?? '').localeCompare(String(b ?? ''), 'ru');
  }
  return 0;
}

function addOccurrence(grouped, candidate, occurrence, registry, corpus) {
  const id = `${candidate.bookId}:${candidate.key}`;
  let entry = grouped.get(id);
  if (!entry) {
    const canonical = canonicalPayload(candidate, corpus);
    entry = {
      id,
      bookId: candidate.bookId,
      testament: candidate.parsed.book.testament,
      key: candidate.key,
      kind: candidate.kind,
      label: canonicalLabel(candidate, registry),
      canonicalText: canonical.text,
      canonicalSource: canonical.source,
      occurrences: [],
    };
    grouped.set(id, entry);
  }
  const dedupeKey = [occurrence.url, occurrence.anchor || '', occurrence.sourceOwner, occurrence.raw, occurrence.context].join('\u0000');
  if (!entry._dedupe) entry._dedupe = new Set();
  if (entry._dedupe.has(dedupeKey)) return;
  entry._dedupe.add(dedupeKey);
  entry.occurrences.push(occurrence);
}

function splitManifestReferences(value) {
  return String(value || '')
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function exactCandidate(reference, registry, referenceRegex) {
  referenceRegex.lastIndex = 0;
  const match = referenceRegex.exec(reference);
  if (!match || match.index !== 0 || match[0].trim().length !== reference.trim().length) return null;
  return parseCandidate(match, registry);
}

function addKartyHubPublicationOccurrences({ manifest, grouped, registry, corpus, referenceRegex, scannedFiles }) {
  const hubItem = (manifest.items || []).find((item) => normalizeRoute(item.url).route === '/karty/');
  if (!hubItem) return 0;

  const inventory = getKartyHubInventory(ROOT);
  const topics = [...new Set([hubItem.section, ...(hubItem.tags || [])].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'ru'));
  let count = 0;

  for (const record of inventory.publishedRecords || []) {
    const summary = String(record.publication?.hub_summary || '').trim();
    if (!summary) continue;

    const title = String(record.route?.meta?.title || record.slug);
    const titleHe = String(record.route?.meta?.title_he || '').trim();
    const context = ['Проверенная карта', title, titleHe, summary, 'Открыть карту →'].filter(Boolean).join(' ');
    const sourceOwner = `karty/${record.slug}/route.json`;
    scannedFiles.add(sourceOwner);

    referenceRegex.lastIndex = 0;
    let match;
    while ((match = referenceRegex.exec(summary))) {
      const candidate = parseCandidate(match, registry);
      if (!candidate) continue;
      addOccurrence(grouped, candidate, {
        url: '/karty/',
        title: hubItem.title,
        context,
        anchor: 'mapsTitle',
        raw: candidate.raw,
        topics,
        sourceOwner,
        sourceKind: 'karty-publication-metadata',
      }, registry, corpus);
      count += 1;
    }
  }

  return count;
}

export function buildScriptureOccurrenceIndex(root = ROOT) {
  if (root !== ROOT) throw new Error('custom roots are not supported by the current route-source contract');
  const manifest = readJson(MANIFEST_FILE);
  const routeData = loadRouteRecords();
  const registry = loadBibleRegistry(ROOT);
  const { corpus } = loadBibleCorpus(registry, ROOT);
  // A syntactically plausible reference is not necessarily a biblical passage.
  // Validate book/chapter/verse against the complete licensed-public Synodal
  // edition. This rejects e.g. 1 Enoch's "Притчи 37–71" and UI counters
  // like "Мф 30" without making up verses or weakening rights boundaries.
  const publicSynodalResolver = createPublicSynodalResolver(
    registry, readJson(path.join(ROOT, 'data/bible/public-domain-russyn.json')),
  );
  const referenceRegex = createReferenceRegex(registry);
  const routeMap = new Map(routeData.records.map((record) => [record.route, record]));
  const grouped = new Map();
  const scannedFiles = new Set();
  const indexedRoutes = new Set();
  let manifestOccurrences = 0;
  const kartyHubOccurrences = addKartyHubPublicationOccurrences({
    manifest, grouped, registry, corpus, referenceRegex, scannedFiles,
  });

  for (const item of manifest.items || []) {
    const normalized = normalizeRoute(item.url);
    const record = routeMap.get(normalized.route);
    if (!record || record.owner?.status !== 'production-dist' || !record.inspection?.exists) continue;
    indexedRoutes.add(normalized.route);
    const topics = [...new Set([item.section, ...(item.tags || [])].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));

    for (const reference of splitManifestReferences(item.scripture)) {
      const candidate = exactCandidate(reference, registry, referenceRegex);
      if (!candidate) continue;
      addOccurrence(grouped, candidate, {
        url: normalized.route,
        title: item.title,
        context: `Материал помечен ссылкой: ${reference}`,
        anchor: normalized.anchor,
        raw: reference,
        topics,
        sourceOwner: 'data/search-manifest.json',
        sourceKind: 'manifest-metadata',
      }, registry, corpus);
      manifestOccurrences += 1;
    }

    for (const fileRel of record.inspection.files || []) {
      const extension = path.extname(fileRel).toLowerCase();
      if (!SOURCE_EXTENSIONS.has(extension)) continue;
      const absolute = path.join(ROOT, fileRel);
      if (!fs.existsSync(absolute)) continue;
      scannedFiles.add(fileRel);
      const original = fs.readFileSync(absolute, 'utf8').replace(/\r\n/g, '\n');
      const projected = projectVisibleSource(original, extension);
      referenceRegex.lastIndex = 0;
      let match;
      while ((match = referenceRegex.exec(projected))) {
        const candidate = parseCandidate(match, registry);
        if (!candidate) continue;
        const context = contextAroundVisible(projected, match.index, match.index + match[0].length, extension);
        if (!context) continue;
        addOccurrence(grouped, candidate, {
          url: normalized.route,
          title: item.title,
          context,
          anchor: nearestExplicitAnchor(original, match.index, extension),
          raw: candidate.raw,
          topics,
          sourceOwner: fileRel,
          sourceKind: sourceKind(fileRel),
        }, registry, corpus);
      }
    }
  }

  const bookOrder = new Map(Object.keys(registry.books || {}).map((bookId, index) => [bookId, index]));
  const parsedReferences = [...grouped.values()];
  const references = parsedReferences.filter((reference) =>
    Boolean(publicSynodalResolver.resolve(reference.label)?.text) ||
    reference.occurrences.some((occurrence) =>
      Boolean(publicSynodalResolver.resolve(occurrence.raw)?.text)),
  );
  const nonBiblicalLookalikesExcluded = parsedReferences.length - references.length;
  for (const reference of references) {
    delete reference._dedupe;
    reference.occurrences.sort((a, b) => compareTuples(
      [a.url, a.anchor || '', a.sourceOwner, a.raw, a.context],
      [b.url, b.anchor || '', b.sourceOwner, b.raw, b.context],
    ));
  }
  references.sort((a, b) => compareTuples(referenceSortKey(a, bookOrder), referenceSortKey(b, bookOrder)));

  const occurrenceCount = references.reduce((sum, reference) => sum + reference.occurrences.length, 0);
  const canonicalTextRecords = references.filter((reference) => reference.canonicalText).length;
  const chapterRanges = references.filter((reference) => reference.kind === 'chapter-range').length;

  return {
    schemaVersion: 1,
    contract: 'SEARCH-P1-04-S1-source-owned-occurrence-index',
    inputs: {
      searchManifest: 'data/search-manifest.json',
      pageOwnership: 'migration/page-ownership.json',
      bibleRegistry: 'data/bible/books.json',
      bibleResolver: 'src/lib/bible-reference-core.mjs',
      publicVerseBounds: 'data/bible/public-domain-russyn.json',
      routeSourceContract: 'scripts/lib/route-source-contract.js',
      kartyHubInventory: 'src/lib/karty-hub-inventory.cjs',
    },
    stats: {
      manifestItems: (manifest.items || []).length,
      indexedRoutes: indexedRoutes.size,
      scannedSourceFiles: scannedFiles.size,
      references: references.length,
      occurrences: occurrenceCount,
      canonicalTextRecords,
      referencesWithoutCanonicalText: references.length - canonicalTextRecords,
      chapterRanges,
      manifestOccurrences,
      kartyHubOccurrences,
      nonBiblicalLookalikesExcluded,
    },
    references,
  };
}

export function serializeScriptureOccurrenceIndex(index) {
  return `${JSON.stringify(index, null, 2)}\n`;
}

function main() {
  const write = process.argv.includes('--write');
  const check = process.argv.includes('--check') || !write;
  if (write && process.argv.includes('--check')) throw new Error('choose either --write or --check');
  const index = buildScriptureOccurrenceIndex();
  const serialized = serializeScriptureOccurrenceIndex(index);

  if (write) {
    fs.writeFileSync(OUTPUT_FILE, serialized, 'utf8');
    console.log(`Wrote ${repoRelative(OUTPUT_FILE)}: ${index.stats.references} references, ${index.stats.occurrences} occurrences, ${index.stats.indexedRoutes} routes.`);
    return;
  }

  if (check) {
    if (!fs.existsSync(OUTPUT_FILE)) {
      console.error(`SCRIPTURE OCCURRENCE INDEX FAILED: missing ${repoRelative(OUTPUT_FILE)}; run with --write`);
      process.exit(1);
    }
    const current = fs.readFileSync(OUTPUT_FILE, 'utf8');
    if (current !== serialized) {
      console.error(`SCRIPTURE OCCURRENCE INDEX FAILED: ${repoRelative(OUTPUT_FILE)} is stale; run with --write`);
      process.exit(1);
    }
    console.log(`Scripture occurrence index is current: ${index.stats.references} references, ${index.stats.occurrences} occurrences, ${index.stats.indexedRoutes} routes.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();