// Isolated contract: executes the actual loader functions extracted verbatim
// from the pinned Product source. No DOM or network is required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const fixed = process.argv.includes('--fixed');
const source = fs.readFileSync('js/search.js', 'utf8');
const begin = source.indexOf('function __gbFlushScriptureIndex(');
const end = source.indexOf('function __gbExactScriptureReference(', begin);
assert(begin >= 0 && end > begin, 'source seams changed');
let code = source.slice(begin, end);
if (fixed) {
  const before = '__gbScriptureIndexState.loaded=!0,__gbScriptureIndexState.data=e';
  assert.equal(code.split(before).length, 2, 'patch must match once');
  code = code.replace(before, '__gbScriptureIndexState.loaded=!!e,__gbScriptureIndexState.data=e');
}
let calls = 0;
let pending;
const valid = {schemaVersion:1,references:[{label:'Иоанна 3:16'}]};
const context = {__gbScriptureIndexState:{waiters:[],loading:false,loaded:false,data:null},
  fetch: () => { calls++; if(calls===1) return Promise.reject(new Error('transient network')); return new Promise(resolve=>{pending=()=>resolve({ok:true,json:async()=>valid})}); }};
vm.createContext(context);
vm.runInContext(code,context);
const load=()=>new Promise(resolve=>context.__gbLoadScriptureIndex(resolve));
(async()=>{
  assert.equal(await load(),null,'first failure should resolve as null');
  const a=load(); const b=load();
  // Failure: old code caches null and never invokes fetch again.
  assert.equal(calls,2, 'retry must request again; concurrent consumers must share request');
  assert.equal(typeof pending,'function'); pending();
  assert.equal((await a).references[0].label,'Иоанна 3:16');
  assert.equal((await b).references[0].label,'Иоанна 3:16');
  assert.equal((await load()).references[0].label,'Иоанна 3:16');
  assert.equal(calls,2,'successful data should be cached');
  console.log('PASS retry after rejection; shared in-flight fetch; successful cache');
})().catch(e=>{console.error(e.stack); process.exitCode=1});
