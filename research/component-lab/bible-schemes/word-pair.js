// Compare forms, not lemmas. Every hit has a stable verse ordinal in the common index.
const pairExamples=[['любовь','вера'],['милость','истина'],['небо','земля'],['Авраам','Исаак'],['благодать','мир']];
function pairRows(query){
 const [left,right]=query.map(phraseSearch),rows=[];
 for(let i=0,j=0;i<left.length||j<right.length;){
   const a=left[i],b=right[j];
   if(!b||a?.id<b.id){rows.push({...a,group:'left'});i++}
   else if(!a||b.id<a.id){rows.push({...b,group:'right'});j++}
   else{rows.push({...a,group:'both',times:0});i++;j++}
 }
 return {rows,totals:[left,right].map(hits=>({lines:hits.length,uses:usageCount(hits)}))};
}
// Token masks keep shared words and crossing phrases intact, including their punctuation.
function highlightPair(text,query){
 const tokens=[...text.matchAll(/[а-яёa-z0-9]+/giu)],keys=tokens.map(t=>simplify(t[0]));
 const masks=new Uint8Array(tokens.length),joins=new Uint8Array(tokens.length);
 for(const [side,q] of query.entries()){
   const terms=q.split(' ');
   for(let i=0;i+terms.length<=tokens.length;i++){
     if(!terms.every((term,k)=>keys[i+k]===term))continue;
     for(let k=0;k<terms.length;k++){
       masks[i+k]|=1<<side;
       if(k)joins[i+k]=1;
     }
   }
 }
 let out='',last=0;
 for(let i=0;i<tokens.length;i++){
   const mask=masks[i];
   if(!mask)continue;
   const start=tokens[i].index;
   while(joins[i+1]&&masks[i+1]===mask)i++;
   const t=tokens[i],end=t.index+t[0].length;
   out+=e(text.slice(last,start))+'<mark data-mark="'+mask+'">'+e(text.slice(start,end))+'</mark>';
   last=end;
 }
 return out+e(text.slice(last));
}
function wordPair(args){
 let terms=['q','with'].map((key,i)=>(args.get(key)??pairExamples[0][i]).slice(0,100).trim());
 let group=['left','right','all'].includes(args.get('match'))?args.get('match'):'both';
 let scope=args.get('in')||'',chapter=Number(args.get('ch')),page=Number(args.get('page'))||1;
 let query,data,portion,pages,pointToGroup;
 main.innerHTML='<section class="study lexicon pair-study"><div class="intro"><div class="kicker">Синодальный перевод · 66 книг</div>'+
   '<h1>Два слова в одном стихе</h1><p class="lead">Выберите группу или откройте стих прямо на шкале.</p>'+
   '<a class="mode-link" id="open-single" href="#words">← Одно слово</a></div>'+
   '<form id="pair-form" role="search" aria-label="Сравнить слова и фразы">'+
   [0,1].map(i=>'<label class="pair-field"><span class="sr-only">'+(i?'Второе':'Первое')+' слово или фраза</span><input type="search" id="term-'+i+'" autocomplete="off" autocapitalize="off" placeholder="Слово или фраза" maxlength="100"></label>').join(
   '<button type="button" id="reverse-terms" title="Поменять местами" aria-label="Поменять слова местами"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 8h17l-5 -5m6 13H4l5 5"/></svg></button>')+
   '<button class="cta">Сравнить</button></form>'+
   '<div class="pair-seeds">'+pairExamples.map(([a,b],i)=>'<button data-example="'+i+'">'+a+' <span>+</span> '+b+'</button>').join('')+
   '<label class="other-pairs">Ещё <span aria-hidden="true">⌄</span><select id="example-menu" aria-label="Примеры сравнения"><option value="">Выберите пару</option>'+
   pairExamples.map(([a,b],i)=>'<option value="'+i+'">'+a+' + '+b+'</option>').join('')+'</select></label></div>'+
   '<div id="pair-status" role="status"></div><div id="pair-view"></div><div id="evidence"></div>'+
   '<details class="word-notes"><summary>Как сравниваются слова и фразы</summary>'+
   '<p>Поиск учитывает форму слова. «Вера» и «веры» дадут разные результаты. Регистр букв, знаки препинания и различие между «е» и «ё» не влияют на поиск. Внутри фразы важен порядок слов. Два запроса могут идти в любом порядке в пределах одного стиха.</p>'+
   '<p>Шкала разделена на три группы. Внутри каждой стихи идут в порядке книг Библии. Стрелки перемещают указатель, Enter открывает главу. Каждый стих учтён один раз. В числах над шкалой отдельно показаны все употребления. Например, в Ис 6:3 трижды сказано «свят». Фраза «свят свят» встречается дважды с общим средним словом. Двойная подсветка отмечает текст, который входит в оба запроса.</p>'+
   '<p>Совпадение слов в стихе само по себе не устанавливает смысловую связь или тождество людей. Нажмите на стих, чтобы прочитать главу.</p></details></section>';
 const fields=[$('#term-0'),$('#term-1')],view=$('#pair-view'),results=$('#evidence'),status=$('#pair-status');
 const read=()=>fields.map(el=>el.value.trim());
 const fill=()=>fields.forEach((el,i)=>el.value=terms[i]);
 const state=()=>({q:terms[0],with:terms[1],match:group==='both'?'':group,in:scope,ch:chapter||null,page:page>1?page:null});
 const save=()=>replace('words',state());
 const focus=el=>{el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'})};
 const sync=()=>{
   const [a,b]=read();
   $('#open-single').href=anchor('words',{q:a||b});
   for(const el of document.querySelectorAll('[data-example]')){
     const pair=pairExamples[el.dataset.example];
     el.setAttribute('aria-pressed',String(simplify(a)===simplify(pair[0])&&simplify(b)===simplify(pair[1])));
   }
 };
 const quoted=i=>'«'+e(terms[i])+'»';
 const titles=()=>({left:'Только '+quoted(0),right:'Только '+quoted(1),both:'Вместе',all:'Все найденные стихи'});
 function diagram(){
   const {rows,totals}=data,n=rows.length;
   const counts={left:0,both:0,right:0};
   for(const r of rows)counts[r.group]++;
   const names=titles();
   const summary=totals.map(({lines,uses},i)=>'<a class="pair-total" href="'+e(anchor('words',{q:terms[i]}))+'"><b>'+quoted(i)+' <svg aria-hidden="true" class="button-icon" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></svg></b><span>'+verses(lines)+' · '+mentions(uses)+'</span></a>').join('');
   const cells=Object.entries(counts).map(([key,v])=>'<button data-group="'+key+'" aria-pressed="'+(key===group)+'">'+
     '<span class="pair-number">'+fmt(v)+'</span><span>'+names[key]+'</span></button>').join('');
   const strip=Object.entries(counts).map(([key,v])=>v?'<i class="'+key+'" style="width:'+100*v/n+'%"></i>':'').join('');
   view.innerHTML='<div class="pair-legend">'+summary+'</div><div class="pair-panel" role="group" aria-label="Стихи по всей Библии">'+
     '<div class="pair-caption"><span id="pair-reference">Вся Библия · '+verses(n)+'</span><button data-group="all" aria-pressed="'+(group==='all')+'">Показать все</button></div>'+
     '<div class="pair-strip" tabindex="0" role="slider" aria-label="Стих на шкале. Стрелками выберите стих, клавишей Enter откройте главу" aria-valuemin="1" aria-valuemax="'+n+'">'+strip+(n<=120?'<span style="background-size:'+100/n+'% 100%"></span>':'')+'</div>'+
     '<div class="pair-cells">'+cells+'</div></div>';
   const byGroup=Object.keys(counts).flatMap(key=>rows.filter(r=>r.group===key));
   const stripNode=$('.pair-strip'),caption=$('#pair-reference'),normal=caption.textContent;
   let index=byGroup.findIndex(r=>r.group===group);
   const preview=(k,active=true)=>{
     index=Math.max(0,Math.min(n-1,k));
     const r=byGroup[index],label=r.book.short+' '+r.ch+':'+r.v+' · '+fmt(index+1)+' из '+fmt(n);
     stripNode.style.setProperty('--pos',100*(index+.5)/n+'%');
     stripNode.setAttribute('aria-valuenow',index+1);
     stripNode.setAttribute('aria-valuetext',label);
     stripNode.classList.toggle('pointing',active);
     caption.textContent=active?label:normal;
   };
   const offset=ev=>{
     const box=stripNode.getBoundingClientRect();
     return Math.floor(n*(ev.clientX-box.left)/box.width);
   };
   const open=()=>{
     const r=byGroup[index];
     const rank=index-(r.group==='left'?0:counts.left+(r.group==='right'?counts.both:0));
     choose(r.group,Math.floor(rank/wordPageSize)+1);
     readPassage(chapterRef(r.book,r.ch,r.v),true,null,query);
   };
   stripNode.onpointermove=ev=>{if(ev.pointerType!=='touch')preview(offset(ev))};
   stripNode.onpointerleave=()=>preview(index,stripNode.matches(':focus-visible'));
   stripNode.onfocus=()=>preview(index);
   stripNode.onblur=()=>preview(index,false);
   stripNode.onclick=ev=>{if(ev.detail)preview(offset(ev));open()};
   stripNode.onkeydown=ev=>{
     const keys={ArrowRight:index+1,ArrowLeft:index-1,ArrowUp:index+1,ArrowDown:index-1,
       Home:0,End:n-1,PageUp:index+10,PageDown:index-10};
     if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open()}
     else if(Object.hasOwn(keys,ev.key)){ev.preventDefault();preview(keys[ev.key])}
   };
   pointToGroup=()=>preview(byGroup.findIndex(r=>r.group===group),false);
   preview(index,false);
 }
 function choose(key,at=1){
   group=key;scope='';chapter=0;page=at;
   view.querySelectorAll('[data-group]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.group===group)));
   drawList();save();
 }
 function drawList(){
   const rows=group==='all'?data.rows:data.rows.filter(r=>r.group===group);
   if(!rows.length){
     const missing=data.totals.findIndex(t=>!t.lines);
     const msg=missing>=0?'В этом издании нет точного совпадения для '+quoted(missing)+'.':
       group==='both'?'Оба запроса встречаются в Библии, но в разных стихах.':
       'Все стихи с '+quoted(group==='left'?0:1)+' содержат и второй запрос.';
     results.innerHTML='<div class="pair-empty" role="status"><h2 id="lines-title" tabindex="-1">Нет стихов в этой группе</h2><p>'+msg+'</p><button class="textlink" data-reset>Все найденные стихи →</button></div>';
     scope='';page=1;chapter=0;return;
   }
   const counts=new Map();
   for(const {book} of rows){
     for(const key of [book.code,testament(book)?'nt':'ot'])counts.set(key,(counts.get(key)||0)+1);
   }
   if(!counts.has(scope))scope='';
   const book=getBook(scope);
   const scoped=rows.filter(r=>!scope||book===r.book||scope===(testament(r.book)?'nt':'ot'));
   const choices=book?distinct(scoped.map(r=>r.ch)):[];
   if(!choices.includes(chapter))chapter=0;
   const selected=chapter?scoped.filter(r=>r.ch===chapter):scoped;
   pages=Math.ceil(selected.length/wordPageSize);
   page=inRange(page,1,pages);
   portion=selected.slice((page-1)*wordPageSize,page*wordPageSize);
   const options=[['ot',bands[0]],['nt',bands[1]],...books.map(b=>[b.code,b.name])].filter(([key])=>counts.has(key));
   const dropdown='<select id="word-book" aria-label="Где искать"><option value="">Все книги'+(scope?' · '+fmt(rows.length):'')+'</option>'+
     options.map(([key,label])=>'<option value="'+key+'">'+e(label)+' · '+fmt(counts.get(key))+'</option>').join('')+'</select>';
   const chapters=choices.length>1?'<select id="word-ch" aria-label="Глава"><option value="">Все главы</option>'+choices.map(ch=>'<option value="'+ch+'">'+(book.code==='PSA'?'Псалом ':'Глава ')+ch+'</option>').join('')+'</select>':'';
   const label=group==='both'?quoted(0)+' и '+quoted(1)+' в одном стихе':titles()[group];
   const expanded=scope||rows.length>=100;
   results.innerHTML='<div class="evidence-head'+(expanded?' has-filters':'')+'"><div><h2 tabindex="-1" id="lines-title" aria-live="polite">Стихи <span>· '+fmt(selected.length)+'</span></h2>'+
     '<p>'+label+'</p></div><div class="line-tools">'+dropdown+chapters+'</div></div>'+
     verseResults(portion,query,page,pages)+'<button class="textlink" id="word-up">К сравнению слов ↑</button>';
   $('#word-book').value=scope;
   if($('#word-ch'))$('#word-ch').value=chapter||'';
 }
 function compare(reset){
   sync();
   view.hidden=results.hidden=false;
   query=terms.map(simplify);
   if(reset){group='both';scope='';chapter=0;page=1}
   if(!query.every(Boolean)||query[0]===query[1]){
     status.textContent=!query.every(Boolean)?'Введите оба слова или две фразы.':'Запросы совпадают. Для сравнения введите разные слова или фразы.';
     view.replaceChildren();results.replaceChildren();return;
   }
   data=pairRows(query);
   if(!data.rows.length){
     view.replaceChildren();results.replaceChildren();
     status.textContent='Совпадений нет. Проверьте формы слов или сократите фразы.';return;
   }
   status.textContent='';
   diagram();drawList();
 }
 const submit=(reset=true)=>{
   terms=read();fill();compare(reset);
   save();
   if(!query.every(Boolean))fields[query.findIndex(q=>!q)].focus();
 };
 $('#pair-form').onsubmit=ev=>{ev.preventDefault();document.activeElement.blur();submit()};
 $('#pair-form').oninput=()=>{
   sync();
   const changed=read().some((s,i)=>s!==terms[i]);
   view.hidden=results.hidden=changed;
   if(changed)status.textContent='Нажмите «Сравнить», чтобы увидеть новые результаты.';
   else compare(false);
 };
 $('#reverse-terms').onclick=()=>{
   const changed=read().some((s,i)=>s!==terms[i]);
   [fields[0].value,fields[1].value]=[fields[1].value,fields[0].value];
   if(group==='left'||group==='right')group=group==='left'?'right':'left';
   submit(changed);
 };
 $('#example-menu').onchange=ev=>{
   if(ev.target.value!==''){$('[data-example="'+ev.target.value+'"]').click();ev.target.value=''}
 };
 $('.pair-seeds').onclick=ev=>{
   const el=ev.target.closest('[data-example]');if(!el)return;
   terms=pairExamples[el.dataset.example];fill();submit();
 };
 view.onclick=ev=>{
   const el=ev.target.closest('[data-group]');if(!el)return;
   choose(el.dataset.group);pointToGroup();
   if($('#lines-title').getBoundingClientRect().bottom>innerHeight)$('#lines-title').scrollIntoView({block:'center'});
 };
 const turn=n=>{
   page=inRange(n,1,pages,page);drawList();save();
   $('#lines-title').focus({preventScroll:true});$('#lines-title').scrollIntoView({block:'start'});
 };
 results.onchange=ev=>{
   const el=ev.target;
   if(el.id==='word-page'){turn(el.value);return}
   if(el.id==='word-book'){scope=el.value;chapter=0}
   else if(el.id==='word-ch')chapter=+el.value;
   else return;
   page=1;drawList();save();focus($('#'+el.id));
 };
 results.onkeydown=ev=>{
   if(ev.target.id==='word-page'&&ev.key==='Enter'){ev.preventDefault();turn(ev.target.value)}
 };
 results.onclick=ev=>{
   const el=ev.target.closest('button');if(!el)return;
   if(el.hasAttribute('data-reset')){choose('all');pointToGroup();focus($('#lines-title'));return}
   if(el.id==='word-up'){focus(view.querySelector('[aria-pressed=true]'));view.scrollIntoView({block:'center'});return}
   if(el.dataset.turn){turn(page+(+el.dataset.turn));return}
   const r=portion[+el.dataset.result];
   if(r)readPassage(chapterRef(r.book,r.ch,r.v),true,null,query);
 };
 fill();compare(false);
}
