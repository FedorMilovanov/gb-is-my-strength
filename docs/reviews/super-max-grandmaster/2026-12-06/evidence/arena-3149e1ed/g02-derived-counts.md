# #2447's stale counts — three, not one — and a patch that removes all three

**Lane:** `arena-3149e1ed` · **Target:** #2447 @ `d967aeb45`
**File:** `scripts/genealogy-publishable-runtime-contract.mjs`
**Status:** handoff patch, not applied by me. The file is touched by **both** #2447
and #2450, so editing it would violate lane ownership twice over.

---

## 1. What was wrong

The earlier report (`blocking-pr2447-vs-pr2450.md`) named `159` and `171`.
Measuring the full composition found a **third**: `9`.

| line | assertion | value on main / #2447 | value after #2450 |
|---|---|---|---|
| 123 | `curated-v1-explicit-field ===` | **159** | 158 |
| 136 | `curated-v1-reciprocal-spouse ===` | **9** | 10 |
| 140 | materialized parent links `===` | **171** | 170 |

`git diff <merge-base> d967aeb45` confirms **#2447 itself introduces the `171`**
and leaves `159`/`9` alone. So all three travel with #2447 into whatever corpus
it lands on.

## 2. Why re-guessing the numbers is the wrong fix

Changing `171 → 170` alone still fails on line 123. Changing all three to
post-#2450 values makes #2447 red **before** #2450 lands. There is no set of
literals that is correct in both states — which is the definition of a constant
that should not be a constant.

## 3. What the patch does

Derives all three from the data the contract already reads:

```js
const explicitParentFieldCount = relations.filter(
  (relation) => relation.kind === 'parent' &&
    relation.authority === 'curated-v1-explicit-field'
).length;

const reciprocalSpouseCount = relations.filter(
  (relation) => relation.authority === 'curated-v1-reciprocal-spouse'
).length;

// children-index rows count only if the adapter actually materialized them —
// derived from the OUTPUT, not from the relation list.
const admittedChildrenIndexLinks = relations.filter((relation) => { ... }).length;

const expectedMaterializedLinks = explicitParentFieldCount + admittedChildrenIndexLinks;
```

The assertions keep their messages and their fail-closed behaviour: a change in
the authority vocabulary still produces a count mismatch. What disappears is the
false alarm caused by a legitimate data correction.

## 4. Verification

| scenario | before patch | after patch |
|---|---|---|
| #2447 alone (`d967aeb45`) | exit 0 | **exit 0** |
| #2450 data + #2447 adapter | exit 1 `Explicit curated parent authority count drift` | **exit 0** |
| #2450 data + #2447 adapter, one children-index row mislabelled | — | **exit 1** `Reviewed children-index relation count drift` |

The third row is the negative control: deriving the number must not make the
check toothless. It does not.

`git apply --check` on `d967aeb45`: **CLEAN**. On `430e55722` it does not apply —
correctly, because #2450 already rewrites those same lines to post-correction
literals; the patch is only meaningful for #2447.

## 5. Two mistakes made while building this, both caught

- Assumed the adapter returned `childrenIndexAdmitted`. It does not — a
  `ReferenceError` at runtime exposed the invention. Replaced with a derivation
  from `adaptPublishableGenealogy`'s actual output.
- Used `persons` where the contract binds `publishablePersons`. ReferenceError
  again. Both were caught because the script was run, not reasoned about.

## 6. Recommendation

Apply this to **#2447** before merging it, then land #2450. Any other order
leaves one of the two red. The alternative — landing #2450 first and rebasing
#2447 — reaches the same place; the patch just makes #2447 order-independent.
