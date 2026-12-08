/* Sole cross-tab storage authority for the six Reader Library keys. */
(() => {
  'use strict';
  if (window.GBLibraryStorage?.version === 1) return;
  const NOTES_KEY = 'gb-reader-notes-v1', QUOTES_KEY = 'gb-highlights-v1';
  const LIMIT_NOTES = 500, LIMIT_QUOTES = 200;
  function libraryFailure(reason, current = []) {
    return { ok: false, conflict: reason === 'conflict', reason, current };
  }
  // One cross-tab owner for notes and the quotes they reference. A localStorage
  // lease cannot provide atomic exclusion; unsupported/rejected locks refuse.
  const recoveryKeys=()=>[QUOTES_KEY,NOTES_KEY,'gb-favorites','gb-library-tags-v1','gb-library-reading-v1','gb-library-revisit-v1'];
  let clearGeneration = 0;
  function onLibraryStorage(event) {
    if (event.storageArea === localStorage && event.key === null) clearGeneration++;
  }
  async function withLibraryLock(task) {
    const generation = clearGeneration;
    let timer;
    try {
      const locks = navigator.locks;
      if (!locks || typeof locks.request !== 'function') return libraryFailure('lock-unavailable');
      // Cooperating writers retain their collection key, even when empty.
      // Detect a disappearing collection before a delayed storage event;
      // identical recreation/ABA is not observable without a durable epoch.
      let present;
      try { present = recoveryKeys().filter(key => localStorage.getItem(key) !== null); }
      catch { return libraryFailure('storage-read-or-prepare'); }
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), 3000);
      const result = await locks.request('gb-library:' + NOTES_KEY,
        { mode: 'exclusive', signal: controller.signal }, lock => {
          clearTimeout(timer);
          if (!lock || controller.signal.aborted) return libraryFailure('lock-unavailable');
          if (generation !== clearGeneration) return libraryFailure('storage-changed');
          try {
            if (present.some(key => localStorage.getItem(key) === null)) return libraryFailure('storage-changed');
          } catch { return libraryFailure('storage-read-or-prepare'); }
          return task();
        });
      // A delivered clear after the task but before its acknowledgement must
      // not publish a stale successful receipt or dismiss an unsaved draft.
      return result.ok && generation !== clearGeneration ? libraryFailure('storage-changed') : result;
    } catch {
      return libraryFailure('lock-or-task-failed');
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
  // localStorage can expose a stale renderer-local cache even after a Web Lock
  // is granted. IndexedDB is the durable transaction authority; the existing
  // six localStorage keys remain an exact compatibility projection.
  const AUTHORITY_DB = 'gb-reader-library-authority-v1';
  const projection = () => Object.fromEntries(recoveryKeys().map(key => [key, localStorage.getItem(key)]));
  const sameRaw = (a,b) => recoveryKeys().every(key => a[key] === b[key]);
  function openAuthority() {
    return new Promise((resolve,reject) => {
      if (!window.indexedDB) { reject(new Error('Library authority unavailable')); return; }
      let finished = false;
      const timer = setTimeout(() => finish(new Error('Library authority open timeout')),3000);
      const finish = (error,db) => {
        if (finished) { db?.close(); return; }
        finished = true; clearTimeout(timer);
        if (error) reject(error); else resolve(db);
      };
      let request;
      try { request = window.indexedDB.open(AUTHORITY_DB,1); }
      catch (error) { finish(error); return; }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('state')) request.result.createObjectStore('state');
      };
      request.onblocked = () => finish(new Error('Library authority blocked'));
      request.onerror = () => finish(request.error || new Error('Library authority open failed'));
      request.onsuccess = () => finish(null,request.result);
    });
  }
  function authorityIO(db, value) {
    return new Promise((resolve,reject) => {
      const write = value !== undefined;
      let tx, request, timer;
      try {
        tx = db.transaction('state',write?'readwrite':'readonly');
        request = write ? tx.objectStore('state').put(value,'library') : tx.objectStore('state').get('library');
      } catch (error) { reject(error); return; }
      timer = setTimeout(() => { try { tx.abort(); } catch {} },3000);
      tx.oncomplete = () => { clearTimeout(timer); resolve(write?undefined:request.result); };
      tx.onabort = tx.onerror = () => {
        clearTimeout(timer); reject(tx.error || new Error('Library authority transaction failed'));
      };
    });
  }
  function validAuthority(record) {
    return record?.schema===1 && rawRecoveryShape(record.raw) &&
      (!Object.hasOwn(record,'before') || rawRecoveryShape(record.before));
  }
  const committedAuthority = raw => ({schema:1,raw});
  async function loadAuthority(db,generation) {
    let record = await authorityIO(db);
    if (record === undefined) {
      // One-time migration: preserve every raw byte, including corrupt legacy
      // sections and absent keys. Never normalize or rewrite the projection.
      record = committedAuthority(projection());
      await authorityIO(db,record);
    }
    if (!validAuthority(record) || generation!==clearGeneration) return null;
    if (Object.hasOwn(record,'before')) {
      // A committed intent precedes projection. On interruption, only replay
      // known before/after bytes. Never overwrite unknown external data or
      // recreate a formerly present key that has been externally removed.
      const current = projection();
      if (!recoveryKeys().every(key => current[key]===record.raw[key] ||
          (current[key]===record.before[key] && !(current[key]===null && record.before[key]!==null)))) return null;
      const staged = recoveryKeys().filter(key=>current[key]!==record.raw[key])
        .map(key=>({key,raw:record.raw[key],before:current[key]}));
      // A pending write must never remove data; our public mutations only
      // write JSON strings and exact recovery only fills absent keys.
      if (staged.some(change=>change.raw===null) || generation!==clearGeneration) return null;
      const result = applyStaged(current,staged,{});
      if (!result.ok) return null;
      record = committedAuthority(record.raw);
      await authorityIO(db,record);
    }
    if (generation!==clearGeneration || !sameRaw(projection(),record.raw)) return null;
    return record;
  }
  async function withCanonical(task) {
    const generation = clearGeneration;
    const db = await openAuthority();
    try {
      const record = await loadAuthority(db,generation);
      if (!record) return libraryFailure('storage-changed');
      return await task(db,record,generation);
    } finally { db.close(); }
  }
  async function commitCanonical(db,record,generation,before,staged,result) {
    if (generation!==clearGeneration || !sameRaw(projection(),record.raw)) return libraryFailure('storage-changed');
    if (!staged.length) return applyStaged(before,staged,result);
    const raw = {...record.raw};
    for (const change of staged) raw[change.key]=change.raw;
    // Persist the entire intended transaction before touching the projection.
    // A renderer crash cannot leave a stale old authority that permits a new
    // writer to overwrite an already accepted mutation.
    try { await authorityIO(db,{schema:1,raw,before:record.raw}); }
    catch { return libraryFailure('storage-write'); }
    let outcome;
    if (generation!==clearGeneration || !sameRaw(projection(),record.raw)) outcome=libraryFailure('storage-changed');
    else outcome=applyStaged(before,staged,result);
    if (outcome.reason==='partial-write') return outcome;
    try {
      // A known fully compensated failure restores only the previous authority.
      // An interrupted finalization leaves the durable intent for safe replay.
      await authorityIO(db,committedAuthority(outcome.ok?raw:record.raw));
    } catch { return libraryFailure('partial-write'); }
    return outcome;
  }
  function libraryStoreSpec(key) {
    if (key === QUOTES_KEY) return { array: true, limit: LIMIT_QUOTES };
    if (key === NOTES_KEY) return { array: true, limit: LIMIT_NOTES };
    if (key === 'gb-favorites') return { array: true, limit: 50, envelope: true };
    if (key === 'gb-library-tags-v1') return { array: false, limit: 800 };
    if (key === 'gb-library-reading-v1') return { array: false, limit: 1000 };
    if (key === 'gb-library-revisit-v1') return { array: false, limit: Infinity };
    return null;
  }
  function validLibraryShape(value, spec) {
    return spec.array ? Array.isArray(value) : value !== null && typeof value === 'object' && !Array.isArray(value);
  }
  function strictLibraryRead(key, raw) {
    const spec = libraryStoreSpec(key);
    const value = raw === null ? (spec.array ? [] : {}) : JSON.parse(raw);
    const envelope = spec.envelope && value && !Array.isArray(value) && Array.isArray(value.items) ? value : null;
    const items = envelope ? envelope.items : value;
    if (!validLibraryShape(items,spec)) throw new Error('Invalid library store');
    return { raw, items, spec, encode: next => JSON.stringify(envelope ? { ...envelope, items: next } : next) };
  }
  // Synchronous preparation under one lock. Cross-key writes are not a
  // database transaction: compensate only our own unchanged bytes on failure,
  // and report partial failure rather than claiming data is unchanged.
  function mutateLibrary(keys, prepare) {
    if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length ||
        keys.some(key => !libraryStoreSpec(key))) {
      return Promise.resolve(libraryFailure('invalid-keys'));
    }
    return withLibraryLock(() => withCanonical(async (db,record,generation) => {
      let state, outcome, staged;
      try {
        state = Object.fromEntries(keys.map(key => [key, strictLibraryRead(key,record.raw[key])]));
        // Preparation is synchronous but may mutate the decoded working copy.
        // Capture the pre-prepare count, not a reference to a mutable array/map.
        const count = (value,spec) => spec.array ? value.length : Object.keys(value).length;
        const initialCounts = Object.fromEntries(keys.map(key => [key,count(state[key].items,state[key].spec)]));
        outcome = prepare(Object.fromEntries(keys.map(key => [key, state[key].items])));
        if (!outcome || outcome.reason) return libraryFailure(outcome?.reason || 'conflict', outcome?.current);
        if (!outcome.changes || Object.keys(outcome.changes).some(key => !Object.hasOwn(state,key)))
          return libraryFailure('invalid-mutation');
        staged = [];
        for (const key of keys) {
          if (!Object.hasOwn(outcome.changes, key)) continue;
          const items = outcome.changes[key];
          const { spec, encode } = state[key];
          if (!validLibraryShape(items,spec)) return libraryFailure('invalid-mutation');
          const nextCount = count(items,spec);
          if (nextCount > spec.limit && nextCount > initialCounts[key]) {
            // Report the original snapshot, never the rejected working copy.
            const prior = state[key].raw === null ? (spec.array ? [] : {}) : JSON.parse(state[key].raw);
            return libraryFailure('capacity', spec.envelope && !Array.isArray(prior) ? prior.items : prior);
          }
          const raw = encode(items);
          if (raw !== state[key].raw) staged.push({ key, raw, before: state[key].raw });
        }
      } catch {
        return libraryFailure('storage-read-or-prepare');
      }
      return commitCanonical(db,record,generation,Object.fromEntries(keys.map(key=>[key,state[key].raw])),staged,outcome.result);
    }));
  }
  function applyStaged(before, staged, result) {
    const completed = [];
    const notify = key => {
      try { window.dispatchEvent(new CustomEvent('gb:library-committed', { detail: { key } })); }
      catch { /* notification cannot turn a successful write into a failed save */ }
    };
    try {
      for (const key of Object.keys(before)) {
        if (localStorage.getItem(key) !== before[key]) return libraryFailure('storage-changed');
      }
      for (const change of staged) {
        if (localStorage.getItem(change.key) !== change.before) throw new Error('Library changed');
        localStorage.setItem(change.key, change.raw);
        completed.push(change);
        if (localStorage.getItem(change.key) !== change.raw)
          throw new Error('Library bytes changed during write');
      }
      // Detect a non-cooperating writer that changed an earlier write or
      // a read-only dependency while later keys were being committed.
      const expected = new Map(staged.map(change => [change.key, change.raw]));
      for (const key of Object.keys(before)) {
        if (localStorage.getItem(key) !== (expected.has(key) ? expected.get(key) : before[key]))
          throw new Error('Library changed before commit verification');
      }
    } catch {
      let partial = false;
      for (const change of completed.reverse()) {
        try {
          if (localStorage.getItem(change.key) !== change.raw) { partial = true; continue; }
          if (change.before === null) localStorage.removeItem(change.key);
          else localStorage.setItem(change.key, change.before);
          if (localStorage.getItem(change.key) !== change.before) partial = true;
        } catch { partial = true; }
      }
      if (partial) for (const change of completed) notify(change.key);
      return libraryFailure(partial ? 'partial-write' : 'storage-write');
    }
    for (const change of completed) notify(change.key);
    return { ok: true, conflict: false, ...result };

  }
  function rawRecoveryShape(raw) {
    const keys=recoveryKeys();
    return raw!==null&&typeof raw==='object'&&!Array.isArray(raw)&&
      Object.keys(raw).length===keys.length&&keys.every(key=>Object.hasOwn(raw,key)&&
        (raw[key]===null||typeof raw[key]==='string'));
  }
  // Archival export can preserve even unparseable legacy data. No normalization.
  function snapshotRaw() {
    return withLibraryLock(async ()=>{
      const raw=projection();
      // Raw archival export remains available even if the authority is blocked
      // or the compatibility projection is corrupt. Preserve both distinct
      // byte sets for recovery rather than silently choose or overwrite one.
      let authorityRaw,db;
      try {
        db=await openAuthority();
        const record=await authorityIO(db);
        if(validAuthority(record)&&!sameRaw(record.raw,raw))authorityRaw=record.raw;
      } catch {} finally { db?.close(); }
      if(!sameRaw(projection(),raw)) return libraryFailure('storage-changed');
      return {ok:true,raw,...(authorityRaw?{authorityRaw}:{})};
    });
  }
  // Exact recovery is intentionally NOT a merge or a replacement. Only absent
  // keys may be filled; any different existing key refuses the entire operation.
  // Corrupt JSON can be archived, but must not be injected by automatic restore.
  function restoreRaw(raw, shouldContinue=()=>true) {
    if(!rawRecoveryShape(raw))return Promise.resolve(libraryFailure('invalid-recovery'));
    const requested={...raw};
    return withLibraryLock(() => withCanonical(async (db,record,generation)=>{
      if(!shouldContinue())return libraryFailure('cancelled');
      const keys=recoveryKeys(), before=record.raw;
      const staged=[];
      for(const key of keys) {
        const value=requested[key],current=before[key];
        if(current!==null&&current!==value)return libraryFailure('conflict');
        if(value===null||value===current)continue;
        let parsed;
        try{parsed=JSON.parse(value);}catch{return libraryFailure('invalid-recovery');}
        const spec=libraryStoreSpec(key);
        const items=spec.envelope&&parsed&&!Array.isArray(parsed)&&Array.isArray(parsed.items)?parsed.items:parsed;
        if(!validLibraryShape(items,spec))return libraryFailure('invalid-recovery');
        staged.push({key,raw:value,before:current});
      }
      return commitCanonical(db,record,generation,before,staged,{restored:staged.length});
    }));
  }
  window.addEventListener('storage', onLibraryStorage);
  window.GBLibraryStorage = Object.freeze({version:1,mutateLibrary,snapshotRaw,restoreRaw});
})();
