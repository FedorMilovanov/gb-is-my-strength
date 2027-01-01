// Use the same offline text for an excerpt, a whole chapter and a side-by-side reading.
const loadedBooks=new Map();
function chapterText(book,no){
 if(!loadedBooks.has(book.code)){
   loadedBooks.set(book.code,JSON.parse($('#text-'+book.code).textContent));
 }
 return loadedBooks.get(book.code)[no-1];
}
function chapterRef(book,no,part=''){
 const label=book.short+' '+no+':'+(part||'1–'+book.chapters[no-1]);
 return [books.indexOf(book)+1,no,label];
}
function verseLine(book,ch,v,text,selected=false,phrase=''){
 return '<p data-v="'+v+'"'+(selected?' class="emphasis"':'')+'><sup title="'+e(book.short+' '+ch+':'+v)+'">'+v+'</sup>'+highlightWords(text,phrase)+'</p>';
}
function readTogether(slots,context=false,passages=null){
 const pinpoint=slots.every(s=>s.verse);
 const names=slots.map(({book,no,verse})=>book.short+' '+no+(pinpoint?':'+verse:''));
 if(pinpoint&&!context){
   const parts=slots.map(({book,no,verse,phrase},i)=>'<section><h3>'+e(names[i])+'</h3>'+
     '<blockquote>'+highlightWords(chapterText(book,no)[verse-1],phrase)+'</blockquote></section>').join('');
   modal('Два стиха','<div class="parallel-text">'+parts+'</div><button class="btn" id="pair-full">Читать в контексте глав →</button>','two-verses');
   $('#pair-full').onclick=()=>{readTogether(slots,true);$('#pair-jump').focus({preventScroll:true})};
   return;
 }
 const tabs=names.map((s,i)=>'<button data-side="'+i+'" aria-pressed="'+(i===0)+'">'+(passages?e(passages[i][2]):s)+'</button>').join('');
 const together=slots.map(s=>s.book.code+'.'+s.no).sort().join('/');
 const meals=mealPair(slots);
 const guide=passages?['К отрывкам','harmony']:together==='LUK.3/MAT.1'?['К родословиям','gospels']:
   meals?
     [meals[0].episode===meals[1].episode?'К насыщению народа':'К двум насыщениям','loaves']:null;
 const jump=pinpoint?'<button id="pair-jump">← Только два стиха</button>':guide?'<button id="pair-jump">'+guide[0]+'</button>':'';
 const columns=slots.map(({book,no,verse,phrase},i)=>{
   const lines=chapterText(book,no);
   return '<section tabindex="0" aria-label="'+names[i]+'" data-column="'+i+'"><div class="column-title"><h3>'+
     e(book.name)+' · '+no+'</h3><span>'+verses(lines.length)+'</span></div>'+
     lines.map((v,k)=>verseLine(book,no,k+1,v,k+1===verse,k+1===verse?phrase:'')).join('')+'</section>';
 }).join('');
 modal('Читать рядом',jump+'<div class="pair-switch">'+tabs+'</div><div class="paired" data-open="0">'+columns+'</div>','duo');
 function align(col){
   const start=col.querySelector('.emphasis').getBoundingClientRect().top;
   col.scrollTop=Math.max(0,start-col.querySelector('.column-title').getBoundingClientRect().bottom-8);
 }
 if(pinpoint){
   document.querySelectorAll('.paired section').forEach(align);
   $('#pair-jump').onclick=()=>{readTogether(slots);$('#pair-full').focus({preventScroll:true})};
 }
 else if(guide){
   const btn=$('#pair-jump');
   btn.onclick=()=>{
     const focus=!btn.hasAttribute('data-on');
     document.querySelectorAll('.paired section').forEach((col,i)=>{
       const s=slots[i],ref=passages?null:citations.get(bySlug(guide[1])).find(r=>r.code===s.book.code&&r.ch===s.no);
       const nums=new Set(passages?verseNumbers(passages[i][2]):ref.nums);
       col.querySelectorAll('[data-v]').forEach(p=>p.classList.toggle('emphasis',focus&&nums.has(+p.dataset.v)));
       col.scrollTop=0;
       if(focus)align(col);
     });
     btn.toggleAttribute('data-on',focus);
     btn.textContent=focus?'К началу глав':guide[0];
   };
   if(passages)btn.click();
 }
 $('.pair-switch').onclick=ev=>{
   const b=ev.target.closest('button');
   if(!b)return;
   $('.paired').dataset.open=b.dataset.side;
   $('.pair-switch').querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
 };
}
const bookKey=s=>simplify(s).replaceAll(' ','');
const bookAliases=b=>[b.name,b.short,b.code,b.name.replace(/^От /,''),
 ...({MAT:['Матфей','Мат','Мт','Матф'],MRK:['Марк','Мар'],LUK:['Лука','Лук'],JHN:['Иоанн','Иоан','Иоанна'],
 PSA:['Псалом','Псалмы','Псал'],GEN:['Бытия'],RUT:['Руф'],JOS:['Ис Нав'],PHP:['Филип'],REV:['Отк','Апокалипсис'],
 '1TH':['1 Фесс'],'2TH':['2 Фесс'],'1JN':['1 Иоан'],'2JN':['2 Иоан'],'3JN':['3 Иоан']}[b.code]||[])];
function parseReference(value){
 const hit=value.trim().match(/^(.+?[а-яёa-z])\.?\s*(\d+)(?:\s*[:,.]\s*(\d+)(?:\s*[-–—]\s*(\d+))?)?$/i);
 if(!hit)return null;
 const book=books.find(b=>bookAliases(b).some(s=>bookKey(s)===bookKey(hit[1])));
 if(!book)return {error:'Не удалось определить книгу. Попробуйте полное название.'};
 const ch=+hit[2],n=book.chapters[ch-1],a=+hit[3],b=+(hit[4]||a);
 if(!n)return {error:book.name+' — '+chapters(book.chapters.length)+'. Проверьте номер главы.'};
 if(hit[3]&&(a<1||b<a||b>n))return {error:book.short+' '+ch+' — '+verses(n)+'. Проверьте номера стихов.'};
 return {book,ch,a,b};
}
// Build a phrase index on the first text query, never on a chart or catalogue visit.
let phraseIndex;
function phraseSearch(q){
 if(!phraseIndex){
   phraseIndex=[];
   for(const book of books)for(let ch=1;ch<=book.chapters.length;ch++){
     chapterText(book,ch).forEach((text,i)=>phraseIndex.push({book,ch,v:i+1,key:' '+simplify(text)+' '}));
   }
 }
 const needle=' '+q+' ',results=[];
 if(q)for(let id=0;id<phraseIndex.length;id++){
   const row=phraseIndex[id];
   let count=0,pos=row.key.indexOf(needle);
   // A final space can be the first boundary of the next match.
   while(pos!==-1){count++;pos=row.key.indexOf(needle,pos+1)}
   if(count)results.push({id,book:row.book,ch:row.ch,v:row.v,times:count});
 }
 return results;
}
const mentions=n=>fmt(n)+' '+word(n,'употребление','употребления','употреблений');
const usageCount=rows=>rows.reduce((n,r)=>n+r.times,0);
// Work with offsets in the original text so punctuation and ё stay intact.
function highlightWords(text,q){
 if(!q)return e(text);
 if(Array.isArray(q))return highlightPair(text,q);
 const tokens=[...text.matchAll(/[а-яёa-z0-9]+/giu)],terms=q.split(' ');
 const keys=tokens.map(t=>simplify(t[0]));
 let last=0,out='';
 for(let i=0;i+terms.length<=tokens.length;i++){
   if(!terms.every((term,k)=>keys[i+k]===term))continue;
   const start=tokens[i].index,t=tokens[i+terms.length-1],end=t.index+t[0].length;
   if(start>=last)out+=e(text.slice(last,start))+'<mark>'+e(text.slice(start,end))+'</mark>';
   else out=out.slice(0,-7)+e(text.slice(last,end))+'</mark>';
   last=end;
 }
 return out+e(text.slice(last));
}
function lookup(initial='',scroll=0,limit=12){
 modal('Найти стих','<div class="find-bar"><input id="find" type="search" autocapitalize="off" autocomplete="off" maxlength="100" aria-label="Ссылка или слова стиха" placeholder="Ин 3:16 или слова из стиха"><div class="find-status" role="status"></div></div><div class="hits"></div>','finder');
 const input=$('#find'),hits=$('.hits'),status=$('.find-status');
 let job,results=[],nameMatch,phrase='';
 const renderHits=()=>{
   const page=results.slice(0,limit);
   const link=phrase&&results.length?'<a class="word-route" href="'+e(anchor('words',{q:input.value.trim()}))+'"><span>По книгам · '+mentions(usageCount(results))+'</span><span aria-hidden="true">→</span></a>':'';
   const chapters=nameMatch?'<details class="choose-chapter"'+(nameMatch.chapters.length<13||!results.length?' open':'')+'><summary>'+e(nameMatch.name)+' · Выбрать главу</summary><div class="find-chapters">'+nameMatch.chapters.map((n,k)=>'<button data-ch="'+(k+1)+'">'+(k+1)+'</button>').join('')+'</div></details>':'';
   hits.innerHTML=link+chapters+page.map(({book,ch,v,b:end},i)=>{
     const text=chapterText(book,ch),part=v?':'+v+(end&&end!==v?'–'+end:''):'';
     return '<button class="hit" data-hit="'+i+'"><span>'+e(book.name)+' '+ch+part+'</span><span class="extract">'+
       highlightWords(text[(v||1)-1],phrase)+'</span></button>';
   }).join('')+(results.length>limit?'<button class="btn" id="more-verses">Показать ещё</button>':'');
 };
 const find=()=>{
   const val=input.value.trim(),ref=parseReference(val),q=simplify(val);
   results=[];nameMatch=null;phrase='';
   if(!val){
     status.textContent='Укажите место Писания или фразу целиком, в порядке слов Синодального перевода.';
     hits.innerHTML='<div class="suggestions">'+['Быт 1:1','Пс 22','Ин 3:16–18','1 Кор 13','блаженны миротворцы'].map(k=>'<button class="btn" data-query="'+k+'">'+k+'</button>').join('')+'</div>';
     return;
   }
   if(ref?.error)status.textContent=ref.error;
   else if(ref){
     results=[{...ref,v:ref.a}];
     status.textContent=ref.a?'Открыть в контексте главы':'Читать главу целиком';
   }else{
     nameMatch=books.find(b=>bookAliases(b).some(n=>bookKey(n)===bookKey(val)));
     if(!q)status.textContent='Введите слово или ссылку на главу.';
     else{
       phrase=q;
       results=phraseSearch(q);
       status.textContent=results.length?'В тексте · '+verses(results.length):nameMatch?'Открыть книгу':'Такой фразы нет. Проверьте форму слов или сократите запрос.';
     }
   }
   renderHits();
 };
 const open=item=>{
   if(!item)return;
   const {book,ch,v,b}=item,part=v?v+(b&&b!==v?'–'+b:''):'',y=dialog.scrollTop;
   readPassage(chapterRef(book,ch,part),!!v,()=>lookup(input.value,y,limit),phrase);
 };
 input.oninput=()=>{
   clearTimeout(job);limit=12;dialog.scrollTop=0;results=[];hits.replaceChildren();status.textContent='';
   job=setTimeout(()=>{if(input.isConnected&&dialog.open)find()},110);
 };
 input.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();clearTimeout(job);find();open(results[0]||(nameMatch?{book:nameMatch,ch:1}:null))}};
 hits.onclick=ev=>{
   const b=ev.target.closest('button');if(!b)return;
   if(b.dataset.query){input.value=b.dataset.query;find();return}
   if(b.id==='more-verses'){const i=limit;limit+=12;renderHits();hits.querySelector('[data-hit="'+i+'"]')?.focus();return}
   open(b.dataset.ch?{book:nameMatch,ch:+b.dataset.ch}:results[+b.dataset.hit]);
 };
 input.value=initial;find();
 if(initial)$('#close').focus({preventScroll:true});
 else input.focus({preventScroll:true});
 dialog.scrollTop=scroll;
}
function bindLookup(){
 $('#lookup').onclick=()=>lookup();
 window.addEventListener('keydown',ev=>{
 if(ev.key!=='/'||ev.altKey||ev.metaKey||ev.ctrlKey||dialog.open||ev.target.closest('input,textarea,select,[contenteditable]'))return;
 ev.preventDefault();lookup();
});
}
