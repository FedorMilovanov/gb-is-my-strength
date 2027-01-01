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
function weaveDesk(work,q){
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
     body+='<span class="thread-verse'+(spot===id?' chosen':'')+'" data-key="'+id+'"><button class="thread-num" data-book-open="'+book.short+' '+c+':'+v+'" aria-label="Открыть '+book.short+' '+c+':'+v+'">'+v+'</button> '+e(lines[v-1])+'</span> ';
   }
   return '<section class="thread-run" style="--hue:var(--'+synTones[i]+')"><div class="thread-sign">'+weaveTag(i)+deskRef(r,r[2]+' ↗')+'</div><p>'+body+'</p></section>';
 }
 function entry(row,k){
   const list=all?row.all:row.selected;
   const why=row.why||'Здесь дан один непрерывный отрывок. Его положение внутри книги можно проверить по адресу над текстом.';
   const compare=weaveStudies[k]?'#synopsis?mode=dates&case='+weaveStudies[k]:[45,51].includes(k)?'#synopsis?mode=mount':null;
   const notes=compare?'<a class="textlink" href="'+e(compare)+'">Разбор и источники →</a>':'';
   const cross={16:'bread',14:'voice',195:'garments',198:'cry',45:'poor',51:'poor',1:'begin',8:'sign'}[k];
   const imageKey={22:'temple',150:'temple',75:'bread',209:'fire',51:'house'}[k];
   const columns=row.all.map((s,i)=>'<span style="--hue:var(--'+synTones[s[0]]+')">'+deskRef(weaveRef(s))+'</span>').join('');
   return '<article class="woven" id="unit-'+k+'"><div class="kicker">'+e(parts[row.part].name)+' · '+k+' / '+rows.length+'</div>'+
    '<h2>'+e(row.title)+'</h2>'+weaveBar(list)+
    '<aside class="thread-why"><strong>'+(row.all.length>1?'Как соединены тексты':'Место в рассказе')+'</strong><p>'+e(why)+'</p><div>'+columns+'</div>'+notes+(imageKey?' <a class="textlink" href="'+memoryLink(imageKey)+'">Запомнить по образу →</a>':'')+
    (cross?'<a class="textlink" href="#texts?case='+cross+'">Сверить перевод →</a>':'')+'</aside>'+
    list.map(rangeText).join('')+
    (row.all.length>1?'<button class="textlink thread-both" data-flip="'+k+'">'+(all?'Вернуться к своду':'Все отрывки этой темы · '+row.all.length)+'</button>':'')+
    '<div class="thread-end">'+(k>1?'<button data-unit="'+(k-1)+'">← Назад</button>':'<span></span>')+
    (k<rows.length?'<button data-unit="'+(k+1)+'">'+e(rows[k].title)+' →</button>':'<button data-unit="1">К началу ↑</button>')+'</div></article>';
 }
 function find(search){
   const val=search.trim(),ref=parseReference(val);
   if(ref?.book){
     const idx=books.indexOf(ref.book)-39;
     if(idx<0||idx>3)return [];
     const key=[idx,ref.ch,ref.a||1].join('.');
     if(ref.a)return [{k:weavePlace(idx,ref.ch,ref.a),key}];
     return rows.flatMap((r,i)=>{
       const s=r.all.find(t=>t[0]===idx&&t[1]===ref.ch);
       return s?[{k:i+1,key:[idx,ref.ch,s[2]].join('.')}]:[];
     });
   }
   if(ref?.error)return [];
   const term=simplify(val);
   return rows.flatMap((r,i)=>!val||simplify(r.title).includes(term)||String(i+1)===val?[{k:i+1}]:[]);
 }
 function draw(save){
   const part=rows[n-1].part,begin=parts[part].start,end=parts[part+1]?.start||rows.length;
   if(save)deskState('synopsis',{mode:'full',unit:n,all:all?'1':'',spot,section:long?'1':''});
   const list=long?rows.slice(begin,end):[rows[n-1]];
   work.innerHTML='<div class="thread-switch noprint">'+modeButton('Свод · '+fmt(short),'short',!all)+modeButton('Все стихи · '+fmt(count),'all',all)+
    '<label><input id="thread-long" type="checkbox" '+(long?'checked':'')+'> Читать раздел целиком</label></div>'+
    '<p class="thread-hint">'+(all?'Каждый стих закреплён за одной темой. Параллельные рассказы приведены целиком, поэтому одно событие может встретиться несколько раз.':'Чтение составлено из целых стихов. Для повторяющихся эпизодов выбран ведущий рассказ. Дополнения выделены цветом и подписаны. Отдельные повторы и различия сохранены.')+'</p>'+
    '<div class="thread-grid"><div class="thread-index noprint"><label for="thread-filter">Найти тему или стих</label>'+
    '<input type="search" id="thread-filter" maxlength="90" placeholder="Например, Ин 2:15" autocomplete="off">'+
    '<select aria-label="Раздел" id="thread-part">'+parts.map((p,j)=>'<option value="'+p.start+'" '+(j===part?'selected':'')+'>'+pad(j+1)+' · '+e(p.name)+'</option>').join('')+'</select>'+
    '<details id="thread-details" '+(matchMedia('(min-width:880px)').matches?'open':'')+'><summary>Темы раздела · '+(end-begin)+'</summary><div id="thread-list"></div></details>'+
    '<div class="thread-counts">'+byBook.map((x,i)=>'<div>'+weaveTag(i)+'<b>'+fmt(x)+'</b></div>').join('')+'</div></div>'+
    '<div class="thread-copy">'+list.map((r,j)=>entry(r,long?begin+j+1:n)).join('')+'</div></div>';
   const filter=$('#thread-filter'),box=$('#thread-list'),details=$('#thread-details');
   let hits;
   function refresh(){
     hits=filter.value.trim()?find(filter.value):rows.slice(begin,end).map((_,j)=>({k:begin+j+1}));
     const current=filter.value.trim();
     details.querySelector('summary').textContent=(current?'Результаты':'Темы раздела')+' · '+hits.length;
     box.innerHTML=hits.length?hits.map(({k,key})=>'<button data-unit="'+k+'" '+(key?'data-spot-key="'+key+'"':'')+(n===k?' aria-current="true"':'')+'><small>'+k+'</small><span>'+e(rows[k-1].title)+weaveBar(rows[k-1].all)+'</span></button>').join(''):'<p>Проверьте название или укажите стих одного из четырёх Евангелий.</p>';
     const cur=box.querySelector('[aria-current]');
     box.scrollTop=cur&&!current?Math.max(0,cur.offsetTop-78):0;
   }
   refresh();
   filter.oninput=()=>{details.open=true;refresh()};
   filter.onkeydown=ev=>{if(ev.key==='Enter'&&hits.length){ev.preventDefault();box.querySelector('button').click()}};
   $('#thread-part').onchange=ev=>go(+ev.target.value+1);
   $('#thread-long').onchange=ev=>{long=ev.target.checked;go(n,spot)};
   if(save){
     const section=$('#unit-'+n);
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
   if(b.dataset.unit)go(+b.dataset.unit,b.dataset.spotKey);
   if(b.dataset.flip){all=!all;go(+b.dataset.flip)}
   if(b.dataset.issue){all=b.dataset.issue==='all';go(n)}
 };
 draw(false);
}
