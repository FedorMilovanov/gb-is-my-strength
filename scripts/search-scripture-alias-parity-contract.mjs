#!/usr/bin/env node
// A07 / SIFT — consumer alias parity for the Scripture scope.
//
// The index stores one canonical label per reference (data/bible/books.json aliases[0] — the
// genitive form the articles use: "Матфея 5:20"). The search modal normalises both the typed
// query and the label through `$()` in js/search.js, whose abbreviation table BK used to map
// abbreviatures to the *nominative* form ("мф" -> "матфей"). Nominative never equals genitive,
// so a reader who typed the abbreviation the article itself prints got the Pagefind fallback
// instead of the occurrence group (774 of 3550 occurrences, 21.80 %).
//
// This contract pins the consumer side: every occurrence spelling in the index must normalise
// to its own reference label, and the natural query forms must resolve. It also proves that it
// can fail by re-running the same check with the genitive entries removed.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_JS = path.join(ROOT, 'js/search.js');
const INDEX_FILE = path.join(ROOT, 'data/scripture-search-index.json');
const failures = [];

function fail(message) {
  failures.push(message);
  console.error(`SEARCH SCRIPTURE ALIAS PARITY FAILED: ${message}`);
}

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`js/search.js: function ${name}() not found`);
  let depth = 0;
  for (let index = source.indexOf('{', start); index < source.length; index += 1) {
    const character = source[index];
    if (character === '\\') {
      index += 1;
      continue;
    }
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`js/search.js: unbalanced braces in ${name}()`);
}

function buildNormalizer(bkLiteral, source, override) {
  const bk = override || bkLiteral;
  const factory = new Function(
    `${bk} ${extractFunction(source, 'N')} ${extractFunction(source, '$')} `
    + `${extractFunction(source, '__gbScriptureKey')} return __gbScriptureKey;`,
  );
  return factory();
}

function main() {
  for (const file of [SEARCH_JS, INDEX_FILE]) {
    if (!fs.existsSync(file)) throw new Error(`missing ${path.relative(ROOT, file)}`);
  }
  const source = fs.readFileSync(SEARCH_JS, 'utf8');
  const bkMatch = source.match(/var BK=\{[\s\S]*?\};/);
  if (!bkMatch) throw new Error('js/search.js: var BK table not found');
  if (!source.includes('function __gbScriptureKey(')) {
    fail('js/search.js has no __gbScriptureKey(): the Scripture scope still normalises labels with the free-text table, so abbreviations never reach genitive labels');
    console.error('Search Scripture alias parity contract failed: 1 problem.');
    process.exit(1);
  }
  const bkLiteral = bkMatch[0];
  const normalize = buildNormalizer(bkLiteral, source);

  const index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
  if (!Array.isArray(index.references)) throw new Error('index has no references array');

  // 1. Occurrence spelling must reach its own reference.
  let occurrences = 0;
  const mismatches = [];
  for (const reference of index.references) {
    const label = normalize(reference.label);
    for (const occurrence of reference.occurrences || []) {
      occurrences += 1;
      const raw = normalize(occurrence.raw);
      if (raw !== label) mismatches.push({ raw: occurrence.raw, label: reference.label });
    }
  }
  for (const mismatch of mismatches.slice(0, 10)) {
    fail(`occurrence "${mismatch.raw}" does not normalise to its label "${mismatch.label}"`);
  }
  if (mismatches.length > 10) fail(`...and ${mismatches.length - 10} more occurrence/label mismatches`);

  // 2. Query forms a reader actually types must resolve to the same reference.
  const findReference = (query) => {
    const normalized = normalize(query);
    return index.references.find((reference) => normalize(reference.label) === normalized) || null;
  };
  const fixtures = [
    ['Мф 5:20', 'Матфея 5:20'],
    ['Мф. 5:20', 'Матфея 5:20'],
    ['Матфея 5:20', 'Матфея 5:20'],
    ['Мк 7:9–13', 'Марка 7:9–13'],
    ['Лк 15', 'Луки 15'],
    ['Ин 3:16', 'Иоанна 3:16'],
    ['Иоанна 3:16', 'Иоанна 3:16'],
    ['1 Ин 2:19', '1 Иоанна 2:19'],
    ['Нав 1:8', 'Иисус Навин 1:8'],
    ['Навин 22', 'Иисус Навин 22'],
    ['Пс 1:1', 'Псалтирь 1:1'],
    ['Псалом 138', 'Псалтирь 138'],
    ['Плач 3:22–23', 'Плач Иеремии 3:22–23'],
    ['Рим 8:28', 'Римлянам 8:28'],
    ['1 Кор 1:23', '1 Коринфянам 1:23'],
  ];
  let resolved = 0;
  for (const [query, expected] of fixtures) {
    const reference = findReference(query);
    if (!reference) {
      fail(`query "${query}" resolves to nothing (expected "${expected}")`);
      continue;
    }
    if (reference.label !== expected) {
      fail(`query "${query}" resolves to "${reference.label}" (expected "${expected}")`);
      continue;
    }
    resolved += 1;
  }

  // 3. Negative fixture: a reference that is not in the index must stay unresolved.
  const absent = findReference('Мф 99:99');
  if (absent) fail(`query "Мф 99:99" resolved to "${absent.label}", a reference outside the index`);

  // 4. Sensitivity: with the genitive entries removed the same parity must break.
  const withoutGenitive = bkLiteral.replace(/"матфея":"матфей",/u, '').replace(/"иоанна":"иоанн",/u, '');
  if (withoutGenitive === bkLiteral) {
    fail('sensitivity check: the genitive entries are no longer present in BK');
  } else {
    const brokenNormalize = buildNormalizer(withoutGenitive, source, withoutGenitive);
    const broken = index.references.some((reference) =>
      (reference.occurrences || []).some((occurrence) => brokenNormalize(occurrence.raw) !== brokenNormalize(reference.label)),
    );
    if (!broken) fail('sensitivity check: removing the genitive entries did not break parity — the check is inert');
  }

  if (failures.length) {
    console.error(`Search Scripture alias parity contract failed: ${failures.length} problem(s).`);
    process.exit(1);
  }
  console.log(
    `Search Scripture alias parity contract passed: ${occurrences}/${occurrences} occurrences normalise to their label, `
    + `${resolved}/${fixtures.length} query fixtures resolve, sensitivity and negative fixture verified.`,
  );
}

main();
