# Генеалогия — действующий план развития отдела

**Scope:** /rodosloviye/ · Product, с источниковой сверкой Research и AuditRepo.
**Статус:** продолжаемая программа по прямому поручению владельца от 2026-12-05.
Это surface-local рабочий план, делегированный AGENTS-REFERENCE; не новый нормативный root, не вторая MASTER_BUG_MATRIX и не разрешение обходить evidence/publication gates.

## 1. Вход для любой новой сессии

1. Прочитать [AGENTS.md](../AGENTS.md), [router](../AGENTS-REFERENCE.md), этот план и применимые узкие контракты. Проверить свежий main, open PR и пересекающиеся ветки. Не продолжать чужого writer без handoff; не плодить ветки, отчёты и тесты ради процесса.
2. Начать с первого незавершённого полезного пакета в §4; при внешнем HOLD взять независимый пакет. Команда «продолжай» означает реальный repair/редактуру/приёмку в текущей сессии, а не новый общий аудит.
3. Сверять [Wave 4 программы AuditRepo](https://github.com/FedorMilovanov/AuditRepo/blob/main/projects/gb-is-my-strength/PROGRAM_CLOSURE_MATRIX.md) и [MASTER](https://github.com/FedorMilovanov/AuditRepo/blob/main/projects/gb-is-my-strength/verified/MASTER_BUG_MATRIX.md). Исторические закрытые дефекты не открывать без свежего witness; новые подтверждённые дефекты маршрутизировать в существующую MASTER, а не дублировать здесь.
4. Содержательная работа в route-local lane; shared/protected changes отдельно SYSTEM. Канонический branch + PR, exact-head checks, live witness только для production claims. Не менять main напрямую.
5. В §6 обновлять только реально завершённые пакеты, измеримые результаты, существенные блокеры и следующий шаг. PR — источник текущего head/CI. Не создавать отдельный док на каждую волну. Никаких обещаний завершения в фоне.

## 2. Источники истины

- [Route profile](../data/route-profiles/rodosloviye.json), [Astro route](../src/pages/rodosloviye/index.astro), [runtime](../src/components/genealogy/), [data boundary](../scripts/genealogy-runtime-data-boundary.mjs).
- [Build contract](../scripts/genealogy-build/README.md), [v1 curated input](../data/genealogy/genealogy.json), [edge annotations](../data/genealogy/v2/edge-annotations.json), [RU overrides](../data/genealogy/v2/ru-overrides.json), [Gospel occurrences](../data/genealogy/gospel-sequences.json). Generated projections must be rebuilt by canonical generator, not patched by hand.
- [Publishable data](../data/genealogy/v2/publishable/), [full corpus metadata](../data/genealogy/v2/meta.json), [validation](../data/genealogy/v2/VALIDATION.md). Raw/full corpus and experimental HTML/SVG are not runtime authority.
- [Foundation](GENEALOGY-FOUNDATION-2026-07-11.md), [June masterplan](GENEALOGY-MASTERPLAN-2026-06-18.md), [interface spec](GENEALOGY-INTERFACE-SPEC-2026-07-11.md), [engine contract](GENEALOGY-ENGINE-CONTRACT-2026-07-11.md), [owner visual references](design-references/selected/01_genealogy_references/): design intent/provenance, not commands to replace working ReactFlow or bypass gates.
- [Original strategy and external research](https://github.com/FedorMilovanov/AuditRepo/tree/main/projects/gb-is-my-strength/incoming/claude-genealogy-atlas-strategy/2026-07-11), [Research rules](https://github.com/FedorMilovanov/Research/blob/main/AGENT_RULES.md), [Research authority](https://github.com/FedorMilovanov/Research/blob/main/CURRENT_AUTHORITY.md). Read existing source material first; verify exact edition, verse/page, context, rights and promotion state.
- Product research inputs: [etymologies](../data/genealogy/v2/name-etymology.json), [research batches](../data/genealogy/v2/research/), [Table of Nations](../data/genealogy/v2/table-of-nations.json), [chronology](../data/genealogy/v2/chronology.json), [views](../data/genealogy/v2/views.json), [prototypes](../data/genealogy/v2/build/).
- Research snapshot fd85afefcb941d447b6c41477abef476cf53ce08: no dedicated genealogy corpus found by full path inventory; useful adjacent dossiers: [Sethite interpretation](https://github.com/FedorMilovanov/Research/blob/fd85afefcb941d447b6c41477abef476cf53ce08/ТРУДНЫЕ%20ТЕКСТЫ/SETHITE_INTERPRETATION_STRONGEST_CASE_GENEALOGIES_WORSHIP_AND_MARRIAGE.md), [Num 13:33](https://github.com/FedorMilovanov/Research/blob/fd85afefcb941d447b6c41477abef476cf53ce08/ТРУДНЫЕ%20ТЕКСТЫ/ARTICLE_2_NUMBERS13_33_TEXTUAL_APPARATUS_AND_GENEALOGY_CLAUSE_DOSSIER.md), [Bible corpus rights](https://github.com/FedorMilovanov/Research/blob/fd85afefcb941d447b6c41477abef476cf53ce08/BIBLE_CORPUS/00_BIBLE_CORPUS_RIGHTS_PROVENANCE_AUTHORITY_2026-08-06.md), biblical atlas geography. Dossier claims still require source-level verification. No automatic Research→Product promotion.

## 3. Dated baseline, not a second source of counters

Exact Product main inspected: `3e884f3c1123f6c5195b0e5d4b14c15b82ced092` (2026-12-05). Recompute on next material change, don't synchronize merely because main moved.

| Surface | Observed baseline |
|---|---|
| Raw v2 | 3056 persons, 2053 edges, 982 isolated; 2814 Russian names pending per generated metadata; raw remains phase1-draft |
| Curated publication | 154 unique persons, 181 unique relations, all endpoints resolve; one connected component in relation graph |
| Evidence | 75 reviewed (74 direct, 1 interpretive), 106 pending (105 parent, 1 spouse); 12 child-index maternal links are already reviewed; textual adjacency is never promoted into family evidence |
| Current graph topology | 158 explicit parent edges; 12 child-index, 10 spouse, 1 legal-parent. Current layout still does not draw child-index, spouse, or legal-parent relations as parent lines; Eve and Tamar remain isolated in the parent-only view. |
| Etymology | 256 records, 243 distinct key values including undefined, 3 missing-key records, 79 unique curated matches; 70 records lack individual sources array; 53 overlapping records lack it. Verify and deduplicate, not publish as-is. |
| Nations | 70 traditional counted nations + derived node + three branch roots = 74 tree nodes; 71 non-root classifications (17 certain, 19 probable, 17 disputed, 18 obscure); verify source locators, not just status labels |
| Chronology | 15 anchors, 8 era spans; 25 curated persons with MT data, 1 with LXX data |
| UX | current ReactFlow/Dagre, semantic zoom, search, focus, minimap, tour, comparison, details/evidence inspector; no new live/browser proof in Dec 5 audit |

PR #2137 / #2139 / #2141 / #2204 / #2211 / #2309 are historical work, not new open debt. #2211 integrated 11 name reviews (old AuditRepo 2825 count stale at this anchor). Dependency PR #2404 is separate SYSTEM work; don't update packages in this lane.

## 4. Ordered deliverables

| Package | Concrete result and acceptance |
|---|---|
| G01 — relation evidence (P1, start here) | Close the 13 pending explicit-field mother candidates: 11 textually supported and annotated, 2 false links removed. Repair Levi→Jochebed and reciprocal Amram↔Jochebed; keep Rahab↔Salmon spouse evidence pending, not direct/certain. Then review the remaining 106 pending (105 parent, 1 spouse) in batches; preserve exact endpoints, role, text vs interpretation and fail-closed admission. |
| G02 — family graph (P1) | After G01, restore qualified child-index links (Eve, Leah, Rachel, Rebekah, Tamar); model spouse and legal parent independently of parent ranks and biological traversal; preserve direct vs folded paths, filters, keyboard/touch, focus, no duplicate edges. |
| G03 — messianic and Gospel semantics (P1) | Separate textual sequences Matt 1/Luke 3 from harmonized golden spine/tour; preserve preferred project interpretation through Mary and Heli but visibly mark interpretation; review Kainan, Jeconiah, omissions, 3×14, Joseph legal relationship, never insert Mary into Luke text. |
| G04 — sources and person cards (P2) | Source links via existing Bible reference owner, correct declared translation and rights; accessible family navigation and return focus. Direct compare CTA candidate, verify actual flow before change. Distinguish relationship status and identity, avoid English/service jargon. |
| G05 — name etymologies (P2) | Repair missing/duplicate keys, fail closed for ambiguous English name matching, use exact TIPNR identities; verify spelling, lexical vs biblical wordplay, uncertainty and precise sources. Admit verified subset by publishable projection, not raw runtime import. |
| G06 — thematic atlas (P2) | Nations (Gen 10), Adam, Abraham, tribes, David, Levites/priesthood, women; reuse research and prototypes where valid. Portability fix for apply-nations-research.mjs; validate 70-count convention vs roots/derived entries, keep ethnic/geographic identification distinct from Scripture, no speculative modern ancestry claims. |
| G07 — chronology (P2) | Review ages and anchors against actual passages and textual witnesses, compute MT intervals with explicit assumptions, alternative LXX/SP only verified. Preserve conservative young-earth project stance, distinguish calculation from text, no claim of independent calendar certainty. Interactive timeline with readable mobile design. |
| G08 — expand certified corpus (P2/P3) | Use existing RU triage and review thresholds; prioritize thematic family batches, disambiguate names, verify relations and admission schema. 982 raw isolated may legitimately have no recorded relatives; never invent links to make connectedness green. Current closed-subset contract must be explicitly evolved before expansion, keep raw boundary. |
| G09 — interface, performance and discovery (P2) | Compare current UI to ten owner references, no speculative rewrite. Actual responsive controls, useful zoom levels, readable labels, deep links, static discovery/accessible fallback, print if appropriate. Measure payload, viewport render, interactions before scaling; test actual 154 and representative approved larger data. |
| G10 — acceptance (P1 ongoing) | Current targeted structural/geometry/gospel/evidence contracts, applicable Chromium/Firefox/WebKit normal/reduced motion and Light/Dark desktop/mobile, exact PR head CI and fresh live route interactions if claiming production. Reconcile only changed verified MASTER dispositions, preserve independent QA. |

Packages are independently mergeable lanes, not a requirement to finish all editorial reviews before any UI improvement. Never use speculative external research to auto-approve names/relations. Continue useful parallel-independent work under real HOLD.

## 5. Checks and execution

Choose directly affected existing scripts, not a new suite for each wave:
- `node scripts/genealogy-build/build.mjs test`, `node scripts/genealogy-v2-publication-audit.mjs`, `node scripts/genealogy-build/build-publishable-projection.mjs` (regeneration), `node scripts/genealogy-v2-publishable-audit.mjs`, `node scripts/genealogy-v2-edge-annotation-contract.mjs`.
- `node scripts/genealogy-v2-ru-review-report.mjs`, `node scripts/genealogy-v2-relation-review-report.mjs` generate review queues; no auto-approval. Don't commit disposable reports.
- Runtime: genealogy-runtime-data-boundary, genealogy-publishable-runtime-contract, genealogy-focus-contract, genealogy-geometry-contract, genealogy-gospel-contract, genealogy-browser-contract. Read invocation/fixtures and relevant existing workflows first; run production-like build for browser evidence. Protect exact-head evidence, existing negative witnesses and release checks.
- Respect [editorial policy](EDITORIAL-SOURCE-POLICY.md), [owner invariants](OWNER-INVARIANTS.md), [work modes](WORK_MODES.md), Research rights/provenance and AuditRepo resource protocol. No fabricated results, no wholesale dependency or shared UI changes.

## 6. Continuation checkpoint

- 2026-12-05: cross-repo source audit and plan captured. No fresh browser run or data certification claimed. Next: G01 direct verse batch; independently G06 portability and G05 identity validation if data regeneration is blocked. Inspect current open genealogy PR before creating another one.
- 2026-12-05: G01 first 12 mother relations accepted and merged via [#2442](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2442), merge `c460e5d6`; 54/181 reviewed, 127 pending, 11/11 applicable workflows including full browser and reduced-motion release gates. Next G02: materialize only qualified reviewed mother links; keep legal parent and unqualified children-index evidence out of topology. Remaining G01 evidence review is open. No live claim.
- 2026-12-06: G02 merged via [#2447](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2447), merge `d3acab24` — 12 reviewed maternal links, Dagre routing, zoom-compensated edge pointer targets, and a browser gate that now presses relationship edges through verified real clicks. Main carries 181 relations / 170 parent links / authorities 158-12-10-1.
- 2026-12-05: G01 source/evidence batch prepared for PR #2450: 11 explicit-field maternal links annotated; false Jochebed→Amram and Rahab→Salmon parent links removed; Levi→Jochebed added; Amram↔Jochebed made reciprocal and directly annotated; Tamar→Judah spouse assertion removed. Salmon’s person note no longer asserts an unproven marriage. Rahab↔Salmon remains one pending spouse interpretation. Resulting projection target: 75 reviewed (74 direct, 1 interpretive), 106 pending. Rebased onto the merged #2447 state; the parent-link total is 170 because the batch removes two false links and adds one. Exact-head CI still required.
- When a package changes materially, record actual delta, PR/commit and checks here, or link existing authoritative PR/ledger. Mark done only on exact evidence; release claims require live evidence. Update this checkpoint in meaningful batches, never mirror every main SHA.
