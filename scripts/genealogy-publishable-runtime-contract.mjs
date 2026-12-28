#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  adaptPublishableGenealogy,
  adaptPublishableRelationEvidence,
  PUBLISHABLE_RUNTIME_POLICY,
} from '../src/components/genealogy/publishableAdapter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = relative => JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
const fail = message => { throw new Error(message); };
const assert = (condition, message) => { if (!condition) fail(message); };

const legacy = readJson('data/genealogy/genealogy.json');
const chronology = readJson('data/genealogy/v2/chronology.json');
const publishablePersons = readJson('data/genealogy/v2/publishable/persons.json');
const relations = readJson('data/genealogy/v2/publishable/relations.json');
const textualAssertions = readJson('data/genealogy/v2/publishable/textual-assertions.json');

assert(publishablePersons.find(person => person.v1Id === 'joram')?.id === 'jehoram--1ki-22-50',
  'Published Matthew Joram must identify the king of Judah, not the king of Israel');
assert(publishablePersons.find(person => person.v1Id === 'abihud_mt')?.id === 'abiud--mat-1-13',
  'Published Matthew Abiud must not identify the Benjaminite Abihud');

const adapted = adaptPublishableGenealogy({
  persons: publishablePersons,
  relations,
});

assert(adapted.length === legacy.persons.length,
  `Runtime person count drift: ${adapted.length}/${legacy.persons.length}`);

const byId = new Map(adapted.map(person => [person.id, person]));
assert(byId.size === adapted.length, 'Duplicate runtime person ids after publishable adaptation');

const stable = value => JSON.stringify(value ?? null);
// Explicit accepted G01 mothers: independently fixed witness, not inferred from adapter output.
const acceptedMothers = new Map([
  ['abel', 'eve'],
  ['cain', 'eve'],
  ['seth', 'eve'],
  ['issachar', 'leah'],
  ['levi', 'leah'],
  ['reuben', 'leah'],
  ['simeon', 'leah'],
  ['zebulun', 'leah'],
  ['benjamin', 'rachel'],
  ['joseph', 'rachel'],
  ['jacob', 'rebekah'],
  ['perez', 'tamar'],
]);
const criticalFields = [
  'father',
  'mother',
  'chronology',
  'ref',
  'lineage',
  'significance',
  'era',
  'gender',
  'role',
  'disputed',
];
const criticalNameFields = ['ru', 'he', 'greek', 'birthName', 'altName'];
// Fields that must be a string or absent. Parity below compares source against
// projection with deep equality, so it cannot see a wrong TYPE: when both layers
// carry the same object, `stable(expected) === stable(person[field])` and the
// contract passes while React throws on the object child. That is exactly how
// naphtali.significance held `{ru, he}` through a green 17/17 CI run. Assert the
// type independently of parity.
const freeTextFields = ['significance', 'ref'];
const parityDrift = [];
const typeViolations = [];
for (const person of [...legacy.persons, ...adapted]) {
  for (const field of freeTextFields) {
    const value = person[field];
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') {
      // An empty string is a declared-but-unwritten value. It is NOT "absent":
      // the renderer guards with `person.significance && ...`, so a blank string
      // silently drops the section while the field still looks populated in the
      // data. rhesa_lk carried `""` because build.mjs uses `seed.significance ?? null`,
      // and `??` does not catch `""`.
      typeViolations.push({ id: person.id, field, type: 'empty-string' });
      continue;
    }
    if (typeof value !== 'string') {
      typeViolations.push({ id: person.id, field, type: Array.isArray(value) ? 'array' : typeof value });
    }
  }
}
assert(typeViolations.length === 0,
  `Free-text fields must be strings or null: ${JSON.stringify(typeViolations.slice(0, 20))}`);

for (const source of legacy.persons) {
  const person = byId.get(source.id);
  if (!person) {
    parityDrift.push({ id: source.id, field: 'person', expected: 'present', actual: 'missing' });
    continue;
  }

  for (const field of criticalFields) {
    const expected = field === 'mother' && acceptedMothers.has(source.id)
      ? acceptedMothers.get(source.id) : source[field];
    if (stable(expected) !== stable(person[field])) {
      parityDrift.push({
        id: source.id,
        field,
        expected: expected ?? null,
        actual: person[field] ?? null,
      });
    }
  }

  for (const field of criticalNameFields) {
    if (stable(source.name?.[field]) !== stable(person.name?.[field])) {
      parityDrift.push({
        id: source.id,
        field: `name.${field}`,
        expected: source.name?.[field] ?? null,
        actual: person.name?.[field] ?? null,
      });
    }
  }
}

assert(parityDrift.length === 0,
  `Publishable runtime parity drift: ${JSON.stringify(parityDrift.slice(0, 20))}`);

const adaptedIds = new Set(adapted.map(person => person.id));
for (const person of adapted) {
  for (const spouse of person.spouse ?? []) {
    assert(adaptedIds.has(spouse), `Runtime spouse escaped publishable subset: ${person.id}->${spouse}`);
    const peer = byId.get(spouse);
    assert(peer?.spouse?.includes(person.id),
      `Runtime spouse relation is not reciprocal: ${person.id}<->${spouse}`);
  }
  for (const child of person.children ?? []) {
    assert(adaptedIds.has(child), `Runtime child escaped publishable subset: ${person.id}->${child}`);
    const childPerson = byId.get(child);
    assert(childPerson?.father === person.id || childPerson?.mother === person.id,
      `Runtime child index lacks materialized parent field: ${person.id}->${child}`);
  }
}

const authorityCounts = relations.reduce((out, relation) => {
  out[relation.authority] = (out[relation.authority] ?? 0) + 1;
  return out;
}, {});
assert(authorityCounts['curated-v1-explicit-field'] === 159,
  'Explicit curated parent authority count drift');
assert(authorityCounts['curated-v1-children-index'] === 12,
  'Reviewed children-index relation count drift');
assert(authorityCounts['curated-v1-reciprocal-spouse'] === 10,
  'Reciprocal spouse relation count drift');
assert(authorityCounts['explicit-qualified-textual-annotation'] === 1,
  'Legal/textual annotation relation count drift');

const cain = byId.get('cain');
const jesus = byId.get('jesus');
const mary = byId.get('mary');
const levi = byId.get('levi');
const amram = byId.get('amram');
const jochebed = byId.get('jochebed');
const salmon = byId.get('salmon');
const rahab = byId.get('rahab');
const tamar = byId.get('tamar');
assert(jochebed?.father === 'levi' && levi?.children?.includes('jochebed'),
  'Jochebed must be represented as Levi’s daughter');
assert(amram?.mother === null && !jochebed?.children?.includes('amram'),
  'Jochebed must not be represented as Amram’s mother or child');
assert(amram?.spouse?.includes('jochebed') && jochebed?.spouse?.includes('amram'),
  'Amram/Jochebed marriage must be reciprocal');
assert(salmon?.mother === null && !rahab?.children?.includes('salmon') && salmon?.children?.includes('boaz'),
  'Rahab must be Boaz’s mother, not Salmon’s');
assert(!tamar?.spouse?.includes('judah'),
  'Tamar/Judah must not be represented as spouses');
// G01's pre-#2447 expectation was `cain.mother === null`, i.e. children-index
// evidence must not reach topology. #2447 landed Eve→Cain as a *qualified*
// reviewed mother (direct-scripture-qualified, editorially-reviewed, certain),
// which is exactly what the fail-closed admission was built to allow, so that
// literal assertion is superseded by design rather than relaxed. What replaces
// it is strictly stronger: the invariant is asserted positively here, and the
// eight mutation witnesses below prove that the SAME relation stops entering
// topology the moment any qualification is removed.
assert(cain?.mother === 'eve', 'Reviewed Eve→Cain mother relation must enter topology');
assert(relations.some(e => e.authority === 'curated-v1-children-index' &&
  e.from === 'eve--gen-3-20' && e.to === 'cain--gen-4-1'),
  'Eve→Cain must remain children-index authority, not be promoted to an explicit field');
for (const [child, mother] of acceptedMothers) {
  assert(byId.get(child)?.mother === mother, `Reviewed mother missing: ${mother}->${child}`);
  assert(byId.get(mother)?.children.includes(child), `Reviewed child index missing: ${mother}->${child}`);
}
// #2479 replaces the false father of Bethuel and restores Terah → Nahor.
assert(adapted.reduce((n, p) => n + Number(Boolean(p.father)) + Number(Boolean(p.mother)), 0) === 171,
  'Runtime must materialize exactly 171 parent links');
// Retain fail-closed witnesses: mutating evidence in memory must not materialize the link.
const eveCain = relations.find(e => e.authority === 'curated-v1-children-index' &&
  e.from === 'eve--gen-3-20' && e.to === 'cain--gen-4-1');
assert(eveCain, 'Eve→Cain source witness missing');
for (const patch of [
  { refsStatus: 'relation-level-review-pending' }, { directScripture: false },
  { refs: [] }, { refs: [' '] }, { assertion: 'editorial-harmonization' },
  { confidence: 'disputed' }, { provenanceClass: 'curated-source-derived' },
  { editorialPosition: 'interpretation' },
]) {
  const mutated = relations.map(e => e === eveCain ? { ...e, evidence: { ...e.evidence, ...patch } } : e);
  const guarded = adaptPublishableGenealogy({ persons: publishablePersons, relations: mutated });
  assert(guarded.find(p => p.id === 'cain')?.mother === null, `Unqualified mother leaked: ${JSON.stringify(patch)}`);
  assert(guarded.find(p => p.id === 'seth')?.mother === 'eve', 'Negative witness removed unrelated qualified mother');
}
const wrongRole = relations.map(e => e === eveCain ? { ...e, role: 'father' } : e);
assert(adaptPublishableGenealogy({ persons: publishablePersons, relations: wrongRole }).find(p => p.id === 'cain')?.father === 'adam',
  'Children-index father must not overwrite existing father');
assert(jesus?.father === null && jesus?.mother === 'mary',
  'Jesus runtime topology must preserve non-biological/legal distinction');
assert(mary?.father === 'heli_lk' && mary?.disputed?.level === 'genealogical',
  'Mary/Heli harmonization must remain explicit and disputed in current runtime');

assert(PUBLISHABLE_RUNTIME_POLICY.materializedParentAuthorities.length === 1 &&
  PUBLISHABLE_RUNTIME_POLICY.materializedParentAuthorities[0] === 'curated-v1-explicit-field',
'Explicit runtime parent policy unexpectedly broadened');
assert(PUBLISHABLE_RUNTIME_POLICY.reviewGatedParentAuthorities.length === 1 &&
  PUBLISHABLE_RUNTIME_POLICY.reviewGatedParentAuthorities[0] === 'curated-v1-children-index',
  'Review-gated runtime policy unexpectedly broadened');

const runtimeRelations = adaptPublishableRelationEvidence({
  persons: publishablePersons,
  relations,
  textualAssertions,
});
assert(runtimeRelations.length === relations.length,
  `Runtime relation evidence count drift: ${runtimeRelations.length}/${relations.length}`);

const personId = v1Id => publishablePersons.find(person => person.v1Id === v1Id)?.id;
// Check each side independently. An equal number of links would also pass
// if the two namesakes were exchanged or a stale children[] survived.
const nahorLine = [
  ['serug', 'serug--gen-11-20'],
  ['nahor_serug', 'nahor--gen-11-22', 'Быт 11:22'],
  ['terah', 'terah--gen-11-24', 'Быт 11:24'],
  ['nahor_haran', 'nahor--gen-11-26', 'Быт 11:26–27'],
  ['bethuel', 'bethuel--gen-22-22', 'Быт 22:20–23'],
];
for (const [id, key] of [['nahor_serug', 'Nahor@Gen.11.22'], ['nahor_haran', 'Nahor@Gen.11.26']]) {
  const identity = publishablePersons.find(p => p.v1Id === id);
  assert(identity?.key === key && identity.identity.tipnrKey === key, `Wrong TIPNR identity for ${id}`);
}
const familyLinks = [
  ...nahorLine.slice(1).map((child, i) => [nahorLine[i], child]),
  [nahorLine.at(-1), ['rebekah', 'rebekah--gen-22-23', 'Быт 22:23']],
  [nahorLine.at(-1), ['laban', 'laban--gen-24-29', 'Быт 28:5']],
];
for (const [[father, from], [child, to, ref]] of familyLinks) {
  assert(personId(father) === from, `Unexpected public ID for ${father}`);
  assert(personId(child) === to, `Unexpected public ID for ${child}`);
  for (const people of [legacy.persons, adapted]) {
    const parents = people.filter(p => p.gender === 'm' && p.children?.includes(child));
    assert(people.find(p => p.id === child)?.father === father &&
      parents.length === 1 && parents[0].id === father &&
      parents[0].children.filter(id => id === child).length === 1,
    `Expected reciprocal kinship only for ${father} → ${child}`);
  }
  const links = relations.filter(r => r.kind === 'parent' && r.to === to && r.role === 'father');
  assert(links.length === 1 && links[0].from === from &&
    links[0].authority === 'curated-v1-explicit-field' &&
    links[0].evidence.refsStatus === 'editorially-reviewed' &&
    links[0].evidence.directScripture === true && links[0].evidence.refs.includes(ref),
  `Missing unique biblical father for ${child} (${ref})`);
}
const amramMarriage = relations.find(relation =>
  relation.kind === 'spouse' && relation.from === personId('amram') && relation.to === personId('jochebed'));
assert(amramMarriage?.evidence.refsStatus === 'editorially-reviewed' &&
  amramMarriage.evidence.directScripture === true &&
  amramMarriage.evidence.refs.includes('Исх 6:20'),
'Amram/Jochebed marriage must carry direct textual evidence');
const rahabSalmon = relations.find(relation =>
  relation.kind === 'spouse' && relation.from === personId('rahab') && relation.to === personId('salmon'));
assert(rahabSalmon?.evidence.refsStatus === 'relation-level-review-pending' &&
  rahabSalmon.evidence.directScripture === null,
'Rahab/Salmon marriage must remain pending: Matthew 1:5 does not state a marriage');
assert(!relations.some(relation => relation.kind === 'spouse' &&
  ((relation.from === personId('tamar') && relation.to === personId('judah')) ||
   (relation.from === personId('judah') && relation.to === personId('tamar')))),
'Tamar/Judah must not produce a spouse relation');

const josephJesus = runtimeRelations.find(relation =>
  relation.kind === 'legal-parent' && relation.from === 'joseph_nt' && relation.to === 'jesus');
assert(josephJesus, 'Joseph→Jesus runtime legal relation missing');
assert(josephJesus.evidence.directScripture === true &&
  josephJesus.evidence.biology === 'non-biological',
'Joseph→Jesus runtime evidence lost direct/non-biological qualification');
assert(josephJesus.textualAssertions.length === 2,
  'Joseph→Jesus should retain both Matthew and Luke textual adjacencies');

const heliMary = runtimeRelations.find(relation =>
  relation.kind === 'parent' && relation.from === 'heli_lk' && relation.to === 'mary');
assert(heliMary, 'Heli→Mary runtime relation evidence missing');
assert(heliMary.evidence.assertion === 'editorial-harmonization' &&
  heliMary.evidence.directScripture === false &&
  heliMary.evidence.confidence === 'disputed',
'Heli→Mary runtime evidence lost harmonization/disputed qualification');
assert(heliMary.textualAssertions.length === 0,
  'Heli→Mary must not gain a Gospel textual adjacency');

const abrahamIsaac = runtimeRelations.find(relation =>
  relation.kind === 'parent' && relation.from === 'abram' && relation.to === 'isaac');
assert(abrahamIsaac, 'Abraham->Isaac runtime relation evidence missing');
assert(abrahamIsaac.evidence.refsStatus === 'editorially-reviewed' &&
  abrahamIsaac.evidence.directScripture === true &&
  abrahamIsaac.evidence.assertion === 'explicit-genealogical-text',
'Abraham->Isaac must expose the certified Matthew genealogical-text evidence');
assert(abrahamIsaac.textualAssertions.length >= 1,
  'Abraham->Isaac should expose Gospel textual adjacency context');

// Keep a real pending relation as the fail-closed runtime witness. Adam->Seth
// has Gospel adjacency context, but no relation-level annotation has qualified
// that adjacency as direct family evidence.
const adamSeth = runtimeRelations.find(relation =>
  relation.kind === 'parent' && relation.from === 'adam' && relation.to === 'seth');
assert(adamSeth, 'Adam->Seth runtime relation evidence missing');
assert(adamSeth.evidence.refsStatus === 'relation-level-review-pending' &&
  adamSeth.evidence.directScripture === null,
'Pending Adam->Seth evidence was over-promoted');
assert(adamSeth.textualAssertions.length >= 1,
  'Adam->Seth should retain Gospel textual adjacency context without treating adjacency as proof');

// Derive the receipt from what the adapter actually produced. This used to be the
// literal 171 while the assertion above required 170, so the machine-readable
// summary contradicted the check that had just passed in the same run.
const materializedParentRelations = adapted.reduce(
  (n, p) => n + Number(Boolean(p.father)) + Number(Boolean(p.mother)), 0);

// Patriarchal MT chronology contract (Gen 11:26,32; 12:4; Acts 7:4; Gen 17:17; 21:5; 25:26; 47:9,28):
// Terah began fathering sons at 70 (birth 1878, death 2083 at 205), and Abram left Haran at 75
// after Terah died -> Abram birth = 2008 AM (not 1948 AM). Keep era boundaries and v2 chronology aligned.
const chronologyAnchor = id => chronology.anchors?.find(entry => entry.id === id)?.am;
const chronologyEra = id => chronology.eraSpans?.find(entry => entry.id === id);
const legacyEra = id => legacy.eras?.find(entry => entry.id === id);

const terah = byId.get('terah');
const abram = byId.get('abram');
const sarah = byId.get('sarah');
const isaac = byId.get('isaac');
const jacob = byId.get('jacob');

assert(terah?.chronology?.mt?.ageAtSon === 70 &&
  terah.chronology.mt.birthAM === 1878 &&
  terah.chronology.mt.deathAM === 2083 &&
  terah.chronology.mt.lifespan === 205,
'Terah MT chronology must remain 1878–2083 AM (ageAtSon=70, lifespan=205)');
assert(abram?.chronology?.mt?.birthAM === 2008 &&
  abram.chronology.mt.deathAM === 2183 &&
  abram.chronology.mt.ageAtSon === 100 &&
  abram.chronology.mt.lifespan === 175 &&
  abram.chronology.mt.birthAM + 75 === terah.chronology.mt.deathAM,
'Abram MT chronology must be 2008–2183 AM (born when Terah was 130; left Haran at 75 after Terah died at 2083 AM)');
assert(sarah?.chronology?.mt?.birthAM === 2018 &&
  sarah.chronology.mt.deathAM === 2145 &&
  sarah.chronology.mt.lifespan === 127 &&
  sarah.chronology.mt.birthAM === abram.chronology.mt.birthAM + 10,
'Sarah MT chronology must be 2018–2145 AM (10 years younger than Abraham, died at 127)');
assert(isaac?.chronology?.mt?.birthAM === 2108 &&
  isaac.chronology.mt.deathAM === 2288 &&
  isaac.chronology.mt.ageAtSon === 60 &&
  isaac.chronology.mt.lifespan === 180 &&
  isaac.chronology.mt.birthAM === abram.chronology.mt.birthAM + abram.chronology.mt.ageAtSon,
'Isaac MT chronology must be 2108–2288 AM (born when Abraham was 100, died at 180)');
assert(jacob?.chronology?.mt?.birthAM === 2168 &&
  jacob.chronology.mt.deathAM === 2315 &&
  jacob.chronology.mt.lifespan === 147 &&
  jacob.chronology.mt.birthAM === isaac.chronology.mt.birthAM + isaac.chronology.mt.ageAtSon,
'Jacob MT chronology must be 2168–2315 AM (born when Isaac was 60, died at 147)');

assert(chronologyAnchor('abraham-birth') === abram.chronology.mt.birthAM &&
  chronologyAnchor('covenant') === abram.chronology.mt.birthAM + 75 &&
  chronologyAnchor('jacob-egypt') === jacob.chronology.mt.birthAM + 130,
'Patriarch runtime chronology drifted from data/genealogy/v2/chronology.json anchors');
assert(legacyEra('postdiluvian')?.amEnd === 2008 &&
  legacyEra('patriarchs')?.amStart === 2008 &&
  legacyEra('patriarchs')?.amEnd === 2315 &&
  chronologyEra('postdiluvian')?.amTo === legacyEra('postdiluvian')?.amEnd &&
  chronologyEra('patriarchs')?.amFrom === legacyEra('patriarchs')?.amStart,
'Genealogy v1 era boundaries must match v2 chronology (postdiluvian -> 2008, patriarchs 2008–2315)');

for (const person of adapted) {
  const mt = person.chronology?.mt;
  if (mt?.birthAM !== undefined && mt?.lifespan !== undefined && mt?.deathAM !== undefined) {
    assert(mt.birthAM + mt.lifespan === mt.deathAM,
      `Arithmetic chronology mismatch for ${person.id}: ${mt.birthAM} + ${mt.lifespan} !== ${mt.deathAM}`);
  }
}

console.log(JSON.stringify({
  status: 'genealogy-publishable-runtime-parity-ok',
  persons: adapted.length,
  materializedParentRelations,
  reviewedChildrenIndexParentRelations: acceptedMothers.size,
  evidenceOnlyParentRelations: 0,
  reciprocalSpouseRelations: authorityCounts['curated-v1-reciprocal-spouse'],
  nonTopologicalLegalRelations: authorityCounts['explicit-qualified-textual-annotation'],
  runtimeRelationEvidence: runtimeRelations.length,
  josephJesusTextualAssertions: josephJesus.textualAssertions.length,
  abrahamIsaacTextualAssertions: abrahamIsaac.textualAssertions.length,
  adamSethTextualAssertions: adamSeth.textualAssertions.length,
}, null, 2));
