# Avraam W13 — source of truth, provenance and handoff (2026-12-30)

**Author lane:** Atlas Runtime Reliability · **Base:** `main @ 1577c8571` · **Status:** decision-support package for MAX ATLAS / ASTRO lane. Nothing in this package modifies the frozen export, `integrity.json` or `AvraamMap.astro`.

## 1. The authoritative chain (verified byte-for-byte)

```
GB main  karty/_engine/map-engine.js      (shared engine, mutable in github.com/FedorMilovanov/gb-is-my-strength)
   │  engine input pin (git blob SHA-1)
   ▼
AuditRepo  projects/gb-is-my-strength/prototype/atlas-avraam/
   build.py:  engine.js ── patch --batch --fuzz=0 -s -o - engine.js engine-study.patch → pilot.js
   build.py:  Abraham.html = template.html with @@ENGINE ← pilot.js (+ CSS fragments, images, route data, …)
   web.py (release/): verifies Abraham.html SHA-256 == 181883ff36d0b1539532d56633cbfd4393b3f01cd4e9a273c41c611adf021ec3
              splits base64 assets → hash-named webp/css/svg/route.json/map-engine.js
              writes integrity.json (SHA-256 of every emitted file)
   export-avraam-w13-photo-index.mjs (this repo, merged in #2570):
              deterministic one-purpose correction of the exact W13 renderer
              input SHA-256 223ffd39d077438a02d7d6b711ecd49d7edbbf10ed706a256ba628b8fd24049f
              output SHA-256 66c6ad36a9d15d338217880b73a085e981f66bc50d88b9984a6b795b90eb7024  ← shipped bytes
        │
        ▼
GB main  public/karty/avraam/atlas-w13/66c6ad36a9d15d33-map-engine.js  (pinned, JS must not be hand-edited)
         src/components/karty/avraam/AvraamMap.astro imports the frozen route-1d0708dfd4909c48.json + this engine
```

**Verification of the chain (all green, reproduced twice 2026-12-30):**

| Link | Evidence |
|---|---|
| engine input is GB blob `328ff380d622e9617250365fa817911069a5b6cc` (255,179 bytes) | `git cat-file blob` + SHA-1 git-object match (ASTRO `baseline.json` pins this hash; PR #2454) |
| route input is GB blob `5f1abddb90f5781188eb0bfd6d30ac260f50fc23` | same method; `git cat-file blob 5f1abddb…` verified |
| `pilot.js` = engine + `engine-study.patch` (316 lines, 19 hunks) | `patch --batch --fuzz=0` rc=0 ⇒ `pilot.js` SHA-256 `8b32d97f0cc346eb307ec9ef7633df216c15fd9cdf3b70f56e16421a3582e566` |
| frozen bundle `66c6ad36a9d15d33-map-engine.js` (sha256 `66c6ad36…b7024`) | (a) `integrity.json` entry matches file bytes; (b) engine region of the frozen bundle is **byte-identical** to pilot with the three `web.py` guard substitutions + trailing-space normalization + the two `photo-index` substitutions (`for(const [index,ph] of photos.entries())`, `im.dataset.photoIndex=String(index)`). Standalone ASTRO app (`;window.abrahamAtlasEdition={…`) begins at offset **257,704**. |
| frozen assets == `integrity.json` | checked for the engine bundle and `route-1d0708dfd4909c48.json` |
| `scripts/export-avraam-w13-photo-index.mjs` reproduces the transform deterministically | input SHA-256 assertion (`223ffd39…`) is a hard contract; output == shipped bytes |

## 2. Answers to the mission questions

**- Актуальный авторитетный исходник W13:** the ASTRO prototype in AuditRepo, branch `astro/gb-atlas-avraam-w04` (PR [#759](https://github.com/FedorMilovanov/AuditRepo/pull/759), **OPEN**, author FedorMilovanov), files: `build.py`, `template.html`, `engine-study.patch`, `journey.js`/`frieze.js`/`museum.*`/`atlas.css` etc. GB of record for the *selected edition* is nevertheless `gb-is-my-strength`: AvraamMap.astro + `integrity.json` + W13 assets + docs/atlas/avraam-release.md pin the *deployed* edition.
**- Владелец и ownership:** ASTRO lane (author of PR #759); integration coordinated by MAX ATLAS; in GB the route/artifacts are owner-selected W13 (decision 2026-12-12) — GB does not carry the authoritative engine *source*, only the engine itself.
**- Связь исходников с native bundle:** chain in §1 — the frozen bundle's engine region is rebuildable from GB git objects + ASTRO patch byte-identically (§4).
**- История экспортов:** W13 built on #2445/#2454 blobs → #2557 (closed unmerged; superseded by #2570) → #2570 merged `7de3dfafc` ("integrate owner-selected Avraam W13") → current `integrity.json` single-entry hash. Photo-index correction landed inside the #2570 artifacts via the merged transform script.
**- Происхождение integrity.json:** emitted by `release/web.py` (names from content hashes; `integrity.json` written from the emitted set). The shipped file is consistent with exactly one generation path.
**- Канонический механизм сборки:** `python integrity.py && python terraincheck.py && python build.py` (builds Abraham.html from GB-verified inputs, fuzz=0 patch, ACM template) → `release/web.py` (Abraham.html → GB web assets) → `node scripts/export-avraam-w13-photo-index.mjs` (one-purpose correction) → `node scripts/verify-avraam-edition.mjs dist` (Gate; refuses stale assets). See `docs/atlas/avraam-release.md` ("Воспроизводимая поправка … #2557 … #2570").
**- Роль #2557:** historical predecessor of #2570. Its artifact set was **not** what ships; the shipped bytes went through web.py + the merged photo-index transform. The transform's role is the narrow photo-index correction for the *exact* W13 renderer — nothing more; treat it as a **closed, one-purpose step**, not a general syncing mechanism. Its deterministic design is the model for what a future approved transform should look like — nothing else about it is canonical.
**- Более новые решения других агентов:** none touching the W13 *export provenance* (as of `main @ 1577c8571`, 2026-12-30); #2627/#2631 (this lane + skip-links) corrected the shared engine *after* W13 froze; my adversarial battery (this PR) extends the shared contract. No agent so far produced a W13 rebuild; none attempted a W13 hand-edit (would fail `verify-avraam-edition.mjs`/`integrity.json` checks).

## 3. What the frozen export still carries (defect inventory vs. `main`)

See the sibling note `audit/arena-atlas-2026-12-30/w13-avraam-lifecycle-decision-package-2026-12-30.md` (2026-12-30) for the full byte-indexed inventory: zoomRepeatTimer free of `_cleanupAll`, no `pointercancel/touchcancel/blur/pagehide` release, marker-focus/toast/share raw timers, untracked loading-progress 800→300→400 chain, legend MutationObserver never disconnected, plus the same classes inside the standalone embedded app (own camera/observer teardown unverified from bytes — needs source audit). All of these are **already fixed for the shared engine on `main`** (#2627, `58fc13ca1`, with 82/82 correctness checks and 288/288 placement cases locally green).

## 4. The Option A fast path, made concrete

ASTRO `build.py` hard-fails unless the engine input matches the pinned SHA-1 (`baseline.json`). To rebuild W13 on the current, lifecycle-safe engine, the ASTRO lane needs:

1. refresh the pinned engine source to `karty/_engine/map-engine.js` @ `main` (git blob `84ac02fa26adb0e5f693bb96cefdac2dfbd54aed`, 255,774 bytes; SHA-256 `d8d9e09a…`);
2. rebase `engine-study.patch` — **prepared in this package** at `02-engine-study-rebased.patch` (SHA-256 `dffb00e31b494afcb5bdb3462bfa3b9015098211c4909656a2a0c59fd6ac3cde`); verified: `patch --batch --fuzz=0` applies cleanly to the current engine and all 19 ASTRO hunks survive. Vendoring note (2026-12-30): 5 trailing-whitespace-only lines were normalized to empty lines to pass the repository-wide whitespace gate — a unified-diff context line for an empty source line is normally a single space, but the gate treats the vendored patch as ordinary added content; normalization is the only deviation from the pre-normalization SHA-256 `4680fa57…` and re-verified fuzz=0-clean;
3. re-run `build.py`/`web.py`/`export-avraam-w13-photo-index.mjs`; the photo-index transform must be **re-derived or ported into the ASTRO source** (recommended: port — do not re-run blindly against a new bundle);
4. update the three GB artifacts in one PR (by the responsible lane, not force-pushed): `public/karty/avraam/atlas-w13/*` (re-exported, hash-named), `public/karty/avraam/atlas-w13/integrity.json` (regenerated), `src/components/karty/avraam/AvraamMap.astro` import paths/preload + `docs/atlas/avraam-release.md` provenance paragraph.

Two independent clean builds would satisfy requirement #3 of the mission; that execution belongs to the source owner (AuditRepo is read-only for this lane).

## 5. Handoff statement

This package (plus the failing-to-green adversarial contract in `scripts/map-engine-correctness-browser-test.mjs`) is delivered into the GB repository as the engineering-readiness artifact. **Integration into W13 itself is not presumed.** Next: MAX ATLAS / ASTRO lane either (a) confirms Option A rebuild, or (b) returns sign-off to keep the frozen export and accept the documented residual risk (Option C). On (a): after the rebuilt export lands via a normal PR with `verify-avraam-edition.mjs` green, this lane re-verifies locally (correctness 82/82, placement 288/288, visual-equivalence witnesses) and reports back.

## 6. Command kit

```sh
sh audit/arena-atlas-2026-12-30/w13-handoff/01-verify-provenance.sh
ENGINE_STUDY_PATCH=/path/to/engine-study.patch sh audit/arena-atlas-2026-12-30/w13-handoff/01-verify-provenance.sh
GB_ENGINE_PIN=84ac02fa26adb0e5f693bb96cefdac2dfbd54aed   # git blob sha1, main @ 1577c8571
```
