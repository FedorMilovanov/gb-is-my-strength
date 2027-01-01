// Concordance and distribution use the same normalized match as the quick finder.
// Numerators count either occurrences or distinct verse rows, never chapter totals.
const bands=['Ветхий Завет','Новый Завет'];
const testament=book=>books.indexOf(book)<39?0:1;
const decimal=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1});
const percent=n=>n>0&&n<0.05?'<0,1':decimal(n);
const wordPageSize=10;
function verseResults(portion,query,page,pages){
 return '<div class="line-list">'+portion.map(({book,ch,v,times},i)=>{
       const text=chapterText(book,ch)[v-1];
       return '<button class="verse-card" data-verse="'+book.code+'.'+ch+'.'+v+'" data-result="'+i+'"><span>'+e(book.code==='PSA'?'Псалом':book.name)+' '+ch+':'+v+(times>1?'<small>'+times+'×</small>':'')+'</span>'+
         '<span>'+highlightWords(text,query)+'</span><span aria-hidden="true">→</span></button>';
     }).join('')+'</div>'+
     (pages>1?'<div class="word-pager"><button class="btn" data-turn="-1"'+(page===1?' disabled':'')+'>← Назад</button><label>Стр. <input id="word-page" type="number" inputmode="numeric" min="1" max="'+pages+'" value="'+page+'"> из '+pages+'</label><button class="btn" data-turn="1"'+(page===pages?' disabled':'')+'>Далее →</button></div>':'');
}
function wordExplorer(){
 if(params().has('with'))return wordPair(params());
 const args=params(),examples=['любовь','свят','милость','не бойся','Иона'];
 const initial=(args.get('q')??examples[0]).slice(0,100).trim();
 let hideEmpty=args.has('dense')?args.get('dense')==='1':compact.matches;
 let term,rows,totals,counts,frequency=args.get('mode')==='share',subset=args.get('in')||'',
     onlyRepeats=args.get('double')==='1',chapter=+args.get('ch'),page=+args.get('page')||1;
 main.innerHTML='<section class="study lexicon"><div class="intro"><div class="kicker">Синодальный перевод · 66 книг</div>'+
   '<h1>Слова в Писании</h1><p class="lead">Введите слово или фразу и выберите книгу, чтобы прочитать стихи.</p>'+
   '<a id="open-pair" class="mode-link" href="#words?with=вера">Сравнить два слова →</a></div>'+
   '<div class="word-entry"><div><form id="phrase-form" role="search"><input id="phrase" type="search" autocapitalize="off" autocomplete="off" maxlength="100" aria-label="Слово или фраза" placeholder="Слово или фраза" value="'+e(initial)+'"><button class="cta">Найти</button></form>'+
   '<div class="seeds">'+examples.map(v=>'<button data-term="'+v+'">'+v+'</button>').join('')+'</div></div>'+
   '<div id="word-totals" role="status"></div></div>'+
   '<div id="distribution"></div><div id="evidence"></div>'+
   '<details class="word-notes"><summary>Как устроен поиск и что означают числа</summary>'+
   '<p>Ищем целые слова в указанной форме. «Любовь» и «любви» считаются отдельно. Регистр, различие «е» и «ё» и знаки препинания не учитываются. Слова фразы должны идти подряд в одном стихе.</p>'+
   '<p>В Ис 6:3 слово «свят» встречается трижды. В числе употреблений это три, в числе стихов — один. Для фразы «свят свят» здесь два совпадения с общим средним словом.</p>'+
   '<p>Доля стихов в книге показывает, сколько процентов её стихов содержат запрос хотя бы раз. Для двух Заветов и всех книг используется одна шкала цвета. Чем насыщеннее цвет, тем выше значение. Прочерк означает ноль. Проценты округлены до десятых.</p>'+
   '<p>Цифры относятся к этому изданию Синодального перевода. Для изучения смысла откройте стих и прочитайте его в контексте главы.</p></details></section>';
 const box=$('#phrase'),grid=$('#distribution'),results=$('#evidence'),summary=$('#word-totals');
 function showHint(message){
   const line=document.createElement('p');
   line.textContent=message;
   summary.replaceChildren(line);
 }
 const state=()=>({q:term,dense:hideEmpty?1:0,mode:frequency?'share':'',in:subset,ch:chapter||null,double:onlyRepeats?1:null,page:page>1?page:null});
 const save=()=>replace('words',state());
 const jump=el=>{el.focus({preventScroll:true});el.scrollIntoView({block:'start'})};
 const filterRows=key=>rows.filter(r=>!key||r.book.code===key||key===(testament(r.book)?'nt':'ot'));
 function build(){
   term=box.value.trim();box.value=term;grid.hidden=results.hidden=false;
   pairLink(term);
   const q=simplify(term);
   document.querySelectorAll('[data-term]').forEach(n=>n.setAttribute('aria-pressed',String(simplify(n.dataset.term)===q)));
   rows=q?phraseSearch(q):[];
   if(!rows.length){
     showHint(q?'Совпадений нет. Проверьте форму слова или сократите фразу.':'Введите слово или фразу из стиха.');
     grid.replaceChildren();results.replaceChildren();subset='';chapter=0;onlyRepeats=false;page=1;
     return;
   }
   totals=books.map(book=>({book,uses:0,lines:0,size:sum(book.chapters)}));
   counts=new Map(totals.map(t=>[t.book.code,t]));
   for(const r of rows){
     const t=counts.get(r.book.code);t.uses+=r.times;t.lines++;
   }
   const n=usageCount(rows),k=totals.filter(t=>t.uses).length;
   summary.innerHTML=[[n,word(n,'употребление','употребления','употреблений')],[rows.length,word(rows.length,'стих','стиха','стихов')],[k,word(k,'книга','книги','книг')]].map(([v,s])=>'<div><b>'+fmt(v)+'</b>'+s+'</div>').join('');
   if(!filterRows(subset).length)subset='';
   drawMap();drawList();
 }
 const value=t=>frequency?100*t.lines/t.size:t.uses;
 const label=t=>frequency?percent(value(t))+' %':mentions(t.uses);
 function drawMap(){
   const high=Math.max(...totals.map(value));
   grid.classList.toggle('filled',hideEmpty);
   const leaders=totals.filter(t=>value(t)===high);
   const max=leaders[0];
   const band=(entries,i)=>{
     const n=sum(entries.map(t=>t.uses)),key=i?'nt':'ot';
     const lines=sum(entries.map(t=>t.lines)),all=sum(entries.map(t=>t.size));
     return '<section class="testament"><button class="test-title" data-limit="'+key+'"'+(!n?' disabled':'')+'><span>'+bands[i]+'</span><b>'+(frequency?e(percent(100*lines/all))+' %':fmt(n))+'</b></button>'+
       '<div class="matrix">'+entries.map(t=>{
         const v=value(t),tone=Math.ceil(4*Math.sqrt(v/high));
         const desc=t.book.name+' · '+mentions(t.uses)+' · '+verses(t.lines)+' из '+fmt(t.size)+' · '+percent(100*t.lines/t.size)+' %';
         return '<button data-limit="'+t.book.code+'" data-tone="'+tone+'" aria-label="'+e(desc)+'" title="'+e(desc)+'"'+(!v?' disabled':'')+'><span>'+t.book.short+'</span><b>'+(v?e(frequency?percent(v):String(v)):'–')+'</b></button>';
       }).join('')+'</div></section>';
   };
   grid.innerHTML='<div class="map-head"><div class="map-mode" role="group" aria-label="Показатель для сравнения"><button data-mode="total" aria-pressed="'+!frequency+'">Употребления</button><button data-mode="share" aria-pressed="'+frequency+'">Доля стихов, %</button></div>'+
     '<span class="map-peak">Максимум · <button data-limit="'+max.book.code+'">'+e(max.book.name)+' · '+e(label(max))+'</button>'+(leaders.length>1?'<select id="ties" aria-label="Все книги с тем же максимумом"><option value="">Ещё '+(leaders.length-1)+'</option>'+leaders.slice(1).map(t=>'<option value="'+t.book.code+'">'+e(t.book.name)+'</option>').join('')+'</select>':'')+'</span></div>'+
     '<div class="book-map">'+band(totals.slice(0,39),0)+band(totals.slice(39),1)+'</div>'+
     '<div class="map-caption">'+(totals.some(t=>!t.lines)?'<label><input id="hide-empty" type="checkbox"'+(hideEmpty?' checked':'')+'> Только с совпадениями</label>':'')+
     '<span>'+(frequency?'Доля стихов с совпадением в каждой книге.':'Под названием книги — число употреблений.')+'</span>'+
     '<span class="scale-key">0<i></i><i></i><i></i><i></i>'+e(frequency?percent(high)+' %':fmt(high))+'</span></div>';
 }
 function chapterLeaders(book,set){
   if(!book)return '';
   const perChapter=book.chapters.map((size,k)=>({size,k:k+1,uses:0,lines:0}));
   for(const r of set){const a=perChapter[r.ch-1];a.uses+=r.times;a.lines++}
   const tops=perChapter.filter(t=>t.lines).sort((a,b)=>value(b)-value(a)||a.k-b.k).slice(0,4);
   const from=chapter||tops[0].k;
   const sheetsLink=cited.includes(book)?'<a href="'+e(anchor('library',{in:book.code}))+'">Схемы по книге →</a>':'';
   const statsLink='<a href="'+e(statsFor(book.code,from,anchor('words',state())))+'">На диаграмме · '+book.short+' '+from+' →</a>';
   const items=tops.map(t=>'<button data-portion="'+t.k+'" aria-pressed="'+(chapter===t.k)+'" aria-label="'+e((book.code==='PSA'?'Псалом ':'Глава ')+t.k+' · '+label(t))+'">'+
     '<span>'+(book.code==='PSA'?'Пс. ':'Гл. ')+t.k+'</span><i><em style="width:'+100*value(t)/value(tops[0])+'%"></em></i><b>'+e(frequency?percent(value(t))+' %':fmt(t.uses))+'</b></button>').join('');
   return '<div class="book-detail"><div class="row"><strong>Во всей книге · '+mentions(usageCount(set))+' · '+verses(set.length)+' из '+fmt(sum(book.chapters))+'</strong><div>'+statsLink+sheetsLink+'</div></div>'+
     (tops.length>1?'<div class="chapter-tops"><span>'+(frequency?'Наибольшая доля стихов':'Больше всего употреблений')+'</span><div>'+items+'</div></div>':'')+'</div>';
 }
 function drawList(){
   const set=filterRows(subset),book=counts.get(subset)?.book;
   const available=book?distinct(set.map(r=>r.ch)):[];
   if(!available.includes(chapter))chapter=0;
   const local=chapter?set.filter(r=>r.ch===chapter):set;
   const multiple=local.filter(r=>r.times>1);
   if(!multiple.length)onlyRepeats=false;
   const selected=onlyRepeats?multiple:local;
   const pages=Math.ceil(selected.length/wordPageSize);
   page=inRange(page,1,pages);
   const from=(page-1)*wordPageSize,portion=selected.slice(from,from+wordPageSize);
   const scopeOptions=[['','Все книги'],...bands.map((s,i)=>[i?'nt':'ot',s]).filter(([code])=>filterRows(code).length),
     ...totals.filter(t=>t.uses).map(t=>[t.book.code,t.book.name])];
   const scopeSelect='<select aria-label="Где искать" id="word-book">'+scopeOptions.map(([key,s])=>'<option value="'+key+'">'+e(s)+'</option>').join('')+'</select>';
   const chapterSelect=book&&available.length>1?'<select id="word-ch" aria-label="Глава"><option value="">Все главы</option>'+available.map(ch=>'<option value="'+ch+'">'+(book.code==='PSA'?'Псалом ':'Глава ')+ch+'</option>').join('')+'</select>':'';
   grid.querySelectorAll('[data-limit]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.limit===subset)));
   results.innerHTML='<div class="evidence-head"><div><h2 tabindex="-1" id="lines-title">Стихи <span>· '+fmt(selected.length)+'</span></h2>'+
     '<p>«'+e(term)+'» · '+mentions(usageCount(selected))+'</p></div>'+
     '<div class="line-tools">'+scopeSelect+chapterSelect+
     (multiple.length?'<button id="repeated" aria-pressed="'+onlyRepeats+'">С повторами · '+multiple.length+'</button>':'')+'</div></div>'+
     chapterLeaders(book,set)+verseResults(portion,simplify(term),page,pages)+
     '<button class="textlink" id="word-up">К распределению по книгам ↑</button>';
   $('#word-book').value=subset;
   if($('#word-ch'))$('#word-ch').value=chapter||'';
   const refresh=id=>{drawList();save();$(id)?.focus({preventScroll:true})};
   const turn=n=>{page=n;drawList();save();jump($('#lines-title'))};
   results.onchange=ev=>{
     const el=ev.target;
     if(el.id==='word-page'){turn(inRange(el.value,1,pages,page));return}
     if(el.id==='word-book'){subset=el.value;chapter=0}
     else if(el.id==='word-ch')chapter=+el.value;
     else return;
     page=1;onlyRepeats=false;refresh('#'+el.id);
   };
   if($('#word-page'))$('#word-page').onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();turn(inRange(ev.target.value,1,pages,page))}};
   results.onclick=ev=>{
     const el=ev.target.closest('button');if(!el)return;
     if(el.id==='word-up'){jump(grid.querySelector('.map-mode [aria-pressed=true]'));return}
     if(el.id==='repeated'){onlyRepeats=!onlyRepeats;page=1;refresh('#repeated');return}
     if(el.dataset.portion){
       chapter=chapter===+el.dataset.portion?0:+el.dataset.portion;
       page=1;onlyRepeats=false;refresh('[data-portion="'+el.dataset.portion+'"]');return;
     }
     if(el.dataset.turn){turn(page+(+el.dataset.turn));return}
     const r=portion[+el.dataset.result];
     if(r)readPassage(chapterRef(r.book,r.ch,r.v),true,null,simplify(term));
   };
 }
 grid.onchange=ev=>{
   if(ev.target.id==='ties'&&ev.target.value){
     grid.querySelector('.matrix [data-limit="'+ev.target.value+'"]').click();ev.target.value='';
   }
   if(ev.target.id==='hide-empty'){
     hideEmpty=ev.target.checked;grid.classList.toggle('filled',hideEmpty);save();
     jump(grid.querySelector('.map-mode [aria-pressed=true]'));
   }
 };
 grid.onclick=ev=>{
   const el=ev.target.closest('button');if(!el)return;
   if(el.dataset.mode){
     frequency=el.dataset.mode==='share';drawMap();drawList();save();
     grid.querySelector('[data-mode="'+el.dataset.mode+'"]').focus({preventScroll:true});
   }else if(el.dataset.limit){
     subset=el.dataset.limit;chapter=0;onlyRepeats=false;page=1;drawList();save();jump($('#lines-title'));
   }
 };
 function pairLink(value){
   const first=simplify(value)?value:'любовь';
   const sample=pairExamples.find(pair=>pair.some(part=>simplify(part)===simplify(first)));
   const second=sample?.find(x=>simplify(x)!==simplify(first))||(simplify(first)==='господь'?'свят':'Господь');
   $('#open-pair').href=anchor('words',{q:first,with:second});
 }
 const submit=()=>{
   subset='';chapter=0;onlyRepeats=false;page=1;build();
   save();
 };
 box.oninput=()=>{
   pairLink(box.value.trim());
   const dirty=box.value.trim()!==term;
   grid.hidden=results.hidden=dirty;
   if(dirty)showHint(box.value.trim()?'Нажмите «Найти», чтобы пересчитать.':'Введите слово или фразу из стиха.');
   else build();
   document.querySelectorAll('[data-term]').forEach(n=>n.setAttribute('aria-pressed',String(simplify(n.dataset.term)===simplify(box.value))));
 };
 $('#phrase-form').onsubmit=ev=>{ev.preventDefault();box.blur();submit()};
 $('.seeds').onclick=ev=>{
   if(ev.target.dataset.term){box.value=ev.target.dataset.term;submit()}
 };
 build();
}
