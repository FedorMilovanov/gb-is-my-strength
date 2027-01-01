const $=s=>document.querySelector(s);
const source=JSON.parse($('#source').textContent),sheets=folios(source);
const {books}=source,main=$('#content'),dialog=$('#reading');
const fmt=x=>x.toLocaleString('ru-RU'),sum=xs=>xs.reduce((a,b)=>a+b,0);
const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const simplify=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
const bySlug=s=>sheets.find(p=>p.slug===s);
const compact=matchMedia('(max-width:750px)');
const labels=['Все схемы','Числа и события','Родословия','Евангелия','Устройство книг'];
const tags=p=>{
 const topics=[];
 if(['От Адама до Ноя','Семья Авраама','Дом Израиля','Дом Давида','Два родословия'].includes(p.section))topics.push(2);
 if(p.slug==='echoes'||['Два родословия','Чтение Евангелий'].includes(p.section))topics.push(3);
 if(['Устройство книги','Откровение','Два родословия'].includes(p.section))topics.push(4);
 if(['lifetimes','nations','overlap','births','gospels','camp','silver','jeremiah','jonah','psalms','loaves','echoes','harmony','churches'].includes(p.slug))topics.push(1);
 return topics;
};
const order=['camp','jacob','loaves','echoes','harmony','gospels','psalms','jeremiah','churches','nations','jonah','silver','blessing','josephs','david'];
const featured=order.map(bySlug);
const catalog=[...featured,...sheets.filter(q=>!featured.includes(q))];
const supporting=p=>(source.witnesses[p.slug]||[]).flatMap(w=>w.links);
const allRefs=p=>p.refs.concat(supporting(p));
const hint=p=>allRefs(p).map(a=>a[2]).join(' · ');
// Keep author names distinct from incidental word endings and index common Russian forms.
const keywordFamilies=[
 'ной ноя ною ноем ное','иона ионы иону ионе ионой','церковь церкви церквей церквам церквях церковью',
 'скиния скинии скинию скинией','родословие родословия родословных родословную генеалогия генеалогии',
 'хлеб хлеба хлебы хлебов хлебами','рыба рыбы рыб рыбу рыбки рыбок','короба коробов короб','корзины корзина корзин',
 'семь семи 7','израиль израиля израилю израилем','моисей моисея моисею моисеем','иаков иакова иакову иаковом',
 'мать матери матерей','руфь руфи руфью','псалом псалмы псалмов псалтирь',
 'авраам аврааму авраама авраамом','мария марии марию марией','адам адама адаму адамом','сын сыновья сына сыновей'
];
const families=new Map(keywordFamilies.flatMap(s=>s.split(' ').map(key=>[key,s.split(' ')[0]])));
const catalogWord=key=>families.get(key)||key;
const index=new Map(sheets.map(p=>{
 const names=p.slug==='gospels'?source.sequences.flatMap(s=>s.occurrences.flatMap(o=>[o.name,o.sourceForm])).join(' '):'';
 const keywords=[p.section,p.title,p.deck,p.caption,names,p.spots.map(([n,d])=>n+' '+d).join(' '),
   hint(p),p.render(false)[1].replace(/<[^>]*>/g,' '),...allRefs(p).map(r=>books[r[0]-1].name),
   ...tags(p).map(i=>labels[i]),
   p.slug==='loaves'?'насыщение чудо умножение хлеба хлебов хлебами 12 5000 4000 пять тысяч четыре тысячи мальчик ячменные рыбы рыба рыбки корзины короба остаток остатки филипп андрей мужей женщин детей ячменных':'',
   p.slug==='psalms'?['акростих алфавит буквы иврит еврейский строфы строфа 22 8 псалом светильник',...source.psalm.terms.flatMap(t=>t.words),...source.psalm.groups.map(g=>g.name)].join(' '):'',
   p.slug==='harmony'?['параллели сравнить евангелисты синопсис',...Object.values(harmonyTerms),...source.harmony.flatMap(s=>[s.title,...s.rows.flatMap(r=>[r.question,r.label,...r.hits.filter(Boolean).map(h=>h.phrase)])])].join(' '):'',
   p.slug==='echoes'?['псалтирь цитата цитаты параллели новый завет писание связь камень строители',...source.echoes.flatMap(r=>[r.topic,r.left.phrase,r.right.phrase])].join(' '):'',
   p.slug==='churches'?'семь церквей апокалипсис':''];
 return [p,new Set(simplify(keywords.join(' ')).split(' ').map(catalogWord))];
}));
function hasKeyword(words,key){
 if(words.has(catalogWord(key)))return true;
 if(families.has(key)||/^\d+$/.test(key))return false;
 for(const t of words)if(t.startsWith(key))return true;
 return false;
}
const getBook=code=>books.find(b=>b.code===code);
const pad=i=>String(i).padStart(2,'0');
function word(n,a,b,c){return n%100>=11&&n%100<=14?c:n%10===1?a:n%10>1&&n%10<5?b:c}
const verses=n=>fmt(n)+' '+word(n,'стих','стиха','стихов');
const chapters=n=>fmt(n)+' '+word(n,'глава','главы','глав');
const inRange=(s,min,max,base=min)=>s!==null&&Number.isInteger(+s)&&+s>=min&&+s<=max?+s:base;
const anchor=(page,params={})=>{
 const q=new URLSearchParams();
 for(const [key,val] of Object.entries(params))if(val!=null&&(val!==''||(page==='words'&&['q','with'].includes(key))))q.set(key,val);
 const str=q.toString();
 return '#'+page+(str?'?'+str:'');
};
const target=()=>location.hash.slice(1).split('?')[0]||'home';
const params=()=>new URLSearchParams(location.hash.slice(1).split('?')[1]||'');
function replace(name,data){
 const url=anchor(name,data);
 history.replaceState(history.state,'',url);
 if(['books','library','words','synopsis','texts'].includes(name))remembered['#'+name]=url;
}
let active=null,highlight=-1,filter=0,search='',sourceBook='',view='';
const topics=['','numbers','family','gospels','structure'];
const criteria=()=>view==='verses'?{view,q:search,back:catalogReturn()}:{topic:topics[filter],q:search,in:sourceBook,view};
const routed=p=>matchedSheet(p,criteria());
const distinct=list=>[...new Set(list)];
const cited=books.filter((b,i)=>catalog.some(p=>allRefs(p).some(r=>r[0]===i+1)));
const verseNumbers=ref=>ref.split(':')[1].split(',').flatMap(chunk=>{
 const r=chunk.split('–').map(Number);
 return Array.from({length:1+r.at(-1)-r[0]},(_,i)=>r[0]+i);
});
const citations=new Map(catalog.map(p=>[p,allRefs(p).map(([id,ch,ref])=>{
 const b=books[id-1];
 return {code:b.code,ch,nums:verseNumbers(ref),names:bookAliases(b).map(simplify)};
})]));
function cites(p,{book,ch,a,b}){
 return citations.get(p).some(r=>r.code===book.code&&r.ch===ch&&
   (!a||r.nums.some(n=>n>=a&&n<=b)));
}
function matches(){
 const q=simplify(search);
 const ref=parseReference(search);
 if(ref?.error)return [];
 const parts=q.split(' ');
 return catalog.filter(p=>{
   if(filter&&!tags(p).includes(filter))return false;
   const sources=citations.get(p);
   if(sourceBook&&!sources.some(r=>r.code===sourceBook))return false;
   if(ref)return cites(p,ref);
   return !q||parts.every(k=>hasKeyword(index.get(p),k))||sources.some(r=>r.names.includes(q));
 });
}
function diagram(p,m=false,thumbnail=false){
 const [h,g]=p.render(m);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(m?360:1000)+' '+h+'" '+(thumbnail?'aria-hidden="true"':'role="img" aria-label="'+e(p.title+'. '+p.caption)+'"')+'>'+g+'</svg>';
}
function specificSpot(p,ref){
 if(!ref?.a)return null;
 if(p.slug==='churches'){
   const at=p.spots.findIndex(([,,,letter])=>ref.book.code==='REV'&&letter.ch===ref.ch&&ref.a>=letter.first&&ref.b<=letter.last);
   return at<0?null:at+1;
 }
 const candidates=[];
 source.witnesses[p.slug].forEach(({links},i)=>{
   if(links.some(([id,ch,label])=>{
     if(books[id-1]!==ref.book||ch!==ref.ch)return false;
     const nums=verseNumbers(label);
     return nums.includes(ref.a)&&nums.includes(ref.b);
   }))candidates.push(i+1);
 });
 return candidates.length===1?candidates[0]:null;
}
function matchedSheet(p,options){
 const ref=parseReference(options.q),key=simplify(options.q);
 const named=p.spots.findIndex(([title])=>key&&simplify(title)===key);
 const pick=p.slug==='gospels'&&nameMatches(options.q).length?null:
   options.view==='verses'&&ref?.a?guideBranches(p,ref.book,ref.ch,ref.a)[0]?.pick:
   named>=0?named+1:specificSpot(p,ref);
 return anchor(p.slug,{...options,pick});
}
function tile(p,filtered=false){
 const summary=distinct(allRefs(p).map(([,,ref])=>ref.split(':')[0]));
 const key=p.slug==='harmony'?'5 событий · 25 вопросов · 89 глав':p.slug==='echoes'?echoCounts():p.slug==='loaves'?'Мф 14–16 · Мк 6 и 8 · Лк 9 · Ин 6':summary.join(' · ');
 return '<a class="tile" data-sheet="'+p.slug+'" href="'+e(filtered?matchedSheet(p,criteria()):'#'+p.slug)+'"><figure><svg class="cover" viewBox="0 0 360 164" aria-hidden="true">'+p.cover()+'</svg></figure>'+
   '<div class="tile-copy"><div class="tag">'+e(p.section)+'<svg viewBox="0 0 24 24" class="button-icon" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg></div><h3>'+e(p.title)+'</h3><p>'+e(p.slug==='echoes'?'Как Иоанн и Павел цитируют разные части одного стиха? Сопоставьте слова псалма с обоими отрывками.':p.deck)+'</p><span class="byline">'+e(key)+'</span></div></a>';
}
function metrics() {
 return '<div class="metrics">'+[[books.length,'книг'],[books.flatMap(b=>b.chapters).length,'глав'],[sum(books.flatMap(b=>b.chapters)),'стихов'],[sheets.length,'схем']].map(([n,s],i)=>'<a href="'+(i===3?'#library':i===2?'#home?n=15585':i===1?'#books?panel=lengths':'#books')+'"><b class="num">'+fmt(n)+'</b>'+s+'</a>').join('')+'</div>';
}
function front(){
 main.innerHTML='<div class="front"><div class="kicker">Синодальный перевод</div><h1>Библия <span>в схемах и числах</span></h1><p class="lead">Проследите родство, сопоставьте два рассказа или посмотрите, как устроена каждая книга.</p><div class="center"><a class="cta" href="#library">Выбрать схему  →</a><a class="textlink" href="#books">Сравнить книги</a></div></div>'+metrics()+
 '<div class="explore-pair"><a href="#synopsis"><svg aria-hidden="true" viewBox="0 0 68 64"><path d="M2 44Q14 31 27 9L46 37M37 24l9-10 20 30M10 44h48M18 51h32M27 58h14"/><circle cx="56" cy="8" r="5"/><path d="m18 23 10-1 10 5"/></svg><div><h2>Синхронизация Евангелий</h2><p>89 глав · 3 779 стихов · Хронология</p></div><i>→</i></a><a href="#texts"><svg aria-hidden="true" viewBox="0 0 68 64"><path d="M16 8h36v48H16zM9 5h7v54H9zm43 0h7v54h-7zM24 37l10-17 10 17m-15-6h10M23 45h22"/></svg><div><h2>Текст и переводы</h2><p>Септуагинта, Вульгата и нумерация псалмов</p></div><i>→</i></a></div>'+
 '<div class="row section-head"><h2>С чего начать</h2><div class="home-routes"><a class="textlink" href="#library?view=verses">Схемы по стихам →</a><a class="textlink" href="#library">Все схемы →</a></div></div><div class="feature">'+['camp','echoes','harmony'].map(x=>tile(bySlug(x))).join('')+'</div>'+
 '<section id="sequence"></section>'+
 '<a class="word-portal" href="'+anchor('words',{q:'свят',double:1})+'"><div><div class="kicker">Слова в Писании</div><h2>Трижды «Свят» в одном стихе</h2><p>Слово «свят» встречается 36 раз в 30 стихах. Найдите стихи, где оно звучит несколько раз.</p><span class="textlink">Посмотреть по книгам →</span></div><blockquote><span>«Свят, Свят, Свят</span> Господь Саваоф!<br>вся земля полна славы Его!»<cite>Исаия 6:3</cite></blockquote></a>'+

 '<section id="ps-preview"></section>'+
 '<div class="row section-head"><h2>Читаем по темам</h2><a class="textlink" href="#books">По всем 66 книгам →</a></div><div class="feature">'+['loaves','gospels','churches'].map(x=>tile(bySlug(x))).join('')+'</div>';
 sequence();psalmPreview();
}
// A valid Scripture address remains readable even when no diagram cites it.
function libraryReading(ref,offerGuide=false){
 const panel=$('#catalog-passage');
 panel.hidden=!ref?.book;
 panel.replaceChildren();
 if(panel.hidden)return;
 const {book,ch,a,b}=ref,part=a?a===b?a:a+'–'+b:'';
 const citation=chapterRef(book,ch,part),label=part?citation[2]:book.short+' '+ch;
 const lines=chapterText(book,ch);
 panel.innerHTML='<div><b>'+e(label)+'</b><button class="textlink">'+(a?'Читать в главе':'Читать главу')+' →</button></div>'+
   (a?'<blockquote>'+e(lines[a-1])+'</blockquote>':'')+
   (a&&a!==b?'<small>Показан первый стих из '+(b-a+1)+'.</small>':'');
 panel.querySelector('button').onclick=()=>readPassage(citation,!!a);
 if(offerGuide&&a){
   const links=catalog.filter(p=>cites(p,ref));
   if(!links.length)return;
   const one=links.length===1;
   const link=document.createElement('a');
   link.className='textlink';
   link.href=one?matchedSheet(links[0],{q:label}):anchor('library',{q:label,view:a===b?'verses':''});
   link.textContent=one?'Схема «'+links[0].title+'» →':'Схемы · '+links.length+' →';
   panel.append(link);
 }
}
function library(){
 if(view==='verses')return verseGuide();
 main.innerHTML='<section class="study catalog-head"><div class="intro"><div class="kicker">Библия в схемах и числах</div><h1>Схемы и диаграммы</h1>'+
   '<a class="guide-launch" id="verse-link" href="#library?view=verses"><svg class="button-icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#mark" width="38" height="38" transform="translate(0 1) scale(.6)"/></svg>По стихам <span aria-hidden="true">→</span></a></div></section><div class="toolbar"><input autocomplete="off" type="search" maxlength="120" aria-label="Поиск по схемам" placeholder="Иосиф, скиния или Быт 48:14" value="'+e(search)+'"><select id="book-filter" aria-label="Книга в источниках"><option value="">Все книги</option>'+cited.map(b=>'<option value="'+b.code+'">'+e(b.name)+'</option>').join('')+'</select><button class="btn" id="clear">Сбросить</button></div><div class="filters">'+labels.map((n,i)=>'<button data-tag="'+i+'">'+n+'</button>').join('')+'</div><section id="catalog-passage" aria-label="По ссылке" hidden></section><div class="row sortline"><p role="status" class="result"></p><div class="view"><button data-layout="">Галерея</button><button data-layout="list">Список</button></div></div><div class="grid"></div>';
 const inp=$('.toolbar input'),select=$('#book-filter');
 select.value=sourceBook;
 const apply=(save=true)=>{
   if(save)replace('library',criteria());
   document.querySelectorAll('[data-tag]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===filter)));
   document.querySelectorAll('[data-layout]').forEach(el=>el.setAttribute('aria-pressed',String(view===el.dataset.layout)));
   const list=matches(),ref=parseReference(search);
   libraryReading(ref);
   const first=guideTarget(list,ref);
   const addr=first?first.book.short+' '+first.ch+(first.a?':'+first.a:''):'';
   $('#verse-link').href=anchor('library',{view:'verses',q:addr,back:catalogQuery(criteria())});
   $('#verse-link').title=addr?'Показать на шкале · '+addr:'Открыть указатель по стихам';
   $('.result').textContent=list.length===sheets.length?'Все '+sheets.length+' схем':list.length+' из '+sheets.length;
   $('.grid').classList.toggle('list',view==='list');
   $('.grid').innerHTML=list.length?list.map(p=>tile(p,true)).join(''):'<div class="empty"><h3>Совпадений нет</h3><p>'+e(ref?.error||(ref?.book?'В этой подборке нет схем со ссылкой на выбранный текст.':'Выберите другую тему или проверьте ссылку. Поиск учитывает отрывки схемы и стихи в пояснениях.'))+'</p><button class="textlink" id="reset">Показать все схемы</button></div>';
   if($('#reset'))$('#reset').onclick=()=>$('#clear').click();
 };
 inp.oninput=()=>{search=inp.value;apply()};
 inp.onkeydown=ev=>{
   if(ev.key!=='Enter'||ev.isComposing)return;
   ev.preventDefault();
   const links=document.querySelectorAll('.grid .tile');
   if(links.length===1)links[0].click();
   else if(links.length)links[0].focus();
   else $('#catalog-passage button')?.click();
 };
 select.onchange=()=>{sourceBook=select.value;apply()};
 $('#clear').onclick=()=>{search=inp.value=sourceBook=select.value='';filter=0;apply();inp.focus()};
 $('.filters').onclick=ev=>{const b=ev.target.closest('button');if(b){filter=+b.dataset.tag;apply()}};
 $('.view').onclick=ev=>{const b=ev.target.closest('button');if(b){view=b.dataset.layout;apply()}};
 apply(false);
}
// One step for a dialog, including changes between the excerpt and chapter views.
// Preserve the live sheet, selection, scroll and browser focus on dismissal.
let overlayId=0,underlay='',lastScroll=0,closing=false;
function closeReading(){
 if(!dialog.open||closing)return;
 if(history.state?.overlay&&underlay===location.hash){
   closing=true;
   history.back();
 }else dialog.close();
}
function modal(title,message,mode=''){
 dialog.className=mode;
 $('#dialog-title').textContent=title;
 $('#passage').innerHTML=message;
 if(!dialog.open){
   underlay=location.hash;
   history.replaceState({...history.state,y:scrollY},'');
   history.pushState({overlay:++overlayId},'');
   dialog.showModal();
 }
 dialog.scrollTop=0;
}
function readPassage(r,context=false,returnToSearch=null,phrase=''){
 const [id,ch,ref]=r,book=books[id-1],selected=verseNumbers(ref),count=book.chapters[ch-1];
 const full=selected.length===count,heading=book.name+' · '+(book.code==='PSA'?'Псалом ':'Глава ')+ch;
 const first=selected[0],last=selected.at(-1),continuous=last-first+1===selected.length;
 const related=continuous?catalog.filter(p=>cites(p,{book,ch,a:first,b:last})):[];
 const query=full?book.short+' '+ch:ref;
 const offer=related.length&&(target()!=='library'||returnToSearch)&&(related.length>1||related[0]!==active);
 const single=related.length===1;
 const destination=single?matchedSheet(related[0],{q:query}):anchor('library',{q:query,view:first===last?'verses':''});
 const schemes=offer?'<a class="to-sheets" href="'+e(destination)+'">'+(single?'К схеме →':'Схемы · '+related.length)+'</a>':'';
 const show=all=>{
   const focus=new Set(selected),nums=all?Array.from({length:count},(_,i)=>i+1):selected;
   const lines=nums.map((j,i)=>{
     const verse=chapterText(book,ch)[j-1];
     const gap=i>0&&nums[i-1]+1<j?'<div class="gap" aria-label="Пропуск">···</div>':'';
     return gap+verseLine(book,ch,j,verse,all&&focus.has(j),focus.has(j)?phrase:'');
   }).join('');
   const back=returnToSearch?'<button class="textlink" id="back-hits">← К поиску</button>':'<span class="hint">Синодальный перевод</span>';
   const dest=returnToSearch?anchor('books',{a:book.code+'.'+ch,b:latestPair[1]===book.code+'.'+ch?latestPair[0]:latestPair[1]}):statsFor(book.code,ch,undefined,phrase?first:0);
   const goWeave=id>=40&&id<=43&&!(target()==='synopsis'&&params().get('mode')==='full')?
     '<a href="'+e(weaveHref(weavePlace(id-40,ch,first),true,[id-40,ch,first].join('.')))+'" class="to-weave">В своде →</a>':'';
   const chart=target()==='books'&&!returnToSearch?'':'<a href="'+e(dest)+'">На диаграмме →</a>';
   modal(all||full?heading:ref,'<div class="read-tools">'+back+
     (!full?'<button class="textlink" id="context" aria-pressed="'+all+'">'+(all?'Только отрывок':'Вся глава')+'</button>':'')+
     chart+schemes+goWeave+'</div>'+lines,'scripture');
   if(returnToSearch)$('#back-hits').onclick=returnToSearch;
   if(!chart&&!schemes&&!goWeave&&full&&!returnToSearch)$('.read-tools').hidden=true;
   if(returnToSearch)$('#back-hits').focus({preventScroll:true});
   dialog.style.setProperty('--reading-top',$('.dialogbar').offsetHeight+'px');
   if(!full)$('#context').onclick=()=>{show(!all);$('#context').focus({preventScroll:true})};
   if(all){
     const top=$('.emphasis').getBoundingClientRect().top-$('.read-tools').getBoundingClientRect().bottom;
     dialog.scrollTop=Math.max(0,top-5);
   }
 };
 show(context&&!full);
}
new ResizeObserver(()=>{
 if(dialog.open)dialog.style.setProperty('--reading-top',$('.dialogbar').offsetHeight+'px');
}).observe($('.dialogbar'));
dialog.addEventListener('click',ev=>{
 if(ev.target!==dialog)return;
 const b=dialog.getBoundingClientRect();
 if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)closeReading();
});
$('#close').onclick=closeReading;
dialog.addEventListener('cancel',ev=>{ev.preventDefault();closeReading()});
$('#about').onclick=()=>modal('Как считали стихи','<p>Использовано издание <a href="https://ebible.org/find/details.php?id=russyn">eBible.org RUSSYN</a> от 25 ноября 2022 года. В нём 66 книг Синодального перевода.</p><p>Мы посчитали каждую непустую запись с номером главы и стиха. Если надписание псалма имеет номер, как Пс 3:1, оно вошло в сумму. В других изданиях нумерация может отличаться. На обзорной шкале стихи идут в порядке книг этого издания. В автономную версию входит текст всех 1 189 глав. Поиск фразы учитывает форму и порядок слов, пропуская знаки препинания. Буквы «е» и «ё» считаются одинаковыми.</p><p>Ветхий Завет — 39 книг, 929 глав, 23 214 стихов. Новый Завет — 27 книг, 260 глав, 7 955 стихов.</p><p>Число стихов не равно объёму текста в словах или времени чтения.</p><p>Графика родословий использует гравюры из «Книги родов» ГБ. На листах с народами и хронологией основание расчёта указано отдельно.</p>');
function spotWitness(w){
 if(!w)return '';
 const [id,ch,label]=w.verse,v=verseNumbers(label)[0];
 const text=chapterText(books[id-1],ch)[v-1];
 const open=(code,ref)=>'<button data-witness="'+code+'" aria-label="Открыть '+e(ref[2])+'">'+e(ref[2])+'</button>';
 const related=w.links.map((ref,k)=>ref[2]===label?'':open(k,ref)).join('');
 return '<blockquote>'+open('key',w.verse)+'<span>'+e(text)+'</span></blockquote>'+
   (w.note?'<p class="reading-note">'+e(w.note)+'</p>':'')+
   (related?'<div class="read-more"><span>Связанные отрывки</span>'+related+'</div>':'');
}
function positionNote(above=false){
 const note=$('.explanation'),canvas=$('.canvas');
 if(above){
   if(note.nextElementSibling!==canvas)canvas.before(note);
 }else if(note.previousElementSibling!==$('.spotbar'))$('.spotbar').after(note);
}
function showSpot(i){
 if(i<0&&active.slug!=='churches')positionNote();
 highlight=i;
 document.querySelectorAll('.canvas [data-spot]').forEach(el=>{
   const selected=Number(el.dataset.spot)===i;
   el.classList.toggle('faint',i!==-1&&!selected);
   el.classList.toggle('picked',selected);
 });
 document.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.choice)===i)));
 if(active.slug==='churches'){showLetter(active,i);return}
 const panel=$('.explanation'),spot=active.spots[i];
 panel.classList.toggle('lit',!!spot);
 panel.style.setProperty('--tone',spot?'var(--'+spot[2]+')':'var(--gold)');
 $('.explanation strong').textContent=spot?spot[0]:'';
 $('.caption').textContent=spot?spot[1]:active.caption;
 $('.spot-witness').innerHTML=spotWitness(source.witnesses[active.slug]?.[i]);
 connectNames(active);
 panel.scrollTop=0;
}
function selectSpot(i){
 showSpot(i===highlight?-1:i);
 replace(active.slug,selectionState(active));
 const [id,ch]=primaryReference(active);
 $('#compare-sources').href=statsFor(books[id-1].code,ch);
}
function primaryReference(p){
 if(p.slug==='churches')return [66,p.spots[highlight]?.[3].ch||2];
 return source.witnesses[p.slug]?.[highlight]?.links[0]||p.refs[0];
}
function sheetBody(p,m){
 if(p.slug==='harmony')return '<article class="sheet four-sheet"><div class="kicker">'+e(p.section)+'</div><h1>'+e(p.title)+'</h1><p class="lead">'+e(p.deck)+'</p>'+
   '<figure class="canvas">'+diagram(p,m)+'</figure><p class="caption">'+e(p.caption)+'</p><div id="four-study"></div><a class="textlink noprint" href="#synopsis">Синхронизация Евангелий · 42 темы →</a></article>';
 if(p.slug==='echoes')return '<article class="sheet echo-sheet"><div class="kicker">'+e(p.section)+'</div><h1>'+e(p.title)+'</h1><p class="lead">'+e(p.deck)+'</p>'+
   '<figure class="canvas">'+diagram(p,m)+'</figure><p class="caption">'+e(p.caption)+'</p><div id="echo-study" class="noprint"></div></article>';
 if(['psalms','loaves'].includes(p.slug))return '<article class="sheet '+(p.slug==='psalms'?'ps-sheet':'loaves-sheet')+'"><div class="kicker">'+e(p.section)+'</div><h1>'+e(p.title)+'</h1><p class="lead">'+e(p.deck)+'</p>'+
   '<figure class="canvas">'+diagram(p,m)+'</figure><p class="caption">'+e(p.caption)+'</p>'+(p.slug==='psalms'?psalmScreen():mealScreen())+
   '<div class="refs">'+p.refs.map((r,j)=>'<button data-ref="'+j+'">'+e(r[2])+'</button>').join('')+'</div></article>';
 const church=p.slug==='churches',gospels=p.slug==='gospels';
 return '<article class="sheet'+(church?' letters':gospels?' gospel-sheet':'')+'"><div class="kicker">'+e(p.section)+'</div><h1>'+e(p.title)+'</h1><p class="lead">'+e(p.deck)+'</p><figure class="canvas">'+diagram(p,m)+'</figure>'+
 (gospels?nameStudy():'')+
 (church?lettersPanel(p)+'<p class="print-caption">'+e(p.caption)+'</p>':
 '<div class="spotbar"><button data-choice="-1" aria-pressed="true">'+(gospels?'Как считали':'Вся схема')+'</button>'+p.spots.map(([n,,c],i)=>'<button data-choice="'+i+'" style="--tone:var(--'+c+')" aria-pressed="false">'+e(n)+'</button>').join('')+'</div>'+
 '<div class="explanation" aria-live="polite"><strong></strong><p class="caption">'+e(p.caption)+'</p><div class="spot-witness noprint"></div><button class="dismiss noprint" aria-label="Снять выделение">×</button></div>')+
 '<div class="refs">'+p.refs.map((r,j)=>'<button title="Прочитать текст" data-ref="'+j+'">'+e(r[2])+'</button>').join('')+'</div></article>';
}
function plate(p){
 active=p;
 let list=matches();
 if(!list.includes(p)){filter=0;search=sourceBook='';if(view==='verses')view='';list=catalog}
 const i=list.indexOf(p),prev=list[(i+list.length-1)%list.length],next=list[(i+1)%list.length],solo=list.length===1;
 const related=tags(p).includes(2)?['rodosloviye/','Родословие']:['camp','silver','jeremiah'].includes(p.slug)?['karty/','Библейские карты']:['hard-texts/','Трудные тексты'];
 const link=(q,name,s,rel)=>'<a aria-label="'+name+'" rel="'+rel+'" title="'+e(q.title)+'" href="'+e(routed(q))+'">'+s+'</a>';
 const arrows=solo?'<span>1 из 1</span>':link(prev,'Предыдущая схема','←','prev')+'<span>'+pad(i+1)+' / '+pad(list.length)+'</span>'+link(next,'Следующая схема','→','next');
 const back=anchor('library',criteria());
 const pick=inRange(params().get('pick'),0,p.spots.length);
 highlight=pick-1;
 const firstRef=primaryReference(p);
 main.innerHTML='<div class="row topline"><a href="'+e(back)+'" data-return="'+p.slug+'">← '+(view==='verses'?'К стиху '+e(search):list.length<catalog.length?'К подборке':'Все схемы')+'</a><div class="arrows">'+arrows+'</div></div>'+sheetBody(p,compact.matches)+
 '<div class="row bottom"><a href="https://gospod-bog.ru/'+related[0]+'">'+related[1]+' ↗︎</a><a id="compare-sources" href="'+e(statsFor(books[firstRef[0]-1].code,firstRef[1]))+'">Сравнить главы</a><button type="button" class="btn" id="print">Печать</button>'+
 (solo?'<a class="textlink" href="#library">Все схемы →</a>':'<a class="textlink" href="'+e(routed(next))+'">'+e(next.title)+' →</a>')+'</div>';

 $('#print').onclick=()=>window.print();
 if(p.slug==='harmony'){bindHarmony();return}
 if(p.slug==='echoes'){bindEchoes();return}
 if(['psalms','loaves'].includes(p.slug)){
   $('.refs').onclick=ev=>{
     const el=ev.target.closest('[data-ref]');
     if(el)readPassage(p.refs[+el.dataset.ref]);
   };
   if(p.slug==='psalms')bindPsalm();else bindMeals();
   return;
 }
 if(p.slug==='churches'){
   $('.sheet').onclick=evt=>handleLetters(evt,p);
   if(pick)showSpot(pick-1);
   return;
 }
 $('.sheet').onclick=evt=>{
   const el=evt.target.closest('[data-spot],[data-choice],[data-ref],[data-witness],.dismiss');
   if(!el)return;
   if(el.hasAttribute('data-ref')){readPassage(p.refs[+el.dataset.ref]);return}
   if(el.hasAttribute('data-witness')){
     const w=source.witnesses[p.slug][highlight],key=el.dataset.witness;
     readPassage(key==='key'?w.verse:w.links[+key]);return;
   }
   if(el.matches('.dismiss')){
     const chosen=$('[data-choice="'+highlight+'"]');selectSpot(-1);chosen?.focus();return;
   }
   const box=$('.canvas').getBoundingClientRect();
   const high=el.hasAttribute('data-spot')&&evt.clientY<box.top+box.height/2&&box.height>innerHeight*.62;
   positionNote(high);
   selectSpot(Number(el.dataset.choice??el.dataset.spot));
   if(highlight>=0){
     $('.explanation').scrollIntoView({block:'nearest'});
   }
 };
 if(p.slug==='gospels')bindNames();
 else connectNames(p);
 if(pick){positionNote(compact.matches&&p.slug!=='gospels');showSpot(pick-1)}
}
function redrawPaper(print){
 if(!active)return;
 $('.canvas').innerHTML=diagram(active,!print&&compact.matches);
 if(print&&active.slug==='psalms')$('#ps-study')?.printSelection?.();
 if(!['churches','loaves','psalms','echoes','harmony'].includes(active.slug))showSpot(print?-1:highlight);
}
compact.addEventListener('change',()=>redrawPaper(false));
let before;
window.addEventListener('beforeprint',()=>{before=[highlight,document.documentElement.dataset.theme,active&&$('.explanation')?.nextElementSibling===$('.canvas')];setTheme(false);redrawPaper(true)});
window.addEventListener('afterprint',()=>{if(before){setTheme(before[1]==='dark');highlight=before[0];redrawPaper(false);if(before[2])positionNote(true);before=null}});
function statsFor(code,ch,wordUrl=location.hash,verse=0){
 if(!active){
   if($('#ord-chart'))return $('#ord-chart').getAttribute('href');
   const b=latestPair[1];
   const origin=target()==='library'?{...criteria(),from:'library'}:
     ['synopsis','texts'].includes(target())?{from:target(),desk:location.hash}:
     target()==='words'?{from:'words',backWords:wordUrl,verse:verse||null}:{};
   return anchor('books',{a:code+'.'+ch,b:b===code+'.'+ch?latestPair[0]:b,...origin});
 }
 if(active.slug==='harmony'&&$('#four-study')?.dataset.mode){
   const state=JSON.parse($('#four-study').dataset.mode);
   const item=source.harmony.find(s=>s.key===state.scene);
   const chapters=state.bars?.split('.');
   const ids=state.duo.split('').map(i=>{
     const [id,n]=item.refs[+i];return books[id-1].code+'.'+(chapters?.[i]||n);
   });
   const a=code+'.'+ch,b=ids.find(k=>!k.startsWith(code+'.'));
   return anchor('books',{a,b,from:'harmony',...criteria(),...state});
 }
 if(active.slug==='echoes'&&$('#echo-study')?.dataset.mode){
   const state=JSON.parse($('#echo-study').dataset.mode);
   const item=source.echoes.find(r=>r.key===state.link);
   const ids=[item.left,item.right].map(({ref:[id,no]})=>books[id-1].code+'.'+no);
   const a=code+'.'+ch,b=ids.find(k=>k!==a);
   return anchor('books',{a,b,from:'echoes',...criteria(),...state});
 }
 if(active.slug==='psalms'&&$('#ps-study')?.dataset.mode){
   const ps=JSON.parse($('#ps-study').dataset.mode);
   return anchor('books',{a:code+'.'+ch,b:'PSA.'+(ch===118?116:118),from:'psalms',...criteria(),...ps});
 }
 if(active.slug==='loaves'&&$('#meal-study')?.dataset.mode){
   const state=JSON.parse($('#meal-study').dataset.mode);
   const ids=state.pair.split('.').map(k=>source.meals.find(r=>r.key===k)).map(r=>r.code+'.'+r.ch);
   const a=code+'.'+ch,b=ids.includes(a)?ids.find(s=>s!==a):a==='MAT.16'?'MRK.8':'MAT.16';
   return anchor('books',{a,b,from:'loaves',...criteria(),...state});
 }
 if(active.slug==='churches'&&code==='REV'){
   return anchor('books',{a:code+'.'+ch,b:'REV.'+(ch===2?3:2),from:active.slug,...selectionState(active)});
 }
 const refs=active.refs.concat(source.witnesses[active.slug]?.[highlight]?.links||[]);
 const other=refs.find(([id])=>books[id-1].code!==code)||refs.find(([,n])=>n!==ch);
 const b=other?books[other[0]-1].code+'.'+other[1]:code==='LUK'?'MAT.1':'LUK.3';
 return anchor('books',{a:code+'.'+ch,b,from:active.slug,...selectionState(active)});
}
function setTheme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light';
 $('#theme').setAttribute('aria-pressed',String(dark));
 $('#theme').title=dark?'Включить светлую тему':'Включить тёмную тему';
}
const systemTheme=matchMedia('(prefers-color-scheme:dark)');
let savedTheme;
try{savedTheme=localStorage.getItem('gb.schemes.theme')}catch{}
setTheme(savedTheme?savedTheme==='dark':systemTheme.matches);
systemTheme.addEventListener('change',()=>{if(!savedTheme)setTheme(systemTheme.matches)});
$('#theme').onclick=()=>{
 setTheme(document.documentElement.dataset.theme!=='dark');
 savedTheme=document.documentElement.dataset.theme;
 try{localStorage.setItem('gb.schemes.theme',savedTheme)}catch{}
};
const remembered={};
let latestPair=['MAT.1','LUK.3'];
function render(){
 if(disposeRelief){disposeRelief();disposeRelief=null}
 const hash=target(),p=bySlug(hash),area=p?'library':['books','library','words','synopsis','texts'].includes(hash)?hash:'home',q=params();
 filter=Math.max(0,topics.indexOf(q.get('topic')));
 search=(q.get('q')||'').slice(0,120);
 view=['list','verses'].includes(q.get('view'))?q.get('view'):'';
 sourceBook=cited.find(b=>b.code===q.get('in'))?.code||'';
 if(view==='verses'){filter=0;sourceBook=''}
 if(dialog.open)dialog.close();
 if(['books','library','words','synopsis','texts'].includes(hash))remembered['#'+hash]=location.hash;
 document.querySelectorAll('nav a').forEach(el=>{if(el.hash==='#'+area)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 active=null;highlight=-1;
 if(area==='synopsis')synopsis();else if(area==='texts')textsDesk();else if(p)plate(p);else if(area==='library')library();else if(area==='books')statistics();else if(area==='words')wordExplorer();else front();
 document.title=main.querySelector('h1').innerText.replaceAll('\n',' ')+' · Господь Бог';
 const state=history.state,back=state?.tile&&Array.from(document.querySelectorAll('[data-sheet]')).find(el=>el.dataset.sheet===state.tile);
 window.scrollTo(0,state?.y||0);(back||main).focus({preventScroll:true});
 if(back&&state.y==null)back.scrollIntoView({block:'center'});
 if(state?.y==null&&p&&highlight>=0){
   if(p.slug==='churches'){
     if(matchMedia('(max-width:920px)').matches)$('#letter-proof').scrollIntoView({block:'start'});
   }else if(parseReference(search)?.a)$('.explanation').scrollIntoView({block:'nearest'});
 }
 if(state?.y==null&&area==='synopsis'&&q.get('mode')==='full'&&q.has('unit')){
   const verse=$('.thread-verse.chosen'),unit=$('#unit-'+inRange(q.get('unit'),1,source.weave.rows.length));
   (verse||unit)?.scrollIntoView({block:verse?'center':'start'});
 }
 if(state?.y==null&&area==='synopsis'&&q.get('event')){
   const at=source.synopsis.pages.findIndex(p=>p.key===q.get('event'));
   if(at>=0)(q.get('mode')==='read'?$('#leaf-'+at):$('#syn-work'))?.scrollIntoView({block:'start'});
 }
 if(state?.y==null&&p?.slug==='harmony' &&$('#four-study').dataset.focus){
   const card=$('[data-four-card="'+$('#four-study').dataset.focus+'"]');
   card.scrollIntoView({block:'nearest'});
 }
 if(state?.y==null&&p?.slug==='echoes'&&compactEchoes()&&(parseReference(search)?.a||q.has('link'))){
   $('.echo-proof').scrollIntoView({block:'start'});
 }
 if(state?.y==null&&p?.slug==='psalms'){
   const where=$('#ps-study').dataset.jump;
   if(where==='short')$('.ps-brief').scrollIntoView({block:'nearest'});
   else if(where==='long')$('.ps-proof').scrollIntoView({block:'nearest'});
 }
 if(state?.y==null&&p?.slug==='loaves'){
   const where=$('#meal-study').dataset.jump;
   if(where==='memory')$('.meal-memory').scrollIntoView({block:'start'});
   if(where==='proof')$('#meal-proof').scrollIntoView({block:'nearest'});
 }
 if(state?.y==null&&p?.slug==='gospels'&&highlight<0){
   const hits=nameMatches(search),line=namePositions(q.get('line'));
   const match=hits.find(h=>line?.[h.side]===h.n)||hits[0];
   const side=line&&/^[01]$/.test(q.get('side'))?+q.get('side'):match?.side;
   if(side!=null)document.querySelectorAll('.name-pane')[side].scrollIntoView({block:'nearest'});
 }
 if(state?.y==null&&area==='books'&&q.get('panel')==='lengths'&&q.has('size')&&matchMedia('(max-width:900px)').matches){
   $('.length-heading h2').focus({preventScroll:true});
   $('.length-detail').scrollIntoView({block:'start'});
 }
 if(state?.y==null&&area==='words'&&state?.wordResult){
   const el=Array.from(document.querySelectorAll('[data-verse]')).find(n=>n.dataset.verse===state.wordResult)||$('#lines-title');
   if(el){el.focus({preventScroll:true});el.scrollIntoView({block:el.id?'start':'center'})}
 }
 if(state?.y==null&&area==='home'&&q.has('psword')&&q.get('at')!=='sequence'){
   $('#ps-preview').scrollIntoView({block:'center'});
 }else if(state?.y==null&&area==='home'&&q.has('n')){
   $('#sequence').scrollIntoView({block:'center'});
   $('#sequence').setAttribute('tabindex','-1');$('#sequence').focus({preventScroll:true});
 }
}
// Keep the address usable as a standalone link, and scroll positions local to the tab.
history.scrollRestoration='manual';
document.addEventListener('click',ev=>{
 const a=ev.target.closest('a[href^="#"]');
 if(!a||ev.defaultPrevented||ev.button!==0||ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey)return;
 ev.preventDefault();
 if(a.matches('.skip')){main.focus();main.scrollIntoView();return}
 const viaDialog=dialog.open&&history.state?.overlay;
 if(!viaDialog)history.replaceState({y:scrollY,tile:a.dataset.sheet},'');
 const raw=a.getAttribute('href'),here=target();
 if(['library','books','home','words','synopsis','texts'].includes(here))remembered['#'+here]=location.hash;
 // Only a section tab resumes a selection. Explicit links and resets retain their exact targets.
 const url=a.closest('nav')&&remembered[raw]?remembered[raw]:raw;
 if(viaDialog&&location.hash===url){closeReading();return}
 const next={tile:a.dataset.return,wordResult:a.dataset.wordResult};
 if(viaDialog)history.replaceState(next,'',url);
 else if(location.hash!==url)history.pushState(next,'',url);
 else history.replaceState(null,'');
 render();
});
window.addEventListener('popstate',()=>{
 closing=false;
 if(dialog.open){
   lastScroll=dialog.scrollTop;
   dialog.close();
   if(underlay===location.hash&&!history.state?.overlay)return;
 }else if(history.state?.overlay===overlayId&&underlay===location.hash){
   dialog.showModal();dialog.scrollTop=lastScroll;return;
 }
 render();
});
window.addEventListener('keydown',evt=>{
 if(!active||dialog.open||evt.altKey||evt.ctrlKey||evt.metaKey||evt.shiftKey||evt.defaultPrevented)return;
 if(evt.key==='Escape'&&highlight>=0&&!evt.target.closest('input,select,textarea')){
   const selected=$('[data-choice="'+highlight+'"]');selectSpot(-1);selected?.focus();
 }
 if(evt.target.closest('input,select,textarea,[contenteditable]'))return;
 if(evt.key==='ArrowRight'||evt.key==='ArrowLeft'){
   evt.preventDefault();$(evt.key==='ArrowLeft'?'[rel="prev"]':'[rel="next"]')?.click();
 }
});
bindLookup();
render();

function paperIndex(){
 return [books.slice(0,39),books.slice(39)].map((bs,i)=>{
   const chapters=bs.flatMap(b=>b.chapters),top=Math.max(...bs.map(b=>sum(b.chapters)));
   const mid=Math.ceil(bs.length/2);
   const blocks=[bs.slice(0,mid),bs.slice(mid)].map(group=>'<table><thead><tr><th>Книга</th><th>Глав</th><th>Стихов</th></tr></thead><tbody>'+group.map(b=>'<tr><td>'+e(b.name)+'</td><td>'+b.chapters.length+'</td><td><span class="meter"><i style="width:'+100*sum(b.chapters)/top+'%"></i></span>'+fmt(sum(b.chapters))+'</td></tr>').join('')+'</tbody></table>');
   return '<article class="sheet summary"><div class="kicker">Библия в схемах и числах   /   Синодальный перевод</div><h1>'+(i?'Новый Завет':'Ветхий Завет')+'</h1><p class="lead">Книг — '+bs.length+'   ·   Глав — '+fmt(chapters.length)+'   ·   Стихов — '+fmt(sum(chapters))+'</p><div class="split">'+blocks.join('')+'</div><p class="note">Источник — eBible.org RUSSYN от 25 ноября 2022 года. Учтены все нумерованные стихи. Длина полосы показывает число стихов относительно самой большой по этому показателю книги Завета.</p></article>';
 }).join('');
}
