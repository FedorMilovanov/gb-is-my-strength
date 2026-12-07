/**
 * relation-type.mjs — cross-type relation invariants for the publishable projection.
 *
 * The curated v1 corpus stores kinship as flat per-person fields
 * (`father`, `mother`, `spouse[]`, `children[]`). Nothing in the pipeline
 * compares those spaces with each other, so a single stray entry in
 * `children[]` next to a legitimate `spouse[]` publishes "the same man is both
 * the mother's son and the mother's husband".
 *
 * Verified on Product 642b615fe0de (2026-12-05): `rahab--jos-2-1` is emitted as
 * both `parent/mother` and `spouse` of `salmon--rut-4-20`, and
 * `jochebed--exo-6-20` is emitted as `parent/mother` of her own husband
 * `amram--exo-6-18`. Every existing contract stayed green: the publishable
 * audit keys relations by `${kind}:${from}->${to}`, so two rows of different
 * kinds never collide, and the runtime guard compares per-person fields with
 * the very v1 that carries the contradiction.
 *
 * This module holds the shared invariant so the generator and the standalone
 * contract prove exactly the same rule.
 */

function pairKey(from, to) {
  return [from, to].sort().join('|');
}

/**
 * Return every pair that is asserted both as a parent relation and as a spouse
 * relation. An empty array means the relation space is type-consistent.
 *
 * `legal-parent` is intentionally excluded: it is a distinct, explicitly
 * qualified relation kind and is never materialized as biological parentage.
 */
export function findCrossTypePairConflicts(relations) {
  if (!Array.isArray(relations)) {
    throw new Error('findCrossTypePairConflicts requires a relations array');
  }

  const parentPairs = new Set();
  for (const relation of relations) {
    if (!relation || relation.kind !== 'parent') continue;
    parentPairs.add(pairKey(relation.from, relation.to));
  }

  const conflicts = [];
  for (const relation of relations) {
    if (!relation || relation.kind !== 'spouse') continue;
    const key = pairKey(relation.from, relation.to);
    if (parentPairs.has(key)) conflicts.push(key);
  }

  return [...new Set(conflicts)].sort();
}

/**
 * Fail-closed variant used by the projection generator.
 */
export function assertNoCrossTypePairs(relations) {
  const conflicts = findCrossTypePairConflicts(relations);
  if (conflicts.length > 0) {
    throw new Error(
      `Relation type conflict: a spouse pair is also a parent pair: ${conflicts.join(', ')}`,
    );
  }
  return { checkedPairs: relations.filter(r => r.kind === 'parent' || r.kind === 'spouse').length };
}

/**
 * Return every spouse pair in which one partner is a genealogical descendant of
 * the other, at *any* depth.
 *
 * Why this is separate from `findCrossTypePairConflicts`: that check compares
 * pairs, so it only catches the defect when the same two people are asserted as
 * a direct parent pair *and* as spouses. A person added to a grandparent's
 * `children[]` by mistake is invisible to it, yet publishing "X is the husband
 * of his own great-grandmother" is the same class of corruption and reaches
 * the reader card just as plainly.
 *
 * A spouse pair is therefore rejected when a directed parent path exists in
 * either direction. Direction matters: only `parent` edges are traversed, and
 * `legal-parent` is excluded for the same reason as above (it is a qualified,
 * non-biological kind and must not imply descent on its own).
 */
export function findAncestorSpouseConflicts(relations) {
  if (!Array.isArray(relations)) {
    throw new Error('findAncestorSpouseConflicts requires a relations array');
  }

  const children = new Map();
  for (const relation of relations) {
    if (!relation || relation.kind !== 'parent') continue;
    if (!children.has(relation.from)) children.set(relation.from, []);
    children.get(relation.from).push(relation.to);
  }

  const isDescendantOf = (candidate, ancestor) => {
    const stack = [ancestor];
    const seen = new Set();
    while (stack.length > 0) {
      const node = stack.pop();
      if (seen.has(node)) continue;
      seen.add(node);
      for (const child of children.get(node) || []) {
        if (child === candidate) return true;
        stack.push(child);
      }
    }
    return false;
  };

  const conflicts = [];
  for (const relation of relations) {
    if (!relation || relation.kind !== 'spouse') continue;
    if (isDescendantOf(relation.to, relation.from)) {
      conflicts.push(`${relation.from}>${relation.to}`);
    } else if (isDescendantOf(relation.from, relation.to)) {
      conflicts.push(`${relation.to}>${relation.from}`);
    }
  }

  return [...new Set(conflicts)].sort();
}

/**
 * Fail-closed variant used by the projection generator.
 */
export function assertNoAncestorSpouses(relations) {
  const conflicts = findAncestorSpouseConflicts(relations);
  if (conflicts.length > 0) {
    throw new Error(
      `Relation type conflict: a spouse is a descendant of their partner: ${conflicts.join(', ')}`,
    );
  }
  return { spousePairsChecked: relations.filter(r => r.kind === 'spouse').length };
}

/**
 * The set of relation kinds this repository publishes. Any other value is a
 * typo or an unmodelled relation, and must fail loudly rather than be silently
 * ignored by every invariant below.
 *
 * Measured on the real #2450 head: relabelling one `parent` edge to `parrent`
 * left `findCrossTypePairConflicts`, `findAncestorSpouseConflicts` and the
 * generator all green — the pair simply stopped being a parent for every check.
 * The only thing that reacted was a `meta` count mismatch in
 * genealogy-v2-publishable-audit.mjs, which is incidental: it reports
 * "parent relation count drift", not "unknown kind", and would not fire at all
 * if the projection were regenerated after the typo.
 */
export const RELATION_KINDS = Object.freeze(['parent', 'spouse', 'legal-parent']);

/** Roles permitted per kind; `null` is the legitimate "no role" for spouse. */
const ROLES_BY_KIND = Object.freeze({
  parent: new Set(['father', 'mother']),
  spouse: new Set([null, undefined]),
  'legal-parent': new Set(['legal-father']),
});

export function findUnknownRelationKinds(relations) {
  if (!Array.isArray(relations)) {
    throw new Error('findUnknownRelationKinds requires a relations array');
  }
  const allowed = new Set(RELATION_KINDS);
  const unknown = relations
    .filter(relation => !relation || !allowed.has(relation.kind))
    .map(relation => `${String(relation?.kind)}:${relation?.from}->${relation?.to}`);
  return [...new Set(unknown)].sort();
}

export function findInvalidRelationRoles(relations) {
  if (!Array.isArray(relations)) {
    throw new Error('findInvalidRelationRoles requires a relations array');
  }
  const invalid = [];
  for (const relation of relations) {
    if (!relation || !RELATION_KINDS.includes(relation.kind)) continue;
    const roles = ROLES_BY_KIND[relation.kind];
    if (!roles.has(relation.role)) {
      invalid.push(`${relation.kind}/${String(relation.role)}:${relation.from}->${relation.to}`);
    }
  }
  return [...new Set(invalid)].sort();
}

/** Fail-closed variant used by the projection generator. */
export function assertKnownRelationVocabulary(relations) {
  if (!Array.isArray(relations)) {
    throw new Error('assertKnownRelationVocabulary requires a relations array');
  }
  const unknown = findUnknownRelationKinds(relations);
  if (unknown.length > 0) {
    throw new Error(`Unknown relation kind (not in ${RELATION_KINDS.join('|')}): ${unknown.join(', ')}`);
  }
  const badRoles = findInvalidRelationRoles(relations);
  if (badRoles.length > 0) {
    throw new Error(`Invalid relation role for its kind: ${badRoles.join(', ')}`);
  }
  return { relationKinds: RELATION_KINDS.length, checkedRelations: relations.length };
}

/**
 * Return every parent relation whose role disagrees with the person's gender.
 *
 * The corpus stores `gender` as a closed two-value vocabulary (`m` / `f`), and
 * the role on a parent edge is a gendered claim: `father`/`legal-father` assert
 * a male parent, `mother` a female one. Nothing in the pipeline compared the
 * two. Measured on both `main` and the real #2450 head: zero violations today,
 * so this is a guard against a class that the data is currently clean for —
 * recorded as such rather than as a fixed defect.
 *
 * A missing or unknown gender is reported separately instead of being treated as
 * a mismatch, so that an incomplete record does not masquerade as a contradiction.
 */
const GENDERED_PARENT_ROLES = Object.freeze({
  father: 'm',
  'legal-father': 'm',
  mother: 'f',
});

export function findRoleGenderMismatches(relations, genderById) {
  if (!Array.isArray(relations)) {
    throw new Error('findRoleGenderMismatches requires a relations array');
  }
  if (!(genderById instanceof Map)) {
    throw new Error('findRoleGenderMismatches requires a gender Map');
  }
  const mismatches = [];
  const unknown = [];
  for (const relation of relations) {
    if (!relation || (relation.kind !== 'parent' && relation.kind !== 'legal-parent')) continue;
    const expected = GENDERED_PARENT_ROLES[relation.role];
    if (expected === undefined) continue;
    const actual = genderById.get(relation.from);
    const label = `${relation.role}:${relation.from}->${relation.to}`;
    if (actual === undefined || actual === null) {
      unknown.push(label);
    } else if (actual !== expected) {
      mismatches.push(`${label} (role implies ${expected}, person is ${actual})`);
    }
  }
  return {
    mismatches: [...new Set(mismatches)].sort(),
    unknownGender: [...new Set(unknown)].sort(),
  };
}

/** Fail-closed variant used by the projection generator. */
export function assertRoleGenderConsistency(relations, genderById) {
  const { mismatches, unknownGender } = findRoleGenderMismatches(relations, genderById);
  if (mismatches.length > 0) {
    throw new Error(`Relation role contradicts person gender: ${mismatches.join(', ')}`);
  }
  if (unknownGender.length > 0) {
    throw new Error(`Gendered parent role on a person without gender: ${unknownGender.join(', ')}`);
  }
  return { genderedParentRolesChecked: relations.filter(r => GENDERED_PARENT_ROLES[r.role] !== undefined).length };
}
