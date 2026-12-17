# W06 — Native Music Reader proof

A **disposable local native Astro experiment**, not a production route. The checked-in files do not register or publish a route and do not alter any canonical Reader component. The earlier Arena preview remains intact.

## What this proves

- The article uses the real SeriesReaderChrome, ReaderPreferencesHead and defineSeriesConfig from GB MAIN 7de3dfafc06a7b47a8902dd52b565997db2fbcff.
- The prototype content is extracted from the current music/history/iustin.html at staging time; no fork of article prose, no duplicated Reader runtime.
- series-cantus.css changes presentation only. The canonical rail's hardcoded brown gradient needed a narrowly scoped paint override. Geometry and interaction owners remain untouched.
- The prototype PSALMVS and OT hubs are navigation destinations, not numbered, supposedly published articles. The only demonstration article is Iustin.

## Reproduce

1. Prepare a separate disposable clone of the exact MAIN SHA above. Install the existing lockfile using Node >=22.23.4 (Astro 7.4.12).
2. From this Arena checkout run: python music-worship-arena/native-preview/stage.py --disposable-checkout PATH_TO_DISPOSABLE_MAIN
3. Run: python music-worship-arena/native-preview/verify.py PATH_TO_DISPOSABLE_MAIN EVIDENCE_DIR PATH_TO_NODE_EXE. Python Playwright and Chromium/WebKit must be installed. The test starts a localhost-only dev server and terminates it in finally.
4. Evidence contains report.json, astro.log and 16 screenshots (4 widths × 2 engines × light/dark). The verifier checks 8 combinations and light/dark/sepia preference transitions. Exit status is nonzero for failed conditions.

The temporary astro.music-preview.config.mjs retains MDX/React but excludes the production-only desktop projector. On this Windows environment the normal dev config failed at scripts/lib/reader-desktop-contract.js with require is not defined. This experiment does not certify the production build.

## Remaining production work

Native route selection, registry ownership, series registry, editorial metadata, authenticated historical media, normal typed editorial content, engine contracts, engine guard, full interaction/visual and release certification. Keep noindex until editorial approval. Do not copy preview scripts to production. Coordinate with the separate Reader system PR #2525 before touching shared files.

## W07 — musical paper / CANTUS EDITION

Compared five local CSS directions: ghost score, manuscript margins, codex watermark, book fibre, and combined edition. Selected the combination of quiet paper grain and peripheral decorative staff silhouettes; these are original decorative abstractions, not historical notation or playable music. Mobile (<900px) retains only grain; prose has an opaque paper surface with no staff images at any width. Print removes all decorative paper layers. Scoped theme selectors preserve the design through canonical sepia/dark transitions. No shared geometry or Reader runtime changes.

Final native dev verification: 40/40 across Chromium/WebKit, 320/390/834/1440/1920, all three themes, nominal ink/paper contrast, no overflow, no preview controller, and print background removal. Reproduce after staging: python music-worship-arena/native-preview/verify-paper.py PATH_TO_DISPOSABLE_MAIN EVIDENCE_DIR PATH_TO_NODE_EXE. The report binds the tested CSS SHA-256. Native production build is still not certified. Full browser evidence stays in the external temporary directory; see evidence/w07-paper-desktop.jpg and evidence/w07-paper-mobile.jpg for selected real renders. No claim that motif is historical or that physical PDF export was tested; print media emulation only.

## W08 — quieter musical imprint and canonical article hierarchy

Transfer the CANTUS visual-lane W01 editorial decision (title before artwork, no duplicated title, correct 1376x768 intrinsic dimensions, true figcaption) to native preview. W08 changes only native-preview; no merge or mutation of CANTUS's branch. Replace equal repeated staff bands and diagonal fibre stripes with varied ornamental staff fragments and fine layered paper dots. Introduce double-rule cadence ornament; not a historical score or playable notation. Keep opaque reading lane and print-media protection.

Final native dev verification 98/98 on exact MAIN base: Chromium/WebKit, seven widths (320/390/768/834/1024/1440/1920), three themes, editorial order and intrinsic image size, print CSS, canonical preference clamping at 125%, and independent non-persistent CSS token stress at 160%. The legacy site.css @media(max-width:360px) rule .article-body p,.article-main p {font-size:16px} blocks text scaling at 320px (both engines); local scoped CANTUS remedy preserves the preference multiplier without changing shared files. The 160% stress probe measures actual paragraph font-size increase, not merely the stored preference. Evidence/report and screenshot boards w08-390.jpg and w08-1440.jpg. Production build and actual PDF export remain unverified.

## W09 — owner direction: one continuous reading plane

No elevated central article sheet, side shadows, framing or separate central paper stripe. The rail and right controls remain canonical; paper grain belongs to the whole viewport canvas, all central wrappers are transparent. Only faint musical ink fades into the wide outer margins (>=1360px), with a 1000px protected central zone. Smaller widths retain continuous grain only. The article measure, shared Reader files, and control geometry are untouched. Independent computed-style diagnostics on native CANTUS and local Gill at MAIN confirmed inherited page-wrap shadows; no claim that all production routes exhibit the same issue. W09 native dev matrix 98/98 across seven widths, both engines, all three themes, transparent/flat central wrappers, protected reading lane, text scaling and print CSS. See evidence/w09-flat-paper.jpg and evidence/w09-report.json. Production not yet certified.

## W10 candidate — canonical chrome palette (NOT CERTIFIED)

Scoped presentation-only delta on W09 `3aca246`: rail highlight and shadow, settings surface and selection tint, both canonical TOC sheets, right-corner ink and mobile bottom bar. Uses the real IDs `partTocOverlay` and `seriesTocOverlay`; the latter replaces the invalid experimental `seriesOverlay` selector. No changes to the common Reader or the flat central reading plane.

The initial local W10 run stopped after one mobile settings screenshot, without a complete report. Device communication timed out; the local dev log also contained 404s for /nagornaya/tw.min.css/, /404/ and /pagefind/pagefind.js/. The first QA version tried a nonexistent data-overlay-close control in the article TOC. The revised verify-chrome.py checks real controls, records each result immediately, uses isolated contexts, preserves all HTTP and runtime errors and continues after interaction exceptions. Those missing resources are **not waived**. The production-only dev configuration limitation from W06 still applies.

Reproduce on exact MAIN after staging this candidate: `python music-worship-arena/native-preview/verify-chrome.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXECUTABLE`. Also rerun the unchanged W09 verify-paper.py (98 checks). Do not merge this lane or report W10 PASS until fresh browser results and screenshots are reviewed. The last certified Arena HEAD remains W09. This isolated branch is only a durable candidate, not an additional Reader implementation or production route.

### W10.2 — faithful test surface

Fresh W10.1 browser run reproduced mobile click interception by Astro's development-only toolbar in both engines and all three themes at 390px. Desktop settings and rail checks proceeded. The isolated dev configuration disables the toolbar (not a production UI change). Do not use forced clicks, DOM removal, or waive resource failures. Rerun the same browser contract on the exact candidate before integration.

### W10.2 certification — native preview only

Exact candidate fee5bb6106a12056335db780266ac8e161368d8c on MAIN 7de3dfafc06a7b47a8902dd52b565997db2fbcff: 114/114 real panel lifecycle, palette, fold, flat-plane and page-observed resource checks across 18 engine/viewport/theme cases; unchanged W09 paper regression 98/98. Compared real mobile settings, mobile article TOC and desktop settings screenshots. No forced clicks or waived browser errors. The isolated dev toolbar was the cause of the six earlier click interception failures. The Astro dev server log still contains requests returning 404 for production-only resources (Pagefind, legacy CSS and /404); these did not appear as failures in the browser contract, and production resource availability and search remain uncertified. Evidence is bound to the exact CSS/config/QA hashes in evidence/w10-chrome-report.json. No shared Reader files changed; no production route or deploy. W10 candidate can now be integrated into the Arena preview branch.

## W11 — single native article staging (static checkpoint)

Mode LANE; owner MAX MUSIC; base Arena `3aa736d2662f5cb8af673d2f5d9dcd0ea715eaa0`, local MAIN/rollback `7de3dfafc06a7b47a8902dd52b565997db2fbcff`. Scope only native-preview staging and template. Adjacent CANTUS visual lane and shared Reader PR #2525 untouched. Authority: AGENTS.md, SEARCH_INDEX_POLICY.md, page-ownership guard, canonical SeriesReaderChrome. No production registry or runtime edits.

The W10 staging copied the legacy Justin page alongside the native article and placed a raw .html body under src/pages, which the route ownership guard treats as a page source. W11 moves the raw fragment to src/components/music-native-preview, excludes the old Reader HTML and its isolated JS/CSS from the disposable public mirror, redirects the three overview pages' article links to the native route (exact source counts: {"index.html":5,"psalms/index.html":5,"ot/index.html":3}), retains source HTML unchanged, and gives test pages noindex plus Pagefind ignore markers. No data-pagefind-body marker added. The unit test `python music-worship-arena/native-preview/verify_routing.py` exercises the staging helper on fixtures. These safeguards do not prove Pagefind index exclusion in a real build; preview assets in public must NOT be copied into production. Build-only route registration alone would not prove asset exclusion. The existing stage.py remains explicitly disposable; do not run the standard production build from this staged tree.

Required next gate: fresh exact MAIN disposable staging, native navigation/browser checks, unchanged paper/chrome contracts, and a production-like route and search audit before any actual public registration. Commander offline during W11; no new native browser PASS claimed. Last browser-certified checkpoint remains `3aa736d2662f5cb8af673d2f5d9dcd0ea715eaa0` (212/212). No production route published.

## W12 — verified single native route and preview search exclusion

Fresh disposable checkout of exact MAIN 7de3dfafc06a7b47a8902dd52b565997db2fbcff, staged exact Arena 32caf21dd088f156275156e0d81fc1540886e0d2. Verified package-lock bytes against previous exact-base test checkout. Python routing fixture tests 5/5. Navigation/index contract 79/79 (24 actual entry/back scenarios: three overview pages x two widths x Chromium/WebKit x JS on/off; 13 rewrites and no duplicate HTML/runtime; native article serves HTTP 200). Actual Pagefind v1.5.2 on a five-document snapshot (four rendered preview pages and a positive control without data-pagefind-body): exactly one indexed page, positive control searchable, no preview result for the three Russian query probes. First run had 75/77 due to caller passing package directory rather than CLI file; exact CLI rerun 79/79. Existing paper and chrome contracts rerun unchanged: 98/98 and 114/114. Combined W12 browser/index results 291/291, plus 5 fixture tests. No production search inclusion, build, deployment or new live route is claimed. Astro dev still has legacy resource 404s not observed as failures by page contracts; actual site resource availability remains an open production gate. Run after stage.py with a fresh empty evidence directory: python verify-navigation.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXE PAGEFIND_CLI (the actual Pagefind 1.5.2 lib/runner/bin.cjs path, not its package directory). Report binds exact source and script hashes.

## W13 — canonical preference owner on current MAIN

Exact disposable MAIN: `7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f`. The music source tree is pinned to `9f4c5cf4ef9ddca8ea40f1dace96657eba67e99c`; the normalized source/component commit is `9f4c5cf4`. The native article is now a real Astro component route under `src/pages/music-native-preview/iustin/`, with its raw article body under `src/components/music-native-preview/`. The route is registered only as `owner=astro-noindex`, `status=build-only`; it remains `noindex,nofollow,noarchive`, and the rendered overview pages carry `data-pagefind-ignore="all"`.

The three static overview pages are rebound to the site's canonical `GBReaderPreferences` owner (`ReaderPreferencesHead` / `reader-preferences.js`). The old `gb:arena:music:preferences:v1` key is deliberately left untouched and ignored; the overview runtime retains only its dialog controller. The native article continues to use the existing `SeriesReaderChrome`; no shared Reader implementation was modified.

W13 verification on the exact MAIN base:

- Navigation, canonical preference ownership, and real Pagefind positive-control/exclusion test: **167/167 PASS**.
- Paper layout, seven-width reflow, computed contrast, archival image integrity/lightbox, and print CSS: **98/98 PASS**.
- Native Reader chrome, settings, both TOC overlays, mobile bar, rail, and observed resource errors across Chromium/WebKit: **114/114 PASS**.
- Native article state and interaction matrix: **8/8 PASS**.
- Staging/route fixture contracts: **8/8 PASS**.

Total: **395/395 checks PASS**. The mobile WebKit TOC test now waits for the real `GillMobileOverlayActivationBoundary` to be connected, visible, non-inert, ARIA-linked, and closed before issuing a normal user-like click. It does not force or dispatch clicks. The final full matrix passed after this readiness gate.

Reports are retained in `evidence/w13-navigation-report.json`, `w13-paper-report.json`, `w13-chrome-report.json`, `w13-native-report.json`, and `w13-routing.log`. Selected visual witnesses: `w13-hero-1440-light.png`, `w13-hero-390-light.png`, `w13-edition-1440-dark.png`, `w13-edition-390-dark.png`.

**Release boundary:** this is a disposable native-preview integration, not a production release. The staged `public/music-worship-arena/` mirror must never be copied into the production build. The standard production build, public route, production search inclusion, and deployment are not certified. The article remains a demo pending historical/editorial revision; the 1562 Geneva Psalter facsimile also requires the Bibliothèque de Genève attribution and voucher/notification before public reproduction. The Astro dev log still records legacy-resource 404 requests; these were not observed as failed responses in the page-level browser matrix, so production resource availability remains an explicit gate.
Ownership validation: `node scripts/check-page-ownership.js` passed on the source branch (116 Astro `src/pages` files declared; 117 explicit ownership entries, including the new build-only route). `route:profiles:check` is **inconclusive in this sparse checkout**: the checkout omits legacy `about/`, `articles/`, `baptisty-rossii/`, `nagornaya/`, and other reference trees, producing 72 missing-ledger/legacy-reference errors unrelated to `/music-native-preview/`. Rerun route-profile/metadata checks from a full checkout before any production promotion; do not treat this sparse-checkout failure as a music-route failure or as a pass.

## W14.1 — source-accurate Justin article

Exact editorial source 019c9308082b68d44111078f9be9c48ccca4a62c,
disposable MAIN 7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f.
W14 first separated Apology 13 (hymns) from 65–67 (worship),
revised the uncertain Augustine attribution and synchronized source
and native article. W14.1 linked Dialogue 98–106 and Acta Justini,
added PL 36, 914 / CCSL 39, 986 and a Latin-text witness for
Enarratio in Psalmum 72.1, and aligned the overview and article copy.
The English-default Glossa Catholica link was replaced because its
numbering presented the previous psalm. No new historical image,
melody or claim about an exact second-century musical order.

- Initial W14 navigation: 165/166, one WebKit 1440 no-JS OT click
  actionability timeout (retained report).
- Isolated repeated scenario on the initial W14: 8/8, ordinary
  clicks, no forced interactions. Flakiness suspected, not proved.
- Fresh staging of exact W14.1: 15 rewritten links (5/7/3),
  canonical preference owner, legacy article/runtime excluded.
  Navigation and actual Pagefind exclusion with positive control
  167/167; native article/theme/anchor matrix 8/8; routing fixtures
  8/8. No test threshold weakened.
- [Navigation](evidence/w14-navigation-report.json),
  [native matrix](evidence/w14-native-report.json),
  [initial failure](evidence/w14-initial-navigation-report.json),
  [isolated probe](evidence/w14-ot-webkit-probe.json),
  [reviewed viewport renders](evidence/w14-editorial-viewport.jpg).

W13 paper/chrome and standalone visual matrix remain historical
evidence, not fresh W14.1 certificates. The 12-minute reading-time
metadata still needs verification against the revised text and the
site's canonical reading-time policy. Production build, SEO,
resource availability and public-release rights/notification remain
open. No production deployment.


## W15 — reading metadata and fresh native visual certification

Editorial source da38b290e749009699cc117535306bd75e1204ee,
disposable MAIN 7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f.
The article contains 809 words including headings and bibliography,
excluding the demonstration note, counted by Unicode letter sequences.
The estimate is 180 words/minute, rounded up to 5 minutes. This is a
documented local editorial estimate, not a claimed site-wide speed rule.
The native Reader uses one readingMinutes constant for the article
card, caption and both progress totals. Static preview caption matches;
unmeasured overview durations were replaced with section-type labels.

Fresh verification: paper 98/98; Reader chrome 114/114; native
matrix 8/8 (all eight explicitly check caption, part and total
minutes); routing contracts 8/8. Total 228/228 checks.
[Paper](evidence/w15-paper-report.json),
[chrome](evidence/w15-chrome-report.json),
[native metadata](evidence/w15-native-report.json),
[reviewed viewport renders](evidence/w15-reading-time-viewport.jpg).
The W14 navigation certificate is prior evidence, not a fresh W15
navigation run. The Astro dev log still shows requests returning 404
for /404/, /nagornaya/tw.min.css/ and /pagefind/pagefind.js/; these
require separate resource/production diagnosis. No public deployment.

### W17: retired legacy Reader route and explicit design ownership

The full legacy article is preserved as a non-route historical reference at `scripts/music-worship-arena/fixtures/iustin-legacy.html` (SHA-256 `48186eab52c5ed3c32fc628e69968e06d51ef0f513460a5df1f6bf2b8292ecea`). No second reading surface or capability exception is introduced. All 16 former article links in the four design pages now target the canonical native preview, retaining anchors. Four static design pages are explicitly legacy/build-only in page ownership and profiles; no public publication is authorized. The native stage verifies the archived body byte-for-byte, and stages only the native route into disposable MAIN. Historical W15/W16 reports and raw legacy QA retain their original revision provenance; run old QA against its original source, not the current native topology.


### W19: canonical preference ownership in the source itself

The exact W18 Shared Files Guard failure was a literal ReaderPreferencesHead render mismatch. The same guard also requires every full legacy HTML head to load the versioned canonical preference bootstrap, stylesheet and runtime. All four active design pages now satisfy that contract directly; the three musical overviews have no route-owned preference bootstrap or localStorage writer. Their existing editorial palettes consume data-reader-theme. The internal design gallery retains its original dark palette and adds light/sepia palettes. The shared runtime and shared test are not modified.

The current stage validates the canonical HTML/CSS/runtime and fails closed if any implicit rewrite would be required. The current source files are copied byte-for-byte; the old article fixture remains available only for historical comparison, and retired Reader CSS/JS are excluded. The route-link migration helper remains covered for historical inputs, not an active alternate render path. New staging fixtures exercise duplicate/invalid asset identities, old theme ownership and refusal to copy a noncanonical overview.

W19 source gates: Reader Preferences foundation (80 Astro heads, 58 legacy documents), ReaderState, cache-bust read-only, strict migration metadata, SEO root 0 errors/0 warnings and 12/12 routing tests. Actual browser proof and server checks remain separate. W18 full production-like build and Pagefind completed successfully; these are certificates for W18, not a substitute for W19. Shared WebKit activation race #2576 remains open; no shared source changed in the music lane.

## W16 — Service Worker precache and resource completeness

Source baseline 46768e379948b3c763335c30c0a4bdf7ab0cc5eb,
disposable MAIN 7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f.
Current MAIN d892738bc5a727612502dfc8fc5a1684da46c1bc differs by
one governance-only commit (AGENTS.md, data/document-authority.json,
docs/MAX-GB-MISSION.md); no Reader or dependency changes. The test
still explicitly pins the earlier technical baseline, not the new SHA.

Initial network witness: Pagefind returned 404 when opening real search
in both engines. Server middleware identified sw.js as the initiator
of the background requests for /404.html, /nagornaya/tw.min.css and
/pagefind/pagefind.js. Astro logged the missing resources as slash
routes. Because canonical sw.js uses cache.addAll, these gaps can
prevent the entire precache transaction from completing.

Stage now supplies the original 404.html and nagornaya/tw.min.css from
exact pinned Git blobs, even in a sparse checkout. The separate
verify-resource-diagnostics.py builds a real Pagefind 1.5.2 index from
the rendered Gill part 1 positive control and the four noindex musical
pages, only for the lifetime of the test; it removes that partial index
and temporary diagnostic config afterwards. Do not deploy the partial
index. No shared runtime, SW or production source changed.

Final test of fresh stage: 15/15 PASS (two exact-resource checks,
four cold-search UI checks, four real-index exclusions, four active
SW/cache checks, one server resource-error check). All three precache
resources return 200 from CacheStorage in both engines at 390/1440.
All four music pages are excluded from the test index; the positive
control is a real article, not invented content. Astro log contains
zero 404. The first cold diagnostic without the offline fallback
stopped early; the final run uses the real fallback, verifies actual
SW activation and cache status, and does not rely on page Resource
Timing for worker-initiated network requests.

Reproduce on fresh disposable stage:
python -B music-worship-arena/native-preview/verify-resource-diagnostics.py DISPOSABLE_MAIN NEW_EXTERNAL_EVIDENCE_DIR NODE_EXE PAGEFIND_CLI

Evidence:
- [Final resource report](evidence/w16-resource-report.json)
- [Initial browser network trace](evidence/w16-initial-network-trace.json)
- [Service Worker initiators](evidence/w16-sw-initiators.json)
- [Search viewport witness](evidence/w16-global-search-viewport.jpg)

This closes the three resource gaps in the instrumented staged proof.
The ordinary stage alone does not generate a site-wide Pagefind index;
full production build, complete production index, real deployed SW
lifecycle and rights clearance remain separate gates.


## W17 — integrated CANTUS / MAX MUSIC handoff

MAX MUSIC Arena 0a0a0627da50c95514ad2fd79bb4c6f66d22f138 and
CANTUS W16 aa2a9fc397c2a48f4e19d55ee12e1c654bf183b4 merged
without conflicts in the CANTUS lane, merge f0666a2ac9ea6b53430c64b8df28fe855cdc153d.
The diagnostic pin was updated to exact MAIN d892738bc5a727612502dfc8fc5a1684da46c1bc;
tested source a5a450da677c2584e067e0421c6a0d0b4421769f.
The stage was reproduced in a disposable checkout of that exact MAIN.
The new native Astro component, extracted series config and route profile
are retained byte-for-byte from MAX MUSIC. No shared Reader or SW source
modified relative to Arena.

Fresh results: resource 15/15 (active SW, real cache, cold search, zero
404 in the instrumented run); navigation 167/167; paper 98/98; chrome
114/114; native 8/8; routing 8/8. Total 410/410. Page ownership manifest
check separately passed (116 Astro pages, 117 entries).
Desktop and mobile hero witnesses reviewed; reading metadata remains 5 min.

[Evidence manifest](evidence/w17-evidence-manifest.json) binds the tested
source, both parent checkpoints, report counts and SHA256 hashes.
[Viewport witness](evidence/w17-native-viewport.jpg).

Integration is ready for MAX MUSIC review, not a production release.
Only the CANTUS branch is advanced. Arena is not overwritten; its owner
can integrate the narrow diff relative to 0a0a0627, after checking the
current tip. No full production build or complete production index is
claimed. The resource test generates a partial disposable Pagefind index
and cleans it afterward. The ordinary stage alone does not generate that
index; W17 zero-404 claim applies to the instrumented resource run.
Full route-profile/metadata checks on a complete checkout, release rights,
and deployed SW proof remain open.


## W18 — full-checkout production-like isolation proof

Exact source ca16ff81f40860f0a70897d9091d1e2d58b48deb, merging
MAX MUSIC Arena c4813b9c44e01c501ec2d3e1d36485fab7720d80 with
CANTUS W17. The two conflicts in stage.py and this README were
resolved retaining the new archived-body route topology and all
resource fixes/evidence. No shared engine changes relative to Arena.

Complete (non-sparse) checkout, Node 22.23.4, npm 10.9.8.
The initial standard build failed because an installed Astro module
was missing. npm ci restored 371 packages from the existing lock;
the subsequent unmodified npm run strangler:build:production-like
passed (0 errors, 0 warnings, 7 hints; 116 Astro pages generated).
Strict migration metadata checks passed all four gates, including
121 route profiles and 115 production Astro routes. The standard
postbuild removed the native build-only route; all five preview
routes are absent from final dist. Ownership and all 43 public
baseline URLs pass. The full Pagefind index contains 106 pages,
29349 words. Canonical dist-publication-audit --require-pagefind
--forbid-dev passed, including 40 precache assets.

Fresh staged resource 15/15, navigation 167/167, routing 10/10.
New full-dist isolation verifier 6/6: five explicit build-only
routes, no preview/archived fixture files, no public HTML links
across 120 HTML files, no discovery metadata references in the
six public metadata files, actual Pagefind positive-control and
preview-URL exclusion in Chromium and WebKit. Total 198 targeted
checks, plus the canonical gates above. The full build does not
use the disposable preview config or partial Pagefind index.

Reproduce on a complete, isolated checkout after npm ci:
npm run migration:metadata:check:strict
npm run strangler:build:production-like
npm run page-ownership:dist:production-like
npm run pagefind:build:dist
python -B scripts/music-worship-arena/verify-production-isolation.py CHECKOUT NEW_EXTERNAL_EVIDENCE_DIRECTORY
node scripts/dist-publication-audit.js --require-pagefind --forbid-dev

[Evidence manifest](evidence/w18-evidence-manifest.json)
[Isolation report](evidence/w18-isolation-report.json).
This certifies the production-like build and preview exclusion,
not a public release of music or the entire deploy-readiness suite.
A new production route and index inclusion require explicit editorial
and rights approval, including the Geneva Psalter reproduction conditions.
The deployed service worker lifecycle and remaining sitewide deployment
checks are not claimed. No MAIN/Arena change or deployment by CANTUS.

## W20 — integrated source witness (static only)

Exact merge `c4c1e1b87f9484f723e883c02bc4f5ee83dd7152`; parent CANTUS `e7e2b7422bb4e0a94b627afb4955db96d5b8150c`, Arena `d562bf515d2eedd6c88f58660cefea2bad4da367`. Full merged Git tree verified against both parent changes: 4314 file entries, zero mismatches; two overlapping files resolved retaining both stage precache and MAX MUSIC canonical source changes.

Static source witness 16/16 PASS: canonical theme assets, no old preference storage owner, noindex, all 16 article links with two source anchors, three tracked OG images and declared metadata, canonical overlay API markers, pinned source identity (31 files), stage precache and five build-only registrations. [Report](evidence/w20-static-report.json). Actual OG pixel dimensions and visual quality were not independently checked; GitHub text-only blob fetch refused binary data. Browser/dialog tests and standard build are NOT run on this merge. Workstation request timed out. The stage still pins d892738bc5a727612502dfc8fc5a1684da46c1bc; current MAIN b17c05666f3c4479781d4f6b7f8e73eab228b5f7 contains subsequent changes and must be certified separately. Do not promote or cite W18 as fresh W20 runtime proof. No deployment.


## W21.1 — archive dialog keyboard proof on current MAIN

Source 6a895c3bd78ec672f23745eff7b65439c25871f3; MAIN
b17c05666f3c4479781d4f6b7f8e73eab228b5f7; integrated Arena
0c511b3c8f295e146178671cd826386ff7c0a148.
The prior W20 remote blocker is resolved. Fresh disposable staging
was performed on that MAIN. Stage now checks the actual ownership
manifest exists before any copying (a sparse-checkout failure
previously left partially copied files; they were cleaned and staged
again). Exact source pins updated.

The facsimile lightbox retains the full institutional imprint, PDM
and a real DOI link. The credit and link reset before displaying
an illustration. The caption and image fit 320/390/1440 viewports.
Original matrix 77/96; a diagnostic run awaiting canonical initial
and restored focus reached 87/96 (10 premature observations
removed). The remaining nine WebKit failures were reproducible
with ordinary Tab: the browser skipped the anchor and focused body.
Explicit tabindex=0 on the DOI link fixed them; no shared overlay
runtime modified. Final fresh archive matrix 96/96, two browsers,
three themes and three widths, actual Tab/Escape, no forced click.
Ordinary dialog 24/24, routing 12/12, cold resources 15/15 with zero
server 404, navigation 167/167. All three OG JPEGs decoded at
1200x675 and their bytes remain identical to the inspected staged
objects. Total 317 targeted checks.

Both failure/diagnostic reports are retained alongside final results.
[Archive viewport](evidence/w21-archive-viewport.jpg);
[OG viewport](evidence/w21-og-viewport.jpg).
Visual follow-up: the narrow facsimile caption repeats some of the
institutional wording from alt text and imprint; consolidate the
display copy without weakening credit, then recheck geometry.

This is a staged preview certificate, not a new full production
build or deployment. W18 remains historical evidence; current MAIN
full production-like build and actual publication are still open.
Geneva notification remains unsent, St Gallen remains link-only.

## W22.1 - mobile facsimile composition, targeted proof

Source: a453774639b9f5981a63b0e56f0001aceae522bd. Rollback: d1fcfd49ee253b62465a4b85f910e24925010fe7.
Mode LANE, CANTUS; Psalms lightbox and targeted regression only.
MAX MUSIC integration remains in PR #2573; no changes to its branch,
shared OverlayRuntime, publication routes or MAIN.

The full institutional imprint is now displayed once; DOI retains its
canonical href and keyboard focusability with a concise visible label.
The scan alt description remains unchanged. Illustration credit resets.
Strengthened the archive browser contract: exact nonduplicated imprint,
scan larger than caption, minimum 260 CSS px scan height at 320 width.

Targeted A/B on the existing disposable staged preview at MAIN
b17c05666f3c4479781d4f6b7f8e73eab228b5f7, with the changed JS copied
byte-for-byte; not a fresh stage/build on latest MAIN e86fac109c7d6888d60c0e4c47925e387daf42ca.
Chromium and WebKit, 3 widths x 3 themes: 96/96 PASS twice, including
the strengthened contract on the final run. All 18 credits occur once.
320: image 198.0 -> 293.2 px; caption 238.0 -> 142.8 px.
390: image 521.6 -> 560.8 px; caption 190.4 -> 119.0 px.
1440: image 649.0 -> 696.6 px; caption 119.0 -> 71.4 px.
[Report](evidence/w22-archive-final-report.json) and screenshot captures
[320](evidence/w22-archive-320-light.png),
[390](evidence/w22-archive-390-dark.png),
[1440](evidence/w22-archive-1440-sepia.png).
No production build, fresh latest-MAIN staging or live publication claimed.
Next: fresh exact-current-MAIN stage and full applicable certification;
historical collection expansion remains open.

## W22.4 - fresh current-MAIN staged certification

MAIN e86fac109c7d6888d60c0e4c47925e387daf42ca, CANTUS source a453774639b9f5981a63b0e56f0001aceae522bd, starting head 91cf7c05b7d1b4314ee13e9fd6f3a50d3ed04327.
Fresh isolated checkout, npm ci 371 packages (default Node 22.23.1 emitted engine warnings); actual Astro/Pagefind tests ran with explicit Node 22.23.4 and Pagefind 1.5.2.
Stage 16 link rewrites, canonical Reader ownership, build-only/noindex. Archive 96/96, dialog 24/24, routing 12/12, navigation 167/167, resource diagnostics 15/15. Total 314/314. The first resource run hung after four screenshot captures without final JSON; own process tree was stopped, its temporary artifacts preserved externally, and the diagnostic now checkpoints every observation. Fresh rerun exit 0; temporary index and diagnostic config removed.
[Evidence manifest](evidence/w22-current-manifest.json).
Preview only: full production-like build, editorial/rights approval, Geneva notification and deployed release remain open. No MAIN or MAX MUSIC Arena mutation.

## W23 - full-checkout production-like integrated witness

Detached local merge 225c9e7be3f26e7a666e891ad5e3ea3f2c362d16, tree f24e4c3ec545fe62579c54fc5675f6eee457c405, parents 3f31bd3c5bd11576547026a8e4c251bc1a1380b0 and e86fac109c7d6888d60c0e4c47925e387daf42ca. No conflicts; only four current-MAIN release-control files differ from CANTUS parent. Reconstruct the tree by merging the recorded parents; the detached merge itself is not a published ref. Source checkout and MAX MUSIC Arena remain unchanged.

Seven gates exit 0: exact npm ci (371 packages; one Windows optional-package cleanup EPERM warning), strict migration metadata, standard production-like build, dist ownership, full Pagefind, publication audit, Chromium/WebKit production isolation. Astro diagnostics 0 errors/0 warnings/7 hints; 116 generated pages; all postbuild G1-G8 pass. Final 120 HTML files; 106 indexed pages, 29349 words; 40 precache assets resolve. Pagefind reports one expected non-HTML Google verification file. All five build-only routes and archived fixture excluded from dist, public HTML, discovery metadata and full search; isolation 6/6. No staged preview assets in production build.

[Evidence manifest](evidence/w23-production/manifest.json). Logs normalized for Git whitespace and terminal colors only. This is a local integrated-tree certificate, not full sitewide CI or deployment. Editorial/rights and Geneva notification remain open. Next: MAX MUSIC handoff with exact source delta; no new PR or MAIN promotion.

## W24.1 - two library records, link-only

Source a38e6c6852b7c85d12b9bb482676f2205d6524f6; starting checkpoint 81b57c9405ac456c53b4be269c8fc9071b402752; exact staged base e86fac109c7d6888d60c0e4c47925e387daf42ca.
Two new link-only archival records in existing PSALMVS markup; no shared CSS/JS, engine, public routes or image assets changed. Bay Psalm Book (1640), LOC BS1440 .B4 1640, LCCN 71002405, incomplete copy; first printed notation ninth edition (1698). Olney Hymns (1779), LOC BV370 .N4 1779, LCCN 2006700069, Book I hymn XLI starts p. 53; first printing contains no music. Historical verification:
- https://www.loc.gov/resource/rbc.2008amimp02405/?st=gallery
- https://guides.loc.gov/early-american-sacred-music
- https://wwws.loc.gov/preservation/conservators/bachbase/bbcbooks/index.html
- https://www.loc.gov/item/2006700069/
- https://www.loc.gov/collections/amazing-grace/articles-and-essays/timeline/
Institutional Rights & Access notes require independent assessment for reproduction; neither external image nor permission claim added. Geneva notification still unsent.
Targeted HTML replacement byte-for-byte in existing disposable W22 exact-MAIN stage, not a new full stage/build. Chromium/WebKit, 320/390/1440, light/dark/sepia with JS and default without JS: 156/156 catalog (including focus target, horizontal fit, no external image requests); archive 96/96; routing 12/12. Total 264/264. First catalog invocation failed on incorrect Playwright argument spelling; corrected rerun exit 0.
[Evidence](evidence/w24-catalog/manifest.json). Screenshot witnesses captured; full visual editorial review and fresh integrated proof remain open. No publication or Arena mutation.

## W24.2 - archive occlusion A/B checkpoint

Source b2980e28d7ab6a85d596efeca172b085af610836; starting checkpoint f2bad7d3bfc4cb83768f10c0cfc8af6c200a51d4; stage base e86fac109c7d6888d60c0e4c47925e387daf42ca.
Visual review of W24.1 screenshot witnesses found sticky navigation obscuring card headings and fixed return control overlapping wrapped archive links. Real scrollIntoView start/end and hit-testing across 2 engines x 3 widths x 3 themes x 2 records: before 26/72 (36 heading and 10 link failures), after 72/72. Scoped scroll margins and inline-block archive links; no shared runtime, routes, or image assets modified. Updated local stylesheet cache marker. Before/after reports and four screenshots preserved.
[Evidence](evidence/w24-occlusion/manifest.json). Separate prior catalog/dialog/routing regression run not yet confirmed; do not claim full W24.2 acceptance until recorded.
New source candidate: Johann Walter, Geystliche gesangk Buchleyn, Wittenberg 1524, BSB Rar. 6 g, urn:nbn:de:bvb:12-bsb00027050-6. MDZ item record indicates Public Domain Mark 1.0, FAQ explicitly permits reuse with library/shelfmark/folio/URN credit. Direct viewer denied access; no exact leaf verified and no scan downloaded or embedded. Candidate only, see [rights record](evidence/w24-occlusion/walter-1524-rights-candidate.json). LOC items remain link-only, Geneva notification unsent. No public release.

## W24.3 - occlusion regression closure

Source b2980e28d7ab6a85d596efeca172b085af610836; prior evidence checkpoint e1a76d1aa9c530564f4072590905dc95536d2f42. Previous remote start timed out without producing reports. Fresh run: catalog 156/156, archive dialog 96/96, routing 12/12; process exit 0. Combined with W24.2 occlusion 72/72: 336/336 targeted checks. Verified HTML and CSS witnesses against current source. Updated [manifest](evidence/w24-occlusion/manifest.json) with all three regression reports and Git blob SHA-256. No additional product changes. Full fresh integration and public release remain separate gates; Walter exact leaf and rights witness still open.

## W25 - original Walter 1524 facsimile

Source 579cafe890567e81488b51a18b53027fbdc9cecb; starting checkpoint 0116a3bdf0a48771191f7b3d0113f149e6d19be3; stage base e86fac109c7d6888d60c0e4c47925e387daf42ca.
Official BSB IIIF Presentation API succeeded despite ordinary viewer access denial. Object bsb00027050, 206 canvases, explicit Public Domain Mark 1.0; Rar. 6 g, URN urn:nbn:de:bvb:12-bsb00027050-6. Frame 7 title visually confirms Tenor and the erroneous date M.D.iiij; frame 13 (A iiij) visibly contains the printed musical staff and second/third stanzas of Komm, Heiliger Geist, Herre Gott. Selected full-frame JPEG from institutional Image API, 1400x1177, 228908 bytes; no local edits or recompression. Added seventh exhibit; original credit and exact IIIF frame, complete edition URN, explicit source marker. Existing Geneva DOI retained; illustrations reset all attribution. No shared runtime edits.
Initial W25 test 114/132: broad selector counted another catalog (13 entries), narrowed to intended source section (7 entries), no coverage weakened. Final 132/132 and Geneva regression 96/96, exit 0. Combined 228/228. [Original metadata, provenance and browser evidence](evidence/w25-walter/manifest.json). Full fresh integration and catalog/navigation regressions remain separate gates. Geneva notification still unsent. Build-only; no Arena or MAIN mutation.

## W25.1 - full targeted regression after Walter facsimile

Checkpoint d733a6eb26940a6e418df0b8e3a538dd6f6dccd0, source 579cafe890567e81488b51a18b53027fbdc9cecb, base e86fac109c7d6888d60c0e4c47925e387daf42ca. Existing disposable stage: all 28 non-omitted music source files SHA-256 equal, exact base, Node 22.23.4, Pagefind 1.5.2. Catalog 156/156, occlusion 72/72, routing 12/12, navigation 167/167, resource/SW 15/15. All five process gates exit 0. Additional 422/422; together with prior same-source facsimile proof 228/228, 650/650 targeted observations (not unique CI jobs). [Manifest](evidence/w25-regression/manifest.json). Full clean production-like integration and exact MAX MUSIC Arena verification remain open. Arena advanced to 26f9efcc; preserve its editorial and native article work, do not overwrite shared stage/navigation scripts. No publication or Arena mutation.

## W26.1 - selective integration production-like witness

Detached candidate 52140c72de7ccb61aa92caaafc814c06a56b36cf, tree dce4869604f5ec3c87a4bba8bef816a163cd91a5, Arena parent 26f9efccfba23de0539696c36677a6123dcd78ce, CANTUS 35d3925706d0718e2beb75bb96f8a697c6cb6620, MAIN e86fac109c7d6888d60c0e4c47925e387daf42ca. Exactly eight archival product/contract blobs copied, no overlap with MAX MUSIC changes. Original six production gates exit 0. First isolation invocation exit 2: script absent in Arena; external exact CANTUS test rerun on unchanged candidate/dist, 6/6 PASS. Additional Walter asset isolation: 1566 files, no copies or references. Eight gate objectives passed; initial failed invocation retained, not counted as successful. 120 final HTML files, 106 indexed pages, 29349 words. [Evidence](evidence/w26-integration/manifest.json). Local detached witness only; no Arena write, full hosted CI or public release. The Arena asset registry and staging/navigation contracts remain MAX MUSIC's responsibility. Geneva notification and owner editorial/rights acceptance remain open.
