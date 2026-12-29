#!/usr/bin/env node
'use strict';

// Isolated synthetic-data fault-injection lab for the current Reader Library
// persistence authority. This does not use a real user profile or mutate site
// runtime code. Run with the repository's pinned Playwright and Chromium.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const KEYS = {
  quotes: 'gb-highlights-v1', notes: 'gb-reader-notes-v1', favorites: 'gb-favorites',
  tags: 'gb-library-tags-v1', reading: 'gb-library-reading-v1', revisit: 'gb-library-revisit-v1',
};
const ALL_KEYS = Object.values(KEYS);
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>GB synthetic persistence lab</title></head><body>
<script>window.SITE_CONFIG={version:'synthetic-persistence-lab',site:{id:'gb'},page:{title:'Synthetic fixture'}};</script>
<script src="/js/reader-library-storage.js"></script>
<script>window.GBHighlights={mutateLibrary:(...args)=>GBLibraryStorage.mutateLibrary(...args),highlightKey:x=>String(x.url||'')+'\\n'+String(x.text||'').normalize('NFC').toLocaleLowerCase('ru-RU')};</script>
</body></html>`;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname.startsWith('/js/')) {
    const file = path.resolve(ROOT, url.pathname.slice(1));
    if (!file.startsWith(path.join(ROOT, 'js') + path.sep) || !fs.existsSync(file)) {
      res.writeHead(404).end('not found'); return;
    }
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    res.end(fs.readFileSync(file)); return;
  }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(html);
});

const json = value => JSON.stringify(value);
const note = (id, text = `Заметка ${id}`) => ({ id, text, url: '/articles/synthetic/', savedAt: 1700000000000 });
const quote = (id, text = `Цитата ${id}`) => ({ id, text, url: '/articles/synthetic/', savedAt: 1700000000000 });
const backup = (data = {}) => ({
  format: 'gospod-bog-reader-library', version: 3,
  data: { quotes: [], notes: [], favorites: [], tags: {}, reading: {}, revisit: {}, ...data },
});

(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  let passed = 0;
  const results = [];

  async function context(seed = {}) {
    const ctx = await browser.newContext();
    await ctx.addInitScript(({ seed, keys }) => {
      if (localStorage.getItem('__gbs_lab_seeded') === '1') return;
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
      for (const key of keys) if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, key === 'gb-library-tags-v1' || key === 'gb-library-reading-v1' || key === 'gb-library-revisit-v1' ? '{}' : '[]');
      }
      localStorage.setItem('__gbs_lab_seeded', '1');
    }, { seed, keys: ALL_KEYS });
    return ctx;
  }
  async function page(ctx) {
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    await p.goto(base + '/', { waitUntil: 'load' });
    await p.waitForFunction(() => !!window.GBLibraryStorage && !!window.GBHighlights);
    return p;
  }
  async function run(name, fn) {
    let ctx;
    try { ctx = await context(); await fn(ctx); passed++; results.push({ name, result: 'PASS' }); console.log('PASS', name); }
    catch (error) { failures.push({ name, error: error.message }); results.push({ name, result: 'FAIL', error: error.message }); console.error('FAIL', name, error.stack || error); }
    finally { await ctx?.close(); }
  }
  const raw = (p, key) => p.evaluate(key => localStorage.getItem(key), key);
  const rows = (p, key) => p.evaluate(key => JSON.parse(localStorage.getItem(key) || (key.endsWith('v1') && !key.includes('reading') && !key.includes('tags') && !key.includes('revisit') ? '[]' : '{}')), key);
  const append = (p, key, record) => p.evaluate(({ key, record }) => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], record] } })), { key, record });
  const openApi = p => p.evaluate(async () => {
    const api = await import('/js/reader-library-v3.js?v=1ab03704');
    return Object.keys(api);
  });
  const doImport = (p, payload) => p.evaluate(async payload => {
    const api = await import('/js/reader-library-v3.js?v=1ab03704');
    return api.atomicImport(api.validateBackup(payload));
  }, payload);

  // 1. Two real tabs concurrently append to the same collection; Web Locks
  // must serialize preparation so neither independent intent is lost.
  await run('two-tab concurrent append', async ctx => {
    const a = await page(ctx), b = await page(ctx);
    const results = await Promise.all([append(a, KEYS.quotes, quote('tab-a')), append(b, KEYS.quotes, quote('tab-b'))]);
    assert(results.every(x => x.ok), json(results));
    await b.waitForFunction(key => JSON.parse(localStorage.getItem(key) || '[]').length === 2, KEYS.quotes);
    assert.deepEqual((await rows(a, KEYS.quotes)).map(x => x.id).sort(), ['tab-a', 'tab-b']);
  });

  // 2. One tab deletes while another tries to apply an edit based on its stale
  // object snapshot. The editor must report conflict, never resurrect it.
  await run('stale edit versus delete', async ctx => {
    const a = await page(ctx);
    await a.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEYS.notes, value: json([note('same', 'Исходный текст')]) });
    const b = await page(ctx);
    const captured = await b.evaluate(key => JSON.parse(localStorage.getItem(key))[0], KEYS.notes);
    const deleted = await a.evaluate(({ key, id }) => GBLibraryStorage.mutateLibrary([key], stores => ({
      changes: { [key]: stores[key].filter(x => x.id !== id) },
    })), { key: KEYS.notes, id: 'same' });
    assert.equal(deleted.ok, true);
    const edited = await b.evaluate(({ key, captured }) => GBLibraryStorage.mutateLibrary([key], stores => {
      const current = stores[key].find(x => x.id === captured.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(captured)) return { reason: 'conflict' };
      return { changes: { [key]: stores[key].map(x => x.id === captured.id ? { ...x, text: 'Новая версия' } : x) } };
    }), { key: KEYS.notes, captured });
    assert.equal(edited.ok, false); assert.equal(edited.reason, 'conflict');
    assert.deepEqual(await rows(a, KEYS.notes), []);
  });

  // 3. Concurrent genuine imports through the production validator/importer.
  await run('two-tab concurrent import merge', async ctx => {
    const a = await page(ctx), b = await page(ctx);
    const [aKeys, bKeys] = await Promise.all([openApi(a), openApi(b)]);
    assert(aKeys.includes('atomicImport') && bKeys.includes('validateBackup'));
    const [ra, rb] = await Promise.all([
      doImport(a, backup({ quotes: [quote('import-a')], notes: [note('note-a')] })),
      doImport(b, backup({ quotes: [quote('import-b')], notes: [note('note-b')] })),
    ]);
    assert(ra.quotes.length >= 1 && rb.quotes.length >= 1);
    assert.deepEqual((await rows(a, KEYS.quotes)).map(x => x.id).sort(), ['import-a', 'import-b']);
    assert.deepEqual((await rows(a, KEYS.notes)).map(x => x.id).sort(), ['note-a', 'note-b']);
  });

  // 4. Malformed JSON is retained byte-for-byte and ordinary mutations fail closed.
  await run('malformed JSON preserved, mutation refused', async ctx => {
    const p = await page(ctx);
    await p.evaluate(key => localStorage.setItem(key, '[{"id":'), KEYS.quotes);
    const before = await raw(p, KEYS.quotes);
    const result = await append(p, KEYS.quotes, quote('must-not-write'));
    assert.equal(result.ok, false); assert.equal(result.reason, 'storage-read-or-prepare');
    assert.equal(await raw(p, KEYS.quotes), before);
    const snapshot = await p.evaluate(() => GBLibraryStorage.snapshotRaw());
    assert.equal(snapshot.ok, true); assert.equal(snapshot.raw[KEYS.quotes], before);
  });

  // 5. Valid JSON with the wrong top-level shape is not silently normalized.
  await run('partial/wrong-shape collection preserved', async ctx => {
    const p = await page(ctx);
    await p.evaluate(key => localStorage.setItem(key, JSON.stringify({ partial: true })), KEYS.notes);
    const before = await raw(p, KEYS.notes);
    const result = await append(p, KEYS.notes, note('not-written'));
    assert.equal(result.ok, false); assert.equal(await raw(p, KEYS.notes), before);
  });

  // 6. Quota exhaustion after the first projection write must roll back only
  // the write owned by this transaction and expose an honest failure.
  await run('quota exhaustion rolls back multi-key transaction', async ctx => {
    const p = await page(ctx);
    const seed = await p.evaluate(keys => GBLibraryStorage.mutateLibrary(keys, stores => ({
      changes: { [keys[0]]: [ { id: 'base-q', text: 'база' } ], [keys[1]]: [ { id: 'base-n', text: 'база' } ] },
    })), [KEYS.quotes, KEYS.notes]);
    assert.equal(seed.ok, true);
    const before = await Promise.all([raw(p, KEYS.quotes), raw(p, KEYS.notes)]);
    await p.evaluate(noteKey => {
      const original = Storage.prototype.setItem; let failed = false;
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage && key === noteKey && !failed && String(value).includes('added-n')) {
          failed = true; throw new DOMException('synthetic quota exceeded', 'QuotaExceededError');
        }
        return original.call(this, key, value);
      };
    }, KEYS.notes);
    const result = await p.evaluate(keys => GBLibraryStorage.mutateLibrary(keys, stores => ({
      changes: { [keys[0]]: [...stores[keys[0]], { id: 'added-q', text: 'q' }], [keys[1]]: [...stores[keys[1]], { id: 'added-n', text: 'n' }] },
    })), [KEYS.quotes, KEYS.notes]);
    assert.equal(result.ok, false); assert.equal(result.reason, 'storage-write');
    assert.deepEqual(await Promise.all([raw(p, KEYS.quotes), raw(p, KEYS.notes)]), before);
  });

  // 7. If one projection write and its compensation both fail, the result
  // must say partial-write, export must expose authority/pending variants, and
  // the next authorized mutation must finish the journal without data loss.
  await run('partial write is reported, exported, and recovered', async ctx => {
    const p = await page(ctx);
    const seed = await p.evaluate(keys => GBLibraryStorage.mutateLibrary(keys, () => ({
      changes: { [keys[0]]: [{ id: 'base-q', text: 'база' }], [keys[1]]: [{ id: 'base-n', text: 'база' }] },
    })), [KEYS.quotes, KEYS.notes]);
    assert.equal(seed.ok, true);
    const beforeQuote = await raw(p, KEYS.quotes);
    await p.evaluate(({ noteKey, quoteKey, beforeQuote }) => {
      const original = Storage.prototype.setItem; let noteFailed = false, rollbackFailed = false;
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage && key === noteKey && !noteFailed && String(value).includes('added-n')) {
          noteFailed = true; throw new DOMException('synthetic quota failure', 'QuotaExceededError');
        }
        if (this === localStorage && key === quoteKey && value === beforeQuote && !rollbackFailed) {
          rollbackFailed = true; throw new DOMException('synthetic rollback failure', 'QuotaExceededError');
        }
        return original.call(this, key, value);
      };
      window.restoreStorageWriter = () => { Storage.prototype.setItem = original; };
    }, { noteKey: KEYS.notes, quoteKey: KEYS.quotes, beforeQuote });
    const failed = await p.evaluate(keys => GBLibraryStorage.mutateLibrary(keys, stores => ({
      changes: { [keys[0]]: [...stores[keys[0]], { id: 'added-q', text: 'q' }], [keys[1]]: [...stores[keys[1]], { id: 'added-n', text: 'n' }] },
    })), [KEYS.quotes, KEYS.notes]);
    assert.equal(failed.ok, false); assert.equal(failed.reason, 'partial-write');
    await p.evaluate(() => window.restoreStorageWriter());
    const archive = await p.evaluate(() => GBLibraryStorage.snapshotRaw());
    assert.equal(archive.ok, true); assert(archive.authorityRaw); assert(archive.pendingRaw);
    const resumed = await append(p, KEYS.notes, note('retry-note'));
    assert.equal(resumed.ok, true, json(resumed));
    assert.deepEqual((await rows(p, KEYS.quotes)).map(x => x.id), ['base-q', 'added-q']);
    assert.deepEqual((await rows(p, KEYS.notes)).map(x => x.id), ['base-n', 'added-n', 'retry-note']);
  });

  // 8. localStorage reads denied: no fallback writer may overwrite data.
  await run('localStorage read unavailable fails closed', async ctx => {
    const p = await page(ctx); const before = await raw(p, KEYS.quotes);
    const outcome = await p.evaluate(async key => {
      const original = Storage.prototype.getItem; let writes = 0;
      Storage.prototype.getItem = function (k) { if (this === localStorage) throw new DOMException('blocked', 'SecurityError'); return original.call(this, k); };
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (...args) { writes++; return set.apply(this, args); };
      try { const result = await GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'x', text: 'x' }] } })); return { result, writes }; }
      finally { Storage.prototype.getItem = original; Storage.prototype.setItem = set; }
    }, KEYS.quotes);
    assert.equal(outcome.result.ok, false); assert.equal(outcome.writes, 0); assert.equal(await raw(p, KEYS.quotes), before);
  });

  // 8. setItem throws on all attempted writes; user bytes remain unchanged.
  await run('localStorage write unavailable fails closed', async ctx => {
    const p = await page(ctx); const before = await raw(p, KEYS.quotes);
    const result = await p.evaluate(async key => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (this === localStorage) throw new DOMException('blocked', 'SecurityError'); return original.call(this, k, v); };
      try { return await GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'x', text: 'x' }] } })); }
      finally { Storage.prototype.setItem = original; }
    }, KEYS.quotes);
    assert.equal(result.ok, false); assert.equal(await raw(p, KEYS.quotes), before);
  });

  // 9. IndexedDB unavailable: compatibility projection must not become an
  // uncoordinated write target.
  await run('durable authority unavailable fails closed', async ctx => {
    const p = await page(ctx); const before = await raw(p, KEYS.quotes);
    const result = await p.evaluate(async key => {
      const prototype = IDBFactory.prototype, original = prototype.open;
      prototype.open = function () { throw new DOMException('synthetic authority denial', 'SecurityError'); };
      try { return await GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'x', text: 'x' }] } })); }
      finally { prototype.open = original; }
    }, KEYS.quotes);
    assert.equal(result.ok, false); assert.equal(await raw(p, KEYS.quotes), before);
  });

  // 10. A reload while waiting behind another tab's lock must discard the
  // queued intent rather than replay it unexpectedly after reload.
  await run('reload while lock queued discards intent', async ctx => {
    const a = await page(ctx), b = await page(ctx), lock = 'gb-library:' + KEYS.notes;
    await b.evaluate(lock => { window.hold = navigator.locks.request(lock, () => new Promise(resolve => { window.release = resolve; window.held = true; })); }, lock);
    await b.waitForFunction(() => window.held === true);
    const queued = a.evaluate(key => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'reloaded-intent', text: 'must vanish' }] } })), KEYS.notes).catch(() => null);
    await b.waitForFunction(async lock => (await navigator.locks.query()).pending.some(x => x.name === lock), lock);
    await a.reload(); await queued;
    await b.evaluate(() => window.release());
    const retry = await a.evaluate(key => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'after-reload', text: 'fresh' }] } })), KEYS.notes);
    assert.equal(retry.ok, true);
    assert.deepEqual((await rows(a, KEYS.notes)).map(x => x.id), ['after-reload']);
  });

  // 11. Closing a tab while its write is queued may race cancellation. Either
  // outcome is valid, but storage must contain zero or one whole intent, never
  // partial bytes or a duplicate after a later explicit retry.
  await run('closed tab while lock queued settles atomically', async ctx => {
    const a = await page(ctx), b = await page(ctx), lock = 'gb-library:' + KEYS.quotes;
    await b.evaluate(lock => { window.hold = navigator.locks.request(lock, () => new Promise(resolve => { window.release = resolve; window.held = true; })); }, lock);
    await b.waitForFunction(() => window.held === true);
    const queued = a.evaluate(key => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'closed-intent', text: 'must vanish' }] } })), KEYS.quotes).catch(() => null);
    await b.waitForFunction(async lock => (await navigator.locks.query()).pending.some(x => x.name === lock), lock);
    await a.close(); await queued; await b.evaluate(() => window.release());
    const c = await page(ctx);
    const settled = await rows(c, KEYS.quotes);
    assert(settled.length === 0 || (settled.length === 1 && settled[0].id === 'closed-intent'), json(settled));
    const retry = await append(c, KEYS.quotes, quote('fresh-after-close'));
    assert.equal(retry.ok, true);
    const finalRows = await rows(c, KEYS.quotes);
    assert.equal(finalRows.filter(x => x.id === 'closed-intent').length, settled.length);
    assert.equal(finalRows.filter(x => x.id === 'fresh-after-close').length, 1);
  });

  // 12. Pre-existing legacy record shapes survive unrelated writes untouched.
  await run('legacy records preserved during unrelated mutation', async ctx => {
    const legacy = [{ id: 'legacy-1', text: 'до перехода', articleTitle: 'Старая схема', color: 'yellow' }];
    const p = await page(ctx);
    await p.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEYS.quotes, value: json(legacy) });
    const before = await raw(p, KEYS.quotes);
    const result = await append(p, KEYS.notes, note('new-note'));
    assert.equal(result.ok, true); assert.equal(await raw(p, KEYS.quotes), before);
    assert.deepEqual(await rows(p, KEYS.quotes), legacy);
  });

  // 13. Unknown backup versions are rejected by the product validator.
  await run('unknown import version rejected without writes', async ctx => {
    const p = await page(ctx), before = await raw(p, KEYS.quotes);
    const outcome = await p.evaluate(async payload => {
      const api = await import('/js/reader-library-v3.js?v=1ab03704');
      try { api.validateBackup(payload); return 'accepted'; } catch (error) { return error.message; }
    }, { ...backup(), version: 999 });
    assert.notEqual(outcome, 'accepted'); assert.equal(await raw(p, KEYS.quotes), before);
  });

  // 14. Re-importing the same valid backup is idempotent.
  await run('repeated import is idempotent', async ctx => {
    const p = await page(ctx), payload = backup({ quotes: [quote('repeat')], notes: [note('repeat-note')] });
    await doImport(p, payload); await doImport(p, payload);
    assert.equal((await rows(p, KEYS.quotes)).length, 1); assert.equal((await rows(p, KEYS.notes)).length, 1);
  });

  // 15. Same identifier with different content must reject, not overwrite.
  await run('identifier conflict rejects import', async ctx => {
    const p = await page(ctx);
    await doImport(p, backup({ quotes: [quote('collision', 'Исходный текст')] }));
    const before = await raw(p, KEYS.quotes);
    await assert.rejects(doImport(p, backup({ quotes: [quote('collision', 'Подмена текста')] })));
    assert.equal(await raw(p, KEYS.quotes), before);
  });

  // 16. Pending durable journal models a tab/process death between journal
  // commit and localStorage projection completion. The next real mutation
  // must finish the exact intent, then proceed.
  await run('pending journal recovers after interrupted projection', async ctx => {
    const p = await page(ctx);
    const seeded = await p.evaluate(keys => GBLibraryStorage.mutateLibrary(keys, stores => ({
      changes: { [keys[0]]: [{ id: 'journal-base', text: 'база' }] },
    })), ALL_KEYS);
    assert.equal(seeded.ok, true);
    const state = await p.evaluate(async ({ keys, quoteKey }) => {
      const req = indexedDB.open('gb-reader-library-authority-v1', 1);
      const db = await new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const tx = db.transaction('state', 'readonly'), store = tx.objectStore('state');
      const get = key => new Promise((resolve, reject) => { const r = store.get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
      const meta = await get('meta');
      const before = Object.fromEntries(await Promise.all(keys.map(async key => [key, localStorage.getItem(key)])));
      const canonicalBefore = Object.fromEntries(await Promise.all(keys.map(async key => [key, await get('data:' + key)])));
      db.close();
      return { meta, before, canonicalBefore, next: 'a'.repeat(32), quoteKey };
    }, { keys: ALL_KEYS, quoteKey: KEYS.quotes });
    const after = json([...JSON.parse(state.before[KEYS.quotes]), quote('journal-after')]);
    const pending = { next: state.next, before: state.before, canonicalBefore: state.canonicalBefore, changes: { [KEYS.quotes]: after } };
    await p.evaluate(({ meta, pending }) => new Promise((resolve, reject) => {
      const req = indexedDB.open('gb-reader-library-authority-v1', 1);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => { const db = req.result, tx = db.transaction('state', 'readwrite'); tx.objectStore('state').put({ ...meta, pending }, 'meta'); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error); };
    }), { meta: state.meta, pending });
    const recovered = await p.evaluate(key => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: [...stores[key], { id: 'after-recovery', text: 'после восстановления' }] } })), KEYS.quotes);
    assert.equal(recovered.ok, true, json(recovered));
    assert.deepEqual((await rows(p, KEYS.quotes)).map(x => x.id), ['journal-base', 'journal-after', 'after-recovery']);
  });

  // 17. Export from one isolated browser context and import into another.
  await run('export and re-import round trip', async ctx => {
    const source = await page(ctx), payload = backup({ quotes: [quote('round-q', 'Ёлка, вера и unicode Ω')], notes: [note('round-n', 'Длинная заметка ✨')], favorites: [{ path: '/articles/synthetic/', title: 'Синтетическая статья', addedAt: 1700000000000 }], reading: { '/articles/synthetic/': { state: 'reading', title: 'Синтетика', anchor: 'абзац', ratio: 0.4, updatedAt: 1700000000000 } } });
    await doImport(source, payload);
    const exported = await source.evaluate(async () => {
      const api = await import('/js/reader-library-v3.js?v=1ab03704');
      return { format: 'gospod-bog-reader-library', version: 3, data: await api.serializeCurrent() };
    });
    const target = await page(ctx); // same origin/context, so use a fresh independent context below
    await target.close();
    const other = await context();
    try {
      const targetPage = await page(other); await doImport(targetPage, exported);
      assert.deepEqual((await rows(targetPage, KEYS.quotes)).map(x => x.text), ['Ёлка, вера и unicode Ω']);
      assert.deepEqual((await rows(targetPage, KEYS.notes)).map(x => x.text), ['Длинная заметка ✨']);
      assert.equal((await rows(targetPage, KEYS.reading))['/articles/synthetic'].ratio, 0.4);
    } finally { await other.close(); }
  });

  // 18. Maximum-length Unicode note survives exact storage round trip.
  await run('long Cyrillic and Unicode note survives', async ctx => {
    const p = await page(ctx), text = ('Ёжик 🕊️ — заметка на русском; Ω漢字. ').repeat(400);
    assert(text.length > 12000 && text.length < 16000);
    const result = await append(p, KEYS.notes, note('long-note', text));
    assert.equal(result.ok, true);
    assert.equal((await rows(p, KEYS.notes))[0].text, text);
  });

  // 19. A full bounded quote collection refuses one more record without
  // losing or truncating any existing entries.
  await run('large library capacity refusal preserves all rows', async ctx => {
    const p = await page(ctx), large = Array.from({ length: 200 }, (_, i) => quote('q-' + i, `Цитата ${i}`));
    await p.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEYS.quotes, value: json(large) });
    const result = await append(p, KEYS.quotes, quote('q-overflow'));
    assert.equal(result.ok, false); assert.equal(result.reason, 'capacity');
    const actual = await rows(p, KEYS.quotes); assert.equal(actual.length, 200); assert.equal(actual[0].id, 'q-0'); assert.equal(actual[199].id, 'q-199');
  });

  // 20. Independent library sections changed at once must both survive.
  await run('cross-section parallel changes survive', async ctx => {
    const a = await page(ctx), b = await page(ctx);
    const [one, two] = await Promise.all([
      a.evaluate(key => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: { ...stores[key], 'quote:α': ['тег','Ё'] } } })), KEYS.tags),
      b.evaluate(key => GBLibraryStorage.mutateLibrary([key], stores => ({ changes: { [key]: { ...stores[key], '/articles/β/': { state: 'reading', title: 'β', ratio: 0.75 } } } })), KEYS.reading),
    ]);
    assert(one.ok && two.ok, json([one, two]));
    const finalTags = await rows(a, KEYS.tags), finalReading = await rows(b, KEYS.reading);
    assert.deepEqual(finalTags['quote:α'], ['тег', 'Ё']); assert.equal(finalReading['/articles/β/'].ratio, 0.75);
  });

  // 21. Exact recovery refuses to replace any nonempty divergent section.
  await run('recovery conflict never replaces present bytes', async ctx => {
    const p = await page(ctx); await append(p, KEYS.quotes, quote('keep'));
    const snapshot = await p.evaluate(() => GBLibraryStorage.snapshotRaw()); assert.equal(snapshot.ok, true);
    const different = { ...snapshot.raw, [KEYS.quotes]: json([quote('replacement')]) };
    const result = await p.evaluate(raw => GBLibraryStorage.restoreRaw(raw), different);
    assert.equal(result.ok, false); assert.equal(result.reason, 'conflict');
    assert.equal((await rows(p, KEYS.quotes))[0].id, 'keep');
  });

  // 22. Unknown storage sections are not accepted as writable library keys.
  await run('unknown storage key rejected', async ctx => {
    const p = await page(ctx), before = await raw(p, KEYS.quotes);
    const result = await p.evaluate(() => GBLibraryStorage.mutateLibrary(['gb-unowned-key'], () => ({ changes: { 'gb-unowned-key': 'x' } })));
    assert.equal(result.ok, false); assert.equal(result.reason, 'invalid-keys'); assert.equal(await raw(p, KEYS.quotes), before);
  });

  console.log(JSON.stringify({ head: process.env.GB_TEST_HEAD || 'working-tree', browser: 'Chromium', passed, total: results.length, failures, cases: results }, null, 2));
  await browser.close(); server.close();
  if (failures.length) process.exitCode = 1;
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
