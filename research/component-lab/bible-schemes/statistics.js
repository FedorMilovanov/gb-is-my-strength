// Book, verse and chapter counts use the same validated RUSSYN rows as the plates.
function statistics(){
 const q=params(),from=bySlug(q.get('from'));
 const slots=['a','b'].map((key,i)=>{
   const [id,no]=(q.get(key)||(i?'LUK.3':'MAT.1')).split('.'),book=getBook(id)||getBook(i?'LUK':'MAT');
   return {book,no:inRange(no,1,book.chapters.length)};
 });
 const pairKeys=()=>slots.map(s=>s.book.code+'.'+s.no);
 const previous=from?anchor(from.slug,{...criteria(),pick:inRange(q.get('pick'),0,from.spots.length)||null}):'';
 const presets=[['Матфей и Лука','MAT.1','LUK.3'],['Псалмы 116 и 118','PSA.116','PSA.118'],['Марка 6 и 8','MRK.6','MRK.8'],['Иона и Авдий','JON.1','OBA.1']];
 const options=books.map(b=>'<option value="'+b.code+'">'+e(b.name)+'</option>').join('');
 const card=i=>'<article style="--tone:var(--'+(i?'green':'blue')+')"><div class="book-row">'+
   '<select aria-label="'+(i?'Вторая книга':'Первая книга')+'" id="book'+i+'">'+options+'</select><div class="totals"></div></div><div id="chart'+i+'"></div></article>';
 main.innerHTML=(from?'<a class="return-link" href="'+e(previous)+'">← '+e(from.title)+'</a>':'')+
 '<section class="study"><div class="intro"><div class="kicker">Синодальный перевод · 66 книг</div><div class="row"><h1>Сравнение книг</h1><button id="go-rank" class="textlink">К списку книг ↓</button></div>'+
 '<p class="lead">Один столбец — одна глава. Высота показывает число стихов. Шкала общая.</p></div>'+
 '<div class="row examples"><div class="filters">'+presets.map(([n],i)=>'<button data-pair="'+i+'">'+n+'</button>').join('')+'</div><button id="swap" class="textlink"><span aria-hidden="true">⇄</span> Поменять местами</button></div>'+
 '<div class="difference" role="status"></div><div class="stats">'+card(0)+card(1)+'</div><div class="center"><button id="method" class="textlink">Как считали стихи</button></div></section>'+
 '<section id="all-books"><div class="section-head row"><h2 tabindex="-1">Книги Библии</h2><span class="scale">Выберите книгу для сравнения</span></div>'+
 '<div class="toolbar"><input class="booksearch" type="search" aria-label="Найти книгу" placeholder="Название книги" maxlength="80"><select id="scope" aria-label="Завет"><option>Вся Библия</option><option>Ветхий Завет</option><option>Новый Завет</option></select><select id="measure" aria-label="Что считать"><option value="verses">Стихи</option><option value="chapters">Главы</option></select><select id="sort" aria-label="Порядок"><option value="size">По убыванию</option><option value="text">По порядку книг</option></select></div>'+
 '<div class="row rank-row"><div class="result" role="status"></div><select id="assign" aria-label="Какую книгу заменить"><option>Заменить первую книгу</option><option>Заменить вторую книгу</option></select></div><div class="ranking"></div><button class="btn load">Все книги</button></section>';
 const sel=[$('#book0'),$('#book1')],cards=[...document.querySelectorAll('.stats article')];
 const bookQuery=$('.booksearch'),scope=$('#scope'),metric=$('#measure'),sort=$('#sort'),assign=$('#assign'),ranking=$('.ranking');
 bookQuery.value=(q.get('name')||'').slice(0,80);
 scope.selectedIndex=inRange(q.get('scope'),0,2);
 metric.selectedIndex=+(q.get('measure')==='chapters');
 sort.selectedIndex=+(q.get('sort')==='text');
 assign.selectedIndex=+(q.get('assign')==='2');
 const save=()=>{
   const [a,b]=pairKeys();
   replace('books',{a,b,...(from?{...criteria(),from:from.slug,pick:inRange(q.get('pick'),0,from.spots.length)||null}:{}),
     name:bookQuery.value,scope:scope.selectedIndex||null,measure:metric.selectedIndex?metric.value:null,
     sort:sort.selectedIndex?sort.value:null,assign:assign.selectedIndex?2:null,all:ranking.classList.contains('expand')?1:null});
 };
 const report=()=>{
   const [x,y]=slots;
   const names=slots.map(({book,no})=>book.code==='PSA'?'Псалом '+no:book.name+' · гл. '+no);
   const amounts=slots.map(({book,no})=>book.chapters[no-1]);
   const line=(i)=>'<div class="comparison-row"><span>'+e(names[i])+'</span><span class="track"><i style="width:'+100*amounts[i]/Math.max(...amounts)+'%"></i></span><b>'+verses(amounts[i])+'</b></div>';
   const delta=(a,b)=>a===b?'Поровну стихов':verses(Math.abs(a-b));
   const part=delta(...amounts),same=x.book===y.book;
   const factor=Math.max(...amounts)/Math.min(...amounts);
   const whole=same?(factor===1?'Поровну':(Number.isInteger(factor)?'':'≈ ')+factor.toLocaleString('ru-RU',{maximumFractionDigits:2})+' : 1'):delta(sum(x.book.chapters),sum(y.book.chapters));
   $('.difference').innerHTML='<div class="parallel">'+line(0)+line(1)+'</div><div class="gaps"><div><span class="tag">Разница по главам</span>'+part+'</div><div><span class="tag">'+(same?'Больше к меньшему':'Разница по книгам')+'</span>'+whole+'</div></div>';
   const keys=pairKeys();
   document.querySelectorAll('[data-pair]').forEach((el,i)=>el.setAttribute('aria-pressed',String(keys[0]===presets[i][1]&&keys[1]===presets[i][2])));
 };
 function draw(){
   const top=Math.max(...slots.flatMap(s=>s.book.chapters));
   const step=top<=40?2:top<=100?10:20, ceiling=Math.ceil(top/step)*step;
   slots.forEach((s,i)=>{
     const {book:b}=s,vs=b.chapters,n=vs.length,ps=b.code==='PSA',unit=ps?'Псалом':'Глава';
     sel[i].value=b.code;
     cards[i].querySelector('.totals').innerHTML='<b>'+verses(sum(vs))+'</b><span>'+ (ps?n+' псалмов':chapters(n))+'</span>';
     const el=$('#chart'+i),peak=vs.indexOf(Math.max(...vs))+1,low=vs.indexOf(Math.min(...vs))+1;
     const data=catalog.filter(p=>citations.get(p).some(r=>r.code===b.code));
     const mark=k=>'<span style="left:'+((k-.5)*100/n)+'%">'+k+'</span>';
     const grid=[ceiling,ceiling/2,0].map((v,j)=>'<span style="top:'+(j*50)+'%">'+v+'</span>').join('');
     const label=k=>unit+' '+k+' · '+verses(vs[k-1]);
     el.innerHTML='<div class="plot" aria-hidden="true"><div class="guides">'+grid+'</div><div class="axis" style="--n:'+n+'"><div class="bars" style="--count:'+n+'">'+
       vs.map((v,k)=>'<i title="'+label(k+1)+'" style="--v:'+(v*100/ceiling)+'%"></i>').join('')+
       '</div><div class="ticks">'+(n===1?mark(1):mark(1)+(n>5?mark(Math.ceil(n/2)):'')+mark(n))+'</div></div></div>'+
       '<div class="navigator"><button data-step="-1" aria-label="Предыдущая глава, '+e(b.name)+'">−</button><span class="chosen"><span></span><b></b></span><button data-step="1" aria-label="Следующая глава, '+e(b.name)+'">+</button></div>'+
       '<input type="range" min="1" max="'+n+'" aria-label="'+unit+', '+e(b.name)+'" class="scrub" value="'+s.no+'"'+(n===1?' disabled hidden':'')+'>'+
       '<div class="extremes">'+(n===1?'<span>Единственная глава</span>':'<button data-no="'+low+'">Мин. '+vs[low-1]+'</button><button data-no="'+peak+'">Макс. '+vs[peak-1]+'</button>')+
       (data.length?'<a href="#library?in='+b.code+'">Схемы · '+data.length+' →</a>':'')+'</div>'+
       '<button class="read-book textlink" hidden></button><details><summary>Число стихов по '+(ps?'псалмам':'главам')+'</summary><div class="chapter-grid">'+vs.map((v,k)=>'<button data-no="'+(k+1)+'" aria-label="'+label(k+1)+'">'+(k+1)+' <b>'+v+'</b></button>').join('')+'</div></details>';
     const range=el.querySelector('input'),bars=el.querySelector('.bars'),stepButtons=el.querySelectorAll('[data-step]');
     const read=(k,notify=true)=>{
       s.no=Math.max(1,Math.min(n,k));range.value=s.no;
       bars.querySelector('.hot')?.classList.remove('hot');
       bars.children[s.no-1].classList.add('hot');
       el.querySelector('.chosen span').textContent=unit+' '+s.no;
       el.querySelector('.chosen b').textContent=verses(vs[s.no-1]);
       range.setAttribute('aria-valuetext',label(s.no));
       stepButtons[0].disabled=s.no===1;stepButtons[1].disabled=s.no===n;
       el.querySelectorAll('[data-no]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.no===s.no)));
       const readBtn=el.querySelector('.read-book');
       const start=readings[b.code+'.'+s.no+'.1'];
       readBtn.hidden=!start;
       if(start){
         readBtn.textContent=(ps?'Читать псалом ':'Читать главу ')+s.no;
         readBtn.onclick=()=>readPassage([books.indexOf(b)+1,s.no,start[0]+'–'+vs[s.no-1]]);
       }
       if(notify){report();save()}
     };
     read(s.no,false);
     range.oninput=()=>read(+range.value);
     el.onclick=ev=>{
       const btn=ev.target.closest('button');
       if(btn?.matches('[data-no],[data-step]'))read(btn.dataset.no?+btn.dataset.no:s.no+Number(btn.dataset.step));
       const bar=ev.target.closest('.bars i');
       if(bar)read([...bars.children].indexOf(bar)+1);
     };
   });
   report();
 }
 sel.forEach((s,i)=>s.onchange=()=>{slots[i]={book:getBook(s.value),no:1};draw();save()});
 $('#swap').onclick=()=>{slots.reverse();draw();save()};
 $('.examples .filters').onclick=ev=>{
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
   const list=books.filter((b,i)=>(!scope.selectedIndex||(scope.selectedIndex===1?i<39:i>=39))&&simplify(b.name).includes(simplify(bookQuery.value)));
   if(sort.value==='size')list.sort((a,b)=>value(b)-value(a));
   const max=Math.max(1,...list.map(value)),total=sum(list.map(value));
   $('.result').textContent=list.length?'Книг — '+list.length+' · '+(metric.value==='verses'?'стихов':'глав')+' — '+fmt(total):'Книга не найдена. Измените запрос или выберите другой Завет.';
   $('.load').hidden=list.length<=10;
   ranking.innerHTML=list.map(b=>'<button data-book="'+b.code+'" style="--tone:var(--'+(books.indexOf(b)<39?'blue':'green')+')"><span>'+e(b.name)+'</span><span class="track"><i style="width:'+(value(b)*100/max)+'%"></i></span><b>'+fmt(value(b))+'</b></button>').join('');
 };
 $('.toolbar').oninput=()=>{expand(false);rank();save()};
 assign.onchange=save;
 ranking.onclick=ev=>{
   const el=ev.target.closest('[data-book]');if(!el)return;
   const i=assign.selectedIndex;
   slots[i]={book:getBook(el.dataset.book),no:1};
   draw();save();sel[i].focus({preventScroll:true});
   cards[i].scrollIntoView({block:'start'});
 };
 expand(q.get('all')==='1');rank();
}
