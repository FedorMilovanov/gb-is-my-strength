// A passage and a highlighted verse are different objects. Keep the four
// columns even when a detail has no counterpart in one or more accounts.
function harmonyHit(ref){
 if(!ref?.book)return null;
 for(const scene of source.harmony)for(const row of scene.rows){
   const index=row.hits.findIndex(h=>h&&books[h.ref[0]-1]===ref.book&&h.ref[1]===ref.ch&&
     (!ref.a||h.v>=ref.a&&h.v<=ref.b));
   if(index!==-1)return {scene,row,index};
 }
 return null;
}
// The catalogue, verse index and drawing must choose the same observation.
// Search named details first, then the actual wording, then the episode title.
const harmonyTerms={
 'bread.food':'хлебы умножение насыщение хлебов',
 'bread.boy':'мальчик мальчика',
 'entry.king':'осанна вход иерусалим',
 'garden.arrest':'арест взятие',
 'garden.ear':'малх',
 'cross.title':'надпись распятие царь иудейский',
 'cross.carry':'крест киринеянин',
 'tomb.news':'воскресение воскрес воскресении',
 'tomb.stone':'гроб гроба',
 'tomb.mary':'мария магдалина'
};
function harmonyByWord(value){
 const key=simplify(value);
 if(!key)return;
 let best=0,result;
 for(const scene of source.harmony)for(const row of scene.rows){
   const aliases=harmonyTerms[scene.key+'.'+row.part]||'';
   const index=row.hits.findIndex(h=>h&&simplify(h.phrase).includes(key));
   const score=aliases.split(' ').includes(key)||simplify(row.label)===key?5:
     index>=0?4:simplify(row.label).includes(key)?3:simplify(row.question).includes(key)?2:simplify(scene.title).includes(key)?1:0;
   if(score>best){
     result={scene,row,index:index<0?row.hits.findIndex(Boolean):index};
     best=score;
   }
 }
 return result;
}
function harmonyParams(q){
 const scene=source.harmony.find(s=>s.key===q.get('scene'));
 const row=scene?.rows.find(r=>r.part===q.get('part'));
 const raw=q.get('duo');
 const rawCh=(q.get('bars')||'').split('.');
 const bars=scene&&rawCh.length===4?scene.refs.map(([id,no],i)=>inRange(rawCh[i],1,books[id-1].chapters.length,no)):null;
 return {scene:scene?.key,part:row?.part,bars:bars?.some((n,i)=>n!==scene.refs[i][1])?bars.join('.'):null,duo:/^[0-3]{2}$/.test(raw)&&raw[0]!==raw[1]?raw:'03'};
}
// Comparing chapters only implies a common event if both belong to that event.
function harmonyAddress(slots,origin){
 for(const scene of source.harmony){
   const indices=slots.map(({book,no})=>scene.refs.findIndex(([id,ch])=>book===books[id-1]&&ch===no));
   if(indices.includes(-1)||indices[0]===indices[1])continue;
   const state=scene.key===origin?.scene?{...origin}:{};
   if(state.bars){
     const bars=state.bars.split('.').map(Number);
     indices.forEach(i=>bars[i]=scene.refs[i][1]);
     state.bars=bars.some((n,k)=>scene.refs[k][1]!==n)?bars.join('.'):null;
   }
   return anchor('harmony',{...state,scene:scene.key,duo:indices.join('')});
 }
 return '';
}
function harmonyIcon(key){
 const paths={
   bread:'M3 19C1 12 9 6 16 6c8 0 15 6 13 13C27 26 6 26 3 19Zm1 1q12 5 24 0M9 8l5 8-2-9m5 0 5 8-2-8M6 16l2 2m12 0 2 1',
   entry:'M5 29C13 20 17 11 27 3M10 22Q5 16 11 10l1 9m2-3q-2-9 5-12l-2 9m3-4q2-6 7-6l-1 6-7 2m-4 5 12-4q-1 6-15 7m-2 4 11-1q-3 5-13 3',
   garden:'M16 3C18 8 26 11 20 17H12C4 10 16 11 16 3ZM10 18H22v3H10Zm3 3 2 8h2l2-8M16 17q-3-3 0-6 3 3 0 6M5 7l2 2m19-2-2 2M8 3l2 2',
   cross:'M14 4h4v6h7v4h-7v14h-4V14H7v-4h7ZM4 29q12-3 24 0M4 3l5 4M28 3l-5 4M5 20l5-3m17 3-5-3',
   tomb:'M2 26h28M5 21C4 9 13 4 22 9Q29 12 29 24M15 25v-7a5 5 0 0 1 10 0v7M2 20a5 5 0 1 0 10 0 5 5 0 0 0-10 0M14 2v3M5 5l3 2m15-3-2 2'
 };
 return '<svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
}
function bindHarmony(){
 const root=$('#four-study'),all=source.harmony,settings=harmonyParams(params());
 const volumes=books.slice(39,43),max=Math.max(...volumes.flatMap(b=>b.chapters));
 const wide=Math.max(...volumes.map(b=>b.chapters.length));
 const address=harmonyHit(parseReference(search)),match=address||harmonyByWord(search);
 // One verse can supply two details. For instance John 6:9 mentions both
 // the boy and the loaves. An exact verse takes priority over an old filter.
 const prior=address&&view==='verses'?harmonyByWord(new URLSearchParams(catalogReturn()).get('q')||''):null;
 if(address&&prior?.scene===address.scene&&prior.row.hits[address.index]?.v===address.row.hits[address.index].v)
   address.row=prior.row;
 let scene=all.find(s=>s.key===settings.scene)||match?.scene||all[0];
 let row=scene.rows.find(r=>r.part===settings.part)||(match?.scene===scene&&match.row)||scene.rows[0];
 const duo=settings.duo.split('').map(Number);
 let current=settings.bars?.split('.').map(Number)||scene.refs.map(r=>r[1]);
 if(address?.row===row)root.dataset.focus=String(address.index);
 const selectors=volumes.map((b,i)=>'<option value="'+i+'">'+e(b.name)+'</option>').join('');
 const choose=(i,label)=>'<select aria-label="'+label+'" id="four-book-'+i+'">'+selectors+'</select>';
 const nav=scene=>'<button data-scene="'+scene.key+'" aria-controls="four-detail">'+harmonyIcon(scene.key)+'<span>'+scene.title+'</span></button>';
 root.innerHTML='<div class="four-scenes" role="group" aria-label="Событие">'+all.map(nav).join('')+'</div>'+
  '<div id="four-detail"><div class="four-steps" role="group" aria-label="Подробность"></div>'+
  '<div class="four-title" aria-live="polite" aria-atomic="true"><div class="kicker"></div><h2></h2></div>'+
  '<div class="four-jump" role="group" aria-label="Перейти к стихам"></div>'+
  '<div class="four-grid"></div><p class="four-note"></p></div>'+
  '<button class="textlink" id="four-reset" hidden>Вернуть отметки к событию</button>'+
  '<div class="four-tools"><div><span>Сравнить</span>'+choose(0,'Первое Евангелие')+'<span aria-hidden="true">и</span>'+choose(1,'Второе Евангелие')+'</div>'+
  '<button class="cta" id="four-open"></button><a class="textlink" id="four-stats">Сравнить главы →</a></div>'+
  '<p class="four-help">Один столбец — одна глава. Высота показывает число стихов, ромб отмечает главу с событием. Выберите столбец, чтобы прочесть другую главу.</p>'+
  '<details class="word-notes"><summary>Как сопоставлены отрывки</summary>'+
  '<p>Здесь собраны пять событий из четырёх Евангелий. Каждый вопрос относится к указанным отрывкам. Там, где автор не называет подробность, можно прочитать весь отрывок и проверить это. Порядок вопросов служит для сравнения рассказов.</p>'+
  '<p>У всех графиков одна шкала от 0 до '+max+' стихов и одинаковая ширина столбца. Длина ряда зависит от числа глав в книге. Стрелки на графике перемещают указатель, Enter открывает главу. Выбор главы на графике сохраняет исходные цитаты.</p></details>';
 const picks=[$('#four-book-0'),$('#four-book-1')],grid=$('.four-grid'),steps=$('.four-steps');
 const slots=()=>duo.map(i=>{
   const h=row.hits[i];
   return {book:volumes[i],no:scene.refs[i][1],verse:h?.v,phrase:h?simplify(h.phrase):''};
 });
 function sync(save=true){
   const changed=current.some((n,i)=>n!==scene.refs[i][1]);
   const state={scene:scene.key,part:row.part,bars:changed?current.join('.'):null,duo:duo.join('')};
   $('#four-reset').hidden=!changed;
   root.dataset.mode=JSON.stringify(state);
   if(save)replace('harmony',{...criteria(),...state});
   const i=duo[0];
   $('#compare-sources').href=$('#four-stats').href=statsFor(volumes[i].code,current[i]);
   $('#four-stats').textContent='Сравнить '+duo.map(k=>volumes[k].short+' '+current[k]).join(' и ')+' →';
   $('#four-open').textContent=slots().every(s=>s.verse)?'Читать два стиха':'Читать отрывки';
   picks.forEach((select,k)=>{
     select.value=duo[k];
     for(const option of select.options)option.disabled=+option.value===duo[1-k];
   });
 }
 function track(b,i){
   const no=scene.refs[i][1];
   const bars=b.chapters.map((n,k)=>'<i'+(k+1===no?' class="four-marker"':'')+' style="height:'+100*n/max+'%"></i>').join('');
   return '<div class="four-chart" style="--span:'+100*b.chapters.length/wide+'%;--step:'+100/b.chapters.length+'%">'+
     '<div class="four-scale"><div class="four-bars" aria-hidden="true">'+bars+'</div>'+
     '<input type="range" min="1" max="'+b.chapters.length+'" value="'+current[i]+'" data-four-range="'+i+'" aria-label="'+e(b.name)+' · глава"></div>'+
     '<button class="four-chapter" data-four-chapter="'+i+'"></button></div>';
 }
 function card(b,i){
   const ref=scene.refs[i],h=row.hits[i];
   const body=h?'<button class="four-verse" data-four-read="'+i+'">'+e(h.ref[2])+' <span aria-hidden="true">→</span></button>'+
     '<blockquote>'+highlightWords(chapterText(b,ref[1])[h.v-1],simplify(h.phrase))+'</blockquote>':
     '<div class="four-missing"><span aria-hidden="true">◇</span>Эта подробность в отрывке не упомянута.</div>';
   return '<section tabindex="-1" data-four-card="'+i+'" aria-label="'+e(b.name)+'"><div class="four-name"><h3>'+e(b.name)+'</h3>'+
     '<small>'+chapters(b.chapters.length)+'</small></div>'+track(b,i)+'<div class="four-body">'+body+'</div>'+
     '<button class="four-range" data-four-passage="'+i+'"><span>Весь отрывок</span><strong>'+e(ref[2])+' →</strong></button></section>';
 }
 function showChapter(i,n){
   const col=grid.children[i],b=volumes[i],label='Глава '+n+' · '+verses(b.chapters[n-1]);
   col.querySelectorAll('.four-bars i').forEach((el,j)=>el.classList.toggle('four-hot',n===j+1));
   col.querySelector('input').setAttribute('aria-valuetext',label);
   const button=col.querySelector('.four-chapter');
   button.textContent=label+' →';
   button.setAttribute('aria-label',b.name+' · '+label+' · Читать');
 }
 function draw(){
   for(const el of root.querySelectorAll('[data-scene]'))el.setAttribute('aria-pressed',el.dataset.scene===scene.key);
   for(const el of steps.children)el.setAttribute('aria-pressed',el.dataset.part===row.part);
   $('.four-title .kicker').textContent=scene.title+' · '+(scene.rows.indexOf(row)+1)+' из '+scene.rows.length;
   $('.four-title h2').textContent=row.question;
   $('.four-note').textContent=row.note;
   $('.four-jump').innerHTML=row.hits.map((h,i)=>h?'<button data-four-jump="'+i+'">'+e(h.ref[2])+' ↓</button>':'').join('');
   grid.innerHTML=volumes.map(card).join('');
   volumes.forEach((b,i)=>showChapter(i,current[i]));
   sync();
 }
 function drawSteps(){
   steps.innerHTML=scene.rows.map(r=>'<button data-part="'+r.part+'" aria-controls="four-detail">'+e(r.label)+'</button>').join('');
   draw();
 }
 picks.forEach((el,i)=>el.onchange=()=>{
   if(+el.value!==duo[1-i])duo[i]=+el.value;
   sync();
 });
 grid.oninput=ev=>{
   const el=ev.target;
   if(!el.hasAttribute('data-four-range'))return;
   const i=+el.dataset.fourRange;
   current[i]=+el.value;
   showChapter(i,current[i]);sync(false);
 };
 grid.onchange=ev=>{if(ev.target.hasAttribute('data-four-range'))sync()};
 root.onkeydown=ev=>{
   if(ev.altKey||ev.ctrlKey||ev.metaKey||ev.shiftKey)return;
   const el=ev.target;
   if(ev.key==='Enter'&&el.hasAttribute('data-four-range')){
     ev.preventDefault();grid.children[+el.dataset.fourRange].querySelector('.four-chapter').click();
   }
   if(!el.matches('[data-scene],[data-part]')||!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
   ev.preventDefault();
   const siblings=[...el.parentElement.children],i=siblings.indexOf(el);
   const k=ev.key==='Home'?0:ev.key==='End'?siblings.length-1:(i+siblings.length+(ev.key==='ArrowRight'?1:-1))%siblings.length;
   siblings[k].focus();
 };
 root.onclick=ev=>{
   const el=ev.target.closest('button');
   if(!el)return;
   const d=el.dataset;
   if(d.scene){
     if(scene.key!==d.scene){scene=all.find(s=>s.key===d.scene);row=scene.rows[0];current=scene.refs.map(r=>r[1]);drawSteps()}
   }else if(d.part){
     row=scene.rows.find(r=>r.part===d.part);draw();
   }else if(d.fourJump!=null){
     const card=grid.children[+d.fourJump];
     card.querySelector('.four-verse').focus({preventScroll:true});
     card.scrollIntoView({block:'start'});
   }else if(el.id==='four-reset'){
     current=scene.refs.map(r=>r[1]);draw();grid.querySelector('input').focus();
   }else if(d.fourRead!=null){
     const h=row.hits[+d.fourRead];readPassage(h.ref,true,null,simplify(h.phrase));
   }else if(d.fourPassage!=null)readPassage(scene.refs[+d.fourPassage]);
   else if(d.fourChapter!=null){
     const i=+d.fourChapter;
     readPassage(chapterRef(volumes[i],+grid.children[i].querySelector('input').value));
   }else if(el.id==='four-open'){
     const selected=slots();
     if(selected.every(s=>s.verse))readTogether(selected);
     else readTogether(selected.map(({book,no})=>({book,no})),true,duo.map(i=>scene.refs[i]));
   }
 };
 drawSteps();
}
