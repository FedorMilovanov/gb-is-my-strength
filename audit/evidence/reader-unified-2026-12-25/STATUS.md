# Status of the Reader Unification acceptance — 2026-12-25, evening

One page. Everything below has a file or a commit behind it; nothing here is a sign-off.

## Refs

| Ref | SHA | Note |
|---|---|---|
| `main` | `0c89d3e27` | current; the lane is **73 commits behind**, `status: diverged` |
| PR #2525 head, `lane/system-reader-selection-safety-20261210` | `8f784c93b` | draft, `mergeable_state: behind` |
| Candidate, `arena/f6916cdd-gb-is-my-strength` | `7f42656f4` | lane + 3 commits, descendant of the lane head |
| Integrator, `arena/65ab538f-gb-is-my-strength` | `3f14f97c5` | same bar rules as the candidate; built and measured here |
| This evidence branch | see `git log` | audit only |

Writer lease: **generation 6, not transferred.** A valid transfer needs `acquisitionSha` equal to the
live lane head and the lane's own writer; I did not touch it.

## What is verified at the candidate

| Area | Result | Where |
|---|---|---|
| Production build | `npm run strangler:build:production-like` exit 0, 278-line log, all post-build guards green | `CI-TRIAGE.md` §2, `acceptance/ci/candidate-build.log.txt` |
| Pagefind | 106 pages, 29 349 words | `CI-TRIAGE.md` |
| Asset revision drift | `cache-bust.js` exit 0, 54 literals | `CI-TRIAGE.md` §1 |
| W57 contracts | `verify.mjs` exit 0, all suites PASS | `CI-TRIAGE.md` §3 |
| a11y «Syntax and source boundary» | verbatim block (40 commands, 8 of them executed) exit 0 at the candidate, exit 1 at the lane head on `verify.mjs` | `CI-TRIAGE.md` correction |
| Width bands 320…390, WebKit **and** Chromium | 320 = 44×44 icon-only; 340 = 64×44 with label; 364 = 56×44 at the 8.61 px clamp; 374 = 66×44 with Save back in the header; overflow 0; no target under 44×44 | `BANDS.md`, `acceptance/bands-*` |
| Desktop bands, Chromium | rail switches on at exactly 1121, article 736 → 489; outline mode never appears; overflow 0 | `BANDS.md` |
| Candidate vs integrator build | indistinguishable on every measured band and on the desktop boundary | `BANDS.md` |
| Search | real query → 13 palette nodes → navigation, palette closes | `FUNCTIONAL.md` §1 |
| Notes | create → library → «ЗАМЕТКА»/«К цитате» → edit → reload → delete | `FUNCTIONAL.md` §2 |
| Backup | export two formats; import into a clean library restores the record | `FUNCTIONAL.md` §7, §9 |
| Font scale | `.article-body p` 16 → 18.4 px, persists across reload | `FUNCTIONAL.md` §4 |
| Speech rate | six rates, `gb:audio:rate` authoritative, legacy mirror for `js/site.js` | `FUNCTIONAL.md` §5 |
| TTS | two real utterances at the chosen rate, `ru-RU` | `FUNCTIONAL.md` §6 |
| Reader progress | written on real input under `gb:reader-state:v1:…` (15 fields); return offers «Продолжить» and lands at the saved **section**, not the pixel | `FUNCTIONAL.md` §3 |
| Two tabs, sequential | note from tab A visible in tab B without reload; B's note keeps A's | `FUNCTIONAL.md` §8 |
| Two tabs, same tick | both save clicks dispatched together; both notes survive in both tabs | `FUNCTIONAL-GAPS.md` §3 |
| Delete undo | toast «Запись удалена» + «Отменить» restores the record (1 → 0 → 1) | `FUNCTIONAL-GAPS.md` §1 |
| Conflicting import | cancelled **atomically** — «Конфликт идентификаторов… Импорт отменён без изменения данных», non-conflicting record deliberately not restored | `FUNCTIONAL-GAPS.md` §2 |
| Merge into current main | `0c89d3e27` + candidate: 0 conflicts, build exit 0, step 6 exit 0, `cache-bust` exit 0, 390 px raster byte-identical | `MERGE-SIMULATION.md` |

## Why CI is red, and whose fault it is

- The candidate has **zero hosted runs** — it is not the PR head, so `pull_request` workflows cannot
  fire for it. Not a missing click; a topology fact.
- The lane has 50 runs: 11 success, 37 failure, 2 cancelled. Of the 33 workflows with failure data,
  **22 fail at a build step**, **8 at revision guards**, 1 at `verify.mjs`, 1 is a gate that cannot
  pass until the candidate is proven, and 1 (a11y) which is **also the `verify.mjs` assertion** — the
  step executes it on line 239, so that earlier "unexplained" entry is closed.
- Both underlying breaks were introduced **inside the lane on 2026-12-25** and are named:
  `efed71be8` left `sw.js` at `css/floating-cluster.css?v=5b41a8b3` while the file became
  `af59f24b`; `7a6f823bb` left the W57 manifest at `63b2a871…` while the file became `1bbd425b…`.
  Each followed a commit that had just synchronized the same surface. `main` is clean.
- The candidate's three commits restore both agreements, which is why its build, `cache-bust.js` and
  `verify.mjs` all pass locally.

## What is still missing before anyone could call this done

1. **Lease transfer** to the acting writer at the live lane head — not mine to perform.
2. **Hosted CI on the candidate** — only possible once the candidate is the PR head, i.e. after the
   lane receives it. Until then, "green on CI" cannot be claimed for it.
3. **Owner decisions**: publication is not approved; the 320–339 icon-only fallback is what ships in
   both builds and matches the canon statement, so my earlier «show the label at 320» suggestion is
   withdrawn (see `BANDS.md`).
4. **Visual acceptance against the approved panels** — the direct comparison now exists
   (`CANON-COMPARISON.md`: upper-right Gill mobile + lower-right W57 1440, captured in WebKit), with one
   open owner question — the canon draws the header trigger word in caps, which no shipped rule produces.
   Sign-off is not claimed and `PARTIAL` stands.

## What I did not do

No branch movement, no lease edit, no PR body edit, no merge, no publication, no history rewrite, no
`playwright install`, no writes to `arena/f4bdf44c-gb-is-my-strength`. Every claim above rests on a
local build, a local browser run, or a `gh api` read.
