// The text and the numbered references come from the same embedded edition.
const letterBook=()=>getBook('REV');
const letterRange=(ch,a,b=a)=>'Откр '+ch+':'+a+(b>a?'–'+b:'');
const addressOf=({ch,first,last})=>letterRange(ch,first,last);
const letterLink=(ch,a,b=a,caption='',css='')=>{
 const text=letterRange(ch,a,b);
 return '<button class="verse-source '+css+'" data-rev="'+ch+'.'+a+'.'+b+'" title="Читать '+text+'">'+(caption?caption+' · ':'')+text+'</button>';
};
function ending({ch,last,promiseStart}){
 const lines=chapterText(letterBook(),ch),final=lines[last-1];
 const same=promiseStart===last;
 const boundary=same?final.indexOf(': ')+1:final.length;
 const appeal={type:'call',label:'Призыв услышать',a:last,b:last,quote:final.slice(0,boundary)};
 const gift={type:'gift',label:'Обетование',a:promiseStart,b:same?last:last-1,
   quote:same?final.slice(boundary+1):lines.slice(promiseStart-1,last-1).join(' ')};
 return same?[appeal,gift]:[gift,appeal];
}
function endingList(letter,link=true){
 return '<ol class="last-words">'+ending(letter).map(({type,label,a,b,quote},i)=>
   '<li class="'+type+'"><div class="phase"><span>'+(i+1)+' · '+label+'</span>'+
     (link?letterLink(letter.ch,a,b):'<span>'+letterRange(letter.ch,a,b)+'</span>')+
   '</div><p>'+e(quote)+'</p></li>').join('')+'</ol>';
}
function passageQuote(letter,[v,excerpt]){
 const t=chapterText(letterBook(),letter.ch)[v-1];
 const start=excerpt?t.indexOf(excerpt):0,stop=excerpt?start+excerpt.length:t.length;
 const quote=(start?'…':'')+t.slice(start,stop)+(stop<t.length?'…':'');
 return '<div class="citation">'+letterLink(letter.ch,v)+'<q>'+e(quote)+'</q></div>';
}
function overviewOfLetters(p){
 const pergam=p.spots[2],thyatira=p.spots[3];
 return '<div class="reading-key">Поворот в четвёртом обращении</div><h2>От Пергама к Фиатире</h2>'+
   '<p class="caption">В первых трёх обращениях призыв услышать и обетование стоят в одном стихе. В следующих четырёх призыв звучит последним.</p>'+
   '<div class="junction">'+[pergam,thyatira].map(([name,,,letter],i)=>{
     const {ch,last,promiseStart}=letter;
     return '<section><div class="pair-name"><h3>'+name+'</h3>'+letterLink(ch,promiseStart,last)+'</div>'+
       '<div class="order-pair">'+ending(letter).map(({type,label,a,b})=>
        '<span class="'+type+'">'+label+'<small>ст. '+a+(a===b?'':'–'+b)+'</small></span>').join('<i aria-hidden="true">→</i>')+'</div>'+
       '<p>'+(i?'Обетование занимает три стиха. За ним следует призыв услышать.':'Внутри одного стиха призыв отделён от обетования двоеточием.')+'</p></section>';
   }).join('')+'</div>';
}
function letterStudy(p,i){
 const [name,summary,,letter]=p.spots[i];
 const {ch,first,last,quotes}=letter;
 return '<div class="selected-heading"><h2><strong>'+name+'</strong></h2>'+letterLink(ch,first,last,'Читать','read-address')+
   '<button class="dismiss" aria-label="Вернуться к общей схеме" title="Вся схема">×</button></div>'+
   '<p class="caption">'+e(summary)+'</p><div class="witness">'+quotes.map(v=>passageQuote(letter,v)).join('')+'</div>'+
   '<div class="reading-key">Как заканчивается обращение</div>'+endingList(letter)+
   '<div class="letter-step"><button data-next-letter="'+(i-1)+'"'+(i===0?' disabled':'')+'>← '+(p.spots[i-1]?.[0]||'')+'</button>'+
   '<button data-next-letter="-1">Вся схема</button><button data-next-letter="'+(i+1)+'"'+(i===6?' disabled':'')+'>'+(p.spots[i+1]?.[0]||'')+' →</button></div>';
}
function lettersPanel(p){
 const row=([name,,color,letter],i)=>{
   const n=letter.last-letter.first+1;
   return '<button class="letter-row" style="--row:var(--'+color+')" data-choice="'+i+'" data-spot="'+i+'" aria-pressed="false" aria-controls="letter-proof" aria-label="'+name+', '+addressOf(letter)+', '+verses(n)+'">'+
     '<span class="letter-name">'+name+'</span><span class="units" aria-hidden="true">'+
     '<i></i>'.repeat(n)+'</span><span class="letter-range">'+letter.ch+':'+letter.first+'–'+letter.last+'</span><b>'+n+'</b></button>';
 };
 return '<div class="letter-work noprint"><div class="church-chart"><div class="church-scale"><span>Выберите церковь</span><span><i></i> 1 ромб — 1 стих</span></div>'+
   p.spots.map((spot,i)=>(i===0||i===3?'<div class="order-label" style="--order:var(--'+spot[2]+')">'+
     ending(spot[3]).map(s=>s.label).join(' → ')+'</div>':'')+row(spot,i)).join('')+
   '<div class="church-sum"><button data-choice="-1" aria-pressed="true" aria-controls="letter-proof">Вся схема</button><span>7 церквей · 51 стих</span></div>'+
   '<button class="compare-letters" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h7v16H3zM14 4h7v16h-7zM5 8h3m-3 4h3m8-4h3m-3 4h3m-3 4h3"/></svg>Сравнить окончания</button></div>'+
   '<section id="letter-proof" class="explanation" tabindex="-1" aria-live="polite" aria-label="Текст обращения">'+overviewOfLetters(p)+'</section></div>';
}
function showLetter(p,i){
 const proof=$('#letter-proof');
 proof.classList.toggle('lit',i>=0);
 proof.style.setProperty('--tone',i<0?'var(--gold)':'var(--'+p.spots[i][2]+')');
 proof.innerHTML=i<0?overviewOfLetters(p):letterStudy(p,i);
}
function compareLetters(p,i){
 const selected=[i<0?2:i,i<3?3:2];
 const cards=selected.map((id,k)=>'<section><select aria-label="'+(k?'Второе':'Первое')+' обращение" data-letter-side="'+k+'">'+
   p.spots.map(([name,,,letter],j)=>'<option value="'+j+'"'+(id===j?' selected':'')+'>'+name+' · '+addressOf(letter)+'</option>').join('')+'</select>'+
   '<div class="side-reading"></div></section>').join('');
 modal('Окончания обращений','<div class="end-pair">'+cards+'</div><p class="order-note" role="status"></p>','letter-dialog');
 const selects=[...dialog.querySelectorAll('select')];
 const draw=()=>{
   const parts=selected.map(j=>p.spots[j][3]);
   selects.forEach((select,k)=>{
     select.value=selected[k];
     select.nextElementSibling.innerHTML=endingList(parts[k],false);
   });
   const first=parts.map(letter=>ending(letter)[0].type);
   $('.order-note').textContent=first[0]===first[1]?
     'В обоих обращениях сначала звучит '+(first[0]==='call'?'призыв услышать.':'обетование побеждающему.'):
     'Порядок меняется. Посмотрите, где звучат слова «Имеющий ухо».';
 };
 selects.forEach((select,k)=>select.onchange=()=>{
   const next=+select.value;
   if(next===selected[1-k])selected[1-k]=selected[k];
   selected[k]=next;draw();
 });
 draw();
}
function handleLetters(event,p){
 const el=event.target.closest('button');
 if(!el)return;
 if(el.hasAttribute('data-ref')){readPassage(p.refs[+el.dataset.ref]);return}
 if(el.hasAttribute('data-rev')){
   const [ch,a,b]=el.dataset.rev.split('.').map(Number);
   const citation=el.closest('.citation'),phase=el.closest('.last-words li');
   const text=citation?.querySelector('q')?.textContent||phase?.querySelector('p')?.textContent;
   readPassage([66,ch,letterRange(ch,a,b)],false,null,text&&a===b?simplify(text):'');return;
 }
 if(el.classList.contains('compare-letters')){compareLetters(p,highlight);return}
 const i=el.classList.contains('dismiss')?-1:Number(el.dataset.choice??el.dataset.nextLetter);
 if(!Number.isInteger(i))return;
 const prev=highlight;
 selectSpot(i);
 const back=highlight<0;
 const dest=back?($('.letter-row[data-choice="'+prev+'"]')||$('.church-chart button')):$('#letter-proof');
 const narrow=matchMedia('(max-width:920px)').matches;
 if(narrow||!el.isConnected)dest.focus({preventScroll:true});
 if(back)dest.scrollIntoView({block:'nearest'});
 else if(narrow||dest.getBoundingClientRect().top<0)dest.scrollIntoView({block:'start'});
}
