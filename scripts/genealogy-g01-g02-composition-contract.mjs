#!/usr/bin/env node
/**
 * G01 × G02 composition contract.
 *
 * WHY THIS EXISTS
 * ---------------
 * G01 (#2450, corrected source relations) and G02 (#2447, reviewed maternal
 * topology) each pass their own contract at their own head. Nothing ever runs
 * them together. That gap is the structural reason a hardcoded count in G02 —
 * `materialized parent links === 171` — could be correct on G02's base and wrong
 * by one the moment G01's data lands, with every gate green on both sides.
 *
 * This contract composes them and asserts the *properties that must hold after
 * the merge*, without editing either lane's files:
 *
 *   1. data compatibility — G02's adapter, run on G01's corpus, materializes
 *      every reviewed children-index mother;
 *   2. no cross-type contradiction survives the composition
 *      (a person is never both spouse and child of the same person);
 *   3. the G02 count constant equals what the composition actually produces —
 *      so if a lane's constant is stale, this fails HERE, in one place, instead
 *      of surfacing as an unexplained red inside whichever lane merges second.
 *
 * INTENTIONALLY NOT HERE: rewriting anyone's constant. This detects; the owning
 * lane fixes. It reads committed artefacts only and writes nothing.
 *
 * USAGE
 *   node scripts/genealogy-g01-g02-composition-contract.mjs            # current tree
 *   Run from the checkout to be verified; command-line arguments are not supported.
 *
 * Exit 0 = the composition is consistent. Exit 1 = a real incompatibility, with
 * the measured numbers printed so the owning lane can act on them.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

assert.equal(process.argv.length, 2, 'Run without arguments against the current checkout');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PERSONS = 'data/genealogy/v2/publishable/persons.json';
const RELATIONS = 'data/genealogy/v2/publishable/relations.json';
const ADAPTER = 'src/components/genealogy/publishableAdapter.mjs';
const CONTRACT = 'scripts/genealogy-publishable-runtime-contract.mjs';

const readJson = (rel) => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return raw.persons ?? raw.relations ?? Object.values(raw);
};

for (const rel of [PERSONS, RELATIONS, ADAPTER, CONTRACT]) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    console.error(`composition-contract: missing required artefact ${rel}`);
    process.exit(1);
  }
}

const personsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, PERSONS), 'utf8'));
const persons = personsRaw.persons ?? personsRaw;
const relations = readJson(RELATIONS);
const { adaptPublishableGenealogy } = await import(pathToFileURL(path.join(ROOT, ADAPTER)).href);

// ---------------------------------------------------------------------------
// Which constant does the owning contract assert?
// ---------------------------------------------------------------------------
const contractSrc = fs.readFileSync(path.join(ROOT, CONTRACT), 'utf8');

const countAssertions = [...contractSrc.matchAll(
  /assert\(adapted\.reduce\([^;]*?\)\s*===\s*(\d+),\s*['"]Runtime must materialize exactly (\d+) parent links['"]\)/g
)];
assert.equal(countAssertions.length, 1, 'Expected exactly one parent-link count assertion in the owning contract');
const [, count, diagnosticCount] = countAssertions[0];
assert.equal(count, diagnosticCount, 'Parent-link count assertion and diagnostic disagree');
const asserted = Number(count);

// ---------------------------------------------------------------------------
// Compose
// ---------------------------------------------------------------------------
const adapted = adaptPublishableGenealogy({ persons, relations });
const byId = new Map(adapted.map((p) => [p.id, p]));

const materialized = adapted.reduce(
  (n, p) => n + Number(Boolean(p.father)) + Number(Boolean(p.mother)), 0
);

const explicitField = relations.filter(
  (r) => r.kind === 'parent' && r.authority === 'curated-v1-explicit-field'
).length;
const reviewed = relations.filter(
  (r) => r.kind === 'parent' && r.authority === 'curated-v1-children-index'
);

// 2. no person is both spouse and child of the same person
const contradictions = [];
for (const p of adapted) {
  const spouse = new Set(p.spouse || []);
  for (const child of p.children || []) {
    if (spouse.has(child)) contradictions.push(`${p.id} -> ${child}`);
  }
}

// 1. every reviewed children-index mother actually reached topology
// A children-index relation counts as ADMITTED only if the adapter actually
// placed that parent into the child's topology. Two id spaces meet here: the
// relation rows address people by publishable id (`adam--gen-2-19`), while the
// adapted runtime persons are keyed by curated v1 id (`adam`). Resolve through
// the source records, never by assuming one space.
const publishableToV1 = new Map(persons.map((p) => [p.id, p.v1Id]));
const missing = reviewed.filter((r) => {
  const child = byId.get(publishableToV1.get(r.to));
  const parent = byId.get(publishableToV1.get(r.from));
  return r.role !== 'mother' || !child || !parent || child.mother !== parent.id;
});

const problems = missing.map((r) => `Reviewed maternal link not materialized: ${r.from} -> ${r.to} (role ${r.role})`);
const derived = explicitField + reviewed.length;

console.log('G01 × G02 composition contract');
console.log(`  persons                       : ${persons.length}`);
console.log(`  relations                     : ${relations.length}`);
console.log(`    curated-v1-explicit-field   : ${explicitField}`);
console.log(`    curated-v1-children-index   : ${reviewed.length}`);
console.log(`    admitted into topology      : ${reviewed.length - missing.length}`);
console.log(`  materialized parent links     : ${materialized}`);
console.log(`  owning contract asserts       : ${asserted}`);
console.log(`  derived from data             : ${derived}`);

if (contradictions.length) {
  problems.push(
    `${contradictions.length} person(s) are both spouse and child of the same person: ` +
    contradictions.slice(0, 5).join(', ')
  );
}

if (asserted !== materialized) {
  problems.push(
    `owning contract asserts ${asserted} materialized parent links but the composition produces ` +
    `${materialized} (explicit-field ${explicitField} + reviewed ${reviewed.length} = ${derived}). ` +
    `The constant is stale relative to this corpus — it must become derived, not re-guessed.`
  );
}

if (asserted !== derived) {
  problems.push(
    `owning contract's ${asserted} also disagrees with the data-derived total ${derived}`
  );
}

if (problems.length) {
  console.error('\nIncompatibilities:');
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    '\nFAIL: the two genealogy lanes are not consistent when composed.\n' +
    'This is exactly the state that no single-lane gate can see.'
  );
  process.exit(1);
}

console.log('\nPASS: composition is consistent — data admitted, no cross-type contradictions,');
console.log('      and the owning contract\'s constant matches what this corpus produces.');
