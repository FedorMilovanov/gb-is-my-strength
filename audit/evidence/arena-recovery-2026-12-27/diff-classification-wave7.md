# Wave 7 canonical dirty-diff classification

## Scope and method

Classification date: 2026-12-27 UTC (session date). Canonical branch HEAD at classification: `c71169d71f7d7b0667f943576cd4e6d41064ab50`. The pre-existing canonical dirty inventory was **37 tracked files (+1965/-6530) plus 10 untracked files (47 paths total)**. The SW checkpoint commit did not include any of those dirty paths; before this report was added, canonical status and tracked-diff hashes were `b8142690b27366804d86249c2b94a9c877788455f1380bca00d3b6fa56cc1728` and `e575830f3b6ff48aa5757c246f543380b8f8d9def3e15177ed77495e7584f57c`.

Working-tree blobs were compared with live MAIN `077097203acb57556fc18fbc50c70e0763cafb4c`, open #2536 `462af36f17395d738391245877bba01a5eea9e38`, stacked open #2614 `48e3e8a453b17d63be337562a444e6ad2c9fbaad`, and related observed heads #2613 `8898b9365837291c3f8b897eac1eabd3c1d6a7db`, #2580 `b4c552611b76027ae99d7633b22c50b33e9e9dad`, and #2616 `2651b3c7385636b672e02dab4d6bea8b9a1ea7f8`. Stale matches were checked with Git blob history and ancestry. No dirty file was staged, committed, pushed, deleted, renamed, or overwritten by this classification.

A = verified unique product fix; B = confirmed present in current MAIN or a merged successor; C = research-only material; D = browser/audit evidence; E = stale/replaced solution; F = unfinished or unverified experiment; G = accidental foreign/active-donor or generated change.

## Disposition counts

| Class | Paths | Disposition |
|---|---:|---|
| A | 0 | No dirty path is promoted as a verified unique product fix. |
| B | 0 | No dirty path is confirmed integrated into current MAIN/a merged successor. |
| C | 11 | Preserve as research-only material; the trial dossier remains unpublished. |
| D | 1 | Preserve as browser/audit evidence, not as a product implementation. |
| E | 10 | Do not recover independently; exact blobs belong to stale ancestor `10973c5a266b743093cf12d64de40e1f23ee1518` of #2536/#2614. |
| F | 3 | Keep protected and unverified; require ownership and targeted evidence before any selective recovery. |
| G | 22 | Do not integrate separately; exact active #2536/#2614 tree state or generated donor output. |
| **Total** | **47** | **No dirty path was promoted by this wave.** |

## C — research-only materials (11)

- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE10_2026-12-02.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE11_2026-12-02.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE14_2026-12-02.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE4_2026-12-01.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE5_2026-12-01.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE6_2026-12-02.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE7_2026-12-02.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE8_2026-12-02.md`
- `research/PDF_PUBLISHING_QUALITY_ENGINEERING_WAVE9_2026-12-02.md`
- `research/trials/dve-rodoslovnye-hrista-mf-1-lk-3/ARTICLE.md`
- `research/trials/dve-rodoslovnye-hrista-mf-1-lk-3/PRIMARY-SOURCE-DOSSIER.md`

These files are exact #2536/#2614 donor state. The PDF waves explicitly describe research-only scope; the trial article/dossier is unpublished research material, not a production change.

## D — browser/audit evidence (1)

- `audit/arena-cohort/2026-12-05/A09-TACTILE.md`

This is an audit/evidence report with historical browser results. It is not evidence that the other dirty product files are current or verified.

## E — stale/replaced donor snapshots (10)

- `scripts/genealogy-browser-contract.mjs`
- `scripts/genealogy-spatial-contract.mjs`
- `src/components/genealogy/DetailPanel.tsx`
- `src/components/genealogy/GenealogyTree.css`
- `src/components/genealogy/GenealogyTree.tsx`
- `src/components/genealogy/semanticGraph.ts`
- `src/components/genealogy/spatialIcons.tsx`
- `src/components/genealogy/spatialScene.ts`
- `src/components/rodosloviye/RodosloviyeBody.astro`
- `src/pages/rodosloviye/index.astro`

Each working blob exactly matches commit `10973c5a266b743093cf12d64de40e1f23ee1518` (`Restore G09 candidate with current MAIN and narrow culling guard`), which is an ancestor of both observed #2536 and #2614 heads and is not an ancestor of MAIN. Later donor commits contain different blobs. These are stale snapshots, not independent fixes.

## F — unfinished/unverified local experiments (3)

- `css/site.css`
- `src/components/genealogy/SpatialAtlasView.css`
- `src/components/genealogy/SpatialAtlasView.tsx`

- `css/site.css`: working blob `ec39b650bb87d06d2d71f5f7a4306582283ebe1a`. Compared with observed #2613 head `8898b936...`, it also contains additional uncommitted share-dialog `.sd-grid`/`.sd-btn` layout changes. It is not a clean standalone #2613 or #2616 fix and must not be integrated as one.
- `src/components/genealogy/SpatialAtlasView.css` and `.tsx`: no matching committed blob was found. They diverge substantially from both active donor heads (against #2536: 41 additions/173 deletions and 187 additions/456 deletions respectively). They overlap the active genealogy lane and have no current targeted verification in this classification.

## G — accidental foreign/active-donor and generated changes (22)

- `.github/workflows/genealogy-spatial-browser-history.yml`
- `.github/workflows/genealogy-v2-publishable-contract.yml`
- `data/scripture-search-index.json`
- `public/karty/avraam/atlas-w13/66c6ad36a9d15d33-map-engine.js`
- `public/karty/avraam/atlas-w13/6f8cd126bad3ca8f-map-engine.js`
- `public/karty/avraam/atlas-w13/atlas-5dd7b0bf4ee2df71.css`
- `public/karty/avraam/atlas-w13/atlas-fea1400ffb661820.css`
- `public/karty/avraam/atlas-w13/integrity.json`
- `scripts/genealogy-g01-g02-composition-contract.mjs`
- `scripts/genealogy-g09-spatial-model-contract.mjs`
- `scripts/genealogy-v2-l1-sons-of-israel-contract.mjs`
- `src/components/bible-history-archaeology/BibleHistoryLanding.astro`
- `src/components/genealogy/PersonNode.tsx`
- `src/components/genealogy/RelationshipInspector.tsx`
- `src/components/genealogy/SplitView.css`
- `src/components/genealogy/SplitView.tsx`
- `src/components/genealogy/publishableAdapter.d.ts`
- `src/components/karty/KartyHeroSection.astro`
- `src/components/karty/avraam/AvraamMap.astro`
- `src/components/karty/ishod/IshodMap.astro`
- `src/components/konfessii/KonfessiiPageHead.astro`
- `src/components/map/MapStyles.astro`

These paths are byte-identical to the observed #2536/#2614 tree state (including deleted old generated Atlas assets and their untracked replacements). They are protected active-lane material, not independent verified changes to MAIN. In particular, workflow, generated map/CSS revisions, search index, genealogy components and map components must remain with their owners; do not delete or overwrite the old/new generated assets to make the diff look clean.

## Required next action

Preserve the canonical dirty worktree unchanged. Any selective recovery of F requires an explicit owner/handoff decision, a fresh exact-head ownership check, and targeted tests. Any future integration of G must be through the owning PR or a documented successor, not through this recovery branch. No PR closure, deployment, or release is implied by this report.
