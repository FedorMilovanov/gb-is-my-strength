const {book,edges,sequences}=JSON.parse(document.getElementById('book').textContent);
const people=Object.values(book);
const anchors=['adam','noah','abram','jacob','david','jesus'];
const sons=['reuben','simeon','levi','judah','dan','naphtali','gad','asher','issachar','zebulun','joseph','benjamin'];
const pictures=['Адам и Ева','После потопа','Семья Авраама','Сыновья Иакова','Дом Давида','Рождение Христа'];
const readings={
 adam:'Бытие ведёт рассказ о семье Адама и Евы от Каина и Авеля к рождению Сифа. С имени Сифа начинается ряд поколений, который в пятой главе приводит к Ною.',
 noah:'После потопа повествование расходится по трём ветвям. За перечнем потомков Сима, Хама и Иафета следует отдельный ряд имён от Сима до Фарры, отца Аврама.',
 abram:'Бог обещал Аврааму потомство, когда у него ещё не было сына от Сарры. Матфей открывает родословие Христа именами Давида и Авраама, а затем начинает перечень с рождения Исаака.',
 isaac:'У Исаака и Ревекки родились близнецы Исав и Иаков. Продолжение обетования Аврааму связано с младшим из братьев, Иаковом (Быт 25:21–26, 28:1–4).',
 jacob:'Иаков получил имя Израиль после ночной борьбы у потока Иавок (Быт 32:22–30). В Быт 35:22–26 его двенадцать сыновей перечислены по матерям. Ветвь Иуды ведёт к Давиду, а в семье Левия мы встречаем Моисея и Аарона.',
 judah:'В благословении сыновей Иаков говорит Иуде о скипетре (Быт 49:8–12). Матфей называет Фамарь, мать Фареса и Зары, а дальше ведёт родословие через Фареса.',
 david:'Книга Руфи заканчивается рождением Овида и родословием до Давида. В Евангелиях именно у Давида два перечня расходятся. Матфей продолжает рассказ через Соломона, Лука восходит к Давиду через Нафана.',
 ruth:'Руфь пришла из Моава в Вифлеем вместе с Ноеминью. Её сын Овид стал отцом Иессея и дедом Давида. Матфей сохраняет имя Руфи в родословии Христа (Мф 1:5).',
 jesus:'В конце перечня Матфей меняет формулировку. Иосиф назван мужем Марии, от которой родился Иисус (Мф 1:16). Лука начинает с Иисуса и оговаривает, что Его считали сыном Иосифа (Лк 3:23).',
 joseph_nt:'Матфей ведёт родословие через Иакова к Иосифу, мужу Марии. В начале перечня Луки рядом с именем Иосифа стоит имя Илия. Оба текста нужно читать с учётом свидетельства о рождении Иисуса от Девы.',
 reu:'В родословии Сима Рагав назван между Фалеком и Серугом. В этом же порядке эти имена читаются, если проследить перечень Луки от предков ко Христу (Лк 3:35).',
 serug:'Серуг назван между Рагавом и Нахором. Этот Нахор был отцом Фарры, дедом Авраама и его брата Нахора (Быт 11:20–26).',
};
const escapeHTML=x=>String(x??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title=id=>escapeHTML(book[id].name.ru);
const short=id=>escapeHTML(book[id].name.ru.split(' (')[0]);
const verified=e=>e.evidence.refsStatus==='editorially-reviewed';
const interpretation=e=>e.evidence.assertion==='editorial-harmonization';
const conflict=e=>!book.nahor_haran && e.from==='nahor_serug' && e.to==='bethuel';
const status=e=>conflict(e)?'Требуется исправление':interpretation(e)?'Толкование':verified(e)?'Сверено':'Ожидает сверки';
const index=new Map(people.map(p=>[p.id,[]]));
for(const e of edges){
  index.get(e.from).push({e,id:e.to});
  index.get(e.to).push({e,id:e.from});
}
function label(e,id) {
 if(e.kind==='legal-parent')return id===e.from?'Законный отец':'Сын по закону';
 if(e.kind==='spouse')return book[id].gender==='f'?'Жена':'Муж';
 if(id===e.from)return e.role==='mother'?'Мать':'Отец';
 return book[id].gender==='f'?'Дочь':'Сын';
}
function route(a,b,accept=()=>true){
 const paths=new Map([[a,[]]]);
 for(const [id,path] of paths){
  if(id===b)return path;
  for(const step of index.get(id)) if(!paths.has(step.id)&&!conflict(step.e)&&accept(step.e,id))paths.set(step.id,[...path,step]);
 }
 return null;
}
const downward=(a,b)=>route(a,b,(e,id)=>e.kind==='parent'&&e.from===id&&!interpretation(e));
const occurrence=(line,id)=>line.occurrences.find(o=>o.sourcePersonId===id);
const known=q=>people.find(p=>p.id===q||p.uid===q)?.id;
const sequenceIds=line=>line.occurrences.map(o=>o.sourcePersonId);
const normalize=q=>q.toLocaleLowerCase('ru').replaceAll('ё','е').replace(/\p{M}/gu,'').trim();
function findPeople(query){
 const q=normalize(query);
 const scored=people.map(p=>{
 const n=normalize(p.name.ru);
 return [n===q?0:n.startsWith(q)?1:normalize([n,p.name.he,p.name.greek,p.name.altName,p.name.birthName,p.ref,p.first,p.id].join(' ')).includes(q)?2:3,p];
 });
 return scored.filter(([score])=>score<3).sort(([a],[b])=>a-b).map(([,p])=>p);
}
