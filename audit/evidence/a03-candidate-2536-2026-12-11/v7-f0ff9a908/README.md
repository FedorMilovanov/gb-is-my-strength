# Seventh pass — candidate head `f0ff9a908c4c914d6285832408eed6fbae0a1777`

Read-only re-measurement after two commits that answer my sixth-pass findings
(`d82ca96a0` "fix legal-spine hit occlusion, SVG ARIA role=group, L1/Back focus restoration,
landscape pan+jump, legible fan leaves, CI spatial parity wiring" and `f0ff9a908`
"attach window pointermove/up drag listeners for reliable landscape pan").
Built locally: `npm ci` + `npm run strangler:build:production-like` → exit 0, static `dist/`,
Chromium 158, `/rodosloviye/?atlas=svg`.

## 1. Legal segment — the pointer path is fixed (was my main sixth-pass finding)

| probe | `653a0c279` | `f0ff9a908` |
|---|---|---|
| `elementFromPoint` along the 40 px segment | 0/21 reach it | **21/21 reach the legal group** |
| real mouse clicks (centre, 0/±4/±10 px) | 0/5 open | **5/5 open** «Юридическая родительская связь» |
| `Enter` on the focused segment | opens | opens (head «Иосиф (Обручник) → Иисус Христос») |
| `Escape` | restores focus to the segment | restores focus to the segment |
| landscape after panning the chip into view | n/a (chip at x≈2036, unreachable) | click opens the same inspector |

Root cause fixed as proposed: the legal-final group is now rendered after the decorative clusters/fans
with a transparent `strokeWidth="32"` hit line.

## 2. Landscape — panning works, but there is no navigation chrome at all

844×390: stage `844×279`, cluster pills **196×53.1**, person nodes **189.9×55.1**, legal chip
**171.5×24.5** (the only node below 36 px). Cards are readable; the complaint about 22 px cards is closed.

- pointer drag pans: camera x `43 → −257 → −557` in 300 px steps; touch swipe works too
  (`−907` after one swipe);
- the composition is still ~3.4 viewports wide: content extent **2903 px** in an 844 px stage, default
  camera leaves **5/21** nodes fully inside, legal chip starts at **x≈2470**;
- in this mode `[data-g09-era]`, «Вместить», «Приблизить/Отдалить» and the minimap are **all absent**;
  the only way to find an off-screen node is blind panning.

## 3. Fan leaves — bigger, still below the 36 px line

- 1440×1000: 28 person leaves **93.3×20.6…27.7** (26/28 < 36 px), 10 «+N · всего M» chips
  **93.3×27.7**; cluster pills 128×40.1;
- 768×1024: leaves **83.6×18.5…24.8** (27/28 < 36 px);
- portrait 390×844: leaves are not rendered (9 anchor nodes 303.2×61.5);
- the honest-slice semantics hold: «+12 · всего 14», «+23 · всего 25», «+100 · всего 102»,
  «+1 · всего 3», and «Исав / Едом» still fans exactly one person.

## 4. Focus restoration — fixed on all three paths

- `[data-g09-back]` from `l1-house-of-david`: focus lands on the cluster `<g>` (`house-of-david`),
  camera `translate(460.00, 61.12) scale(0.5425)` restored exactly;
- `Tab`+`Enter` into a cluster: focus moves into the new scene onto a `BUTTON` (was `BODY`);
- `Escape` from the L1 biological relation inspector: focus returns to the relation dot
  (`circle`, «Основание связи: Иаков → Рувим», now 10.2×10.2 px) and the camera is unchanged.

## 5. Print — unchanged and still correct

PDF **355 994 B, 4 pages**, A4 `595.92×842.88`, **14 embedded fonts** (14 `/FontFile`), scene SVG
1440×869 with **76 `<text>`**, **122 `<path>`**, **0** `<image>`/`foreignObject` inside the scene,
**0** elements outside the scene box, **2** floating buttons printed.

## 6. Membership parity

The exact-set parity assertion is still in `scripts/genealogy-spatial-contract.mjs` and the CI workflow
now adds it to the publishable contract (+4 lines in `genealogy-v2-publishable-contract.yml`). My
mutation test from pass 6 (add a drifted id → exit 1, clean → exit 0) was not re-run in CI form here.

## Files

`pass7-*.json` raw dumps, `v6*.mjs`/`v7*.mjs` harnesses, `print-4pages.pdf`,
screenshots `desktop-1440x1000.png`, `landscape-844x390.png`, `tablet-768x1024.png`,
`legal-inspector-keyboard.png`, `landscape-panned.png`, `landscape-legal-click.png`.
