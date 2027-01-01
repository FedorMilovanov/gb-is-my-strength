// A curve is a psalm / book relation. It can contain several actual verse pairs.
// All operations remain available as ordinary buttons, including in the list.
const compactEchoes=()=>matchMedia('(max-width:950px)').matches;
function echoCounts(){
 const pairs=source.echoes;
 return new Set(pairs.map(r=>r.left.ref[2])).size+' псалмов · '+new Set(pairs.map(r=>r.right.ref[0])).size+' книг · '+pairs.length+' пар стихов';
}
function echoParams(q){
 return {link:source.echoes.find(r=>r.key===q.get('link'))?.key,
   axis:q.get('axis')==='book'?'book':null,layout:q.get('layout')==='list'?'list':null};
}
function bindEchoes(){
 const box=$('#echo-study'),pairs=source.echoes,settings=echoParams(params());
 const ps=r=>r.left.ref[2],id=r=>r.right.ref[0];
 const left=distinct(pairs.map(ps)),right=distinct(pairs.map(id)).sort((a,b)=>a-b);
 const ref=parseReference(search),key=simplify(search);
 const bookMatch=r=>!sourceBook||[r.left,r.right].some(x=>books[x.ref[0]-1].code===sourceBook);
 const refMatch=r=>ref?.book&&[r.left,r.right].some(x=>books[x.ref[0]-1]===ref.book&&
   x.ref[1]===ref.ch&&(!ref.a||(x.verse>=ref.a&&x.verse<=ref.b)));
 const subject=r=>key&&simplify([r.topic,r.left.phrase,r.right.phrase,books[id(r)-1].name].join(' ')).includes(key);
 const hit=pairs.find(r=>bookMatch(r)&&refMatch(r))||pairs.find(refMatch);
 let chosen=pairs.find(r=>r.key===settings.link)||hit||pairs.find(r=>bookMatch(r)&&subject(r))||
   (sourceBook&&pairs.find(bookMatch))||pairs.find(r=>r.key==='JHN.2.17');
 let byBook=settings.link?!!settings.axis:!!(hit&&ref.book.code!=='PSA'||!hit&&sourceBook&&sourceBook!=='PSA');
 let list=!!settings.layout;
 const related=()=>pairs.filter(r=>byBook?id(r)===id(chosen):ps(r)===ps(chosen));
 const pairTitle=r=>ps(r)+' → '+r.right.ref[2];
 const passage=x=>({book:books[x.ref[0]-1],no:x.ref[1],verse:x.verse,phrase:x.phrase});
 const position=(index,total)=>500*(index+.5)/total;
 const paths=[];
 left.forEach((label,i)=>right.forEach((book,j)=>{
   if(!pairs.some(r=>ps(r)===label&&id(r)===book))return;
   const a=position(i,left.length),b=position(j,right.length);
   paths.push({i,j,d:'M0 '+a+' C175 '+a+' 125 '+b+' 300 '+b});
 }));
 const endpoints=(items,isBook)=>items.map((k,i)=>{
   const group=pairs.filter(r=>(isBook?id(r):ps(r))===k),book=isBook&&books[k-1];
   const title=isBook?book.name:ps(group[0]),hint=isBook?book.short:group[0].topic;
   const name=title+(isBook?'':'. '+hint)+'. '+group.length+' '+word(group.length,'пара','пары','пар');
   return '<button type="button" data-echo-'+(isBook?'book':'ps')+'="'+i+'" aria-label="'+e(name)+'" aria-controls="echo-reading">'+
    (isBook?'<strong>'+e(title)+'</strong><span class="echo-short">'+e(hint)+'</span><small>'+group.length+'</small>':
      '<strong>'+e(title)+'</strong><span class="echo-topic">'+e(hint)+'</span>')+'</button>';
 }).join('');
 const rows=pairs.map((r,i)=>'<button data-echo-row="'+i+'" aria-label="'+e(pairTitle(r))+'">'+
  '<span>'+e(ps(r))+'</span><span>'+e(r.topic)+'</span><span aria-hidden="true">→</span><strong>'+e(r.right.ref[2])+'</strong></button>').join('');
 box.innerHTML='<div class="echo-tools"><span>'+echoCounts()+'</span><div role="group" aria-label="Вид подборки">'+
   '<button data-echo-layout="map">Схема</button><button data-echo-layout="list">Список</button></div></div>'+
   '<div class="echo-frame"><section class="echo-map" aria-label="Связи между Псалтирью и Новым Заветом">'+
   '<div class="echo-labels"><span>Псалтирь</span><svg width="20" height="20" aria-hidden="true"><use href="#star" x="10" y="10"/></svg><span>Новый Завет</span></div>'+
   '<div class="echo-net"><div class="echo-ps">'+endpoints(left,false)+'</div><svg class="echo-lines" aria-hidden="true" viewBox="0 0 300 500" preserveAspectRatio="none"></svg>'+
   '<div class="echo-nt">'+endpoints(right,true)+'</div></div>'+
   '<div class="echo-legend"><span>Выбранная пара</span><span>Другие связи</span><span>Число пар в книге</span></div></section>'+
   '<section class="echo-list" aria-label="Все пары стихов" hidden>'+rows+'</section>'+
   '<section id="echo-reading" class="echo-proof" tabindex="-1" aria-label="Сопоставление стихов">'+
   '<div class="echo-head"><button data-echo-go="-1" aria-label="Предыдущая пара">←</button><span aria-live="polite" aria-atomic="true"></span>'+
   '<button data-echo-go="1" aria-label="Следующая пара">→</button></div>'+
   '<div class="echo-text"></div><div class="echo-choices"></div>'+
   '<div class="echo-actions"><button class="cta" id="echo-pair">Читать рядом</button><button class="textlink" id="echo-return">К схеме ↑</button></div></section></div>'+
   '<details class="word-notes"><summary>Как читать схему и сверять ссылки</summary>'+
   '<p>Здесь собраны отдельные цитаты и параллельные места. Линия соединяет стих псалма с книгой, в которой звучат его слова. Если в одной книге таких мест несколько, их объединяет одна линия. Числа рядом с книгами относятся только к этой подборке.</p>'+
   '<p>Нажмите на ссылку над стихом, чтобы прочесть всю главу. Выделение помогает сопоставить фразы, даже когда слова или их порядок различаются. Стрелки перебирают все пары по порядку псалмов.</p>'+
   '<p>Использована нумерация Синодального перевода. Например, Пс 117:22 в ряде других изданий обозначен как Пс 118:22. Иногда цитата продолжается за пределами выбранного стиха.</p></details>';
 const map=$('.echo-map'),table=$('.echo-list'),proof=$('.echo-proof'),options=$('.echo-choices');
 const psButtons=[...box.querySelectorAll('[data-echo-ps]')],ntButtons=[...box.querySelectorAll('[data-echo-book]')];
 const listButtons=[...box.querySelectorAll('[data-echo-row]')];
 const pressed=(el,state)=>el.setAttribute('aria-pressed',String(state));
 function showMap(){
   const i=left.indexOf(ps(chosen)),j=right.indexOf(id(chosen)),group=related();
   for(const [items,isBook] of [[psButtons,false],[ntButtons,true]])items.forEach((el,k)=>{
     const current=k===(isBook?j:i);
     pressed(el,current);
     el.classList.toggle('linked',!current&&group.some(r=>isBook?id(r)===right[k]:ps(r)===left[k]));
   });
   const strength=p=>p.i===i&&p.j===j?2:(byBook?p.j===j:p.i===i)?1:0;
   $('.echo-lines').innerHTML=paths.slice().sort((a,b)=>strength(a)-strength(b)).map(p=>
     '<path vector-effect="non-scaling-stroke" class="echo-l'+strength(p)+'" d="'+p.d+'"/>').join('');
 }
 function verseBlock(x,k){
   const {book,no,verse,phrase}=passage(x);
   return '<div class="echo-verse"><button data-echo-read="'+k+'" aria-label="Читать в контексте · '+e(x.ref[2])+'">'+e(x.ref[2])+
     '<span aria-hidden="true"> ↗</span></button><blockquote>'+highlightWords(chapterText(book,no)[verse-1],phrase)+'</blockquote></div>';
 }
 function renderPair(scroll=false){
   const n=pairs.indexOf(chosen),group=related(),previous=document.activeElement;
   const state={link:chosen.key,axis:byBook?'book':null,layout:list?'list':null};
   box.dataset.mode=JSON.stringify(state);
   replace('echoes',{...criteria(),...state});
   $('#compare-sources').href=statsFor('PSA',chosen.left.ref[1]);
   map.hidden=list;table.hidden=!list;
   for(const b of box.querySelectorAll('[data-echo-layout]'))pressed(b,(b.dataset.echoLayout==='list')===list);
   listButtons.forEach((b,k)=>pressed(b,n===k));
   if(list){
     const row=listButtons[n],y=row.getBoundingClientRect().top-table.getBoundingClientRect().top;
     if(y<0||y+row.offsetHeight>table.clientHeight)table.scrollTop+=y-(table.clientHeight-row.offsetHeight)/2;
   }else showMap();
   $('.echo-head span').textContent=pad(n+1)+' / '+pairs.length+'  ·  '+pairTitle(chosen);
   $('.echo-text').innerHTML='<h2>'+e(chosen.topic)+'</h2>'+verseBlock(chosen.left,0)+verseBlock(chosen.right,1)+'<p>'+e(chosen.note)+'</p>';
   options.innerHTML=group.length===1?'':'<p>'+(byBook?'В этой книге':'Из этого стиха')+'</p>'+
     group.map(r=>'<button data-echo-link="'+pairs.indexOf(r)+'" aria-pressed="'+(r===chosen)+'">'+e(byBook?pairTitle(r):r.right.ref[2])+'</button>').join('');
   if(previous?.hasAttribute('data-echo-link'))options.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
   $('#echo-return').textContent=list?'К списку ↑':'К схеме ↑';
   if(scroll&&compactEchoes()){
     proof.focus({preventScroll:true});proof.scrollIntoView({block:'start'});
   }
 }
 $('#echo-pair').onclick=()=>readTogether([chosen.left,chosen.right].map(passage));
 $('#echo-return').onclick=()=>{
   const to=list?listButtons[pairs.indexOf(chosen)]:byBook?ntButtons[right.indexOf(id(chosen))]:psButtons[left.indexOf(ps(chosen))];
   to.focus({preventScroll:true});$('.echo-tools').scrollIntoView({block:'start'});
 };
 // Vertical keys stay in the current column. Left and right keep their
 // gallery meaning except on the two controls that cycle through pairs.
 box.addEventListener('keydown',ev=>{
   if(ev.ctrlKey||ev.altKey||ev.metaKey||ev.shiftKey)return;
   const el=ev.target;
   if(el.hasAttribute('data-echo-go')&&['ArrowLeft','ArrowRight'].includes(ev.key)){
     ev.preventDefault();
     box.querySelector('[data-echo-go="'+(ev.key==='ArrowRight'?1:-1)+'"]').click();
     return;
   }
   const column=[listButtons,psButtons,ntButtons].find(items=>items.includes(el));
   if(!column||!['ArrowUp','ArrowDown','Home','End'].includes(ev.key))return;
   ev.preventDefault();
   const k=ev.key==='Home'?0:ev.key==='End'?column.length-1:column.indexOf(el)+(ev.key==='ArrowUp'?-1:1);
   column[Math.min(column.length-1,Math.max(0,k))].focus();
 });
 box.addEventListener('click',ev=>{
   const button=ev.target.closest('button');
   if(!button)return;
   const d=button.dataset;
   if(d.echoRead!=null){
     const x=+d.echoRead?chosen.right:chosen.left;
     readPassage(x.ref,true,null,x.phrase);return;
   }
   if(d.echoLayout)list=d.echoLayout==='list';
   else if(d.echoGo)chosen=pairs[(pairs.indexOf(chosen)+pairs.length+(+d.echoGo))%pairs.length];
   else if(d.echoRow!=null){chosen=pairs[+d.echoRow];byBook=false}
   else if(d.echoLink!=null)chosen=pairs[+d.echoLink];
   else if(d.echoBook!=null||d.echoPs!=null){
     byBook=d.echoBook!=null;
     const options=pairs.filter(r=>byBook?id(r)===right[+d.echoBook]:ps(r)===left[+d.echoPs]);
     chosen=options.includes(chosen)?chosen:options.find(r=>byBook?ps(r)===ps(chosen):id(r)===id(chosen))||options[0];
   }else return;
   renderPair(d.echoBook!=null||d.echoPs!=null||d.echoRow!=null);
 });
 renderPair();
}
