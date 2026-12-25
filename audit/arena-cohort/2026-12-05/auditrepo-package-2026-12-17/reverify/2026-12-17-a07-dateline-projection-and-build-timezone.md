# A07 — approved editorial instant vs visible dateline, and build-host timezone in the date layer

**Date:** 2026-12-17
**Product anchor:** `e86fac109c7d6888d60c0e4c47925e387daf42ca` (`main` == `origin/main`)
**Build:** production-like `dist` from that exact SHA — `npm run strangler:build:production-like`, exit 0 (same artifact as the 2026-12-17 `/data` census)
**AuditRepo branch:** `arena/d381e0c7-auditrepo`
**Product lane:** `arena/d381e0c7-gb-is-my-strength` (A07 SIFT), record `audit/arena-cohort/2026-12-05/A07-SIFT.md` §CF
**Checkers:** `audit/arena-cohort/2026-12-05/a07-machine-metadata.mjs`, `a07-dateline-projection.mjs` (+ `.json`)

No Product mutation. No live claim: every number is a local exact-SHA build witness.

## 0. Clean surface measured before the admissions

120 built HTML pages, 123 JSON-LD blocks, 534 nodes.

| check | result |
|---|---|
| JSON parse errors / missing `@context` / node without `@type` | 0 / 0 / 0 |
| duplicate `@id` inside one document | 0 |
| dangling `{"@id": …}` references | 0 — the 52 references to `https://gospod-bog.ru/about/#person` all resolve to the `Person` node declared on `/about/` (permitted cross-document reference); removing that declaration is caught by the checker |
| internal URLs inside JSON-LD | 0 unresolvable; the only external host is `www.masters.edu` (source citation) |
| `dateModified < datePublished`, unparsable dates | 0 / 0 |
| `canonical` ⇄ `og:url`; `canonical` ⇄ `Article.url` | 0 / 0 mismatches |
| `meta article:*_time` ⇄ JSON-LD dates | 0 mismatches |
| duplicate DOM `id` | 0 pages, 0 ids |
| `<img>` without `alt` | 0 of 396 |
| missing `<html lang>` | 3 — only the Google/Yandex verification files |

Controls on a hardlink copy of `dist` (files rewritten through `rename`, so the original inode is untouched): broken JSON-LD syntax, duplicate `@id` in one document, reference to a non-existent `@id`, `canonical`/`og:url` divergence, `meta`/JSON-LD date divergence, duplicate DOM id, image without `alt`, non-existent internal image URL inside JSON-LD → **8 injections, 8 detections**.

## 1. Admission: `GBS-VISIBLE-DATELINE-STALE-AFTER-INSTANT-PROJECTION`

### Method

`data/editorial-metadata-review-decisions/*.json` holds 9 decision files / 48 change records, all `reviewStatus: approved`. For every approved route and slot the checker locates the `<time>` element that carries the approved instant in its `datetime` (date-only values are matched by the same Moscow day), renders the instant as the site renders Russian dates (Europe/Moscow calendar day) and compares that with the element's own text.

Result: published slots 21 agree / 27 no carrier; modified slots 1 agree / 40 no carrier / **7 disagree**.

### The seven current divergences

| route | slot | reader sees | approved instant | Moscow text | superseded `from` |
|---|---|---|---|---|---|
| `/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/` | modified | 9 мая 2026 | 2026-09-06T16:26:46.000Z | 6 сентября 2026 | 12 июня 2026 |
| `/articles/kod-da-vinchi/` | modified | 9 мая 2026 | 2026-07-05T09:14:15.000Z | 5 июля 2026 | 12 июня 2026 |
| `/articles/krajne-li-isporcheno-serdce/` | modified | 4 июня 2026 | 2026-07-05T13:45:56.000Z | 5 июля 2026 | 12 июня 2026 |
| `/baptisty-rossii/dva-sezda-1884/` | modified | 13 июня 2026 | 2026-08-22T12:01:29.000Z | 22 августа 2026 | **13 июня 2026** |
| `/baptisty-rossii/goneniya-i-sovest/` | modified | 13 июня 2026 | 2026-08-22T13:32:07.000Z | 22 августа 2026 | **13 июня 2026** |
| `/baptisty-rossii/noch-na-kure/` | modified | 13 июня 2026 | 2026-08-22T10:21:51.000Z | 22 августа 2026 | **13 июня 2026** |
| `/baptisty-rossii/yuzhnaya-shtunda/` | modified | 13 июня 2026 | 2026-08-22T11:01:22.000Z | 22 августа 2026 | **13 июня 2026** |

On the same seven pages six machine carriers agree with the approved instant to the character: `article:modified_time`, JSON-LD `dateModified`, the `<time>` element's own `datetime`, the hidden `data-pagefind-meta="modifiedTime"` span, `<lastmod>` in `sitemap.xml` and `modifiedTime` in `data/search-manifest.json`. The only divergent carrier is the text of that element — the one a human reads.

### Mechanism and why no gate catches it

`scripts/lib/editorial-metadata-v3.js`: `projectVisibleDateline()` calls `projectTimeTag()`, which replaces the `datetime` attribute only. The element's text remains whatever the Astro component authored.

- `scripts/editorial-metadata-v3-approval-gate-test.js:102` and `:170` assert this exact output as expected (`datetime="2026-07-05T09:14:15.000Z">9 мая 2026`), so the suite pins the divergence.
- The only date-parity guard is `scripts/hard-texts-visual-parity-audit.js:277-286` — a hardcoded literal for `tma-na-serdce` at 30 July 2026.
- `docs/HEART-BOOK-SOURCE-TRUTH-CONTRACT.md` states the general rule: "A machine-readable date must not be advanced without a corresponding reader-visible update, and a substantive reader-facing correction must not retain an earlier machine or visible dateline." `krajne-li-isporcheno-serdce` is one of the six heart core wrappers and violates it.

The closed `SYS-EDITORIAL-DATELINE-SLOT-SEMANTICS` acceptance (closure ledger 2026-12-11) covered the **published** slot of four Baptist routes and recorded "no owner-approved modified slot rewritten". This finding sits exactly in the slot that acceptance excluded.

### Control

Five injections on an isolated copy, all five detected in the expected direction: correcting the visible text on `dva-sezda-1884` turned `disagree → agree`; a foreign instant on `krajne` and a deleted `<time>` on `yuzhnaya-shtunda` produced `no-carrier`; an unrelated date on `goneniya-i-sovest` stayed `disagree` but lost the "equals superseded value" marker; an added visible dateline on `gill-chast-1` moved `published` from `no-carrier` to `agree`.

## 2. Admission: `GBS-ARTICLE-LAYOUT-DATE-BUILD-TIMEZONE`

`src/layouts/ArticleLayout.astro:221,226`:

```
<time datetime={published.toISOString()}>{published.toLocaleDateString('ru-RU')}</time>
```

`toLocaleDateString('ru-RU')` without `timeZone` uses the build host's zone.

| `TZ` | text for `2026-09-30T00:00:00+03:00` | `toISOString()` |
|---|---|---|
| `UTC` (this build) | `29.09.2026` | 2026-09-29T21:00:00.000Z |
| `Europe/Moscow` | `30.09.2026` | 2026-09-29T21:00:00.000Z |
| `America/New_York` | `29.09.2026` | 2026-09-29T21:00:00.000Z |

Shipped artifact: `/articles/steven-lawson-samoobman-i-publichnyy-golos/` shows `29.09.2026` (frontmatter `publishedAt: "2026-09-30T00:00:00+03:00"`) and `/hard-texts/otstuplenie-ot-very-iuda-evreyam-6/` shows `27.10.2026` twice (frontmatter `2026-10-28T00:00:00+03:00`, instant 28 October Moscow). These are the only two consumers of the layout.

Context that makes it a defect rather than a style choice:

- every other dated component passes the zone explicitly — `ApostasySeriesArticlePage.astro:71`, `Genesis6ArticlePage.astro:73`, `PastorSeriesArticlePage.astro:83`, `TeenSeriesArticlePage.astro:74`, `JournalArticleHeader.astro:26`, `G3Dossier.astro:547` all `timeZone: 'Europe/Moscow'`;
- four MDX articles with identical `T00:00:00+03:00` encoding split 2/2: `otstuplenie-chto-govorit-bibliya` and `petr-i-iuda-padenie-ili-otstuplenie` print «29 октября 2026 г.» through `ApostasySeriesArticlePage`, while `steven-lawson` and `otstuplenie-ot-very` print the previous day through `ArticleLayout`;
- `SeriesArticleLayout.astro:188` carries the same unguarded call (currently 0 consumers);
- no workflow pins `TZ` (`.github/workflows/*.yml` has no `TZ:`), so the same revision built on a Moscow host produces a different reader-visible date — the artifact is not reproducible;
- inventory: 41 `<time>` elements carry a `…T21:00:00.000Z` instant (Moscow midnight); 38 render the Moscow day, 3 render the UTC day, and those 3 are exactly the `ArticleLayout` consumers.

## 3. Measured but not admitted

- **9 pages** where `meta description` and JSON-LD `description` carry different text (e.g. `/articles/20-antisovetov-pastoru/`). Both are valid and serve different roles (search snippet vs entity description); recorded as an observation, not a defect.
- **28 pages** publish `article:published_time` with no `<time>` element at all (27 registry-approved; the 28th is `/app/`). The reader cannot see the date. This is an editorial-policy question ("is a visible dateline mandatory?"), not a measurable defect; raised as an observation for the owner.
- **8 pages without JSON-LD**: `404.html`, two verification files and `/konfessii/russkij-baptizm/_app/` (`noindex`) are expected; the three indexable pages `/nagornaya/istochniki/`, `/nagornaya/nakhodki/`, `/updates/` have no structured data — possible improvement, not admitted.

## 4. Disproofs recorded

- 52 `{"@id": "…/about/#person"}` references are **not** dangling: the `Person` node is declared on `/about/` and schema.org permits cross-document references.
- Of 24 `<time>` elements flagged by a naive text-vs-datetime scan, only 10 belong to the two admissions (7 + 3). The other 14 are precision/format differences: year-only (`2014`) and month-only (`2020-07`) `datetime` values, a date range («8–12 мая 2025»), a year label against a day-precision `datetime`, and the numeric `13.11.2026` format for the same day.
- `htmlWithoutLang` = 3 concerns only the search-engine verification files; `404.html` carries `lang="ru"`.

## 5. Arithmetic

Direct current defects **9 → 11**; active work units **35 → 37** (11 + 4 improvements + 1 residual + 21 systems). No improvement, residual or system row changes.
