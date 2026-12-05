# A04 — MERIDIAN-04: Genealogy identity and etymology PR review

## A. Identity and ownership

- **Agent slot:** A04
- **Call sign:** MERIDIAN-04
- **Assigned specialization:** read-only investigation of genealogy research imports, person identity, ambiguous etymology matches, duplicate records, reproducibility, stable IDs, schemas and negative tests; focus on false confident person matches.
- **Actual repository:** `FedorMilovanov/gb-is-my-strength` (`origin` = `https://github.com/FedorMilovanov/gb-is-my-strength.git`).
- **Actual branch:** `arena/cd6eba69-gb-is-my-strength`, the Arena-provided active branch. It had no remote ref or associated PR at preflight. The branch name is session-provided; ownership is not inferred from its name or Git author.
- **PR number and URL:** draft #2461 — https://github.com/FedorMilovanov/gb-is-my-strength/pull/2461. There was no PR for the current Arena branch at preflight. Existing product PRs #2443, #2444 and #2452 are separate owner-authored PRs; this report does not continue or modify them.
- **Open-work / collision check:** GitHub lists #2443 (nations importer), #2444 (etymology importer), #2452 (etymology data/resolver), #2450 (genealogy evidence/person data), #2456 (genealogy relation contract and A05 report), and #2460 (A01 report) as relevant open work. GitHub shows Fedor Milovanov as author; I do not infer a session/candidate identity from that field. #2452 overlaps the reviewed Product data/scripts; the A04 report path is distinct from the A01/A05 report paths. This lane changes only the unique A04 report file.
- **Base / rollback SHA:** session branch base and investigation anchor `132dcbbeae7bf5d3182d69a8594bd897cca673f6`. At publication preflight, GB `main` was `642b615fe0de2976af3238c75151c97799fd4426`. A scoped tree diff from the investigation anchor to that current `main` showed no changes in the inspected genealogy etymology/person/research/importer/resolver paths. The report remains evidence at the explicit anchors below; it is not a claim that unrelated current `main` was audited.
- **Final head SHA:** the PR's current head is authoritative; see the PR page. A report cannot contain its own final commit hash without changing that hash, so the exact final SHA is supplied in the Arena handoff and GitHub PR metadata.
- **Contributions:** investigation and this report are my work. No implementation was performed. The reviewed PRs are authored by Fedor Milovanov and are not represented as my contributions.

## B. Assignment and actual work

### Assignment

Continue the already-started A04 investigation of Product PRs #2443, #2444 and #2452. Product files are read-only. Report evidence, reproduction, limitations, confirmed and negative findings, and next steps. Do not create a competing implementation or modify another owner's PR.

### Investigated anchors

- Product source/data: `132dcbbeae7bf5d3182d69a8594bd897cca673f6`.
- Product `main` at report preflight: `642b615fe0de2976af3238c75151c97799fd4426`; the scoped diff for the inspected genealogy files was empty relative to the source anchor.
- PR #2443 head: `6e20891f0d4b78bc4585eee5ce8bd14fd8c7d9de`.
- PR #2444 head: `a464f0f46eecb0155995e9e778e4ec3f94b7804f`.
- PR #2452 head: `cbabcd2e17d7562a315dffb7a182d2a681c00311`.
- PRs were OPEN and GitHub reported `BEHIND` at preflight. The three heads and relevant PR check results are recorded in §D.

### Work performed

- Compared the changed files and behavior of the three exact PR heads with the Product source anchor.
- Matched etymology keys against person keys, first references, adjacent same-named people and the local RUSSYN verse text.
- Replayed the exact #2444 importer and #2452 resolver against temporary copies of the inputs; Product files were not used as write targets.
- Counted keyed/duplicate/unkeyed etymology records at base and #2452 head.
- Inspected current repository instructions before creating this report. No changes were made to Product data, generated projections, scripts, tests, `main`, or another PR.

### Exact findings and reproduction

#### Finding 1 — Enoch etymology note describes the other Enoch

- **Source:** `data/genealogy/v2/name-etymology.json`, key `Enoch@Gen.4.17`, lines 1470–1483 at Product anchor `132dcbbeae7bf5d3182d69a8594bd897cca673f6` ([source anchor](https://github.com/FedorMilovanov/gb-is-my-strength/blob/132dcbbeae7bf5d3182d69a8594bd897cca673f6/data/genealogy/v2/name-etymology.json#L1470-L1483)).
- **Actual:** The keyed person has `firstRef` Gen. 4:17 and is the Enoch in Cain's line. Its note quotes and describes Enoch from Gen. 5:24, including the 365-year tradition, then identifies the Cainite Enoch as namesake. `persons.json` contains a separate `Enoch@Gen.5.18` entry.
- **Expected:** The person-keyed record should make the subject explicit and should not store another person's biographical claim as if it were the keyed person's note.
- **Reproduction:** Open the exact source lines; compare the `persons.json` keys/`firstRef`; inspect `data/bible/public-domain-russyn.json` at `books.GEN["4:17"]` and `books.GEN["5:24"]`. The former describes Cain's son; the latter says Enoch walked with God and was taken. The note remains unchanged at #2452 head.
- **Root cause:** Research content is attached under a person key based on namesake-level identity, while no check validates the subject of the note against the keyed person and reference.

#### Finding 2 — Deborah etymology note describes the other Deborah

- **Source:** `data/genealogy/v2/name-etymology.json`, key `Deborah@Gen.35.8`, lines 1585–1599 at the same Product anchor ([source anchor](https://github.com/FedorMilovanov/gb-is-my-strength/blob/132dcbbeae7bf5d3182d69a8594bd897cca673f6/data/genealogy/v2/name-etymology.json#L1585-L1599)).
- **Actual:** `persons.json` has separate `Deborah@Gen.35.8` and `Deborah@Jdg.4.4` records. The former has first reference Gen. 35:8, but its description calls her a prophetess; its etymology note describes the judge from Judg. 4:4 and calls Rebekah's nurse a namesake. The separate judge record is under `Deborah@Jdg.4.4`.
- **Expected:** The note and person description attached to Gen. 35:8 should identify Rebekah's nurse, or explicitly separate namesake/lexical material from person-specific biography.
- **Reproduction:** Compare the two person records and the etymology entry; read `books.GEN["35:8"]` and `books.JDG["4:4"]` in the local RUSSYN corpus. Gen. 35:8 calls Deborah Rebekah's nurse; Judg. 4:4 calls Deborah a prophetess and judge. The etymology entry remains unchanged at #2452 head.
- **Root cause:** Same-name notes/descriptions can be assigned to an exact key without semantic validation that the person's first reference and the note's biography agree.

#### Finding 3 — #2444 fails closed on person selection but reports successful partial import

- **Source:** exact #2444 head, `scripts/genealogy-build/apply-etymology-research.mjs`, key resolver at lines 60–72 and importer/write/report flow at lines 91–114 ([head source](https://github.com/FedorMilovanov/gb-is-my-strength/blob/a464f0f46eecb0155995e9e778e4ec3f94b7804f/scripts/genealogy-build/apply-etymology-research.mjs#L60-L114)).
- **Actual:** Ambiguous names are added to `noKey` and skipped, but the output is written and the command reaches the end with code 0. A replay on temporary copies of the current inputs logged Enoch, Deborah and Lazarus as ambiguous and exited 0.
- **Expected:** Either a partial/HOLD state must be unmistakable to automation and operators, or incomplete joins should return nonzero. This observation does not claim the importer falsely selected one of the ambiguous people.
- **Root cause:** Diagnostics are informational; `noKey` is not connected to process status or a machine-readable completeness result.
- **Reproduction:** Run the exact #2444-head script with the existing research batches and persons on a disposable copy. Observed output lists the three ambiguities and process exit code is `0`. The one-off exact shell command was not retained in the session log; this report records that limitation rather than inventing a command transcript.

#### Finding 4 — #2452 exact-key resolver does not check note subject

- **Source:** exact #2452 head, `scripts/genealogy-build/lib/name-lexicon.mjs` ([head source](https://github.com/FedorMilovanov/gb-is-my-strength/blob/cbabcd2e17d7562a315dffb7a182d2a681c00311/scripts/genealogy-build/lib/name-lexicon.mjs)).
- **Actual:** `indexNameLexicon` validates recognized/unique keys and `resolve(person)` returns the exact-key entry with `scope: person`. Running it against the exact PR data returns both `Enoch@Gen.4.17` and `Deborah@Gen.35.8` as keyed-person entries; the semantic mismatches are preserved.
- **Expected:** Exact keys should establish record identity, but a separate content-level review/negative witness is needed before treating person-specific prose as verified.
- **Root cause:** The schema and resolver validate key membership and record structure, not consistency between prose assertions and person identity.
- **Reproduction:** On temporary copies, load the exact #2452 resolver and call it for those two person records; inspect returned scope and entry. The exact output was `scope: person`; no content warning was emitted.

#### Structural deduplication and negative case

- Parsed base `name-etymology.json`: 256 entries, 253 keyed records, three unkeyed entries, and 11 distinct duplicated keys. Parsed #2452 file: 240 entries, 240 keyed records, no duplicate keys, and three lexical records. These are data-shape counts, not proof that the research content is correct.
- `Lazarus@Luk.16.20` was **not** classified as a confirmed identity error. Its note describes the raising of Lazarus in John 11 and separately says “also the poor Lazarus” from Luke 16:20. That wording can be a namesake/lexical comparison rather than a false assertion that both people are one person.
- The affected records are in raw v2 research data. The genealogy development contract says raw/full corpus and experimental output are not runtime authority and generated projections must be rebuilt by canonical generators. Earlier runtime-boundary checks passed; this investigation does not establish that a user-facing production artifact exposes these specific notes.

### Alternatives and repair boundary considered

- Exact keys are necessary for avoiding first-name/first-match ambiguity, but changing the join algorithm alone cannot repair already misattributed prose.
- Do not patch generated/build artifacts or treat a stricter resolver as an editorial review. Verify the primary source/curated owner for the Deborah description, correct the authoritative source record under its owner, regenerate through the canonical path, and add a negative witness connecting person key/first reference to person-specific statements.
- For #2444, preserve fail-closed identity selection and add an explicit partial/failure contract rather than silently choosing a person.
- No repair was made because the assignment was read-only investigation, and the authoritative upstream for the Deborah description was not established in this pass.

## C. Engineering and research quality

- **Evidence type:** source/data inspection, local corpus text comparison, temporary-copy script replay, PR-diff and CI metadata inspection. No browser, live-site, or production artifact claim is made.
- **Architecture:** raw v2 is research/build input, not by itself runtime authority. Exact-key joins protect identity selection but do not certify research prose. The safe remediation boundary is the authoritative source plus canonical regeneration and a focused negative test.
- **Potential regressions/side effects of a future fix:** changing person keys or source notes can affect generated atlas/search projections; regenerated outputs must be checked for stable IDs, join completeness and unintended projection changes. Making all importer ambiguities fatal could alter batch automation and needs an explicit partial-import contract.
- **Value/cost:** two confirmed attribution inconsistencies and one importer-completion risk. The minimum repair appears editorial/data-owner verification plus a targeted contract, but no size estimate is asserted without locating the upstream source and testing the complete generation path.

## D. Verification evidence

### Exact command evidence performed during the investigation

- `git diff --stat 132dcbbeae7bf5d3182d69a8594bd897cca673f6 origin/main -- data/genealogy/v2/name-etymology.json data/genealogy/v2/persons.json data/genealogy/v2/research/etymology scripts/genealogy-build/apply-etymology-research.mjs scripts/genealogy-build/lib/name-lexicon.mjs scripts/genealogy-build/build-atlas.mjs scripts/genealogy-build/build-graph.mjs` — no relevant-path diff reported between the evidence anchor and current `main` at preflight. This is a scoped freshness check, not a repository-wide audit.
- `gh pr view <number> --json state,headRefOid,baseRefName,mergeStateStatus,statusCheckRollup` for #2443/#2444/#2452 — confirmed OPEN state, heads, `main` base and check conclusions below.
- `git status --short --branch`, `git diff --check` — before report creation, Product branch was clean. Final report-only diff/commit must be rechecked at its own head before claiming delivery.
- RUSSYN inspection used the local JSON at `data/bible/public-domain-russyn.json`, references `GEN 4:17`, `GEN 5:24`, `GEN 35:8`, `JDG 4:4`, `LUK 16:20`, `JHN 11:43–44`. File metadata identifies RUSSYN from eBible.org dated 2022-11-25 and records archive SHA-256 `acd200046b4a4cb9bca8ca375544bc9d58ae10dc64f1862a2b7b73e225931a77`. This checks the local corpus text, not an independent critical-edition collation.
- Temporary-copy PR replays and parsing produced the results in §B. The exact long `node` heredoc transcripts were not retained; no fabricated command string is claimed here. They did not write Product files.

### GitHub workflows / checks on exact PR heads

The following are PR-head checks; they **do not** run against the report-only PR head and must not be represented as validation of this report commit.

| PR / tested head | Workflow / result | Run |
|---|---|---|
| #2443 / `6e20891f0d4b78bc4585eee5ce8bd14fd8c7d9de` | Build and audit production-like candidate — PASS | [47493727454](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493727454) |
| #2443 / same | Build and audit curated projection — PASS | [47493727408](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493727408) |
| #2443 / same | Matcher and publication guard — PASS | [47493727525](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493727525) |
| #2443 / same | PR-event `guard` — FAIL; failed step was “Resolve live PR diff authority”; root cause unavailable (log retrieval returned HTTP stream EOF) | [47493727668/job/145592032552](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493727668/job/145592032552) |
| #2444 / `a464f0f46eecb0155995e9e778e4ec3f94b7804f` | Build and audit production-like candidate — PASS | [47493994009](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493994009) |
| #2444 / same | Build and audit curated projection — PASS | [47493994006](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493994006) |
| #2444 / same | Matcher and publication guard — PASS | [47493994001](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493994001) |
| #2444 / same | PR-event `guard` — FAIL; same failed step label, root cause unavailable (log retrieval returned HTTP stream EOF) | [47493994024/job/145592838875](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493994024/job/145592838875) |
| #2452 / `cbabcd2e17d7562a315dffb7a182d2a681c00311` | Build and audit production-like candidate — PASS | [47490686978](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47490686978) |
| #2452 / same | Build and audit curated projection — PASS | [47490686984](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47490686984) |
| #2452 / same | Matcher and publication guard — PASS | [47490687017](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47490687017) |
| #2452 / same | production-like contract — PASS | [47490687044](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47490687044) |
| #2452 / same | interactive audit — PASS | [47490687027](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47490687027) |

Other listed checks on these heads were successful unless explicitly marked SKIP in GitHub. These runs show the code/data changes passed their recorded checks; they do not prove note-to-person semantic correctness, nor do they establish production exposure. The exact failed-guard cause remains unknown.

### Report-only PR #2461

- Initial report commit tested: `c6b98455af17a8313d83044ce83a2c004f4d713e`.
- At first check, `gitleaks`, Shared Files Guard `guard`, and source metadata validation were **QUEUED**; Canonical headline autofix was **SKIPPED**. Exact run: [47558319825](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558319825), [47558319797](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558319797), [47558319908](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558319908).
- This was before the report was updated with its PR URL. These results do **not** validate the final report commit. Final status must be read from PR #2461 at its then-current head; no PASS is claimed here.

## E. Remaining work

- **Confirmed blockers:** none to publication of this evidence report, subject to successful push and draft PR creation. The current branch was behind current `main` at preflight; no rebase or branch rewrite is authorized here. If the report PR is blocked by branch policy, report the exact error rather than use another branch/repository.
- **Unresolved hypotheses:** primary provenance/owner of the incorrect `Deborah@Gen.35.8` description; whether any published generated artifact exposes either note; whether other ambiguous names have similar semantic attribution errors.
- **Missing evidence:** exact full CLI transcripts for the earlier temporary Node replays; independent lexicon/source review; fresh build of a corrected source (none was changed); root cause of the PR-event guard failures.
- **Dependencies:** owner/editorial decision for source correction; maintainer decision on #2444 partial-import exit/status semantics.
- **Completion conditions for product repair:** establish authoritative input, correct only that source, regenerate canonical outputs, add a negative person-key/content consistency witness, run applicable exact-head contracts, and reassess runtime/publishable boundary. No such repair is part of this lane.

## F. Self-assessment

- **Independently completed:** bounded comparison of the three assigned PRs; identification of Enoch and Deborah note/person mismatches; narrowing of the Lazarus hypothesis; analysis of #2444 partial-import result semantics; this evidence report.
- **Independently verified:** exact Product source/data at `132dcbbe…`; relevant-path freshness to `main@642b615…`; PR heads and visible GitHub check conclusions; local verse text; temporary-copy behavior at #2444/#2452 heads.
- **Self-verified:** the source/key comparisons and data-shape counts are direct script/source observations, not independent editorial or linguistic certification.
- **Proposed only:** upstream corrections, content validation and importer partial/failure contract.
- **Performed by others:** PR implementations and PR-head CI were authored/run by repository owners/maintainers; they are evidence inputs, not my work.
- **Not claimed:** Product fix, production exposure, independent scholarly validation, or a green check on this report PR before its own exact-head CI completes.
