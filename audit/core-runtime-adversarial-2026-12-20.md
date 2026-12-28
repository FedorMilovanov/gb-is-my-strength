# Core Runtime adversarial browser evidence — 2026-12-20

Scope: synthetic-only browser fixtures, isolated Chromium contexts. The persistence and SW labs were re-run against the current local `origin/main` generation (`fc872aa77f96a731a180d03f1a5647dfc504c2cc`, after refreshing remote refs). No real user profiles or production site requests were used. This report records bounded test evidence; it does not authorize a competing Service Worker implementation.

## Reader-library persistence

Harness: `scripts/reader-library-persistence-adversarial-browser-test.cjs`
Command: `LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib:/tmp/al2023/lib node scripts/reader-library-persistence-adversarial-browser-test.cjs`
Result: **23/23 PASS** (Chromium), re-run on the current branch after merging the newest main.

Coverage includes two-tab concurrent append/import, stale edit versus deletion, malformed/partial data preservation, quota and storage read/write failures, durable-authority denial, partial write/recovery, reload and close while lock queued, legacy schema, unsupported import versions, idempotent import, ID collision, journal recovery, round-trip export/import, long Cyrillic/Unicode notes, large-library refusal, cross-section parallel mutations, recovery conflict safety, and unknown key rejection. The close-vs-queued-write case accepts either atomic outcome (the write may win the close race or be cancelled), then confirms a distinct explicit fresh write is preserved.

## Service Worker generation transitions

Harness: `scripts/sw-update-adversarial-browser-lab.cjs`
Command: `LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib:/tmp/al2023/lib node scripts/sw-update-adversarial-browser-lab.cjs`
Result: harness exits 0 against current `sw.js`; generation install, two-client activation/cache cleanup, user-data preservation, Back navigation, and failed-install preservation passed. Bounded observations are listed below; they are not categorized as PASS.

Fixtures use two synthetic worker/cache generations and revisioned JS URLs. The current `sw.js` source is the baseline; the previous-generation fixture changes the cache namespace and one revisioned asset URL. The fixture server injects controlled HTTP errors and offline responses.

### Reproduction observations for Service Worker owners

1. **Cached immutable revision + HTTP 500/404:** while an exact revisioned JS asset exists in the active static cache, the controlled network response with status 500 (also 404 in the second probe) is returned to the client, rather than an exact-cache response. Current `revisionedStaticNetworkFirst` falls back on rejected fetch, not on a resolved non-OK response. This may be an intended policy; owner should decide whether transient HTTP errors should use cached immutable bytes. Evidence ID: `SW-REVISIONED-HTTP-ERROR-DOES-NOT-FALLBACK`.
2. **Old open document after generation-B activation:** activation removes generation-A caches and claims both open clients. An old HTML document then loads the current-generation script online; offline, its exact prior-generation asset request rejects while the current-generation asset is available. Synthetic result: old document + current JS observed; old revision offline fetch failed; current revision offline fetch returned 200. This demonstrates an HTML/JS generation skew and loss of old-client offline revision continuity after immediate cache cleanup. Evidence ID: `SW-OLD-OPEN-TAB-REVISION-LOST-AFTER-ACTIVATION`.
3. The inverse skew (new HTML with a prior-generation revisioned JS URL) was exercised as a deterministic fixture and yielded the expected mismatched labels. It confirms fixture sensitivity, not that production routing naturally serves that exact inverse combination.

These observations should be reviewed against the repository's intended update and cache-retention policy. No production SW code was changed here. A fix, if warranted, belongs with the current SW owner and must preserve atomic install failure behavior and user data.

## Search and route interaction checks on current production-like dist

Built from the refreshed branch using `npm run strangler:build:production-like` followed by `npm run pagefind:build:dist`; build and Pagefind exited 0. Astro diagnostics reported 0 errors, 0 warnings, and 7 non-blocking hints. Pagefind indexed 106 pages / 29,349 words.

Chromium-only results (synthetic local origin, no third-party network):

- `search-modal-browser-contract.mjs`: **4/4 PASS** (desktop/mobile viewport variants).
- `app-search-surface-browser-contract.mjs`: **8/8 PASS**, including the local app, map, and confession route surfaces.
- `search-cold-bootstrap-browser-test.mjs`: **13 cases PASS** across the configured route/viewports.
- `search-scope-semantics-browser-contract.mjs`: **6/6 PASS**; normalizer self-test PASS and `app-search-surface-source-contract.mjs`: **137/137 PASS**.
- `search-scripture-occurrence-runtime-browser-test.mjs`: PASS; exact `Иеремия 17:9` occurrence rendered before Pagefind and fallback remained usable.

These existing contracts exercise query replacement/stale-state invalidation, scopes, reopening, mobile sizing, local result routes, and Scripture fallback. They do not certify the full Bible morphology/Е-Ё/punctuation matrix, all deep-link/back-forward restoration cases, or every requested article/map/genealogy transition.

## 100-action churn probe

Test-only harness: `scripts/core-runtime-interaction-stress-browser-lab.cjs`; report generated outside the repository at `/tmp/core-runtime-interaction-stress-final.json`.

A disposable mobile Chromium context ran exactly 100 actions: 20 cycles of opening the real site search button, entering a query, rapidly replacing it, switching to Scripture scope, and closing with Escape. Queries included Cyrillic, Е/Ё, punctuation, an exact Bible reference, and whitespace variations. At 0/10/30/50/100 actions:

| Actions | Forced-GC JS heap | DOM nodes | document listeners added | window listeners added | Mutation observers created/active | timeouts active | resources |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 2.90 MB | 1,064 | 62 | 76 | 11 / 10 | 3 | 53 |
| 10 | 7.64 MB | 1,132 | 63 | 91 | 14 / 13 | 3 | 60 |
| 30 | 7.78 MB | 1,132 | 63 | 91 | 14 / 13 | 2 | 61 |
| 50 | 7.91 MB | 1,132 | 63 | 91 | 14 / 13 | 1 | 61 |
| 100 | 8.06 MB | 1,132 | 63 | 91 | 14 / 13 | 1 | 61 |

End-to-end Playwright action latency: p50 **18.55 ms**, p95 **290.32 ms**, max **319.45 ms** (includes click/animation settling; not a pure keystroke-to-paint metric). No uncaught page errors or console errors; one local Pagefind JS request was aborted (`net::ERR_ABORTED`) during rapid query replacement, consistent with the cancellation race being exercised. The query interface remained closed with one modal node at completion. Heap/DOM/global listener/observer/resource counts plateaued after initial lazy activation. This is a single Chromium session, not a soak test.

Listener element add/remove totals are not used as a leak verdict: they cannot identify detached/collected elements or once-listener expiry. Window/document deltas are reported separately. Heap values are forced-GC measurements, not retained-object snapshots; service workers were blocked and third-party requests were aborted.

## Print/PDF boundary

The repository's canonical `reader-mobile-print-lock-browser-contract.cjs --dist --cold-only` could not complete: this image lacks `pdftotext` and `pdfinfo` (`ENOENT`), and the contract therefore reported 0/2 PASS. No product failure is inferred from this missing toolchain.

A supplementary local Chromium `page.pdf()` probe used an ephemeral pypdf install under `/tmp` (no project dependency or PDF artifact committed) on the long Gill history route. It produced 27-page closed/open PDFs. Text extraction matched exactly in one settled run; another run with immediate printing around overlay transitions showed extraction-order/token differences despite equal page counts. Since Poppler's canonical extraction/assertions were unavailable and repeatability was not established, this is **inconclusive**, not a print parity PASS. A next pass should use the repository's pinned Poppler-backed CI environment and inspect actual PDF pages/footnotes/table content.

## Environment and limitations

- Chromium only; Firefox/WebKit executables are not installed in this workspace.
- No prolonged network throttling, multi-hour update churn, mobile-device browser matrix, or real-site interaction was performed.
- Local site tests used current built output and disposable browser contexts; no personal profile or user data was loaded.
- This wave added/ran tests only; no production storage, search, navigation, print, or SW code was changed.
