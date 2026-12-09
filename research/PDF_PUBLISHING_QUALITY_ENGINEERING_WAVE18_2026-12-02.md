# PDF Publishing Quality Engineering — Wave 18: final adoption decision and bounded production handoff

Date: 2026-12-02. Decision status: proposed research disposition, not production release authorization. Mode FAST; current research-only lane PR #2409. Main reference/rollback c2170148a506bf8ddfc0e01fcddede7ca6e59c3c; prior research head 6bfddf326f4266ef616954f5f2d909f559ec4293. Allowed files: this report, index, PR description/discussion. Open adjacent PRs cover home back-to-top, home lazy-image tests, Journal Letter footer, dependencies; no competing research lane identified. Journal Letter repair remains its own lane. No shared runtime, production article, canonical data, font, workflow, dependency or renderer mutation authorized in this PR.

## 1. Executive outcome

Keep current native Reader/Print and source ownership architecture. Use existing editorial policies and targeted acceptance contracts rather than build a parallel publication stack. No renderer migration, corpus platform, mandatory AI service or general-purpose citation database. Wave 18 is synthesis, deliberately zero new external URLs in a source register. Reuse earlier reports and explicitly distinguish confirmed observations from conditional ideas.

Reconciled all 14 preceding Wave files (4–17): 381,457 characters at prior head; declared registers total 880 references (106+70+75+63+67+73+91+88+46+42+43+35+53+28). A separate regex scan of entire report texts found 922 URL occurrences, 888 normalized URL strings (case, trailing slash, www, trailing punctuation); includes illustrative and repeated URLs outside registers. These counts are not counts of independent datasets, fully read papers, verified links, or unique scholarly works. Earlier dedup checks establish normalized URL identity only. Do not equate accumulated links with quality or implementation completeness.

## 2. Decisions covering every research wave

| Wave / subject | Retain/adopt in existing workflow | Conditional only / reject now |
|---|---|---|
| 4 — scripture-native typesetting | Representative scripture QA sample; visual and actual text acceptance | PTXprint isolated POC only for concrete separately required Bible-book product; Publishing Assistant/InDesign comparison only if justified; no replacement of browser print; no SILE/TeX/Affinity/prepress procurement |
| 5 — PDF structure, source interchange, scans | Distinguish PDF syntax, semantic accessibility and human page review; exact source edition/rights | PDF/UA, PDF/A or PDF/X separate target profiles only when required; no generic compliance claim, USFM/SB migration, mandatory OCR or IIIF service |
| 6 — preservation, EPUB, TEI | Existing artifact/source hash, version and rights evidence; inexpensive retention and restore checks when releasing an approved standalone file | EPUB only as separate product; BagIt/OCFL/PREMIS/TEI/CollateX only if collection or critical edition requires it |
| 7 — Unicode, fonts, bibliography | Keep raw text, normalized search/comparison separately; exact language/edition and font evidence | Conditional glyph specimen, raw/NFC fixture for original-language publication; no global font refresh, XML conversion or citation platform |
| 8 — reproducibility and renderer QA | Exact-head checks, independently read actual output, targeted reproducibility diagnostics | Attestation when distribution threat warrants; no mandatory diffoscope/reprotest infrastructure, generic browser standards suite, or binary-hash-only visual proof |
| 9 — verse mapping | Keep exact RUSSYN source and canon; separate existence and semantic meaning | No rsc/rso drop-in; cross-edition mapping only with concrete mismatch, rights-cleared edition and explicit exceptions |
| 10 — parsing and translation | Independent differential checks when actual reference defect is reproducible; human translation review | No runtime BCV/BibleQL/Paratext/tC4 migration; no automated translation certification |
| 11 — resource packages | Pin individual source release, coverage and rights if importing | RC2.0 schema unresolved, partial validators, experimental offline packs; no staging endpoint or universal resource importer |
| 12 — morphology | Preserve edition-specific word IDs, raw/NFC distinctions, annotation rights | Selective MACULA diagnostic use, no whole-corpus join/interlinear or assumption of complete RUSSYN alignment |
| 13 — textual criticism | Exact witness/edition, item-level rights; link manuscripts rather than embedding | No ECM/CBGM engine, image scraping, OCR/HTR or mandatory TEI critical apparatus |
| 14 — lexicography | Consult approved UBS/other dictionaries at editorial stage; distinguish gloss, context and interpretation | No 41.2 MB public dictionary payload, Russian bulk translation, new tooltip engine, or forced lexical schema |
| 15 — patristics | Cite work/edition/section and recension precisely; inspect actual passage | No bulk library, subscription platform, whole-corpus translation or automatic historical-consensus claims |
| 16 — evidence verification | Prioritize high-risk changed claims; use actual cited source and context; exact author/institution distinction | No universal metadata enrichment pipeline or mandatory additional registry; fix actual bounded mismatch separately |
| 17 — intelligent QA | Optional evidence-constrained second reading; preserve deterministic gates and human review | No AI detector, autonomous editor, continuous LLM site scan, model confidence gate or vector database |

## 3. Actual findings and production disposition

Classifications below separate findings in this research lane from actual current product backlog. Use AuditRepo canonical dispositions only after correct owner review; this report is a handoff, not a second master bug registry.

### P0/P1 candidate: Nagornaya IV attribution — confirmed current source and live text, repair-ready after editorial owner acceptance

Rechecked main c2170148a506bf8ddfc0e01fcddede7ca6e59c3c, data/nagornaya/source-registry.json blob 22885f4b8e9e5192ef6508a8cc4db9e95f07f491; src/components/nagornaya/chast-4/NagornayaChast4MainShell.astro blob dcc280e2ef91ba51ef8424b5621d731860690fab; source integrity regression test blob b41eea6e8b15513eadf12427a26ee645b8f7c7d1. Public route /nagornaya/chast-4/ retrieved again on 2026-12-02. Live text still contains unsupported institutional glossary statement and author-model card. Source registry already explicitly marks institutional adoption unsupported. Current authoritative native shell line 77 contradicts that boundary; registry green-ipsissima-vox-model claims/presentation and seriesPosition overattribute the narrow model to Green with high confidence. Publisher PDF tmsj12d.pdf re-opened: abstract identifies critique of vox arguments and alternatives; conclusion (one-based PDF leaf 21, zero-based index 20, printed label 69, screenshot inspected) says proponents need to account for John 14:26 and role of Holy Spirit. The inspected article does not explicitly establish endorsement of our particular narrow model. This is an evidence/attribution mismatch, not a finding that the series' theological conclusion is false, nor proof that TMS has no such view elsewhere.

Bounded repair proposal (separate production lane, NOT applied here):
- Rename model card semantically to critique of broad ipsissima vox by Green; retain stable claim ID unless existing registry owner determines migration necessary.
- Reword source-level claim to Green's actual critique and the requirement to account for inspiration/John 14:26. Correct presentation, supports/doesNotSupport relations, confidence and all dependent narrative consistently. Explicitly label the narrow model as the series' own conclusion, not Green's endorsement.
- Replace institutional glossary sentence with "В этой серии термин используется только в узком, строго оговорённом смысле." This is illustrative wording, subject to editorial approval. Preserve confessional position, no theological rewrite.
- Verify active native route, shared comparison component, source registry, published source list, affected references/search/print only as ownership requires. Do not resurrect reference-only legacy owners or sync inactive copies mechanically.
- Reuse scripts/nagornaya-source-registry-test.js and scripts/nagornaya-source-integrity-regression-test.js, source link checks and route-specific semantic/print checks; targeted regression must reject the unsupported institutional sentence and author endorsement while permitting legitimate discussion and quotations. Verify exact-head CI and actual deployed route after merge.
- No global glossary/JS/CSS/schema/renderer work. New or modified wording may change line/page wrapping; actual PDF visual acceptance required if relevant.

Other possible claims on the same live route (including institutional independence view or historical/lexical assertions) are not independently adjudicated by this pass. Do not expand repair scope without source verification.

### P2 precision: creed terminology

Wave 15 glossary ecclesiology entry uses conventional Nicene label for expanded creed; precision improvement to Niceno-Constantinopolitan form traditionally associated with 381. Not necessarily factual error. Optional editorial update with exact work/edition and existing glossary checks; no new schema. No live projection verified for this item.

### Diagnostic findings / no current production defect established

- Wave 9.1: exact RUSSYN (2022-11-25, 66 books, 31,169 verses) differs from rsc/rso and CrossWire alternate mappings. Existing resolver uses corpus keys and fails closed on bounds. Preserve current behavior; do not open a repair for a replacement that was never adopted. Control audit corrected Wave 9 §8.3/8.5: chapter maxima cannot demonstrate absence of renumbered verse content. Proverbs 18:8 and Daniel 3:24–33 must be checked as actual keys/text, not assumed absent; an end at Daniel 3:90 is outside the observed maximum 33, but proposed resolver tests remain unexecuted.
- Wave 12/14: upstream token mapping/Unicode/licence issues and coverage-documentation drift; no imported defect proven. Don't infer full coverage or redistribute mixed-rights datasets. Exact candidate datasets require per-object terms and token/reference crosswalk before use.
- Wave 13: pinned Noto Serif Greek/Hebrew upstream-drift recorded in existing manifest audit, not demonstrated render defect. No automatic font refresh. Existing NFKC/whitespace-stripping hash is a layout-independent comparison, not diplomatic raw-codepoint certification.
- Wave 15: upstream First1KGreek TEI Luke 24:89 invalid annotation is a confirmed external defect in inspected file, not confirmed in our product. Preserve raw reference if consulting, exclude from automated linkage, check printed edition before submitting upstream correction. Do not create product bug merely because upstream data is defective.
- Wave 16: publisher PDF page ranges vs physical leaves/visible printed labels differ. Green abstract advertises 49–68 and last label 69; distinction re-confirmed. Thomas/Nichols prior observations remain unresolved. Store bibliographic range as advertised, actual leaf number and printed label separately; no blanket claim that bibliographic range is corrected or authoritative beyond retrieved source. Control audit corrected the Wave 16 illustrative JSON to pdfLeafNumber:21 (one-based; zero-based index:20) and reviewer:null/reviewedAt:null. This is a proposed record, not actual independent human sign-off. No raw publisher PDF SHA captured; do not invent.
- Wave 17: real regex probes 2 TP/2 FN/1 FP/3 TN are artificial bounded examples; no current route defect or whole-scanner/model performance demonstrated. No global rule broadening.

## 4. Architecture: reuse, not replace

Canonical reviewed source + edition/rights
→ existing source registry and route ownership
→ current native Reader/Print
→ independently generated actual output
→ existing integrity/geometry/typography/visual acceptance
→ explicit publication approval and artifact identity.

Keep internal provenance outside reader-facing layout. Add only short necessary bibliographic notes using existing style. Preserve current visual identity; never equate unchanged CSS with visually unchanged output after content edits.

Existing acceptance surfaces (inspected in Wave 13, still present at main):
- scripts/lib/journal-print-pdf.py: actual PDFs, source text/typography/geometry hashes, multiple paper/theme/JS profiles, source/bibliography boundaries. Respect distinct Journal contract and active Letter repair.
- scripts/lib/articles-print-pdf.py: title-summary and heading co-location, glyph bounds; does not certify full visual quality.
- scripts/print-pagination-contract.mjs and scripts/check-print-geometry-contract.js: actual native print, marker/clean parity, note ownership and completeness; no manual page arithmetic redesign.
- scripts/print-paper-pdf-audit.py: raster/page checks and contact sheets; visual anomaly detector, not aesthetic acceptance.
- scripts/lib/reader-pdf-stage.mjs: private stage, clean exact revision, rights-gated standalone artifact, fonts readiness, 390/1440 viewport results and text/geometry parity according to contract. Do not weaken existing approval gates to release more artifacts.

For future original-language additions: exact source token/edition, raw/NFC verification separate from existing comparison, Greek accent/combining marks, Hebrew logical/RTL order, visible punctuation and diacritics, no tofu, no clipping. Compare actual rendered PDF on relevant paper profile; inspect page transitions, footnotes, whitespace, headings, column/line widths, bibliography and reading order. Preserve existing reference aesthetic; deliberate content addition may repaginate and must be reviewed, not silently normalized to an obsolete golden page count. No actual new render performed in this synthesis. A visually unchanged document is not automatically accessible or archival-compliant. Claim PDF/UA/A/X only after dedicated target-profile conformance and required human checks.

## 5. Prioritized bounded handoff (not new permanent system)

| ID | Task | Trigger / evidence | Acceptance | Effort / dependency / maintenance |
|---|---|---|---|---|
| H1 | Nagornaya author vs institution correction | Confirmed current source + live text; source-owner review of Wave16/18 | exact source wording, one route's authoritative projections, targeted existing registry/source tests, relevant PDF review, exact-head CI/live witness | Small–medium editorial + tests; no new dependency |
| H2 | Creed naming precision | Owner decides it materially improves glossary | exact 325/381 comparison, glossary contract, affected surface proof | Small; no new dependency |
| H3 | Existing PDF release witness | Actual new publication or confirmed print defect; finish active owner lanes first | current targeted print contracts, page visual acceptance, exact-head and rights evidence | Existing cost; no global change |
| H4 | High-risk source citation review | Newly added/changed claim | exact work/edition/locator/context, author/institution distinction, reviewed rights, human approval | Bounded editorial work; no new registry |
| H5 | Raw/NFC and original-language specimen | Actual Greek/Hebrew-heavy output | representative text and visual witness, no canonical source rewrite, no font drift accepted silently | Small conditional fixture; existing pipeline |
| H6 | Archive artifact integrity | Approved downloadable publication | source revision, exact artifact hash, rights, existing manifest, restore/open witness | Small incremental work |
| H7 | One isolated PTXprint comparison | Only if a dedicated scripture-native book product with requirements current pipeline cannot meet is explicitly requested | rights-cleared small corpus, compared against existing pipeline, typography and text fidelity, accessibility needs, build/reproducibility/maintenance assessment | Medium–high; disposable experiment; no runtime coupling |

Do not treat H2–H7 as seven mandatory open bugs. H3 is continued existing release practice; H4 is ongoing editorial practice, H5–H7 conditional. Prioritize H1 in separate authorized product work, then stop or select a concrete next publication requirement. No parallel speculative POCs.

## 6. Rejected for current production scope

Reject renderer replacement; multiple competing PDF engines; all-corpus TEI/USFM/Scripture Burrito migration; generic rsc/rso remapping; mandatory Paratext/BibleQL/translationCore integration; offline pack platform; whole MACULA or UBS ingestion; public interlinear; universal patristic library; manuscript-image mirroring; OCR/HTR server; vector database; continuous LLM evaluation or authorship detector; mandatory metadata API; blanket workflow upgrades; commercial prepress tools without print-on-demand need. Reject does not mean technologies are poor: no present requirement justifies ongoing cost, risk or UI disruption. Reopen only with named use case and bounded acceptance.

## 7. Closure and release boundary

Research documentation inventory complete for Waves 4–18. Wave 18 adds no new reference register intentionally. Earlier reports are source-specific research records, not blanket certification: untested data/rights, incomplete schemas, draft specs, partial coverage and unresolved edition locators remain recorded. Wave 17 guard/metadata/gitleaks successful at 6bfddf326f4266ef616954f5f2d909f559ec4293; duplicate guard cancelled and headline autofix skipped; inspect new exact head before merge. No claim of production fix, new PDF visual proof, full corpus validation, independent human sign-off or new production release. Research merge does not deploy repairs. Final close of PR depends on actual applicable exact-head checks and existing owner rules.

Recommended transition: close research intake; no further broad waves or link-count target; move only concrete approved H1 or independently evidenced product defects to existing owner lanes and canonical AuditRepo as appropriate. All future work should preserve visual quality, content truth, speed and maintainability.

## 8. Control acceptance and implementation packet (2026-12-02)

### Research closure witness

At pre-correction exact head 7a1ccf724a982b1de51e5684bcefa8fcfb08c876, guard, metadata validation and gitleaks were successful; a duplicate guard was cancelled and headline autofix skipped. Main c2170148a506bf8ddfc0e01fcddede7ca6e59c3c; comparison ahead 44 / behind 2, 16 changed research-only files; GitHub reported mergeable, no inline comments or submitted reviews. Readback confirmed all 15 numbered reports and index entries. Independent register extraction counted 875 unique normalized URLs in the 14 principal registers, plus five numbered additions in Wave 9 §8.6; 880 declared entries. This audit is of documentation and URL identity, not fresh validation of all external sources. After correcting Waves 9/16 and this synthesis, use ONLY the new exact head's checks. No previous green SHA authorizes the changed head. No merge or deploy claim here.

### H1 owner handoff — ready for assignment, not a second active lane

Mode LANE; proposed owner: existing Nagornaya content owner / owner-designated editor, not assigned without owner decision. Re-anchor main and open work at execution; rollback reference at this audit c2170148a506bf8ddfc0e01fcddede7ca6e59c3c. No currently open Nagornaya PR found; Journal Letter and home work are distinct. Read current AGENTS, route profile, editorial source policy, article charter and owner invariants. Strict-native route owner src/pages/nagornaya/chast-4/index.astro directly imports NagornayaChast4MainShell.astro. data/route-profiles/nagornaya-chast-4.json declares legacyStatus reference-only. Do not edit historical snapshots to simulate production parity.

Bounded allowed product scope (subject to owner declaration): data/nagornaya/source-registry.json, src/components/nagornaya/chast-4/NagornayaChast4MainShell.astro, existing targeted Nagornaya integrity/registry tests if necessary. Read (do not duplicate) src/components/nagornaya/_shared/NagornayaClaimComparison.astro and src/components/nagornaya/istochniki/NagornayaIstochnikiMainShell.astro; both project registry data. Check any other current authoritative consumer discovered from imports/claim IDs before scope expansion. SectionV extraction is not automatically live owner. No shared CSS/JS, fonts, renderer, dependency, workflow, quiz, unrelated articles or doctrinal position changes. If shared/protected files require mutation, follow owner-approved scope policy.

Draft reader wording (not applied): «Грин критикует широкие трактовки ipsissima vox и требует учитывать богодухновенность и обещание Христа в Ин. 14:26. Узкое понимание, которое мы принимаем в этой серии, является нашим конфессиональным выводом, а не утверждением об официальной позиции семинарии». Review against exact source, avoid suggesting Green explicitly endorses our formulation. Registry must reflect same distinction in claim, presentation.title/claim, explains, doesNotProve, assumptionCost, seriesPosition, source annotation and evidence relations as applicable. Preserve existing claim IDs and high confidence only for the narrower evidenced critique, not for unproved endorsement. Existing validator requires claimIds/supports agreement, reverse evidence links, and supported literary-model record; do not simply mark old model unsupported while retaining contradictory evidence. Keep institutional claim unsupported without official evidence.

Run actual existing commands after bounded repair: node scripts/nagornaya-source-registry-test.js; node scripts/nagornaya-source-integrity-regression-test.js; npm run article:qa; relevant source link/route and print contracts under current owner rules. Existing integrity test checks both native and retained reference for historical phrases, and currently misses the specific sentence «Допустимая в TMS — но в строгих границах.» New assertion must target authoritative native output and registry without rewriting retained reference just to satisfy a new assertion; preserve old reference-only checks and do not weaken unrelated coverage. Add a negative mutation proving unsupported author/institution promotion is detected, not a generic banned-word rule. Capture exact-head build/CI, actual page and source list, claim card and relevant PDF before/after (text, geometry, pagination, visual review) if in print scope; no new renderer. Independent editorial review required before calling attribution repaired. Publish/merge only in authorized product lane and check deployed route. Report exact SHA, checks, evidence and residual limitations to canonical AuditRepo owner; this research note does not create a second master bug matrix.

### Implementation-assistant coordination — current main f50892514205978232ea69b3e7398a0f4ff26d68

Owner clarified role: implementation assistant, not a competing PDF/Reader owner. Preserve existing agents, their branches and technical ownership. Research assistant prepares evidence, bounded editorial correction packets and independent acceptance; PDF/Reader implementation goes through the existing surface owner. Do not start a parallel production lane merely because no open PR is visible; check unpublished/retired/superseded ownership and coordinate first.

Control-plane failure on a349bf66f74e31accce9616493f0c2ff922065b5: Shared Files Guard job 143166746767 / run 46794984145 checked merge ref 64c6f150783f61530256db1e118875f4c5e590d1 with base parent c2170148a506bf8ddfc0e01fcddede7ca6e59c3c; live target advanced to f50892514205978232ea69b3e7398a0f4ff26d68 when Journal Letter PR #2412 merged. Exact log: "Shared PR diff authority failed closed: Checked PR merge ref base parent c2170148a506bf8ddfc0e01fcddede7ca6e59c3c does not match live target f50892514205978232ea69b3e7398a0f4ff26d68". This is an intended fail-closed stale-merge-ref result, not a demonstrated shared-file collision. The intervening merge changes four Journal-specific files; current comparison of research branch to main remains 16 research-only paths. Gitleaks and metadata passed on the prior head; new exact-head guard/metadata/gitleaks required. No disabling or changing guard, no rebase/force push, no edits to PDF/Reader. This meaningful receipt refreshes the PR event; if target advances again, re-anchor before acceptance.

H1 current anchor: main f50892514205978232ea69b3e7398a0f4ff26d68 retains exact source-registry blob 22885f4b8e9e5192ef6508a8cc4db9e95f07f491 and native Part IV shell blob dcc280e2ef91ba51ef8424b5621d731860690fab; the unsupported institutional phrase remains. Prior #2387 portal agent work was extracted into #2401 and original PR closed, not a free authorization to take over all Nagornaya work. No active same-scope PR identified at this snapshot; existing owners retain route/print authority. H1 packet above is for coordination with existing content owner; no new implementation branch, no production changes and no claim that an agent has accepted it. Do not instruct PDF agents to change their already approved design or rerun heavy suites solely for this documentation change.
