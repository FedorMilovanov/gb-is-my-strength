# Functional gaps closed · delete undo, conflicting import, same-tick two-tab writes

Date: 2026-12-25. Candidate `7f42656f4c0c23a29cab162fa9e02d82f6b40d73` built and served locally;
route `/articles/dzhon-gill-chast-2-uchenyi/`, 390×844; **WebKit 27.2 and Chromium 153**.
Scripts: `acceptance/gaps.mjs`, `acceptance/conflic.mjs`, `acceptance/decide.mjs`;
raw results: `acceptance/gaps-{webkit,chromium}.json`, `conflict-import-{webkit,chromium}.json`,
`import-atomic-{webkit,chromium}.json`.

These three were the last open behavioural items in `FUNCTIONAL.md`. All three now have a result, and one
of them overturns an earlier claim of mine.

## 1. Delete undo — EXISTS and restores the record (earlier claim withdrawn)

`FUNCTIONAL.md` said the «Удалить» action «offered no undo». That was wrong; the toast at that moment was
the export message, and I read the absence of a dialog as the absence of any recovery path. Measured now,
both engines:

| step | WebKit 27.2 | Chromium 153 |
|---|---|---|
| note created | «Удаляемая заметка для проверки отмены» | same |
| «Удалить» | record count 1 → 0 | 1 → 0 |
| toast | «Запись удалена» + a visible **«Отменить»** control | identical |
| toast still present 2.5 s later | yes | yes |
| click «Отменить» | count 0 → **1**, text restored | identical |

So deletion is undoable through the toast, with no confirmation dialog on the way in — a deliberate
two-step pattern, not a missing affordance.

## 2. Conflicting import — cancelled atomically, exactly as the dialog promises

The import confirmation states the contract itself: «Существующие записи сохранятся; одинаковые записи
не добавятся повторно, **при конфликте импорт будет отменён**». Two experiments:

**(a) Single conflicting record.** Local note edited to «ЛОКАЛЬНАЯ ПРАВКА»; the copy holds the same id
with «ВЕРСИЯ В КОПИИ». Pressing «Добавить без замены» → local text kept, no duplicate row, count stays 1,
copy text absent. Both engines.

**(b) Decisive atomicity test.** Copy with two notes: A (will conflict) and B (will be missing locally).
Locally: B deleted, A edited. Copy: A original + B.

| | WebKit 27.2 | Chromium 153 |
|---|---|---|
| before import | `[«ЗАПИСЬ А ПРАВКА»]` | same |
| dialog | «В копии 0 цитат, 2 заметок, 0 статей. …» | same |
| action | «Добавить без замены» | same |
| toast | **«Конфликт идентификаторов цитат или заметок. Импорт отменён без изменения данных.»** | identical |
| after | `[«ЗАПИСЬ А ПРАВКА»]` — B **not** restored | identical |
| verdict | **CANCELLED_AS_DOCUMENTED** | identical |

This is the important half: a naive merge would have restored B and left the conflict silent. The product
refuses the whole import, keeps local data byte-identical, and says why. No partial write, no duplicate id.

## 3. Same-tick two-tab writes — no lost update

Two tabs on the same route in one context; a note prepared in each; then both save clicks dispatched in the
same tick (`Promise.all` over `page.evaluate`):

| | WebKit 27.2 | Chromium 153 |
|---|---|---|
| rows after | 2 | 2 |
| both notes visible in tab A | yes | yes |
| both notes visible in tab B | yes | yes |
| order | «Заметка из вкладки B», «Заметка из вкладки A» | same |

Insertion order follows write completion, and neither write erases the other — the storage layer serialises
concurrent saves rather than doing read-modify-write on a stale snapshot.

## 4. Harness note worth keeping

Setting `textarea.value` from script and dispatching `input` does **not** reach the note editor's state:
the record saved unchanged (`savedAt` untouched). Playwright's `fill()` on `#gb-hl-note-text` does. My first
conflict run therefore compared identical texts and looked like a pass for the wrong reason. Any future
note-editing harness should assert the stored text immediately after saving, not just the row count.

## 5. Status

Behavioural matrix for the candidate is now complete for: notes create/edit/delete/undo, delete restore,
search palette, TTS/speed, ring/progress persistence, export/import (clean and conflicting), two-tab writes.
Not verified elsewhere: hosted CI at the candidate SHA, publication approval, lease transfer. No merge was
performed; PR #2525 stays `draft`.
