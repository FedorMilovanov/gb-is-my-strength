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
