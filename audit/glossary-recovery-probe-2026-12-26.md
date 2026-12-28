# Glossary load failure — what actually happens, and what #2598 does and does not prove

Measured on `origin/main = b52713ce7`, production-like build on
`http://127.0.0.1:8911`, WebKit, route `/articles/dzhon-gill-chast-2-uchenyi/`.

## The code path on main

```
function load(){
  if (R.dict && R.policy && R.aliasToCanonical && R.regex) return Promise.resolve(R);
  if (R.promise) return R.promise;                       // cached forever
  R.promise = Promise.all([fetch('/data/glossary.json')…, fetch('/data/glossary-policy.json')…]);
  …
}
```

If either fetch fails, `R.promise` stays a **rejected** promise and every later
`load()` hands back that same rejection. #2598 adds `R.promise = null` on
rejection and on empty/array payloads, so a later call refetches.

## A/B on the real page

Both runs use the same probe: abort the first `glossary*.json` request, hover a
term, then let the network through and hover again.

| Build | First glossary request | Terms hydrated | Tooltips after the failure | Tooltips after the network is healthy |
|---|---|---|---|---|
| main (`b52713ce7`) | aborted | **1** `.gterm` | 1 (empty/raw) | **1** — no recovery |
| #2598 `js/glossary.js` | aborted | **1** `.gterm` | 1 (empty/raw) | **1** — no recovery |
| main, no failure | allowed | **37** `.gterm` | 37 real tooltips | 37 |

So the poisoning exists in the code, and the fix removes it — **but my probe does
not demonstrate an observable difference**, because in this flow nothing calls
`load()` again after the initial hydration attempt. The page does not retry on
hover, on scroll, or on a later term. Both builds behave identically to the user
in this scenario.

That is the honest result: the fix is correct-by-construction hardening (a
rejected promise is no longer cached), not a user-visible recovery I was able to
reproduce. Merging it is still reasonable — it can only remove a failure mode —
but the justification is "the cached promise can no longer stay rejected", not
"the page now recovers", and I should not claim the latter.

## A scare that turned out to be my own measurement error

In the failing runs the tooltip text read `⟦определение: Pactum salutis — «завет
искупления»…`, which looked like raw markup leaking to users. It is not:
the built page wraps the marker in

```html
<span hidden aria-hidden="true" data-pagefind-ignore data-reader-linear-boundary="start"> ⟦определение: </span>
```

a linearisation boundary for the Reader's linear projection. It is `hidden` and
`aria-hidden`, so it is invisible to users and to assistive technology;
`textContent` includes it, which is why my probe saw it. Not a defect, and the
15 built pages containing `⟦` are fine.

## Reproduction

```
node /tmp/audition/gloss.mjs /articles/dzhon-gill-chast-2-uchenyi/
# swap dist/js/glossary.js for the #2598 version and rerun to get the A/B row
```
