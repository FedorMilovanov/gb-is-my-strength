const $=s=>document.querySelector(s);
const source=JSON.parse($('#source').textContent),sheets=folios(source);
const {books,readings}=source,main=$('#content'),dialog=$('#reading');
const fmt=x=>x.toLocaleString('ru-RU'),sum=xs=>xs.reduce((a,b)=>a+b,0);
const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const simplify=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
const bySlug=s=>sheets.find(p=>p.slug===s);
const compact=matchMedia('(max-width:750px)');
const labels=['Все схемы','Числа и события','Родословия','Евангелия','Устройство книг'];
const tags=p=>{
 const topics=[];
 if(['От Адама до Ноя','Семья Авраама','Дом Израиля','Дом Давида','Два родословия'].includes(p.section))topics.push(2);
 if(['Два родословия','Чтение Евангелий'].includes(p.section))topics.push(3);
 if(['Устройство книги','Откровение','Два родословия'].includes(p.section))topics.push(4);
 if(['lifetimes','nations','overlap','births','gospels','camp','silver','jeremiah','jonah','psalms','loaves','churches'].includes(p.slug))topics.push(1);
 return topics;
};
const order=['camp','jacob','loaves','psalms','jeremiah','churches','nations','jonah','silver','blessing','josephs','david'];
const featured=order.map(bySlug);
const catalog=[...featured,...sheets.filter(q=>!featured.includes(q))];
const hint=p=>p.refs.map(a=>a[2]).join(' · ');
const index=new Map(sheets.map(p=>[p,simplify([p.section,p.title,p.deck,p.caption,p.spots.flat().join(' '),hint(p),p.render(false)[1].replace(/<[^>]*>/g,' '),...p.refs.map(r=>books[r[0]-1].name)].join(' '))]));
const pad=i=>String(i).padStart(2,'0');
let active=null,highlight=-1,filter=0,search='',first='MAT',second='LUK',chapter=[0,0],metric='verses',testament=0,rankText='',rankSort='size';
function diagram(p,m=false,thumbnail=false){
 const [h,g]=p.render(m);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(m?360:1000)+' '+h+'" '+(thumbnail?'aria-hidden="true"':'role="img" aria-label="'+e(p.title+'. '+p.caption)+'"')+'>'+g+'</svg>';
}
function tile(p){
 return '<a class="tile" href="#'+p.slug+'"><figure>'+diagram(p,false,true)+'</figure><div class="tag">'+e(p.section)+'</div><h3>'+e(p.title)+'</h3><p>'+e(p.deck)+'</p></a>';
}
function metrics() {
 return '<div class="metrics">'+[[books.length,'книг'],[books.flatMap(b=>b.chapters).length,'глав'],[sum(books.flatMap(b=>b.chapters)),'стихов'],[sheets.length,'схем']].map(([n,s],i)=>'<a href="'+(i===3?'#library':'#books')+'"><b class="num">'+fmt(n)+'</b>'+s+'</a>').join('')+'</div>';
}
function front(){
 main.innerHTML='<div class="front"><div class="kicker">Синодальный перевод</div><h1>Библия <span>в схемах и числах</span></h1><p class="lead">Проследите родство, сопоставьте два рассказа или посмотрите, как устроена каждая книга.</p><div class="center"><a class="cta" href="#library">Выбрать схему  →</a><a class="textlink" href="#books">Сравнить книги</a></div></div>'+metrics()+
 '<div class="row section-head"><h2>С чего начать</h2><a class="textlink" href="#library">Все схемы →</a></div><div class="feature">'+featured.slice(0,3).map(tile).join('')+'</div>'+
 '<section class="full-row"><div><div class="kicker">Сравнение · Псалтирь</div><h2>От двух стихов до 176</h2><p>Между псалмами 116 и 118 всего один псалом. Сколько места занял бы каждый из них, если обозначить один стих одним знаком?</p><a class="textlink" href="#psalms">Посмотреть ответ →</a></div><a href="#psalms" aria-label="Сравнить псалмы">'+diagram(bySlug('psalms'),false,true)+'</a></section>'+
 '<div class="row section-head"><h2>Читаем по темам</h2><a class="textlink" href="#books">По всем 66 книгам →</a></div><div class="feature">'+['jeremiah','david','churches'].map(x=>tile(bySlug(x))).join('')+'</div>';
}
function library(){
 main.innerHTML='<div class="intro"><div class="kicker">Библия в схемах и числах</div><h1>Схемы и диаграммы</h1></div><div class="toolbar"><input autocomplete="off" type="search" aria-label="Поиск по схемам" placeholder="Имя, книга или тема. Например, Иосиф" value="'+e(search)+'"><button class="btn" id="clear">Сбросить</button></div><div class="filters">'+labels.map((n,i)=>'<button data-tag="'+i+'">'+n+'</button>').join('')+'</div><p role="status" class="result"></p><div class="grid"></div>';
 const inp=$('.toolbar input');
 const apply=()=>{
   document.querySelectorAll('[data-tag]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===filter)));
   const list=catalog.filter(p=>(!filter||tags(p).includes(filter))&&simplify(search).split(' ').every(k=>index.get(p).includes(k)));
   $('.result').textContent=list.length?'Показано '+list.length+' из '+sheets.length:'Таких схем пока нет. Попробуйте другое имя или снимите фильтр.';
   $('.grid').innerHTML=list.map(tile).join('');
 };
 inp.oninput=()=>{search=inp.value;apply()};
 $('#clear').onclick=()=>{search=inp.value='';filter=0;apply();inp.focus()};
 $('.filters').onclick=ev=>{const b=ev.target.closest('button');if(b){filter=+b.dataset.tag;apply()}};
 apply();
}
function linesOf([id,ch,ref]){
 const text=ref.split(':')[1],xs=[];
 for(const a of text.split(',')){
   const r=a.split('–').map(Number);
   for(let j=r[0];j<=r.at(-1);j++){
     const [label,verse]=readings[books[id-1].code+'.'+ch+'.'+j];
     xs.push('<p><sup>'+e(label)+'</sup>'+e(verse)+'</p>');
   }
 }
 return xs.join('');
}
function modal(title,message){
 $('#dialog-title').textContent=title;
 $('#passage').innerHTML=message;
 dialog.showModal();dialog.scrollTop=0;
}
$('#close').onclick=()=>dialog.close();
$('#about').onclick=()=>modal('Как считали стихи','<p>Использовано издание <a href="https://ebible.org/find/details.php?id=russyn">eBible.org RUSSYN</a> от 25 ноября 2022 года. В нём 66 книг Синодального перевода.</p><p>Мы посчитали каждую непустую запись с номером главы и стиха. Если надписание псалма имеет номер, как Пс 3:1, оно вошло в сумму. В других изданиях нумерация может отличаться.</p><p>Ветхий Завет — 39 книг, 929 глав, 23 214 стихов. Новый Завет — 27 книг, 260 глав, 7 955 стихов.</p><p>Число стихов не равно объёму текста в словах или времени чтения.</p><p>Графика родословий использует гравюры из «Книги родов» ГБ. На листах с народами и хронологией основание расчёта указано отдельно.</p>');
function selectSpot(i){
 highlight=i===highlight?-1:i;
 document.querySelectorAll('.canvas [data-spot]').forEach(el=>el.classList.toggle('faint',highlight!==-1&&Number(el.dataset.spot)!==highlight));
 document.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.choice)===highlight)));
 $('.caption').textContent=highlight<0?active.caption:active.spots[highlight][1];
}
function sheetBody(p,m){
 return '<article class="sheet"><div class="kicker">'+e(p.section)+'</div><h1>'+e(p.title)+'</h1><p class="lead">'+e(p.deck)+'</p><figure class="canvas">'+diagram(p,m)+'</figure>'+
 '<div class="spotbar"><button data-choice="-1" aria-pressed="true">Вся схема</button>'+p.spots.map(([n,,c],i)=>'<button data-choice="'+i+'" style="--tone:var(--'+c+')" aria-pressed="false">'+e(n)+'</button>').join('')+'</div><p class="caption" aria-live="polite">'+e(p.caption)+'</p><div class="refs">'+p.refs.map((r,j)=>'<button title="Прочитать текст" data-ref="'+j+'">'+e(r[2])+'</button>').join('')+'</div></article>';
}
function plate(p){
 active=p;const i=sheets.indexOf(p),prev=sheets[(i+sheets.length-1)%sheets.length],next=sheets[(i+1)%sheets.length];
 const related=tags(p).includes(2)?['rodosloviye/','Родословие']:['camp','silver','jeremiah'].includes(p.slug)?['karty/','Библейские карты']:['hard-texts/','Трудные тексты'];
 main.innerHTML='<div class="row topline"><a href="#library">← Все схемы</a><div class="arrows"><a aria-label="Предыдущая схема" href="#'+prev.slug+'">←</a><span>'+pad(i+1)+' / '+sheets.length+'</span><a aria-label="Следующая схема" href="#'+next.slug+'">→</a></div></div>'+sheetBody(p,compact.matches)+
 '<div class="row bottom"><a href="https://gospod-bog.ru/'+related[0]+'">'+related[1]+' ↗︎</a><button type="button" class="btn" id="print">Печать</button><a class="textlink" href="#'+next.slug+'">'+e(next.title)+' →</a></div>';
 $('.sheet').onclick=evt=>{
   const el=evt.target.closest('[data-spot],[data-choice],[data-ref]');
   if(!el)return;
   if(el.hasAttribute('data-ref')){
     const r=p.refs[+el.dataset.ref];
     modal(r[2],'<p class="hint">Синодальный перевод · RUSSYN</p>'+linesOf(r));return;
   }
   selectSpot(Number(el.dataset.choice??el.dataset.spot));
 };
 $('#print').onclick=()=>window.print();
}
function redrawPaper(print){
 if(!active)return;
 const i=highlight;
 $('.canvas').innerHTML=diagram(active,!print&&compact.matches);
 highlight=-1;selectSpot(print?-1:i)
}
compact.addEventListener('change',()=>redrawPaper(false));
let before;
window.addEventListener('beforeprint',()=>{before=[highlight,document.documentElement.dataset.theme];setTheme(false);redrawPaper(true)});
window.addEventListener('afterprint',()=>{if(before){setTheme(before[1]==='dark');highlight=before[0];redrawPaper(false)}});
const getBook=code=>books.find(b=>b.code===code);
function statistics(){
 const options=books.map(b=>'<option value="'+b.code+'">'+e(b.name)+'</option>').join('');
 main.innerHTML='<div class="intro"><div class="kicker">Синодальный перевод · 66 книг</div><h1>Сколько стихов в книге?</h1><p class="lead">Выберите две книги. На обеих диаграммах один столбец соответствует одной главе, а высота показывает число стихов.</p></div>'+
 '<div class="stats">'+[0,1].map(i=>'<article style="--tone:var(--'+(i?'green':'blue')+')"><label class="tag" for="book'+i+'">'+(i?'Вторая книга':'Первая книга')+'</label><select id="book'+i+'">'+options+'</select><div id="chart'+i+'"></div></article>').join('')+'</div>'+
 '<p class="difference" role="status"></p><div class="center"><button id="method" class="textlink">Как считали стихи</button></div>'+
 '<div class="section-head row"><h2>Книги Библии</h2><span class="scale">Выберите строку для первой диаграммы</span></div>'+
 '<div class="toolbar"><input class="booksearch" type="search" aria-label="Найти книгу" placeholder="Название книги"><select id="scope" aria-label="Завет"><option>Вся Библия</option><option>Ветхий Завет</option><option>Новый Завет</option></select><select id="measure" aria-label="Что считать"><option value="verses">Стихи</option><option value="chapters">Главы</option></select><select id="sort" aria-label="Порядок"><option value="size">По убыванию</option><option value="text">По порядку книг</option></select></div><div class="result" role="status"></div><div class="ranking"></div><button class="btn load">Все книги</button>';
 const sel=[$('#book0'),$('#book1')];
 const draw=()=>{
   const a=[getBook(first),getBook(second)],max=Math.max(...a.flatMap(b=>b.chapters));
   a.forEach((b,i)=>{
     sel[i].value=b.code;
     const el=$('#chart'+i),vs=b.chapters;
     el.innerHTML='<h3>'+fmt(sum(vs))+' '+word(sum(vs),'стих','стиха','стихов')+'</h3><p class="scale">'+vs.length+' '+word(vs.length,'глава','главы','глав')+' · шкала до '+max+' '+word(max,'стиха','стихов','стихов')+'</p>'+
     '<div class="bars" aria-hidden="true">'+vs.map((v,k)=>'<i title="'+(k+1)+' — '+v+'" style="height:'+(v*100/max)+'%"></i>').join('')+'</div>'+
     '<span class="chosen"><span></span><b></b></span><input type="range" min="1" max="'+vs.length+'" aria-label="Глава, '+e(b.name)+'" class="scrub" value="'+(chapter[i]+1)+'"><details><summary>Число стихов по главам</summary><p class="note">'+vs.map((v,k)=>'Гл. '+(k+1)+' — '+v).join(' · ')+'</p></details>';
     const range=el.querySelector('input'),bars=el.querySelector('.bars');
     const read=k=>{
       chapter[i]=k;range.value=k+1;
       [...bars.children].forEach((x,j)=>x.classList.toggle('hot',j===k));
       el.querySelector('.chosen span').textContent=(b.code==='PSA'?'Псалом ':'Глава ')+(k+1);
       el.querySelector('.chosen b').textContent=vs[k]+' '+word(vs[k],'стих','стиха','стихов');
       range.setAttribute('aria-valuetext',el.querySelector('.chosen span').textContent+', '+el.querySelector('.chosen b').textContent)
     };
     read(chapter[i]);range.disabled=vs.length===1;
     range.oninput=()=>read(+range.value-1);
     bars.onclick=ev=>{const box=bars.getBoundingClientRect();read(Math.max(0,Math.min(vs.length-1,Math.floor((ev.clientX-box.left)*vs.length/box.width))))};
   });
   const d=sum(a[0].chapters)-sum(a[1].chapters);
   $('.difference').textContent=!d?'В выбранных книгах поровну стихов.':'В '+(d>0?'первой':'второй')+' книге на '+fmt(Math.abs(d))+' '+word(Math.abs(d),'стих','стиха','стихов')+' больше.';
 };
 sel.forEach((s,i)=>s.onchange=()=>{if(i)second=s.value;else first=s.value;chapter[i]=0;draw()});
 draw();$('#method').onclick=()=>$('#about').click();
 $('.load').onclick=()=>{const open=$('.ranking').classList.toggle('expand');$('.load').textContent=open?'Свернуть список':'Показать все книги';if(!open) $('.ranking').scrollIntoView()};
 const rank=()=>{
   const value=b=>metric==='verses'?sum(b.chapters):b.chapters.length;
   const list=books.filter((b,i)=>(!testament||(testament===1?i<39:i>=39))&&simplify(b.name).includes(simplify(rankText)));
   if(rankSort==='size')list.sort((a,b)=>value(b)-value(a));
   const max=Math.max(1,...list.map(value)),total=sum(list.map(value));
   $('.result').textContent=list.length?'Книг — '+list.length+' · '+(metric==='verses'?'стихов':'глав')+' — '+fmt(total):'Книга не найдена. Измените запрос или выберите другой Завет.';
   $('.load').hidden=list.length<=10;$('.ranking').classList.remove('expand');$('.load').textContent='Показать все книги';
   $('.ranking').innerHTML=list.map(b=>'<button data-book="'+b.code+'" style="--tone:var(--'+(books.indexOf(b)<39?'blue':'green')+')"><span>'+e(b.name)+'</span><span class="track"><i style="width:'+(value(b)*100/max)+'%"></i></span><b>'+fmt(value(b))+'</b></button>').join('');
 };
 $('.booksearch').value=rankText;$('#scope').selectedIndex=testament;$('#measure').value=metric;$('#sort').value=rankSort;
 $('.toolbar').oninput=()=>{rankText=$('.booksearch').value;testament=$('#scope').selectedIndex;metric=$('#measure').value;rankSort=$('#sort').value;rank()};
 $('.ranking').onclick=ev=>{const el=ev.target.closest('[data-book]');if(!el)return;first=el.dataset.book;chapter[0]=0;draw();sel[0].focus({preventScroll:true});$('.stats').scrollIntoView({block:'start'})};
 rank()
}
function word(n,a,b,c){return n%100>=11&&n%100<=14?c:n%10===1?a:n%10>1&&n%10<5?b:c}
function setTheme(dark){document.documentElement.dataset.theme=dark?'dark':'light';$('#theme').setAttribute('aria-pressed',String(dark))}
$('#theme').onclick=()=>setTheme(document.documentElement.dataset.theme!=='dark');
function render(){
 const hash=location.hash.slice(1),p=bySlug(hash),area=p?'library':hash==='library'||hash==='books'?hash:'home';
 if(dialog.open)dialog.close();
 document.querySelectorAll('nav a').forEach(el=>{if(el.hash==='#'+area)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 active=null;highlight=-1;
 if(p)plate(p);else if(area==='library')library();else if(area==='books')statistics();else front();
 document.title=main.querySelector('h1').textContent+' · Господь Бог';
 window.scrollTo(0,0);main.focus({preventScroll:true});
}
window.addEventListener('hashchange',()=>{if(location.hash!=='#content')render()});
window.addEventListener('keydown',evt=>{
 if(!active||dialog.open||evt.altKey||evt.ctrlKey||evt.metaKey)return;
 if(evt.key==='Escape')selectSpot(-1);
 if(evt.key==='ArrowRight'||evt.key==='ArrowLeft')location.hash=sheets[(sheets.indexOf(active)+sheets.length+(evt.key==='ArrowLeft'?-1:1))%sheets.length].slug;
});
render();

function paperIndex(){
 return [books.slice(0,39),books.slice(39)].map((bs,i)=>{
   const chapters=bs.flatMap(b=>b.chapters),top=Math.max(...bs.map(b=>sum(b.chapters)));
   const mid=Math.ceil(bs.length/2);
   const blocks=[bs.slice(0,mid),bs.slice(mid)].map(group=>'<table><thead><tr><th>Книга</th><th>Глав</th><th>Стихов</th></tr></thead><tbody>'+group.map(b=>'<tr><td>'+e(b.name)+'</td><td>'+b.chapters.length+'</td><td><span class="meter"><i style="width:'+100*sum(b.chapters)/top+'%"></i></span>'+fmt(sum(b.chapters))+'</td></tr>').join('')+'</tbody></table>');
   return '<article class="sheet summary"><div class="kicker">Библия в схемах и числах   /   Синодальный перевод</div><h1>'+(i?'Новый Завет':'Ветхий Завет')+'</h1><p class="lead">Книг — '+bs.length+'   ·   Глав — '+fmt(chapters.length)+'   ·   Стихов — '+fmt(sum(chapters))+'</p><div class="split">'+blocks.join('')+'</div><p class="note">Источник — eBible.org RUSSYN от 25 ноября 2022 года. Учтены все нумерованные стихи. Длина полосы показывает число стихов относительно самой большой по этому показателю книги Завета.</p></article>';
 }).join('');
}
