// Every token in the reader comes from a validated RUSSYN verse, never from a synopsis.
function weaveRef([i,c,a,b]){
 const book=books[39+i];
 return [40+i,c,book.short+' '+c+':'+a+(b>a?'–'+b:'')];
}
function weaveHref(n,all=false,spot=''){
 return anchor('synopsis',{mode:'full',unit:n,all:all?'1':'',spot});
}
function weavePlace(i,c,v){
 return source.weave.rows.findIndex(r=>r.all.some(([b,ch,a,z])=>b===i&&ch===c&&v>=a&&v<=z))+1;
}
function weaveTag(i){
 return '<span class="thread-label" style="--hue:var(--'+synTones[i]+')">'+e(books[39+i].name)+'</span>';
}
function weaveBar(list){
 const total=list.reduce((n,[,,a,b])=>n+b-a+1,0);
 return '<div class="stitch" aria-hidden="true">'+list.map(([i,,a,b])=>'<i style="background:var(--'+synTones[i]+');width:'+((b-a+1)*100/total)+'%"></i>').join('')+'</div>';
}
const weaveStudies={9:'birth',14:'start',15:'start',22:'temple',39:'feasts',75:'feasts',100:'feasts',122:'feasts',143:'jericho',147:'days',148:'days',149:'tree',150:'temple',151:'tree',171:'meal',172:'meal',173:'meal',174:'meal',175:'meal',190:'meal',193:'clock',195:'clock',198:'year',203:'dawn',204:'dawn',207:'dawn'};
// Mark the editor's selection on the original sequence. No parallel is classified as redundant.
function weaveMap(row){
 const groups=[],runs=[];
 let total=0,included=0;
 for(const [i,c,a,b] of row.all){
   const parts=[];
   for(let v=a;v<=b;v++){
     const inText=row.selected.some(([j,h,l,r])=>i===j&&c===h&&l<=v&&v<=r);
     total++;if(inText)included++;
     if(!parts.length||parts.at(-1).inText!==inText)parts.push({inText,span:[i,c,v,v]});
     else parts.at(-1).span[3]=v;
   }
   groups.push({i,c,a,b,parts});
   runs.push(...parts);
 }
 if(total===included)return '';
 const stripe=({i,c,a,b,parts})=>'<div class="weave-track" style="--hue:var(--'+synTones[i]+')">'+
 '<b>'+e(weaveRef([i,c,a,b])[2])+'</b><div aria-hidden="true">'+parts.map(({inText,span:[,,l,r]})=>'<span style="flex:'+ (r-l+1)+'" class="'+(inText?'in-copy':'in-parallel')+'"></span>').join('')+'</div></div>';
 const links=primary=>'<div class="weave-sources"><b>'+(primary?'В своде':'Только в полном чтении')+'</b>'+
 runs.filter(r=>r.inText===primary).map(({span})=>'<span style="--hue:var(--'+synTones[span[0]]+')">'+deskRef(weaveRef(span))+'</span>').join('')+'</div>';
 return '<details class="weave-map noprint"><summary>Какие стихи вошли в свод? <small>'+included+' из '+total+'</small></summary>'+
 '<p>Каждая полоса показывает один отрывок целиком. Цветом отмечено то, что вошло в свод. Штриховка показывает, что можно дочитать в параллельном рассказе.</p>'+
 groups.map(stripe).join('')+'<p>Нажмите на ссылку, чтобы прочитать отрывок в главе.</p>'+links(true)+links(false)+'</details>';
}
let weaveWords;
function weaveSearch(rows,val){
 const ref=parseReference(val),term=simplify(val);
 if(!term)return [];
 if(ref?.book){
   const idx=books.indexOf(ref.book)-39;
   if(idx<0||idx>3)return [];
   if(ref.a)return [{k:weavePlace(idx,ref.ch,ref.a),key:[idx,ref.ch,ref.a].join('.'),label:ref.book.short+' '+ref.ch+':'+ref.a}];
   return rows.flatMap((r,i)=>{
     const s=r.all.find(t=>t[0]===idx&&t[1]===ref.ch);
     return s?[{k:i+1,key:[idx,ref.ch,s[2]].join('.'),label:weaveRef(s)[2]}]:[];
   });
 }
 const titles=rows.flatMap((r,i)=>simplify(r.title).includes(term)||String(i+1)===val?[{k:i+1}]:[]);
 if(!weaveWords){
   weaveWords=[];
   rows.forEach((r,j)=>{
     for(const [i,c,a,b] of r.all){
       const lines=chapterText(books[39+i],c);
       for(let v=a;v<=b;v++){
         const line=lines[v-1];
         weaveWords.push({k:j+1,key:[i,c,v].join('.'),label:books[39+i].short+' '+c+':'+v,line,words:' '+simplify(line)+' '});
       }
     }
   });
 }
 const needle=' '+term+' ';
 return titles.concat(weaveWords.filter(hit=>hit.words.includes(needle)));
}
function weaveSnippet(line,term){
 const html=highlightWords(line,term),pos=html.indexOf('<mark>'),end=html.lastIndexOf('</mark>')+7;
 if(pos<0)return '';
 const left=html.slice(0,pos),right=html.slice(end);
 return '<span class="weave-excerpt">'+(left.length>35?'…'+left.slice(-35).replace(/^\S+\s/,''):left)+html.slice(pos,end)+(right.length>44?right.slice(0,44).replace(/\s\S*$/,'')+'…':right)+'</span>';
}
// One explicit bookmark. No search string, text fragment or arbitrary URL is stored.
let weaveMark=null,markLocal=true;
const weaveStorage='gb.weave.mark.1';
function readWeaveMark(){
 if(markLocal){
   try{
     const raw=JSON.parse(localStorage.getItem(weaveStorage));
     weaveMark=null;
     if(Number.isInteger(raw?.unit)&&raw.unit>=1&&raw.unit<=source.weave.rows.length){
       const spot=typeof raw.spot==='string'&&/^[0-3]\.\d{1,2}\.\d{1,2}$/.test(raw.spot)&&weavePlace(...raw.spot.split('.').map(Number))===raw.unit?raw.spot:'';
       weaveMark={unit:raw.unit,all:raw.all===true,spot};
     }
   }catch{markLocal=false}
 }
 return weaveMark;
}
function toggleWeaveMark(unit,all,spot){
 weaveMark=readWeaveMark()?.unit===unit?null:{unit,all,spot};
 if(markLocal)try{
   if(weaveMark)localStorage.setItem(weaveStorage,JSON.stringify(weaveMark));
   else localStorage.removeItem(weaveStorage);
 }catch{markLocal=false}
}
function markLabel(k){
 return weaveMark?.unit===k?'Снять закладку':weaveMark?'Перенести закладку':'Поставить закладку';
}
function weaveDesk(work,q){
 readWeaveMark();
 const {parts,rows,count,short,byBook}=source.weave;
 let n=inRange(q.get('unit'),1,rows.length,1),all=q.get('all')==='1',long=q.get('section')==='1';
 const targetVerse=/^[0-3]\.\d{1,2}\.\d{1,2}$/.test(q.get('spot'))?q.get('spot'):'';
 let spot=targetVerse&&weavePlace(...targetVerse.split('.').map(Number))===n?targetVerse:'';
 if(spot)all=true;
 const modeButton=(text,name,on)=>'<button data-issue="'+name+'" aria-pressed="'+on+'">'+text+'</button>';
 function rangeText(span){
   const [i,c,a,b]=span,book=books[39+i],lines=chapterText(book,c),r=weaveRef(span);
   let body='';
   for(let v=a;v<=b;v++){
     const id=[i,c,v].join('.');
     const phrase=spot===id&&term&&!parseReference(term)?.book?simplify(term):'';
     body+='<span class="thread-verse'+(spot===id?' chosen':'')+'" data-key="'+id+'"><button class="thread-num" data-book-open="'+book.short+' '+c+':'+v+'" aria-label="Открыть '+book.short+' '+c+':'+v+'">'+v+'</button> '+highlightWords(lines[v-1],phrase)+'</span> ';
     if(spot===id&&term)body+='<button id="weave-return" class="textlink noprint">← К результатам поиска</button> ';
   }
   return '<section class="thread-run" style="--hue:var(--'+synTones[i]+')"><div class="thread-sign">'+weaveTag(i)+deskRef(r,r[2]+' ↗')+'</div><p>'+body+'</p></section>';
 }
 function entry(row,k){
   const list=all?row.all:row.selected;
   const why=row.why||'Здесь дан один непрерывный отрывок. Его положение внутри книги можно проверить по адресу над текстом.';
   const compare=weaveStudies[k]?'#synopsis?mode=dates&case='+weaveStudies[k]:[45,51].includes(k)?'#synopsis?mode=mount':null;
   const notes=compare?'<a class="textlink" href="'+e(compare)+'">Разбор и источники →</a>':'';
   const cross={21:'vessels',34:'nets',67:'wind',76:'wind',209:'nets',16:'bread',14:'voice',195:'garments',198:'cry',45:'poor',51:'poor',1:'begin',8:'sign'}[k];
   const imageKey={21:'jars',34:'catch',67:'waves',76:'waves',22:'temple',150:'temple',75:'bread',209:'fire',51:'house'}[k];
   const columns=row.all.map((s,i)=>'<span style="--hue:var(--'+synTones[s[0]]+')">'+deskRef(weaveRef(s))+'</span>').join('');
   return '<article class="woven" id="unit-'+k+'"><div class="weave-meta"><div class="kicker">'+e(parts[row.part].name)+' · '+k+' / '+rows.length+'</div>'+
    '<button class="noprint" data-weave-mark="'+k+'">'+markLabel(k)+'</button></div><div class="weave-confirm noprint" role="status"></div>'+
    '<h2>'+e(row.title)+'</h2>'+weaveBar(list)+
    '<aside class="thread-why"><strong>'+(row.all.length>1?'Как соединены тексты':'Место в рассказе')+'</strong><p>'+e(why)+'</p><div>'+columns+'</div>'+notes+(imageKey?' <a class="textlink" href="'+memoryLink(imageKey,k===76?1:0)+'">Запомнить по образу →</a>':'')+
    (k===209?'<a class="textlink" href="'+memoryLink('catch',1)+'">Почему 153 рыбы? →</a>':'')+
    (cross?'<a class="textlink" href="#texts?case='+cross+'">Сверить перевод →</a>':'')+'</aside>'+
    weaveMap(row)+
    list.map(rangeText).join('')+
    (row.all.length>1?'<button class="textlink thread-both" data-flip="'+k+'">'+(all?'Вернуться к своду':'Все отрывки этой темы · '+row.all.length)+'</button>':'')+
    '<div class="thread-end">'+(k>1?'<button data-unit="'+(k-1)+'">← Назад</button>':'<span></span>')+
    (k<rows.length?'<button data-unit="'+(k+1)+'">'+e(rows[k].title)+' →</button>':'<button data-unit="1">К началу ↑</button>')+'</div></article>';
 }
 let term='';
 function draw(save){
   const part=rows[n-1].part,begin=parts[part].start,end=parts[part+1]?.start||rows.length;
   if(save)deskState('synopsis',{mode:'full',unit:n,all:all?'1':'',spot,section:long?'1':''});
   const list=long?rows.slice(begin,end):[rows[n-1]];
   work.innerHTML='<div class="thread-switch noprint">'+modeButton('Свод · '+fmt(short),'short',!all)+modeButton('Все стихи · '+fmt(count),'all',all)+
    '<label><input id="thread-long" type="checkbox" '+(long?'checked':'')+'> Читать раздел целиком</label></div>'+
    '<p class="thread-hint">'+(all?'Каждый стих закреплён за одной темой. Параллельные рассказы приведены целиком, поэтому одно событие может встретиться несколько раз.':'Чтение составлено из целых стихов. Для повторяющихся эпизодов выбран ведущий рассказ. Дополнения выделены цветом и подписаны. Отдельные повторы и различия сохранены.')+'</p>'+
    '<div class="thread-grid"><div class="thread-index noprint"><label for="thread-filter">Найти тему, стих или фразу</label>'+
    '<input type="search" id="thread-filter" maxlength="90" placeholder="Ин 2:15 или слова стиха" autocomplete="off">'+
    '<select aria-label="Раздел" id="thread-part">'+parts.map((p,j)=>'<option value="'+p.start+'" '+(j===part?'selected':'')+'>'+pad(j+1)+' · '+e(p.name)+'</option>').join('')+'</select>'+
    '<details id="thread-details" '+(matchMedia('(min-width:880px)').matches?'open':'')+'><summary>Темы раздела · '+(end-begin)+'</summary><div id="thread-list"></div></details>'+
    '<div class="thread-counts">'+byBook.map((x,i)=>'<div>'+weaveTag(i)+'<b>'+fmt(x)+'</b></div>').join('')+'</div></div>'+
    '<div class="thread-copy">'+(term&&!spot?'<button class="textlink noprint" id="weave-return">← К результатам поиска</button>':'')+list.map((r,j)=>entry(r,long?begin+j+1:n)).join('')+'</div></div>';
   const filter=$('#thread-filter'),box=$('#thread-list'),details=$('#thread-details');
   let hits,limit;
   filter.value=term;
   function refresh(reset=true,restore=false){
     if(reset){
       const current=filter.value.trim();
       term=current;
       hits=current?weaveSearch(rows,current):rows.slice(begin,end).map((_,j)=>({k:begin+j+1}));
       const here=restore&&spot?hits.findIndex(h=>h.key===spot):-1;
       limit=current?Math.max(20,20*Math.ceil((here+1)/20)):hits.length;
       details.querySelector('summary').textContent=(current?'Результаты':'Темы раздела')+' · '+hits.length;
     }
     const offset=box.scrollTop;
     box.innerHTML=hits.length?hits.slice(0,limit).map(({k,key,label,line})=>{
       const selected=key?spot===key:n===k&&(!spot||!term);
       return '<button data-unit="'+k+'" '+(key?'data-spot-key="'+key+'"':'')+(selected?' aria-current="true"':'')+'><small>'+k+'</small><span>'+
         (label?'<b>'+e(label)+'</b> · ':'')+e(rows[k-1].title)+(line?weaveSnippet(line,simplify(term)):weaveBar(rows[k-1].all))+'</span></button>';
     }).join(''):'<p>Проверьте адрес или введите слова одного стиха в том же порядке и форме, что в Синодальном переводе.</p>';
     if(limit<hits.length){
       box.insertAdjacentHTML('beforeend','<button id="weave-more">Показать ещё '+Math.min(20,hits.length-limit)+' ↓</button>');
       $('#weave-more').onclick=()=>{
         const start=limit;limit+=20;refresh(false);
         const next=box.children[start];
         next.focus({preventScroll:true});box.scrollTop=next.offsetTop;
       };
     }
     const cur=box.querySelector('[aria-current]');
     box.scrollTop=reset?(cur&&(!term||restore)?Math.max(0,cur.offsetTop-78):0):offset;
   }
   refresh(true,true);
   filter.oninput=()=>{
     details.open=true;refresh();
     if($('.verse-stepper'))$('.verse-stepper').remove();
     if($('#weave-return'))$('#weave-return').hidden=!term;
   };
   filter.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing&&hits.length){ev.preventDefault();box.querySelector('button').click()}};
   $('#thread-part').onchange=ev=>{term='';go(+ev.target.value+1)};
   const returnTo=$('#weave-return');
   if(returnTo&&spot){
     const matches=hits.filter(hit=>hit.key);
     const at=matches.findIndex(hit=>hit.key===spot);
     if(at>=0&&matches.length>1){
       returnTo.insertAdjacentHTML('beforebegin','<span class="verse-stepper noprint" role="group" aria-label="Найденные стихи">'+
         '<button data-match="-1" aria-label="Предыдущий стих в результатах" '+(at===0?'disabled':'')+'>←</button>'+
         '<span aria-live="polite">'+e(matches[at].label)+' · '+(at+1)+' из '+fmt(matches.length)+'</span>'+
         '<button data-match="1" aria-label="Следующий стих в результатах" '+(at===matches.length-1?'disabled':'')+'>→</button></span>');
       for(const btn of work.querySelectorAll('[data-match]'))btn.onclick=()=>{
         const hit=matches[at+Number(btn.dataset.match)];
         if(!hit)return;
         go(hit.k,hit.key);
         const same=work.querySelector('[data-match="'+btn.dataset.match+'"]');
         (same?.disabled?work.querySelector('[data-match]:enabled'):same)?.focus({preventScroll:true});
       };
     }
   }
   if(returnTo)returnTo.onclick=()=>{
     details.open=true;filter.focus({preventScroll:true});
     filter.scrollIntoView({block:'start'});
     const current=box.querySelector('[aria-current]');
     if(current)box.scrollTop=Math.max(0,current.offsetTop-50);
   };
   $('#thread-long').onchange=ev=>{long=ev.target.checked;go(n,spot)};
   if(save){
     const section=$('#unit-'+n);
     if(term&&matchMedia('(max-width:879px)').matches)details.open=false;
     section.setAttribute('tabindex','-1');section.focus({preventScroll:true});
     const el=$('.thread-verse.chosen')||(long||matchMedia('(max-width:879px)').matches?section:work);
     el.scrollIntoView({block:spot?'center':'start'});
     history.replaceState({...history.state,y:scrollY},'');
   }
 }
 function go(k,key=''){
   n=k;spot=key;if(spot)all=true;
   draw(true);
 }
 work.onclick=ev=>{
   const b=ev.target.closest('button');
   if(!b)return;
   if(b.dataset.weaveMark){
     const k=+b.dataset.weaveMark;
     toggleWeaveMark(k,all,k===n?spot:'');
     for(const btn of work.querySelectorAll('[data-weave-mark]')){
       btn.textContent=markLabel(+btn.dataset.weaveMark);
       btn.closest('.woven').querySelector('.weave-confirm').textContent='';
     }
     b.closest('.woven').querySelector('.weave-confirm').textContent=weaveMark?
       'Ссылка «Продолжить чтение» доступна в обзоре'+(markLocal?' в этом браузере.':' до закрытия или обновления вкладки.'):'Закладка снята.';
   }
   if(b.dataset.unit){
     if(!b.closest('#thread-list'))term='';
     go(+b.dataset.unit,b.dataset.spotKey);
   }
   if(b.dataset.flip){all=!all;go(+b.dataset.flip)}
   if(b.dataset.issue){all=b.dataset.issue==='all';go(n)}
 };
 draw(false);
}
