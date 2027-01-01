// Six narrative passages, two later conversations. Keep the chosen text, the
// highlighted phrase and the chart tied to the same record.
const mealTopics={start:'Перед трапезой',bread:'Хлебы',fish:'Рыба',share:'Раздача',crowd:'Люди',rest:'Остаток'};
const mealPresets=[
 ['У Марка','mk6.mk8'],['У Матфея','mt14.mt15'],
 ['О пяти тысячах','mk6.jn6'],['О четырёх тысячах','mt15.mk8']
];
function mealMatch(book,ch,v){
 return source.meals.find(r=>r.code===book.code&&r.ch===ch&&(!v||v>=r.first&&v<=r.last));
}
function mealPair(slots){
 const rows=slots.map(({book,no})=>mealMatch(book,no));
 return rows.every(r=>r&&r.episode<2)&&rows[0]!==rows[1]?rows:null;
}
function mealAddress(slots,previous){
 const rows=mealPair(slots);
 if(!rows)return anchor('loaves',{q:'Мф 16:9'});
 const pair=rows.map(r=>r.key).join('.');
 if(previous?.pair===pair)return anchor('loaves',previous);
 const swapped=previous?.pair===rows[1].key+'.'+rows[0].key;
 // A ranking or a new selection can change both chapters. Never assign
 // custom verse numbers to different passages.
 return anchor('loaves',swapped?{...previous,pair,verses:previous.verses?.split('.').reverse().join('.')}:
   {pair,recall:rows.every(r=>r.code==='MAT')?'mt16':null});
}
function mealBranch(book,ch,v){
 const r=mealMatch(book,ch,v);
 if(!r)return [];
 const later=r.episode===2;
 return [{label:later?'Разговор с учениками':r.episode?'Семь хлебов':'Пять хлебов',passage:r.ref[2],
   direct:!later||Object.values(r.facts).some(f=>f.v===v)}];
}
function mealSlot(r,v,topic){
 const fact=r.facts[topic];
 return {book:getBook(r.code),no:r.ch,verse:v,phrase:fact?.v===v?simplify(fact.phrase):''};
}
function mealIconRow(kind,n){
 const step=kind==='basket'?48:kind==='bread'?59:84;
 const cy=kind==='bread'?25:22;
 const line=size=>{
   const shapes=Array.from({length:size},(_,i)=>'<g transform="translate('+((i+.5)*step)+' '+cy+')'+
     (kind==='bread'?' rotate(-19)':'')+'">'+mealIcon(kind)+'</g>').join('');
   return '<svg viewBox="0 0 '+size*step+' '+2*cy+'" style="--count:'+size+'">'+shapes+'</svg>';
 };
 const split=kind==='basket'||kind==='bread';
 const pieces=split?[Math.ceil(n/2),Math.floor(n/2)]:[n];
 return '<span class="meal-icons '+kind+'" data-symbols="'+n+'" aria-hidden="true" style="--units:'+n+';--half:'+pieces[0]+'">'+pieces.map(line).join('')+'</span>';
}
function mealValue(r,topic){
 const second=r.episode===1;
 if(topic==='bread')return mealIconRow('bread',second?7:5)+'<b>'+(second?'7 хлебов':r.key==='jn6'?'5 ячменных хлебов':'5 хлебов')+'</b>';
 if(topic==='fish')return second?'<b>Немного рыбок</b><small>Без точного числа</small>':mealIconRow('fish',2)+'<b>'+(r.key==='jn6'?'2 рыбки':'2 рыбы')+'</b>';
 if(topic==='rest')return mealIconRow('basket',second?7:12)+'<b>'+(second?'7 корзин':'12 коробов')+'</b>';
 const people=r.code==='MAT'?'кроме женщин и детей':r.key==='mk6'?'мужей':r.key==='mk8'?'евших':'человек';
 return '<b>'+(r.key==='mt15'?'':'около ')+(second?'4 000':'5 000')+'</b><small>'+people+'</small>';
}
function mealScreen(){
 const select=i=>'<label class="meal-source"><span></span><select id="meal-book-'+i+'" aria-label="'+
   (i?'Второй':'Первый')+' отрывок">'+[0,1].map(n=>'<optgroup label="'+(n?'Четыре тысячи':'Пять тысяч')+'">'+
     source.meals.filter(r=>r.episode===n).map(r=>'<option value="'+r.key+'">'+
     e(getBook(r.code).name)+' '+r.ch+':'+r.first+'–'+r.last+'</option>').join('')+'</optgroup>').join('')+'</select><strong aria-hidden="true"></strong></label>';
 const half=i=>'<section class="meal-text"><div class="meal-ref"><b></b><label>Стих <select id="meal-verse-'+i+'" aria-label="Стих в '+(i?'правом':'левом')+' отрывке"></select></label></div>'+
   '<blockquote></blockquote><button class="textlink" data-meal-open="'+i+'">Читать в главе →</button></section>';
 return '<section id="meal-study" class="noprint" aria-label="Сопоставление отрывков">'+
   '<div class="meal-presets">'+mealPresets.map(([label,ids])=>'<button data-meal-preset="'+ids+'">'+label+'</button>').join('')+
   '<button class="textlink" id="to-reminder">Вопросы Иисуса ↓</button></div>'+
   '<div class="meal-board"><div class="meal-sources">'+select(0)+
   '<button id="meal-swap" title="Поменять местами" aria-label="Поменять отрывки местами"><svg aria-hidden="true" class="button-icon" viewBox="0 0 24 24"><path d="M3 8h17l-5 -5m6 13H4l5 5"/></svg></button>'+select(1)+'</div>'+
   '<div class="meal-facts" role="group" aria-label="Выберите строку, чтобы увидеть оба стиха">'+
   ['bread','fish','crowd','rest'].map(k=>'<button class="meal-fact" aria-controls="meal-proof" data-fact="'+k+'"><span></span><span class="fact-label">'+mealTopics[k]+'</span><span></span></button>').join('')+'</div></div>'+
   '<div class="meal-annotation">Выберите строку, чтобы увидеть оба стиха. Один значок обозначает один предмет.</div>'+
   '<section id="meal-proof" aria-label="Стихи из двух рассказов">'+
   '<div class="meal-compare"><label>Сопоставить <select id="meal-topic" aria-label="Что сопоставить">'+Object.entries(mealTopics).map(([k,label])=>'<option value="'+k+'">'+label+'</option>').join('')+
     '<option value="custom" disabled>Свои стихи</option></select></label><button class="btn" id="meal-together">Читать рядом</button></div>'+
   '<div class="meal-quotes" aria-live="polite">'+half(0)+half(1)+'</div><div class="meal-foot"><p id="meal-note"></p><button class="textlink" id="to-board">К схеме ↑</button></div></section>'+
   '<a class="four-route" href="#harmony?scene=bread&part=boy">У кого были хлебы? <span>Четыре Евангелия →</span></a>'+
   '<section class="meal-memory"><div class="memory-head"><h2 tabindex="-1">Что Иисус просил вспомнить?</h2>'+
   '<div role="group" aria-label="Разговор с учениками"><button data-recall="boat">Марк</button><button data-recall="mt16">Матфей</button></div></div>'+
   '<p></p><div class="memory-pair"></div><div class="memory-end"><button class="textlink" id="read-dialogue"></button>'+
   '<button class="textlink" id="to-meals">К сравнению ↑</button></div></section></section>';
}
function bindMeals(){
 const args=params(),records=source.meals,stories=records.filter(r=>r.episode<2);
 const record=k=>stories.find(r=>r.key===k);
 const ref=parseReference(search);
 const hit=ref?.book?mealMatch(ref.book,ref.ch,ref.a):null;
 let pair=(args.get('pair')||'').split('.').map(record);
 const restored=pair.length===2&&pair.every(Boolean)&&pair[0]!==pair[1];
 let topic=Object.hasOwn(mealTopics,args.get('fact'))?args.get('fact'):'bread';
 let recall=args.get('recall')==='mt16'?'mt16':'boat';
 let pinpoint=0;
 if(!restored){
   pair=[record('mk6'),record('mk8')];
   if(hit?.episode===2){
     recall=hit.key;
     if(recall==='mt16')pair=[record('mt14'),record('mt15')];
   }else if(hit){
     if(hit.code==='MAT')pair=[record('mt14'),record('mt15')];
     pair[hit.episode]=hit;
     topic=Object.keys(mealTopics).find(k=>hit.facts[k].v===ref.a)||topic;
     if(ref.a>=hit.first&&ref.a<=hit.last)pinpoint=ref.a;
   }else if(sourceBook==='MAT')pair=[record('mt14'),record('mt15')];
   else if(sourceBook==='LUK'||sourceBook==='JHN')pair[0]=stories.find(r=>r.code===sourceBook);
   if(!hit){
     const terms=simplify(search).split(' ');
     if(terms.some(t=>/^(женщин|детей)/.test(t)))pair=[record('mt14'),record('mt15')];
     if(terms.some(t=>/^(мальчик|ячмен|филипп|андре)/.test(t)))pair[0]=record('jn6');
     if(terms.some(t=>t.startsWith('рыб')))topic='fish';
     else if(terms.some(t=>/^(короб|корзин|остат)/.test(t)))topic='rest';
     else if(terms.some(t=>/^(5000|4000|тысяч|мужей|женщин|детей)/.test(t)))topic='crowd';
   }
   if(!args.has('recall')&&pair.every(s=>s.code==='MAT'))recall='mt16';
 }
 const boxes=[$('#meal-book-0'),$('#meal-book-1')],verseBoxes=[$('#meal-verse-0'),$('#meal-verse-1')];
 const root=$('#meal-study'),proof=$('#meal-proof'),topicBox=$('#meal-topic');
 const preferred=()=>pair.map(r=>r.facts[topic].v);
 let numbers=preferred();
 if(pinpoint)numbers[hit.episode]=pinpoint;
 if(restored){
   const positions=(args.get('verses')||'').split('.');
   numbers=pair.map((r,i)=>inRange(positions[i],r.first,r.last,numbers[i]));
 }
 const slots=()=>pair.map((r,i)=>mealSlot(r,numbers[i],topic));
 const custom=()=>numbers.some((v,i)=>v!==preferred()[i]);
 const state=()=>({pair:pair.map(r=>r.key).join('.'),fact:topic,verses:custom()?numbers.join('.'):null,recall});
 const updateAddress=(save=true)=>{
   const data=state();
   root.dataset.mode=JSON.stringify(data);
   root.dataset.pair=data.pair;root.dataset.topic=custom()?'custom':topic;
   if(save)replace('loaves',{...criteria(),...data});
   const [a,b]=pair.map(r=>r.code+'.'+r.ch);
   $('#compare-sources').href=anchor('books',{a,b,from:'loaves',...criteria(),...data});
 };
 const jump=(node,focus=node)=>{
   node.scrollIntoView({block:'start'});focus.focus({preventScroll:true});
 };
 function drawVerses(save=true){
   const manual=custom();
   topicBox.value=manual?'custom':topic;
   for(const el of root.querySelectorAll('[data-fact]'))el.setAttribute('aria-pressed',String(!manual&&el.dataset.fact===topic));
   for(const [i,s] of slots().entries()){
     const section=verseBoxes[i].closest('.meal-text');
     verseBoxes[i].value=s.verse;
     section.querySelector('b').textContent=s.book.short+' '+s.no+':'+s.verse;
     section.querySelector('blockquote').innerHTML=highlightWords(chapterText(s.book,s.no)[s.verse-1],s.phrase);
   }
   const both=pair[0].episode!==pair[1].episode,second=pair.some(r=>r.episode===1);
   const note={
     start:both?'В рассказе о четырёх тысячах Иисус говорит, что люди уже три дня с Ним. С чего начинается рассказ о пяти тысячах?':
       second?'Матфей и Марк передают слова Иисуса о трёх днях и о том, что людям нечего есть.':'В начале рассказа каждый евангелист обращает внимание на свои подробности.',
     bread:pair.some(r=>r.code==='JHN')?'Иоанн уточняет, что хлебы были ячменными и что они были у мальчика.':
       both?'Иисус Сам называет оба числа, когда напоминает ученикам о двух насыщениях.':'Оба евангелиста описывают одно событие. Сравните, какими словами каждый из них говорит о хлебах.',
     fish:second?'В рассказах о четырёх тысячах сказано «немного рыбок». Их точное число не указано.':'В обоих отрывках указано число рыб.',
     share:'Проследите, кому Иисус дал пищу и как она попала к людям.',
     crowd:pair.some(r=>r.code==='MAT')?'Матфей отдельно оговаривает, что женщины и дети не вошли в названное число. Общую численность собравшихся он не приводит.':
       'Обратите внимание на слово «около». Численность приведена приблизительно.',
     rest:both?'После пяти хлебов упоминаются двенадцать коробов, после семи — семь корзин. Объём остатков по числу сосудов определить нельзя.':
       'Оба отрывка описывают одно насыщение. Число собранных сосудов в них совпадает.'
   };
   $('#meal-note').textContent=manual?'Вы выбрали стихи вручную. Нажмите на строку схемы, чтобы снова сопоставить одну подробность.':note[topic];
   updateAddress(save);
 }
 function drawPair(save=true){
   const ids=pair.map(r=>r.key).join('.');
   for(const btn of root.querySelectorAll('[data-meal-preset]'))btn.setAttribute('aria-pressed',String(btn.dataset.mealPreset===ids));
   for(const [i,r] of pair.entries()){
     boxes[i].value=r.key;
     boxes[i].nextElementSibling.textContent=r.ref[2];
     boxes[i].previousElementSibling.textContent=r.episode?'Четыре тысячи':'Пять тысяч';
     for(const option of boxes[i].options)option.disabled=option.value===pair[1-i].key;
     verseBoxes[i].innerHTML=Array.from({length:r.last-r.first+1},(_,k)=>'<option>'+(k+r.first)+'</option>').join('');
     for(const el of root.querySelectorAll('[data-fact]'))el.children[2*i].innerHTML=mealValue(r,el.dataset.fact);
   }
   drawVerses(save);
 }
 function drawMemory(){
   const r=records.find(item=>item.key===recall),book=getBook(r.code);
   for(const el of root.querySelectorAll('[data-recall]'))el.setAttribute('aria-pressed',String(el.dataset.recall===recall));
   $('.meal-memory>p').textContent=recall==='boat'?'Ученики беспокоились о хлебе. Марк передаёт два вопроса Иисуса и оба ответа учеников.':
     'Матфей ставит два вопроса рядом. В следующем стихе Иисус снова говорит о закваске фарисейской и саддукейской.';
   $('.memory-pair').innerHTML=Object.entries(r.facts).map(([key,{v,phrase}])=>
     '<button data-question="'+key+'"><b>'+book.short+' '+r.ch+':'+v+'</b><span>'+highlightWords(chapterText(book,r.ch)[v-1],simplify(phrase))+'</span></button>').join('');
   $('#read-dialogue').textContent='Весь разговор · '+r.ref[2]+' →';
   $('#read-dialogue').onclick=()=>readPassage(r.ref);
 }
 boxes.forEach((box,i)=>{
   box.onchange=()=>{
     const r=record(box.value);
     if(!r||r===pair[1-i]){box.value=pair[i].key;return}
     pair[i]=r;numbers=preferred();drawPair();
   };
   verseBoxes[i].onchange=()=>{numbers[i]=+verseBoxes[i].value;drawVerses()};
 });
 function showTopic(key){
   topic=key;numbers=preferred();drawVerses();
 }
 topicBox.onchange=()=>showTopic(topicBox.value);
 root.onclick=ev=>{
   const el=ev.target.closest('button');
   if(!el)return;
   const d=el.dataset;
   if(d.mealPreset){
     pair=d.mealPreset.split('.').map(record);numbers=preferred();
     if(pair[0].code===pair[1].code){
       recall=pair[0].code==='MAT'?'mt16':'boat';
       drawMemory();
     }
     drawPair();
   }else if(el.id==='meal-swap'){
     pair.reverse();numbers.reverse();drawPair();
   }else if(d.fact){
     showTopic(d.fact);
     if(proof.getBoundingClientRect().bottom>innerHeight)jump(proof,topicBox);
   }else if(el.id==='meal-together')readTogether(slots());
   else if(d.mealOpen!=null){
     const s=slots()[+d.mealOpen];
     readPassage(chapterRef(s.book,s.no,s.verse),true,null,s.phrase);
   }else if(d.recall){
     recall=d.recall;drawMemory();updateAddress();
   }else if(d.question){
     const r=records.find(item=>item.key===recall),f=r.facts[d.question];
     readPassage(chapterRef(getBook(r.code),r.ch,f.v),true,null,simplify(f.phrase));
   }else if(el.id==='to-reminder')jump($('.meal-memory'),$('.memory-head h2'));
   else if(el.id==='to-meals'||el.id==='to-board')jump(root,$('.meal-fact[aria-pressed=true]')||boxes[0]);
 };
 root.closest('article').classList.add('meal-live');
 drawPair(false);drawMemory();
 if(!restored&&(hit?.episode===2||(!search&&highlight>=0))){
   root.dataset.jump='memory';
   const mark=hit?.episode===2?Object.keys(hit.facts).find(k=>hit.facts[k].v===ref.a):['five','four'][highlight];
   if(mark)$('[data-question="'+mark+'"]').classList.add('reading-now');
 }
 else if(pinpoint)root.dataset.jump='proof';
 highlight=-1;
}
