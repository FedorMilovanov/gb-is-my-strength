# Sixth pass — candidate head `653a0c27932840580ba6a39a996c35476abfafa9`

Read-only browser observation of the head that answers the remaining five-item list
(`8524d886` → `653a0c279`, commit message "address P1/P2 spatial atlas review items").
Built locally: `npm ci` + `npm run strangler:build:production-like` → exit 0, static `dist/`
served, Chromium 158, `/rodosloviye/?atlas=svg`.

No acceptance is claimed here. Everything below is a measurement; the CI rollup for this head was
still `QUEUED` when the numbers were taken.

## 1. Legal-final segment — attributes and keyboard are fixed, the pointer path is not

Fixed and verified:

- `<g data-g09-legal-spine="solomon-jesus">` now carries `data-spatial-hit="true"`,
  `role="button"`, `tabindex="0"`, class `g09-node--interactive`, aria-label
  «Юридическая связь Иосиф → Иисус (Мф 1:16): открыть основание»;
- `Enter` on the focused segment opens `[data-genealogy-relation-details]` with kind
  **«Юридическая родительская связь»**, head «Иосиф (Обручник) → Иисус Христос», focus on the
  close button;
- `Escape` closes it and **returns focus to the segment** (unlike every other inspector path).

Still broken — the pointer:

| probe | result |
|---|---|
| `elementFromPoint` at 21 points along the 40 px segment | **0/21 reach the legal group**; the stack is `path`×13, `ellipse`×7, `button`×1 |
| real mouse clicks, centre + 0/±4/±10 px | **5/5 do not open** `[data-genealogy-relation-details]` |
| occlusion owner walk-up | decorative fan paths / soft dots and one card, painted after the spine |

The spine is the first-painted layer of the L0 scene, so a 3.4 px stroke underneath later decoration is
unreachable by mouse or touch. The keyboard path works only because focus is not clipped by paint order.

The candidate's own `genealogy-browser-contract.mjs` asserts the legal relation inside the Joseph
detail drawer (`getByRole('button', { name: 'Юридический родитель' })`), not this atlas segment — which
is why an attribute-level fix passes while a user's click does nothing.

## 2. Landscape — cards are legible, the composition does not fit

844×390 (`stage 844×228.7`, `viewBox 0 0 844 228.6875`):

- cluster pills **161.3×43.7**, person nodes **156.2×45.4**, legal chip 141.1×16.8 →
  **20/21 nodes ≥ 36 px** (previous head: 20/20 at 22 px). The card-size complaint is answered.
- but the scene content extends to **x≈2391** inside an `overflow:hidden` 844 px stage:
  at the default camera `scale 0.84` only **5/21** nodes are inside the viewport;
- drag on the paper does not pan (transform unchanged); wheel zoom-out clamps at **0.28** and still
  leaves `maxRight 1077 px` with **13/21** inside; no «Отдалить/Вместить» controls in this mode;
- the legal node is laid out at **x≈2036** — outside the stage entirely;
- 1024×400 repeats it: content to x≈3042, 5/21 inside, legal at x≈2588.

So the two compositions are distinct as requested, but the landscape one is not fitted to its stage.

## 3. Fan — honest partial slice confirmed

Leaves are now real persons, each a `[role="button"]` with a person label, and the remainder is a
separate node: «+11 · всего 14», «+22 · всего 25», «+99 · всего 102», «+67 · всего 70».
Cluster «Исав / Едом» with one admitted person now fans **one** leaf instead of six anonymous dots.

Side effect (legibility, not semantics): at 1440×1000 there are 37 leaves, **35 of them 10.8–18.4 px
tall** with 10 px text; at 768×1024, 36/37 are **9.7 px** tall.

## 4. Membership — exact-set parity guard exists and actually fires

`scripts/genealogy-spatial-contract.mjs` now compares `SPATIAL_CLUSTER_DEFS[].curatedV1Members` with
`groups.json` projected through publishable/persons.json. Verified by mutation, in a detached worktree
only:

- clean tree → exit 0;
- `curatedV1Members: ['esau']` → `[]` → **exit 1**, `actual: [] expected: ['esau']`;
- adding `'__drift__'` → **exit 1**;
- restored → exit 0.

The 355 duplicated ids are still duplicated, but silent divergence is now caught.

## 5. Print — the asked-for assertions hold

PDF **354 684 B, 4 pages**, MediaBox A4 `595.92×842.88`, **14 distinct embedded fonts**
(14 `/FontFile`: SourceSans3 ExtraLight/Medium/SemiBold, Lora Regular/SemiBold, DejaVuSans/Serif),
scene SVG **1440×869** with **84 `<text>`** and **130 `<path>`**, **0** `<image>`/`foreignObject`
inside the scene, **0** elements outside the scene box (`clippedBy = 0`), **2** global floating
buttons printed («Переключить тему», «Открыть поиск»). The 41 `/Subtype /Image` in the PDF belong to
page chrome, not to the scene.

## 6. Outside the list, still objective

- Camera round-trip: `translate(460.00, 61.12) scale(0.5425)` (L0) → `scale(0.2800)`
  (l1-house-of-david) → `[data-g09-back]` → **identical** transform. Restore works.
- Focus after `[data-g09-back]` is `BODY`; `Tab`+`Enter` into a cluster also leaves focus on `BODY`
  (no focus move into the new scene).
- The L1 biological relation dot (8.9×8.9 px) opens «Отец → ребёнок», focus on the close button, but
  `Escape` there drops focus to `BODY` — focus return exists only for the legal segment.
- Roundness: 149/149 `<circle>` have equal width/height at 1440×1000 and 844×390 (no non-uniform
  scaling); 0/40 card text boxes escape their card rect.
- The previously reported desktop minimum 110.7×33.6 no longer reproduces (pills are 128×40.1).

## Files

`pass6-*.json` raw dumps, `v6*.mjs` the exact harnesses (playwright-core + `@sparticuz/chromium`),
`print-4pages.pdf` the PDF itself, screenshots `desktop-1440x1000.png`, `landscape-844x390.png`,
`landscape-844-minzoom.png`, `legal-inspector-keyboard.png`, `tablet-768x1024.png`.
