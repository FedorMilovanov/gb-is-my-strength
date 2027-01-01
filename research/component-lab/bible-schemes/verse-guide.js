// An inverted index of the actual passages behind the drawings. Repeated links
// to one verse in the same drawing count once, even across several branches.
let verseIndex;
function guideIndex(){
 if(verseIndex)return verseIndex;
 const byBook=new Map(books.map(b=>[b,new Map()]));
 for(const p of catalog)for(const {code,ch,nums} of citations.get(p)){
   const book=getBook(code),chapters=byBook.get(book);
   if(!chapters.has(ch))chapters.set(ch,Array.from({length:book.chapters[ch-1]},()=>new Set()));
   const row=chapters.get(ch);
   for(const v of nums)row[v-1].add(p);
 }
 const entries=books.flatMap(book=>Array.from(byBook.get(book).keys()).sort((a,b)=>a-b).map(ch=>{
   const row=byBook.get(book).get(ch);
   return {book,ch,a:row.findIndex(set=>set.size)+1,count:row.filter(set=>set.size).length};
 }));
 verseIndex={byBook,entries,total:sum(entries.map(r=>r.count))};
 return verseIndex;
}
function guideStart(book,ch){
 return guideIndex().entries.find(r=>r.book===book&&(!ch||ch===r.ch))||{book,ch:ch||1,a:1};
}
function guideTarget(list,ref){
 if(ref?.book)return ref;
 if(list.some(p=>p.slug==='harmony')){
   const detail=harmonyByWord(search),h=detail?.row.hits[detail.index];
   if(h&&(!sourceBook||books[h.ref[0]-1].code===sourceBook))return parseReference(h.ref[2]);
 }
 if(list[0]?.slug==='echoes'&&simplify(search)){
   const key=simplify(search);
   const item=source.echoes.find(r=>[r.topic,r.left.phrase,r.right.phrase].some(text=>simplify(text).includes(key)));
   if(item&&(!sourceBook||sourceBook==='PSA'||books[item.right.ref[0]-1].code===sourceBook))
     return parseReference((sourceBook&&sourceBook!=='PSA'?item.right:item.left).ref[2]);
 }
 const namedBook=getBook(sourceBook)||books.find(b=>bookAliases(b).some(n=>bookKey(n)===bookKey(search)));
 if(namedBook){
   const chapters=list.flatMap(p=>citations.get(p)).filter(c=>c.code===namedBook.code).sort((a,b)=>a.ch-b.ch||a.nums[0]-b.nums[0]);
   const hit=chapters[0];
   return hit?{book:namedBook,ch:hit.ch,a:hit.nums[0]}:guideStart(namedBook);
 }
 if(!search.trim()&&!filter)return;
 if(list[0]?.slug==='psalms'){
   const key=simplify(search);
   const term=source.psalm.terms.find(t=>t.words.includes(key));
   const group=source.psalm.groups.find(g=>g.name.toLowerCase()===key);
   if(term||group)return {book:getBook('PSA'),ch:118,a:term?.hits[0].v||group.first};
 }
 for(const p of list){
   const at=p.spots.findIndex(([title])=>simplify(title)===simplify(search));
   if(at===-1)continue;
   if(p.slug==='churches'){
     const letter=p.spots[at][3];
     return {book:letterBook(),ch:letter.ch,a:letter.quotes[0][0]};
   }
   return parseReference(source.witnesses[p.slug][at].verse[2]);
 }
 if(list.some(p=>p.slug==='gospels')){
   const named=nameMatches(search)[0];
   if(named)return parseReference(named.item.ref);
 }
 if(list.length)return parseReference(list[0].refs[0][2]);
}
const catalogQuery=state=>anchor('library',state).split('?')[1]||'';
function catalogReturn(){
 // Do not embed another route. Only preserve the ordinary gallery controls.
 const raw=new URLSearchParams(params().get('back')||'');
 return catalogQuery({
   topic:topics.includes(raw.get('topic'))?raw.get('topic'):'',
   q:(raw.get('q')||'').slice(0,120),in:cited.find(b=>b.code===raw.get('in'))?.code,
   view:raw.get('view')==='list'?'list':''
 });
}
function guideBranches(p,book,ch,v){
 if(p.slug==='harmony'){
   const label=book.short+' '+ch+':'+v;
   const hit=harmonyHit({book,ch,a:v,b:v});
   return hit?[{label:hit.scene.title+' · '+hit.row.label,passage:label,direct:true}]:[];
 }
 if(p.slug==='echoes'){
   const label=book.short+' '+ch+':'+v;
   const hit=source.echoes.find(r=>r.left.ref[2]===label||r.right.ref[2]===label);
   return hit?[{label:hit.topic,passage:label,direct:true}]:[];
 }
 if(p.slug==='psalms')return psalmBranch(book,ch,v);
 if(p.slug==='loaves')return mealBranch(book,ch,v);
 if(p.slug==='churches'){
   const i=specificSpot(p,{book,ch,a:v,b:v});
   if(!i)return [];
   const [label,,,letter]=p.spots[i-1];
   return [{pick:i,label,passage:addressOf(letter),direct:letter.quotes.some(([n])=>v===n)||v>=letter.promiseStart}];
 }
 const found=[];
 for(const [i,w] of source.witnesses[p.slug].entries()){
   const covers=([id,no,label])=>books[id-1]===book&&no===ch&&verseNumbers(label).includes(v);
   const link=w.links.find(covers);
   if(link)found.push({pick:i+1,label:p.spots[i][0],passage:link[2],direct:covers(w.verse)||(p.slug==='gospels'&&source.sequences[i].occurrences.some(o=>o.ref===book.short+' '+ch+':'+v))});
 }
 return found.sort((a,b)=>Number(b.direct)-Number(a.direct));
}
const schemeCount=n=>fmt(n)+' '+word(n,'схема','схемы','схем');
function verseGuide(){
 const {byBook,entries,total}=guideIndex(),back=catalogReturn();
 const initial=parseReference(search),bad=search&&!initial?.book;
 let book=initial?.book||getBook('MAT'),ch=initial?.ch||1;
 let v=initial?.a||(initial?.book?guideStart(book,ch).a:6),row,linked,lines,branches;
 const presets=[['Мф 1:6','Давид'],['Быт 10:7','Народы'],['Лк 3:30','Иосиф'],['Мк 8:19','Хлебы'],['Откр 2:17','Пергам']];
 const options=books.map((b,i)=>{
   const n=byBook.get(b).size;
   return (i===39?'</optgroup>':'')+([0,39].includes(i)?'<optgroup label="'+bands[Number(i===39)]+'">':'')+
     '<option value="'+b.code+'">'+e(b.name)+(n?' •':'')+'</option>';
 }).join('')+'</optgroup>';
 const links=entries.map(({book,ch})=>'<option value="'+book.code+'.'+ch+'">'+e(book.short)+' '+ch+'</option>').join('');
 const arrow=(step,caption)=>'<button data-advance="'+step+'" aria-label="'+caption+'" title="'+caption+'"><svg viewBox="0 0 24 24" class="button-icon" aria-hidden="true"><path d="'+(step===1?'M9 5l7 7-7 7':'M15 5l-7 7 7 7')+'"/></svg></button>';
 main.innerHTML='<section class="study guide"><div class="intro"><div class="kicker">Синодальный перевод · 66 книг</div>'+
   '<h1>Схемы по стихам</h1><p class="lead">Каждый столбец — стих. Его высота показывает число связанных с ним схем.</p>'+
   '<a id="back-catalog" class="guide-launch" href="#library'+(back?'?'+e(back):'')+'">← К каталогу</a></div>'+
   '<div class="guide-examples">'+presets.map(([ref,name])=>'<button data-sample="'+ref+'">'+name+' <span>'+ref+'</span></button>').join('')+'</div>'+
   '<div class="guide-body"><div class="verse-board">'+
   '<div class="guide-tools"><label>Книга<select id="guide-book">'+options+'</select></label>'+
   '<label><span id="guide-unit"></span><select id="guide-ch"></select></label><label>Стих<select id="guide-v"></select></label></div>'+
   '<div class="guide-plot"><div class="plot-title"><span class="guide-key"><i></i>Цитата<i></i>В отрывке</span><strong id="guide-value"></strong></div>'+
   '<div class="plot-zone"><div id="guide-levels" aria-hidden="true"></div><div id="guide-bars" aria-hidden="true"></div>'+
   '<input type="range" min="1" id="guide-slider" aria-label="Стих в главе"></div>'+
   '<div id="guide-ticks" aria-hidden="true"></div><div class="plot-foot"><span id="guide-size"></span>'+
   '<label class="jump-chapter">Главы со схемами <span aria-hidden="true">⌄</span><select aria-label="Перейти к главе со схемами" id="guide-jump">'+
   '<option value="">Выберите главу</option>'+links+'</select></label></div></div>'+
   '<div class="guide-reading"><div class="guide-line">'+arrow(-1,'Предыдущий стих')+'<h2 id="guide-ref"></h2>'+arrow(1,'Следующий стих')+'</div>'+
   '<blockquote id="guide-quote"></blockquote><div class="guide-actions"><button class="textlink" id="guide-open">Читать в главе</button>'+
   '<a class="textlink" id="guide-stats">Сравнить главы →</a></div></div></div>'+
   '<section class="verse-sheets" aria-labelledby="guide-count"><div class="guide-heading"><h2 id="guide-count" aria-live="polite"></h2><span id="guide-limit"></span></div>'+
   '<div id="guide-links"></div></section></div>'+
   '<details class="word-notes"><summary>Какие стихи отмечены на шкале</summary>'+
   '<p>Здесь собраны ссылки из '+sheets.length+' схем и пояснений к ним. Они охватывают '+verses(total)+' в '+entries.length+' '+word(entries.length,'главе','главах','главах')+'. Точкой в списках отмечены книги и главы, для которых есть схемы.</p>'+
   '<p>Каждый столбец соответствует одному стиху. Высота показывает число разных схем, в которых на него ссылаются. Повторные ссылки из одной схемы не увеличивают число. Золотой ромб указывает выбранный стих. Нижняя отметка без столбца означает, что ссылок нет. Масштаб подстраивается под главу.</p>'+
   '<p>«Цитата» означает, что при переходе к схеме открывается этот стих или его часть. «В отрывке» означает, что стих входит в один из указанных отрывков. Когда подходят обе категории, схема учтена в «Цитатах». Доступны все главы, включая те, к которым ещё нет схем.</p></details></section>';
 const volume=$('#guide-book'),chapter=$('#guide-ch'),verse=$('#guide-v'),slider=$('#guide-slider');
 const title=()=>book.short+' '+ch+':'+v;
 const panels=$('#guide-links');
 function setChapter(next,no,at,save=true){
   book=next;ch=no;v=at;
   const places=byBook.get(book);
   volume.value=book.code;
   $('.guide-tools').classList.toggle('long-title',book.name.length+(places.size?2:0)>13);
   $('#guide-unit').textContent=book.code==='PSA'?'Псалом':'Глава';
   chapter.innerHTML=book.chapters.map((n,k)=>'<option value="'+(k+1)+'">'+(k+1)+(places.has(k+1)?' •':'')+'</option>').join('');
   chapter.value=ch;
   lines=chapterText(book,ch);
   verse.innerHTML=lines.map((_,k)=>'<option>'+(k+1)+'</option>').join('');
   row=places.get(ch)||lines.map(()=>new Set());
   linked=row.reduce((acc,set,k)=>set.size?acc.concat(k+1):acc,[]);
   const max=Math.max(1,...row.map(set=>set.size)),n=lines.length;
   slider.max=n;
   // Resolve the most specific branch once. The graph and the list must agree.
   branches=row.map((set,k)=>Array.from(set,p=>({p,choices:guideBranches(p,book,ch,k+1)}))
     .sort((x,y)=>Number(!!y.choices[0]?.direct)-Number(!!x.choices[0]?.direct)));
   $('.plot-zone').style.setProperty('--step',100/n+'%');
   $('.plot-zone').classList.toggle('no-citations',!linked.length);
   $('#guide-levels').innerHTML=linked.length?Array.from({length:max},(_,i)=>
     '<span style="bottom:'+100*(i+1)/max+'%">'+(i+1)+'</span>').join(''):'<span>В этой главе пока нет схем</span>';
   $('#guide-bars').innerHTML=branches.map(hits=>{
     const direct=hits.filter(hit=>hit.choices[0]?.direct).length,count=hits.length;
     return '<i data-count="'+count+'" data-direct="'+direct+'" style="--height:'+100*count/max+'%;--direct:'+100*direct/(count||1)+'%"></i>';
   }).join('');
   const labels=n<=5?row.map((_,i)=>i+1):[1,Math.round((n+1)/2),n];
   $('#guide-ticks').innerHTML=labels.map(i=>'<span style="left:'+100*(i-.5)/n+'%">'+i+'</span>').join('');
   $('#guide-size').textContent=linked.length?'Со схемами · '+linked.length+' из '+n:'Стихов в главе · '+n;
   $('#guide-jump').value=places.has(ch)?book.code+'.'+ch:'';
   setVerse(at,save);
 }
 function follow(item){
   setChapter(item.book,item.ch,item.a);
 }
 function card(p,branches){
   const lead=branches[0];
   const general=allRefs(p).find(([i,c,label])=>books[i-1]===book&&c===ch&&verseNumbers(label).includes(v));
   const options=criteria(),names=p.slug==='gospels'&&nameMatches(search).length;
   const note=lead&&!names?lead.label:'';
   const alt=branches.slice(1).map(branch=>'<a class="alternative" href="'+e(anchor(p.slug,{...options,pick:branch.pick}))+'">'+e(branch.label)+' →</a>').join('');
   return '<div class="source-row"><a class="source-link" data-sheet="'+p.slug+'" href="'+e(matchedSheet(p,options))+'">'+
     '<svg viewBox="0 0 360 164" aria-hidden="true">'+p.cover()+'</svg>'+
     '<div><span class="source-meta">'+(lead?.direct?'Цитата · '+e(title()):e(lead?.passage||general[2]))+'</span>'+
     '<h3>'+e(p.title)+'</h3>'+(note?'<span class="source-detail">'+e(note)+'</span>':'')+'</div><span aria-hidden="true"><svg class="button-icon" viewBox="0 0 24 24"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></span></a>'+
     (alt?'<div class="other-spots"><span>Ещё в этой схеме</span>'+alt+'</div>':'')+'</div>';
 }
 function neighbours(){
   const a=linked.filter(x=>x<v).at(-1),b=linked.find(x=>x>v);
   const nearby=[a,b].filter(Boolean).map(n=>({book,ch,a:n}));
   const inBook=entries.filter(item=>item.book===book);
   const choices=nearby.length?nearby:inBook.slice().sort((x,y)=>Math.abs(x.ch-ch)-Math.abs(y.ch-ch)).slice(0,3);
   const message=nearby.length?'Схемы есть у соседних стихов':choices.length?'Схемы по другим главам этой книги':'Начните со стиха, к которому есть схема';
   const sample=choices.length?choices:presets.slice(0,3).map(([ref])=>parseReference(ref));
   return '<div class="guide-missing"><p>'+message+'</p>'+sample.map(r=>'<button data-sample="'+e(r.book.short+' '+r.ch+':'+r.a)+'">'+e(r.book.short)+' '+r.ch+':'+r.a+' <span aria-hidden="true">→</span></button>').join('')+'</div>';
 }
 function setVerse(value,save=true){
   v=value;
   const selected=row[v-1];
   search=title();
   $('.guide-warning')?.remove();
   if(save)replace('library',criteria());
   verse.value=slider.value=v;
   slider.setAttribute('aria-valuetext',search+' · '+schemeCount(selected.size));
   const bars=$('#guide-bars');
   bars.querySelector('.current')?.classList.remove('current');
   bars.children[v-1].classList.add('current');
   $('.plot-zone').style.setProperty('--pos',100*(v-.5)/row.length+'%');
   $('#guide-value').textContent=search+' · '+schemeCount(selected.size);
   $('#guide-ref').textContent=search;
   $('#guide-quote').textContent=lines[v-1];
   $('#guide-stats').href=statsFor(book.code,ch);
   $('[data-advance="-1"]').disabled=v===1;
   $('[data-advance="1"]').disabled=v===row.length;
   for(const el of document.querySelectorAll('.guide-examples button'))el.setAttribute('aria-pressed',String(search===el.dataset.sample));
   $('#guide-count').textContent=selected.size?'К этому стиху':'Схем к стиху пока нет';
   $('#guide-limit').textContent=selected.size?schemeCount(selected.size):'';
   const hits=branches[v-1];
   panels.innerHTML=hits.length?hits.map(({p,choices})=>card(p,choices)).join(''):neighbours();
 }
 const sample=ev=>{
   const el=ev.target.closest('button[data-sample]');
   if(!el)return;
   follow(parseReference(el.dataset.sample));
   if(!el.isConnected)slider.focus();
 };
 $('.guide-examples').onclick=panels.onclick=sample;
 volume.onchange=()=>follow(guideStart(getBook(volume.value)));
 chapter.onchange=()=>follow(guideStart(book,+chapter.value));
 verse.onchange=()=>setVerse(+verse.value);
 $('#guide-jump').onchange=ev=>{
   const found=entries.find(r=>r.book.code+'.'+r.ch===ev.target.value);
   if(found)follow(found);
   else ev.target.value=byBook.get(book).has(ch)?book.code+'.'+ch:'';
 };
 slider.oninput=()=>setVerse(+slider.value,false);
 slider.onchange=()=>replace('library',criteria());
 slider.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();$('#guide-open').click()}};
 $('.guide-line').onclick=ev=>{
   const el=ev.target.closest('button[data-advance]');
   if(el&&!el.disabled)setVerse(v+Number(el.dataset.advance));
 };
 $('#guide-open').onclick=()=>readPassage(chapterRef(book,ch,v),true);
 setChapter(book,ch,v,!!initial?.book&&initial.a!==initial.b);
 if(bad){
   const warning=document.createElement('p');
   warning.className='guide-warning';
   warning.textContent=(initial?.error||'Не удалось распознать ссылку.')+' Открыт '+search+'.';
   $('.guide-examples').before(warning);
 }
}
