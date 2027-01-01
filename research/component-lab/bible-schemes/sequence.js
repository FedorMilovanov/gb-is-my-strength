function locateVerse(spans,pos){
 const {id,book,start}=spans.find(s=>s.end>=pos);
 let ch=1,v=pos-start+1;
 while(v>book.chapters[ch-1]){
   v-=book.chapters[ch-1];
   ch++;
 }
 return {id,book,ch,v};
}
// An ordinal position in the GB edition. Book boundaries are proportional to verse counts.
function sequence(){
 const field=$('#sequence');
 let total=0;
 const spans=books.map((book,id)=>{
   const start=total+1;
   total+=sum(book.chapters);
   return {id,book,start,end:total};
 });
 const split=spans[39].start,middle=(total+1)/2;
 const angle=v=>-135+270*v/total;
 const point=(v,r)=>{
   const a=angle(v)*Math.PI/180;
   return [200+Math.sin(a)*r,178-Math.cos(a)*r];
 };
 const arc=(a,b,r,width,color)=>{
   const [x,y]=point(a,r),[u,v]=point(b,r);
   return '<path d="M'+x+' '+y+' A'+r+' '+r+' 0 '+(angle(b)-angle(a)>180?1:0)+' 1 '+u+' '+v+'" stroke="'+color+'" stroke-width="'+width+'" fill="none"/>';
 };
 const tick=(v,r,length,c,width)=>{
   const [x,y]=point(v,r),[u,w]=point(v,r+length);
   return '<path d="M'+x+' '+y+' L'+u+' '+w+'" stroke="'+c+'" stroke-width="'+width+'"/>';
 };
 const gold='#e8c187',jade='#79c8bb',pale='#fff5dd';
 const scale=arc(0,total,155,1,gold)+arc(0,total,129,.7,'#ad9870')+
   arc(0,split-1,143,12,gold)+arc(split-1,total,143,12,jade)+
   spans.map(s=>tick(s.start-1,136,14,'#102b38',.85)).join('')+
   Array.from({length:91},(_,i)=>tick(i*total/90,158,i%5?3:8,gold,i%5?.7:1.5)).join('');
 const shortcuts=[[1,'Начало'],[middle,'Середина'],[split,'Начало НЗ'],[total,'Конец']];
 field.innerHTML='<div class="dial"><svg viewBox="0 0 400 316" aria-hidden="true">'+scale+
   '<g id="needle"><path d="M200 37l-7 -16h14z" fill="'+pale+'" stroke="#123240"/><path d="M200 47v18" stroke="'+pale+'" stroke-width="1.5"/><path d="M200 64l4 5 -4 5 -4 -5z" fill="'+gold+'"/></g>'+
   '<g text-anchor="middle" fill="'+pale+'"><text x="200" y="115" class="cap" font-size="12" fill="'+gold+'">СТИХ ПО СЧЁТУ</text>'+
   '<text id="ord" x="200" y="178" class="figure" font-size="68"></text><path d="M122 197H185M215 197H278M194 197l6 -4 6 4 -6 4Z" stroke="'+gold+'" fill="'+gold+'"/>'+
   '<text id="locator" class="face" x="200" y="236" font-size="22"></text><text x="77" y="304" font-size="14">1</text><text x="323" y="304" font-size="14">'+fmt(total)+'</text></g></svg>'+
   '<div class="legend"><span>Ветхий Завет · '+fmt(split-1)+'</span><span>Новый Завет · '+fmt(total-split+1)+'</span></div></div>'+
   '<div class="ordinal-copy"><div class="kicker">Синодальный перевод · RUSSYN</div><h2>Где середина Библии?</h2>'+
   '<p>Если считать по стихам от Бытия до Откровения, ровно посередине окажется Пс 100:6. Проверьте любую позицию. На дуге каждый отрезок соответствует одной книге.</p>'+
   '<div class="ordinal-tools"><label for="number">Стих по счёту</label><input id="number" inputmode="numeric" type="number" min="1" max="'+total+'" required><button class="btn" id="jump">Найти</button></div>'+
   '<input class="scrub" type="range" min="1" max="'+total+'" aria-label="Стих по счёту" id="position">'+
   '<div class="shortcuts">'+shortcuts.map(([n,s])=>'<button data-ordinal="'+n+'">'+s+'</button>').join('')+'</div>'+
   '<div class="location" role="status"></div><div class="ordinal-links"><a id="ord-chart" class="textlink">К диаграмме →</a><button id="ord-text" class="textlink">Читать в контексте</button></div></div>';
 const number=$('#number'),slider=$('#position');
 function update(pos,save=true){
   const {id,book,ch,v}=locateVerse(spans,pos);
   const place=(book.code==='PSA'?'Псалом':book.name)+' '+ch+':'+v;
   $('#needle').setAttribute('transform','rotate('+angle(pos-.5)+' 200 178)');
   $('#ord').textContent=fmt(pos);
   const name=$('#locator');
   name.textContent=place;
   name.setAttribute('font-size',place.length>17?16:place.length>13?18:22);
   number.value=slider.value=pos;
   slider.setAttribute('aria-valuetext',pos+', '+place);
   field.querySelectorAll('[data-ordinal]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.ordinal===pos)));
   $('.location').textContent=place+' · До него — '+fmt(pos-1)+', после — '+fmt(total-pos)+'.';
   $('#ord-chart').href=anchor('books',{a:book.code+'.'+ch,b:book.code==='PSA'&&ch===118?'PSA.116':'PSA.118'});
   const available=readings[book.code+'.'+ch+'.'+v];
   $('#ord-text').hidden=!available;
   $('#ord-text').onclick=()=>readPassage([id+1,ch,available[0]],true);
   if(save)history.replaceState(null,'',anchor('home',{n:pos}));
 }
 slider.oninput=()=>update(+slider.value);
 $('#jump').onclick=()=>{if(number.reportValidity())update(+number.value)};
 number.onkeydown=ev=>{if(ev.key==='Enter')$('#jump').click()};
 field.querySelector('.shortcuts').onclick=ev=>{
   const b=ev.target.closest('button');
   if(b)update(+b.dataset.ordinal);
 };
 update(inRange(params().get('n'),1,total,middle),false);
}
