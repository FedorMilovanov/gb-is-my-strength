// The new desks share the existing Bible, dialog, theme, history and statistics.
let disposeRelief;
function deskScene(isText,court=false,illustration=''){
 const glyphs={left:['Повернуть влево','M7 4L2 9l5 5M3 9h11a6 6 0 0 1 0 12h-4'],
   right:['Повернуть вправо','M17 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h4'],
   top:['Изменить наклон','M2 12l10-6 10 6-10 6zM2 16l10 6 10-6'],
   minus:['Отдалить','M5 12h14'],plus:['Приблизить','M5 12h14M12 5v14'],
   reset:['Вернуть исходный вид','M5 8a8 8 0 1 1-1 7M5 3v6h6']};
 const title=illustration?e(illustration):court?'Храмовый двор с колоннадами и торговыми столами':isText?'Свиток с выбранной строкой':'Холмы, селение и лодки у берега';
 const pins=isText||illustration?'':(court?[['Столы','Ин 2:14–16'],['Храм','Мк 11:15–17'],['Двор','Мф 21:14–16']]:[['Гора','Мф 5:1–2'],['Дом','Мк 2:1–5'],['Лодка','Мк 4:35–41']]).map(([label,addr])=>'<button hidden data-landmark data-book-open="'+addr+'" aria-label="Образ · '+label+' · '+addr+'" title="'+addr+'">'+label+'</button>').join('');
 return '<figure class="desk-scene"><div class="relief-art"><canvas width="840" height="420" tabindex="0" role="img" aria-label="'+title+'. Поворот стрелками, возврат клавишей Home."></canvas>'+pins+'</div>'+
 '<figcaption><span>'+(illustration?'Поверните модель':court?'Храмовый двор · условная модель':isText?'Свиток · художественная модель':'Образы Галилеи · условный рельеф')+'</span><div class="orbit">'+
 Object.entries(glyphs).map(([id,[label,path]])=>'<button data-orbit="'+id+'" title="'+label+'" aria-label="'+label+'"><svg viewBox="0 0 24 24" class="button-icon" aria-hidden="true"><path d="'+path+'"/></svg></button>').join('')+'</div></figcaption></figure>';
}
function studyUrl(url,text){
 return '<a class="outside" href="'+e(url)+'" target="_blank" rel="noopener noreferrer">'+e(text)+' <span aria-hidden="true">↗</span></a>';
}
function deskRef(ref,label=ref[2]){
 return '<button class="desk-ref" data-book-open="'+e(ref[2])+'">'+e(label)+'</button>';
}
function deskQuote(s){
 const b=books[s.id-1];
 return '<blockquote>'+e(chapterText(b,s.c)[s.v-1])+'</blockquote>';
}
function deskPair(lines){
 const slots=lines.map(r=>({book:books[r[0]-1],no:r[1],verse:verseNumbers(r[2])[0]}));
 readTogether(slots);
}
function connectDesk(host){
 host.addEventListener('click',ev=>{
   const button=ev.target.closest('[data-book-open]');
   if(!button)return;
   const addr=button.dataset.bookOpen;
   const a=parseReference(addr);
   if(a?.a)readPassage([books.indexOf(a.book)+1,a.ch,addr]);
 });
}
function deskState(page,data){
 replace(page,data);
 history.replaceState({...history.state,y:scrollY},'');
}
function deskCompare(slots,page){
 const [a,b]=slots.map(r=>books[r[0]-1].code+'.'+r[1]);
 return anchor('books',{a,b,from:page,desk:location.hash});
}
function deskFolio(n,all,value,title){
 return '<div class="folio-pick noprint"><button data-step="-1" aria-label="Предыдущая тема" '+(!n?'disabled':'')+'>←</button>'+
 '<select aria-label="'+title+'" id="desk-index">'+all.map((r,j)=>'<option value="'+r.key+'"'+(r.key===value?' selected':'')+'>'+pad(j+1)+' · '+e(r.title)+'</option>').join('')+'</select>'+
 '<button data-step="1" aria-label="Следующая тема" '+(n===all.length-1?'disabled':'')+'>→</button></div>';
}
function bindFolio(rows,n,choose){
 const sel=$('#desk-index');
 sel.onchange=()=>{choose(rows.findIndex(r=>r.key===sel.value));$('#desk-index').focus({preventScroll:true})};
 for(const btn of document.querySelectorAll('.folio-pick button'))btn.onclick=()=>{
   const step=btn.dataset.step;choose(n+Number(step));
   const next=$('.folio-pick [data-step="'+step+'"]');
   (next.disabled?$('#desk-index'):next).focus({preventScroll:true});
 };
}
const synTones=['blue','green','wine','plum'];
const synExtra={mary:[[40,1,'Мф 1:20–21']],joseph:[[23,7,'Ис 7:14']],denial:[[43,18,'Ин 18:15–18']],four:[[41,8,'Мк 8:19–20']],bread:[[41,8,'Мк 8:19–20']],supper:[[43,13,'Ин 13:1–5']],mount:[[40,7,'Мф 7:24–29'],[42,6,'Лк 6:46–49']]};
function synRelated(r){
 const a=source.synopsis.pages.find(v=>v.key===r.pair);
 const same=source.harmony.find(v=>v.key===r.key);
 const more={wind:[memoryLink('waves'),'Две переправы'],water:[memoryLink('waves',1),'Две переправы'],cana:[memoryLink('jars'),'Шесть водоносов'],catch:[memoryLink('catch'),'Два улова'],mount:['#synopsis?mode=mount','Одна проповедь или две?'],joseph:['#texts?case=sign','Исайя и Матфей'],word:['#texts?case=begin','Начало двух книг'],four:['#loaves','Сравнить насыщения']};
 const unit=weavePlace(r.cells[r.lead].id-40,r.cells[r.lead].c,r.cells[r.lead].v);
 const links=[[weaveHref(unit),'В сводном тексте'],...(weaveStudies[unit]?[['#synopsis?mode=dates&case='+weaveStudies[unit],'Хронология']]:[]),...(more[r.key]?[more[r.key]]:[]),...(same?[['#harmony?scene='+same.key,'Пять вопросов об этом событии']]:[]),...(a?[['#synopsis?event='+a.key,'Рядом · '+a.title]]:[])];
 return links.map(([url,label])=>'<a class="textlink" href="'+url+'">'+e(label)+' →</a>').join(' ')+(synExtra[r.key]||[]).map(a=>deskRef(a)).join(' ');
}
function synLegend(r){
 return {open:'Спорное сопоставление',order:'Различие в порядке или времени',witness:'Разные ракурсы',distinct:'Два разных насыщения'}[r.kind]||
   (r.cells.filter(Boolean).length===1?'Один рассказ в подборке':'Параллельные рассказы');
}
function synCard(s,i){
 const tone=synTones[i];
 return '<article style="--hue:var(--'+tone+')"><div class="syn-source"><h3>'+e(books[39+i].name)+'</h3>'+deskRef(s.at)+'</div>'+deskQuote(s)+
   '<div class="syn-context">'+deskRef(s.r,(s.a===s.b?'Читать ':'Отрывок · ')+s.r[2]+' →')+'</div></article>';
}
function synThreads(pages,groups,n){
 const counts=[0,1,2,3].map(i=>pages.filter(p=>p.cells[i]).length);
 const g=pages[n].g;
 return '<div class="syn-threads noprint"><div class="syn-names"><span>Отрывки</span>'+counts.map((num,i)=>'<div style="--hue:var(--'+synTones[i]+')">'+books[39+i].short+' · <b>'+num+'</b></div>').join('')+'</div>'+
 groups.map((group,j)=>'<div class="syn-part'+(j===g?' current':'')+'"><button class="syn-jump" data-select="'+(j*6)+'" aria-label="К разделу '+e(group)+'">'+e(group)+'</button><div class="syn-dots">'+
 pages.slice(j*6,j*6+6).map((r,k)=>{
   const at=j*6+k;
   const label=pad(at+1)+' · '+r.title+' · '+r.cells.filter(Boolean).map(s=>s.r[2]).join(', ');
   return '<button data-select="'+at+'" aria-label="'+e(label)+'" title="'+e(label)+'" aria-pressed="'+(at===n)+'">'+r.cells.map((c,i)=>'<i class="'+(c?'marked':'')+'" style="--hue:var(--'+synTones[i]+')"></i>').join('')+'<span>'+pad(at+1)+'</span></button>';
 }).join('')+'</div></div>').join('')+'</div>'+
 '<div class="syn-key"><span>Закрашенная точка означает, что отрывок включён в подборку. Пустая точка ничего не говорит об остальных главах.</span>'+
 '<button class="textlink" id="syn-table">Все 42 темы ↓</button></div>';
}
function synTable(pages){
 return '<div class="syn-all" hidden><table><caption>Отрывки для сопоставления</caption><thead><tr><th>Тема</th>'+books.slice(39,43).map(b=>'<th>'+e(b.short)+'</th>').join('')+'</tr></thead><tbody>'+
 pages.map((p,i)=>'<tr><th scope="row"><button data-select="'+i+'">'+pad(i+1)+' · '+e(p.title)+'</button></th>'+p.cells.map(c=>'<td>'+(c?deskRef(c.r,c.r[2].split(' ')[1]):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function synopsis(){
 const {pages,groups}=source.synopsis,q=params(),mode=q.get('mode');
 const full=mode==='full',dates=mode==='dates',sermon=mode==='mount',reader=mode==='read';
 const start=pages.findIndex(p=>p.key===q.get('event'));
 let n=start<0?(reader?0:pages.findIndex(r=>r.key==='mount')):start;
 const menu=[['#synopsis?event='+pages[n].key,'Лента событий'],['#synopsis?mode=full','Сводный текст'],['#synopsis?mode=dates','Хронология'],['#synopsis?mode=read&event='+(start>=0?pages[n].key:'word'),'Кратко'],['#synopsis?mode=mount','Нагорная проповедь'],['#harmony','Сравнить детали →']];
 const activeTab=full?1:dates?2:sermon?4:reader?3:0;
 const hero=full?['Четыре Евангелия · 89 глав','Сводный текст','Откройте любой стих в общей истории. Цвет и подпись показывают автора, а номер стиха ведёт к тексту в его собственной главе.']:
 dates?['От Вифлеема до воскресения','Хронология','Выберите вопрос под иллюстрацией. Нажмите на ссылку со стихом, чтобы проверить ход событий в самой главе.']:
 sermon?['Мф 5–7  ·  Лк 6:17–49','Одна проповедь <br>или две?','Матфей говорит о горе, Лука о ровном месте. Что ещё сближает эти речи и что мешает уверенно назвать их одним событием?']:
 reader?['От пролога до воскресения','Общее чтение','Одна тема — один короткий рассказ. В каждой главке можно раскрыть отрывок из Евангелия и проверить, что добавляют другие авторы.']:
 ['Матфей · Марк · Лука · Иоанн','Синхронизация <br>Евангелий','Выберите событие на ленте и откройте два рассказа рядом. Чтобы читать историю подряд, перейдите в «Сводный текст».'];
 main.innerHTML='<div class="desk" id="syn"><div class="desk-hero"><div><div class="kicker">'+hero[0]+'</div><h1>'+hero[1]+'</h1><p class="lead">'+hero[2]+'</p>'+
 '<button class="textlink" id="desk-start">'+(full?'К своду':dates?'К разбору':sermon?'Сопоставить тексты':reader?'К чтению':'Перейти к рассказам')+' ↓</button></div>'+deskScene(false,dates)+'</div>'+
 '<div class="desk-tabs noprint">'+menu.map(([href,t],i)=>'<a href="'+e(href)+'"'+(i===activeTab?' aria-current="true"':'')+'>'+t+'</a>').join('')+'</div>'+
 '<div id="syn-work"></div></div>';
 connectDesk($('#syn'));
 disposeRelief=reliefView($('.desk-scene'),false,null,dates);
 const work=$('#syn-work');
 $('#desk-start').onclick=()=>work.scrollIntoView({block:'start'});
 if(full){weaveDesk(work,q);return}
 if(dates){datesDesk(work,q);return}
 if(sermon){mountStudy(work,q);return}
 if(reader){
   work.innerHTML='<div class="syn-read"><div class="desk-meta">Это редакционный пересказ избранных событий. Одна тема встречается один раз. Под ней можно прочитать библейский текст и сравнить источники. Порядок тем не устанавливает даты.</div>'+
   '<div class="read-pick noprint">'+deskFolio(n,pages,pages[n].key,'Начать с темы')+'<button class="textlink" data-desk-print>Печать подборки</button></div>'+
   pages.map((r,i)=>{
     const s=r.cells[r.lead];
     return '<section class="syn-leaf" id="leaf-'+i+'" style="--hue:var(--'+synTones[r.lead]+')"><div class="kicker">'+pad(i+1)+' · '+e(groups[r.g])+'</div><h2>'+e(r.title)+'</h2>'+
       '<p class="account">'+e(r.story)+'</p><details class="unfold-text"><summary>Читать полностью · '+e(s.r[2])+'</summary><div class="read-text">'+
       verseNumbers(s.r[2]).map(v=>verseLine(books[s.id-1],s.c,v,chapterText(books[s.id-1],s.c)[v-1])).join('')+'</div></details>'+
       '<details class="syn-aside"><summary>Что важно при сопоставлении</summary><p>'+e(r.note)+'</p><div class="syn-actions">'+synRelated(r)+'</div></details><div class="syn-actions">'+r.cells.filter(Boolean).map(s=>deskRef(s.r)).join('')+
       '<a href="#synopsis?event='+r.key+'" class="textlink">К сравнению →</a></div></section>';
   }).join('')+'</div>';
   const go=i=>{
     n=i;deskState('synopsis',{mode:'read',event:pages[n].key});
     $('#leaf-'+n).scrollIntoView({block:'start'});
     $('.read-pick').firstElementChild.outerHTML=deskFolio(n,pages,pages[n].key,'Начать с темы');
     bindFolio(pages,n,go);
   };
   bindFolio(pages,n,go);
   $('[data-desk-print]').onclick=()=>window.print();
   return;
 }
 function choose(i,focus){
   n=i;deskState('synopsis',{event:pages[n].key});draw();
   if(focus){
     const el=$('.syn-dots [aria-pressed=true]');
     el.focus({preventScroll:true});
     if(focus==='table'||matchMedia('(max-width:760px)').matches)work.scrollIntoView({block:'start'});
   }
 }
 function draw(){
   const row=pages[n],lines=row.cells.filter(Boolean),a=lines.map(s=>s.at);
   const actions='<div class="syn-actions">'+synRelated(row)+'<button class="textlink" data-desk-print>Печать</button></div>';
   const compare=lines.length<2?'':'<div class="desk-dual">'+(lines.length>2?[0,1].map(k=>'<select aria-label="'+(k?'Второй':'Первый')+' отрывок" id="dual-'+k+'">'+lines.map((s,i)=>'<option value="'+i+'"'+(i===k?' selected':'')+'>'+s.r[2]+'</option>').join('')+'</select>').join(''):'')+
     '<button class="textlink" id="dual-open">Читать рядом</button><a class="textlink" id="dual-chart">Сравнить главы →</a></div>';
   work.innerHTML='<div class="desk-row"><div><div class="kicker">'+e(groups[row.g])+' · '+pad(n+1)+' / 42</div><h2>'+e(row.title)+'</h2></div>'+deskFolio(n,pages,row.key,'Событие')+'</div>'+
     synThreads(pages,groups,n)+synTable(pages)+'<div class="syn-detail"><div class="syn-cards" data-size="'+lines.length+'">'+row.cells.map((s,i)=>s?synCard(s,i):'').join('')+'</div>'+
     '<section class="syn-comment"><div class="kicker">'+synLegend(row)+'</div><p>'+e(row.note)+'</p>'+actions+'</section></div>'+compare+synResearch(row)+
     '<details class="desk-method"><summary>Как устроена лента и почему некоторые рассказы разделены</summary><p>Порядок тем помогает прочитать подборку. Он не задаёт точных дат или единственного порядка всех событий. Положение рассказа в каждой книге можно проверить по ссылке на главу. Из длинного отрывка выбран один стих, иногда внутри реплики.</p>'+
     '<p>Расположение похожих рассказов рядом восходит к давней практике сопоставления Евангелий. '+studyUrl('https://www.csntm.org/2019/10/07/from-the-library-eusebian-canons-in-greek-new-testament-manuscripts/','Таблицы Евсевия в рукописях')+' помогали находить параллельные места. В этой ленте подбор и границы отрывков свои.</p><p>Модель берега иллюстрирует рельеф. Она не устанавливает место проповеди, путь или расстояния.</p></details>';
   $('.desk-tabs a').href='#synopsis?event='+row.key;
   $('.desk-tabs a:nth-child(4)').href='#synopsis?mode=read&event='+row.key;
   if(start<0&&!params().has('event'))$('.desk-tabs a:nth-child(4)').href='#synopsis?mode=read&event=word';
   bindFolio(pages,n,i=>choose(i));
   for(const b of work.querySelectorAll('[data-select]')){
     b.onclick=()=>choose(+b.dataset.select,b.closest('table')?'table':'chart');
     b.onkeydown=ev=>{
       if(['ArrowLeft','ArrowRight'].includes(ev.key)){
         ev.preventDefault();choose(Math.max(0,Math.min(pages.length-1,+b.dataset.select+(ev.key==='ArrowRight'?1:-1))),'chart');
       }
     };
   }
   const table=$('.syn-all'),toggle=$('#syn-table');
   toggle.setAttribute('aria-expanded','false');
   toggle.onclick=()=>{
     table.hidden=!table.hidden;toggle.setAttribute('aria-expanded',String(!table.hidden));toggle.textContent=table.hidden?'Все 42 темы ↓':'Свернуть таблицу ↑';
   };
   $('[data-desk-print]').onclick=()=>window.print();
   if(row.pair){
     const partner=pages.find(r=>r.key===row.pair);
     const other=partner.cells[partner.lead];
     const first=lines.find(s=>s.id!==other.id)||lines[0];
     $('#syn-contrast').onclick=()=>readTogether([first,other].map(s=>({book:books[s.id-1],no:s.c})),false,[first.r,other.r]);
   }
   if(a.length>=2){
     const sels=Array.from(work.querySelectorAll('.desk-dual select'));
     const ix=k=>sels.length?+sels[k].value:k;
     const duo=params().get('duo');
     if(row.key===params().get('event')&&/^[0-3]{2}$/.test(duo)&&duo[0]!==duo[1]&&[...duo].every(j=>a[+j])){
       sels.forEach((s,i)=>s.value=duo[i]);
     }
     function update(save=false){
       if(save)deskState('synopsis',{event:row.key,duo:String(ix(0))+ix(1)});
       $('#dual-chart').href=deskCompare([a[ix(0)],a[ix(1)]],'synopsis');
     }
     sels.forEach((s,i)=>{
       let last=ix(i);
       s.onfocus=()=>{last=ix(i)};
       s.onchange=()=>{
         if(ix(0)===ix(1))sels[1-i].value=String(last===ix(i)?(last+1)%a.length:last);
         last=ix(i);update(true);
       };
     });
     update();
     $('#dual-open').onclick=()=>readTogether([ix(0),ix(1)].map(k=>({book:books[a[k][0]-1],no:a[k][1]})),false,[lines[ix(0)].r,lines[ix(1)].r]);
   }
 }
 draw();
}


// In an open question, keep the boundaries of each account and let readers inspect both.
function synResearch(row){
 const temple=['temple1','temple2'].includes(row.key);
 const oil=['oil','bethany'].includes(row.key);
 const questions=temple?[
   'Одно очищение храма или два?',
   'В своде приняты два очищения. У Иоанна Иисус приходит в храм после Каны. У Марка Он возвращается туда из Вифании после входа в Иерусалим. Сравните также слова о доме Отца в Ин 2 и о доме молитвы в Мк 11.',
   'Обратите внимание, когда у Иоанна упомянуто заключение Крестителя. Почему некоторые толкователи связывают оба рассказа с последней неделей, разбираем в хронологии.',
   [['Ин 2:13–22'],['Мк 11:11–19'],['Мф 21:10–17'],['Лк 19:45–48']],
   [['Кальвин · Ин 2',templeWorks[2][3]],['Спроул · Ин 2',templeWorks[4][3]]]
 ]:oil?[
   'Кто помазал ноги Иисуса?',
   'У Луки женщина плачет, хозяин размышляет о её прошлом, а Иисус говорит о прощении. Иоанн называет Марию. За столом есть Лазарь. Спор идёт о цене мира и помощи нищим.',
   'Сходное действие не устанавливает тождество женщин. А. Т. Робертсон различает рассказ Луки и рассказы о Вифании. Даже если читать Матфея, Марка и Иоанна рядом, в каждой колонке важно сохранить названную там подробность.',
   [['Лк 7:36–50'],['Ин 12:1–8'],['Мк 14:3–9'],['Мф 26:6–13']],
   [['Отрывок из гармонии Робертсона на Bible.org','https://bible.org/question/woman-luke-7-same-one-mat-26-mark-14-and-john-12']]
 ]:row.key==='centurion'?[
   'Кто произнёс слова сотника?',
   'У Матфея сотник просит об исцелении и говорит о своём недостоинстве. У Луки первая просьба передана через старейшин. Они считают его достойным помощи. Затем его друзья передают совсем другие слова о том, что он не достоин принять Иисуса под свой кров.',
   'Кальвин читает краткий рассказ Матфея как передачу просьбы через посланных. В пользу этого говорит совпадение образа начальника и его подчинённых. У Матфея сам способ передачи слов не объясняется.',
   [['Мф 8:5–10'],['Лк 7:3–5'],['Лк 7:6–9']],
   [['Иоанн Кальвин · Лк 7 и Мф 8','https://biblehub.com/commentaries/calvin/luke/7.htm']]
 ]:null;
 const compare=row.pair?'<button id="syn-contrast" class="btn">Открыть оба рассказа рядом</button>':'';
 if(!questions)return compare?'<div class="syn-actions">'+compare+'</div>':'';
 const [title,a,b,proofs,notes]=questions;
 return '<section class="syn-investigation"><div class="kicker">Сопоставление · трудное место</div><h2>'+title+'</h2><div class="syn-reasons"><p>'+a+'</p><p>'+b+'</p></div>'+
   '<div class="syn-actions">'+compare+(temple?'<a class="textlink" href="#synopsis?mode=dates&case=temple">Почему два очищения? →</a>'+templeRef('Ин 3:22–24'):'')+proofs.map(([ref])=>deskRef([0,0,ref])).join('')+'</div><div class="syn-actions">'+notes.map(([label,url])=>studyUrl(url,label)).join('')+'</div></section>';
}
