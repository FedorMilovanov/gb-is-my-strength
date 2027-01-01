function textsDesk(){
 const q=params(),{pairs,ps}=source.parallel;
 const languages={he:'Древнееврейский',el:'Греческий',la:'Латынь',ru:'Русский'};
 const tone={he:'gold',el:'blue',la:'wine',ru:'green'};
 const psMode=q.get('mode')==='psalms';
 let n=pairs.findIndex(p=>p.key===q.get('case'));
 if(n<0)n=pairs.findIndex(p=>p.key==='light');
 let num=inRange(q.get('ps'),1,150,22),axis=inRange(q.get('axis'),0,1,1);
 let lens=inRange(q.get('focus'),0,2,pairs[n].key==='poor'?2:1);
 let side=inRange(q.get('side'),0,1),lang=q.get('lang')||'el';
 const focus=()=>pairs[n].spots[side].versions.find(v=>v.lang===lang)||pairs[n].spots[side].versions.find(v=>v.lang==='el');
 lang=focus().lang;
 function ink(){
   if(psMode){
     const x=ps.find(t=>t[axis]===num);
     const line=chapterText(getBook('PSA'),x[1])[x[3]?+x[3].split('–')[0]-1:0];
     const short=line.length>27?line.slice(0,27).replace(/\s+\S*$/,'')+'…':line;
     return ['ru','Синодальный перевод',short,'Псалом '+x[1]];
   }
   const v=focus();
   return [v.lang,v.name,v.text,v.label,pairs[n].focus[lens-1]?.[side+1][pairs[n].spots[side].versions.indexOf(v)]];
 }
 const route=()=>psMode?{mode:'psalms',ps:num,axis}:{case:pairs[n].key,side,lang,focus:lens};
 const change=()=>{deskState('texts',route());disposeRelief?.ink?.()};
 const pLink='https://npm.org/wp-content/uploads/2017/07/Numbering-of-Psalms-and-Psalm-Verses.pdf#page=1';
 main.innerHTML='<div class="desk" id="languages"><div class="desk-hero"><div><div class="kicker">'+(psMode?'Псалтирь · две нумерации':'Четыре языка · '+pairs.length+' '+word(pairs.length,'сравнение','сравнения','сравнений'))+'</div><h1>'+(psMode?'Как найти<br> тот же псалом?':'Текст и переводы')+'</h1>'+
   '<p class="lead">'+(psMode?'Выберите номер в еврейской Псалтири или в издании ГБ. На схеме видно, где один псалом делится на два и где два читаются вместе.':'Сравните, как звучит одна фраза в разных изданиях. Нажмите на строку, чтобы увидеть её на свитке.')+'</p>'+
   '<div id="ink-caption"></div></div>'+deskScene(true)+'</div><div class="desk-tabs noprint"><a href="#texts"'+(psMode?'':' aria-current="true"')+'>Сравнение текстов</a><a href="#texts?mode=psalms"'+(psMode?' aria-current="true"':'')+'>Номера псалмов</a><a href="#synopsis?mode=mount&theme=poor">Нагорная проповедь →</a></div>'+
   '<div id="text-work"></div></div>';
 const host=$('#text-work'),cap=$('#ink-caption');
 connectDesk($('#languages'));
 disposeRelief=reliefView($('.desk-scene'),true,ink);
 function showInk(){
   const p=pairs[n],v=focus();
   cap.innerHTML='<div class="ink-select">'+p.spots[side].versions.map(a=>'<button data-ink="'+a.lang+'" aria-pressed="'+(a.lang===lang)+'">'+e(a.name)+'</button>').join('')+'</div>'+
     '<div class="ink-address"><button id="ink-side" aria-label="Сменить отрывок">'+v.label+' ⇄</button><bdi lang="'+lang+'" dir="'+(lang==='he'?'rtl':'ltr')+'">'+e(v.text)+'</bdi></div>';
   for(const t of cap.querySelectorAll('[data-ink]'))t.onclick=()=>{
     lang=t.dataset.ink;change();showInk();cap.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   };
   $('#ink-side').onclick=()=>{side=1-side;lang=focus().lang;change();showInk();$('#ink-side').focus({preventScroll:true})};
   for(const b of host.querySelectorAll('[data-version]'))b.setAttribute('aria-pressed',String(b.dataset.version===lang&&+b.dataset.side===side));
   if($('#text-chart'))$('#text-chart').href=deskCompare(p.spots.map(s=>s.r),'texts');
 }
 function focusWords(){
   const row=pairs[n],group=row.focus[lens-1];
   const wrap=$('.ed-focus');
   wrap.innerHTML='<span>Подсветить</span>'+[...row.focus.map(t=>t[0]),'Снять'].map((t,j)=>{
     const v=(j+1)%3;
     return '<button data-word-lens="'+v+'" aria-pressed="'+(lens===v)+'">'+e(t)+'</button>';
   }).join('');
   for(const b of wrap.querySelectorAll('button'))b.onclick=()=>{
     lens=+b.dataset.wordLens;change();focusWords();
     wrap.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   };
   for(const btn of host.querySelectorAll('[data-version]')){
     const i=+btn.dataset.side,col=row.spots[i].versions,k=col.findIndex(s=>s.lang===btn.dataset.version);
     const block=btn.querySelector('bdi'),phrase=group?.[i+1][k],text=col[k].text;
     block.textContent=text;
     if(phrase){
       const at=text.indexOf(phrase),mark=document.createElement('mark');
       mark.textContent=phrase;
       block.replaceChildren(text.slice(0,at),mark,text.slice(at+phrase.length));
     }
     btn.querySelector('.missing-word')?.remove();
     if(phrase===null){
       const span=document.createElement('span');
       span.className='missing-word';span.textContent='В этой фразе нет соответствия';
       btn.append(span);
     }
   }
 }
 function draw(){
   const p=pairs[n],refs=p.spots.map(s=>s.r);
   const verse=p.spots.find(s=>s.r[0]>=40&&s.r[0]<=43&&s.r[0]===p.spots[1].r[0])||p.spots.find(s=>s.r[0]>=40&&s.r[0]<=43);
   const pin=verse?[verse.r[0]-40,verse.r[1],verseNumbers(verse.r[2])[0]]:null;
   const more={poor:'poor',hunger:'hunger',meek:'weep'}[p.key];
   const lesson={nets:'catch',wind:'waves',vessels:'jars'}[p.key];
   const nt=p.spots.every(s=>s.r[0]>39);
   const channels=Object.keys(languages).filter(k=>k!=='he'||!nt);
   const item=(s,i,lang)=>{
     const v=s.versions.find(v=>v.lang===lang);
     if(!v)return '<div class="edition blank">Здесь сопоставляем греческий текст Нового Завета с переводами.</div>';
     return '<section class="edition"><div class="ed-label">'+(v.link?studyUrl(v.link,v.name+' · '+v.label):deskRef(s.r,'ГБ · '+v.label))+'</div>'+
       '<button data-side="'+i+'" data-version="'+lang+'" aria-label="'+e(v.label+' · на свиток · '+v.text)+'"><bdi lang="'+lang+'" dir="'+(lang==='he'?'rtl':'ltr')+'">'+e(v.text)+'</bdi></button></section>';
   };
   host.innerHTML='<div class="desk-row"><div><div class="kicker">'+refs.map(r=>r[2]).join(' · ')+'</div><h2>'+e(p.question)+'</h2></div>'+deskFolio(n,pairs,p.key,'Выберите сравнение')+'</div>'+
   '<div class="desk-switch edition-list noprint">'+pairs.map((a,i)=>'<button data-case="'+i+'" aria-pressed="'+(i===n)+'">'+e(a.title)+'</button>').join('')+'</div>'+
   '<div class="ed-focus noprint"></div><div class="parallel-lines">'+channels.map(k=>'<div class="ed-row" style="--hue:var(--'+tone[k]+')"><div class="ed-title">'+languages[k]+'</div>'+p.spots.map((s,i)=>item(s,i,k)).join('')+'</div>').join('')+'</div>'+
   '<section class="syn-comment"><div class="kicker">Сравните формулировки</div><p>'+e(p.note)+'</p><p>'+e(p.limit)+'</p>'+
   '<div class="syn-actions"><button class="textlink" id="text-read">Оба стиха целиком</button>'+(refs[0][0]===refs[1][0]&&refs[0][1]===refs[1][1]?deskRef(chapterRef(books[refs[0][0]-1],refs[0][1]),'Читать главу'):'<a id="text-chart" class="textlink">К диаграммам →</a>')+
   (pin?'<a class="textlink" href="'+e(weaveHref(weavePlace(...pin),true,pin.join('.')))+'">'+e(verse.r[2])+' в своде →</a>':'')+
   (p.key==='voice'?deskRef([41,1,'Мк 1:3']):p.key==='angels'?deskRef([19,90,'Пс 90:11–12']):p.key==='garments'?deskRef([43,19,'Ин 19:24']):'')+
   (lesson?'<a class="textlink" href="'+memoryLink(lesson,1)+'">Две сцены рядом →</a>':'')+
   (p.key==='nets'?studyUrl('https://biblehub.com/texts/luke/5-6.htm','Лк 5:6 в греческих изданиях'):'')+
   (more?'<a class="textlink" href="#synopsis?mode=mount&theme='+more+'">К сравнению речей →</a>':'')+
   (p.key==='love'?deskRef([41,12,'Мк 12:28–34']):p.key==='lord'?deskRef([40,22,'Мф 22:41–46']):p.key==='hunger'?deskRef([42,6,'Лк 6:25']):p.key==='name'?deskRef([43,8,'Ин 8:48–59']):'')+
   (p.spots[0].code==='PSA'?'<a class="textlink" href="#texts?mode=psalms&ps='+refs[0][1]+'">Сверить номер псалма →</a>':'')+
   '<button class="textlink" data-desk-print>Печать</button></div></section>'+
   '<details class="desk-method" open><summary>Издания и границы сравнения</summary><p>Строки сгруппированы по языку. Подсветка помогает найти слова и части выражений в этих фрагментах. Она не устанавливает полное равенство значений. Соседство показывает сходство слов или темы, без вывода о прямом заимствовании. Это короткие фрагменты. Заголовки ведут к главам соответствующих изданий. Русские стихи можно читать без сети.</p>'+
   '<dl><dt>WLC</dt><dd>Вестминстерский Ленинградский кодекс. Древнееврейский текст с огласовками, знаки кантилляции опущены. Читайте справа налево.</dd>'+
   '<dt>LXX</dt><dd>Септуагинта, греческий Ветхий Завет в издании Генри Свита. Сравнение ограничено этим изданием. У ссылок на псалмы в Bible Hub еврейские номера, в таблице ГБ для греческой и латинской строк даны традиционные номера.</dd>'+
   '<dt>SBLGNT</dt><dd>'+studyUrl('https://sblgnt.com/','Греческий Новый Завет')+', редактор Майкл Холмс. © 2010 Society of Biblical Literature и Logos Bible Software. '+studyUrl('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'. Выбраны фразы, без перевода внутри греческой строки.</dd>'+
   '<dt>Вульгата</dt><dd>Клементинское издание на латыни. Название «Вульгата» здесь всегда относится к этой редакции. Для истории латинской Псалтири см. '+studyUrl('https://academic.oup.com/edited-volume/45761/chapter-abstract/398725119','обзор Оливера Норриса')+'.</dd>'+
   '<dt>ГБ</dt><dd>Синодальный перевод, RUSSYN проекта. Цифровые издания позволяют сверить слова, но не заменяют изучение рукописей и разночтений. Свиток создан для наглядности и не воспроизводит древний экземпляр.</dd></dl></details>';
   function choose(i){n=i;side=0;lens=pairs[n].key==='poor'?2:1;lang=focus().lang;change();draw()}
   bindFolio(pairs,n,choose);
   for(const b of host.querySelectorAll('[data-case]'))b.onclick=()=>{
     choose(+b.dataset.case);
     host.querySelector('[data-case][aria-pressed=true]').focus({preventScroll:true});
   };
   for(const b of host.querySelectorAll('[data-version]'))b.onclick=()=>{
     side=+b.dataset.side;lang=b.dataset.version;change();showInk();$('.desk-hero').scrollIntoView({block:'start'});
   };
   $('#text-read').onclick=()=>deskPair(refs);
   $('[data-desk-print]').onclick=()=>window.print();
   showInk();focusWords();
 }
 function psalm(){
   const selected=ps.filter(t=>t[axis]===num);
   const related=ps.filter(t=>selected.some(u=>u[0]===t[0]||u[1]===t[1]));
   const s=related.map(t=>t[0]),r=related.map(t=>t[1]);
   const other=distinct(selected.map(t=>t[1-axis]));
   cap.innerHTML='<div class="ps-ribbon"><span>Еврейская <b>'+distinct(s).join(' + ')+'</b></span><i>⇄</i><span>ГБ <b>'+distinct(r).join(' + ')+'</b></span></div>';
   const ref=t=>chapterRef(getBook('PSA'),t[1],t[3]);
   const changes=[[9,9],[114,113],[116,114],[147,146]];
   const keys=(label,n,j)=>'<button data-sidejump="'+j+'" data-num="'+n+'" aria-pressed="'+(j===axis&&n===num)+'">'+label+'</button>';
   const rule=related.length===1?(s[0]===r[0]?'Номера совпадают.':'В еврейской нумерации номер на единицу больше.'):
     s[0]===s[1]?'Один еврейский псалом разделён на два в ГБ.':'Два еврейских псалма составляют один в ГБ.';
   host.innerHTML='<div class="desk-row"><div><div class="kicker">Псалмы 1–150</div><h2>Псалом '+num+' <span>· '+(axis?'ГБ':'еврейская нумерация')+'</span></h2></div>'+
   '<div class="desk-switch"><button data-axis="1" aria-pressed="'+(axis===1)+'">Из ГБ</button><button data-axis="0" aria-pressed="'+(axis===0)+'">Из еврейской</button></div></div>'+
   '<div class="ps-dial noprint"><button data-inc="-1" aria-label="Предыдущий псалом" '+(num===1?'disabled':'')+'>−</button><input id="ps-number" type="range" min="1" max="150" value="'+num+'" aria-label="Номер псалма"><button data-inc="1" aria-label="Следующий псалом" '+(num===150?'disabled':'')+'>+</button><select aria-label="Перейти к псалму" id="ps-go">'+Array.from({length:150},(_,i)=>'<option '+(i+1===num?'selected':'')+'>'+(i+1)+'</option>').join('')+'</select></div>'+
   '<div class="ps-weave"><div><h3>Еврейская</h3>'+related.map(t=>keys(t[0]+(t[2]?':'+t[2]:''),t[0],0)).join('')+'</div>'+
   '<svg viewBox="0 0 220 104" aria-hidden="true" preserveAspectRatio="none">'+related.map((t,i)=>{
     const a=related.length===1?52:s[0]===s[1]?52:26+52*i,b=related.length===1?52:r[0]===r[1]?52:26+52*i;
     return '<path d="M0 '+a+' C108 '+a+',112 '+b+',220 '+b+'" class="'+(selected.includes(t)?'now':'')+'"/>';
   }).join('')+'</svg><div><h3>ГБ · LXX</h3>'+related.map(t=>keys(t[1]+(t[3]?':'+t[3]:''),t[1],1)).join('')+'</div></div>'+
   '<p class="ps-rule" role="status">'+rule+' Для номера '+num+' '+(axis?'по ГБ':'по еврейской нумерации')+' соответствие в другой системе — '+other.join(' и ')+'.</p>'+
   '<div class="ps-samples">'+related.map(t=>{
     const x=ref(t),v=verseNumbers(x[2])[0];
     return '<section class="'+(selected.includes(t)?'chosen':'')+'">'+deskRef(x,'ГБ · '+x[2]+' →')+'<blockquote>'+e(chapterText(getBook('PSA'),t[1])[v-1])+'</blockquote></section>';
   }).join('')+'</div>'+
   '<div class="syn-actions ps-changes"><b>Разделения и объединения</b>'+changes.map(([x,y])=>'<button class="textlink" data-sidejump="0" data-num="'+x+'">'+(x===9||x===114?x+' + '+(x+1):x)+' ⇄ '+(x===116||x===147?y+' + '+(y+1):y)+'</button>').join('')+'</div>'+
   '<p class="desk-meta">Показаны номера псалмов и границы разделённых частей. Для остальных псалмов номера отдельных стихов могут различаться из-за счёта надписаний. Обычная нумерация Вульгаты близка к греческой, встречаются и разделы с буквами A и B. '+studyUrl(pLink,'Таблица соответствий')+' · '+studyUrl('https://bible.usccb.org/bible/psalms/0','О заголовках и нумерации')+'.</p>';
   const move=(x,j,selector)=>{
     num=x;axis=j;change();psalm();
     const focus=host.querySelector(selector);
     (focus?.disabled?$('#ps-go'):focus)?.focus({preventScroll:true});
   };
   for(const b of host.querySelectorAll('[data-sidejump]'))b.onclick=()=>move(+b.dataset.num,+b.dataset.sidejump,'[data-sidejump][aria-pressed=true]');
   for(const b of host.querySelectorAll('[data-inc]'))b.onclick=()=>move(num+Number(b.dataset.inc),axis,'[data-inc="'+b.dataset.inc+'"]');
   for(const b of host.querySelectorAll('[data-axis]'))b.onclick=()=>{
     if(axis!==+b.dataset.axis)move(other[0],+b.dataset.axis,'[data-axis="'+b.dataset.axis+'"]');
   };
   $('#ps-go').onchange=ev=>move(Number(ev.target.value),axis,'#ps-go');
   const bar=$('#ps-number');
   bar.oninput=()=>{$('#ps-go').value=bar.value};
   bar.onchange=()=>move(+bar.value,axis,'#ps-number');
 }
 if(psMode)psalm();else draw();
}
