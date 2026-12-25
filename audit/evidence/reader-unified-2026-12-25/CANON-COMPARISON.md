# Comparison against the owner-approved panels — 2026-12-25

Status **PARTIAL**. This is a visual witness against the approved canon, not a sign-off and not a
pixel-diff.

## The canon, as identified

| Item | Value |
|---|---|
| File | `research/reader-w57-pilot/references/gill-owner-accepted-comparison-2026-12-20.png` in read-only transport ref `arena/f4bdf44c-gb-is-my-strength` (`2bccf8fda`) |
| SHA-256 | `d905adde6aebc3550b64f8d211178001f060d8cfeff0337a32d6b427b493d999` |
| Size | 953 × 857, 346 001 bytes |
| **Approved panels used** | upper-right «Gill mobile · WebKit», lower-right «W57 desktop · 1440 px» |
| **Rejected panels, not used** | upper-left «Gill mobile · 320 px», lower-left «Gill desktop transition · 1121 px» |

The companion `.md` in the same folder states that the four panels are *not* matched-condition
captures and that the designation is of visual direction. I took that at face value: nothing below
compares pixels or claims matched conditions.

## How the candidate side was captured

Local `dist` of candidate `7f42656f4c0c23a29cab162fa9e02d82f6b40d73`, served on `127.0.0.1:8899`,
route `/articles/dzhon-gill-chast-2-uchenyi/`, light paper theme, scroll at top, non-local requests
aborted.

| Panel | Engine | Viewport | DPR |
|---|---|---|---|
| Gill mobile | WebKit 27.2 | 390 × 844, `isMobile`, `hasTouch` | 2 |
| W57 desktop | WebKit 27.2 | 1440 × 900 | 1 |

A byte-identical copy of the canon sits beside this file as
`acceptance/canon-owner-accepted-2026-12-20.png` (same 346 001 bytes, same SHA-256) so the comparison
stays reproducible if the transport ref disappears; the transport ref remains the source.

Canon crops: upper-right `(480, 40)–(953, 428)`, lower-right `(480, 432)–(953, 830)`. Composite
delivered as `acceptance/canon-vs-candidate.png`; raw frames `acceptance/canon-gill-mobile-webkit.png`,
`acceptance/canon-w57-1440-webkit.png`.

## Mobile panel — what matches

Header roster and order identical: back · home · [book mark + word] · play ring with `1×` badge ·
search · sliders · bookmark. Below: cover with «• СЕРИЯ «ДЖОН ГИЛЛ» • ЧАСТЬ II», eyebrow
«БИОГРАФИИ СЛУЖИТЕЛЕЙ», title «Джон Гилл (1697–1771). Часть II: Учёный», the same abstract
paragraph, «Автор-редактор: Фёдор Милованов», the «СЕРИЯ О ДЖОНЕ ГИЛЛЕ» card with ‹ › arrows, and
the lower bar with the reading ring, «СЕЙЧАС ЧИТАЕТЕ Часть II. Учёный» and three actions.

## Mobile panel — the one difference found

The approved panel draws the word in caps — «АНАЛИТИКА» — while the shipped build renders
«Аналитика». Measured on the candidate page: `text-transform: none`, `letter-spacing: normal`,
`font: "Source Sans 3" 12px/600`, and the built markup is literally `<span>Аналитика</span>`.

I could not reproduce caps from the code base at all:

- no `text-transform` rule on that trigger in `main`, `5291caf9b`, the lane head or the candidate;
- `git log --all -S'<span>АНАЛИТИКА</span>'` and `-S'"АНАЛИТИКА"'` return nothing, so the label was
  never uppercase in any commit in this repository;
- no `font-variant: small-caps` anywhere in `src/`, `css/` or `js/`.

So the caps come from the owner's composite, not from a state this repository ever shipped. That is
a question for the owner — «which case is the target?» — not a regression I can point at a commit
for. I am not calling it a defect.

## Desktop panel — what matches

Left dark rail with «ПРОГРЕСС СЕРИИ», the series card «Часть II. Учёный», «СЕЙЧАС ЧИТАЕТЕ», the
«ОГЛАВЛЕНИЕ ЧАСТИ 1/8» list with its sections, and the roman-numeral rows with read times. Article
column with breadcrumbs «Главная · Биографии служителей · Джон Гилл», cover with the series strip,
eyebrow, title, abstract, «Автор-редактор: Фёдор Милованов», and the «Коротко … 6 аргументов» row.
Right edge keeps the same vertical action stack.

Proportions cannot be compared from a montage, so here is the measured number instead: the rail is
317 px of 1440 (22.0%), the article 758.39 px, document overflow 0 — see `BANDS.md`.

## Limits

- No pixel-diff and no claim of matched capture conditions; the canon itself is a composite.
- The 320 px band is icon-only in both builds, but 320 is the *rejected* canon panel, so the
  approved-material comparison says nothing about it.
- Mobile was captured at DPR 2 for legibility, desktop at DPR 1; the canon's own mobile panel is a
  smaller mock, so relative sizes are not comparable.
