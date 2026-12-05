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
- The affected records are in raw v2 research data. This investigation now distinguishes source provenance, raw build output and the shipped publishable projection; details follow. No Product data or generated output was edited.

### Owner-directed follow-up — primary provenance, runtime boundary, proposed patch

Response to owner instruction on [PR #2461](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2461#issuecomment-7444246254), dated 2026-12-05. No Product data or generated output was modified.

#### Primary source and provenance

- **Enoch research text:** the exact text first appears in `data/genealogy/v2/research/etymology/antediluvian.json` at the introducing commit [`4fe0b945…`](https://github.com/FedorMilovanov/gb-is-my-strength/commit/4fe0b94506f2606a7b2914e4f40f4e335bb971c7), lines 30–32 ([pinned file](https://github.com/FedorMilovanov/gb-is-my-strength/blob/4fe0b94506f2606a7b2914e4f40f4e335bb971c7/data/genealogy/v2/research/etymology/antediluvian.json#L30-L32)). The same commit added that text to `name-etymology.json` under `Enoch@Gen.4.17` and introduced the name-to-first-person importer. The research note cites Gen. 5:24 for Enoch being taken and Gen. 4:17 for the Cainite namesake. In the repository's RUSSYN translation, the exact context is: Gen. 4:17 — “И познал Каин жену свою; и она зачала и родила Еноха. И построил он город; и назвал город по имени сына своего: Енох”; Gen. 5:21–23 — Enoch is Jared's son, walks with God, and his days total 365 years; Gen. 5:24 — “И ходил Енох пред Богом; и не стало его, потому что Бог взял его.” Thus the 365-year figure comes from 5:23, and the taking comes from 5:24; both identify the Sethite-line person, not the Cainite person at the entry key.
- **Deborah research text:** the exact text first appears in `research/etymology/judges-conquest.json` at introducing commit [`0469f87c…`](https://github.com/FedorMilovanov/gb-is-my-strength/commit/0469f87ca960ecefe6a989136b7ed5c25c7c13be), lines 21–23 ([pinned file](https://github.com/FedorMilovanov/gb-is-my-strength/blob/0469f87ca960ecefe6a989136b7ed5c25c7c13be/data/genealogy/v2/research/etymology/judges-conquest.json#L21-L23)). The same commit added the note to `name-etymology.json` under `Deborah@Gen.35.8`. The research text explicitly identifies the judge via Judg. 4:4 and names Rebekah's nurse from Gen. 35:8 as her namesake. RUSSYN Gen. 35:8 says “И умерла Девора, кормилица Ревеккина…”; Judg. 4:4 calls Deborah a prophetess and judge; Judg. 4:5 says Israelites came to her for judgment. The primary passages therefore corroborate that the note's biographical subject is the judge, not the nurse. “Единственная женщина-судья” is an editorial characterization, not a statement contained in Judg. 4:4 itself.
- **Person-record source:** Product pins STEPBible/Tyndale House TIPNR at GitHub commit `b86d26cdb1f51729e73b5b4eb7f7ccadc5dfba39`; `config.mjs` records SHA-256 `1a3b7d7df5cfa1e96eefa07dec92900bea278370c6788fadb5d036f3223b637c` (CC BY 4.0). I fetched the pinned Git blob read-only, verified that hash, and did not add or redistribute the 8.6 MB source file. TIPNR itself has separate entries: `Enoch@Gen.4.17` is Cain's son ([line 7110](https://github.com/STEPBible/STEPBible-Data/blob/b86d26cdb1f51729e73b5b4eb7f7ccadc5dfba39/Proper%20Nouns/TIPNR%20-%20Translators%20Individualised%20Proper%20Names%20with%20all%20References%20-%20STEPBible.org%20CC%20BY.txt#L7110)); `Enoch@Gen.5.18` is Jared's son and father of Methuselah ([line 7118](https://github.com/STEPBible/STEPBible-Data/blob/b86d26cdb1f51729e73b5b4eb7f7ccadc5dfba39/Proper%20Nouns/TIPNR%20-%20Translators%20Individualised%20Proper%20Names%20with%20all%20References%20-%20STEPBible.org%20CC%20BY.txt#L7118)). TIPNR also has distinct Deborah records: nurse `Deborah@Gen.35.8` ([line 5469](https://github.com/STEPBible/STEPBible-Data/blob/b86d26cdb1f51729e73b5b4eb7f7ccadc5dfba39/Proper%20Nouns/TIPNR%20-%20Translators%20Individualised%20Proper%20Names%20with%20all%20References%20-%20STEPBible.org%20CC%20BY.txt#L5469)) and judge `Deborah@Jdg.4.4` ([line 5477](https://github.com/STEPBible/STEPBible-Data/blob/b86d26cdb1f51729e73b5b4eb7f7ccadc5dfba39/Proper%20Nouns/TIPNR%20-%20Translators%20Individualised%20Proper%20Names%20with%20all%20References%20-%20STEPBible.org%20CC%20BY.txt#L5477)). Importantly, the nurse's TIPNR record itself carries the contradictory label “Prophetess living at the time of the Patriarchs” while also saying she is only mentioned at Gen. 35:8; the judge's record is separately labeled as a judge and cites Judg. 4:4. `build.mjs:192` copies `rec.description` directly into generated `persons.json`. This is a distinct upstream-source content error, not caused by the etymology importer. No local edit to generated `persons.json` is proposed.

#### Confirmed mechanism

The historical importer at the two introducing commits builds `enToKey` by retaining the **first** person for each English name (`apply-etymology-research.mjs:36–47` at [#4fe0b945](https://github.com/FedorMilovanov/gb-is-my-strength/blob/4fe0b94506f2606a7b2914e4f40f4e335bb971c7/scripts/genealogy-build/apply-etymology-research.mjs#L36-L47), and the same resolver at [#0469f87c](https://github.com/FedorMilovanov/gb-is-my-strength/blob/0469f87ca960ecefe6a989136b7ed5c25c7c13be/scripts/genealogy-build/apply-etymology-research.mjs#L36-L50)). The exact historical `persons.json` blob at both commits was `bed2da9c833b9597e5509457839cbef1f741a3d2`; order is Cainite Enoch before Sethite Enoch, and nurse Deborah before judge Deborah. Replaying that first-match rule over the matching current person order yields `Enoch → Enoch@Gen.4.17` and `Deborah → Deborah@Gen.35.8`, exactly the wrong targets. The batches had only `en` names, no person-key field. This directly confirms the mechanism for the two wrong assignments. Separately, the TIPNR nurse-description error is copied verbatim by the parser.

#### Current generated publishable/runtime projection

- `src/pages/rodosloviye/index.astro:19–32` imports the publishable persons, relations and textual assertions; it does not import `name-etymology.json` or the experimental atlas HTML. The runtime-boundary contract passed on the inspected tree: `node scripts/genealogy-runtime-data-boundary.mjs` → `genealogy-runtime-data-boundary-ok`, 19 runtime files, mode `publishable-v2`, `rawV2References: 0`, `legacyRuntimeReferences: 0`.
- Current `data/genealogy/v2/publishable/persons.json` contains 154 records. It contains `Enoch@Gen.5.18` but not `Enoch@Gen.4.17`; it contains neither Deborah key. Its schema has no etymology-note field. Neither exact Enoch nor Deborah note string is present in this projection.
- The checked-in research/build artifact `data/genealogy/v2/build/atlas-interactive.html` **does** contain both note strings. `scripts/genealogy-build/build-atlas.mjs` generates it from raw etymology. A source search found references only in the generator and historical documentation, not in `src/`, `public/` or the `/rodosloviye/` route. The scoped runtime/projection paths were unchanged between the investigation anchor and `main@642b615…`. This establishes no path into the inspected shipped runtime projection; it does **not** prove the artifact is inaccessible through every possible hosting configuration, nor does it replace a live-site check.

#### Proposed patch and negative witness — not applied

- For the curated etymology records, move only the `Enoch` entry key from `Enoch@Gen.4.17` to `Enoch@Gen.5.18`, and `Deborah` from `Deborah@Gen.35.8` to `Deborah@Jdg.4.4`. These targets follow the note's explicit primary references and the distinct TIPNR records, not name similarity alone.
- Make those two research batch identities deterministic on re-import: smallest fit to the existing #2444 design is add exact `KEY_OVERRIDES` for `Enoch → Enoch@Gen.5.18` and `Deborah → Deborah@Jdg.4.4`, validated against `personKeys`. Do not change #2444 partial-import/exit semantics without the separate owner decision. A more extensible alternative is explicit `personKey` fields in batch records plus resolver validation; that is a broader schema change.
- Treat the TIPNR description correction as a separate upstream/source-owner decision. Do not hand-edit generated `persons.json`; the pinned STEPBible source currently contains the contradictory nurse description.
- Negative witness criteria: use fixtures with both same-named people in the historical order; assert that the two research records resolve only to the keys cited by their biblical subject (`Enoch@Gen.5.18`, `Deborah@Jdg.4.4`) and never to the Cainite/nurse keys; assert an unknown explicit key is rejected; assert an unoverridden ambiguous name remains unmatched under #2444; after canonical regeneration assert the wrong keys have no person-specific notes and the corrected keys do. Separately retain the runtime-boundary and publishable-projection assertions. This is a proposed test contract, not a test run.

### Alternatives and repair boundary considered

- Exact keys are necessary for avoiding first-name/first-match ambiguity, but a key validator alone cannot certify note content. Here primary refs and source records establish the intended keys.
- Correct the curated record and import identity mapping at their authoritative source; regenerate only through the canonical path. Do not patch generated atlas HTML or generated `persons.json`.
- Do not change #2444's partial-import exit contract in this repair proposal.
- The TIPNR description issue belongs to the pinned upstream source/owner decision; a local generated-file edit would be overwritten by the canonical build.
- No source or generated-data fix has been applied. This task remains evidence plus a proposed repair boundary.

## C. Engineering and research quality

- **Evidence type:** source/data inspection, local corpus text comparison, temporary-copy script replay, PR-diff and CI metadata inspection. No browser, live-site, or production artifact claim is made.
- **Architecture:** raw v2 is research/build input, not by itself runtime authority. Exact-key joins protect identity selection but do not certify research prose. The safe remediation boundary is the authoritative source plus canonical regeneration and a focused negative test.
- **Potential regressions/side effects of a future fix:** changing person keys or source notes can affect generated atlas/search projections; regenerated outputs must be checked for stable IDs, join completeness and unintended projection changes. Making all importer ambiguities fatal could alter batch automation and needs an explicit partial-import contract.
- **Value/cost:** two confirmed research-note identity errors share a reproducible historical first-match mechanism; the separate Deborah person-description defect is in the pinned external TIPNR source. A bounded Product-side etymology correction is likely small (two exact keys plus two explicit overrides and a negative fixture); correcting the TIPNR description requires upstream/source-owner action or a separately approved local override design. No Product fix or size estimate is asserted.

## D. Verification evidence

### Exact command evidence performed during the investigation

- `git diff --stat 132dcbbeae7bf5d3182d69a8594bd897cca673f6 origin/main -- data/genealogy/v2/name-etymology.json data/genealogy/v2/persons.json data/genealogy/v2/research/etymology scripts/genealogy-build/apply-etymology-research.mjs scripts/genealogy-build/lib/name-lexicon.mjs scripts/genealogy-build/build-atlas.mjs scripts/genealogy-build/build-graph.mjs` — no relevant-path diff reported between the evidence anchor and current `main` at preflight. This is a scoped freshness check, not a repository-wide audit.
- `gh pr view <number> --json state,headRefOid,baseRefName,mergeStateStatus,statusCheckRollup` for #2443/#2444/#2452 — confirmed OPEN state, heads, `main` base and check conclusions below.
- `git status --short --branch`, `git diff --check` — the PR-head checkout had only this report file modified; whitespace/error check passed. The runtime-boundary guard and read-only projection probe also passed/reproduced as detailed below. No Product file was modified. After pushing the follow-up, `gh pr view 2461` returned an empty check rollup and `gh pr checks 2461` returned `no checks reported on the 'arena/cd6eba69-gb-is-my-strength' branch`; no PASS is claimed for the follow-up head.
- RUSSYN inspection used the local JSON at `data/bible/public-domain-russyn.json`, references `GEN 4:17`, `GEN 5:24`, `GEN 35:8`, `JDG 4:4`, `LUK 16:20`, `JHN 11:43–44`. File metadata identifies RUSSYN from eBible.org dated 2022-11-25 and records archive SHA-256 `acd200046b4a4cb9bca8ca375544bc9d58ae10dc64f1862a2b7b73e225931a77`. This checks the local corpus text, not an independent critical-edition collation.
- Temporary-copy PR replays and parsing produced the results in §B. The exact long `node` heredoc transcripts were not retained; no fabricated command string is claimed here. They did not write Product files.

### Owner-directed follow-up evidence

- **Pinned source retrieval and integrity:** `gh api repos/STEPBible/STEPBible-Data/git/trees/b86d26cdb1f51729e73b5b4eb7f7ccadc5dfba39?recursive=1` identified TIPNR blob `c4b14ec61438a14a410e3a89c52d3532d998447c`, 8,611,754 bytes. `gh api repos/STEPBible/STEPBible-Data/git/blobs/c4b14ec61438a14a410e3a89c52d3532d998447c --jq .content | base64 -d > /tmp/STEPBible-TIPNR-pinned.txt`; `sha256sum` returned `1a3b7d7df5cfa1e96eefa07dec92900bea278370c6788fadb5d036f3223b637c`, matching Product `config.mjs`. Read-only excerpt checks: `sed -n '5469p;5477p;7110p;7118p' /tmp/STEPBible-TIPNR-pinned.txt`. The source file remained outside the repository and was not committed.
- **Historical batch/import provenance:** GitHub API file history and commit snapshots identify #4fe0b945 (antediluvian batch + initial importer + Enoch etymology entry) and #0469f87c (judges-conquest batch + Deborah etymology entry). In each historical importer, lines 36–37 build the first-name map; lines 45–50 consume that map. The exact historical `persons.json` blob at both commits is `bed2da9c833b9597e5509457839cbef1f741a3d2`.
- **First-match replay:** exact reproduction command against current `persons.json` (and the identical historical person blob ordering):

  ```bash
  node --input-type=module - <<'NODE'
  import fs from 'node:fs';
  const persons = JSON.parse(fs.readFileSync('data/genealogy/v2/persons.json', 'utf8'));
  const first = new Map();
  for (const p of persons) if (p.en && p.key && !first.has(p.en)) first.set(p.en, p.key);
  for (const name of ['Enoch', 'Deborah']) console.log(name, '=>', first.get(name));
  NODE
  ```

  Output: `Enoch => Enoch@Gen.4.17`; `Deborah => Deborah@Gen.35.8`. This reproduces why the name-only batch targets landed on the Cainite/nurse records.
- **Publishable/runtime check:** `node scripts/genealogy-runtime-data-boundary.mjs` returned `genealogy-runtime-data-boundary-ok`, `runtimeFiles: 19`, `mode: publishable-v2`, `rawV2References: 0`, `legacyRuntimeReferences: 0`. At this inspected source tree, the route imports only publishable persons, relations and textual assertions (`src/pages/rodosloviye/index.astro:19–32`).
- **Projection/artifact check:** exact read-only Node probe:

  ```bash
  node --input-type=module - <<'NODE'
  import fs from 'node:fs';
  const pub = JSON.parse(fs.readFileSync('data/genealogy/v2/publishable/persons.json', 'utf8'));
  const raw = JSON.parse(fs.readFileSync('data/genealogy/v2/name-etymology.json', 'utf8'));
  const atlas = fs.readFileSync('data/genealogy/v2/build/atlas-interactive.html', 'utf8');
  const records = [
    ['Enoch', 'Enoch@Gen.4.17', 'Enoch@Gen.5.18'],
    ['Deborah', 'Deborah@Gen.35.8', 'Deborah@Jdg.4.4'],
  ];
  for (const [name, wrongKey, intendedKey] of records) {
    const entry = raw.entries.find(item => item.key === wrongKey);
    console.log(name, {
      wrongKeyInPublishable: pub.some(person => person.key === wrongKey),
      intendedKeyInPublishable: pub.some(person => person.key === intendedKey),
      exactNoteInPublishable: !!entry && JSON.stringify(pub).includes(entry.note),
      exactNoteInAtlas: !!entry && atlas.includes(entry.note),
    });
  }
  console.log('publishable persons', pub.length);
  NODE
  ```

  Output: Enoch wrong key absent, intended key present; Deborah wrong and intended keys both absent; neither exact note occurs in publishable persons; both exact note strings occur in tracked atlas HTML; publishable persons = 154. A source search for the atlas output/raw etymology in `src`, `public` and `rodosloviye` returned no hits; only the build script and historical documentation refer to the atlas output. No dist/live route test was run.
- **Freshness scope:** a path-scoped `git diff --stat 132dcbbeae7bf5d3182d69a8594bd897cca673f6 origin/main -- scripts/genealogy-runtime-data-boundary.mjs src/pages/rodosloviye/index.astro src/components/genealogy src/components/rodosloviye data/genealogy/v2/publishable data/genealogy/v2/build/atlas-interactive.html` returned no changed paths at `main@642b615fe0de2976af3238c75151c97799fd4426`. This makes the source/runtime observations applicable to those paths on that main snapshot, not to a live deployment.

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

- First report commit `c6b98455af17a8313d83044ce83a2c004f4d713e` checks were cancelled when the PR-link update superseded that head; these are not final-head evidence.
- Report commit `1243f3834fc2e74b90187b5ed37c825f5f962ed5`: Secret scanning — **PASS** ([run 47558351538](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558351538)); Shared Files Guard — **PASS** ([run 47558351551](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558351551)); Validate source metadata — **PASS** ([run 47558351542](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558351542)); Canonical headline autofix — **SKIPPED** (same metadata run). This evidence applies to SHA `1243f38…` only, not to the owner-directed follow-up commit now being prepared.

## E. Remaining work

- **Confirmed blockers:** none to continuing the evidence report. The draft PR is on the Arena-provided branch and remains behind current `main`; no branch rewrite, merge or deployment is authorized here.
- **Resolved provenance:** both person-note texts trace to the in-repository research batches and their introducing commits; the first-match importer plus historical person order explains the wrong keys. The TIPNR record is the direct source of the separate Deborah nurse-description error.
- **Unresolved:** whether STEPBible will correct the pinned TIPNR record, or whether the Product owner wants a locally governed description override; whether any non-`/rodosloviye` serving path exposes the tracked build artifact; whether other same-name notes have similar semantic errors.
- **Missing evidence:** live-site/dist inspection; editorial/lexicon review beyond direct verse and pinned TIPNR evidence; historical full importer replay transcript (historical algorithm/order were separately reproduced); root cause of the PR-event guard failures for #2443/#2444.
- **Dependencies:** owner decision on any Product data/source correction; upstream source maintainer for TIPNR descriptor repair; maintainers retain the separate #2444 partial-import status contract.
- **Completion conditions for a Product fix:** owner approves the proposed source/key repair; exact batch identity mapping and negative fixture are implemented without changing partial-import semantics; canonical regeneration and exact-head data/runtime checks pass. No Product repair is part of this report-only follow-up.

## F. Self-assessment

- **Independently completed:** bounded comparison of the three assigned PRs; traced both misattributed notes to their originating research-batch commits; verified the historical first-match importer and person ordering; retrieved and SHA-verified the pinned TIPNR source; checked exact scripture contexts and the publishable/runtime boundary; prepared the proposed patch/test criteria.
- **Independently verified:** source anchor `132dcbbe…`; relevant source/projection freshness against `main@642b615…`; exact PR heads and visible checks; TIPNR blob SHA-256; scripture text; runtime-boundary PASS; absence of the note strings from the publishable persons projection and presence in the tracked atlas build artifact.
- **Self-verified:** code/data provenance, static runtime-source boundary and exact string/key comparisons. The TIPNR record itself was independently fetched from its pinned Git blob and hash-checked; theological/lexical interpretation was not independently peer-reviewed.
- **Proposed only:** re-key two curated entries, add exact import overrides and a negative witness; pursue the separate upstream TIPNR description correction through its owner. No such changes were made.
- **Performed by others:** the original research batches/importer, the existing PR implementations, and their CI runs were authored/run by others; they are evidence inputs, not my work.
- **Not claimed:** Product fix, live/production exposure, independent scholarly validation, or a green check on any report head newer than the exact SHA shown by its CI results.
