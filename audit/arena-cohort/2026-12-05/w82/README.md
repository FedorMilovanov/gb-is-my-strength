# w82 — round-82 MAIN sweep evidence (A07)

All numbers in §CO of `../A07-SIFT.md` come from these probes. They were run against the
production-like build of `main 782b37342` (`/tmp/mainwt/dist`, 116 routes) with
Chromium 153 (`@sparticuz/chromium` + playwright 1.62.1), then re-run against the lane
build for the before/after pair.

## Files

| file | what it is |
| --- | --- |
| `w82-axe-summary.json` | axe-core 4.10.2 (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`) aggregated per rule for 390 and 1366, all 116 routes, with node targets and route lists |
| `w82-probe-results.json` | resource-integrity crawl, 320/360 overflow scan, 842-anchor deep-link scan, touch-target signatures, heading before/after, smoke before/after, pixel parity |
| `axe-sweep.mjs` | axe runner over every `dist/**/index.html`; `AXE_PATH` points at `axe.min.js`, `W` sets the viewport width |
| `integrity-probe.mjs` | per-route crawl collecting non-2xx responses, `pageerror`, `console.error`, failed requests |
| `deeplink-probe.mjs` | loads every cross-page in-site `route#id` link and checks whether a fixed/sticky element covers the target |
| `touch-probe.mjs` | lists interactive targets under 44×44 at 390 with `hasTouch` |
| `headings-probe.mjs` | prints the heading outline, level skips and slide roles for `/` and `/updates/` |

## How to re-run

```bash
# needs a production-like dist and playwright chromium
export PATH=/tmp/nw/package/bin:$PATH
LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib node headings-probe.mjs /tmp/mainwt/dist
LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib W=390 AXE_PATH=/tmp/axe/package/axe.min.js node axe-sweep.mjs /tmp/mainwt/dist
```

Each probe defaults its `dist` argument to `/tmp/mainwt/dist`, so pass the lane `dist`
explicitly when producing the "after" side.

## Reproducing axe-core

axe-core is not a repository dependency (that would touch `package.json`, owned by the
dependency lane). It was fetched straight from the registry tarball:

```bash
curl -sS -o axe.tgz https://registry.npmjs.org/axe-core/-/axe-core-4.10.2.tgz && tar xzf axe.tgz
```
