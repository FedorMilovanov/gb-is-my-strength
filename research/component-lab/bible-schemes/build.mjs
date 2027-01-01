/** Build the review copy from GB repositories only. No public mutations or HTTP. */
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { countBooks } from './count.mjs';
import { readChapters } from './readings.mjs';
import { folios } from './folios.mjs';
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
const {lanes}=readData('atlas/generated/timeline-kings-prophets');
const input={books,book,research:{nations,dates},sequences,timeline:{lanes}};
const sheets=folios(input);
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
const output=read('shell.html').replace('/*fonts*/',()=>fonts.join('\n'))
 .replace('/*css*/',()=>read('page.css')).replace('/*data*/',()=>data).replace('<!--volumes-->',()=>volumes)
 .replace('/*js*/',()=>folios.toString()+'\n'+read('sequence.js')+'\n'+read('statistics.js')+'\n'+read('lookup.js')+'\n'+read('words.js')+'\n'+read('app.js'))
 .replaceAll('@cameos@',()=>image('cameos')).replaceAll('@family@',()=>image('family')).replaceAll('@hills@',()=>image('hills'));
writeFileSync(dest,output);
console.log(sheets.length,'schemes',Object.values(readings).flat(2).length,'verses',Buffer.byteLength(output),'bytes');
