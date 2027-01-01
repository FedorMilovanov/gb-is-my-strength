// Every glyph is permanent. Only the arrangement and the selected prefix change.
function netStudy(){
 return '<section class="net-study"><div class="net-sheet"><div class="net-options" role="group" aria-label="Как разложить улов">'+
 '<button data-pack="rows" aria-pressed="true">Рядами</button><button data-pack="triangle" aria-pressed="false">Треугольником</button></div>'+
 '<svg role="img" aria-labelledby="fish-title" viewBox="0 0 510 289"><title id="fish-title">153 рыбы</title><defs><g id="fish-shape">'+
 '<path d="M-12 -5 Q-11 0-12 5 L-6 2 Q4 8 12 0 Q4-8-6-2Z" fill="currentColor"/>'+
 '<path d="M0-3 Q5 0 0 3 M-7 0H-1" fill="none" stroke="var(--surface)" opacity=".6" stroke-width=".9"/><circle cx="7" cy="-.5" r="1.1" fill="var(--surface)"/></g></defs>'+
 Array.from({length:153},(_,i)=>'<use href="#fish-shape" data-fish="'+(i+1)+'"/>').join('')+'</svg>'+
 '<label for="fish-rows">Сколько рядов показать</label><input id="fish-rows" type="range" min="1" max="9" value="9">'+
 '<output for="fish-rows" id="fish-result"></output></div>'+
 '<div class="net-explain"><div class="kicker">Наблюдение и толкование</div><h3>Почему именно 153?</h3>'+
 '<p>Иоанн называет число больших рыб и тут же говорит, что сеть выдержала. Жан Кальвин обращает внимание на обилие улова и сохранность сети. Искать в числе скрытый смысл он считает излишним.</p>'+
 studyUrl('https://ccel.org/ccel/calvin/calcom35.xi.i.html','Кальвин об Ин 21:11')+
 '<p>А если выложить рыб треугольником? В первом ряду одна, в следующем две, в последнем семнадцать. Августин видел в семнадцати сумму десяти и семи и связывал их с законом и Святым Духом.</p>'+
 studyUrl('https://www.newadvent.org/fathers/1701122.htm','Августин, беседа 122, § 8')+
 '<p class="net-lesson">Переставьте рыб. Количество останется тем же. Обе раскладки сходятся, но ни одну из них Иоанн не указывает. Что сам евангелист подчёркивает в конце стиха?</p>'+templeRef('Ин 21:11','Перечитать стих')+'</div></section>';
}
function netConnect(host){
 const fish=host.querySelectorAll('[data-fish]'),buttons=host.querySelectorAll('[data-pack]'),slider=$('#fish-rows');
 let triangle=false;
 function arrange(){
   const n=+slider.value,m=+slider.max;
   let id=0;
   for(let j=1;j<=m;j++){
     const count=triangle?j:17;
     for(let k=0;k<count;k++){
       const el=fish[id++];
       el.style.transform='translate('+(255+(k-(count-1)/2)*29)+'px,'+(144.5+(j-(m+1)/2)*(triangle?16:30))+'px)';
       el.style.color=['var(--blue)','var(--green)','var(--gold)'][(j-1)%3];
       el.style.opacity=j<=n?'1':'.1';
     }
   }
   const total=triangle?n*(n+1)/2:n*17;
   const formula=triangle?n===1?'1':n<5?Array.from({length:n},(_,i)=>i+1).join(' + '):'1 + 2 + … + '+n:n+' × 17';
   const label=formula+' = '+total+' '+word(total,'рыба','рыбы','рыб');
   $('#fish-result').textContent=label;
   $('#fish-title').textContent=(triangle?'Треугольник. ':'Прямоугольник. ')+'Выделено '+total+' из 153 рыб.';
   slider.setAttribute('aria-valuetext',n+' '+word(n,'ряд','ряда','рядов')+' из '+m);
 }
 buttons.forEach(btn=>btn.onclick=()=>{
   if(btn.getAttribute('aria-pressed')==='true')return;
   const total=triangle?+slider.value*(+slider.value+1)/2:+slider.value*17;
   triangle=btn.dataset.pack==='triangle';
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
   slider.max=triangle?17:9;
   slider.value=slider.max;
   arrange();
   if(total!==153)$('#fish-result').textContent+=' · весь улов';
 });
 slider.oninput=arrange;
 arrange();
}
const scenePassages={
 catch:['Лк 5:1–11','Ин 21:1–14'],waves:['Мк 4:35–41','Мк 6:45–52'],jars:['Ин 2:1–5','Ин 2:6–11'],
 fire:['Ин 18:15–27','Ин 21:9–17'],temple:['Ин 2:13–22','Мк 11:11–19'],
 house:['Мф 7:24–27','Лк 6:46–49'],bread:['Мк 6:35–44','Мк 8:1–9'],
 shade:['Ион 4:5–8','Ион 4:9–11'],lamp:['Пс 118:105–108','Пс 118:109–112']
};
function readScenes(key){
 const ranges=scenePassages[key].map(addr=>{
   const {book,ch}=parseReference(addr);
   return [books.indexOf(book)+1,ch,addr];
 });
 readTogether(ranges.map(([id,no])=>({book:books[id-1],no})),false,ranges);
}
