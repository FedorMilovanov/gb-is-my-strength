# A07 — public `/data` surface census, and three dispositions of earlier A07 findings

**Date:** 2026-12-17
**Product anchor:** `e86fac109c7d6888d60c0e4c47925e387daf42ca` (`main` == `origin/main`, `fix(release): verify live service worker generation before promotion (#2577)`)
**Build:** production-like `dist` from that exact SHA — `npm ci --ignore-scripts` + `npm run strangler:build:production-like`, Node `v24.24.0`, exit 0
**AuditRepo branch:** `arena/d381e0c7-auditrepo`
**Product lane:** `arena/d381e0c7-gb-is-my-strength` (A07 SIFT), record `audit/arena-cohort/2026-12-05/A07-SIFT.md` §CA–§CC

No Product mutation. No live/production claim: the sandbox has no network route to `gospod-bog.ru`
(`SSL_ERROR_SYSCALL` on connect), so every number below is a local exact-SHA build witness, not live bytes.

## 1. Admission: `GBS-DATA-SURFACE-DEAD-AND-DRAFT-PUBLICATION`

### Mechanism

`scripts/copy-legacy-to-dist.js` keeps `data` inside `PUBLIC_DIRS` and copies the directory wholesale.
The only exclusions are `data/bible` (the single entry of `INTERNAL_SOURCE_DIRS`) and the `**/build/`
and `**/research/` subtrees. There is no "does anything consume this file" test anywhere in the
publication step. `robots.txt` then states `Allow: /data/*.json` explicitly, so the whole copy is
crawl-permitted by policy rather than by accident.

Repository `data/`: 655 files / 17 677 792 B. Shipped `dist/data`: **561 files / 8 822 347 B**
(`data/bible` 47 files / 6 505 296 B excluded; 49 genealogy `build/`+`research/` files excluded;
`scripture-search-index.json` transformed 4 504 100 → 3 537 815 B by `public-scripture-index.js`).
Two files exist only in `dist`: `relations.compiled.json` (an Astro endpoint, consumed) and
`note-registry.json` (307 441 B, produced for `print-pagination-contract.mjs`, consumed by no page).

### Census of the 561 shipped files at this anchor

Consumer signal searched in the shipped HTML/JS/JSON/txt/xml corpus (`dist/data` itself excluded):
literal `/data/<file>`; parent-directory path for nested files; bare file name; nothing at all.
Cross-checked against every `fetch(...)` in `js/` and `_astro/`, `sw.js`, `llms.txt`, `sitemap.xml`
and `<link rel=preload>`; then against every mention in the build code (`scripts/`, `src/`, `tests/`, `config/`).

| Signal | Files | Bytes | Share of `/data` bytes |
|---|---:|---:|---:|
| fetched by the built site (`/data/<file>` literal) | **8** | 4 114 587 | 46.6 % |
| file name only | 5 | 226 605 | 2.6 % |
| no consumer signal | **548** | 4 481 155 | **50.8 %** |

The eight consumed files are exhaustive and all live in `js/*.js`:
`scripture-search-index.json` (3 537 815), `glossary.json` (229 832), `relations.compiled.json` (176 372),
`search-manifest.json` (105 999), `original-words.json` (26 834), `links-graph.json` (21 247),
`series.json` (14 611), `glossary-policy.json` (1 877).

Inside the 548 unread files:

- **101 files / 3 807 582 B** are at least named by build code — almost all of it the genealogy pipeline;
- **447 files / 673 573 B** are named nowhere at all, in runtime or in build.

Largest unread groups: `data/genealogy/**` — **21 files / 3 189 008 B (100 % unread)**, including
`v2/persons.json` (1 780 010 B, 3 056 persons, each with `description`) and `v2/edges.json`
(228 501 B, 2 053 edges); `data/atlas/**` — 339 files / 513 138 B, including `places-draft.json`
(175 931 B, self-named draft); `route-profiles/**` — 117 files / 107 992 B.
**31 files / 390 880 B** carry internal-artifact names (baseline / inventory / roadmap / matrix /
wave / draft / migration / provenance).

### Why this is necessary rather than cosmetic

`data/genealogy/v2/meta.json` states `status: "phase1-draft — НЕ подключать в рантайм до
exit-критериев Phase 1"` and `counts: {persons: 3056, isolatedPersons: 982}`.
The Product deliberately gates publication through a closed curated projection:
`v2/publishable/` holds **154 of 3 056 persons (5.0 %)**, and `/rodosloviye/` renders exactly that
154-person projection (verified by decoding the shipped island props at this anchor: 154 persons,
181 relations, 170 parent edges, one connected component, zero dangling parents, byte-identical to
the adapter output). The reader-facing gate therefore exists and works. The file layer has no gate at
all: `/data/genealogy/v2/persons.json` publishes the whole 3 056-person corpus, and `robots.txt`
invites crawlers to it. The same asymmetry ships an unused draft atlas file and 31 internal artifacts.
Secondary cost: 4.48 MB — over half of `/data` — is dead weight in every deployment.

### Closure boundary

Decide and enforce the public `/data` boundary: either an explicit allowlist/projection for what ships
(keeping the eight consumed files plus whatever is deliberately public) or a recorded owner decision
that the raw corpus is intentionally published. Closure needs a build-time gate that fails when a
shipped `data/**` file has neither a consumer nor an allowlist entry, plus `robots.txt` agreement with
that decision. Acceptable smaller closures are allowed per MASTER practice, but the raw-corpus question
must be answered rather than silently inherited.

## 2. Dispositions of earlier A07 findings at the same anchor

These are recorded so they are not re-filed. None of them is admitted.

### 2.1 `karty/avraam` `byPlace.carchemish` — **FALSE-POSITIVE as a reader defect**

Rounds 65/69 of the A07 lane reported a "phantom anchor that ships to readers" and implied the
`euphrates-corridor-context` card never displays. That implication is wrong and is retracted here.

At this anchor the shipped projection carries `byPlace.carchemish = ['euphrates-corridor-context']`
while `karty/avraam/route.json` has 22 places and none is `carchemish`. But the registry claim is
`places: ["ur","mari","carchemish","harran"]`, and `ur`, `mari` and `harran` **are** on the route:
`byPlace.ur`, `byPlace.mari` and `byPlace.harran` each contain the same claim, and
`map-engine.js:3227 _archProjectionCards(placeId)` renders `mapCards` + `byPlace[placeId]` when the
reader opens one of those places. The card is reachable three times over.

`open(id)` returns early for ids absent from `route.places` and `byPlace` has exactly one consumer,
so the `carchemish` bucket is unreachable — but it is **dead payload, not a lost card**: 916 B out of
a 32 422 B projection. The correct disposition is a cosmetic payload redundancy (and one stale
registry place reference), not a reader-facing defect, and no repair is admitted. What remains valid
from the earlier report is only "an unreachable key ships in the payload".

### 2.2 `/karty/nachalo/` metadata without a page — **by design**

`dist/karty/nachalo/` contains `route.json` and no `index.html`. Its `publication` block is
`{status: "draft", indexable: false, sitemap: false, llms: false, pagefind: false, hub: "withheld",
note: "Лист-пролог; ждёт G9 владельца"}` — every discovery surface is closed by the route's own
registry entry, and the built site contains **no inbound reference** to `/karty/nachalo/` among
22 086 internal references across 120 pages. The route is not reachable by a reader and is not
advertised to crawlers; the 404 is deliberate. Not a defect.

### 2.3 PR #2445 index drift — **STALE-ON-CURRENT-HEAD**

The earlier finding was that merging #2445 would redden the scripture-occurrence index gate
(+5 references / +6 occurrences). The PR was **closed unmerged on 2026-12-15** (MAX ATLAS handoff,
`closedAt 2026-12-15T14:56:12Z`, no merge commit), so the drift is not reachable from any open PR.
At this anchor `data/scripture-search-index.json` is unchanged and the build's `--check` is clean.
The finding is closed with the PR, not fixed.

## 3. Boundaries of this evidence

- One exact-SHA local build, one census pass, plus the source mechanism quoted above. No browser, no
  live host, no crawl of production. The `/data` exposure of the live site is **not** verified here;
  only the `dist` that this SHA produces is.
- The census counts a file as consumed only when the shipped code contains a literal path, a parent
  directory (nested files only) or the bare name. A consumer that builds a `/data/...` URL from a
  variable without any literal would be missed; none was found in `js/` or `_astro/`, and the eight
  identified files account for every `fetch()` of a `/data/` URL in the built site.
- Adjacent active work: Product PR #2536 (G09 SVG-first spatial atlas) rewrites the genealogy view and
  would change the reader-side half of this picture if merged. This evidence is bounded to
  `e86fac109` and does not predict that candidate.

## 4. Reproduction

Product lane `arena/d381e0c7-gb-is-my-strength`, `audit/arena-cohort/2026-12-05/`:

```text
a07-data-surface-census.mjs   --dist=<dist> --repo=<build tree> [--json]
a07-link-integrity.mjs        --dist=<dist> [--check-hash] [--json]
a07-seo-surface.mjs           --dist=<dist> [--json]
a07-rodosloviye-arrival.mjs   --dist=<dist> --root=<build tree> [--json]
```

Receipt: `../reverify/evidence/2026-12-17-a07-data-surface.jsonl`.
