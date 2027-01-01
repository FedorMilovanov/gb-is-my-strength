// One chapter is one observation. The final row covers every length above 80.
// Mode and percentages are computed on the embedded edition, never rounded buckets.
function lengthIndex(volumes){
 const items=volumes.flatMap((book,i)=>book.chapters.map((n,k)=>({
   book,no:k+1,n,side:i<39?0:1,id:book.code+'.'+(k+1)
 })));
 const totals=[0,1].map(side=>items.filter(x=>x.side===side).length);
 const rows=Array.from({length:9},(_,i)=>({
   label:i===8?'81+':(i*10+1)+'–'+(i*10+10),sides:[0,0],sizes:[],total:0
 }));
 const groups=new Map();
 for(const x of items){
   const row=rows[Math.min(8,Math.floor((x.n-1)/10))];
   row.sides[x.side]++;row.total++;
   if(!groups.has(x.n))groups.set(x.n,{n:x.n,row,entries:[]});
   groups.get(x.n).entries.push(x);
 }
 const sizes=[...groups.values()].sort((a,b)=>a.n-b.n);
 for(const size of sizes)size.row.sizes.push(size);
 const most=list=>list.reduce((best,next)=>next.entries.length>best.entries.length?next:best);
 return {items,totals,rows,sizes,groups,most};
}
let lengthsData;
function lengthSelection(q){
 const index=lengthsData??=lengthIndex(books);
 const size=index.groups.get(+q.get('size'))||index.most(index.sizes);
 const pin=index.items.find(x=>x.id===q.get('pin'));
 const where=inRange(q.get('part'),0,2);
 const part=where&&size.entries.some(x=>x.side===where-1)?where:0;
 const subset=part?size.entries.filter(x=>x.side===part-1):size.entries;
 const page=inRange(q.get('leaf'),1,Math.ceil(subset.length/5));
 return {size:size.n,part:part||null,leaf:page>1?page:null,pin:pin?.id,share:q.get('share')==='1'?1:null};
}
function lengthStudy(q,comparison){
 const {items,totals,rows,sizes,groups,most}=lengthsData??=lengthIndex(books);
 const initial=lengthSelection(q);
 let current=groups.get(initial.size),share=!!initial.share,part=initial.part||0,page=initial.leaf||1;
 let pin=items.find(x=>x.id===initial.pin);
 const jumpPoints=[['Самая короткая',sizes[0]],['Чаще всего',most(sizes)],['Самая длинная',sizes.at(-1)]];
 const countText=(side,n)=>share?(n/totals[side]*100).toLocaleString('ru-RU',{maximumFractionDigits:1})+' %':fmt(n);
 const value=(side,n)=>share?n/totals[side]:n;
 const short=x=>x.book.short+' '+x.no;
 const long=x=>x.book.code==='PSA'?'Псалом '+x.no:x.book.name+' '+x.no;
 const state=()=>({size:current.n,share:share?1:null,part:part||null,leaf:page>1?page:null,pin:pin?.id});
 const link=(x,y)=>anchor('books',{...comparison,...state(),...(x&&y?{a:x.id,b:y.id}:{})});
 const bandRow=(row,i)=>'<button data-band="'+i+'"><span></span><i></i><b>'+row.label+'</b><i></i><span></span></button>';
 const bookIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>';
 main.innerHTML='<section class="study length-study"><div class="intro"><div class="kicker">Синодальный перевод · '+fmt(items.length)+' глав</div>'+
   '<h1>Сколько стихов в главе?</h1><p class="lead">Чаще всего в главе '+verses(most(sizes).n)+'. Таких глав '+most(sizes).entries.length+'.</p></div>'+
   '<div class="row examples"><div class="preset-list">'+jumpPoints.map(([label,g])=>'<button data-jump="'+g.n+'">'+label+' · '+g.n+'</button>').join('')+
   '</div><a id="comparison-link" class="textlink">К сравнению книг →</a></div>'+
   '<div class="length-layout"><section class="length-chart" aria-label="Распределение глав по числу стихов">'+
   '<div class="length-tools"><h2>Два Завета</h2><div class="length-mode" role="group" aria-label="Мера сравнения">'+
   '<button data-share="0">Главы</button><button data-share="1">Доля, %</button></div></div>'+
   '<div class="band-head"><div>Ветхий Завет<small>'+chapters(totals[0])+'</small></div><span>Стихов<br>в главе</span><div>Новый Завет<small>'+chapters(totals[1])+'</small></div></div>'+
   '<div class="length-bands">'+rows.map(bandRow).join('')+'</div><p id="length-key"></p></section>'+
   '<section class="length-detail" aria-label="Главы выбранной длины">'+
   '<div class="length-heading"><h2 tabindex="-1"></h2><span></span></div>'+
   '<p class="size-key">Над столбцами — число глав, под ними — число стихов.</p>'+
   '<div id="size-bars" role="group" aria-label="Число глав для каждой длины"></div>'+
   '<div class="size-controls"><label>Стихов в главе<select id="size-chooser">'+sizes.map(g=>'<option value="'+g.n+'">'+g.n+'</option>').join('')+'</select></label>'+
   '<label>Показать главы<select id="length-part"></select></label></div>'+
   '<div id="length-choice" role="status"></div><div id="length-list"></div>'+
   '<div class="length-proof"></div><div class="length-footer"><button data-leaf="-1" aria-label="Предыдущие главы">←</button><span aria-live="polite"></span><button data-leaf="1" aria-label="Следующие главы">→</button></div>'+
   '<button id="back-bands" class="textlink">К распределению ↑</button></section></div><div class="after-chart"><span>В подсчёт входят нумерованные надписания псалмов.</span><button id="method" class="textlink">Как считали стихи</button></div></section>';
 const chooser=$('#size-chooser'),filter=$('#length-part'),detail=$('.length-detail');
 const bands=[...document.querySelectorAll('[data-band]')];
 const list=$('#length-list'),choice=$('#length-choice');
 const save=()=>{
   replace('books',{...comparison,panel:'lengths',...state()});
   $('#comparison-link').href=link();
 };
 function pyramid(){
   const max=Math.max(...rows.flatMap(row=>row.sides.map((n,i)=>value(i,n))));
   document.querySelectorAll('[data-share]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.share===+share)));
   bands.forEach((b,k)=>{
     const row=rows[k],cells=b.querySelectorAll('span'),tracks=b.querySelectorAll('i');
     row.sides.forEach((n,side)=>{
       cells[side].textContent=countText(side,n);
       tracks[side].style.setProperty('--extent',value(side,n)*100/max+'%');
       tracks[side].classList.toggle('nonzero',n>0);
     });
     b.setAttribute('aria-label',(k===8?'От 81 стиха':row.label+' стихов')+'. Ветхий Завет — '+chapters(row.sides[0])+
       (share?', '+cells[0].textContent:'')+'. Новый Завет — '+chapters(row.sides[1])+(share?', '+cells[1].textContent:''));
   });
   $('#length-key').textContent=share?'Доля от всех глав каждого Завета. Выберите строку, чтобы увидеть главы.':'Длина полосы показывает число глав. Шкала общая. Выберите строку, чтобы увидеть главы.';
 }
 function entries(){
   const all=current.entries;
   const opts=[all,...[0,1].map(i=>all.filter(x=>x.side===i))];
   if(!opts[part].length)part=0;
   filter.innerHTML=['Все главы','Ветхий','Новый'].map((name,i)=>'<option value="'+i+'"'+(!opts[i].length?' disabled':'')+'>'+name+' · '+opts[i].length+'</option>').join('');
   filter.value=part;
   const chosen=opts[part],pages=Math.ceil(chosen.length/5);
   page=Math.max(1,Math.min(pages,page));
   const offset=(page-1)*5;
   const slice=chosen.slice(offset,offset+5);
   choice.innerHTML=pin?'<span>В паре с <b>'+e(short(pin))+'</b> · '+verses(pin.n)+'</span><button id="drop-pin" aria-label="Снять выбор первой главы">×</button>':
    (chosen.length===1?'<span>Для сравнения добавьте главу в пару и выберите другую длину.</span>':'<span>Выберите две главы для сравнения</span>');
   list.innerHTML=slice.map(x=>{
     const title=e(long(x)),same=x===pin;
     const action=pin&&!same?'<a href="'+e(link(pin,x))+'" aria-label="Сравнить '+e(short(pin))+' и '+title+'">Сравнить →</a>':
       '<button data-pin="'+x.id+'" aria-pressed="'+same+'" aria-label="'+(same?'Снять выбор · ':'Выбрать для сравнения · ')+title+'">'+(same?'✓ Выбрана':'+ В пару')+'</button>';
     return '<div class="length-entry"><button data-open-chapter="'+x.id+'" aria-label="Читать · '+title+'">'+bookIcon+title+'</button>'+action+'</div>';
   }).join('');
   const proof=$('.length-proof');
   proof.replaceChildren();
   if(chosen.length<=3){
     const x=chosen[0],last=chapterText(x.book,x.no)[x.n-1];
     proof.innerHTML='<div class="last-label">Последний стих'+(chosen.length>1?' первой главы в списке':'')+'</div>'+
       '<blockquote><button data-ending="'+x.id+'">'+e(short(x))+':'+x.n+'</button> '+e(last)+'</blockquote>';
   }
   $('.length-footer span').textContent=pages===1?chapters(chosen.length):'Главы '+(offset+1)+'–'+(offset+slice.length)+' из '+chosen.length;
   $('[data-leaf="-1"]').disabled=page===1;
   $('[data-leaf="1"]').disabled=page===pages;
   $('.length-footer').classList.toggle('single',pages===1);
 }
 function spectrum(){
   const row=current.row;
   bands.forEach((b,k)=>b.setAttribute('aria-pressed',String(rows[k]===row)));
   document.querySelectorAll('[data-jump]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.jump===current.n)));
   const tail=row===rows.at(-1);
   $('.length-heading h2').textContent=tail?'Больше 80 стихов':row.label+' стихов';
   $('.length-heading span').textContent=chapters(row.total);
   const max=Math.max(...row.sizes.map(g=>g.entries.length));
   const columns=tail?row.sizes.map(g=>g.n):Array.from({length:10},(_,i)=>rows.indexOf(row)*10+i+1);
   const graph=$('#size-bars');
   graph.innerHTML=columns.map(n=>{
     const num=groups.get(n)?.entries.length||0;
     return '<button data-size="'+n+'" aria-label="'+verses(n)+' · '+chapters(num)+'" aria-pressed="'+(current.n===n)+'"'+(num?'':' disabled')+'>'+
       '<span>'+num+'</span><i style="height:'+(num*100/max)+'%"></i><b>'+n+'</b></button>';
   }).join('');
   graph.classList.toggle('tail',tail);
   chooser.value=current.n;
 }
 function show(g,focus){
   current=g;page=1;
   spectrum();entries();save();
   if(focus==='bar')$('[data-size="'+g.n+'"]').focus({preventScroll:true});
   if(focus==='range'&&matchMedia('(max-width:900px)').matches){
     $('.length-heading h2').focus({preventScroll:true});
     detail.scrollIntoView({block:'start'});
   }
 }
 chooser.onchange=()=>show(groups.get(+chooser.value));
 filter.onchange=()=>{part=+filter.value;page=1;entries();save()};
 $('#back-bands').onclick=()=>{
   bands[rows.indexOf(current.row)].focus({preventScroll:true});
   $('.length-chart').scrollIntoView({block:'start'});
 };
 $('#method').onclick=()=>$('#about').click();
 $('.length-study').onkeydown=ev=>{
   if(ev.altKey||ev.ctrlKey||ev.metaKey||ev.shiftKey)return;
   const band=ev.target.closest('[data-band]'),size=ev.target.closest('[data-size]');
   if(!band&&!size)return;
   const controls=band?bands:[...document.querySelectorAll('[data-size]:enabled')];
   const k=controls.indexOf(ev.target.closest('button'));
   const dir=band?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
   const next=ev.key===dir[0]?k-1:ev.key===dir[1]?k+1:ev.key==='Home'?0:ev.key==='End'?controls.length-1:null;
   if(next===null)return;
   ev.preventDefault();
   const target=controls[next];
   if(!target)return;
   if(band)target.focus();else target.click();
 };
 $('.length-study').onclick=ev=>{
   const button=ev.target.closest('button');
   if(!button||button.disabled)return;
   const data=button.dataset;
   if(data.share!=null){share=!!+data.share;pyramid();save()}
   if(data.jump)show(groups.get(+data.jump),'range');
   if(data.band!=null)show(most(rows[+data.band].sizes),'range');
   if(data.size)show(groups.get(+data.size),'bar');
   if(data.openChapter||data.ending){
     const x=items.find(x=>x.id===(data.openChapter||data.ending));
     readPassage(chapterRef(x.book,x.no,data.ending?x.n:''),!!data.ending);
   }
   if(data.pin||button.id==='drop-pin'){
     pin=pin?null:items.find(x=>x.id===data.pin);
     entries();save();
     const next=data.pin?list.querySelector('[data-pin="'+data.pin+'"]'):list.querySelector('[data-pin]');
     next?.focus({preventScroll:true});
   }
   if(data.leaf){
     page+=+data.leaf;entries();save();
     if(button.disabled)$('[data-leaf="'+(-data.leaf)+'"]').focus({preventScroll:true});
   }
 };
 pyramid();spectrum();entries();
 $('#comparison-link').href=link();
}
