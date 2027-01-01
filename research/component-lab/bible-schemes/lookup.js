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
function verseLine(book,ch,v,text,selected=false){
 return '<p data-v="'+v+'"'+(selected?' class="emphasis"':'')+'><sup title="'+e(book.short+' '+ch+':'+v)+'">'+v+'</sup>'+e(text)+'</p>';
}
function readTogether(slots){
 const names=slots.map(({book,no})=>book.short+' '+no);
 const tabs=names.map((s,i)=>'<button data-side="'+i+'" aria-pressed="'+(i===0)+'">'+s+'</button>').join('');
 const together=slots.map(s=>s.book.code+'.'+s.no).sort().join('/');
 const guide={'LUK.3/MAT.1':['К родословиям','gospels'],'MRK.6/MRK.8':['К двум насыщениям','loaves']}[together];
 const jump=guide?'<button id="pair-jump">'+guide[0]+'</button>':'';
 const columns=slots.map(({book,no},i)=>{
   const lines=chapterText(book,no);
   return '<section tabindex="0" aria-label="'+names[i]+'" data-column="'+i+'"><div class="column-title"><h3>'+
     e(book.name)+' · '+no+'</h3><span>'+verses(lines.length)+'</span></div>'+
     lines.map((v,k)=>verseLine(book,no,k+1,v)).join('')+'</section>';
 }).join('');
 modal('Читать рядом',jump+'<div class="pair-switch">'+tabs+'</div><div class="paired" data-open="0">'+columns+'</div>','duo');
 if(guide){
   const btn=$('#pair-jump');
   btn.onclick=()=>{
     const focus=!btn.hasAttribute('data-on');
     document.querySelectorAll('.paired section').forEach((col,i)=>{
       const s=slots[i],ref=citations.get(bySlug(guide[1])).find(r=>r.code===s.book.code&&r.ch===s.no);
       const nums=new Set(ref.nums);
       col.querySelectorAll('[data-v]').forEach(p=>p.classList.toggle('emphasis',focus&&nums.has(+p.dataset.v)));
       col.scrollTop=0;
       if(focus){
         const start=col.querySelector('.emphasis').getBoundingClientRect().top;
         col.scrollTop=Math.max(0,start-col.querySelector('.column-title').getBoundingClientRect().bottom-8);
       }
     });
     btn.toggleAttribute('data-on',focus);
     btn.textContent=focus?'К началу глав':guide[0];
   };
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
 const needle=' '+q+' ';
 return phraseIndex.filter(row=>row.key.includes(needle));
}
function lookup(initial='',scroll=0,limit=12){
 modal('Найти стих','<div class="find-bar"><input id="find" type="search" autocapitalize="off" autocomplete="off" maxlength="100" aria-label="Ссылка или слова стиха" placeholder="Ин 3:16 или слова из стиха"><div class="find-status" role="status"></div></div><div class="hits"></div>','finder');
 const input=$('#find'),hits=$('.hits'),status=$('.find-status');
 let job,results=[];
 const renderHits=()=>{
   const page=results.slice(0,limit);
   hits.innerHTML=page.map(({book,ch,v,b:end},i)=>{
     const text=chapterText(book,ch),part=v?':'+v+(end&&end!==v?'–'+end:''):'';
     return '<button class="hit" data-hit="'+i+'"><span>'+e(book.name)+' '+ch+part+'</span><span class="extract">'+
       e(text[(v||1)-1])+'</span></button>';
   }).join('')+(results.length>limit?'<button class="btn" id="more-verses">Показать ещё</button>':'');
 };
 const find=()=>{
   const val=input.value.trim(),ref=parseReference(val),q=simplify(val);
   results=[];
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
     const book=books.find(b=>bookAliases(b).some(n=>bookKey(n)===bookKey(val)));
     if(book){
       status.textContent=book.name+' · Выберите главу';
       hits.innerHTML='<div class="find-chapters">'+book.chapters.map((n,k)=>'<button data-hit="'+k+'">'+(k+1)+'</button>').join('')+'</div>';
       results=book.chapters.map((_,k)=>({book,ch:k+1}));return;
     }
     if(q.length<3)status.textContent='Введите не менее трёх букв или ссылку на главу.';
     else{
       results=phraseSearch(q);
       status.textContent=results.length?'Найдено стихов — '+fmt(results.length):'Такой фразы нет. Проверьте форму слов или сократите запрос.';
     }
   }
   renderHits();
 };
 const open=i=>{
   const item=results[i];if(!item)return;
   const {book,ch,v,b}=item,part=v?v+(b&&b!==v?'–'+b:''):'',y=dialog.scrollTop;
   readPassage(chapterRef(book,ch,part),!!v,()=>lookup(input.value,y,limit));
 };
 input.oninput=()=>{
   clearTimeout(job);limit=12;dialog.scrollTop=0;results=[];hits.replaceChildren();
   job=setTimeout(()=>{if(input.isConnected&&dialog.open)find()},110);
 };
 input.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();clearTimeout(job);find();open(0)}};
 hits.onclick=ev=>{
   const b=ev.target.closest('button');if(!b)return;
   if(b.dataset.query){input.value=b.dataset.query;find();return}
   if(b.id==='more-verses'){const i=limit;limit+=12;renderHits();hits.querySelector('[data-hit="'+i+'"]')?.focus();return}
   open(+b.dataset.hit);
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
