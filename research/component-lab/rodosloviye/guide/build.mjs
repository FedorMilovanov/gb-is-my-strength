/** A single edition of the folio. The parent owns the adapter, data, fonts, art, WebGL and reader. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const dir = fileURLToPath(new URL('.', import.meta.url));
const root = join(dir, '../../../..');
const [, , target, folder = join(root, 'data/genealogy/v2/publishable')] = process.argv;
assert(target, 'node guide/build.mjs <output.html> [publishable-directory]');
const local = name => readFileSync(join(dir,name),'utf8');
const read = p => JSON.parse(readFileSync(p,'utf8'));
const bible = read(join(root,'data/bible/public-domain-russyn.json'));
assert.equal(bible._meta.publicationState,'PUBLICATION_APPROVED');
assert.equal(bible._meta.rightsState,'PUBLICATION_ELIGIBLE');
const people = read(join(folder,'persons.json'));
const greek = JSON.parse(local('greek.json'));
const passages = {};
const anchors = {};
const names = { GEN:'Быт', MAT:'Мф', LUK:'Лк', EXO:'Исх', '2KI':'4 Цар', RUT:'Руфь', '1KI':'3 Цар', '2SA':'2 Цар', '1CH':'1 Пар', ISA:'Ис', JOS:'Нав', '2CH':'2 Пар' };
function add(osis){
 const [raw,c,v]=osis.split('.');
 const code=raw.toUpperCase();
 const txt=bible.books[code]?.[c+':'+v];
 assert(txt && names[code], 'Missing reading '+osis);
 const key=code+'.'+c+'.'+v;
 passages[key]=[names[code]+' '+c+':'+v,txt];
 return key;
}
for(const row of people)anchors[row.v1Id]=add(row.firstRef.osis);
for(const [prefix,list] of Object.entries({
 'GEN.35':[18,23,24,25,26],'GEN.29':[32,33,34,35],'GEN.30':[6,8,11,13,18,20,24],
 'RUT.1':[16,22],'RUT.2':[2,3,12],'RUT.4':[13,17,21,22],'MAT.1':[5,6,8,16],'1CH.3':[11,12],
 '2KI.14':[21],'2CH.26':[1],'LUK.3':[23,31,36]
}))for(const v of list)add(prefix+'.'+v);
const rawPeople = read(join(root,'data/genealogy/v2/persons.json'));
for (const uid of ['bilhah--gen-29-29','zilpah--gen-29-24']) {
 assert(rawPeople.some(r=>r.id===uid));
 assert(!people.some(r=>r.id===uid),'A text-only mother was admitted. Reconcile the chapter.');
}
await import('../build.mjs');
let html=readFileSync(target,'utf8');
const serialize = data=>JSON.stringify(data).replaceAll('<','\\u003c');
const token=/<script id="book" type="application\/json">([\s\S]*?)<\/script>/;
const data=JSON.parse(html.match(token)[1]);
const appendix={passages,anchors,supplement:[],translation:bible._meta.translation};
for(const [k,[uid,term]] of Object.entries(greek)){
 const p=data.book[k];
 assert(p && p.uid===uid && /[\u0370-\u03ff\u1f00-\u1fff]/u.test(term));
 if(!p.name.he&&!p.name.greek){p.name.greek=term;appendix.supplement.push(k);}
}
for(const p of Object.values(data.book))assert(p.name.he || p.name.greek);
const only=(needle,insert)=>{
 assert.equal(html.split(needle).length,2,'Unexpected folio template '+needle);
 html=html.replace(needle,()=>insert);
};
html=html.replace(token,()=>'<script id="book" type="application/json">'+serialize(data)+'</script>');
// The book owns the empty address. Preserve links to the two-dimensional overview on reload.
only("view.kings ? 'kings' : '');", "view.kings ? 'kings' : !view.id && !view.ring && !view.atlas ? '2d' : '');");
only('</head>','<style>'+local('guide.css')+'</style><script>const guideEntryURL=location.href,guideEntryState=history.state?.study;</script></head>');
const js=['garden','readings','guide'].map(n=>local(n+'.js')).join('\n');
assert(!/<\/script/i.test(js));
only('</body>','<script id="sources" type="application/json">'+serialize(appendix)+'</script>\n<script>\n(()=>{\n\'use strict\';\n'+js+'\n})();\n</script>\n</body>');
writeFileSync(target,html);
console.log('Study edition',appendix.supplement.length,'supplementary forms,',Object.keys(passages).length,'passages,',Buffer.byteLength(html),'bytes');
