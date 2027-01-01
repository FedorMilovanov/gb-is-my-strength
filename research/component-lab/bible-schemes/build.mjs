import { memoryData } from './memory-data.mjs';
import { weaveData } from './weave-data.mjs';
/** Build the review copy from GB repositories only. No public mutations or HTTP. */
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { countBooks } from './count.mjs';
import { readChapters } from './readings.mjs';
import { psalmData } from './psalm-data.mjs';
import { mealSources,mealIcon } from './meals.mjs';
import { folios } from './folios.mjs';
import { synopsisData } from './synopsis-data.mjs';
import { parallelData } from './parallel-data.mjs';
import { harmonyData } from './harmony-data.mjs';
import { echoData } from './echo-data.mjs';
import { documentShell } from './shell.mjs';
import { witnesses } from './witnesses.mjs';
const dir=fileURLToPath(new URL('.',import.meta.url));
const root=join(dir,'../../..');
const read=f=>readFileSync(join(dir,f),'utf8');
const readData=f=>JSON.parse(readFileSync(join(root,'data',f+'.json'),'utf8'));
const dest=process.argv[2];
assert(dest,'node build.mjs <target.html>');
const corpus=readData('bible/public-domain-russyn');
const books=countBooks(corpus), readings=readChapters(corpus,books);
assert.equal(books.flatMap(b=>b.chapters).length,1189);
assert.equal(Object.keys(readings).length,66);
assert.equal(books.flatMap(b=>b.chapters).reduce((a,b)=>a+b),31169);
const fonts=[];
for(const [family,file,weights] of [['Inter','inter',[400,600]],['Literata','literata',[400,600]],['CormorantGaramond','cormorant-garamond',[600]]]){
 for(const w of weights)for(const lang of ['latin','cyrillic']){
   const variant=family==='Inter'&&lang==='cyrillic'?'':'-normal';
   const f=file+'-'+lang+'-'+w+variant+'.woff2';
   const bytes=readFileSync(join(root,'fonts',family,f)).toString('base64');
   fonts.push('@font-face{font-family:'+family+';font-weight:'+w+';src:url(data:font/woff2;base64,'+bytes+') format("woff2");unicode-range:'+(lang==='cyrillic'?'U+0400-052F':'U+0000-024F,U+1E00-1EFF,U+2000-206F,U+20AC,U+2116,U+2122,U+2190-21FF,U+2212,U+2215,U+FEFF,U+FFFD')+'}');
 }
}
const {persons}=readData('genealogy/genealogy');
const book=Object.fromEntries(persons.map(p=>[p.id,{name:{ru:p.name.ru},children:p.children}]));
const dates=persons.filter(p=>p.chronology?.mt?.birthAM!=null).map(p=>[p.id,p.chronology.mt.birthAM,p.chronology.mt.deathAM]).sort((a,b)=>a[1]-b[1]);
const nations=[];
function walk({id,ru,children=[]},parent,root){
  nations.push({id,ru,parent,root:root||id});
  children.forEach(p=>walk(p,id,root||id));
}
readData('genealogy/v2/table-of-nations').branches.forEach(p=>walk(p));
const {sequences}=readData('genealogy/v2/publishable/gospel-sequences');
// Every selectable name must be grounded in its own verse, including the
// inflected form shown to readers. Never infer identity from spelling.
assert.deepEqual(sequences.map(s=>s.occurrences.length),[42,76]);
const [matthew,luke]=sequences.map(s=>s.occurrences.map(o=>o.name));
assert.deepEqual(matthew.slice(0,14),luke.slice(42,56).reverse());
assert.deepEqual([matthew[13],matthew[14],luke[41],luke[42]],['Давид','Соломон','Нафан','Давид']);
assert.deepEqual(matthew.slice(29,31),['Салафииль','Зоровавель']);
assert.deepEqual(luke.slice(20,22),['Зоровавель','Салафииль']);
assert.deepEqual(matthew.slice(-2),['Иосиф','Иисус Христос']);
assert.deepEqual(luke.slice(0,2),['Иисус Христос','Иосиф']);
for(const [i,{occurrences}] of sequences.entries()){
 const [code,ch,first,last]=i?['LUK',3,23,38]:['MAT',1,2,16];
 const short=books.find(b=>b.code===code).short;
 let previous=[0,-1];
 for(const {ref,name,sourceForm} of occurrences){
   const v=Number(ref.split(':')[1]);
   assert.equal(ref,short+' '+ch+':'+v);
   assert(v>=first&&v<=last&&name&&sourceForm,ref);
   const tokens=readings[code][ch-1][v-1].match(/[а-яё]+/giu);
   const at=tokens.indexOf(sourceForm);
   assert(at>=0&&at===tokens.lastIndexOf(sourceForm),ref+' '+sourceForm);
   assert(v>previous[0]||(v===previous[0]&&at>previous[1]),ref+' '+name);
   previous=[v,at];
 }
}
const {lanes}=readData('atlas/generated/timeline-kings-prophets');
const input={books,book,memory:memoryData(books,readings),weave:weaveData(books,readings),synopsis:synopsisData(books,readings),parallel:parallelData(books,readings),harmony:harmonyData(books,readings),echoes:echoData(books,readings),psalm:psalmData(readings),meals:mealSources(books,readings),research:{nations,dates},sequences,timeline:{lanes}};
const sheets=folios(input);
input.witnesses=witnesses(sheets,books,readings);
const slug=new Set();
for(const p of sheets){
  assert(!slug.has(p.slug));slug.add(p.slug);
  assert(p.cover && !/NaN|undefined|<script/.test(p.cover()),p.slug);
  for(const [number,chapter,ref] of p.refs){
    const code=books[number-1].code;
    const label=books[number-1].short+' '+chapter;
    assert.equal(ref.split(':')[0],label,ref);
    for(const part of ref.split(':')[1].split(',')){
      const range=part.split('–').map(Number);
      assert(range[0]>0 && range[0]<=range.at(-1),ref);
      for(let v=range[0];v<=range.at(-1);v++)assert(readings[code][chapter-1]?.[v-1],ref);
    }
  }
  if(p.slug==='churches'){
    const visited=[];
    assert.equal(p.spots.length,7);
    for(const [i,[name,,,letter]] of p.spots.entries()){
      const {ch,first,last,promiseStart,quotes}=letter;
      const lines=readings.REV[ch-1];
      assert(lines[first-1].includes('церкви напиши'),name);
      for(let v=first;v<=last;v++)visited.push(ch+':'+v);
      for(const [v,fragment] of quotes){
        assert(v>=first&&v<promiseStart,name);
        assert(lines[v-1].includes(fragment??lines[v-1]),name+' '+ch+':'+v);
      }
      assert.equal(promiseStart===last,i<3,name);
      assert(lines[last-1].startsWith('Имеющий ухо'),name);
      if(i<3)assert(lines[last-1].includes('церквам: побеждающ'),name);
      else assert(/побежда/i.test(lines[promiseStart-1]),name);
    }
    assert.deepEqual(visited,[2,3].flatMap(ch=>readings.REV[ch-1].map((_,i)=>ch+':'+(i+1))));
  }
  for(const mobile of [true,false]){
    const [height,svg]=p.render(mobile);
    assert(height>0&&!/NaN|undefined|<script/.test(svg),p.slug);
    for(let i=0;i<p.spots.length;i++)assert(svg.includes('data-spot="'+i+'"'),p.slug);
  }
}
function image(file){return 'data:image/webp;base64,'+readFileSync(join(dir,'art',file+'.webp')).toString('base64')}
// Keep full text out of the initial JSON.parse. The file works even without a server.
const volumes=books.map(({code})=>'<script type="application/json" id="text-'+code+'">'+
 JSON.stringify(readings[code]).replaceAll('<','\\u003c')+'</script>').join('\n');
const data=JSON.stringify(input).replaceAll('<','\\u003c');
// The standalone HTML uses the real header artwork. A change to the shared
// button contract must be reviewed here instead of shipping a second icon set.
const header=readFileSync(join(root,'src/components/ui/Header.astro'),'utf8');
const themeGlyphs=header.match(/<button\b[^>]*\bid="themeToggle"[^>]*>([\s\S]*?)<\/button>/)?.[1]?.trim();
assert(themeGlyphs?.includes('class="icon-moon"')&&themeGlyphs.includes('class="icon-sun"')&&
  themeGlyphs.match(/<svg\b/g)?.length===2,'Check Header.astro theme artwork');
const styles=['page.css','psalm.css','echoes.css','harmony.css','desks.css','weave.css','memory.css'].map(read).join('\n').replaceAll('@hills@',()=>image('hills'));
const modules=['sequence','lengths','statistics','lookup','words','word-pair','churches','names','verse-guide','psalm-study','meal-study','echoes','harmony','maritime','still-life','relief','weave','temple','chronology','nets','memory','synopsis','mount','texts','app'];
const code=[mealIcon.toString(),folios.toString(),...modules.map(name=>read(name+'.js'))].join('\n');
const output=documentShell({fonts:fonts.join('\n'),styles,themeGlyphs,data,volumes,code,art1:image('cameos'),art2:image('family')});
writeFileSync(dest,output);
console.log(sheets.length,'schemes',Object.values(readings).flat(2).length,'verses',Buffer.byteLength(output),'bytes');
