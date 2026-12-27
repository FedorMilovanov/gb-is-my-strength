# Genealogy etymology — first-match-wins attaches research to the wrong person

Measured on `origin/main = b52713ce7`. Read-only analysis of
`data/genealogy/v2/` and of the **shipped** artifact
`dist/data/genealogy/v2/name-etymology.json` produced by
`strangler:build:production-like`.

## The mechanism

`scripts/genealogy-build/apply-etymology-research.mjs` on main builds

```js
for (const p of parr) if (p.en && p.key && !enToKey.has(p.en)) enToKey.set(p.en, p.key);
```

so for a name shared by several persons the **first person in `persons.json`
silently wins**, unless the batch name appears in `KEY_OVERRIDES`. The same file
already contains 28 such overrides — the authors knew about homonyms; the gap
is that anything missed falls through with no warning.

## The size of it

| Metric | Value |
|---|---|
| persons | 3 056 |
| distinct `en` names | 1 759 |
| names with more than one person | **483** (max 29 homonyms for one name) |
| etymology batch entries (18 files) | 213 |
| resolved through `KEY_OVERRIDES` | 28 |
| **resolved as "first homonym"** | **65 (30 %)** |
| unresolvable | 0 |

Samples of the 65: `James → James@Mat.4.21 (first of 4)`,
`Joab → Joab@1Sa.26.6 (first of 4)`, `Eliakim → Eliakim@2Ki.18.18 (first of 4)`,
`Lamech → Lamech@Gen.4.18`, `Mahalalel → Mahalalel@Gen.5.12`.

## The proven error (it reaches the product)

`data/genealogy/v2/research/etymology/antediluvian.json` entry for **Enoch**
carries the note «От חָנַךְ «посвящать, обучать». «Ходил Енох пред Богом; и не
стало его…»» — that quotation is **Genesis 5:24**, about Enoch the seventh from
Adam. The shipped artifact attaches it to Cain's son:

```
Enoch@Gen.4.17 | посвящённый, наставленный | От חָנַךְ «посвящать, обучать». «Ходил Енох пред Богом; и не
Enoch@Gen.5.18 | посвящённый, наученный     | (пусто)
```

So the wrong person carries the research and the right person carries a
different value with no note. This is a data-integrity defect in a shipped
asset, not a cosmetic one.

## Disposition

- Fix exists: PR **#2444** (`lane/genealogy-etymology-identity-20261205`) rejects
  ambiguous matches with a candidate list, pins
  `['antediluvian.json:Enoch', 'Enoch@Gen.5.18']`, and adds
  `scripts/genealogy-build/test-etymology-import.mjs`.
- **Not merged and not closed by me.** The PR is a draft inside the genealogy
  lane; its 2026-12-06 handoff note names `arena-3149e1ed` as implementer and
  GENEALOGY MAX / #2456 as coordinator, and ASTRO MAX's genealogy rework is
  active. Landing it is the owner's call — competing edits in that lane are
  exactly what the standing instruction forbids.
- Impact measurement was posted to the PR as a comment
  (`#issuecomment-8133602289`) so the owner can decide with the numbers.

## Reproduction

```
node /tmp/ety-audit.mjs     # 483 homonyms, 65 first-wins resolutions of 213
node /tmp/ety-check.mjs     # Enoch/Lamech/James/Joab keys + assigned etymology
python3 -c "import json;d=json.load(open('/tmp/wt-main/dist/data/genealogy/v2/name-etymology.json'))"  # shipped pairs
```
