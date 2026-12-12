import assert from 'node:assert/strict';
import test from 'node:test';
import { buildResearchCatalog as build, LIBRARY_SECTION as section, DIRECTIONS, BATCH_SIZE } from './researchCatalog.ts';

const url='/articles/research-fixture/';
const item={url,type:'article',section,title:'Исследование',priority:10};
const owner={status:'production-dist'};
const policy={librarySection:section,topicCategory:'Библейская археология',contentKind:'article',searchManifestPolicy:'include',indexPolicy:'index'};
const project=(items=[item],o=owner,p=policy)=>build(items,{[url]:o},{[url]:p});

test('empty catalog and published archaeology route',()=>{
 assert.equal(project([]).published.length,0);
 const actual=project();
 assert.equal(actual.published.length,1);
 assert.equal(actual.groups[0].rows[0].url,url);
 assert.equal(actual.groups.flatMap(g=>g.rows).length,1);
});

test('HOLD is an unconditional veto at every authority',()=>{
 for(const field of ['status','publicationStatus','publicationGate']){
  for(const where of ['manifest','owner','policy']){
   const i={...item},o={...owner},p={...policy};
   ({manifest:i,owner:o,policy:p})[where][field]='PUBLICATION_HOLD';
   assert.equal(project([i],o,p).published.length,0,where+': '+field);
  }
 }
});

test('reject inconsistent authority, duplicates and unsafe routes',()=>{
 for(const p of [{...policy,indexPolicy:'noindex'},{...policy,searchManifestPolicy:'exclude'},{...policy,librarySection:'Иное'},{...policy,contentKind:'landing'},null]){
  assert.equal(project([item],owner,p).published.length,0);
 }
 assert.equal(project([item],null).published.length,0);
 assert.equal(project([item,{...item,publicationGate:'PUBLICATION_HOLD'}]).published.length,0);
 const unsafe='https://example.org/';
 assert.equal(build([{...item,url:unsafe}],{[unsafe]:owner},{[unsafe]:policy}).published.length,0);
});

test('500 items, deterministic sort, bounded batches, unknown topic retained',()=>{
 const items=[],owners={},policies={};
 for(let i=0;i<500;i++){
  const route='/articles/catalog-fixture-'+i+'/';
  items.push({...item,url:route,title:'Fixture '+i,priority:i});
  owners[route]=owner;
  policies[route]={...policy,topicCategory:i%7===6?'Unmapped':DIRECTIONS[i%7].categories[0]};
 }
 const actual=build(items,owners,policies);
 assert.equal(actual.published.length,500);
 assert.equal(new Set(actual.groups.flatMap(g=>g.rows.map(r=>r.url))).size,500);
 assert.equal(actual.groups.reduce((n,g)=>n+g.batches.flat().length,0),500);
 assert(actual.groups.every(g=>g.batches.every(b=>b.length<=BATCH_SIZE)));
 assert.equal(actual.groups.at(-1).rows.length,71);
 assert.equal(actual.published[0].priority,499);
 assert.equal(actual.published.at(-1).priority,0);
 assert.deepEqual(build([...items].reverse(),owners,policies).published,actual.published);
});
