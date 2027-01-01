// The overview uses the same verse numbering as the interactive map.
function psalmLyre(){
 const lines=Array.from({length:9},(_,i)=>{
   const x=52+9*i,y=39+Math.cos((i-4)*.36)*3;
   return '<path d="M'+x+' '+y+' L'+(66+i*5.5)+' 112" stroke-width=".95"/><circle cx="'+x+'" cy="'+(y-2)+'" r="1.55"/>';
 }).join('');
 const arm='<path d="M69 118C45 99 55 74 35 50Q17 28 31 16C39 9 49 17 45 24Q42 29 38 25Q36 22 39 21C30 19 29 32 41 45C61 68 55 96 76 112Z" fill="currentColor" fill-opacity=".09"/>'+
  '<path d="M35 17C24 28 39 44 44 52Q55 70 56 85M44 59l7-3m-5 7 7-3m-5 7 7-3M35 35Q56 38 88 39M37 39Q64 43 88 43"/>';
 return '<svg class="ps-lyre" viewBox="0 0 176 144" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+
  '<circle cx="88" cy="73" r="62" stroke-width=".75" opacity=".36"/><circle cx="88" cy="73" r="56" stroke-width=".8" opacity=".56" stroke-dasharray=".1 4"/>'+
  '<path d="M88 4l2.4 8L98 15l-7.6 2.4L88 26l-2.4-8.6L78 15l7.6-3Z" fill="currentColor" stroke="none"/>'+
  lines+arm+'<g transform="translate(176) scale(-1 1)">'+arm+'</g>'+
  '<path d="M57 96Q88 107 119 96L111 124Q88 132 65 124Z" fill="#183641"/>'+
  '<path d="M59 100Q88 110 117 100M64 120Q88 128 112 120M70 111h36M72 115h32M68 126l-3 5h46l-3-5"/>'+
  '<path d="M24 69l3 5-3 5-3-5zm128 0 3 5-3 5-3-5z" fill="currentColor"/></svg>';
}
function psalmBranch(book,ch,v){
 if(book.code!=='PSA'||![116,118].includes(ch))return [];
 const group=source.psalm.groups[Math.floor((v-1)/8)];
 return [{pick:ch===116?1:2,direct:true,label:ch===116?(v===1?'Призыв к хвале':'Основание для хвалы'):
   'Строфа '+(1+(group.first-1)/8)+' · '+group.name}];
}
function psalmScreen(){
 const {groups,terms}=source.psalm,book=getBook('PSA');
 const small=chapterText(book,116);
 const strip=groups.map(({letter,name,first},g)=>{
   const label=name+' · Пс 118:'+first+'–'+(first+7);
   return '<div class="ps-column" role="group" aria-label="'+label+'"><button data-initial="'+g+'" title="'+label+'" aria-label="Начало строфы '+label+'" tabindex="-1"><span lang="he">'+letter+'</span></button>'+
    Array.from({length:8},(_,k)=>'<button data-ps-v="'+(first+k)+'" aria-pressed="false" tabindex="-1" aria-label="Пс 118:'+(first+k)+'" title="Пс 118:'+(first+k)+'"></button>').join('')+
    '<span class="ps-start" aria-hidden="true">'+first+'</span></div>';
 }).join('');
 const option=(value,label)=>'<option value="'+value+'">'+label+'</option>';
 const step=(delta,label)=>'<button class="ps-step" data-ps-step="'+delta+'" aria-label="'+label+'">'+(delta<0?'←':'→')+'</button>';
 return '<section id="ps-study" class="noprint" aria-label="Сравнить псалмы 116 и 118">'+
  '<div class="ps-board"><section class="ps-brief"><div class="ps-small-title">'+psalmLyre()+
  '<div><h2>Псалом 116</h2><p>2 стиха</p></div></div>'+
  '<div class="ps-verses">'+small.map((line,i)=>'<button data-ps-short="'+(i+1)+'" aria-label="Выбрать Пс 116:'+(i+1)+'. '+e(line)+'"><b>'+(i+1)+'</b><span>'+e(line)+'</span></button>').join('')+'</div>'+
  '<button class="textlink" id="ps-read-short">Читать псалом 116 →</button></section>'+
  '<section class="ps-long"><div class="ps-title"><h2>Псалом 118</h2><p id="ps-size">22 строфы × 8 стихов</p></div>'+
  '<div class="ps-filters" role="group" aria-label="Подсветить стихи со словом">'+[['','Все стихи'],...terms.map(t=>[t.key,t.title])].map(([key,title])=>'<button data-ps-term="'+key+'">'+title+'</button>').join('')+'</div>'+
  '<div class="ps-map" role="group" aria-label="176 стихов. Вверх и вниз по стихам, влево и вправо по строфам.">'+strip+'</div>'+
  '<div class="ps-key"><span id="ps-count" aria-live="polite"></span><button class="textlink" id="ps-how">Как читать схему</button></div></section></div>'+
  '<div class="ps-proof"><section class="ps-long-text" aria-label="Выбранный стих"><div class="ps-nav">'+step(-1,'Предыдущий стих')+
  '<label>Пс 118:<select id="ps-verse" aria-label="Стих псалма 118">'+Array.from({length:176},(_,i)=>option(i+1,i+1)).join('')+'</select></label>'+
  step(1,'Следующий стих')+'<span id="ps-place"></span></div>'+
  '<blockquote id="ps-line" aria-live="polite"></blockquote>'+
  '<div class="ps-reads"><button id="ps-evidence" class="textlink">В псалме →</button><button id="ps-pair" class="textlink"></button></div></section>'+
  '<section class="ps-stanza"><div class="ps-letter" lang="he" dir="rtl" aria-hidden="true"></div>'+
  '<div><label><select id="ps-group" aria-label="Строфа псалма 118">'+groups.map((g,i)=>option(i,'Строфа '+(i+1)+' · '+g.name)).join('')+'</select></label>'+
  '<p id="ps-example"></p><button class="textlink" id="ps-eight"></button></div></section></div>'+
  '<div class="ps-legend"><p>Каждый столбец — одна строфа. В еврейском тексте все восемь её стихов начинаются с одной буквы. В русском переводе первые буквы могут быть разными.</p>'+
  '<button class="textlink" id="ps-return">К выбранному стиху на схеме ↑</button></div></section><div class="ps-print"></div>';
}
function psalmMethod(){
 const list=source.psalm.terms.map(t=>'<li><b>'+t.title+'</b> — '+t.words.join(', ')+'.</li>').join('');
 modal('Как читать схему','<div class="ps-method"><p>В этом издании самый короткий псалом состоит из двух стихов. Призыв к хвале в Пс 116:1 продолжается объяснением в Пс 116:2. В самом длинном псалме 176 стихов, в 88 раз больше.</p>'+
 '<h3>От алеф до тав</h3><p>В Пс 118 каждая строфа начинается с новой буквы еврейского алфавита. Так устроен алфавитный акростих. В еврейской нумерации это <a href="https://mechon-mamre.org/p/pt/pt26b9.htm" target="_blank" rel="noopener noreferrer">псалом 119 ↗</a>. Первое слово каждой строфы приведено по еврейскому тексту Mechon Mamre.</p>'+
 '<p>Здесь столбцы идут слева направо по номерам стихов. Внутри столбца читайте сверху вниз. Число под ним указывает первый стих. Еврейские слова читаются справа налево.</p>'+
 '<h3>Как найти повторы</h3><p>Выберите слово над схемой. Светлые ромбы покажут стихи, где оно встречается. Золотой ромб указывает открытый стих. Стрелки под схемой переходят между найденными стихами. Если выбрать стих без этого слова, снова откроется весь псалом.</p>'+
 '<p>Поиск ведётся в Синодальном переводе. Один стих считается один раз. Учитываются следующие формы.</p><ul>'+list+'</ul><p>Клавиши ↑ и ↓ перемещают выбор на один стих, ← и → — на восемь стихов. Home и End открывают начало и конец псалма.</p></div>','scripture');
}

function bindPsalm(){
 const {terms,groups}=source.psalm;
 const root=$('#ps-study'),map=$('.ps-map'),proof=$('.ps-proof'),book=getBook('PSA');
 const text=chapterText(book,118),small=chapterText(book,116);
 const args=params(),ref=parseReference(search);
 const cols=[...map.querySelectorAll('.ps-column')],cells=[...map.querySelectorAll('[data-ps-v]')];
 let drawnVerse=0,drawnFilter;
 const shortBtns=[...root.querySelectorAll('[data-ps-short]')];
 const focusShort=ref?.ch===116||highlight===0;
 let short=inRange(args.get('pss'),1,2,ref?.ch===116&&ref.a?ref.a:1);
 let v=inRange(args.get('psv'),1,176,ref?.ch===118&&ref.a?ref.a:1);
 const keyword=simplify(search);
 const letter=groups.find(g=>g.name.toLowerCase()===keyword);
 if(letter&&!args.has('psv'))v=letter.first;
 let term=terms.find(t=>t.key===args.get('mask')||(!args.has('mask')&&!args.has('psv')&&t.words.includes(keyword)));
 if(term&&!term.hits.some(h=>h.v===v)){
   if(args.has('psv')||ref?.a)term=null;
   else v=term.hits[0].v;
 }
 const current=()=>Math.floor((v-1)/8);
 const position=()=>term?term.hits.findIndex(h=>h.v===v):v-1;
 const form=()=>term?.hits[position()]?.form||'';
 const state=()=>({pss:short,psv:v,mask:term?.key});
 function remember(save){
   const data=state();
   root.dataset.mode=JSON.stringify(data);
   if(save)replace('psalms',{...criteria(),...data});
   $('#compare-sources').href=anchor('books',{a:'PSA.116',b:'PSA.118',from:'psalms',...criteria(),...data});
 }
 function display(save=true){
   const group=groups[current()],at=position(),count=term?term.hits.length:176;
   const mask=term?.key||'';
   for(const el of shortBtns)el.setAttribute('aria-pressed',String(+el.dataset.psShort===short));
   // Arrow navigation only updates two diamonds. Repaint the map when the
   // chosen set of word forms actually changes.
   if(mask!==drawnFilter){
     root.dataset.mask=drawnFilter=mask;
     const hitSet=term?new Set(term.hits.map(h=>h.v)):null;
     for(const el of root.querySelectorAll('[data-ps-term]'))el.setAttribute('aria-pressed',String(el.dataset.psTerm===mask));
     cells.forEach((btn,i)=>{
       const matched=!hitSet||hitSet.has(i+1);
       btn.classList.toggle('ps-muted',!matched);
       btn.setAttribute('aria-label','Пс 118:'+(i+1)+(term&&matched?' · '+term.title:''));
     });
   }
   if(drawnVerse!==v){
     if(drawnVerse){
       cols[Math.floor((drawnVerse-1)/8)].classList.remove('ps-selected');
       cells[drawnVerse-1].tabIndex=-1;
       cells[drawnVerse-1].setAttribute('aria-pressed','false');
     }
     cols[current()].classList.add('ps-selected');
     cells[v-1].tabIndex=0;
     cells[v-1].setAttribute('aria-pressed','true');
     drawnVerse=v;
   }
   $('#ps-size').textContent=term?verses(count)+' из 176':'22 строфы × 8 стихов';
   $('#ps-count').textContent=term?'Закрашены стихи со словом «'+term.title.toLowerCase()+'».':'Один ромб — один стих. Выберите любой.';
   $('#ps-place').textContent=term?'«'+term.title+'» · '+(at+1)+' из '+count:'Стих '+v+' из 176';
   $('#ps-verse').value=v;$('#ps-group').value=current();
   for(const el of root.querySelectorAll('[data-ps-step]')){
     const next=at+Number(el.dataset.psStep);
     el.disabled=next<0||next>=count;
     el.setAttribute('aria-label',(+el.dataset.psStep<0?'Предыдущий':'Следующий')+' стих'+(term?' со словом «'+term.title+'»':''));
   }
   $('#ps-line').innerHTML=highlightWords(text[v-1],form());
   $('#ps-pair').textContent='Сопоставить с Пс 116:'+short+' →';
   $('.ps-letter').textContent=group.letter;
   $('#ps-example').innerHTML='Стихи '+group.first+'–'+(group.first+7)+' начинаются с буквы '+group.name.toLowerCase()+'. Первое слово строфы — <bdi dir="rtl" lang="he">'+group.example+'</bdi>.';
   $('#ps-eight').textContent='Читать Пс 118:'+group.first+'–'+(group.first+7)+' →';
   remember(save);
 }
 function move(n){
   v=n;
   if(term&&!term.hits.some(h=>h.v===v))term=null;
   display();
 }
 function enterGroup(index){
   const start=groups[index].first;
   move(term?.hits.find(h=>h.v>=start&&h.v<start+8)?.v||start);
 }
 function reveal(){
   const rect=proof.getBoundingClientRect();
   if(rect.bottom>innerHeight||rect.top<0)proof.scrollIntoView({block:'nearest'});
 }
 map.onkeydown=ev=>{
   if(ev.altKey||ev.ctrlKey||ev.metaKey||!ev.target.matches('[data-ps-v]'))return;
   const next={ArrowDown:v+1,ArrowUp:v-1,ArrowLeft:v-8,ArrowRight:v+8,Home:1,End:176}[ev.key];
   if(next==null)return;
   ev.preventDefault();ev.stopPropagation();
   if(next>=1&&next<=176){move(next);cells[v-1].focus({preventScroll:true});cells[v-1].scrollIntoView({block:'nearest'})}
 };
 $('#ps-verse').onchange=ev=>move(+ev.target.value);
 $('#ps-group').onchange=ev=>enterGroup(+ev.target.value);
 root.onclick=ev=>{
   const el=ev.target.closest('button');
   if(!el)return;
   const d=el.dataset;
   if(d.psV||d.initial!=null){
     if(d.psV)move(+d.psV);else enterGroup(+d.initial);
     reveal();
     if(!ev.detail)$('#ps-verse').focus({preventScroll:true});
     else if(d.initial!=null)cells[v-1].focus({preventScroll:true});
   }else if(d.psShort){
     short=+d.psShort;display();
     readPassage(chapterRef(book,116,short),true);
   }else if(d.psTerm!=null){
     term=terms.find(t=>t.key===d.psTerm);
     if(term&&position()<0)v=term.hits[0].v;
     display();
   }else if(d.psStep){
     const n=position()+Number(d.psStep);
     move(term?term.hits[n].v:n+1);
     if(el.disabled)$('#ps-verse').focus({preventScroll:true});
   }else if(el.id==='ps-how')psalmMethod();
   else if(el.id==='ps-read-short')readPassage(chapterRef(book,116));
   else if(el.id==='ps-eight'){
     const first=groups[current()].first;
     readPassage(chapterRef(book,118,first+'–'+(first+7)));
   }else if(el.id==='ps-evidence')readPassage(chapterRef(book,118,v),true,null,form());
   else if(el.id==='ps-pair')readTogether([{book,no:116,verse:short},{book,no:118,verse:v,phrase:form()}]);
   else if(el.id==='ps-return'){
     cells[v-1].focus({preventScroll:true});
     cols[current()].scrollIntoView({block:'center'});
   }
 };
 // Build the selected stanza only when printing. The unmounted anthology
 // keeps the original two-psalm overview.
 root.closest('article').classList.add('ps-live');
 root.printSelection=()=>{
   const group=groups[current()],lines=(items,start,selected)=>items.map((s,i)=>
     '<p class="'+(i+start===selected?'ps-chosen':'')+'"><b>'+(start+i)+'</b><span>'+e(s)+'</span></p>').join('');
   $('.ps-print').innerHTML='<div><h2>Псалом 116</h2>'+lines(small,1,short)+psalmLyre()+
     '<p class="ps-comment">В Пс 118 в 88 раз больше стихов. Каждой букве еврейского алфавита соответствует строфа из восьми стихов.</p></div>'+
     '<div><h2>Псалом 118 · '+group.first+'–'+(group.first+7)+'</h2><h3><span lang="he">'+group.letter+'</span> Строфа '+(current()+1)+' из 22 · '+group.name+'</h3>'+
     lines(text.slice(group.first-1,group.first+7),group.first,v)+'</div><footer>Господь Бог · Библия в схемах и числах · Синодальный перевод</footer>';
 };
 display(false);
 if(focusShort&&!args.has('psv'))root.dataset.jump='short';
 else if(letter||ref?.a||args.has('psv')||highlight===1)root.dataset.jump='long';
 highlight=-1;
}

function psalmPreview(){
 const panel=$('#ps-preview');
 const {terms,groups}=source.psalm;
 const hits=terms.map(t=>groups.map(g=>t.hits.filter(h=>h.v>=g.first&&h.v<g.first+8)));
 const ceiling=Math.max(...hits.flat().map(a=>a.length));
 const options=['path','heart','word','law','command'].map(key=>terms.find(t=>t.key===key));
 panel.innerHTML='<div class="ps-tease"><div class="kicker">Псалом 118 · Повторы</div><h2>В каких строфах слово повторяется чаще?</h2>'+
   '<p>Выберите слово и сравните 22 строфы. В каждой по восемь стихов. В подсчёт входят разные формы одного слова.</p>'+
   '<div class="ps-options" role="group" aria-label="Слово в псалме">'+options.map(t=>'<button data-ps-preview="'+t.key+'">'+t.title+'</button>').join('')+'</div>'+
   '<a class="textlink" href="#psalms">Псалмы 116 и 118 →</a> <a class="textlink" href="#books?a=PSA.116&amp;b=PSA.118">Сравнить по длине →</a></div>'+
   '<div class="ps-plot"><div class="ps-plot-title"><h3></h3><span></span></div>'+
   '<div class="ps-hist" aria-label="Число стихов со словом в каждой строфе" role="group"></div>'+
   '<p class="ps-plot-note">Числа под столбцами — номера строф. Выберите строфу, чтобы перейти к тексту.</p>'+
   '<div id="ps-peak" aria-live="polite"></div></div>';
 function choose(key,save){
   const t=terms.find(row=>row.key===key)||options[0],bins=hits[terms.indexOf(t)];
   const max=Math.max(...bins.map(a=>a.length));
   for(const btn of panel.querySelectorAll('[data-ps-preview]'))btn.setAttribute('aria-pressed',String(btn.dataset.psPreview===t.key));
   $('.ps-plot h3').textContent='«'+t.title+'»';
   $('.ps-plot-title span').textContent=verses(t.hits.length)+' из 176';
   $('.ps-hist').innerHTML=bins.map((rows,i)=>{
     const n=rows.length,s=groups[i].first;
     const title='Строфа '+(i+1)+' · Пс 118:'+s+'–'+(s+7)+' · '+verses(n)+' со словом «'+t.title+'»';
     return '<a class="'+(n===max?'ps-maximum':'')+'" title="'+title+'" aria-label="'+title+'" href="'+e(anchor('psalms',{psv:n?rows[0].v:s,mask:n?t.key:null}))+'">'+
       '<span><i style="height:'+(n*100/ceiling)+'%"><b>'+n+'</b></i></span><small>'+(i+1)+'</small></a>';
   }).join('');
   const peaks=bins.flatMap((rows,i)=>rows.length===max?[i]:[]);
   $('#ps-peak').innerHTML='<span>Максимум · '+max+' из 8 стихов</span><div>'+peaks.map(i=>{
     const range=groups[i].first;
     const label=peaks.length===1?'Строфа '+(i+1)+' · Пс 118:'+range+'–'+(range+7):'Строфа '+(i+1);
     return '<a href="'+e(anchor('psalms',{psv:bins[i][0].v,mask:t.key}))+'">'+label+' →</a>';
   }).join('')+'</div>';
   if(save)replace('home',{n:params().get('n'),psword:t.key});
 }
 $('.ps-options').onclick=ev=>{
   const btn=ev.target.closest('button');
   if(btn)choose(btn.dataset.psPreview,true);
 };
 choose(params().get('psword'),false);
}
