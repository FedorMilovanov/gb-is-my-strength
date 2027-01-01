// Occurrences, in the reading order of each Gospel. Matching a spelling is
// deliberately independent of person identifiers or proposed family edges.
const nameStops=[
 ['Авраам',1,56,'От Авраама до Давида оба автора приводят одни и те же четырнадцать имён в противоположном порядке.'],
 ['Давид',14,43,'У Матфея после Давида стоит Соломон. У Луки перед Давидом назван Нафан. Обратите внимание на направление чтения.','david'],
 ['Соломон и Нафан',15,42,'Сравните, как каждый евангелист продолжает линию Давида. Оба сына упомянуты в 1 Пар 3:5.','david'],
 ['Салафииль',30,22,'У Матфея Зоровавель идёт сразу после Салафииля, у Луки сразу перед ним. Сравните имена по обе стороны этой пары.','exile'],
 ['Иосиф',41,2,'Матфей называет Иосифа мужем Марии. У Луки при первом упоминании Иосифа стоят слова «как думали».','josephs'],
 ['Иисус Христос',42,1,'Матфей завершает перечень Иисусом Христом. Лука с Иисуса начинает и ведёт родословие к Адаму.']
];
function gospelLists(){
 return source.sequences.map(({occurrences},side)=>({
   title:side?'Лука':'Матфей',book:getBook(side?'LUK':'MAT'),no:side?3:1,items:occurrences
 }));
}
function nameMatches(value){
 const key=simplify(value),ref=parseReference(value);
 if(!key||ref?.error||(ref&&!ref.a))return [];
 const hits=[];
 for(const [side,{items,book,no}] of gospelLists().entries()){
   items.forEach((item,k)=>{
     if(ref){
       const v=+item.ref.split(':')[1];
       if(ref.book!==book||ref.ch!==no||v<ref.a||v>ref.b)return;
     }else if(![item.name,item.sourceForm].some(s=>simplify(s).split(' ').some(t=>t.startsWith(key))||simplify(s).startsWith(key)))return;
     hits.push({side,n:k+1,item});
   });
 }
 return hits;
}
function namePositions(raw){
 if(!/^\d{1,2}\.\d{1,2}$/.test(raw))return null;
 const pair=raw.split('.').map(Number);
 return pair.every((n,i)=>n>=1&&n<=source.sequences[i].occurrences.length)?pair:null;
}
function selectionState(p){
 const state={...criteria(),pick:highlight+1||null};
 if(p.slug==='gospels'){
   const data=$('#name-study')?.dataset;
   state.line=data?.line||namePositions(params().get('line'))?.join('.');
   state.side=data?.side;
 }
 return state;
}
function connectNames(p){
 const paths={josephs:['41.2','41.8','41.17','41.36'],cainan:['14.64','14.73'],david:['15.42','15.42'],exile:['30.22','31.21']};
 const points=paths[p.slug];
 if(!points)return;
 const line=points[highlight]||points[0],parts=namePositions(line);
 const i=p.slug==='david'||p.slug==='exile'?Number(highlight===1):1;
 const item=source.sequences[i].occurrences[parts[i]-1];
 let a=$('.open-name-list');
 if(!a){
   a=document.createElement('a');
   a.className='open-name-list noprint';
   $('.refs').after(a);
 }
 a.href=anchor('gospels',{line,side:i});
 a.textContent='Весь перечень · '+item.name+' · '+item.ref+' →';
}
function nameStudy(){
 const panes=gospelLists().map(({title,items},i)=>{
   const arrow=(step,icon)=>'<button data-step="'+step+'"><span aria-hidden="true">'+icon+'</span><small></small></button>';
   const options=items.map((item,k)=>'<option value="'+(k+1)+'">'+(k+1)+' · '+e(item.name)+' · '+e(item.ref)+'</option>').join('');
   const ticks=items.map((item,k)=>'<i'+((k+1)%5===0?' class="fifth"':'')+'></i>').join('');
   return '<section class="name-pane" aria-label="'+title+'"><div class="name-head"><h2>'+title+'</h2><span></span></div>'+
     '<div class="name-limits"><span>'+e(items[0].name)+'</span><i></i><span>'+e(items.at(-1).name)+'</span></div>'+
     '<div class="name-track"><div aria-hidden="true">'+ticks+'</div><input type="range" min="1" max="'+items.length+'" step="1" aria-label="'+title+' · Место в родословии"></div>'+
     '<div class="name-steps">'+arrow(-1,'‹')+'<label><strong></strong><select aria-label="'+title+' · Выбрать имя">'+options+'</select></label>'+arrow(1,'›')+'</div>'+
     '<div class="name-source" aria-live="polite" aria-atomic="true"><button></button><blockquote></blockquote></div>'+
     '<div class="namesakes"></div></section>';
 }).join('');
 return '<section id="name-study" class="noprint" aria-label="Имена в двух Евангелиях">'+
   '<div class="name-tools"><div class="name-stops">'+nameStops.map(([label,a,b])=>'<button data-stop="'+a+'.'+b+'">'+label+'</button>').join('')+'</div>'+
   '<input type="search" id="name-query" aria-label="Найти имя или стих в родословиях" autocomplete="off" maxlength="60" placeholder="Имя или стих"></div>'+
   '<div id="name-hits" hidden></div><div class="name-pair">'+panes+'</div>'+
   '<div class="name-observation"></div><button id="names-together" class="btn">Читать оба стиха рядом</button></section>';
}
function bindNames(){
 const root=$('#name-study'),input=$('#name-query'),results=$('#name-hits');
 const lists=gospelLists(),panes=[...root.querySelectorAll('.name-pane')];
 const raw=namePositions(params().get('line')),pair=raw||[14,43];
 const hits=nameMatches(search);
 if(raw&&/^[01]$/.test(params().get('side')))root.dataset.side=params().get('side');
 if(hits.length){
   input.value=search;
   if(!raw)for(const side of [0,1]){
     const first=hits.find(h=>h.side===side);
     if(first)pair[side]=first.n;
   }
 }
 const current=i=>lists[i].items[pair[i]-1];
 const address=i=>+current(i).ref.split(':')[1];
 const resultButton=({side,n,item})=>'<button data-occurrence="'+side+'.'+n+'">'+e(item.name)+' <span>'+e(item.ref)+' · № '+n+'</span></button>';
 function find(){
   const key=input.value.trim(),matches=nameMatches(key);
   results.hidden=!key;
   results.classList.toggle('few',matches.length>0&&matches.length<=6);
   results.scrollTop=0;
   results.innerHTML=!key?'':matches.length?'<span role="status">'+matches.length+' '+word(matches.length,'совпадение','совпадения','совпадений')+'</span>'+matches.map(resultButton).join(''):
     '<span role="status">В этих двух перечнях совпадений нет. Попробуйте «Иосиф» или «Лк 3:31».</span>';
   markHits();
 }
 function markHits(){
   results.querySelectorAll('button').forEach(b=>{
     const [side,n]=b.dataset.occurrence.split('.').map(Number);
     b.setAttribute('aria-pressed',String(pair[side]===n));
   });
 }
 function paint(i){
   const pane=panes[i],{title,items,book,no}=lists[i],n=pair[i],item=current(i);
   const count=n+' из '+items.length;
   pane.querySelector('.name-head span').textContent=count;
   const slider=pane.querySelector('input');
   slider.value=n;
   slider.setAttribute('aria-valuetext',item.name+', '+count+', '+item.ref);
   pane.querySelectorAll('.name-track i').forEach((tick,k)=>tick.classList.toggle('here',k+1===n));
   pane.querySelector('select').value=n;
   pane.querySelector('strong').textContent=item.name;
   pane.querySelector('strong').classList.toggle('long-name',item.name.length>11);
   pane.querySelectorAll('[data-step]').forEach(b=>{
     const delta=+b.dataset.step,near=items[n-1+delta];
     b.disabled=!near;
     b.setAttribute('aria-label',title+' · '+(delta<0?'Предыдущее имя':'Следующее имя')+(near?' · '+near.name:''));
     b.querySelector('small').textContent=near?.name||'';
   });
   const link=pane.querySelector('.name-source button');
   link.textContent=item.ref;
   link.setAttribute('aria-label',item.ref+' · Открыть в главе');
   pane.querySelector('blockquote').innerHTML=highlightWords(chapterText(book,no)[address(i)-1],simplify(item.sourceForm));
   const other=items.flatMap((o,k)=>o.name===item.name&&k+1!==n?
     ['<button data-occurrence="'+i+'.'+(k+1)+'" aria-label="'+e(o.name)+' · '+e(o.ref)+'">№ '+(k+1)+'</button>']:[]);
   pane.querySelector('.namesakes').innerHTML=other.length?'<span>То же имя</span>'+other.join(''):'';
 }
 function refresh(save=true){
   const key=pair.join('.');
   root.dataset.line=key;
   root.querySelectorAll('[data-stop]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.stop===key)));
   const stop=nameStops.find(([,a,b])=>key===a+'.'+b);
   const text=stop?.[3]||(pair[0]+pair[1]===57&&pair[0]<=14?
     'Между Авраамом и Давидом эти имена идут в обратном порядке. Сравните соседние имена.':
     'Цифры показывают место имени в каждом перечне. По одному совпадению имён нельзя установить, что речь идёт об одном человеке.');
   const more=stop?.[4]||(current(1).name==='Каинан'?'cainan':current(1).name==='Иосиф'?'josephs':null);
   const pick=more==='josephs'?[2,8,17,36].indexOf(pair[1])+1:more==='cainan'?[64,73].indexOf(pair[1])+1:0;
   root.querySelector('.name-observation').innerHTML=e(text)+(more?' <a href="'+anchor(more,{pick:pick||null})+'">'+e(bySlug(more).title)+' →</a>':'');
   markHits();
   if(save)replace(active.slug,selectionState(active));
   const [id,ch]=primaryReference(active);
   $('#compare-sources').href=statsFor(books[id-1].code,ch);
 }
 function move(i,n){
   if(!lists[i].items[n-1])return;
   root.dataset.side=i;
   pair[i]=n;paint(i);refresh();
 }
 panes.forEach((pane,i)=>{
   const slider=pane.querySelector('input'),select=pane.querySelector('select');
   slider.oninput=()=>move(i,+slider.value);
   select.onchange=()=>move(i,+select.value);
   pane.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{
     move(i,pair[i]+Number(b.dataset.step));
     if(b.disabled)select.focus({preventScroll:true});
   });
   pane.querySelector('.name-source button').onclick=()=>readPassage(chapterRef(lists[i].book,lists[i].no,address(i)),true,null,simplify(current(i).sourceForm));
   paint(i);
 });
 input.oninput=find;
 input.onkeydown=ev=>{
   if(ev.key==='Enter')results.querySelector('button')?.click();
   if(ev.key==='Escape'){ev.stopPropagation();input.value='';find()}
 };
 root.onclick=ev=>{
   const b=ev.target.closest('button');
   if(b?.dataset.occurrence){
     const [i,n]=b.dataset.occurrence.split('.').map(Number);
     move(i,n);
     panes[i].querySelector('select').focus({preventScroll:true});
     panes[i].scrollIntoView({block:'nearest'});
   }
   if(b?.dataset.stop){
     delete root.dataset.side;
     input.value='';find();
     b.dataset.stop.split('.').forEach((n,i)=>{pair[i]=+n;paint(i)});
     refresh();
     const pairBox=root.querySelector('.name-pair');
     if(pairBox.getBoundingClientRect().bottom>innerHeight)pairBox.scrollIntoView({block:'start'});
   }
 };
 $('#names-together').onclick=()=>readTogether(lists.map(({book,no},i)=>({book,no,verse:address(i),phrase:simplify(current(i).sourceForm)})));
 find();refresh(Boolean(hits.length&&!raw));
}
