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
  const FENCE_MARKER = 'gb-library-authority-revision-v1';
  const revisionValid = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
  let clearGeneration = 0, observedRevision = null, clearedRevision = null;
  try { const marker=localStorage.getItem(FENCE_MARKER); if(revisionValid(marker)) observedRevision=marker; } catch {}
  function onLibraryStorage(event) {
    if (event.storageArea !== localStorage) return;
    if (event.key === FENCE_MARKER) observedRevision = revisionValid(event.newValue)?event.newValue:null;
    if (event.key === null) {
      clearGeneration++;
      clearedRevision=observedRevision;
      observedRevision=null;
    }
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
  // A Web Lock serializes cooperating writers but does not refresh WebKit's
  // renderer-local storage cache. Durable keyed receipts fence the existing
  // localStorage projection. Only requested keys and one pending transaction
  // are read/written; unrelated notes and quotes are not copied on scrolling.
  const AUTHORITY_DB = 'gb-reader-library-authority-v1';
  const META = 'meta';
  const dataKey = key => 'data:'+key;
  const revision = () => Array.from(window.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const projection = (keys=recoveryKeys()) => Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)]));
  const sameRaw = (a,b,keys=Object.keys(a)) => keys.every(key=>a[key]===b[key]);
  const rawSubset = raw => raw && typeof raw==='object' && !Array.isArray(raw) &&
    Object.keys(raw).every(key=>recoveryKeys().includes(key)&&(raw[key]===null||typeof raw[key]==='string'));
  const stable = rev => ({schema:2,revision:rev});
  function validMeta(meta) {
    if (!meta || meta.schema!==2 || !revisionValid(meta.revision)) return false;
    if (!Object.hasOwn(meta,'pending')) return true;
    const p=meta.pending;
    return Boolean(p && revisionValid(p.next) && p.next!==meta.revision &&
      rawSubset(p.before) && rawSubset(p.canonicalBefore) && rawSubset(p.changes) &&
      Object.keys(p.before).length>0 && Object.keys(p.before).length===Object.keys(p.canonicalBefore).length &&
      Object.keys(p.before).every(key=>Object.hasOwn(p.canonicalBefore,key)) &&
      Object.keys(p.changes).length>0 && Object.keys(p.changes).every(key=>
        Object.hasOwn(p.before,key) && typeof p.changes[key]==='string' && p.changes[key]!==p.before[key]));
  }
  function openAuthority() {
    return new Promise((resolve,reject) => {
      if (!window.indexedDB) { reject(new Error('Library authority unavailable')); return; }
      let finished=false;
      const timer=setTimeout(()=>finish(new Error('Library authority open timeout')),3000);
      function finish(error,db) {
        if(finished){db?.close();return;}
        finished=true;clearTimeout(timer);
        if(error)reject(error);else resolve(db);
      }
      let request;
      try{request=window.indexedDB.open(AUTHORITY_DB,1);}
      catch(error){finish(error);return;}
      request.onupgradeneeded=()=>{
        if(!request.result.objectStoreNames.contains('state'))request.result.createObjectStore('state');
      };
      request.onblocked=()=>finish(new Error('Library authority blocked'));
      request.onerror=()=>finish(request.error||new Error('Library authority open failed'));
      request.onsuccess=()=>finish(null,request.result);
    });
  }
  // Await the transaction completion, never just the individual put request.
  function authorityIO(db,reads=[],writes=[]) {
    return new Promise((resolve,reject)=>{
      let tx,timer,requests;
      try {
        tx=db.transaction('state',writes.length?'readwrite':'readonly');
        const store=tx.objectStore('state');
        requests=reads.map(key=>[key,store.get(key)]);
        for(const [key,value] of writes)store.put(value,key);
      } catch(error) {
        try{tx?.abort();}catch{}
        reject(error);return;
      }
      timer=setTimeout(()=>{try{tx.abort();}catch{}},3000);
      tx.oncomplete=()=>{clearTimeout(timer);resolve(Object.fromEntries(requests.map(([key,r])=>[key,r.result])));};
      tx.onabort=()=>{clearTimeout(timer);reject(tx.error||new Error('Library authority transaction failed'));};
    });
  }
  function markRevision(rev) {
    if(localStorage.getItem(FENCE_MARKER)!==rev)localStorage.setItem(FENCE_MARKER,rev);
    if(localStorage.getItem(FENCE_MARKER)!==rev)throw Error('Library marker not persisted');
    observedRevision=rev;
  }
  function publishLibrary(keys) {
    for(const key of keys) {
      try { window.dispatchEvent(new CustomEvent('gb:library-committed',{detail:{key}})); }
      catch { /* notification cannot turn a successful write into a failed save */ }
    }
  }
  async function resetObservedClear(db,meta,generation) {
    // The marker is deliberately separate from user data. A delivered clear
    // must refer to the current durable revision, not an earlier clear event.
    // Unknown epochs fail closed; an explicit exact recovery remains possible.
    if(!clearedRevision || (clearedRevision!==meta.revision && clearedRevision!==meta.pending?.next) ||
       generation!==clearGeneration || localStorage.getItem(FENCE_MARKER)!==null ||
       recoveryKeys().some(key=>localStorage.getItem(key)!==null))return null;
    const next=stable(revision());
    await authorityIO(db,[],[[META,next],...recoveryKeys().map(key=>[dataKey(key),null])]);
    clearedRevision=null;
    return next;
  }
  async function finishPending(db,meta,generation) {
    const pending=meta.pending,keys=Object.keys(pending.before);
    const stored=await authorityIO(db,keys.map(dataKey));
    if(generation!==clearGeneration ||
       keys.some(key=>stored[dataKey(key)]!==pending.canonicalBefore[key]))return null;
    const marker=localStorage.getItem(FENCE_MARKER);
    if(marker!==meta.revision && marker!==pending.next)return null;
    const current=projection(keys);
    const after={...pending.before,...pending.changes};
    if(keys.some(key=>current[key]!==after[key] &&
      (current[key]!==pending.before[key] || (current[key]===null&&pending.before[key]!==null))))return null;
    const staged=keys.filter(key=>current[key]!==after[key]).map(key=>({key,raw:after[key],before:current[key]}));
    if(staged.some(change=>change.raw===null)||generation!==clearGeneration)return null;
    const notifications=[];
    const result=applyStaged(current,staged,{},key=>notifications.push(key));
    if(!result.ok){publishLibrary(notifications);return null;}
    if(generation!==clearGeneration)return null;
    const next=stable(pending.next);
    await authorityIO(db,[],[[META,next],...Object.entries(pending.changes).map(([key,raw])=>[dataKey(key),raw])]);
    // Do not resurrect a cleared marker after an observed clear.
    if(generation!==clearGeneration)return null;
    try{markRevision(next.revision);}catch{/* durable result is already committed */}
    publishLibrary(notifications);
    return next;
  }
  async function loadAuthority(db,keys,generation,requested) {
    let stored=await authorityIO(db,[META,...keys.map(dataKey)]),meta=stored[META],persisted=meta!==undefined;
    if(generation!==clearGeneration)return null;
    if(!persisted) {
      // A marker with missing IDB state means the authority was separately
      // removed. Do not silently adopt potentially stale renderer bytes.
      if(localStorage.getItem(FENCE_MARKER)!==null)return null;
      meta=stable(revision());
    } else {
      if(!validMeta(meta))return null;
      const reset=await resetObservedClear(db,meta,generation);
      if(reset){meta=reset;stored=await authorityIO(db,[META,...keys.map(dataKey)]);}
      else if(meta.pending) {
        meta=await finishPending(db,meta,generation);
        if(!meta)return null;
        stored=await authorityIO(db,[META,...keys.map(dataKey)]);
      }
    }
    if(generation!==clearGeneration)return null;
    const before=projection(keys),canonical={};
    for(const key of keys) {
      const known=stored[dataKey(key)];
      if(known!==undefined&&known!==null&&typeof known!=='string')return null;
      canonical[key]=known===undefined?before[key]:known;
      // Exact recovery may explicitly fill an absent projection from a
      // matching saved authority. It may never replace different present bytes.
      if(canonical[key]!==before[key] &&
        !(requested&&before[key]===null&&requested[key]===canonical[key]))return null;
    }
    return {meta,persisted,before,canonical};
  }
  async function withCanonical(keys,task,requested=null) {
    const generation=clearGeneration,db=await openAuthority();
    try {
      const record=await loadAuthority(db,keys,generation,requested);
      if(!record)return libraryFailure('storage-changed');
      return await task(db,record,generation);
    } finally {db.close();}
  }
  async function commitCanonical(db,record,generation,before,staged,result) {
    const keys=Object.keys(record.before);
    if(generation!==clearGeneration||!sameRaw(record.before,projection(keys)))return libraryFailure('storage-changed');
    if(!staged.length)return applyStaged(before,staged,result);
    const {meta}=record,changes=Object.fromEntries(staged.map(({key,raw})=>[key,raw]));
    const seeds=Object.entries(record.canonical).map(([key,raw])=>[dataKey(key),raw]);
    const pending={next:revision(),before:record.before,canonicalBefore:record.canonical,changes};
    try {
      // Seed the durable epoch before publishing its marker. No user bytes
      // are modified until the complete journal transaction is durable.
      if(!record.persisted)await authorityIO(db,[],[[META,meta],...seeds]);
      if(generation!==clearGeneration||!sameRaw(record.before,projection(keys)))return libraryFailure('storage-changed');
      markRevision(meta.revision);
      await authorityIO(db,[],[[META,{...meta,pending}],...seeds]);
    } catch {return libraryFailure('storage-write');}
    let outcome;
    const notifications=[];
    if(generation!==clearGeneration||!sameRaw(record.before,projection(keys)))outcome=libraryFailure('storage-changed');
    else outcome=applyStaged(before,staged,result,key=>notifications.push(key));
    if(outcome.reason==='partial-write'){publishLibrary(notifications);return outcome;}
    // An observed clear invalidates even a just-written projection. Keep the
    // pending receipt so a later clear-bound reset cannot replay old intent.
    if(generation!==clearGeneration)return libraryFailure('storage-changed');
    try {
      const next=outcome.ok?stable(pending.next):meta;
      await authorityIO(db,[],[[META,next],...(outcome.ok?Object.entries(changes).map(([key,raw])=>[dataKey(key),raw]):[])]);
      if(generation!==clearGeneration)return libraryFailure('storage-changed');
      if(outcome.ok)try{markRevision(next.revision);}catch{/* durable result already committed */}
    } catch {
      publishLibrary(notifications);
      return libraryFailure('partial-write');
    }
    publishLibrary(notifications);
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
    return withLibraryLock(() => withCanonical(keys,async (db,record,generation) => {
      let state, outcome, staged;
      try {
        state = Object.fromEntries(keys.map(key => [key, strictLibraryRead(key,record.before[key])]));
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
  function applyStaged(before, staged, result, notify=key=>publishLibrary([key])) {
    const completed = [];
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
      let authorityRaw,pendingRaw,db;
      try {
        db=await openAuthority();
        const stored=await authorityIO(db,[META,...recoveryKeys().map(dataKey)]);
        const meta=stored[META];
        if(validMeta(meta)) {
          const known=Object.fromEntries(recoveryKeys().map(key=>[key,stored[dataKey(key)]===undefined?raw[key]:stored[dataKey(key)]]));
          if(rawRecoveryShape(known)) {
            if(!sameRaw(known,raw))authorityRaw=known;
            if(meta.pending) {
              const intended={...known,...meta.pending.changes};
              if(!sameRaw(intended,raw)&&!sameRaw(intended,known))pendingRaw=intended;
            }
          }
        }
      } catch {} finally { db?.close(); }
      if(!sameRaw(projection(),raw)) return libraryFailure('storage-changed');
      return {ok:true,raw,...(authorityRaw?{authorityRaw}:{}),...(pendingRaw?{pendingRaw}:{})};
    });
  }
  // Exact recovery is intentionally NOT a merge or a replacement. Only absent
  // keys may be filled; any different existing key refuses the entire operation.
  // Corrupt JSON can be archived, but must not be injected by automatic restore.
  function restoreRaw(raw, shouldContinue=()=>true) {
    if(!rawRecoveryShape(raw))return Promise.resolve(libraryFailure('invalid-recovery'));
    const requested={...raw};
    return withLibraryLock(() => withCanonical(recoveryKeys(),async (db,record,generation)=>{
      if(!shouldContinue())return libraryFailure('cancelled');
      const keys=recoveryKeys(), before=record.before;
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
    },requested));
  }
  window.addEventListener('storage', onLibraryStorage);
  window.GBLibraryStorage = Object.freeze({version:1,mutateLibrary,snapshotRaw,restoreRaw});
})();
