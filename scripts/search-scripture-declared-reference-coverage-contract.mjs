#!/usr/bin/env node
// A07 / SIFT — every Scripture reference the manifest declares must reach the reader.
//
// `data/search-manifest.json` declares, per item, the passages the material actually studies
// (`"scripture": "Мф 5–7, Лк 6:17–49"`). The Scripture scope of the search modal is an exact
// matcher: `__gbExactScriptureReference()` compares `__gbScriptureKey(label)` with
// `__gbScriptureKey(query)` and falls back to the legacy article search on a miss. So a declared
// form that the consumer cannot normalise, or one that no index reference carries, silently
// drops that material out of the exact scope — no error, no warning, just fewer results.
//
// A previous round of this lane nearly reported exactly that as a dead end: `Мф 5–7` and
// `3 Ин 9–10` are unreadable for `parseBibleReference()` (it has no range grammar), which made
// them look orphaned. They are not: the index stores `matfeya:5–7` (chapter-range) and
// `3ioanna:9–10` (chapter-range), and the real normaliser resolves both spellings of the dash.
// That non-defect is pinned here so nobody "fixes" the manifest and nobody re-opens the probe.
//
// Three in-memory negative controls prove the gate can fail.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_JS = path.join(ROOT, 'js/search.js');
const INDEX_FILE = path.join(ROOT, 'data/scripture-search-index.json');
const MANIFEST_FILE = path.join(ROOT, 'data/search-manifest.json');

const failures = [];
function fail(message) {
  failures.push(message);
  console.error(`SEARCH SCRIPTURE DECLARED REFERENCE COVERAGE FAILED: ${message}`);
}

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`js/search.js: ${name}() not found`);
  let depth = 0;
  for (let index = source.indexOf('{', start); index < source.length; index += 1) {
    const character = source[index];
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`js/search.js: unbalanced braces in ${name}()`);
}

function buildNormalizer(bkLiteral, source) {
  const factory = new Function(
    `${bkLiteral} ${extractFunction(source, 'N')} ${extractFunction(source, '$')} `
    + `${extractFunction(source, '__gbScriptureKey')} return __gbScriptureKey;`,
  );
  return factory();
}

// The same fallback shape the consumer uses: the first reference whose label normalises to the
// query key. Duplicated here on purpose — the gate must not call into the browser bundle twice.
function resolveQuery(index, normalize, query) {
  const wanted = normalize(query);
  for (const reference of index.references) {
    if (normalize(reference.label) === wanted) return reference;
  }
  return null;
}

function declaredForms(manifest) {
  const forms = [];
  for (const item of manifest.items || []) {
    if (!item || typeof item.scripture !== 'string' || !item.scripture.trim()) continue;
    for (const raw of item.scripture.split(',').map((part) => part.trim()).filter(Boolean)) {
      forms.push({ url: item.url, id: item.id, raw });
    }
  }
  return forms;
}

// Reachability of every declared form: an index reference must carry it, and that reference must
// have at least one occurrence on the very route that declares it, otherwise the declaration
// points the reader at a page that the index does not know about.
function measureDeclaredCoverage(manifest, index, normalize) {
  const forms = declaredForms(manifest);
  const problems = [];
  for (const form of forms) {
    const reference = resolveQuery(index, normalize, form.raw);
    if (!reference) {
      problems.push(`${form.url} declares "${form.raw}" but no index reference resolves from it`);
      continue;
    }
    const occurrences = reference.occurrences || [];
    if (!occurrences.length) {
      problems.push(`${form.url} declares "${form.raw}" → ${reference.id} carries no occurrences`);
      continue;
    }
    if (!occurrences.some((occurrence) => occurrence.url === form.url)) {
      problems.push(`${form.url} declares "${form.raw}" → ${reference.id} has no occurrence on that route`);
    }
  }
  return { total: forms.length, distinct: new Set(forms.map((form) => form.raw)).size, problems };
}

function without(index, id) {
  return { ...index, references: index.references.filter((reference) => reference.id !== id) };
}

function relabel(index, id, label) {
  return {
    ...index,
    references: index.references.map((reference) => (reference.id === id ? { ...reference, label } : reference)),
  };
}

function main() {
  for (const file of [SEARCH_JS, INDEX_FILE, MANIFEST_FILE]) {
    if (!fs.existsSync(file)) throw new Error(`missing ${path.relative(ROOT, file)}`);
  }
  const source = fs.readFileSync(SEARCH_JS, 'utf8');
  const bkMatch = source.match(/var BK=\{[\s\S]*?\};/);
  if (!bkMatch) throw new Error('js/search.js: var BK table not found');
  if (!source.includes('function __gbScriptureKey(')) {
    fail('js/search.js has no __gbScriptureKey(): the Scripture scope cannot normalise a typed query to an index label');
    console.error('Search Scripture declared reference coverage contract failed: 1 problem.');
    process.exit(1);
  }
  const normalize = buildNormalizer(bkMatch[0], source);
  const index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  if (!Array.isArray(index.references)) throw new Error('index has no references array');

  // 1. Every declared form reaches a reference that carries it on its own route.
  const coverage = measureDeclaredCoverage(manifest, index, normalize);
  for (const problem of coverage.problems) fail(problem);

  // 2. The range declarations keep resolving to chapter-range records, with both dash spellings
  //    and with the contained chapters/verses resolving on their own where they exist.
  const truthTable = [
    { query: 'Мф 5–7', id: 'matfeya:5–7', kind: 'chapter-range' },
    { query: 'Мф 5-7', id: 'matfeya:5–7', kind: 'chapter-range' },
    { query: '3 Ин 9–10', id: '3ioanna:9–10', kind: 'chapter-range' },
    { query: 'Мф 5', id: 'matfeya:5', kind: 'chapter' },
    { query: 'Мф 5:3', id: 'matfeya:5:3', kind: 'verse' },
    { query: '3 Ин 9', id: '3ioanna:9', kind: 'chapter' },
    { query: 'Лк 6:17–49', id: 'luki:6:17–49', kind: 'verse-range' },
  ];
  for (const row of truthTable) {
    const reference = resolveQuery(index, normalize, row.query);
    if (!reference) {
      fail(`"${row.query}" resolves to nothing, but the manifest declares it`);
      continue;
    }
    if (reference.id !== row.id || reference.kind !== row.kind) {
      fail(`"${row.query}" resolves to ${reference.id} (${reference.kind}), expected ${row.id} (${row.kind})`);
    }
  }

  // 3. Negative controls: the gate must catch each of the three ways this can rot.
  const droppedRange = measureDeclaredCoverage(manifest, without(index, 'matfeya:5–7'), normalize);
  if (!droppedRange.problems.some((problem) => problem.includes('Мф 5–7'))) {
    fail('negative control 1 failed: removing the chapter-range record was not caught');
  }
  const relabelled = measureDeclaredCoverage(manifest, relabel(index, '3ioanna:9–10', 'Иоанна 9–10'), normalize);
  if (!relabelled.problems.some((problem) => problem.includes('3 Ин 9–10'))) {
    fail('negative control 2 failed: a label the manifest spelling cannot reach was not caught');
  }
  const rangeBlind = (query) => (/[–-]\s*\d/.test(query) ? 'unsupported-range' : normalize(query));
  const blindCoverage = measureDeclaredCoverage(manifest, index, rangeBlind);
  if (!blindCoverage.problems.some((problem) => problem.includes('Мф 5–7'))) {
    fail('negative control 3 failed: a normaliser without range grammar was not caught');
  }

  if (failures.length) {
    console.error(`Search Scripture declared reference coverage contract failed: ${failures.length} problem(s).`);
    process.exit(1);
  }

  const ranges = index.references.filter((reference) => reference.kind === 'chapter-range').length;
  console.log(
    `Search Scripture declared reference coverage contract passed: ${coverage.total} declared forms `
    + `(${coverage.distinct} distinct) resolve to index references that carry their own route; `
    + `${truthTable.length} range/chapter/verse spellings pinned; ${ranges} chapter-range records present.`,
  );
  console.log('Negative controls verified: dropped chapter-range record, unreachable label, and a normaliser without range grammar are all caught.');
}

main();
