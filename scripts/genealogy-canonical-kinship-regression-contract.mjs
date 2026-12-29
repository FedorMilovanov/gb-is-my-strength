#!/usr/bin/env node
/**
 * Canonical kinship regression contract (G09 transplant guard).
 *
 * The G09 candidate branch (arena/a380967a) was forked from 3f8f9d9d0, which
 * predates `f7c001798 data(genealogy): correct source relations and qualify
 * family evidence`. Transplanting its `data/**` therefore silently reverts
 * corrections already live on main. The three regressions below were measured
 * against candidate a467ab5 and are errors by Scripture, not style choices:
 *
 *   1. amram.mother = 'jochebed'
 *      Exodus 6:20 — Jochebed is Amram's WIFE ("his father's sister").
 *      Asserting her as his mother creates a wife-as-mother loop and makes
 *      Jochebed the mother of her own husband.
 *   2. jochebed.father = null
 *      Exodus 6:20 / Numbers 26:59 — Jochebed is a daughter of Levi.
 *   3. salmon.mother = 'rahab'
 *      Matthew 1:5 — Rahab is the mother of BOAZ and the wife of Salmon;
 *      she is not Salmon's mother.
 *
 * The same fork also dropped 21 of 75 editorial edge annotations, including
 * evidence with direct Scripture refs (e.g. abraham->sarah, Genesis 11:29).
 * Provenance loss is how a handcrafted atlas degrades into a patchwork, so the
 * annotation count is floored here too.
 *
 * This is a regression guard, not a data-ownership claim: it asserts the state
 * main already holds, and fails if a transplant rolls it back.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V1 = path.join(ROOT, 'data', 'genealogy', 'genealogy.json');
const ANNOTATIONS = path.join(ROOT, 'data', 'genealogy', 'v2', 'edge-annotations.json');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fail = message => { throw new Error(message); };
const assert = (condition, message) => { if (!condition) fail(message); };

const persons = new Map(readJson(V1).persons.map(person => [person.id, person]));

for (const id of ['amram', 'jochebed', 'salmon']) {
  assert(persons.has(id), `Required canonical person "${id}" is missing from genealogy.json`);
}

// 1. Jochebed is Amram's wife (Exodus 6:20), never his mother.
const amramMother = persons.get('amram').mother ?? null;
assert(amramMother !== 'jochebed',
  'amram.mother must not be "jochebed": Exodus 6:20 makes Jochebed the WIFE of Amram. ' +
  'Asserting her as his mother creates a wife-as-mother loop.');
assert(amramMother === null || amramMother === undefined,
  `amram.mother is expected to stay unasserted (main state) but is "${amramMother}". ` +
  'If a sourced mother is added, cite the passage and update this guard deliberately.');

// 2. Jochebed is a daughter of Levi (Exodus 6:20, Numbers 26:59).
assert(persons.get('jochebed').father === 'levi',
  `jochebed.father must be "levi" (Exodus 6:20; Numbers 26:59), found ${JSON.stringify(persons.get('jochebed').father)}`);

// 3. Rahab is the mother of Boaz (Matthew 1:5), not of Salmon.
const salmonMother = persons.get('salmon').mother ?? null;
assert(salmonMother !== 'rahab',
  'salmon.mother must not be "rahab": Matthew 1:5 makes Rahab the mother of BOAZ ' +
  'and the wife of Salmon, not Salmon\'s mother.');

// 4. Provenance floor: the fork dropped 21 of 75 editorial annotations.
const annotationDoc = readJson(ANNOTATIONS);
assert(Array.isArray(annotationDoc.annotations),
  'edge-annotations.json must carry an annotations array');
const annotationCount = annotationDoc.annotations.length;
assert(annotationCount >= 75,
  `Editorial edge annotations must not shrink below 75 (main state); found ${annotationCount}. ` +
  'A transplant that drops provenance turns authored evidence into a patchwork.');

for (const annotation of annotationDoc.annotations) {
  assert(typeof annotation.from === 'string' && typeof annotation.to === 'string',
    'Every edge annotation must name both endpoints');
  assert(annotation.kind === 'parent' || annotation.kind === 'spouse',
    `Unexpected annotation kind: ${JSON.stringify(annotation.kind)}`);
}

const withRefs = annotationDoc.annotations.filter(a => Array.isArray(a.set?.refs) && a.set.refs.length > 0);
assert(withRefs.length >= 40,
  `At least 40 annotations must carry Scripture refs; found ${withRefs.length}. ` +
  'Dropping refs silently downgrades editorial evidence to an unverified claim.');

console.log('canonical kinship + provenance guard');
console.log(`  amram.mother    : ${JSON.stringify(amramMother)} (must not be jochebed)`);
console.log(`  jochebed.father : ${JSON.stringify(persons.get('jochebed').father)}`);
console.log(`  salmon.mother   : ${JSON.stringify(salmonMother)} (must not be rahab)`);
console.log(`  annotations     : ${annotationCount} (floor 75)`);
console.log(`  with refs       : ${withRefs.length} (floor 40)`);

process.exit(0);
