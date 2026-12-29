#!/usr/bin/env node
/**
 * genealogy-v2-relation-type-contract.mjs
 *
 * Proves that the published genealogical graph never asserts the same pair as
 * both a parent relation and a spouse relation, and that the rule is a real
 * guard rather than a documentation claim.
 *
 * Why this contract exists (Product 642b615fe0de, 2026-12-05):
 *   - `rahab--jos-2-1` was published as `parent/mother` AND `spouse` of
 *     `salmon--rut-4-20`, so the reader card listed Salmon as Rahab's spouse and
 *     as her son in the same panel;
 *   - `jochebed--exo-6-20` was published as `parent/mother` of her own husband
 *     `amram--exo-6-18`.
 *   genealogy-v2-publishable-audit.mjs keys relations by
 *   `${kind}:${from}->${to}`, so rows of different kinds never collide, and
 *   genealogy-publishable-runtime-contract.mjs compares per-person fields with
 *   the same curated v1 that carries the contradiction. Both stay green.
 *
 * This contract closes that hole from three angles:
 *   1. committed artefacts pass;
 *   2. a known-defect fixture fails (negative witness);
 *   3. the negative witness is derived from the defect class, not hardcoded to
 *      one pair — so a future `spouse`+`children` typo cannot re-enter green;
 *   4. the same corruption pushed deeper into `children[]` is rejected too:
 *      the pair check cannot see "spouse is a descendant at depth >= 2", so the
 *      transitive descent invariant is proven separately, together with a
 *      negative control showing that mere shared ancestry (siblings, cousins)
 *      is still allowed.
 *
 * Read-only: it never regenerates or rewrites the projection.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPublishableProjection } from './genealogy-build/lib/publishable-projection.mjs';
import {
  findCrossTypePairConflicts,
  assertNoCrossTypePairs,
  findAncestorSpouseConflicts,
  assertNoAncestorSpouses,
  findUnknownRelationKinds,
  findInvalidRelationRoles,
  RELATION_KINDS,
  findRoleGenderMismatches,
} from './genealogy-build/lib/relation-type.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELATIONS = path.join(ROOT, 'data', 'genealogy', 'v2', 'publishable', 'relations.json');
const PERSONS = path.join(ROOT, 'data', 'genealogy', 'v2', 'publishable', 'persons.json');
const V1_PATH = path.join(ROOT, 'data', 'genealogy', 'genealogy.json');
const V2_DIR = path.join(ROOT, 'data', 'genealogy', 'v2');
const readText = file => fs.readFileSync(file, 'utf8');
const sha256 = value => createHash('sha256').update(value).digest('hex');

const fail = message => { throw new Error(message); };
const assert = (condition, message) => { if (!condition) fail(message); };

const relations = JSON.parse(fs.readFileSync(RELATIONS, 'utf8'));
assert(Array.isArray(relations), 'Publishable relations must be an array');

// --- 1. Shape sanity: the invariant is only meaningful over a real graph ----
const kinds = new Set(relations.map(relation => relation.kind));
for (const required of ['parent', 'spouse']) {
  assert(kinds.has(required), `Publishable graph must contain ${required} relations`);
}

// --- 2. Committed artefacts must be type-consistent -------------------------
const conflicts = findCrossTypePairConflicts(relations);
assert(conflicts.length === 0,
  `Published relation type conflict (a pair is both parent and spouse): ${conflicts.join(', ')}`);

// --- 3. Negative witness: the guard must actually fail ----------------------
// Take a real parent relation and assert the same pair as a spouse. If the
// guard passes, it is a no-op and this contract must fail.
const seed = relations.find(relation => relation.kind === 'parent');
assert(seed, 'Need a parent relation to build the negative witness');

const negativeWitness = [
  ...relations,
  {
    ...seed,
    kind: 'spouse',
    role: undefined,
    authority: 'curated-v1-reciprocal-spouse',
  },
];

let guardRejected = false;
try {
  assertNoCrossTypePairs(negativeWitness);
} catch {
  guardRejected = true;
}
assert(guardRejected,
  'Negative witness was accepted: the cross-type guard does not reject a parent pair asserted as spouse');

// The negative witness must be rejected for the right reason, not by accident.
const detected = findCrossTypePairConflicts(negativeWitness);
assert(detected.length === 1,
  `Negative witness must surface exactly one conflict, got ${JSON.stringify(detected)}`);

// --- 4. Legal parentage stays outside the biological pair space ------------
// `legal-parent` is a qualified, non-biological kind and must not be treated as
// a structural parent here; otherwise Joseph→Jesus would conflict with nothing
// today but would silently couple two independent models tomorrow.
const legalOnly = [
  { kind: 'legal-parent', from: 'a', to: 'b', role: 'legal-father' },
  { kind: 'spouse', from: 'a', to: 'b' },
];
assert(findCrossTypePairConflicts(legalOnly).length === 0,
  'legal-parent must not be treated as a structural parent by the cross-type invariant');

// --- 5. Symmetry: the rule must not depend on relation direction -----------
const reversed = [
  { kind: 'parent', from: 'b', to: 'a', role: 'father' },
  { kind: 'spouse', from: 'a', to: 'b' },
];
assert(findCrossTypePairConflicts(reversed).length === 1,
  'Cross-type invariant must be direction-independent');

// --- 6. Descent invariant: no spouse may descend from their partner ---------
// The pair check above is blind to the same corruption pushed one generation
// deeper: `grandparent.children` wrongly containing a grandchild is not a
// parent/spouse pair collision, yet it publishes "husband of his own
// great-grandmother". This angle proves the transitive rule exists and is real.
assert(findAncestorSpouseConflicts(relations).length === 0,
  `Published spouse is a descendant of their partner: ${findAncestorSpouseConflicts(relations).join(', ')}`);

// Positive control: a two-generation chain must be detected.
const deepWitness = [
  { kind: 'parent', from: 'grandfather', to: 'father', role: 'father' },
  { kind: 'parent', from: 'father', to: 'child', role: 'father' },
  { kind: 'spouse', from: 'grandfather', to: 'child' },
];
const deepDetected = findAncestorSpouseConflicts(deepWitness);
assert(deepDetected.length === 1,
  `Descent invariant must catch a spouse two generations down, got ${JSON.stringify(deepDetected)}`);

// Negative control: siblings and cousins share ancestors but not a descent
// path, so a marriage between them is not a descent violation and must be
// allowed. Without this, the invariant could be "reject any shared ancestor",
// which would block legitimate cousin marriages for the wrong reason.
const siblingSpouses = [
  { kind: 'parent', from: 'parent', to: 'brother', role: 'father' },
  { kind: 'parent', from: 'parent', to: 'sister', role: 'father' },
  { kind: 'spouse', from: 'brother', to: 'sister' },
];
assert(findAncestorSpouseConflicts(siblingSpouses).length === 0,
  'Descent invariant must not reject spouse pairs that merely share an ancestor');

// `legal-parent` must not imply descent on its own.
const legalDescent = [
  { kind: 'legal-parent', from: 'a', to: 'b', role: 'legal-father' },
  { kind: 'spouse', from: 'a', to: 'b' },
];
assert(findAncestorSpouseConflicts(legalDescent).length === 0,
  'legal-parent must not create a descent path for the spouse invariant');

// --- 7. The kind vocabulary is closed ---------------------------------------
// Every invariant above is stated as "for each relation of kind X", so a kind
// that is not in the vocabulary is invisible to all of them. Proven by mutation
// on the real #2450 head: relabelling one parent edge to `parrent` left both
// pair and descent checks green, and only an incidental meta count drift
// reacted. That is the blind spot this angle closes.
assert(findUnknownRelationKinds(relations).length === 0,
  `Unknown relation kind(s) published: ${findUnknownRelationKinds(relations).join(', ')}`);
assert(findInvalidRelationRoles(relations).length === 0,
  `Relation role(s) invalid for their kind: ${findInvalidRelationRoles(relations).join(', ')}`);

// Positive control: an unknown kind must be reported, and must not be reported
// as something else — the message has to name the kind, not a count.
const unknownWitness = [...relations, { kind: 'parrent', from: 'a', to: 'b', role: 'mother' }];
const unknownDetected = findUnknownRelationKinds(unknownWitness);
assert(unknownDetected.length === 1 && unknownDetected[0].startsWith('parrent'),
  `Unknown-kind check must name the offending kind, got ${JSON.stringify(unknownDetected)}`);

// Negative control: the closed set is small on purpose. A plausible-looking new
// kind must still be rejected, otherwise the check is decorative.
assert(findUnknownRelationKinds([{ kind: 'sibling', from: 'a', to: 'b' }]).length === 1,
  'A well-formed but unmodelled kind (sibling) must be rejected, not silently accepted');

// Role check must accept the legitimate role-less spouse and reject a role that
// belongs to a different kind.
assert(findInvalidRelationRoles([{ kind: 'spouse', from: 'a', to: 'b', role: null }]).length === 0,
  'Spouse relations legitimately carry no role');
assert(findInvalidRelationRoles([{ kind: 'parent', from: 'a', to: 'b', role: 'legal-father' }]).length === 1,
  'A parent relation may not carry the legal-father role');

// --- 8. A parent's role must not contradict the parent's own gender ---------
// `father`/`legal-father` assert a male parent and `mother` a female one. The
// published card renders the role, so a contradiction here is not a metadata
// problem: it tells the reader that a woman is the father. Nothing else in the
// pipeline compares role against gender.
const personsRaw = JSON.parse(fs.readFileSync(PERSONS, 'utf8'));
const personList = Array.isArray(personsRaw) ? personsRaw : personsRaw.persons;
assert(Array.isArray(personList), 'Publishable persons must be an array');
const genderById = new Map(personList.map(person => [person.id, person.gender]));

const roleGender = findRoleGenderMismatches(relations, genderById);
assert(roleGender.mismatches.length === 0,
  `Published parent role contradicts person gender: ${roleGender.mismatches.join(', ')}`);
assert(roleGender.unknownGender.length === 0,
  `Published gendered parent role on a person without gender: ${roleGender.unknownGender.join(', ')}`);

// Positive control: a female person asserted as `father` must be caught.
const genderWitness = findRoleGenderMismatches(
  [{ kind: 'parent', from: 'f-person', to: 'child', role: 'father' }],
  new Map([['f-person', 'f']]),
);
assert(genderWitness.mismatches.length === 1,
  `Role/gender check must reject a female father, got ${JSON.stringify(genderWitness)}`);

// Negative control: the mirrored case must be accepted, otherwise the check
// could be "reject everything with a gendered role" and still pass above.
const genderAllowed = findRoleGenderMismatches(
  [{ kind: 'parent', from: 'm-person', to: 'child', role: 'father' },
   { kind: 'parent', from: 'f-person', to: 'child', role: 'mother' }],
  new Map([['m-person', 'm'], ['f-person', 'f']]),
);
assert(genderAllowed.mismatches.length === 0,
  'Role/gender check must accept consistent role and gender pairs');

// A parent with no gender on record is reported separately, not as a mismatch:
// an incomplete record must not masquerade as a contradiction.
const genderUnknown = findRoleGenderMismatches(
  [{ kind: 'parent', from: 'unknown', to: 'child', role: 'mother' }],
  new Map(),
);
assert(genderUnknown.mismatches.length === 0 && genderUnknown.unknownGender.length === 1,
  'A missing gender must be reported as unknown, not as a mismatch');

// --- 9. The guard must be reached by the real builder, not just by this file --
// Every angle above reads the committed JSON. That proves the rule holds for the
// artefacts of one particular run; it does not prove buildPublishableProjection
// itself is fail-closed, because a contract that only reads files can stay green
// while the builder drops the call entirely. This angle therefore drives the real
// builder function and shows it refuses a projection that violates the invariant.
// Read as text and hash exactly the way the real builder entrypoint does, so the
// contract exercises the same call shape rather than an approximation of it.
const rawV1 = readText(V1_PATH);
const rawPersons = readText(path.join(V2_DIR, 'persons.json'));
const rawGospel = readText(path.join(V2_DIR, 'gospel-sequences.json'));
const rawAnnotations = readText(path.join(V2_DIR, 'edge-annotations.json'));
const rawMeta = readText(path.join(V2_DIR, 'meta.json'));
const sourceHashes = {
  curatedV1: sha256(rawV1),
  v2Persons: sha256(rawPersons),
  v2GospelSequences: sha256(rawGospel),
  v2EdgeAnnotations: sha256(rawAnnotations),
  v2Meta: sha256(rawMeta),
};
const buildInput = {
  v1: JSON.parse(rawV1),
  persons: JSON.parse(rawPersons),
  gospelSequences: JSON.parse(rawGospel),
  edgeAnnotations: JSON.parse(rawAnnotations),
  rawMeta: JSON.parse(rawMeta),
  sourceHashes,
};

// Control A: the real builder accepts the real inputs. If this fails, every other
// builder-level result below is meaningless.
const realProjection = buildPublishableProjection(buildInput);
assert(Array.isArray(realProjection.relations) && realProjection.relations.length > 0,
  'Builder must return relations for the committed inputs');

// Control B (W195): a legal-parent annotation whose source is a FEMALE identity
// must be refused. The annotation loop adds `legal-parent` AFTER the relation
// build, and addRelation only checks endpoints and duplicate keys, so this class
// is only caught if the final invariant pass runs on the completed relation set.
const femaleId = personList.find(person => person.gender === 'f')?.id;
assert(femaleId, 'Need a female identity to build the legal-parent witness');
const targetId = 'jesus--isa-7-14';
const legalSeedIndex = buildInput.edgeAnnotations.annotations.findIndex(
  annotation => annotation.kind === 'parent' && annotation.set?.legal === true,
);
assert(legalSeedIndex >= 0, 'Need the real legal-parent annotation as a witness seed');
const legalWitness = {
  ...buildInput,
  edgeAnnotations: {
    ...buildInput.edgeAnnotations,
    annotations: buildInput.edgeAnnotations.annotations.map((annotation, index) =>
      index === legalSeedIndex ? { ...annotation, from: femaleId, to: targetId } : annotation),
  },
};
let legalRejected = false;
let legalMessage = '';
try {
  buildPublishableProjection(legalWitness);
} catch (error) {
  legalRejected = true;
  legalMessage = String(error.message);
}
assert(legalRejected,
  'Builder accepted a legal-father annotation from a female identity: the final invariant pass does not cover relations added by annotations');
assert(/gender|role/i.test(legalMessage),
  `Builder rejected the witness for the wrong reason: ${legalMessage}`);

// Control C: the real legal-parent Joseph -> Jesus must still survive as a
// qualified, non-biological relation. A guard that also rejected the legitimate
// case would be over-broad, and could be "fixed" by widening an exception.
const josephJesus = realProjection.relations.filter(relation =>
  relation.kind === 'legal-parent' &&
  relation.from.startsWith('joseph--') &&
  relation.to === targetId);
assert(josephJesus.length === 1,
  `The legitimate legal-parent Joseph->Jesus relation must survive, got ${josephJesus.length}`);
assert(josephJesus[0].evidence.biology === 'non-biological',
  'Legal parentage must stay non-biological and outside the parent topology');
assert(!realProjection.relations.some(relation =>
  relation.kind === 'parent' && relation.from.startsWith('joseph--') && relation.to === targetId),
  'Legal parentage must not be materialised as a biological parent relation');

const parentCount = relations.filter(relation => relation.kind === 'parent').length;
const spouseCount = relations.filter(relation => relation.kind === 'spouse').length;

console.log(JSON.stringify({
  status: 'genealogy-v2-relation-type-contract-ok',
  relations: relations.length,
  parentRelations: parentCount,
  spouseRelations: spouseCount,
  crossTypeConflicts: conflicts.length,
  negativeWitnessRejected: guardRejected,
  negativeWitnessConflict: detected[0],
  relationKinds: RELATION_KINDS,
  unknownRelationKinds: 0,
  roleGenderMismatches: 0,
  roleGenderUnknown: 0,
  roleGenderFemaleFatherRejected: true,
  roleGenderConsistentAccepted: true,
  builderReached: true,
  builderAcceptedRealInputs: true,
  builderRejectedFemaleLegalFather: true,
  builderLegalParentSurvives: true,
  unknownKindNamedInMessage: true,
  unmodelledKindRejected: true,
  ancestorSpouseConflicts: 0,
  ancestorSpouseDepth2Rejected: true,
  siblingSpousesAllowed: true,
  legalParentExempt: true,
  directionIndependent: true,
}, null, 2));
