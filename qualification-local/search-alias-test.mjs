// Prototype only: use the canonical server-side parser to demonstrate the
// identity seam; browser transport/bundling is not implemented here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadBibleRegistry,parseBibleReferenceSpan} from '../src/lib/bible-reference-core.mjs';
const fixed=process.argv.includes('--fixed');
const source=fs.readFileSync('js/search.js','utf8');
function section(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i);return source.slice(i,j)}
const context={}; vm.runInNewContext(section('function N(','function P(')+section('var BK={','function J(')+section('function __gbExactScriptureReference(','function __gbScriptureOccurrenceItem('),context);
const idx=JSON.parse(fs.readFileSync('data/scripture-search-index.json','utf8'));
const registry=loadBibleRegistry();
const byIdentity=new Map();
for(const r of idx.references) {const key=JSON.stringify([r.bookId,r.key]);assert(!byIdentity.has(key),'duplicate book/key');byIdentity.set(key,r);}
function lookup(query){
 if(!fixed)return context.__gbExactScriptureReference(idx,query);
 const parsed=parseBibleReferenceSpan(query,registry);
 if(parsed.ok)return byIdentity.get(JSON.stringify([parsed.bookId,parsed.key])) || null;
 // Preserve existing behavior when the canonical parser does not know a form.
 return context.__gbExactScriptureReference(idx,query);
}
for(const [q,id] of [['Мф 5:20','matfeya:5:20'],['Матфея 5:20','matfeya:5:20'],['Ин 3:16','ioanna:3:16'],['Рим 8:28','rimlyanam:8:28'],['Нав. 1:8','iisus-navin:1:8']])
 assert.equal(lookup(q)?.id,id,`${q} must resolve to ${id}`);
assert.equal(lookup('несуществующая 3:16'),null);
let parsed=0,unparsed=0;
for(const r of idx.references)for(const o of r.occurrences){
 const p=parseBibleReferenceSpan(o.raw,registry);
 if(!p.ok){unparsed++;continue;}
 assert.equal(JSON.stringify([p.bookId,p.key]),JSON.stringify([r.bookId,r.key]),`wrong identity for ${o.raw}`);
 assert.equal(lookup(o.raw)?.id,r.id,`lookup failed for ${o.raw}`); parsed++;
}
console.log(`PASS aliases; ${parsed} parsed occurrences; ${unparsed} outside parser scope (fallback only); unknown rejected`);
