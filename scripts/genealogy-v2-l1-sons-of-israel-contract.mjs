#!/usr/bin/env node
/**
 * L1 scene contract: the twelve sons of Israel (W36 first slice).
 *
 * Genesis 35:22-26 names twelve sons of Jacob/Israel by four mothers. The
 * publishable projection materializes:
 *   - 12 parent edges from `israel--gen-25-26`  (all twelve)
 *   - 6 mother edges from `leah--gen-29-16`
 *   - 2 mother edges from `rachel--gen-29-6`
 *   - 4 with NO mother edge at all (Dan, Naphtali, Gad, Asher)
 *
 * The four missing mother edges are a deliberate evidentiary state, not a data
 * hole to be patched. Bilhah and Zilpah are not materialized persons in this
 * projection, so drawing a maternal line for those four sons would invent an
 * edge the data does not support. The honest L1 scene renders twelve real
 * identities and leaves the four maternal links absent.
 *
 * This contract pins that state so a later "tidy-up" cannot silently invent the
 * edges, and so the scene cannot regress to four sons with unnamed mothers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLISHABLE = path.join(ROOT, 'data', 'genealogy', 'v2', 'publishable');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fail = message => { throw new Error(message); };
const assert = (condition, message) => { if (!condition) fail(message); };

const FATHER = 'israel--gen-25-26';
const EXPECTED_SONS = 12;
const EXPECTED_BY_LEAH = 6;
const EXPECTED_BY_RACHEL = 2;
const EXPECTED_WITHOUT_MOTHER = 4;
const EXPECTED_MOTHERS = new Set(['leah--gen-29-16', 'rachel--gen-29-6']);
// The four sons whose mother is not materialized in this projection.
const EXPECTED_UNMOTHERED = new Set([
  'asher--gen-30-13',
  'dan--gen-30-6',
  'gad--gen-30-11',
  'naphtali--gen-30-8',
]);

// Exact reviewed maternal identities in the curated projection (Gen. 35:23-26).
const EXPECTED_MATERNAL_PAIRS = new Map([
  ['reuben--gen-29-32', 'leah--gen-29-16'],
  ['simeon--gen-29-33', 'leah--gen-29-16'],
  ['levi--gen-29-34', 'leah--gen-29-16'],
  ['judah--gen-29-35', 'leah--gen-29-16'],
  ['issachar--gen-30-18', 'leah--gen-29-16'],
  ['zebulun--gen-30-20', 'leah--gen-29-16'],
  ['joseph--gen-30-24', 'rachel--gen-29-6'],
  ['benjamin--gen-35-18', 'rachel--gen-29-6'],
]);

const relations = readJson(path.join(PUBLISHABLE, 'relations.json'));
const personIds = new Set(readJson(path.join(PUBLISHABLE, 'persons.json')).map(p => p.id));

assert(personIds.has(FATHER), `Father node ${FATHER} must exist in the publishable projection`);

const childEdges = relations.filter(r => r.kind === 'parent' && r.from === FATHER);
assert(childEdges.every(r => r.role === 'father'), 'Israel must be the father on every L1 son edge');
const sons = [...new Set(childEdges.map(r => r.to))];

assert(sons.length === EXPECTED_SONS,
  `Expected ${EXPECTED_SONS} sons of ${FATHER}, found ${sons.length}: ${sons.join(', ')}`);

for (const son of sons) {
  assert(personIds.has(son), `Son ${son} is referenced but missing from persons.json`);
}

// Every mother edge onto a son must come from a real materialized person, and
// only from the two mothers the projection admits.
const motherOf = new Map();
for (const son of sons) {
  const parents = relations.filter(r => r.kind === 'parent' && r.to === son);
  assert(parents.every(r => r.from === FATHER || r.role === 'mother'),
    'Unexpected additional parent or role for ' + son);
  const mothers = parents.filter(r => r.role === 'mother');
  assert(mothers.length <= 1,
    `Son ${son} has ${mothers.length} mother edges; the projection must not assert conflicting mothers`);
  if (mothers.length === 1) {
    const mother = mothers[0].from;
    assert(personIds.has(mother), `Mother ${mother} of ${son} is not a materialized person`);
    assert(EXPECTED_MOTHERS.has(mother),
      `Unexpected mother ${mother} for ${son}; only Leah and Rachel are materialized`);
    motherOf.set(son, mother);
  }
}

const byLeah = [...motherOf.values()].filter(m => m === 'leah--gen-29-16').length;
const byRachel = [...motherOf.values()].filter(m => m === 'rachel--gen-29-6').length;
const withoutMother = sons.filter(son => !motherOf.has(son));

assert(byLeah === EXPECTED_BY_LEAH, `Expected ${EXPECTED_BY_LEAH} sons of Leah, found ${byLeah}`);
assert(byRachel === EXPECTED_BY_RACHEL, `Expected ${EXPECTED_BY_RACHEL} sons of Rachel, found ${byRachel}`);
assert(withoutMother.length === EXPECTED_WITHOUT_MOTHER,
  `Expected ${EXPECTED_WITHOUT_MOTHER} sons without a materialized mother, found ${withoutMother.length}`);

const unexpected = withoutMother.filter(son => !EXPECTED_UNMOTHERED.has(son));
const missing = [...EXPECTED_UNMOTHERED].filter(son => motherOf.has(son));

assert(unexpected.length === 0,
  `These sons gained a mother edge that the data does not support: ${unexpected.join(', ')}`);
assert(missing.length === 0,
  `These sons lost their expected unmothered state: ${missing.join(', ')}`);

const expectedSons = new Set([...EXPECTED_MATERNAL_PAIRS.keys(), ...EXPECTED_UNMOTHERED]);
assert(sons.every(son => expectedSons.has(son)), 'The twelve sons must retain their exact curated identities');
assert(childEdges.length === EXPECTED_SONS, 'Duplicate father-child edge in L1');
for (const [son, mother] of EXPECTED_MATERNAL_PAIRS) {
  assert(motherOf.get(son) === mother, 'Incorrect reviewed maternal pair: ' + son + ' expected ' + mother);
}

console.log('L1 scene: twelve sons of Israel');
console.log(`  father node        : ${FATHER}`);
console.log(`  sons               : ${sons.length}`);
console.log(`  by Leah            : ${byLeah}`);
console.log(`  by Rachel          : ${byRachel}`);
console.log(`  without mother     : ${withoutMother.length} -> ${withoutMother.sort().join(', ')}`);
console.log('  state              : maternal links for the four remain absent by design (no inferred edges)');

process.exit(0);
