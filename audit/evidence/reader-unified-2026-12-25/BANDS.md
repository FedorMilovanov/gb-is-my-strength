# Width-band matrix — candidate `7f42656`, WebKit 27.2 (2026-12-25, evening)

Companion to `RECEIPT.md`. Same dist, same route `/articles/dzhon-gill-chast-2-uchenyi/`, same state (analytics rail collapsed on desktop, light paper, scroll top), DPR 1. Raw numbers: `band-matrix.json`; sampler: `bands.mjs` (mobile 320…430, desktop 1024…1440).

## Mobile bar

| viewport | painted header controls | trigger box | label | gap to speed target | doc overflow |
|---|---|---|---|---|---|
| 320 | 7 | 44×44 | hidden (icon-only) | — | 0 |
| 340 | 7 | 64×44 | 45.23 px @ 9.5 px, inline | 0.00 | 0 |
| 359 | 7 | 83×44 | 45.23 @ 9.5 | 0.00 | 0 |
| 360 | 7 | 84×44 | 45.23 @ 9.5 | 0.00 | 0 |
| 364 | 8 | 56×44 | 40.98 @ 8.61 (clamp) | 0.00 | 0 |
| 369 | 8 | 61×44 | 45.23 @ 9.5 | −0.01 | 0 |
| 374 | 8 | 66×44 | 45.23 @ 9.5 | 0.00 | 0 |
| 375 | 8 | 67×44 | 50.94 @ 10.5 | 0.00 | 0 |
| 390 | 8 | 82×44 | 58.20 @ 12 | 0.00 | 0 |
| 430 | 8 | 98×44 | 58.20 @ 12 | −4.00 | 0 |

* The **7 → 8** step happens between 360 and 364 px: at ≤363 px the Save control lives in the lower bar (`.reader-mobile-action-cluster`, y = 792) and the header keeps seven controls; from 364 px Save returns to the header and the header carries eight. That is exactly the owner's “364–374 keeps four in the header / 340–360 three-of-four fallback” split.
* No width in 320…430 shows a stacked label, clipping, or document overflow; the gap between the label run and the speed target is ≥ 0 everywhere (negative = gap).
* 320 px: label `display: none`, trigger 44×44, full `aria-label` retained — unchanged `PARTIAL` status, since the approved panel's 320 px is the rejected one.

## Desktop

| viewport | rail width | article width | outline mode visible | overflow |
|---|---|---|---|---|
| 1024 | — (no rail) | 736.0 | — | 0 |
| 1119 | — (no rail) | 736.0 | — | 0 |
| 1120 | — (no rail) | 736.0 | — | 0 |
| 1121 | 292.0 | 489.0 | false | 0 |
| 1200 | 292.0 | 568.0 | false | 0 |
| 1359 | 298.97 | 713.03 | false | 0 |
| 1360 | 299.19 | 713.59 | false | 0 |
| 1440 | 316.8 | 758.39 | false | 0 |

The integrated rail starts exactly at **1121 px** and then grows continuously (292 → 298.97 → 299.19 → 316.8) with the article widening in step; `#npUOutline` is never visible and there is no mode switch anywhere in 1121–1359. The reference doc's rejected “1121–1359 alternate outline/native-rail mode” is therefore **not** present in the candidate.

## Canon width match, and the one composition difference found

Downscaling each candidate width to the approved panel's 154 px render and correlating gives, best first: **390 px (+0.305)**, 414 (+0.282), 430 (+0.242), 374 (+0.234), 375 (+0.228), 369 (+0.194), 364 (+0.182), 360 (+0.089), 340 (+0.087). So the approved panel matches the **≥ 364 px composition** (Save in the header), not the 340–360 fallback — consistent with the identical six-line body and two-line title wrapping found earlier at 390.

Rhythm check on the approved panel: its header icons sit at 16.5 px pitch in the 154 px render; the candidate's slot pitch at 390 is 44 px → implied render scale 0.375, i.e. a ≈ 410 px logical layout. Either way the panel is in the ≥ 364 family.

**Open question (not a defect claim):** the approved panel's header shows, after the labelled Analytics chip, **four** icon actions — speed (1×), search, settings (sliders), save (bookmark). The candidate paints **five** in that group at every width, the extra one being the TTS/«Озвучка» ember (`Ozvuchka`, class `mobile-top-ember`). Because the approved panel's own metadata does not record viewport/route/panel state, this may be a capture that hides TTS, or a composition without it. `slot-map-390.png` marks the eight painted controls on the candidate's 390 px bar; `width-match-stack.png` puts the approved strip above candidate strips at 340/360/374/390. This needs the owner's word before anyone changes the header roster.

## Method notes

* “Painted” = non-zero box, `display`/`visibility`/`opacity` OK and intersecting the viewport. A plain DOM count returns 8 at 390 px too, but it also returns six zero-sized `.mobile-speed` nodes that are never painted — the painted count is the meaningful one.
* Chrome-ready: the same probe accepts a `--browser` switch; only WebKit was run for this matrix, since the approved mobile panel is labelled WebKit.

## Live check in the integrator build `3f14f97c` — identical to the candidate

Both builds were compiled here with `npm run strangler:build:production-like` (Node 22.23.4, exit 0)
and served locally; the same sampler ran against each at 320…390 px in WebKit 27.2. Raw:
`acceptance/bands-integ-webkit.json`, `acceptance/bands-cand-webkit.json`; frames
`acceptance/bands-320-374.png`.

| viewport | candidate `7f42656f4` | integrator `3f14f97c` |
|---|---|---|
| 320 | 44×44, label hidden | 44×44, label hidden |
| 330 | 52×44, hidden | 52×44, hidden |
| 339 | 58×44, hidden | 58×44, hidden |
| 340 | 64×44, label 45 px @ 9.5 | 64×44, label 45 px @ 9.5 |
| 348 | 72×44, 45 @ 9.5 | 72×44, 45 @ 9.5 |
| 360 | 84×44, 45 @ 9.5 | 84×44, 45 @ 9.5 |
| 364 | 56×44, 41 @ 8.61 (clamp) | 56×44, 41 @ 8.61 |
| 374 | 66×44, 45 @ 9.5 | 66×44, 45 @ 9.5 |
| 390 | 82×44, 58 @ 12 | 82×44, 58 @ 12 |

Document overflow 0 and no hit target under 44×44 at every width in both builds. The two refs are
indistinguishable on this surface, which is expected: `arena/65ab538f` and `arena/f6916cdd` carry
the same bar rules.

Frames at 320 and 374 (rows 1–2 candidate, 3–4 integrator): at 320 the Analytics control is the
book glyph alone in a 44×44 box; at 374 the word «Аналитика» sits inline beside the glyph and the
Save bookmark is present in the header. Matches the owner's canon — icon-only 320–339, inline label
from 340, Save back in the header from 364.

**My «Option A» is withdrawn.** The measurement that «the label fits at 320 with zero slack» is
arithmetically true, but the canon asks for icon-only ≤339 and the integrator's build already
implements exactly that, at 44×44 with no overflow. There is nothing to patch here and no reason
to make a second variant.

### Cross-engine and cross-build confirmation

The same sampler ran in Chromium 153.0.8010.0 against both builds
(`acceptance/bands-{integ,cand}-chromium.json`): every value matches the WebKit table above except
the painted word width, which is 44 px instead of 45 (58 instead of 59 at 390) — font metrics, not
layout. 320 = 44×44 icon-only, 340 = 64×44 with the label, 364 = 56×44 with the 8.61 px clamp,
overflow 0, no target under 44×44, in both engines and both builds.

Desktop in Chromium (`acceptance/desk-{cand,integ}.json`), candidate and integrator identical to the
last hundredth:

| viewport | article | rail present | outline mode | overflow |
|---|---|---|---|---|
| 1119 | 736.00 | no | no | 0 |
| 1120 | 736.00 | no | no | 0 |
| 1121 | 489.00 | yes | no | 0 |
| 1360 | 713.59 | yes | no | 0 |
| 1440 | 758.39 | yes | no | 0 |

The rail switches on exactly at 1121 px and the article gives up 247 px at that step, matching the
WebKit numbers in the table above.
