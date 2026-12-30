const host=document.getElementById('folio');
const guide=document.createElement('section');
guide.id='bookGuide';guide.hidden=true;guide.setAttribute('aria-label','Путеводитель по родословию');
host.insertBefore(guide,host.querySelector('main'));
const brand=host.querySelector('.brand');
brand.title='Книга родов · К началу';brand.setAttribute('aria-label',brand.title);
const allowed=['book',...readingsIndex.map(r=>r[0])];
const initial=new URL(guideEntryURL);
let page=null,orbit=null;
function resetGuide(){
 orbit?.destroy();orbit=null;page=null;guide.hidden=true;guide.replaceChildren();
 host.classList.remove('studyOpen');
 document.querySelector('.skip').href='#main-content';
}
function fresh(name){
 return {name,group:0,step:0,reveal:false,flat:false,sort:false,yaw:name==='book'?-.08:0,tilt:name==='book'?.09:.54};
}
function writePlace(push=false){
 if(!page)return;
 const url=new URL(location.href);
 url.search='';url.hash='';
 if(page.name!=='book'){
  url.searchParams.set('guide',page.name);
  if(page.name==='sons'){
   url.searchParams.set('mother',['leah','rachel','bilhah','zilpah'][page.group]);
   if(page.flat)url.searchParams.set('plane','2d');
   if(page.sort)url.searchParams.set('order','family');
  }
  if(page.name==='ruth')url.searchParams.set('step',page.step);
  if(page.reveal)url.searchParams.set('reveal',1);
 }
 const state={folio:{...view,id:null,mode:'2d',ring:false,kings:false,atlas:false,cam:originalCam()},study:page};
 const method=push?'pushState':'replaceState';
 try{history[method](state,'',url)}catch{history[method](state,'')}
}
function savePlace(){
 if(page){page.scroll=guide.scrollTop;page.column=guide.querySelector('.studyRead')?.scrollTop||0;writePlace()}
}
function begin(name,add=true){
 if(!allowed.includes(name))return;
 if(page)savePlace();
 if(scene){stopInertia();dispose?.();dispose=scene=null}
 if(dialog.open)dialog.close();
 page=fresh(name);
 if(!add){
  const q=initial.searchParams;
  page.flat=q.get('plane')==='2d';
  page.sort=q.get('order')==='family';
  page.group=Math.max(0,['leah','rachel','bilhah','zilpah'].indexOf(q.get('mother')));
  page.tilt=page.name==='sons'?.54:page.tilt;
  if(page.name==='sons')page.yaw=page.group*Math.PI/2;
  page.step=clamp(parseInt(q.get('step'),10)||0,0,3);
  page.reveal=q.get('reveal')==='1';
 }
 page.previous=add;
 view={...view,mode:'2d',id:null,atlas:false,ring:false,kings:false,cam:originalCam(),depth:view.depth+Number(add)};
 writePlace(add);displayGuide(add);
}
function native(action){
 if(!page)return action();
 savePlace();
 const previousDepth=view.depth;
 resetGuide(); if(dialog.open)dialog.close();
 // Reserve the next history entry, then let the folio serialise its native address into it.
 const clean=new URL(location.href);clean.search='';clean.hash='';
 view={...view,depth:previousDepth+1};
 try{history.pushState({folio:view},'',clean)}catch{history.pushState({folio:view},'')}
 action();
}
function enter(id,mode='2d',extras={}){
 native(()=>move({id,mode,ring:false,atlas:false,kings:false,selectedKing:null,atlasPath:null,...extras},false));
}
function cover(){
 return `<div class="opening"><div class="land"></div>
 <div class="overture"><div class="smallCaps"><i></i> Библейская родословная</div>
 <h1 tabindex="-1">От Адама <br>до Христа</h1>
 <p>Проследите путь от одной семьи к другой. Откройте имя, чтобы увидеть его место в родословии и прочитать стих.</p>
 <div class="coverActions"><button class="studyPrimary" data-go="tree">Открыть атлас ${glyph('next',20)}</button>
 <button class="textAction" data-go="line">${glyph('branch')} Схема 2D</button></div>
 </div>
 <div class="sky"><div class="medal">${meridian()}</div><div class="orbit" tabindex="0" role="group" aria-label="Древо. Поверните его стрелками или проведите по кроне. Выберите имя для чтения."></div>
 <div class="drift">${glyph('turn',17)} Поверните древо</div></div></div>
 <nav class="exhibits" aria-label="Главы с вопросами">${readingsIndex.map(([key,title,question,ref,no],i)=>`<button data-guide="${key}"><span class="coverArt">${i===2?portrait('david',77):`<span class="folioArt" aria-hidden="true" style="--column:${i===0?50:100}%"></span>`}</span>
 <span class="coverChapter"><small>${no}　·　${ref}</small><strong>${title}</strong><span>${question}</span></span>${glyph('right',19)}</button>`).join('')}</nav>`;
}
function lesson(){
 const {name,flat,group,step,reveal,sort}=page;
 const k=readingsIndex.findIndex(r=>r[0]===name);
 const [,title,question,ref,no]=readingsIndex[k],next=readingsIndex[(k+1)%3];
 let art='',article='',tabs='';
 if(k===0){
   tabs=`<div class="direction"><button data-plane="3d" aria-pressed="${!flat}">${glyph('cube',16)} 3D</button><button data-plane="2d" aria-pressed="${flat}">${glyph('branch',16)} 2D</button></div>`;
   art=`${familyButtons(group)}${flat?weave(group,sort):`<div class="sky"><div class="medal">${meridian()}</div><div class="orbit" tabindex="0" role="group" aria-label="Четыре ветви. Для поворота используйте стрелки."></div></div>`}
   <div class="transforms">${flat?`<button data-sort aria-pressed="${sort}">${glyph('path')} ${sort?'В порядке рождения':'Собрать по матерям'}</button>`:`<button data-lift>${glyph('turn')} ${page.tilt>1?'Вид сбоку':'Вид сверху'}</button><button data-plane="2d">${glyph('branch')} Два порядка</button>`}</div>`;
   article=familyText(group);
 }else if(k===1){art=ruthPlate(step);article=ruthText(step)}
 else {art=royalPlate(reveal);article=royalText(reveal)}
 return `<div class="studyHead"><button data-back aria-label="Назад">${glyph('back')}<span>Назад</span></button><div><div class="smallCaps">${no}　·　${ref}</div><h1 tabindex="-1">${title}</h1></div>${tabs}</div>
 <div class="studyPair">
 <div class="studyArt">${art}</div>
 <div class="studyRead" tabindex="0" aria-label="Текст и пояснение">
 <div class="studyQuestion">${question}</div>
 <article aria-live="polite">${article}</article>
 <button class="continueReading" data-guide="${next[0]}"><small>Следующая глава</small>${next[1]} ${glyph('next',19)}</button></div></div>`;
}
function displayGuide(focus=false){
 orbit?.destroy();orbit=null;
 host.classList.add('studyOpen');
 document.body.classList.remove('space','detail','kingsMode','atlasMode');
 guide.hidden=false;guide.dataset.chapter=page.name;
 document.querySelector('.skip').href='#bookGuide';
 guide.tabIndex=-1;
 host.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed','false'));
 guide.innerHTML=page.name==='book'?cover():lesson();
 document.title=guide.querySelector('h1').innerText.replace(/\s+/g,' ')+' · Родословие';
 const box=guide.querySelector('.orbit');
 if(box)orbit=orbitMount(box,page.name,page);
 if(focus)guide.querySelector('h1').focus(focusOptions);
 guide.scrollTop=page.scroll||0;
 const read=guide.querySelector('.studyRead');if(read)read.scrollTop=page.column||0;
}
function refresh(b){
 const sel=b?.getAttributeNames().find(s=>s.startsWith('data-'));
 const addr=sel&&'['+sel+'="'+CSS.escape(b.getAttribute(sel))+'"]';
 page.scroll=guide.scrollTop;page.column=0;
 displayGuide();
 if(addr)guide.querySelector(addr)?.focus(focusOptions);
 savePlace();
}
function updateGroup(group){
 page.group=group;page.yaw=group*Math.PI/2;
 if(page.flat){refresh(guide.querySelector('.geneTabs [data-group="'+group+'"]'));return}
 orbit.fly(page.yaw,page.tilt);
 guide.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.group===group)));
 guide.querySelector('article').innerHTML=familyText(group);
 guide.querySelector('.studyRead').scrollTop=0;savePlace();
}
function returnFromChapter(){
 if(page.name!=='book'&&page.previous&&history.state?.study)history.back();
 else if(page.name!=='book')begin('book');
 else if(page.previous)history.back();
}
guide.addEventListener('click',e=>{
 const b=e.target.closest('button,[role=button]');if(!b)return;
 e.stopPropagation();
 const d=b.dataset;
 if(d.guide)return begin(d.guide);
 if('back' in d)return returnFromChapter();
 if(d.enter)return enter(d.enter,d.dimension||(page.name==='book'?'3d':'2d'));
 if(d.regal)return enter(null,'2d',{kings:true,selectedKing:d.regal,kingsFilter:'all'});
 if(d.go==='tree')return enter(null,'3d');
 if(d.go==='line')return enter(null);
 if(d.go==='gap')return enter(null,'2d',{kings:true,kingsFilter:'gap'});
 if('group'in d)return updateGroup(+d.group);
 if('lift'in d){
   page.tilt=page.tilt>1?.54:1.55;
   orbit.fly(page.yaw,page.tilt);b.innerHTML=glyph('turn')+(page.tilt>1?' Вид сбоку':' Вид сверху');savePlace();return;
 }
 if('plane'in d)page.flat=d.plane==='2d';
 if('step'in d)page.step=Number(d.step);
 if('sort'in d)page.sort=!page.sort;
 if('reveal'in d)page.reveal=!page.reveal;
 refresh(b);
});
function toNativeControl(d){
 if(d.mode==='kings'||d.act==='kings')enter(null,'2d',{kings:true,kingsFilter:'all'});
 else if(d.mode)enter(null,d.mode);
 else if(d.person3d)enter(d.person3d,'3d');
 else if(d.person)enter(d.person);
 else if(d.king)enter(null,'2d',{kings:true,kingsFilter:'all',selectedKing:d.king});
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,[role=button]');if(!b||guide.contains(b))return;
 const d=b.dataset;
 if(d.guide||b===brand){
   e.stopImmediatePropagation();
   if(d.guide||page?.name!=='book')begin(d.guide||'book');
   else guide.scrollTop=0;
   return;
 }
 if(!page)return;
 if(d.act==='theme'){
   e.stopImmediatePropagation();savePlace();action('theme');displayGuide();b.focus();return;
 }
 if(d.atlasPath||d.treePath||d.space!==undefined||d.kfilter){
   const parts=(d.atlasPath||d.treePath||'').split(',');
   if(d.kfilter)enter(null,'2d',{kings:true,kingsFilter:royalFilter(d.kfilter)});
   else if(d.space!==undefined)enter(null,'3d',{cam:{...originalCam(),chapter:Number(d.space)}});
   else if(parts.length===2&&parts.every(known))enter(null,d.treePath?'3d':'2d',{atlas:!!d.atlasPath,atlasPath:parts});
   e.stopImmediatePropagation();return;
 }
 if(d.mode||d.person3d||d.person||d.king||d.act==='kings'){e.stopImmediatePropagation();toNativeControl(d)}
 else if(['home','ring','atlas','parallel','back'].includes(d.act)){
   e.stopImmediatePropagation();enter(null,'2d',{ring:d.act==='ring',atlas:d.act==='atlas'});
 }
},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&page&&!dialog.open){
  e.preventDefault();e.stopImmediatePropagation();returnFromChapter();
 }
},true);
addEventListener('popstate',()=>resetGuide(),true);
addEventListener('popstate',e=>{
 if(allowed.includes(e.state?.study?.name)){page=e.state.study;displayGuide(true)}
});
const links={jacob:'sons',leah:'sons',rachel:'sons',ruth:'ruth',boaz:'ruth',obed:'ruth',jesse:'ruth',david:'ruth',joram:'gap',uzziah:'gap'};
function addReading(){
 const id=reader.dataset.name;
 if(!id||reader.querySelector('.sourceStudy'))return;
 const key=sources.anchors[id];
 const link=links[id]||(id.startsWith('king:')&&judahLine.includes(id.slice(5))?'gap':null);
 if(!key&&!link)return;
 const box=document.createElement('div');box.className='sourceStudy';
 box.innerHTML=(key?`<details><summary>${glyph('book',17)} Читать стих · ${escapeHTML(sources.passages[key][0])}</summary>${scripture(key)}<p class="studyNote">Ссылка из указателя имён. Имя в переводе может отличаться.</p></details>`:'')+
 (link?`<button data-guide="${link}">${readingsIndex.find(x=>x[0]===link)[2]} ${glyph('next',16)}</button>`:'');
 if(sources.supplement.includes(id)){
  const s=reader.querySelector('.original');
  if(s)s.insertAdjacentHTML('beforeend','<small>Греческая форма · ожидает сверки</small>');
 }
 const anchor=reader.querySelector('.kinStats')||reader.querySelector('h2');
 anchor?.after(box);
}
new MutationObserver(addReading).observe(reader,{childList:true});
addReading();
const requested=initial.searchParams.get('guide');
if(allowed.includes(guideEntryState?.name)){page=guideEntryState;writePlace();displayGuide()}
else if(allowed.includes(requested))begin(requested,false);
else if(!initial.hash&&![...initial.searchParams.keys()].some(k=>['person','mode','cluster','king','focus','story','atlasPath'].includes(k))&&!history.state?.folio?.depth)begin('book',false);

