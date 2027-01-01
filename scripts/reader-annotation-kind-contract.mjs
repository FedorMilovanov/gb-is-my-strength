/** #2468: verify presentation without writing anchors, notes or quote records. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root = resolve(process.argv[2] || '.');
const source = path => readFileSync(resolve(root,path),'utf8');
const read = source('js/highlights.js');
const edition = source('js/reader-library-presenter.js');
const gill = source('src/components/article-pilots/gill-series/GillMobileMarginalia.astro');
function section(src,a,b) {
  const x = src.indexOf(a), y = src.indexOf(b,x);
  assert.ok(x>=0 && y>x, 'Missing owner boundary '+a);
  return src.slice(x,y);
}
const rows = [
  {kind:'marker',color:'amber'},
  {annotation:{version:1,kind:'marker',color:'rose'}},
  {kind:'marker',color:'rose',annotation:{version:1,kind:'underline',color:'blue',noteId:5,anchor:{start:3,end:9}}},
  {annotation:{version:1,kind:'quote',color:'sage'}},
  {annotation:{version:1,kind:'underline',color:'bad'}},
  {kind:'quote'},
  {kind:'underline',color:'lime'}
].map((x,i)=>({...x,id:i+1,text:'Выделенный фрагмент',url:'/articles/example/'}));
const getLibrary = new Function('quotes','notes','favorites','MARK_COLORS','location',
  section(read,'  function localUrl(','  function rememberShareText(')+'return all;'
)(()=>rows,()=>[],()=>[],['amber','rose','sage','blue','lime'],{origin:'https://test.invalid'});
const value=JSON.stringify(rows);
const entries=getLibrary();
assert.deepEqual(entries.map(row=>row.kind),['marker','marker','underline','quote','underline','quote','underline']);
assert.deepEqual(entries.map(row=>row.color),['amber','rose','blue','sage','','','lime']);
assert.ok(entries.every(row=>row.type==='quote'));
assert.equal(JSON.stringify(rows),value);
assert.deepEqual(entries.map(row=>JSON.parse(row.recordSnapshot)),rows);
const label = new Function(section(edition,'  function itemLabel(','  function renderItem(')+'return itemLabel;')();
assert.deepEqual(entries.map(label),['Маркер','Маркер','Подчёркнуто','Цитата','Подчёркнуто','Цитата','Подчёркнуто']);
assert.equal(label({type:'note'}),'Заметка');
assert.equal(label({type:'favorite'}),'Статья');
assert.ok(section(edition,'  function exportMarkdown(','  function exportQuoteCard(').includes('itemLabel(x)'));
assert.match(section(gill,'  function refreshMarks()','  function scheduleMarksRefresh()'),/item.kind === 'underline' \? 'Подчёркнуто'/);
console.log('PASS: #2468 mobile annotation kinds, snapshots, labels and Markdown');

// A hydrated summary card is a disclosure, not the first chapter of a paper.
const contract = source('research/reader-w57-pilot/assets/reader_universal_contract.js');
const host = {};
new Function('window',contract)(host);
for (const label of ['Коротко','Коротко5 тезисов›','Краткое содержание']) {
  const chapters = host.GBReaderContract.buildGroups([
    {level:2,id:'summary-title-auto',label},
    {level:2,id:'chapter-1',label:'I. Начало'},
    {level:3,id:'section',label:'Первый вопрос'},
    {level:2,id:'chapter-2',label:'II. Продолжение'}
  ],'article');
  assert.deepEqual(chapters.map(c=>c.id),['chapter-1','chapter-2']);
  assert.deepEqual(chapters.map(c=>c.numeral),['I','II']);
  assert.equal(chapters[0].items[1].id,'section');
}
console.log('PASS: hydrated article summary does not renumber chapters');

// Both generated and authored IDs occur on the site. Keep genuine prose named «Коротко».
for (const id of ['summary-title-auto','kortko','custom-intro']) {
  const anchors = [
    {id,tagName:'H2',textContent:'Коротко5 тезисов›',
      closest:selector=>selector.includes('.summary-card')?{}:null,
      getAttribute:name=>name==='aria-label'?'Коротко':null},
    {id:'real',tagName:'H2',textContent:'Коротко',closest:()=>null},
    {id:'next',tagName:'H2',textContent:'Далее',closest:()=>null}
  ];
  const article = {querySelector:()=>null, querySelectorAll:sel=>sel.startsWith('h2[id]')?anchors:[]};
  const doc = {title:'Проверка',location:{pathname:'/articles/example/'},
    querySelector:sel=>sel.startsWith('article[')?article:null,querySelectorAll:()=>[]};
  const model=host.GBReaderContract.inspect(doc);
  assert.deepEqual(model.groups.map(g=>g.id),['real','next']);
  assert.equal(model.appendices.find(a=>a.id===id).label,'Коротко');
}
console.log('PASS: user-defined summary IDs and standalone headings');

// Full article identity must be independent of the number of shortcuts on the spine.
for (const length of [1,2,7,8,9,11,19,23]) {
  const chapters = Array.from({length},(_,i)=>({id:'s'+i,label:'Заголовок '+(i+1),level:2}));
  const model = host.GBReaderContract.buildGroups(chapters.flatMap(h=>[h,
    {level:3,id:h.id+'-a',label:'Подраздел'}]),'article');
  assert.deepEqual(model.map(g=>g.id),chapters.map(h=>h.id));
  assert.ok(model.every(g=>g.items.length===2&&g.items[1].id===g.id+'-a'));
  if(length===23)assert.deepEqual(model.slice(19).map(g=>g.numeral),['XX','XXI','XXII','XXIII']);
  const compact = host.GBReaderContract.compactNodes(model);
  assert.equal(compact.length,Math.min(length,7));
  assert.equal(compact.at(-1).id,chapters.at(-1).id);
}
const late = host.GBReaderContract.buildGroups([{id:'late',label:'XLIV. Заключение главы',level:2}],'article');
assert.equal(late[0].numeral,'XLIV');
const mixed = host.GBReaderContract.buildGroups(['Введение','I. Слово','II. Дело','Заключение']
  .map((label,i)=>({level:2,label,id:'head-'+i})),'article');
assert.deepEqual(mixed.slice(1,3).map(g=>g.numeral),['I','II']);
console.log('PASS: full section identities, mixed author numbering and compact navigation');
