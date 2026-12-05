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
 *      one pair — so a future `spouse`+`children` typo cannot re-enter green.
 *
 * Read-only: it never regenerates or rewrites the projection.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findCrossTypePairConflicts,
  assertNoCrossTypePairs,
} from './genealogy-build/lib/relation-type.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELATIONS = path.join(ROOT, 'data', 'genealogy', 'v2', 'publishable', 'relations.json');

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
  legalParentExempt: true,
  directionIndependent: true,
}, null, 2));
