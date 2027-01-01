// Study screens share the Bible dialog, history, typography, theme, renderer and keyboard.
const memoryIcons={
 catch:'M2 5l5 4c5-5 12-1 15 3-3 5-10 7-15 3l-5 4 2-7zm13 3q-3 4 0 8m2-5v1',
 waves:'M3 13h18l-3 5H6zm9 0V2l7 8h-7M2 21q3-2 5 0 3 2 5 0 3-2 5 0 3 2 5 0',
 jars:'M8 3h8v3H8zm1 3C3 10 5 16 8 21h8c3-5 5-11-1-15M7 10q-8-3-2 5m12-5q8-3 2 5M6 13h12',
 bread:'M3 16c0-6 4-10 9-10s9 4 9 10c0 3-18 3-18 0ZM6 9l2 3m2-6 2 4m3-3 2 4',
 fire:'M12 21c-6 0-10-6-5-13 0 3 2 4 3 4-1-4 3-6 2-10 8 6 13 19 0 19Zm0 0c-4-1-1-6 1-7-1 2 5 5-1 7Z',
 temple:'m2 8 10-5 10 5H2Zm2 11h16M2 22h20M6 11v5m4-5v5m4-5v5m4-5v5',
 house:'m2 11 10-8 10 8M5 10v9h14v-9M9 19v-6h5v6M2 22h20',
 shade:'M3 19C3 8 11 4 21 3c-1 11-6 16-18 16Zm-1 3L16 9M9 15h6m-2-4V8',
 lamp:'M2 13h12l7-1-2 4c-6 7-14 3-14 0-4-1-4-4-1-5M18 10c-4-1 2-5 1-8 4 5 3 7-1 8Z',
 book:'M2 5c4-1 7 0 10 2 3-2 6-3 10-2v14c-4-1-7 0-10 2-3-2-6-3-10-2ZM12 7v14',
 ink:'M5 6h14v12H5zM3 4h2v16H3zm16 0h2v16h-2zM9 10h6m-6 4h4',
 lines:'M4 20v-6m5 6V7m6 13V4m5 16V9',
 bookmark:'M6 3h12v18l-6-4-6 4Zm3 6 2 2 4-4'
};
function sceneIcon(k){
 return '<svg class="button-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+memoryIcons[k]+'"/></svg>';
}
function studyMount(host,scene){
 if(disposeRelief){disposeRelief();disposeRelief=null}
 const court=scene==='court'||scene==='prayer';
 disposeRelief=reliefView(host,false,null,court,scene==='court'?'':scene);
}
function memoryLink(key,step=0){
 return anchor('memory',{story:key,step:step>0?step+1:null});
}
function startHere(){
 const mark=readWeaveMark();
 const choices=[
  mark?['book','Продолжить чтение',source.weave.rows[mark.unit-1].title,weaveHref(mark.unit,mark.all,mark.spot)]:['book','Читать Евангелия','Как четыре рассказа дополняют друг друга?','#synopsis?mode=full&unit=75'],
  ['temple','Разобрать спорный вопрос','Сколько раз Иисус изгнал торговцев?','#synopsis?mode=dates&case=temple'],
  ['ink','Сверить переводы','Почему в Лк 4:4 ответ Иисуса бывает короче?','#texts?case=speech'],
  ['lines','Сравнить книги','У кого больше стихов, у Матфея или у Луки?','#books?a=MAT.1&b=LUK.3']
 ];
 return '<section class="front invitation"><div class="opening"><div class="kicker">Синодальный перевод</div>'+
  '<h1>Библия <span>в схемах и числах</span></h1>'+
  '<p class="lead">Две ночи без улова. Дважды по слову Иисуса сети наполняются рыбой. В каком рассказе сеть начала рваться, а в каком выдержала?</p>'+
  '<div class="open-actions"><a class="cta" href="#memory?story=catch">Сравнить два улова <span aria-hidden="true">→</span></a>'+
  '<a href="#library" class="textlink">Все схемы</a></div></div>'+
  '<div class="showcase">'+deskScene(false,false,'Рыбаки зовут на помощь вторую лодку')+
  '<a class="gallery-entry" href="#memory">'+sceneIcon('bookmark')+'Запомнить по образу <span>→</span></a></div></section>'+
  '<div class="ask-list">'+choices.map(([ico,label,question,url])=>'<a href="'+e(url)+'">'+sceneIcon(ico)+'<div>'+e(label)+'<h2>'+e(question)+'</h2></div></a>').join('')+'</div>';
}
const recallCache={};
function recallState(k){
 if(!Object.hasOwn(recallCache,k)){
   let saved=null;
   try{saved=JSON.parse(localStorage.getItem('gb.memory.1.'+k))}catch{}
   recallCache[k]=Number.isSafeInteger(saved?.due)&&saved.due>=0&&saved.due<=Date.now()+15*86400000&&Number.isInteger(saved?.streak)&&saved.streak>=0&&saved.streak<=4?saved:null;
 }
 return recallCache[k];
}
function recallSave(k,passed){
 const prev=recallState(k),now=Date.now();
 if(passed&&prev?.due>now&&prev.streak>0)return prev;
 const streak=passed?Math.min((prev?.streak||0)+1,4):0;
 const row={streak,due:now+[0,1,3,7,14][streak]*86400000};
 recallCache[k]=row;
 try{localStorage.setItem('gb.memory.1.'+k,JSON.stringify(row))}catch{}
 return row;
}
function memoryQuoted(address){
 const p=parseReference(address);
 return chapterText(p.book,p.ch)[p.a-1];
}
function studyVerse(addr,phrase){
 const line=memoryQuoted(addr),k=phrase?line.indexOf(phrase):-1;
 return '<blockquote class="memory-verse">'+(k<0?e(line):e(line.slice(0,k))+'<mark>'+e(phrase)+'</mark>'+e(line.slice(k+phrase.length)))+'</blockquote>';
}
function memoryDesk(){
 const q=params(),all=source.memory;
 let topic=all.findIndex(d=>d.key===q.get('story'));
 if(topic<0)topic=0;
 const item=all[topic],steps=item.steps,tests=item.tests,idx=inRange(q.get('step'),1,steps.length,1)-1;
 const top='<section class="memory"><div class="memo-head"><div class="kicker">Запомнить по образу</div><h1>'+e(item.title)+'</h1></div>'+
  '<div class="memo-bar" role="group" aria-label="Выберите образ">'+all.map(({key,label},j)=>
  '<a href="'+memoryLink(key)+'"'+(j===topic?' aria-current="true"':'')+'>'+sceneIcon(key)+e(label)+'</a>').join('')+'</div>';
 const [model,caption,addr,hit,note,refs,next]=steps[idx];
 const last=idx===steps.length-1;
 const translation={catch:['nets','Сеть или сети?'],waves:['wind','Что Марк повторяет дословно?'],jars:['vessels','Водонос самарянки']}[item.key];
 const cue='<div class="recite noprint"><button type="button" class="memo-minor" id="recall-cue" aria-pressed="false">Оставить первые буквы</button></div>';
 const stageLabels={catch:['У Луки','У Иоанна'],waves:['В бурю','После насыщения'],jars:['Сосуды','До верха'],bread:['Пять хлебов','Короба','Семь хлебов','Корзины'],fire:['Во дворе','На берегу'],temple:['После Каны','После входа'],shade:['Растение','Червь'],house:['До дождя','После дождя'],lamp:['Свет','Путь']};
 const path='<div class="memory-route" role="group" aria-label="Сцены">'+steps.map((s,i)=>'<a href="'+memoryLink(item.key,i)+'" aria-label="'+e(s[1])+'" title="'+e(s[1])+'"'+(i===idx?' aria-current="step"':'')+'>'+stageLabels[item.key][i]+'</a>').join('')+'</div>';
 const prev=idx?'<a class="memo-minor" href="'+memoryLink(item.key,idx-1)+'">← Назад</a>':'';
 const details='<details class="memo-more"><summary>Что ещё заметить в тексте</summary><p>'+e(item.note)+'</p>'+(item.url?studyUrl(item.url,item.link):'')+'</details>';
 const due=all.filter(a=>recallState(a.key)?.due<=Date.now());
 main.innerHTML=top+'<div class="memo-area"><div class="memo-art">'+deskScene(false,false,['court','prayer'].includes(model)?'Условная модель храмового двора':caption)+path+'</div>'+
  '<article class="memo-copy"><div class="kicker">Сцена '+(idx+1)+' из '+steps.length+'</div><h2>'+e(caption)+'</h2>'+
  '<div class="chapter-evidence">'+studyVerse(addr,hit)+'<div>'+templeRef(addr,'Читать в главе · '+addr)+cue+'</div></div>'+
  '<p class="memo-note">'+e(note)+'</p><div class="memo-context">'+refs.map(a=>templeRef(a)).join('')+'</div>'+
  (last&&item.key==='catch'?'<button class="textlink" id="go-net">Почему 153 рыбы? Разложить улов ↓</button>':'')+
  '<div class="memo-go">'+prev+(last?'<button class="cta" data-recall>Проверить себя →</button>':'<a class="cta" href="'+memoryLink(item.key,idx+1)+'">'+e(next)+' →</a>')+'</div></article></div>'+
  (last?memoryContrast(item):'')+
  (last&&item.key==='catch'?netStudy():'')+
  '<div class="memo-tail"><a class="textlink" href="'+e(item.more)+'">'+e(item.action)+' →</a>'+
  (translation?'<a class="textlink" href="#texts?case='+translation[0]+'">'+translation[1]+' Сверить переводы →</a>':'')+
  (!last?'<button class="textlink" data-recall>Проверить себя</button>':'')+'</div>'+details+
  '<div class="memo-review"><h3>Вспомнить без подсказки</h3><p>Нажмите «Проверить себя». Мы скроем текст и иллюстрацию. Назовите деталь по памяти, а затем выберите ответ. Темы для повторения отмечаются в этом браузере, если он разрешает хранить данные.</p><div>'+
  (due.length?due.map(a=>'<a class="btn" href="'+memoryLink(a.key)+'&review=1">Повторить · '+e(a.label)+'</a>').join(''):'')+'</div></div></section>';
 const host=$('.memory'),area=$('.memo-area');
 connectDesk(host);
 if(last){
   $('#scene-read').onclick=()=>readScenes(item.key);
   if(item.key==='catch'){
     netConnect(host);
     $('#go-net').onclick=()=>{
       $('.net-study').scrollIntoView({block:'start'});
       $('[data-pack][aria-pressed=true]').focus({preventScroll:true});
     };
   }
 }
 const cueBtn=$('#recall-cue');
 cueBtn.onclick=()=>{
   const hidden=cueBtn.getAttribute('aria-pressed')!=='true';
   cueBtn.setAttribute('aria-pressed',String(hidden));
   cueBtn.textContent=hidden?'Показать весь стих':'Оставить первые буквы';
   const quote=$('.memory-verse');
   $('.memo-note').hidden=hidden;
   $('.memo-copy h2').textContent=hidden?'Вспомните стих':caption;
   if(hidden){
     quote.textContent=memoryQuoted(addr).replace(/(\p{L})\p{L}+/gu,(_,first)=>first+'…');
     quote.setAttribute('aria-live','polite');
   }else quote.outerHTML=studyVerse(addr,hit);
 };
 const quiz=q.get('review')==='1';
 function startTest(){
   if(disposeRelief){disposeRelief();disposeRelief=null}
   replace('memory',{story:item.key,step:idx+1,review:1});
   if($('.memory-contrast'))$('.memory-contrast').hidden=true;
   if($('.net-study'))$('.net-study').hidden=true;
   $('.memo-tail').hidden=true;$('.memo-more').hidden=true;$('.memo-review').hidden=true;
   area.classList.add('asking');
   $('.memo-head h1').textContent='Вспомните деталь';
   $('.memo-bar').hidden=true;
   let missed=false;
   function ask(i){
     const [prompt,answers,correct,ref,explain]=tests[i];
     const lastQuestion=i===tests.length-1;
     const order=answers.map((a,j)=>j);
     for(let j=order.length-1;j>0;j--){
       const k=Math.floor(Math.random()*(j+1));
       [order[j],order[k]]=[order[k],order[j]];
     }
     area.innerHTML='<div class="memo-test"><div class="kicker">Без подсказки · Вопрос '+(i+1)+' из '+tests.length+'</div>'+
      '<h2 tabindex="-1">'+e(prompt)+'</h2><p>Сначала ответьте про себя. Затем выберите вариант.</p>'+
      '<div class="answer-row">'+order.map(j=>'<button class="btn" data-answer="'+j+'">'+e(answers[j])+'</button>').join('')+'</div>'+
      '<div class="memo-solution" role="status"></div><a class="memo-minor" href="'+memoryLink(item.key,idx)+'">← К иллюстрации</a></div>';
     area.querySelector('h2').focus({preventScroll:true});
     area.scrollIntoView({block:'start'});
     for(const btn of area.querySelectorAll('[data-answer]'))btn.onclick=()=>{
       const ok=+btn.dataset.answer===correct;
       if(!ok)missed=true;
       for(const b of area.querySelectorAll('[data-answer]')){
         b.disabled=true;
         b.classList.toggle('right-answer',+b.dataset.answer===correct);
         if(b===btn)b.textContent='Ваш ответ · '+b.textContent;
       }
       let after='<button id="next-question" class="cta">Дальше →</button>';
       if(lastQuestion){
         const row=recallSave(item.key,!missed),next=all[(topic+1)%all.length];
         const when=new Date(row.due).toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
         after='<p>'+(missed?'Вернитесь к сцене и попробуйте ещё раз.':'Оба ответа верны. Следующее повторение — '+when+'.')+'</p>'+
         '<div class="memo-go"><button class="btn" id="again">Пройти ещё раз</button><a class="cta" href="'+memoryLink(next.key)+'">Дальше · '+e(next.label)+' →</a></div>';
       }
       const solution=$('.memo-solution');
       solution.innerHTML='<h3 tabindex="-1">'+(ok?'Верно':'Сверим с текстом')+'</h3>'+studyVerse(ref)+'<p>'+e(explain)+'</p>'+templeRef(ref,'Открыть '+ref)+after;
       if(lastQuestion)$('#again').onclick=()=>{missed=false;ask(0)};
       else $('#next-question').onclick=()=>ask(i+1);
       solution.querySelector('h3').focus({preventScroll:true});
       solution.scrollIntoView({block:'nearest'});
     };
   }
   ask(0);
 }
 for(const b of host.querySelectorAll('[data-recall]'))b.onclick=startTest;
 if(quiz)startTest();else studyMount($('.memo-art'),model);
}

function memoryContrast(item){
 const link=([label,address])=>'<button data-book-open="'+e(address)+'">'+e(label)+'<small>'+e(address)+'</small></button>';
 return '<section class="memory-contrast"><h3>Вспомните по порядку</h3><p>Пройдите слева направо. Нажмите на любую деталь, чтобы прочитать стих.</p>'+
 item.pair.map(chain=>'<div>'+chain.map(link).join('<span aria-hidden="true">→</span>')+'</div>').join('')+'<button id="scene-read" class="btn noprint">Читать рядом · '+scenePassages[item.key].join(' и ')+'</button></section>';
}
