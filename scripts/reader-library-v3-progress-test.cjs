#!/usr/bin/env node
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,firefox,webkit}=require('playwright');
const root=path.resolve(__dirname,'..');
const route='/articles/library-progress-demo/';
const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Тест продолжения · Господь Бог — Сила Моя</title><style>body{margin:0;background:#f9f4ed;font:18px Georgia}main{max-width:700px;margin:auto}article{padding:25px}article > section{height:820px}h2{scroll-margin-top:80px}</style></head><body><main><article><h1>Тест продолжения</h1><section><p>Начало исследования</p></section><h2 id="second">Вторая глава</h2><section>Полный текст исследования</section><h2 id="third">Третья глава</h2><section>Заключение</section></article></main><script type="module" src="/src/runtime/favorite-store.js"></script><script src="/js/highlights.js"></script></body></html>';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),file=path.resolve(root,u.pathname.replace(/^\/+/,''));
 if(u.pathname.startsWith('/js/')||u.pathname.startsWith('/css/')||u.pathname==='/src/runtime/favorite-store.js'){
   if(!fs.existsSync(file))return res.writeHead(404).end();
   res.writeHead(200,{'Content-Type':file.endsWith('.css')?'text/css':'text/javascript'});
   return fs.createReadStream(file).pipe(res);
 }
 res.writeHead(200,{'Content-Type':'text/html'});res.end(html);
});
// Failure-only evidence for the existing native two-tab CAS contract.
// Observe actual API results; never supply substitute storage values or locks.
async function installProgressWitness(page,lockName,navKey='gb-library-progress-navigation-v1'){
 const install=({key,lockName,navKey})=>{
  if(window.__gbProgressWitness?.installed)return;
  const trace=[],restoreSteps=[];
  let sequence=0,requestId=0;
  const local=localStorage,session=sessionStorage;
  const emit=(type,detail={})=>{
   if(trace.length>=240)trace.shift();
   trace.push({sequence:++sequence,time:performance.timeOrigin+performance.now(),type,...detail});
  };
  const wrap=(owner,name,make)=>{
   const descriptor=Object.getOwnPropertyDescriptor(owner,name);
   if(!descriptor||typeof descriptor.value!=='function')throw new Error('unavailable '+name);
   const replacement=make(descriptor.value);
   Object.defineProperty(owner,name,{...descriptor,value:replacement});
   restoreSteps.push(()=>{if(Object.getOwnPropertyDescriptor(owner,name)?.value===replacement)Object.defineProperty(owner,name,descriptor);});
  };
  const onStorage=event=>{if(event.storageArea===local&&(event.key===key||event.key===null))emit('storage-event',{key:event.key,oldValue:event.oldValue,newValue:event.newValue});};
  const onCommit=event=>{if(event.detail?.key===key)emit('library-committed');};
  const restore=()=>{
   window.removeEventListener('storage',onStorage);
   window.removeEventListener('gb:library-committed',onCommit);
   for(const undo of restoreSteps.splice(0).reverse())undo();
  };
  window.__gbProgressWitness={trace,restore,installed:true};
  try{
   wrap(Storage.prototype,'getItem',original=>function(...args){
    const result=Reflect.apply(original,this,args);
    if(this===local&&args[0]===key)emit('read',{raw:result,storage:'local'});
    if(this===session&&args[0]===navKey)emit('session-read',{raw:result});
    return result;
   });
   wrap(Storage.prototype,'setItem',original=>function(...args){
    const result=Reflect.apply(original,this,args);
    if(this===local&&args[0]===key)emit('write',{raw:args[1],storage:'local'});
    if(this===session&&args[0]===navKey)emit('session-write',{raw:args[1]});
    return result;
   });
   wrap(Storage.prototype,'removeItem',original=>function(...args){
    const result=Reflect.apply(original,this,args);
    if(this===local&&args[0]===key)emit('remove',{storage:'local'});
    if(this===session&&args[0]===navKey)emit('session-remove');
    return result;
   });
   wrap(Object.getPrototypeOf(navigator.locks),'request',original=>function(...args){
    const index=args.length-1,callback=args[index],name=typeof args[0]==='string'?args[0]:args[0]?.name;
    if(name!==lockName||typeof callback!=='function')return Reflect.apply(original,this,args);
    const id=++requestId,options=typeof args[0]==='string'?args[1]:args[0];
    emit('lock-request',{id,name,mode:options?.mode||'exclusive',ifAvailable:!!options?.ifAvailable,steal:!!options?.steal,signalAborted:!!options?.signal?.aborted});
    args[index]=function(...callbackArgs){
     emit('lock-enter',{id});
     let result;
     try{result=Reflect.apply(callback,this,callbackArgs);}catch(error){emit('lock-callback-threw',{id,error:String(error)});throw error;}
     const thenable=!!result&&typeof result.then==='function';
     emit('lock-callback-returned',{id,thenable});
     if(thenable)Promise.resolve(result).then(
      value=>emit('lock-callback-settled',{id,outcome:'fulfilled',result:{ok:value?.ok,reason:value?.reason}}),
      error=>emit('lock-callback-settled',{id,outcome:'rejected',error:String(error)})
     ); else emit('lock-callback-settled',{id,outcome:'sync'});
     return result;
    };
    const request=Reflect.apply(original,this,args);
    Promise.resolve(request).then(
     value=>emit('lock-request-settled',{id,outcome:'fulfilled',result:{ok:value?.ok,reason:value?.reason}}),
     error=>emit('lock-request-settled',{id,outcome:'rejected',error:String(error)})
    );
    return request;
   });
   window.addEventListener('storage',onStorage);
   window.addEventListener('gb:library-committed',onCommit);
   emit('witness-installed');
  }catch(error){restore();emit('witness-unavailable',{message:String(error)});}
 };
 const args={key:'gb-library-reading-v1',lockName,navKey};
 await page.addInitScript(install,args);
 await page.evaluate(install,args);
}

async function reportProgressWitness(ctx,base,page,cold,engine){
 const key='gb-library-reading-v1';
 const snapshots=await Promise.allSettled([page,cold].map(tab=>tab.evaluate(key=>({
   trace:window.__gbProgressWitness?.trace,
   raw:localStorage.getItem(key),
   progressTrace:window.__progressTrace||[]
 }),key)));
 let fresh;
 try{
   const peer=await ctx.newPage();
   try{
     // A passive same-origin document: the fixture server otherwise serves
     // the active Reader on every non-asset path. Do not initialize a third
     // Reader writer while collecting the failure evidence.
     const observerUrl=base+'/articles/diagnostic-observer/';
     await peer.route(observerUrl,route=>route.fulfill({
       status:200,contentType:'text/html',
       body:'<!doctype html><meta charset="utf-8"><title>Passive storage observer</title>'
     }));
     await peer.goto(observerUrl,{waitUntil:'domcontentloaded',timeout:5000});
     fresh=await peer.evaluate(key=>localStorage.getItem(key),key);
   }finally{await peer.close();}
 }catch(error){fresh={unavailable:String(error)};}
 console.error('READER_PROGRESS_FOREIGN_CONFLICT_WITNESS '+JSON.stringify({
   engine,writer:snapshots[0],scrolling:snapshots[1],fresh
 }));
}
async function waitForQueuedClient(tab,name,excludeClientId=null){
 const args={name,excludeClientId};
 await tab.waitForFunction(({name,excludeClientId})=>navigator.locks.query().then(q=>q.pending.some(l=>l.name===name&&l.clientId!==excludeClientId)),args,{timeout:5000});
 const pending=await tab.evaluate(({name,excludeClientId})=>navigator.locks.query().then(q=>q.pending.filter(l=>l.name===name&&l.clientId!==excludeClientId)),args);
 assert.equal(pending.length,1,'expected exactly one newly queued lock request: '+JSON.stringify(pending));
 assert.ok(typeof pending[0].clientId==='string'&&pending[0].clientId,'queued request must expose its Web Locks clientId');
 return pending[0].clientId;
}
async function waitForExactQueuedClient(tab,name,clientId){
 await tab.waitForFunction(({name,clientId})=>navigator.locks.query().then(q=>q.pending.some(l=>l.name===name&&l.clientId===clientId)),{name,clientId},{timeout:5000});
}
async function reportNavigationHandoffWitness(page,peer,engine,details){
 const args={key:'gb-library-reading-v1',navKey:'gb-library-progress-navigation-v1'};
 const snapshot=tab=>tab.evaluate(async args=>{
  let locks;try{locks=await navigator.locks.query();}catch(error){locks={error:String(error)};}
  return {trace:window.__gbProgressWitness?.trace||[],raw:localStorage.getItem(args.key),
   intent:sessionStorage.getItem(args.navKey),locks,foreignWriter:window.__navForeignWriteState||null};
 },args);
 const tabs=await Promise.allSettled([snapshot(page),snapshot(peer)]);
 console.error('READER_NAVIGATION_HANDOFF_WITNESS '+JSON.stringify({engine,details,tabs}));
}
async function test(engine,driver,base){
 const browser=await driver.launch(), ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await ctx.addInitScript(()=>localStorage.setItem('gb-highlights-v1',JSON.stringify([{id:'daily1',text:'Важная первая цитата',url:'/articles/a/',articleTitle:'А',savedAt:10},{id:'daily2',text:'Важная вторая цитата',url:'/articles/b/',articleTitle:'Б',savedAt:20}])));
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.goto(base+route);
 await page.locator('#gb-hl-fab').click();
 await page.locator('[data-research-action=start-current]').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1')||'{}')['/articles/library-progress-demo']?.state==='reading');
 await page.locator('#gb-hl-close').click();
 await page.evaluate(()=>window.scrollTo(0,1080));
 await page.waitForFunction(()=>{const x=JSON.parse(localStorage.getItem('gb-library-reading-v1')||'{}');return x['/articles/library-progress-demo']?.ratio>.1&&x['/articles/library-progress-demo']?.anchor==='second'},null,{timeout:5000});
 const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']);
 assert.equal(record.state,'reading');
 // Opening a mounted library immediately after scrolling must save the
 // reading viewport before scroll lock, not silently discard the debounce.
 await page.evaluate(()=>new Promise(resolve=>{
   window.addEventListener('scroll',()=>{document.querySelector('#gb-hl-fab').click();resolve();},{once:true});
   window.scrollTo({top:1900,behavior:'instant'});
 }));
 await page.locator('#gb-hl-backdrop.is-open').waitFor();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='third',null,{timeout:5000});
 await page.locator('#gb-hl-close').click();
 await page.evaluate(()=>window.scrollTo(0,1080));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='second',null,{timeout:5000});
 console.log('PASS '+engine+' rapid library open preserves pending reading viewport');
 // Combine an outstanding write with opening the real mounted presenter.
 // The queued viewport must be captured before the overlay changes layout.
 const openLock='gb-library:gb-reader-notes-v1';
 await page.evaluate(name=>new Promise(resolve=>{
   window.__openProgressCommits=[];
   window.addEventListener('gb:library-committed',e=>{
     if(e.detail.key==='gb-library-reading-v1')window.__openProgressCommits.push(JSON.parse(localStorage.getItem(e.detail.key))['/articles/library-progress-demo']);
   });
   navigator.locks.request(name,()=>new Promise(release=>{window.__releaseOpenProgressLock=release;resolve();}));
 }),openLock);
 let beforeOpen;
 try{
   await page.evaluate(()=>new Promise(resolve=>{
     window.addEventListener('scroll',resolve,{once:true});
     window.scrollTo({top:0,behavior:'instant'});
   }));
   let queued=false;
   for(let i=0;i<60;i++){
     if((await page.evaluate(()=>navigator.locks.query())).pending.some(x=>x.name===openLock)){queued=true;break;}
     await page.waitForTimeout(35);
   }
   assert.equal(queued,true,'previous progress write must actually be queued');
   beforeOpen=await page.evaluate(()=>new Promise(resolve=>{
     window.addEventListener('scroll',()=>{
       const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
       document.querySelector('#gb-hl-fab').click();
       resolve(ratio);
     },{once:true});
     window.scrollTo({top:1900,behavior:'instant'});
   }));
   await page.locator('#gb-hl-backdrop.is-open').waitFor();
 }finally{await page.evaluate(()=>window.__releaseOpenProgressLock());}
 await page.waitForFunction(()=>window.__openProgressCommits.some(x=>x.anchor==='third'),null,{timeout:5000});
 const openCommits=await page.evaluate(()=>window.__openProgressCommits);
 assert.deepEqual(openCommits.map(x=>x.anchor),['','third']);
 assert(Math.abs(openCommits[1].ratio-beforeOpen)<.000001,'queued progress preserves pre-overlay ratio');
 await page.locator('#gb-hl-close').click();
 await page.evaluate(()=>window.scrollTo({top:1080,behavior:'instant'}));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='second',null,{timeout:5000});
 console.log('PASS '+engine+' queued reading viewport survives opening and drains with exact pre-overlay ratio');
 // A real document navigation can terminate an async pagehide write.
 // The next untracked route consumes the tab-local handoff under the same CAS.
 const navKey='gb-library-progress-navigation-v1';
 const navRequests=[];
 const trackNavigation=req=>navRequests.push(new URL(req.url()).pathname);
 page.on('request',trackNavigation);
 const navigation=page.waitForURL(/navigation-destination/);
 const savedRatio=await page.evaluate(()=>new Promise(resolve=>{
   window.addEventListener('scroll',()=>{
     const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
     location.assign('/articles/navigation-destination/');
     resolve(ratio);
   },{once:true});
   window.scrollTo({top:1900,behavior:'instant'});
 }));
 await navigation;
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='third',null,{timeout:5000});
 await page.waitForFunction(key=>sessionStorage.getItem(key)===null,navKey);
 const savedAfterNavigation=await page.evaluate(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']);
 assert(Math.abs(savedAfterNavigation.ratio-savedRatio)<.000001,'navigation preserves exact reading viewport');
 assert.equal(await page.locator('#gb-hl-backdrop').count(),0);
 assert.equal(navRequests.filter(p=>/reader-library-(presenter|v3|ranges).js$/.test(p)).length,0);
 assert.equal(navRequests.filter(p=>p.endsWith('/reader-library-navigation.js')).length,1,'navigation replay requests exactly one lazy module');
 page.off('request',trackNavigation);
 await page.goBack({waitUntil:'domcontentloaded'});
 await page.waitForURL(/library-progress-demo/);
 await page.evaluate(()=>window.scrollTo({top:1080,behavior:'instant'}));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='second',null,{timeout:5000});
 console.log('PASS '+engine+' rapid real navigation transfers exact pending viewport without optional UI');

 // Keep a real writer blocked across document teardown, then release it
 // from another tab. The last viewport must survive, not the older one.
 const peer=await ctx.newPage();
 await peer.goto(base+'/articles/navigation-peer/');
 await peer.waitForFunction(()=>typeof window.GBHighlights?.mutateLibrary==='function');
 await Promise.all([page,peer].map(tab=>installProgressWitness(tab,openLock,navKey)));
 const acquirePeer=()=>peer.evaluate(name=>new Promise(resolve=>{
  navigator.locks.request(name,()=>new Promise(release=>{window.__releaseNavLock=release;resolve();}));
 }),openLock);
 const releasePeer=()=>peer.evaluate(()=>window.__releaseNavLock());
 const leaveWithScroll=async()=>{
   const navigation=page.waitForURL(/navigation-destination/);
   const ratio=await page.evaluate(()=>new Promise(resolve=>{
     window.addEventListener('scroll',()=>{
       const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
       location.assign('/articles/navigation-destination/');
       resolve(ratio);
     },{once:true});
     window.scrollTo({top:1900,behavior:'instant'});
   }));
   await navigation;
   await page.waitForFunction(key=>!!sessionStorage.getItem(key),navKey);
   return ratio;
 };
 await acquirePeer();
 let queuedRatio;
 try{
  const before=await peer.evaluate(name=>navigator.locks.query(),openLock);
  assert.equal(before.held.filter(lock=>lock.name===openLock).length,1,'peer must hold the real Web Lock');
  assert.equal(before.pending.filter(lock=>lock.name===openLock).length,0,'no earlier pending request may satisfy the queue witness');
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  const writerClientId=await waitForQueuedClient(page,openLock);
  await waitForExactQueuedClient(peer,openLock,writerClientId);
  queuedRatio=await leaveWithScroll();
 }finally{await releasePeer();}
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='third',null,{timeout:5000});
 await page.waitForFunction(key=>sessionStorage.getItem(key)===null,navKey);
 assert(Math.abs(await page.evaluate(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo'].ratio)-queuedRatio)<.000001);
 console.log('PASS '+engine+' blocked earlier write does not lose latest navigation viewport');
 await page.goBack({waitUntil:'domcontentloaded'});
 await page.waitForURL(/library-progress-demo/);
 await page.evaluate(()=>window.scrollTo({top:1080,behavior:'instant'}));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor==='second',null,{timeout:5000});
 // A foreign same-state change is queued ahead of the navigation replay.
 // Its exact bytes must win; a pending handoff is not a storage override.
 const navigationForeign={...record,anchor:'second',ratio:.25,updatedAt:Date.now(),title:'Other tab navigation'};
 let peerClientId=null,pageClientId=null,intentBeforeRelease=null,foreignRawBefore=null,foreignRawAfter=null,finalRaw=null,released=false;
 await acquirePeer();
 try{
  const before=await peer.evaluate(name=>navigator.locks.query(),openLock);
  const held=before.held.filter(lock=>lock.name===openLock);
  assert.equal(held.length,1,'peer must hold exactly one real navigation lock');
  assert.equal(before.pending.filter(lock=>lock.name===openLock).length,0,'foreign writer starts from an empty queue');
  peerClientId=held[0].clientId;
  assert.ok(typeof peerClientId==='string'&&peerClientId,'held peer lock must expose its Web Locks clientId');
  foreignRawBefore=await peer.evaluate(key=>localStorage.getItem(key),'gb-library-reading-v1');
  await peer.evaluate(value=>{
   const state={status:'pending',startedAt:performance.timeOrigin+performance.now()};
   window.__navForeignWriteState=state;
   const promise=window.GBHighlights.mutateLibrary(['gb-library-reading-v1'],stores=>({
    changes:{'gb-library-reading-v1':{...stores['gb-library-reading-v1'],'/articles/library-progress-demo':value}}
   }));
   window.__navForeignWrite=promise;
   promise.then(result=>Object.assign(state,{status:'fulfilled',result,settledAt:performance.timeOrigin+performance.now()}),
    error=>Object.assign(state,{status:'rejected',error:String(error),settledAt:performance.timeOrigin+performance.now()}));
  },navigationForeign);
  await waitForExactQueuedClient(peer,openLock,peerClientId);
  const foreignQueued=await peer.evaluate(name=>navigator.locks.query(),openLock);
  assert.equal(foreignQueued.pending.filter(lock=>lock.name===openLock&&lock.clientId===peerClientId).length,1,
   'foreign writer must be queued by the peer document itself');
  await leaveWithScroll();
  intentBeforeRelease=await page.evaluate(key=>sessionStorage.getItem(key),navKey);
  assert.ok(intentBeforeRelease,'navigation intent must exist before releasing the competing writer');
  pageClientId=await waitForQueuedClient(page,openLock,peerClientId);
  const queueBeforeRelease=await peer.evaluate(name=>navigator.locks.query(),openLock);
  assert.ok(queueBeforeRelease.pending.some(lock=>lock.name===openLock&&lock.clientId===peerClientId),
   'foreign writer remains queued before lock release');
  assert.ok(queueBeforeRelease.pending.some(lock=>lock.name===openLock&&lock.clientId===pageClientId),
   'navigation replay is also queued before lock release');
  await releasePeer();released=true;
  await peer.waitForFunction(()=>window.__navForeignWriteState?.status==='fulfilled'||
   window.__navForeignWriteState?.status==='rejected',null,{timeout:5000});
  const writerState=await peer.evaluate(()=>window.__navForeignWriteState);
  assert.equal(writerState.status,'fulfilled','foreign writer promise must settle');
  assert.equal(writerState.result?.ok,true,'foreign canonical writer must commit successfully');
  foreignRawAfter=await peer.evaluate(key=>localStorage.getItem(key),'gb-library-reading-v1');
  await page.waitForFunction(key=>sessionStorage.getItem(key)===null,navKey,{timeout:8000});
  finalRaw=await page.evaluate(key=>localStorage.getItem(key),'gb-library-reading-v1');
  assert.deepEqual(JSON.parse(finalRaw)['/articles/library-progress-demo'],navigationForeign);
  assert.equal(finalRaw,foreignRawAfter,'navigation replay must preserve the exact foreign canonical bytes');
  const peerTrace=await peer.evaluate(()=>window.__gbProgressWitness?.trace||[]);
  const pageTrace=await page.evaluate(()=>window.__gbProgressWitness?.trace||[]);
  const peerWrite=peerTrace.find(event=>event.type==='write'&&event.raw===foreignRawAfter);
  const pageStorageEvent=pageTrace.find(event=>event.type==='storage-event'&&event.newValue===foreignRawAfter);
  const pageLockEnter=pageTrace.find(event=>event.type==='lock-enter');
  assert.ok(peerWrite,'peer witness must capture the exact canonical foreign write');
  assert.ok(pageStorageEvent,'navigation document must observe the exact foreign storage event');
  assert.ok(pageLockEnter,'navigation replay must enter the real Web Lock');
  assert.ok(peerWrite.time<pageLockEnter.time,'foreign canonical write must precede navigation replay lock entry');
  assert.ok(pageStorageEvent.time<pageLockEnter.time,'foreign storage event must reach the navigation document before replay lock entry');
  assert.ok(pageTrace.some(event=>event.type==='read'&&event.raw===foreignRawAfter&&event.time>=pageLockEnter.time),
   'replay must read the foreign canonical bytes under the lock');
  assert.equal(pageTrace.some(event=>event.type==='write'&&event.time>=pageLockEnter.time),false,
   'replay must not write over the foreign canonical bytes');
 }catch(error){
  await reportNavigationHandoffWitness(page,peer,engine,{
   error:String(error),peerClientId,pageClientId,intentBeforeRelease,foreignRawBefore,foreignRawAfter,finalRaw
  });
  throw error;
 }finally{
  if(!released)await releasePeer();
 }
 await peer.close();
 console.log('PASS '+engine+' navigation handoff refuses foreign same-state replacement');




 await page.goto(base+'/articles/elsewhere/');
 await page.locator('#gb-hl-fab').click();
 // Finish opening the source document before measuring destination requests.
 await page.locator('#gb-hl-backdrop.is-open').waitFor();
 await page.locator('[data-research-action=resume]').waitFor();
 const resumeRequests=[];
 const trackResume=req=>resumeRequests.push(new URL(req.url()).pathname);
 page.on('request',trackResume);
 await page.locator('[data-research-action=resume]').click();
 await page.waitForURL(/library-progress-demo/,{timeout:5000});
 await page.waitForFunction(()=>window.scrollY>400,null,{timeout:8000});
 const scrolled=await page.evaluate(()=>({anchor:JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo']?.anchor,scrollY}));
 assert(scrolled.scrollY>400,'resumed near saved second section');
 // The warm document must record progress without mounting or fetching
 // the optional panel. The navigation was already on a different route.
 await page.evaluate(()=>window.scrollTo(0,1900));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1')||'{}')['/articles/library-progress-demo']?.anchor==='third',null,{timeout:5000});
 assert.equal(await page.locator('#gb-hl-backdrop').count(),0,'warm progress must not construct the library DOM');
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-presenter.js')).length,0,'warm progress must not request the presenter');
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-v3.js')).length,0,'warm progress must not request the research UI');
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-ranges.js')).length,0,'warm reading without saved marks must not request the range runtime');
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-research-core.js')).length,1,'warm progress requests one shared core');
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-navigation.js')).length,0,'ordinary warm reading must not request navigation replay');
 console.log('PASS '+engine+' warm progress without presenter/research UI request or DOM');
 // Revisit a quote, suppress it permanently, then verify it will not reappear.
 await page.locator('#gb-hl-fab').click();
 await page.locator('#gb-hl-backdrop.is-open').waitFor();
 await page.locator('.gb-hl-daily').waitFor();
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-research-core.js')).length,1,'opening panel reuses the warmed core module');
 assert.equal(resumeRequests.filter(p=>p.endsWith('/reader-library-v3.js')).length,1,'opening panel loads research UI once');
 page.off('request',trackResume);
 assert.equal(await page.locator('.gb-hl-daily').count(),1);
 // The tall article fixture must not impose its height on the real Library cards.
 const geometry=await page.evaluate(()=>{
   const article=document.querySelector('article > section'), card=document.querySelector('.gb-hl-daily');
   return {articleHeight:article.getBoundingClientRect().height,cardHeight:card.getBoundingClientRect().height};
 });
 assert.equal(geometry.articleHeight,820,'article scroll fixture must retain its height');
 assert(geometry.cardHeight<geometry.articleHeight,'Library card must not inherit artificial article height');
 const first=await page.locator('[data-research-action=never-quote]').getAttribute('data-value');
 await page.locator('[data-research-action=never-quote]').click();
 await page.waitForFunction(()=>Object.keys(JSON.parse(localStorage.getItem('gb-library-revisit-v1')||'{}').suppressed||{}).length===1);
 assert.equal(await page.locator('.gb-hl-daily').count(),1,'next quote suggested');
 const second=await page.locator('[data-research-action=never-quote]').getAttribute('data-value');
 assert.notEqual(first,second);
 await page.locator('[data-research-action=never-quote]').click();
 await page.locator('.gb-hl-daily').waitFor({state:'hidden'});
 assert.equal(await page.locator('.gb-hl-daily').count(),0);
 await page.locator('#gb-hl-close').click();
 await page.reload();
 await page.locator('#gb-hl-fab').click();
 await page.locator('#gb-hl-backdrop.is-open').waitFor();
 assert.equal(await page.locator('.gb-hl-daily').count(),0,'suppressed quotes survive reload');
 assert.deepEqual(errors,[]);
 console.log('PASS '+engine+' exact resume anchor and permanent daily exclusions');
 // A previously untracked route becomes active from a second tab. It must
 // start progress tracking without opening a library or constructing its DOM.
 const cold=await ctx.newPage(), coldRequests=[];
 cold.on('request',req=>coldRequests.push(new URL(req.url()).pathname));
 await cold.goto(base+'/articles/cold-progress/');
 await cold.locator('#gb-hl-fab').waitFor();
 assert.equal(coldRequests.filter(p=>/reader-library-(v3|research-core|presenter|ranges)\.js$/.test(p)).length,0,'untracked route stays cold');
 const warmResponse=cold.waitForEvent('response',{predicate:r=>new URL(r.url()).pathname.endsWith('/reader-library-research-core.js'),timeout:5000});
 const committed=await page.evaluate(()=>window.GBHighlights.mutateLibrary(['gb-library-reading-v1'],stores=>{
   const key='gb-library-reading-v1';
   return {changes:{[key]:{...stores[key],'/articles/cold-progress':{state:'reading',title:'Cold',updatedAt:Date.now(),anchor:'',ratio:0}}}};
 }));
 assert.equal(committed.ok,true);
 await (await warmResponse).finished();
 await cold.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await cold.evaluate(()=>window.scrollTo(0,1080));
 await cold.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1')||'{}')['/articles/cold-progress']?.anchor==='second',null,{timeout:5000});
 assert.equal(await cold.locator('#gb-hl-backdrop').count(),0);
 assert.equal(coldRequests.filter(p=>/reader-library-(presenter|v3|ranges)\.js$/.test(p)).length,0);
 // A genuine queued Web Lock, not an async waitForFunction predicate.
 await cold.bringToFront();
 const lockName='gb-library:gb-reader-notes-v1';
 const waitForLocks=async predicate=>{
   for(let i=0;i<60;i++){
     const locks=await cold.evaluate(()=>navigator.locks.query());
     if(predicate(locks))return;
     await cold.waitForTimeout(35);
   }
   assert.fail('expected Web Lock state not observed');
 };
 await waitForLocks(x=>![...x.held,...x.pending].some(l=>l.name===lockName));
 await cold.evaluate(()=>{
   window.__progressTrace=[];
   const key='gb-library-reading-v1';
   const capture=type=>window.__progressTrace.push({type,y:scrollY,record:JSON.parse(localStorage.getItem(key)||'{}')['/articles/cold-progress']});
   window.addEventListener('scroll',()=>capture('scroll'));
   window.addEventListener('gb:library-committed',e=>{if(e.detail.key===key)capture('commit')});
 });
 for(const {first,last,firstAnchor,lastAnchor,hold} of [
   {first:0,last:1900,firstAnchor:'',lastAnchor:'third',hold:0},
   {first:1080,last:0,firstAnchor:'second',lastAnchor:'',hold:900},
 ]){
   await waitForLocks(x=>![...x.held,...x.pending].some(l=>l.name===lockName));
   await cold.evaluate(()=>{window.__progressTrace=[];});
   await cold.evaluate(name=>new Promise(resolve=>{
     navigator.locks.request(name,()=>new Promise(release=>{window.__releaseProgressLock=release;resolve();}));
   }),lockName);
   try{
     await cold.evaluate(y=>window.scrollTo(0,y),first);
     await cold.waitForFunction(y=>window.__progressTrace.some(x=>x.type==='scroll'&&x.y===y),first);
     await waitForLocks(x=>x.pending.some(l=>l.name===lockName));
     await cold.evaluate(y=>window.scrollTo(0,y),last);
     await cold.waitForFunction(y=>window.__progressTrace.some(x=>x.type==='scroll'&&x.y===y),last);
     if(hold)await cold.waitForTimeout(hold);
   }finally{await cold.evaluate(()=>window.__releaseProgressLock());}
   await cold.waitForFunction(anchor=>window.__progressTrace.some(x=>x.type==='commit'&&x.record.anchor===anchor),lastAnchor,{timeout:5000});
   const trace=await cold.evaluate(()=>window.__progressTrace);
   assert.deepEqual(trace.filter(x=>x.type==='commit').map(x=>x.record.anchor),[firstAnchor,lastAnchor],JSON.stringify(trace));
 }
 console.log('PASS '+engine+' queued newer scrolls survive prior own commits, including expired debounce');
 // Queue an actual competing canonical write before our scroll write.
 // A same-state replacement must not be mistaken for our own successor.
 await waitForLocks(x=>![...x.held,...x.pending].some(l=>l.name===lockName));
 await cold.evaluate(()=>{window.__progressTrace=[];});
 // The witness is scoped to this existing failing scenario and never changes its assertions.
 await Promise.all([page,cold].map(tab=>installProgressWitness(tab,lockName)));
 try{
  const foreign={state:'reading',title:'Other tab',updatedAt:Date.now(),anchor:'second',ratio:0.25};
  await cold.evaluate(name=>new Promise(resolve=>{
    navigator.locks.request(name,()=>new Promise(release=>{window.__releaseProgressLock=release;resolve();}));
  }),lockName);
  try{
    await page.evaluate(record=>{
      const key='gb-library-reading-v1';
      window.__foreignProgressWrite=window.GBHighlights.mutateLibrary([key],stores=>({
        changes:{[key]:{...stores[key],'/articles/cold-progress':record}}
      }));
    },foreign);
    await waitForLocks(x=>x.pending.filter(l=>l.name===lockName).length===1);
    await cold.evaluate(()=>window.scrollTo(0,1080));
    await cold.waitForFunction(()=>window.__progressTrace.some(x=>x.type==='scroll'&&x.y===1080));
    await waitForLocks(x=>x.pending.filter(l=>l.name===lockName).length===2);
    await cold.evaluate(()=>window.scrollTo(0,1900));
    await cold.waitForFunction(()=>window.__progressTrace.some(x=>x.type==='scroll'&&x.y===1900));
  }finally{await cold.evaluate(()=>window.__releaseProgressLock());}
  assert.equal((await page.evaluate(()=>window.__foreignProgressWrite)).ok,true);
  await waitForLocks(x=>![...x.held,...x.pending].some(l=>l.name===lockName));
  // Deliberately allow the newer scroll debounce to expire; no retry/write.
  await cold.waitForTimeout(1000);
  assert.deepEqual(await cold.evaluate(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/cold-progress']),foreign);
  assert.deepEqual((await cold.evaluate(()=>window.__progressTrace)).filter(x=>x.type==='commit'),[]);
  console.log('PASS '+engine+' foreign canonical same-state replacement is not overwritten by queued scrolls');
 }catch(error){
   try{await reportProgressWitness(ctx,base,page,cold,engine);}
   catch(witnessError){console.error('Progress failure witness unavailable: '+String(witnessError));}
   throw error;
 }finally{
   await Promise.allSettled([page,cold].map(tab=>tab.evaluate(()=>{
     window.__gbProgressWitness?.restore();
     delete window.__gbProgressWitness;
   })));
 }


 await cold.close();
 console.log('PASS '+engine+' cross-tab cold reading activation without presenter');

 // Deliberately fail each lazy dependency on a tracked article. A temporary
 // bootstrap scroll observer must not remain active after either failure.
 for(const module of ['reader-library-dock.js','reader-library-research-core.js']){
   const failureCtx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   try{
     await failureCtx.addInitScript(()=>{
       localStorage.setItem('gb-library-reading-v1',JSON.stringify({'/articles/library-progress-demo':{state:'reading',title:'Failure fixture',updatedAt:10,anchor:'second',ratio:.5}}));
       window.__earlyObserver={adds:0,active:false,pagehideActive:false};
       const add=window.addEventListener,remove=window.removeEventListener;
       window.addEventListener=function(type,listener,options){
         if(type==='scroll'&&listener?.name==='captureEarly'){window.__earlyObserver.adds++;window.__earlyObserver.active=true;}
         if(type==='pagehide'&&listener?.name==='leaveEarly')window.__earlyObserver.pagehideActive=true;
         return add.call(this,type,listener,options);
       };
       window.removeEventListener=function(type,listener,options){
         if(type==='scroll'&&listener?.name==='captureEarly')window.__earlyObserver.active=false;
         if(type==='pagehide'&&listener?.name==='leaveEarly')window.__earlyObserver.pagehideActive=false;
         return remove.call(this,type,listener,options);
       };
     });
     const failure=await failureCtx.newPage();let blocked=0;
     await failure.route('**/js/'+module+'*',r=>{blocked++;return r.abort();});
     await failure.goto(base+route);
     await failure.waitForFunction(()=>window.__earlyObserver?.adds>0&&!window.__earlyObserver.active&&!window.__earlyObserver.pagehideActive,null,{timeout:5000});
     assert(blocked>0,'must actually fail the lazy module '+module);
     assert.equal(await failure.evaluate(()=>window.__earlyObserver.active||window.__earlyObserver.pagehideActive),false);
     assert.equal(await failure.evaluate(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))['/articles/library-progress-demo'].ratio),.5);
     console.log('PASS '+engine+' releases temporary scroll observer when '+module+' fails');
   }finally{await failureCtx.close();}
 }

 // A failed replay import must keep the original intent intact for the next document.
 const replayCtx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 try{
   const replay=await replayCtx.newPage();
   await replay.goto(base+'/articles/navigation-destination/');
   const expected={state:'reading',title:'Replay fixture',updatedAt:10,anchor:'second',ratio:.5};
   const progress={anchor:'third',ratio:.9,updatedAt:20};
   const key='/articles/library-progress-demo';
   const raw=JSON.stringify({key,expected,progress});
   await replay.evaluate(({key,expected,raw,navKey})=>{
     localStorage.setItem('gb-library-reading-v1',JSON.stringify({[key]:expected}));
     sessionStorage.setItem(navKey,raw);
   },{key,expected,raw,navKey});
   const pattern='**/js/reader-library-navigation.js*';
   await replay.route(pattern,r=>r.abort());
   const failed=replay.waitForEvent('requestfailed',{predicate:r=>new URL(r.url()).pathname.endsWith('/reader-library-navigation.js')});
   await replay.reload();
   await failed;
   assert.equal(await replay.evaluate(k=>sessionStorage.getItem(k),navKey),raw);
   assert.deepEqual(await replay.evaluate(k=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))[k],key),expected);
   await replay.unroute(pattern);
   await replay.reload();
   await replay.waitForFunction(k=>sessionStorage.getItem(k)===null,navKey);
   assert.deepEqual(await replay.evaluate(k=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))[k],key),{...expected,...progress});
   assert.equal(await replay.locator('#gb-hl-backdrop').count(),0);
   console.log('PASS '+engine+' failed lazy navigation replay retains intent and retries on next document');
 }finally{await replayCtx.close();}

 // Hold the real warm core on the first tracked route, then leave while it is
 // unavailable. Verify the handoff itself before allowing the replay module.
 for(const foreign of [false,true]){
   const earlyCtx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),key='/articles/library-progress-demo';
   const expected={state:'reading',title:'Cold transition',updatedAt:10,anchor:'second',ratio:.5};
   const replacement={...expected,title:'Other tab',ratio:.25,updatedAt:20};
   await earlyCtx.addInitScript(({key,expected})=>{
     if(!localStorage.getItem('gb-library-reading-v1'))localStorage.setItem('gb-library-reading-v1',JSON.stringify({[key]:expected}));
   },{key,expected});
   const early=await earlyCtx.newPage();let blocked=0,releaseCore,releaseReplay;
   const coreGate=new Promise(r=>releaseCore=r),replayGate=new Promise(r=>releaseReplay=r);
   await early.route('**/js/reader-library-research-core.js*',async r=>{
     if(r.request().frame().url().includes('library-progress-demo')){blocked++;await coreGate;try{await r.abort()}catch{}}
     else await r.continue();
   });
   await early.route('**/js/reader-library-navigation.js*',async r=>{await replayGate;try{await r.continue()}catch{}});
   let peer,releasePeer;
   try{
     if(foreign){
       peer=await earlyCtx.newPage();await peer.goto(base+'/articles/navigation-peer/');
       await peer.waitForFunction(()=>typeof GBHighlights?.mutateLibrary==='function');
       await peer.evaluate(name=>new Promise(resolve=>navigator.locks.request(name,()=>new Promise(release=>{window.__releaseEarlyPeer=release;resolve()}))),openLock);
       releasePeer=()=>peer.evaluate(()=>window.__releaseEarlyPeer());
       await peer.evaluate(({key,replacement})=>{window.__earlyForeign=GBHighlights.mutateLibrary(['gb-library-reading-v1'],stores=>({changes:{'gb-library-reading-v1':{...stores['gb-library-reading-v1'],[key]:replacement}}}));},{key,replacement});
       await peer.waitForFunction(name=>navigator.locks.query().then(x=>x.pending.some(l=>l.name===name)),openLock,{timeout:5000});
     }
     const requested=early.waitForEvent('request',{predicate:r=>new URL(r.url()).pathname.endsWith('/reader-library-research-core.js')});
     await early.goto(base+route,{waitUntil:'domcontentloaded'});await requested;
     const nav=early.waitForURL(/navigation-destination/,{waitUntil:'domcontentloaded'}),replay=early.waitForEvent('request',{predicate:r=>new URL(r.url()).pathname.endsWith('/reader-library-navigation.js'),timeout:6000});
     const ratio=await early.evaluate(()=>new Promise(resolve=>{
       window.addEventListener('scroll',()=>{
         const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
         location.assign('/articles/navigation-destination/');resolve(ratio);
       },{once:true});
       window.scrollTo({top:1900,behavior:'instant'});
     }));
     await nav;releaseCore();await replay;
     const handoff=await early.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),navKey);
     assert(blocked>0);assert.equal(handoff.key,key);assert.deepEqual(handoff.expected,expected);
     assert.equal(handoff.progress.anchor,'third');assert(Math.abs(handoff.progress.ratio-ratio)<.000001);
     releaseReplay();
     if(foreign){await releasePeer();releasePeer=null;assert.equal((await peer.evaluate(()=>window.__earlyForeign)).ok,true);}
     await early.waitForFunction(k=>sessionStorage.getItem(k)===null,navKey);
     const final=await early.evaluate(k=>JSON.parse(localStorage.getItem('gb-library-reading-v1'))[k],key);
     if(foreign)assert.deepEqual(final,replacement);else assert.deepEqual(final,{...expected,...handoff.progress});
     assert.equal(await early.locator('#gb-hl-backdrop').count(),0);
     console.log('PASS '+engine+' cold pre-owner navigation '+(foreign?'real peer wins':'exact viewport'));
   }finally{releaseCore();releaseReplay();if(releasePeer)await releasePeer().catch(()=>{});await earlyCtx.close()}
 }

 }finally{await ctx.close();await browser.close();}
}
// Separate routes can both leave before an earlier replay dependency recovers.
// Use actual navigations, module failures and the shared canonical writer.
async function testQueuedNavigation(engine,driver,base){
 const browser=await driver.launch();
 const key='gb-library-reading-v1',nav='gb-library-progress-navigation-v1';
 const a='/articles/library-progress-demo',b='/articles/next-tracked',c='/articles/navigation-destination';
 const record={state:'reading',title:'Queue fixture',updatedAt:10,anchor:'second',ratio:.5};
 try{
  for(const mode of ['distinct','repeat','foreign','lock-timeout']){
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   try{
    await ctx.addInitScript(({key,a,b,record})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({[a]:record,[b]:record}));
      window.__queueLockDeadline=0;window.__queueLockAborts=0;
      const proto=Object.getPrototypeOf(navigator.locks),request=proto.request;
      proto.request=function(...args){
        const signal=args[1]?.signal;
        signal?.addEventListener('abort',()=>window.__queueLockDeadline++,{once:true});
        const result=request.apply(this,args);
        result.then(()=>{},()=>{if(signal?.aborted)window.__queueLockAborts++;});
        return result;
      };
    },{key,a,b,record});
    const page=await ctx.newPage();let failed=0,failReplay=mode!=='lock-timeout';
    await page.route('**/js/reader-library-navigation.js*',r=>{
      if(failReplay){failed++;return r.abort();}
      return r.continue();
    });
    await page.goto(base+a+'/');
    await page.evaluate(()=>scrollTo(0,1080));
    await page.waitForFunction(({key,a})=>JSON.parse(localStorage.getItem(key))[a].updatedAt>10,{key,a},{timeout:5000});
    const lock='gb-library:gb-reader-notes-v1';
    let peer=null;
    if(mode==='foreign'||mode==='lock-timeout'){
      peer=await ctx.newPage();await peer.goto(base+'/articles/navigation-peer/');
      await peer.waitForFunction(()=>typeof window.GBHighlights?.mutateLibrary==='function');
    }
    if(mode==='lock-timeout'){
      await peer.evaluate(lock=>new Promise(resolve=>{
        navigator.locks.request(lock,()=>new Promise(release=>{window.__releaseQueueLock=release;resolve()}));
      }),lock);
    }
    const leave=async(dest,y)=>{
      const wait=page.waitForURL(u=>u.pathname===dest+'/');
      const ratio=await page.evaluate(({dest,y})=>new Promise(resolve=>{
        window.addEventListener('scroll',()=>{
          const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
          location.assign(dest+'/');resolve(ratio);
        },{once:true});
        scrollTo(0,y);
      }),{dest,y});
      await wait;return ratio;
    };
    const pending=()=>page.evaluate(nav=>{const x=JSON.parse(sessionStorage.getItem(nav));return Array.isArray(x)?x:x?[x]:[]},nav);
    const waitFailure=async count=>{
      for(let i=0;i<150&&failed<count;i++)await page.waitForTimeout(20);
      assert.equal(failed,count,'intermediate lazy replay failure must be real');
    };
    let aRatio=await leave(b,1900);
    if(mode==='lock-timeout'){
      // Observe the actual queued Web Lock, then its three-second abort.
      await peer.waitForFunction(lock=>navigator.locks.query().then(x=>x.pending.some(l=>l.name===lock)),lock);
      await page.waitForFunction(()=>window.__queueLockDeadline>0&&window.__queueLockAborts>0,null,{timeout:6000});
      assert.equal((await pending()).length,1,'expired lock deadline must retain the handoff');
      console.log('LOCK DEADLINE '+engine+' '+JSON.stringify(await page.evaluate(()=>({signals:window.__queueLockDeadline,rejections:window.__queueLockAborts}))));
    }else await waitFailure(1);
    assert.deepEqual((await pending()).map(x=>x.key),[a]);
    let foreign;
    if(mode==='foreign'){
      foreign={...record,title:'Foreign canonical revision',anchor:'second',ratio:.31,updatedAt:Date.now()};
      const result=await peer.evaluate(({key,a,foreign})=>window.GBHighlights.mutateLibrary([key],stores=>({changes:{[key]:{...stores[key],[a]:foreign}}})),{key,a,foreign});
      assert.equal(result.ok,true);
    }
    let bRatio;
    if(mode==='repeat'){
      bRatio=await leave(a,1900);await waitFailure(2);
      assert.deepEqual((await pending()).map(x=>x.key),[a,b]);
      failReplay=false;aRatio=await leave(c,400);
    }else{
      failReplay=false;bRatio=await leave(c,1900);
      if(mode==='lock-timeout'){
        assert.deepEqual((await pending()).map(x=>x.key),[a,b],'both intents survive the timed-out lock');
        await peer.evaluate(()=>window.__releaseQueueLock());
      }
    }
    await page.waitForFunction(({key,b})=>JSON.parse(localStorage.getItem(key))[b]?.anchor==='third',{key,b},{timeout:8000});
    await page.waitForFunction(nav=>sessionStorage.getItem(nav)===null,nav,{timeout:8000});
    const result=await page.evaluate(({key,a,b})=>{const x=JSON.parse(localStorage.getItem(key));return {a:x[a],b:x[b]}},{key,a,b});
    if(mode==='foreign')assert.deepEqual(result.a,foreign,'foreign revision wins independently of other routes');
    else{
      assert.equal(result.a.anchor,mode==='repeat'?'':'third');
      assert(Math.abs(result.a.ratio-aRatio)<.000001,'first route must retain its latest exact viewport');
    }
    assert(Math.abs(result.b.ratio-bRatio)<.000001,'second route must retain its exact viewport');
    assert.equal(await page.locator('#gb-hl-backdrop').count(),0);
    console.log('PASS '+engine+' ordered handoff queue '+mode);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
// Count registration attempts, not just the browser's deduplicated active set.
async function testEarlyListenerLifecycle(engine,driver,base){
 const browser=await driver.launch();
 try{
  for(const warm of [false,true]){
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   try{
    await ctx.addInitScript(({warm,route})=>{
     if(warm)localStorage.setItem('gb-library-reading-v1',JSON.stringify({[route.replace(/\/$/,'')]:{state:'reading',anchor:'second',ratio:.2,updatedAt:1}}));
     const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
     const names=new Set(['captureEarly','leaveEarly','onScroll','onPageHide']);
     window.__earlyListenerCalls=[];
     for(const [method,native] of [['addEventListener',add],['removeEventListener',remove]]){
      EventTarget.prototype[method]=function(type,listener,options){
       if(this===window&&names.has(listener?.name)&&['scroll','pagehide'].includes(type))
        window.__earlyListenerCalls.push([method,type,listener.name]);
       return native.call(this,type,listener,options);
      };
     }
    },{warm,route});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+route);
    await page.waitForFunction(warm=>{
     const calls=window.__earlyListenerCalls;
     return calls.some(x=>x[0]==='removeEventListener'&&x[2]==='leaveEarly')&&
       (!warm||calls.some(x=>x[0]==='addEventListener'&&x[2]==='onPageHide'));
    },warm);
    const calls=await page.evaluate(()=>window.__earlyListenerCalls);
    const count=(method,name)=>calls.filter(x=>x[0]===method&&x[2]===name).length;
    for(const name of ['captureEarly','leaveEarly']){
     assert.equal(count('addEventListener',name),1,engine+' '+(warm?'warm':'cold')+' duplicate '+name+' registration: '+JSON.stringify(calls));
     assert.equal(count('removeEventListener',name),1,'early listener removed exactly once');
    }
    for(const name of ['onScroll','onPageHide'])assert.equal(count('addEventListener',name),Number(warm),'canonical warm listener count');
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine+' '+(warm?'warm':'cold')+' early listener lifecycle');
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{const base='http://127.0.0.1:'+server.address().port;
for(const [name,driver] of [['chromium',chromium],['firefox',firefox],['webkit',webkit]]){await testEarlyListenerLifecycle(name,driver,base);if(!process.argv.includes('--listener-only')){await test(name,driver,base);await testQueuedNavigation(name,driver,base);}}
console.log(process.argv.includes('--listener-only')?'EARLY LISTENER LIFECYCLE 6/6 PASS':'PROGRESS AND REVISIT 3/3 PASS');}finally{server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});