import { plate } from './plates';
import {paragraphId, root, type Cycle, type Part} from './book';

const esc = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;');
const prose = (s: string, next?: Part) => esc(s)
  .replace(/\[([^\]]+)\]\([^)]+\)/g, (_, label: string) => {
    if (!next) throw Error('Нет следующей части книги.');
    return '<a class="rf-forward" href="'+link(next)+'">'+label+'</a>';
  })
  .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+?)\*/g,'<em>$1</em>');
const noteId = (p: Part, i: number) => p.id+'-note-'+(i+1);
const number = (p: Part) => String(p.number).padStart(2,'0');
const link = (p: Part) => root + p.id + '/';
const kind = (p: Part) => p.number === 0 || p.number===13 ? p.date : 'Глава '+number(p)+' · '+p.date;

// Keep the full Research title in metadata. Show the period once on the page.
function heading(p: Part) {
  const suffix = ' ('+p.date+')';
  return p.title.endsWith(suffix) ? p.title.slice(0,-suffix.length) : p.title;
}
function rubric(p: Part) {
  if (p.title.startsWith(p.date+':') || p.title.startsWith(p.date+' год:')) return 'Глава '+number(p);
  return kind(p);
}

function thumbnail(key: string) {
  return '<img class="rf-thumb" width="46" height="56" loading="lazy" alt="" src="'+plate(key).src+'">';
}

function artwork(key: string) {
  const item = plate(key);
  return '<figure class="rf-plate" data-reader-cover-fit="contain" data-reader-exclude="media" data-tts-policy="exclude">'+
    '<a href="'+item.src+'" target="_blank" rel="noopener noreferrer" title="Открыть изображение целиком">'+
    '<img src="'+item.src+'" width="'+item.width+'" height="'+item.height+'" alt="'+esc(item.alt)+'" fetchpriority="high"></a>'+
    '<figcaption>'+esc(item.caption)+' <span>'+esc(item.author)+', '+esc(item.date)+'.</span> '+
    '<a class="rf-catalogue" href="'+item.url+'" target="_blank" rel="noopener noreferrer" title="'+esc(item.title+' · '+item.credit)+'">'+
    'Кливлендский музей искусств · '+item.id+'&nbsp;<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M1.5 10.5l9-9m-8 0h8v8"/></svg></a></figcaption></figure>';
}

export function renderHub(parts: Part[], cycles: Cycle[]) {
  const end = (p: Part) => '<a class="rf-end" data-era="'+p.era+'" href="'+link(p)+'">'+thumbnail(p.id)+'<span class="rf-label">'+p.date+'</span><span>'+esc(p.short)+'</span><span aria-hidden="true">→</span></a>';
  const list = cycles.map(cycle=>
    '<section class="rf-cycle"><header><span class="rf-numeral">'+cycle.mark+'</span><div><span class="rf-label">'+esc(cycle.dates)+'</span><h3>'+esc(cycle.title)+'</h3></div></header>'+
    cycle.chapters.map(p=>'<a class="rf-line" href="'+link(p)+'">'+thumbnail(p.id)+'<span>'+number(p)+'</span><span>'+esc(p.short)+'</span><small>'+p.minutes+' мин</small></a>').join('')+
    '</section>').join('');
  const index = parts.map(p=>
    '<section><h3 class="rf-label">'+kind(p)+'</h3>'+
    p.sources.map((s,i)=>'<a href="'+link(p)+'#'+noteId(p,i)+'">'+esc(s.title)+
      '<small>'+esc(s.locator)+'</small></a>').join('')+'</section>').join('');
  return '<div class="rf rf-hub"><div class="rf-mast"><span>Господь Бог — Сила Моя</span><span>Редакторский просмотр</span></div>'+
    '<header class="rf-cover"><div class="rf-copy"><div class="rf-label">История церкви</div><h1>Реформация <i>XVI века</i></h1>'+
    '<p>Как спор о покаянии дошёл до императорского суда? Почему реформаторы не смогли договориться о Вечере Господней? Что изменилось в школе, в церкви и дома?</p>'+
    '<a href="'+link(parts[0])+'">Читать с введения <span aria-hidden="true">→</span></a></div>'+artwork('title')+'</header>'+
    '<section class="rf-contents"><header><h2>Оглавление</h2><span>4 цикла · 12 глав</span></header>'+
    end(parts[0])+'<div class="rf-grid">'+list+'</div>'+end(parts.at(-1)!)+
    '</section><details class="rf-library"><summary>Указатель документов</summary><div>'+index+'</div></details>'+
    '<footer>Рукопись для чтения и сверки</footer></div>';
}

export function renderPart(p: Part, parts: Part[]) {
  const previous = parts[p.number-1], next = parts[p.number+1];
  const step = (other: Part|undefined, caption: string) => '<a href="'+(other?link(other):root)+'">'+
    '<span class="rf-label">'+caption+'</span>'+esc(other?.short??'Оглавление')+'</a>';
  const paras = (paragraphs: string[], sectionId?: string) => paragraphs.map((s,i)=>{
    const key = sectionId && paragraphId(sectionId,i);
    const notes = p.sources.map((source,j)=>source.paragraphId!==key ? '' :
      '<a class="rf-marker" data-reader-exclude="note" data-tts-policy="exclude" role="doc-noteref" '+
      'aria-label="Источник '+(j+1)+'. '+esc(source.title)+'" href="#'+noteId(p,j)+'">['+(j+1)+']</a>').join('');
    return '<p'+(notes?' id="'+key+'" tabindex="-1"':'')+'>'+prose(s,next)+notes+'</p>';
  }).join('');
  const witnesses = '<aside class="rf-sources" id="'+p.id+'-docs" aria-label="Чтение источников"><div class="rf-label">Читаем документ</div>'+
    p.sources.map((s,i)=>'<section id="'+noteId(p,i)+'" tabindex="-1"><span class="rf-label">['+(i+1)+']</span> '+
      '<a class="rf-original" target="_blank" rel="noopener noreferrer" href="'+esc(s.url)+'">'+esc(s.title)+
      '&nbsp;<svg class="rf-external" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 14 14 2M4 2h10v10" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></a><small>'+esc(s.locator)+'</small><p>'+esc(s.note)+'</p>'+
      '<a class="rf-return" role="doc-backlink" href="#'+s.paragraphId+'">↑ К абзацу</a></section>').join('')+'</aside>';
  const body = p.sections.map(s=>'<h'+s.level+' id="'+s.id+'">'+esc(s.title)+'</h'+s.level+'>'+paras(s.paragraphs,s.id)).join('');
  return '<div class="rf rf-leaf" data-era="'+p.era+'"><div class="rf-mast"><a href="'+root+'">← Реформация</a><span>Рукопись · '+p.minutes+' мин</span></div>'+
    '<header class="article-header gbs2-head rf-heading"><div class="rf-lede"><div class="rf-label">'+rubric(p)+'</div><h1>'+esc(heading(p))+'</h1>'+
    '<p>'+esc(p.question)+'</p><a class="rf-reference" href="#'+p.id+'-docs" data-tts-policy="exclude"><span>'+(p.sources.length===1?'К документу':'К документам')+'</span> '+
    esc(p.sources[0].title)+(p.sources.length>1?' <small>+'+(p.sources.length-1)+'</small>':'')+' ↓</a></div>'+artwork(p.id)+'</header>'+
    '<article class="article-body rf-prose">'+paras(p.intro)+body+'</article>'+witnesses+
    '<footer class="author-card rf-editor">Редактор: Фёдор Милованов</footer>'+
    '<nav aria-label="По книге" class="rf-next">'+step(previous,'← Назад')+step(next,'Далее →')+'</nav></div>';
}
