// Compare chapters on one scale. Preserve both selections when using the section tabs.
function statistics(){
 const q=params(),from=bySlug(q.get('from'));
 const slots=['a','b'].map((key,i)=>{
   const [id,no]=(q.get(key)||(i?'LUK.3':'MAT.1')).split('.'),book=getBook(id)||getBook(i?'LUK':'MAT');
   return {book,no:inRange(no,1,book.chapters.length)};
 });
 const pairKeys=()=>slots.map(s=>s.book.code+'.'+s.no);
 const origin=from?{...criteria(),pick:inRange(q.get('pick'),0,from.spots.length)||null,
   line:from.slug==='gospels'?namePositions(q.get('line'))?.join('.'):null,
   side:from.slug==='gospels'&&/^[01]$/.test(q.get('side'))?q.get('side'):null}:{};
 if(from?.slug==='harmony')Object.assign(origin,harmonyParams(q));
 if(from?.slug==='echoes')Object.assign(origin,echoParams(q));
 if(from?.slug==='psalms'){
   origin.pss=inRange(q.get('pss'),1,2);
   origin.psv=inRange(q.get('psv'),1,176);
   origin.mask=source.psalm.terms.find(t=>t.key===q.get('mask'))?.key;
 }
 if(from?.slug==='loaves'){
   for(const key of ['pair','fact','verses','recall']){
     const value=q.get(key);
     if(value&&/^[a-z0-9.]{1,16}$/.test(value))origin[key]=value;
   }
 }
 const desk=q.get('desk')||'',fromDesk=q.get('from');
 const viaDesk=['synopsis','texts','memory'].includes(fromDesk)&&/^#(?:synopsis|texts|memory)(?:\?|$)/.test(desk)&&desk.split('?')[0]==='#'+fromDesk&&desk.length<=1000;
 const viaCatalog=q.get('from')==='library';
 const backWords=q.get('backWords')||'';
 const viaWords=q.get('from')==='words'&&/^#words(?:\?|$)/.test(backWords)&&backWords.length<=2500;
 const sourceParams=viaDesk?{from:fromDesk,desk}:from?{...origin,from:from.slug}:viaCatalog?{...criteria(),from:'library'}:
   viaWords?{from:'words',backWords,verse:q.get('verse'),at:q.get('at')||q.get('a')}:{};
 const previous=viaDesk?desk:from?anchor(from.slug,origin):viaCatalog?anchor('library',criteria()):viaWords?backWords:'';
 const result=viaWords?' data-word-result="'+e(sourceParams.verse?sourceParams.at+'.'+sourceParams.verse:'list')+'"':'';
 const initial={
   name:(q.get('name')||'').slice(0,80),scope:inRange(q.get('scope'),0,2)||null,
   measure:q.get('measure')==='chapters'?'chapters':null,sort:q.get('sort')==='text'?'text':null,
   assign:q.get('assign')==='2'?2:null,all:q.get('all')==='1'?1:null
 };
 if(q.get('panel')==='lengths'){
   latestPair=pairKeys();
   lengthStudy(q,{...sourceParams,...initial,a:latestPair[0],b:latestPair[1]});
   return;
 }
 const rememberedSize=q.has('size')?lengthSelection(q):{};
 const presets=[['Матфей и Лука','MAT.1','LUK.3'],['Псалмы 116 и 118','PSA.116','PSA.118'],['Марка 6 и 8','MRK.6','MRK.8'],['Иона и Авдий','JON.1','OBA.1']];
 const icon=d=>'<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
 const swap=icon('M3 8h17l-5 -5m6 13H4l5 5');
 const readIcon=icon('M2 5q5 -2 10 1 5 -3 10 -1v14q-5 -2 -10 1 -5 -3 -10 -1zM12 6v14');
 const down=icon('m6 9 6 6 6 -6');
 const options=books.map((b,i)=>(i===39?'</optgroup>':'')+([0,39].includes(i)?'<optgroup label="'+(i?'Новый':'Ветхий')+' Завет">':'')+'<option value="'+b.code+'">'+e(b.name)+'</option>').join('')+'</optgroup>';
 const card=i=>'<article class="volume">'+(i?'<button id="swap" aria-label="Поменять книги местами" title="Поменять местами">'+swap+'</button>':'')+'<div class="book-row">'+
   '<div class="book-picker"><h2 aria-hidden="true"></h2>'+down+'<select aria-label="'+(i?'Вторая книга':'Первая книга')+'" id="book'+i+'">'+options+'</select></div>'+
   '<div class="totals"></div></div><div id="chart'+i+'"></div></article>';
 main.innerHTML=(previous?'<a class="return-link" href="'+e(previous)+'"'+result+'>← '+e(from?.title||(viaDesk?(fromDesk==='texts'?'К переводам':fromDesk==='memory'?'К иллюстрации':'К Евангелиям'):viaWords?'К найденным стихам':'К подборке схем'))+'</a>':'')+
 '<section class="study"><div class="intro"><div class="kicker">Синодальный перевод · 66 книг</div>'+
 '<h1>Сравнение книг</h1><p class="lead">Каждый столбец — глава. Высота показывает число стихов.</p></div>'+
 '<div class="row examples"><div class="preset-list">'+presets.map(([n],i)=>'<button data-pair="'+i+'">'+n+'</button>').join('')+'</div>'+
 '<div class="study-links"><a href="#harmony" class="textlink">Четыре Евангелия</a><a id="length-link" class="textlink">'+icon('M4 20v-6m5 6V7m5 13V3m5 17v-9')+'Распределение глав</a><button id="go-rank" class="textlink">К списку книг ↓</button></div></div>'+
 '<div class="comparison"><div class="stats">'+card(0)+
 card(1)+'</div>'+
 '<div class="report"><div class="difference" role="status"></div><button id="read-pair" class="cta">'+readIcon+'Читать рядом</button></div></div>'+
 '<div class="after-chart"><span id="related"></span><button id="method" class="textlink">Как считали стихи</button></div></section>'+

 '<section id="all-books"><div class="section-head row"><h2 tabindex="-1">Все книги Библии</h2><span class="scale">Выберите строку, чтобы сравнить книгу</span></div>'+
 '<div class="toolbar"><input class="booksearch" type="search" aria-label="Найти книгу, главу или стих" placeholder="Книга, глава или стих, например Пс 118:105" maxlength="80"><select id="scope" aria-label="Завет"><option>Вся Библия</option><option>Ветхий Завет</option><option>Новый Завет</option></select><select id="measure" aria-label="Что считать"><option value="verses">Стихи</option><option value="chapters">Главы</option></select><select id="sort" aria-label="Порядок"><option value="size">По убыванию</option><option value="text">По порядку книг</option></select></div>'+
 '<div class="row rank-row"><div class="result" role="status"></div><select id="assign" aria-label="Какую книгу заменить"><option>Заменить первую книгу</option><option>Заменить вторую книгу</option></select></div><section id="catalog-passage" aria-label="По ссылке" hidden></section><div class="ranking"></div><button class="btn load">Все книги</button></section>';
 const sel=[$('#book0'),$('#book1')],cards=[...document.querySelectorAll('.stats article')];
 const bookQuery=$('.booksearch'),scope=$('#scope'),metric=$('#measure'),sort=$('#sort'),assign=$('#assign'),ranking=$('.ranking');
 bookQuery.value=initial.name;
 scope.selectedIndex=initial.scope||0;
 metric.selectedIndex=Number(!!initial.measure);
 sort.selectedIndex=Number(!!initial.sort);
 assign.selectedIndex=Number(!!initial.assign);
 const preferences=()=>({
   ...sourceParams,name:bookQuery.value,scope:scope.selectedIndex||null,measure:metric.selectedIndex?metric.value:null,
   sort:sort.selectedIndex?sort.value:null,assign:assign.selectedIndex?2:null,all:ranking.classList.contains('expand')?1:null
 });
 const syncLinks=()=>{
   const [a,b]=pairKeys(),state={a,b,...preferences(),...rememberedSize};
   $('#length-link').href=anchor('books',{...state,panel:'lengths'});
   cards.forEach((card,i)=>{
     const x=slots[i],size=x.book.chapters[x.no-1];
     const {groups}=lengthsData??=lengthIndex(books);
     const group=groups.get(size),pos=group.entries.findIndex(item=>item.book===x.book&&item.no===x.no);
     const link=card.querySelector('.same-length');
     link.href=anchor('books',{...state,panel:'lengths',size,leaf:Math.floor(pos/5)+1,part:null,pin:x.book.code+'.'+x.no});
     link.title=verses(size)+' · '+chapters(group.entries.length)+' в Библии';
     link.setAttribute('aria-label',link.title+'. Открыть распределение глав');
   });
   return state;
 };
 const save=()=>replace('books',syncLinks());
 const report=()=>{
   latestPair=pairKeys();
   const [x,y]=slots;
   const names=slots.map(({book,no})=>book.short+' '+no);
   const amounts=slots.map(({book,no})=>book.chapters[no-1]);
   const line=i=>'<div class="comparison-row"><span>'+e(names[i])+'</span><span class="track"><i style="width:'+100*amounts[i]/Math.max(...amounts)+'%"></i></span><b>'+verses(amounts[i])+'</b></div>';
   const delta=(a,b)=>a===b?'Поровну':verses(Math.abs(a-b));
   const part=delta(...amounts),same=x.book===y.book;
   const factor=Math.max(...amounts)/Math.min(...amounts);
   const whole=same?(factor===1?'Поровну':(Number.isInteger(factor)?'':'≈ ')+factor.toLocaleString('ru-RU',{maximumFractionDigits:2})+' : 1'):delta(sum(x.book.chapters),sum(y.book.chapters));
   const label=same&&x.book.code==='PSA'?'по псалмам':'по главам';
   $('.difference').innerHTML='<div class="parallel">'+line(0)+line(1)+'</div><div class="gaps"><div><span class="tag">Разница '+label+'</span>'+part+'</div><div><span class="tag">'+(same?'Соотношение':'Разница по книгам')+'</span>'+whole+'</div></div>';
   document.querySelectorAll('[data-pair]').forEach((el,i)=>el.setAttribute('aria-pressed',String(latestPair[0]===presets[i][1]&&latestPair[1]===presets[i][2])));
   // On a phone the two charts stack. Keep the opposite chapter close to the active selection.
   cards.forEach((card,i)=>{
     const diff=amounts[i]-amounts[1-i];
     const other=names[1-i];
     card.querySelector('.versus').textContent=diff?'На '+verses(Math.abs(diff))+(diff>0?' больше':' меньше')+', чем в '+other:
       (latestPair[0]===latestPair[1]?'Выбрана одна и та же глава':'Столько же стихов, сколько в '+other);
   });
   const paired=latestPair[0]!==latestPair[1];
   const echo=paired&&source.echoes.find(row=>[row.left,row.right].every(({ref:[id,ch]})=>slots.some(s=>s.book===books[id-1]&&s.no===ch)));
   const harmony=paired&&harmonyAddress(slots,from?.slug==='harmony'?origin:null);
   const shared=paired&&[from,bySlug('gospels'),...catalog].find(p=>p&&(p.slug==='echoes'?echo:p.slug==='harmony'?harmony:slots.every(s=>citations.get(p).some(r=>r.code===s.book.code&&r.ch===s.no))));
   const address=!shared?'':shared.slug==='harmony'?harmony:shared.slug==='echoes'?(origin.link===echo.key?previous:anchor('echoes',{link:echo.key})):
     shared.slug==='loaves'?mealAddress(slots,shared===from?origin:null):shared===from?previous:'#'+shared.slug;
   $('#related').innerHTML=shared?'<a href="'+e(address)+'">Схема «'+e(shared.title)+'» →</a>':'<span>Общая шкала высоты · от нуля</span>';
   $('#read-pair').innerHTML=readIcon+(paired?'Читать рядом':'Читать главу');
 };
 $('#read-pair').onclick=()=>{
   if(pairKeys()[0]===pairKeys()[1])readPassage(chapterRef(slots[0].book,slots[0].no));
   else readTogether(slots);
 };
 function draw(){
   const top=Math.max(...slots.flatMap(s=>s.book.chapters));
   const step=top<=40?2:top<=100?10:20, ceiling=Math.ceil(top/step)*step;
   slots.forEach((s,i)=>{
     const {book:b}=s,vs=b.chapters,n=vs.length,ps=b.code==='PSA',unit=ps?'Псалом':'Глава';
     sel[i].value=b.code;
     const title=cards[i].querySelector('h2');
     title.textContent=b.name;
     title.classList.toggle('wide-title',b.name.length>11);
     cards[i].querySelector('.totals').innerHTML='<b>'+verses(sum(vs))+'</b><span>'+ (ps?n+' псалмов':chapters(n))+'</span>';
     const el=$('#chart'+i),peak=vs.indexOf(Math.max(...vs))+1,low=vs.indexOf(Math.min(...vs))+1;
     const bound=(start,name)=>{
       const matches=vs.flatMap((v,j)=>v===vs[start-1]?[j+1]:[]);
       return '<button data-no="'+start+'" data-ties="'+matches.join(',')+'" title="'+matches.map(label).join(' · ')+'">'+name+' '+vs[start-1]+
         (matches.length>1?'<small></small>':'')+'</button>';
     };
     const data=catalog.filter(p=>citations.get(p).some(r=>r.code===b.code));
     const mark=k=>'<span style="left:'+((k-.5)*100/n)+'%">'+k+'</span>';
     const grid=[ceiling,ceiling/2,0].map((v,j)=>'<span style="top:'+(j*50)+'%">'+v+'</span>').join('');
     const label=k=>unit+' '+k+' · '+verses(vs[k-1]);
     const tickNums=n<=5?vs.map((_,k)=>k+1):[1,Math.round(n*.25),Math.round(n*.5),Math.round(n*.75),n];
     const ticks=distinct(tickNums).map(mark).join('');
     el.innerHTML='<div class="plot" aria-hidden="true"><div class="guides">'+grid+'</div><div class="axis" style="--n:'+n+'"><div class="bars" style="--count:'+n+'">'+
       vs.map((v,k)=>'<i data-column="'+(k+1)+'" style="--v:'+(v*100/ceiling)+'%"></i>').join('')+
       '</div><div class="ticks">'+ticks+'</div><span class="chart-tip" hidden></span></div></div>'+
       '<div class="navigator"><button data-step="-1" aria-label="Предыдущая глава, '+e(b.name)+'">'+icon('m15 6-6 6 6 6')+'</button>'+
       '<span class="chosen"><label><span></span>'+down+'<select aria-label="Выбрать главу, '+e(b.name)+'">'+vs.map((v,k)=>'<option value="'+(k+1)+'">'+label(k+1)+'</option>').join('')+'</select></label><a class="same-length"><b></b></a></span>'+
       '<button data-step="1" aria-label="Следующая глава, '+e(b.name)+'">'+icon('m9 6 6 6 -6 6')+'</button></div>'+
       '<div class="range-wrap"><input type="range" min="1" max="'+n+'" aria-label="'+unit+', '+e(b.name)+'" class="scrub" value="'+s.no+'"'+(n===1?' disabled hidden':'')+'></div>'+
       '<div class="versus"></div><div class="extremes">'+(n===1?'<span>Единственная глава</span>':bound(low,'Мин.')+bound(peak,'Макс.'))+
       (data.length?'<a href="#library?in='+b.code+'">Схемы · '+data.length+' →</a>':'')+'</div>'+
       '<div class="chart-actions"><button class="read-book"></button><details><summary>Все '+(ps?'псалмы':'главы')+'</summary><div class="chapter-key">'+unit+' · <b>число стихов</b></div><div class="chapter-grid">'+vs.map((v,k)=>'<button data-no="'+(k+1)+'" aria-label="'+label(k+1)+'">'+(k+1)+' <b>'+v+'</b></button>').join('')+'</div></details></div>';
     const range=el.querySelector('input'),bars=el.querySelector('.bars'),stepButtons=el.querySelectorAll('[data-step]');
     const chapter=el.querySelector('.chosen select'),tip=el.querySelector('.chart-tip');
     const button=el.querySelector('.read-book');
     const high=el.querySelector('.extremes');
     const read=(k,notify=true)=>{
       s.no=Math.max(1,Math.min(n,k));range.value=chapter.value=s.no;
       range.style.setProperty('--pos',(n===1?0:(s.no-1)*100/(n-1))+'%');
       bars.querySelector('.hot')?.classList.remove('hot');
       bars.children[s.no-1].classList.add('hot');
       el.querySelector('.chosen label span').textContent=unit+' '+s.no;
       el.querySelector('.chosen b').textContent=verses(vs[s.no-1]);
       range.setAttribute('aria-valuetext',label(s.no));
       stepButtons[0].disabled=s.no===1;stepButtons[1].disabled=s.no===n;
       high.querySelectorAll('[data-ties]').forEach(btn=>{
         const ties=btn.dataset.ties.split(',').map(Number),at=ties.indexOf(s.no);
         btn.dataset.no=ties[(at+1)%ties.length];
         btn.setAttribute('aria-pressed',String(at>=0));
         if(ties.length>1)btn.querySelector('small').textContent=at<0?'· '+ties.length+' гл.':(at+1)+'/'+ties.length;
         btn.setAttribute('aria-label',btn.firstChild.textContent+'. '+(ties.length>1?chapters(ties.length)+'. Следующая по кругу · ':'')+label(+btn.dataset.no));
       });
       el.querySelector('.chapter-grid [aria-pressed="true"]')?.setAttribute('aria-pressed','false');
       el.querySelector('.chapter-grid').children[s.no-1].setAttribute('aria-pressed','true');
       button.innerHTML=readIcon+(ps?'Читать псалом ':'Читать главу ')+s.no;
       if(notify){report();save()}
     };
     button.onclick=()=>{
       const ref=parseReference(bookQuery.value);
       if(ref?.book===b&&ref.ch===s.no&&ref.a){
         const part=ref.a===ref.b?ref.a:ref.a+'–'+ref.b;
         readPassage(chapterRef(b,s.no,part),true);
       }else readPassage(chapterRef(b,s.no));
     };
     const details=el.querySelector('details');
     details.ontoggle=()=>{
       if(!details.open)return;
       const grid=details.querySelector('.chapter-grid');
       const selected=grid.children[s.no-1];
       grid.scrollTop+=selected.getBoundingClientRect().top-grid.getBoundingClientRect().top-grid.clientHeight/2+selected.offsetHeight/2;
     };
     read(s.no,false);
     range.oninput=()=>read(+range.value);
     chapter.onchange=()=>read(+chapter.value);
     bars.onpointerover=ev=>{
       const bar=ev.target.closest('i');
       if(!bar||ev.pointerType==='touch')return;
       tip.textContent=label(+bar.dataset.column);
       tip.hidden=false;
       const box=el.querySelector('.axis').getBoundingClientRect(),r=bar.getBoundingClientRect(),half=tip.offsetWidth/2;
       tip.style.left=Math.max(half,Math.min(box.width-half,r.left-box.left+r.width/2))+'px';
     };
     bars.onpointerleave=()=>tip.hidden=true;
     el.onclick=ev=>{
       const btn=ev.target.closest('[data-no],[data-step]');
       if(btn){
         read(btn.dataset.no?+btn.dataset.no:s.no+Number(btn.dataset.step));
         if(btn.closest('.chapter-grid')){
           details.open=false;
           chapter.focus({preventScroll:true});
           el.querySelector('.navigator').scrollIntoView({block:'nearest'});
         }
       }
       const bar=ev.target.closest('.bars i');
       if(bar){read(+bar.dataset.column);tip.hidden=true}
     };
   });
   report();
 }
 sel.forEach((s,i)=>s.onchange=()=>{slots[i]={book:getBook(s.value),no:1};draw();save()});
 $('#swap').onclick=()=>{slots.reverse();draw();save()};
 $('.preset-list').onclick=ev=>{
   const btn=ev.target.closest('[data-pair]');if(!btn)return;
   presets[btn.dataset.pair].slice(1).forEach((value,i)=>{
     const [code,ch]=value.split('.');slots[i]={book:getBook(code),no:+ch};
   });
   draw();save();
 };
 draw();
 $('#method').onclick=()=>$('#about').click();
 $('#go-rank').onclick=()=>{$('#all-books h2').focus({preventScroll:true});$('#all-books').scrollIntoView()};
 const expand=on=>{
   ranking.classList.toggle('expand',on);
   $('.load').textContent=on?'Свернуть список':'Показать все книги';
   $('.load').setAttribute('aria-expanded',String(on));
 };
 $('.load').onclick=()=>{expand(!ranking.classList.contains('expand'));save();if(!ranking.classList.contains('expand'))$('#all-books').scrollIntoView()};
 const rank=()=>{
   const value=b=>metric.value==='verses'?sum(b.chapters):b.chapters.length;
   const query=bookKey(bookQuery.value);
   const ref=parseReference(bookQuery.value);
   const abbreviation=books.find(b=>bookKey(b.short)===query||b.code.toLowerCase()===query);
   const list=books.filter((b,i)=>{
     if(scope.selectedIndex&&(scope.selectedIndex===1?i>=39:i<39))return false;
     if(ref)return ref.book===b;
     if(abbreviation)return abbreviation===b;
     return bookKey(b.name).includes(query)||bookAliases(b).some(alias=>bookKey(alias)===query);
   });
   if(sort.value==='size')list.sort((a,b)=>value(b)-value(a));
   const max=Math.max(...books.map(value)),total=sum(list.map(value));
   $('.result').textContent=list.length?'Книг — '+list.length+' · '+(metric.value==='verses'?'стихов':'глав')+' — '+fmt(total):'Книга не найдена. Измените запрос или выберите другой Завет.';
   libraryReading(list.length&&ref?.a?ref:null,true);
   if(ref?.error)$('.result').textContent=ref.error;
   $('.load').hidden=list.length<=10;
   if(ref?.book&&list.length){
     const {book,ch}=ref;
     const label=book.code==='PSA'?'Псалом '+ch:book.name+' · гл. '+ch;
     $('.result').textContent='Выберите главу для сравнения';
     ranking.innerHTML='<button data-book="'+book.code+'" class="rank-chapter"><span>'+e(label)+'</span><b>'+verses(book.chapters[ch-1])+' ↑</b></button>';
     return;
   }
   ranking.innerHTML=list.map((b,k)=>'<button data-book="'+b.code+'" style="--tone:var(--'+(books.indexOf(b)<39?'blue':'green')+')"><span><small>'+pad(k+1)+'</small>'+e(b.name)+'</span><span class="track"><i style="width:'+(value(b)*100/max)+'%"></i></span><b>'+fmt(value(b))+'</b></button>').join('');
 };
 $('.toolbar').oninput=()=>{expand(false);rank();save()};
 assign.onchange=save;
 ranking.onclick=ev=>{
   const el=ev.target.closest('[data-book]');if(!el)return;
   const i=assign.selectedIndex;
   const book=getBook(el.dataset.book),ref=parseReference(bookQuery.value);
   slots[i]={book,no:ref?.book===book?ref.ch:1};
   draw();save();sel[i].focus({preventScroll:true});
   cards[i].scrollIntoView({block:'start'});
 };
 bookQuery.onkeydown=ev=>{
   if(ev.key==='Enter'&&!ev.isComposing&&ranking.childElementCount===1)ranking.firstElementChild.click();
 };
 expand(!!initial.all);rank();syncLinks();
}
