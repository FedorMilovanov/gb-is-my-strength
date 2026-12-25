# Functional verification — Reader UI on the #2525 candidate build

Date: 2026-12-25. Status: **PARTIAL** — functional evidence only. No visual acceptance, no
lease claim, no merge request. Nothing in this file is a sign-off.

## Method

| Item | Value |
|---|---|
| Build under test | local `dist` of candidate `7f42656f4c0c23a29cab162fa9e02d82f6b40d73` (`/tmp/reader-cand`), served on `127.0.0.1:8899` |
| Route | `/articles/dzhon-gill-chast-2-uchenyi/` |
| Viewport | 390 × 844, DPR 1, `isMobile`, `hasTouch`, `locale=ru-RU`, `reducedMotion=reduce` |
| Engines | WebKit 27.2 and Chromium 153.0.8010.0 (both by direct browser launch, no `playwright install`) |
| Network | every non-`127.0.0.1` request aborted in the harness; no external asset participated |
| Harness | `acceptance/adv*.mjs` — each probe is scripted, timed, and writes a JSON dump next to this file |
| Dumps | `acceptance/adv-webkit.json`, `adv3-{webkit,chromium}-{search,font,rate}.json`, `adv4-{webkit,chromium}.json`, `adv5-webkit-font.json`, `adv6-{webkit,chromium}.json` |

Every row below was observed in **both** engines unless marked otherwise.

## Verified

### 1. Search — works end to end

Palette opens from the header action; the input is `input.cp-input` with placeholder
«Поиск по статьям и ссылкам…» inside `.cp-backdrop.is-open`.

| Step | WebKit 27.2 | Chromium 153 |
|---|---|---|
| query «Гилл» | 13 actionable nodes in palette (tabs «Все», «Статьи», «Ссылки») | 13, identical |
| `Enter` | navigates to `/biografii/#dzhon-gill-series` | same URL |
| after | palette closed (`cp-backdrop.is-open` = 0) | same |

### 2. Notes — create, edit, save, restore

Selection toolbar `.gb-hl-selbar` carries «Цитата» and «Заметка». «Заметка» opens the library
overlay `#gb-hl-backdrop` (buttons include «Новая заметка», «Сохранить заметку»).

Stored shape — `localStorage['gb-reader-notes-v1']`, array of:

```json
{"id":"note…","text":"…","quoteText":"рия о Джоне Гилле объединяет",
 "articleTitle":"Джон Гилл (1697–1771). Часть II: Учёный",
 "url":"http://…/articles/dzhon-gill-chast-2-uchenyi/#main-content:~:text=…","savedAt":1798233964557}
```

| Step | WebKit 27.2 | Chromium 153 |
|---|---|---|
| create + «Сохранить заметку» | 1 record written | 1 record written |
| reload | record survives; visible in library → tab «Заметки» as «ЗАМЕТКА · 25 ДЕКАБРЯ · К цитате: «рия о Джоне Гилле объединяет»» with actions «Изменить / Удалить / + Метка» | identical |
| «Изменить» | field pre-filled with the saved text | same |
| edit → «Сохранить заметку» | new text stored, same note count | same |
| reload again | edited text present, old text absent, count 1 | same |

Notes anchor through a **text-fragment URL** (`#main-content:~:text=…`); inline `<mark>` count
after reload is 0 by design of that anchor. Whether an inline repaint is additionally expected is
not established here and is not claimed either way.

### 3. Reader progress ring — restored across a fresh navigation

`#gbs2MobArticleRing` `stroke-dashoffset` = 78.54 at `scrollY=1600`. After navigating to another
page and returning (not a reload), the ring is again 78.54 while `scrollY` is 0. That is
application-level restore of stored progress, not browser scroll restoration.

Storage location of that progress is not in `localStorage` (no matching key); the dump records the
8 keys that do exist. Location was not pursued further.

### 4. Reading font scale — real and persistent

| State | `article` font-size | `.article-body p` font-size | body paragraph height |
|---|---|---|---|
| before | 16 px | 16 px | 563 px |
| after A+ ×3 (scale 1.15) | 18.4 px | 18.4 px | 736 px |
| after closing sheet + reload | 18.4 px | 18.4 px | 736 px |

Persisted through `gb:reader-preferences:v1` (`fontScale: 1.15`) and `gb:font-scale = 1.15`.

### 5. Speech rate — one authority, one legacy mirror

All six rates (0.75 / 1 / 1.25 / 1.5 / 1.75 / 2) set the badge and `aria-checked`, and write two
keys with the same value: `gb:audio:rate` and `gbx-tts-rate`.

Authority test (set one key, reload, read the badge):

| Pre-set | badge after reload | both keys after reload |
|---|---|---|
| only `gbx-tts-rate=2` | `1×` | `1` / `1` |
| only `gb:audio:rate=1.75` | `1.75×` | `1.75` / `1.75` |

So `gb:audio:rate` is authoritative; `gbx-tts-rate` is a mirror rewritten on boot. The mirror is
not dead weight: the legacy engine reads only the legacy key —
`js/site.js:267` `parseFloat(localStorage.getItem("gbx-tts-rate"))`, no fallback, and
`src/runtime/reader-tts-defaults.js:9` names it `LEGACY`. The canonical reader controller reads
`gb:audio:rate` with the legacy key as fallback
(`js/floating-cluster-controller.js:912, 2122, 2509`) and dual-writes on every change
(`:2340, :2580`). No divergence was observed in either engine.

### 6. Text-to-speech is real

Two `speechSynthesis.speak` calls per start (article, then section title), both with
`rate: 1.5` taken from the rate control and `lang: ru-RU`; `speaking: true`; the control exposes
aria «Пауза» and `aria-pressed="true"`. No double-speaking from a second engine was observed.

## Corrections of my own earlier claims

Published here so the record does not keep stale downgrades:

1. **"Notes unproven", "Search unproven" — withdrawn.** Both were probe-validity failures (wrong
   locators), not product failures. Section 1 and 2 above supersede them.
2. **"A+ has no effect on the text" — withdrawn before publication.** That reading came from
   measuring the first long `article p`, which is `p.shelf-intro` inside the shelf widget
   (13.44 px, fixed by design). Measured on `.article-body p`, scale works (16 → 18.4 px).
3. The six speed rail inputs plus the badge all exist in the DOM at 390 px; the visible trigger is
   the badge. Roster counts must be taken from visible triggers, not from DOM node counts.

## Limits

- Local candidate build, not the hosted preview; hosted CI at the candidate SHA still has not run.
- One route, one viewport (390 × 844), one locale. No claim about 320–374 geometry here — that is
  measured separately in `BANDS.md` / `band-matrix.json`.
- Notes across two tabs, import/restore of backups, and deletion are not covered by this file.
- Unchanged status: draft PR, no lease transfer, no merge request, no publication approval.
