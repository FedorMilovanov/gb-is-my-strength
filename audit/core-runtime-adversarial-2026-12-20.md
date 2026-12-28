# Core Runtime adversarial browser evidence — 2026-12-20

Scope: synthetic-only browser fixtures, current `origin/main` service-worker implementation at `b52713ce750dc4db9b5808ee49cc9e6e8981a2bc`, isolated Chromium contexts. No real user profiles or production site requests were used. This report records test evidence and observed behavior; it does not authorize a competing Service Worker implementation.

## Reader-library persistence

Harness: `scripts/reader-library-persistence-adversarial-browser-test.cjs`
Command: `LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib:/tmp/al2023/lib node scripts/reader-library-persistence-adversarial-browser-test.cjs`
Result: **23/23 PASS** (Chromium).

Coverage includes two-tab concurrent append/import, stale edit versus deletion, malformed/partial data preservation, quota and storage read/write failures, durable-authority denial, partial write/recovery, reload and close while lock queued, legacy schema, unsupported import versions, idempotent import, ID collision, journal recovery, round-trip export/import, long Cyrillic/Unicode notes, large-library refusal, cross-section parallel mutations, recovery conflict safety, and unknown key rejection. The close-vs-queued-write case accepts either atomic outcome (the write may win the close race or be cancelled), then confirms an explicit fresh write is preserved without duplicating either prior outcome.

## Service Worker generation transitions

Harness: `scripts/sw-update-adversarial-browser-lab.cjs`
Command: `LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib:/tmp/al2023/lib node scripts/sw-update-adversarial-browser-lab.cjs`
Result: harness exits 0; generation install, cache cleanup, two-client takeover, user data preservation, Back navigation and failed-install preservation passed. It also emitted the bounded observations below; these are not considered PASS cases.

Fixtures use two synthetic worker/cache generations and revisioned JS URLs. The current `sw.js` source is used as the baseline; the previous-generation fixture changes the cache namespace and one revisioned asset URL. The fixture server injects controlled HTTP errors and offline responses.

### Reproduction observations for Service Worker owners

1. **Cached immutable revision + HTTP 500/404:** while an exact revisioned JS asset exists in the active static cache, the controlled network response with status 500 (also 404 in the second probe) is returned to the client, rather than an exact-cache response. Current `revisionedStaticNetworkFirst` falls back on rejected fetch, not on a resolved non-OK response. This may be an intended policy; owner should decide whether transient HTTP errors should use cached immutable bytes. Evidence ID: `SW-REVISIONED-HTTP-ERROR-DOES-NOT-FALLBACK`.
2. **Old open document after generation-B activation:** activation removes generation-A caches and claims both open clients. An old HTML document then loads the current-generation script online; offline, its exact prior-generation asset request rejects while the current-generation asset is available. Synthetic result: old document + current JS observed; old revision offline fetch failed; current revision offline fetch returned 200. This demonstrates an HTML/JS generation skew and loss of old-client offline revision continuity after immediate cache cleanup. Evidence ID: `SW-OLD-OPEN-TAB-REVISION-LOST-AFTER-ACTIVATION`.
3. The inverse skew (new HTML with a prior-generation revisioned JS URL) was exercised as a deterministic fixture and yielded the expected mismatched labels. It confirms fixture sensitivity, not that production routing naturally serves that exact inverse combination.

These observations should be reviewed against the repository's intended update and cache-retention policy. No production SW code was changed here. A fix, if warranted, belongs with the current SW owner and must preserve atomic install failure behavior and user data.

## Environment and limitations

- Chromium only; Firefox/WebKit executables are not installed in this workspace.
- No prolonged network throttling, multi-hour update churn, mobile browser matrix, or real-site interaction was performed.
- Local site behavior was not altered by the test server; all data was synthetic and disposable.
- The persistence harness tests storage behavior exposed by current main product runtime, not every UI workflow.
