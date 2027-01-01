// The diagram is a comparison of textual positions, not a reconstruction of days.
function mountStudy(work,q){
 const rows=source.synopsis.themes;
 let index=Math.max(0,rows.findIndex(r=>r.key===q.get('theme')));
 const argumentsByModel=[
   ['Одна речь','Оба рассказа начинаются блаженствами, переходят к любви к врагам и завершаются двумя строителями. Вскоре у обоих появляется сотник в Капернауме. Ровное место возможно и на склоне.',
   'Ни один евангелист прямо не называет ровное место уступом на этой горе. Сходство построения объяснимо и повторением учения. Матфей перед сотником рассказывает об очищении прокажённого.',
   ['Мф 5:1–3','Лк 6:17–20','Мф 8:1–5','Лк 7:1–3']],
   ['Разные речи','Учитель, переходивший из селения в селение, мог возвращаться к знакомым образам. Другая обстановка и отличия в обращении к слушателям допускают несколько случаев.',
   'Способность повторять учение ещё не показывает, что именно эти две записи относятся к разным выступлениям. У Луки Иисус остановился на ровном месте до того, как начал говорить. Из этого нельзя вывести, что Он всю речь стоял.',
   ['Мф 4:23–25','Лк 6:12–20','Мф 5:3–12','Лк 6:20–26']],
   ['Отбор материала','В Мф 6 молитва Господня входит в наставление о благочестии. В Лк 11 она дана в ответ на просьбу ученика. Евангелисты отбирают и располагают материал по-разному.',
   'Это вопрос о построении книг, совместимый с разным числом произнесённых речей. Ни распределение тем, ни длина записей не позволяют восстановить стенограмму или длительность проповеди.',
   ['Мф 6:5–13','Лк 11:1–4','Мф 6:19–21','Лк 12:32–34']]
 ];

 let model=inRange(q.get('model'),0,2);
 const refs=[
 ['Августин','Согласие евангелистов, II, 19','Допускает две речи в близкое время. В конце главы предлагает и другое объяснение — одно наставление на ровной части склона. Нельзя приписывать ему только первый вариант.','https://www.newadvent.org/fathers/1602219.htm'],
 ['Иоанн Кальвин','Комментарий к Мф 5:1','Возражает против разделения речей на основании одного различия места. В том же комментарии он говорит о кратком изложении учения, собранного из разных бесед. Это сложнее тезиса о единственной дословной записи.','https://biblehub.com/commentaries/calvin/matthew/5.htm'],
 ['Джон МакАртур','Лк 6:20, проповедь 42-84','Считает более вероятным одно выступление и разный отбор материала. При этом он признаёт, что Иисус мог неоднократно учить тому же в других местах.','https://www.gty.org/sermons/42-84/the-character-of-a-true-christian-part-1'],
 ['Дональд Карсон','Введение к разбору Мф 6:1–18','Различает повторение учения странствующим проповедником, вопросы перевода и краткость евангельских записей. Эти механизмы могут действовать вместе.','https://www.thegospelcoalition.org/sermon/religion-s-hypocrisy-descent-and-overthrow-matthew-6-1-18/'],
 ['Боб Атли','Комментарий к Лк 6:20–26','Оставляет открытым выбор между двумя похожими речами и разными записями одной. Внимание к адресатам помогает исследовать различия, но не датирует эпизоды.','https://bible.org/sites/bible.org/resources/assets/pdf/Utley_03ALuke.pdf#page=96']
 ];
 function chart(){
   const right=rows.slice().sort((x,y)=>x.l.c-y.l.c||x.l.a-y.l.a);
   const left=rows.filter(r=>r.m).sort((x,y)=>x.m.c-y.m.c||x.m.a-y.m.a);
   const link=r=>'<button data-join="'+r.key+'" aria-pressed="'+(rows[index]===r)+'">'+e(r.title)+'</button>';
   const lines=left.map((r,j)=>{
     const y=right.indexOf(r)*32+16,z=j*32+16;
     return '<path class="'+(rows[index]===r?'now':r.l.c>7?'beyond':'')+'" d="M0 '+z+' C 95 '+z+',105 '+y+',200 '+y+'"/>';
   });
   if(rows[index].m)lines.push(...lines.splice(left.indexOf(rows[index]),1));
   const label=(s,r)=>'<button data-join="'+r.key+'" aria-pressed="'+(rows[index]===r)+'" aria-label="'+e(r.title+' · '+s.r[2])+'">'+s.r[2]+'</button>';
   return '<div class="sermon-paths"><div><b>Матфей</b><div>'+left.map(r=>label(r.m,r)).join('')+'</div></div>'+
     '<svg aria-hidden="true" viewBox="0 0 200 544" preserveAspectRatio="none">'+lines.join('')+'</svg>'+
     '<div><b>Лука</b><div>'+right.map(r=>label(r.l,r)).join('')+'</div></div><div><b>Тема</b>'+right.map(link).join('')+'</div></div>';
 }
 function save(){deskState('synopsis',{mode:'mount',theme:rows[index].key,model})}
 function modelPanel(){
   const [label,pro,limit,proofs]=argumentsByModel[model];
   return '<div class="desk-switch noprint">'+argumentsByModel.map(([name],i)=>'<button data-model="'+i+'" aria-pressed="'+(i===model)+'">'+name+'</button>').join('')+'</div>'+
     '<div class="syn-reasons"><section><div class="kicker">'+label+' · доводы</div><p>'+pro+'</p></section>'+
     '<section><div class="kicker">Граница вывода</div><p>'+limit+'</p></section></div>'+
     '<div class="syn-actions">'+proofs.map(t=>deskRef([0,0,t])).join('')+'</div>';
 }
 function show(i,saveState){
   index=i;if(saveState)save();
   const r=rows[index];
   const textCase={poor:'poor',hunger:'hunger',weep:'meek'}[r.key];
   work.innerHTML='<div class="desk-row"><div><div class="kicker">В порядке Евангелий · 17 тем</div><h2>'+e(r.title)+'</h2></div>'+deskFolio(index,rows,r.key,'Тема речей')+'</div>'+
   '<div class="mount-layout"><div><div class="syn-cards" data-size="2">'+(r.m?synCard(r.m,0):'<article class="absent"><h3>От Матфея</h3><p>В Мф 5–7 такого ряда предостережений нет.</p></article>')+
   synCard(r.l,2)+'</div><div class="syn-comment"><div class="kicker">'+(r.l.c>7?'В другой главе Луки':r.l.c===7?'После речи':r.key==='place'?'Обстановка':'Слова Иисуса')+'</div><p>'+e(r.note)+'</p><div class="syn-actions">'+
   (r.m?'<button class="textlink" id="mount-both">Читать два стиха</button>':'')+(textCase?'<a class="textlink" href="#texts?case='+textCase+'">Греческий и латынь →</a>':'')+
   (r.key==='hunger'?deskRef([42,6,'Лк 6:25']):'')+'<button class="textlink" data-desk-print>Печать</button></div></div>'+
   '<p class="desk-meta">Линии соединяют сходные места в порядке каждой книги. Пунктир ведёт за пределы Лк 6–7. Две темы используют Лк 6:21. Для четырёх «горе» у Луки линия не проведена.</p></div>'+
   '<div class="mount-map">'+chart()+'</div></div>'+
   '<section class="sermon-models"><div class="kicker">От наблюдения к объяснению</div><h2>Что можно заключить?</h2><p class="desk-meta">Первые два варианта отвечают на вопрос о числе выступлений. Третий объясняет, как материал мог быть расположен в книге. Выберите вариант, чтобы проверить доводы.</p><div id="sermon-model">'+modelPanel()+'</div></section>'+
   '<section class="syn-conclusion"><h3>Где стоит остановиться</h3><p>Сходный ход двух речей хорошо виден в тексте. Одна проповедь на склоне остаётся возможным объяснением. Установить по этим словам точное место, день и число выступлений нельзя. Поэтому в ленте одна тема и два самостоятельных текста.</p></section>'+
   '<section class="syn-authors"><h2>Как рассуждают толкователи</h2><p class="desk-meta">Краткие пересказы позиций. По ссылкам можно проверить ход рассуждений в оригинале.</p>'+
    refs.map(([name,book,note,url])=>'<article><div><h3>'+name+'</h3>'+studyUrl(url,book)+'</div><p>'+note+'</p></article>').join('')+'</section>'+
   '<section class="syn-series"><div class="kicker">Продолжить в ГБ</div><h2>Нагорная проповедь</h2><p class="desk-meta">В кратком резюме первой части выбран вариант одной речи. В разделе II той же части сравнение текстов отделено от реконструкции. Здесь можно проверить оба рассуждения.</p>'+
   ['Два текста, один Иисус','Синоптическая проблема','Кому адресована речь','Достоверность Евангелий','Закон и Евангелие'].map((t,j)=>studyUrl('https://gospod-bog.ru/nagornaya/chast-'+(j+1)+'/',(j+1)+' · '+t)).join('')+'</section>';
   bindFolio(rows,index,i=>show(i,true));
   if(r.m)$('#mount-both').onclick=()=>deskPair([r.m.at,r.l.at]);
   $('[data-desk-print]').onclick=()=>window.print();
   for(const b of work.querySelectorAll('[data-join]'))b.onclick=()=>{
     const k=rows.findIndex(r=>r.key===b.dataset.join);
     const j=Array.from(work.querySelectorAll('[data-join]')).indexOf(b);
     show(k,true);
     work.querySelectorAll('[data-join]')[j].focus({preventScroll:true});
     if(matchMedia('(max-width:970px)').matches)work.scrollIntoView({block:'start'});
   };
   const panel=$('#sermon-model');
   panel.onclick=ev=>{
     const opt=ev.target.closest('[data-model]');
     if(!opt)return;
     model=Number(opt.dataset.model);save();panel.innerHTML=modelPanel();
     panel.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   };
 }
 show(index,false);
}
