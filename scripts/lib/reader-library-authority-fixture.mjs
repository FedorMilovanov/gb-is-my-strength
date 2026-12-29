// Deterministic test-only IndexedDB adapter. Requests execute as one atomic
// transaction and expose results only on completion. Native browser tests
// exercise the real IndexedDB implementation separately.
import assert from 'node:assert/strict';
export const FENCE_MARKER='gb-library-authority-revision-v1';
export function authorityFixture(){
 const values=new Map();let writes=0,failAt=0;
 const copy=x=>x===undefined?undefined:structuredClone(x);
 const db={
  close(){},
  transaction(store,mode){
   assert.equal(store,'state');
   const tx={},ops=[];let scheduled=false,aborted=false;
   const operation=(write,key,next)=>{
    const request={};
    if(write)assert.equal(mode,'readwrite');
    ops.push({write,key,next:copy(next),request});
    if(!scheduled){
     scheduled=true;
     queueMicrotask(()=>{
      if(aborted)return;
      if(mode==='readwrite'&&++writes===failAt){
       tx.error=Error('fixture authority transaction failed');tx.onabort?.();return;
      }
      const staged=new Map(values);
      for(const op of ops){
       if(op.write)staged.set(op.key,op.next);
       else op.request.result=copy(staged.get(op.key));
      }
      if(mode==='readwrite'){values.clear();for(const [key,value] of staged)values.set(key,value);}
      tx.oncomplete?.();
     });
    }
    return request;
   };
   tx.objectStore=()=>({get:key=>operation(false,key),put:(next,key)=>operation(true,key,next)});
   tx.abort=()=>{if(!aborted){aborted=true;tx.onabort?.();}};
   return tx;
  }
 };
 const indexedDB={open:()=>{const req={};queueMicrotask(()=>{req.result=db;req.onsuccess?.();});return req;}};
 return {indexedDB,get:key=>copy(values.get(key)),set:(key,value)=>values.set(key,copy(value)),
  get writes(){return writes},failAt:n=>{failAt=n;}};
}
