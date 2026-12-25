# Cross-wave reconciliation · wave 45 checklist vs. measured candidate

Date: 2026-12-25. Candidate `7f42656f4c0c23a29cab162fa9e02d82f6b40d73` (built, served on
`127.0.0.1:8899`), route `/articles/dzhon-gill-chast-2-uchenyi/`, WebKit 27.2 (Playwright WebKit build 2388),
light paper theme, scroll top. Raw data: `acceptance/painted.json` (painted controls), in-line measurements below.

This file reconciles the post-merge checklist of the auditor wave 45 with what the candidate actually paints.
It does **not** claim sign-off, merge readiness, or publication: the PR is still `draft` + `blocked`, the Writer
Lease was never transferred, and no merge happened.

## 1. Painted controls per width — agreement

Counting every visible `button / a / [role=button]` inside `.mobile-top-bar`, plus whether the Save action sits in
that header bar:

| vw | painted | sizes (px) | Save in header | trigger label |
|---|---|---|---|---|
| 320 | **7** | 44·44·44·44·44·44·44 | no | hidden (`display:none`) |
| 340 | **7** | 44·44·**64**·44·44·44·44 | no | visible, 9.5 px |
| 350 | **7** | 44·44·**74**·44·… | no | visible, 9.5 px |
| 360 | **7** | 44·44·**84**·44·… | no | visible, 9.5 px |
| 363 | **7** | 44·44·**87**·44·… | no | visible, 9.5 px |
| 364 | **8** | 44·44·**56**·44·44·44·44·44 | **yes** | visible, 8.61 px (clamp) |
| 369 | **8** | 44·44·61·44·… | yes | 8.61 px |
| 374 | **8** | 44·44·66·44·… | yes | 9.5 px |
| 375 | **8** | 44·44·67·44·… | yes | 9.5 px |
| 390 | **8** | 44·44·**82**·44·… | yes | 12 px |

Wave-45 expectations reproduced exactly: icon-only 7 controls at 320–339, inline 9.5 px with Save in the lower row
at 340–363, clamped label with Save back in the header at 364–374, 12 px at ≥375. Every target is ≥44·44; nothing
overflows.

Icon-only accessibility at 320/339 (trigger is 44·44 / 58·44, word `display:none`):

```
aria-label="Открыть раздел «Аналитика»: определения и контекст статьи"
aria-expanded="false"
```

So the icon-only state keeps a full, route-independent accessible name — the checklist item holds.

## 2. One wording divergence: the "kicker"

Wave 45 reads «кикер ≤360 sr-only, 390 видим». The candidate renders **two different small texts**, and only one of
them is ever hidden:

| element | what it says | 320 | 340 | 360 | 364 | 390 |
|---|---|---|---|---|---|---|
| `p.section-label` (line above `h1`) | «Биографии служителей», uppercase, 11 px, ls 2 px | visible 246×19 | visible 265×19 | visible 284×19 | visible | visible |
| `.reader-mobile-menu-trigger span` (word beside the book mark) | «Аналитика» | `display:none` | 45×10 @ 9.5 px | 45×10 @ 9.5 px | 41×9 @ 8.61 px | 58×12 |

Neither element is `sr-only`: the section label is a static, unclipped paragraph at every sampled width, and the
trigger word is genuinely removed from the box tree (not visually hidden) ≤339. The checklist should name the
element it means, otherwise a post-merge reviewer looking for a visually-hidden kicker at 360 will not find one.

## 3. Clarification of the single canon delta

Earlier evidence (`CANON-COMPARISON.md`) recorded one delta against the owner-approved PNG: the canon draws
«АНАЛИТИКА» in caps, the shipped page draws «Аналитика». Checking both images at the header region shows this
concerns the **menu trigger label** in the top bar, not the eyebrow: the line above the title is
«БИОГРАФИИ СЛУЖИТЕЛЕЙ» in *both* the approved capture and the candidate, at the same size, tracking and position.
The caps form still cannot be produced by shipped code (`text-transform: none` on the trigger, no `small-caps`
anywhere in `src/`, `css/`, `js/`, no commit in `git log --all -S`), so it remains an owner question, not a defect.

## 4. a11y «Syntax and source boundary» — RESOLVED, and my earlier reading was wrong

Workflow `327464292` at lane head `8f784c93b5bf` has exactly one run: `51699915025`, `run_attempt=1`,
`conclusion=failure`, 2026-12-25T01:13:19Z — so it is not a superseded first attempt. Job
`Chromium + Firefox + WebKit Reader controls and real-asset contracts` fails at **step 6**
(«Syntax and source boundary»), then **succeeds** at steps 7 and 8, with steps 9–29 skipped.

The cause is inside step 6 and is fully reproducible. The step
(`.github/workflows/reader-controls-a11y.yml`, lines 215–256) does not only run `node --check`; it
*executes* eight scripts, one of which is `node research/reader-w57-pilot/verify.mjs` at line 239.
My earlier "reproduced locally, exits 0" claim covered only the `node --check` lines and the two shell
assertions, which is why the failure looked hosted-only. Verbatim block under `bash -e`:

| tree | result |
|---|---|
| lane `8f784c93b` | **exit 1** — `AssertionError: reader_argon_first.css differs from accepted local W57`, actual `1bbd425baad9…`, expected `63b2a87160c6…` |
| candidate `7f42656f4` | **exit 0** — W57 12 assets, source-identity 8/8, search handoff 11 cases, tag integrity, W58 keyed authority, semantic snapshot, rate policy 14/14, both `grep` assertions |

Reproduce: `sed -n '215,256p' .github/workflows/reader-controls-a11y.yml | sed 's/^ *//' | bash -e`.

Consequence for the checklist: this failure belongs to the same family as the 22 build failures and
the W57 verify workflow — one stale `reader_argon_first.css` / `sw.js` revision pair — and the
candidate repairs it. Nothing in the lane's CI is left unexplained apart from the by-design
«Require proven candidate outcome» gate.

## 5. MAX lead-in correction (still applies)

`research/gb-w57-pilot/MANIFEST.json` does not exist; the real path is `research/reader-w57-pilot/MANIFEST.json`
(12 entries). At the candidate both assets match their manifest digests (`reader_argon_first.css`,
`reader_universal_preview.js`). The candidate repairs both; the lane head does not.

## 6. Gates at the time of writing

- PR #2525 head `8f784c93b5bf…`, `draft: true`, `mergeable_state: blocked`, updated 2026-12-25T22:39:53Z.
- Writer Lease: gen 6, not transferred to this session; no lease edit was made or attempted.
- Therefore: **no merge, no publication claim, `PARTIAL` status stands.**
