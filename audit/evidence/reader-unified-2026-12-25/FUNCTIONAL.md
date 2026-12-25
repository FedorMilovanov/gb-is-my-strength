# Functional verification — Reader UI on the #2525 candidate build

Date: 2026-12-25 (revision 2). Status: **PARTIAL** — functional evidence only. No visual
acceptance, no lease claim, no merge request. Nothing here is a sign-off.

Revision 2 corrects section 3 of revision 1, which was wrong. The correction is stated in place,
not hidden.

## Method

| Item | Value |
|---|---|
| Build under test | local `dist` of candidate `7f42656f4c0c23a29cab162fa9e02d82f6b40d73` (`/tmp/reader-cand`), served on `127.0.0.1:8899` |
| Route | `/articles/dzhon-gill-chast-2-uchenyi/` |
| Viewport | 390 × 844, DPR 1, `isMobile`, `hasTouch`, `locale=ru-RU`, `reducedMotion=reduce` |
| Engines | WebKit 27.2 and Chromium 153.0.8010.0 (direct launch, no `playwright install`) |
| Network | every non-`127.0.0.1` request aborted in the harness |
| Harness | `acceptance/adv*.mjs`; each probe is scripted and writes a JSON dump beside this file |

## 1. Search — works end to end

Palette opens from the header action; input `input.cp-input`, placeholder «Поиск по статьям и
ссылкам…», container `.cp-backdrop.is-open`.

| Step | WebKit 27.2 | Chromium 153 |
|---|---|---|
| query «Гилл» | 13 palette nodes (tabs «Все», «Статьи», «Ссылки») | 13, identical |
| `Enter` | `/biografii/#dzhon-gill-series` | same |
| after | palette closed | same |

## 2. Notes — create, edit, save, restore, delete

Toolbar `.gb-hl-selbar` («Цитата», «Заметка») → overlay `#gb-hl-backdrop` («Новая заметка»,
«Сохранить заметку»). Store `localStorage['gb-reader-notes-v1']`, array of
`{id, text, quoteText, articleTitle, url, savedAt}`; the `url` carries a text fragment
(`#main-content:~:text=…`).

| Step | WebKit 27.2 | Chromium 153 |
|---|---|---|
| create + save | 1 record | 1 record |
| reload | survives; library → «Заметки» shows «ЗАМЕТКА · 25 ДЕКАБРЯ · К цитате: «рия о Джоне Гилле объединяет»», actions «Изменить / Удалить / + Метка» | identical |
| «Изменить» | field pre-filled | same |
| edit → save → reload | new text kept, old text gone, count stays 1 | same |
| «Удалить» | record removed (count 0), text no longer in library | same |

The delete went through without a confirmation dialog, but it is undoable: the toast «Запись удалена»
carries an «Отменить» control, and pressing it restores the record (count 0 → 1, text intact) in both
WebKit and Chromium — see `FUNCTIONAL-GAPS.md` §1. **Revision 2 correction:** this file previously said
the action «offered no undo»; that was wrong — the export toast was on screen at the moment I looked.

Inline `<mark>` count after reload is 0 — anchoring is by text fragment, so the note returns via
the library's «К цитате» link rather than by repainting the text.

## 3. Reader progress — persisted; restore is manual and section-granular

**Revision 1 of this file claimed the ring value persisted across a fresh navigation. That claim
was wrong** and is withdrawn. Two measurement faults caused it:

1. I read `getAttribute('stroke-dashoffset')` (the SSR value, always `78.54`) instead of
   `style.strokeDashoffset`, which is what `js/floating-cluster-controller.js:3024-3028` updates.
2. I scrolled with `window.scrollTo`. `js/reader-state.js:447-456` only persists when
   `userInteracted` is set — by a real `wheel`/`touchmove`/`keydown`/`pointerdown`
   (`:614-616`) — and only for `progress ≥ config.minProgressToSave` (default 4).

Measured correctly (tap for `pointerdown`, then stepped scroll, both engines):

| Position | scrollY | ring `style` | `#gbs2MobPct` | `#gbs2DualProgress` aria |
|---|---|---|---|---|
| top | 0 | 78.539816px | 0% | «Статья 0%, серия 25%» |
| | 1600 | 76.96902px | 2% | «Статья 2%, серия 25%» |
| | 3200 | 74.612826px | 5% | «Статья 5%, серия 26%» |
| bottom | 54002 | 0px | 100% | «Статья 100%, серия 41%» |

So the ring and both aria labels track progress live. Storage, written once progress passes the
gate:

```
key   gb:reader-state:v1:gb-strength:/articles/dzhon-gill-chast-2-uchenyi
value {version:1, siteId, routePath, surface:"series", seriesId:"dzhon-gill", pageId:"part2",
       title, sectionId:"sec-canticles", sectionTitle:"Песнь Песней: самый личный труд Гилла",
       progress:19, scrollY:10800, completed:false, savedAt, dismissedAt, source:"reader-state-v1"}
```

Returning to the route does **not** auto-restore: the bar starts at 0% with `scrollY = 0`, and a
button «Продолжить» (`.gbs2-resume-go`) is offered. Pressing it:

| Engine | saved | after «Продолжить» | section heading top `#sec-canticles` |
|---|---|---|---|
| WebKit 27.2 | 19% / 10800 | 13% / 7465 (stable after 1.5 s) | 7553 |
| Chromium 153 | 19% / 10800 | 13% / 7419 | 7507 |

The landing point is the saved **section**, ~88 px above its heading, not the saved pixel offset.
Restore is therefore manual and section-granular; calling it an exact scroll restore would
overstate it.

## 4. Reading font scale — real and persistent

| State | `article` | `.article-body p` | paragraph height |
|---|---|---|---|
| before | 16 px | 16 px | 563 px |
| A+ ×3 (scale 1.15) | 18.4 px | 18.4 px | 736 px |
| after closing the sheet + reload | 18.4 px | 18.4 px | 736 px |

Persisted via `gb:reader-preferences:v1` (`fontScale: 1.15`) and `gb:font-scale = 1.15`.

Revision 1 also records a withdrawn false alarm here: my first sample was `p.shelf-intro` inside
the shelf widget (13.44 px, fixed by design), not body text.

## 5. Speech rate — one authority, one legacy mirror

All six rates (0.75 / 1 / 1.25 / 1.5 / 1.75 / 2) set the badge and `aria-checked` and write both
`gb:audio:rate` and `gbx-tts-rate` with the same value.

| Pre-set, then reload | badge | both keys |
|---|---|---|
| only `gbx-tts-rate=2` | `1×` | `1` / `1` |
| only `gb:audio:rate=1.75` | `1.75×` | `1.75` / `1.75` |

`gb:audio:rate` is authoritative; `gbx-tts-rate` is a mirror rewritten on boot. The mirror is
needed because the legacy engine reads only the legacy key — `js/site.js:267`, no fallback; see
also `src/runtime/reader-tts-defaults.js:9`. The canonical controller reads `gb:audio:rate` with
the legacy key as fallback (`js/floating-cluster-controller.js:912, 2122, 2509`) and dual-writes on
every change (`:2340, :2580`).

## 6. Text-to-speech is real

Two `speechSynthesis.speak` calls per start (article, then section title), both `rate: 1.5` from
the rate control, `lang: ru-RU`, `speaking: true`, control exposing «Пауза» and
`aria-pressed="true"`. No double-speaking from a second engine was observed.

## 7. Library backup — two export formats produce valid payloads

Entry: library → «⋯» (`aria-label="Резервные копии и управление"`, 44 px, `aria-expanded`) →
management panel becomes visible.

| Button | File name | Bytes | Opening of payload |
|---|---|---|---|
| «↓ Копия JSON» | `gb-library-backup.json` | 229 | `{"format":"gospod-bog-reader-library","version":3,"exportedAt":"2026-12-25T21:41:25.857Z","data":{"quotes":[],"notes":[],"favorites":[],"tags":{},"reading"…` |
| «↓ Точная копия» | `gb-library-recovery.json` | 317 | `{"format":"gospod-bog-reader-library-recovery","version":1,"exportedAt":"2026-12-25T21:41:27.369Z","raw":{"gb-highlights-v1":null,"gb-reader-notes-v1":null,…` |

Both are created through the ordinary `Blob` + `a[download]` path
(`js/reader-library-v3.js:653-659`), captured by instrumenting `URL.createObjectURL`. Headless
runs emit no Playwright `download` event in either engine, so the payload was read from the blob
rather than from the file system.

## 8. Two tabs — no lost update in the sequential case

Same context, two pages, both on the article.

| Step | Store seen by tab B |
|---|---|
| note created in tab A | `["TAB-A …"]` immediately, without reload |
| tab B reloaded | `["TAB-A …"]` |
| note created in tab B | `["TAB-B …", "TAB-A …"]` — A's note kept |

Sequential writes do not clobber. A genuinely concurrent write (both tabs holding a stale array
and saving within the same tick) was not exercised here.

## 9. Library backup round-trip — export, then import restores the record

Export, through the product path (library → «⋯» → «↓ Копия JSON»): blob named
`gb-library-backup.json`, 1363 bytes for one note, containing that note's text, and the status
toast «Копия для объединения сохранена.»

Import, in a fresh context with an empty library (library → «⋯» → «↑ Восстановить» → the file):
the confirmation reports «В копии 0 цитат, 1 заметок, 0 статей». Pressing «Добавить без замены»
gives «Импорт завершён без замены существующих записей.», creates `gb-reader-notes-v1` and the
note is back (count 1).

**A false alarm of mine, recorded:** my first three import attempts failed with «Импорт не
завершён. Проверьте хранилище и повторите попытку.» and no write. The cause was my own harness —
I had removed `gb-reader-notes-v1` alone, leaving the rest of the library state behind, and the
mutation layer refuses that inconsistent state. Importing into a clean context works, as above.
The product never deletes a single library key on its own, so this is not a user-reachable defect;
the only observation worth keeping is that the error text is generic.

Resolved since revision 3: delete undo works (toast «Запись удалена» + «Отменить»); import over a
partially non-empty library with conflicts is **cancelled atomically** — «Конфликт идентификаторов цитат
или заметок. Импорт отменён без изменения данных.», with the non-conflicting record deliberately *not*
restored, in both engines. Details: `FUNCTIONAL-GAPS.md` §1–§2.

## Limits

- Local candidate build, not the hosted preview; hosted CI at the candidate SHA still has not run.
- One route, one viewport (390 × 844), one locale. Geometry at 320–374 is measured separately in
  `BANDS.md` / `band-matrix.json`.
- Delete undo, conflicting import (atomic cancel) and same-tick two-tab writes are verified in both
  engines — `FUNCTIONAL-GAPS.md`. Backup import into a clean library is verified (section 9).
- Mobile WebKit exposes no mouse wheel in Playwright; progress persistence was exercised with a
  touch tap plus stepped scrolling, which does satisfy the `userInteracted` gate.
- Status unchanged: draft PR, no lease transfer, no merge request, no publication approval.
