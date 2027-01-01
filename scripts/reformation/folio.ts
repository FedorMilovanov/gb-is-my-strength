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

// Original type ornament. It neither depicts nor reproduces an archival object.
function device(era: Part['era'], large=false) {
  const count = era==='ancient' ? 8 : era==='hope' ? 12 : 16;
  const ring = Array.from({length:count},(_,i)=>
    '<g transform="rotate('+i*360/count+')">'+
    '<path d="M0 -43 Q-25 -78 0 -105 Q25 -78 0 -43M0 -62 Q-12 -81 0 -95 Q12 -81 0 -62Z"/>'+
    '<path d="M0 -80V-115 M-3 -111 L0 -118 L3 -111 L0 -105Z"/>'+
    '<circle cy="-123" r="1.7" fill="currentColor"/>'+
    '</g>').join('');
  const rays = Array.from({length:120},(_,i)=>
    '<path transform="rotate('+i*3+')" d="M0 -133v-'+(i%5===0?13:i%2?6:3)+'"/>').join('');
  const sign = era==='ancient'?'Α':era==='hope'?'Ω':'XVI';
  return '<svg class="rf-device" data-reader-decorative="true" aria-hidden="true" focusable="false" viewBox="-150 -150 300 300">'+
    '<g stroke="currentColor" stroke-width="'+(large?0.86:1.55)+'" fill="none">'+
    (large?rays:'')+'<circle r="130"/><circle r="127"/><circle r="105"/>'+ring+
    '<circle r="46"/><circle r="41"/><circle r="37" stroke-dasharray="1 3"/></g>'+
    '<text text-anchor="middle" fill="currentColor" font-family="Georgia,serif" font-size="28" y="10">'+sign+'</text></svg>';
}

export function renderHub(parts: Part[], cycles: Cycle[]) {
  const end = (p: Part) => '<a class="rf-end" data-era="'+p.era+'" href="'+link(p)+'"><span class="rf-label">'+p.date+'</span><span>'+esc(p.short)+'</span><span aria-hidden="true">→</span></a>';
  const list = cycles.map(cycle=>
    '<section class="rf-cycle"><header><span class="rf-numeral">'+cycle.mark+'</span><div><span class="rf-label">'+esc(cycle.dates)+'</span><h3>'+esc(cycle.title)+'</h3></div></header>'+
    cycle.chapters.map(p=>'<a class="rf-line" href="'+link(p)+'"><span>'+number(p)+'</span><span>'+esc(p.short)+'</span><small>'+p.minutes+' мин</small></a>').join('')+
    '</section>').join('');
  const index = parts.map(p=>
    '<section><h3 class="rf-label">'+kind(p)+'</h3>'+
    p.sources.map((s,i)=>'<a href="'+link(p)+'#'+noteId(p,i)+'">'+esc(s.title)+
      '<small>'+esc(s.locator)+'</small></a>').join('')+'</section>').join('');
  return '<div class="rf rf-hub"><div class="rf-mast"><span>Господь Бог — Сила Моя</span><span>Редакторский просмотр</span></div>'+
    '<header class="rf-cover"><div class="rf-copy"><div class="rf-label">История церкви</div><h1>Реформация <i>XVI века</i></h1>'+
    '<p>Как спор о покаянии дошёл до императорского суда? Почему реформаторы не смогли договориться о Вечере Господней? Что изменилось в школе, в церкви и дома?</p>'+
    '<a href="'+link(parts[0])+'">Читать с введения <span aria-hidden="true">→</span></a></div>'+device('press',true)+'</header>'+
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
    '<header class="article-header gbs2-head rf-heading"><div class="rf-label">'+kind(p)+'</div><h1>'+esc(p.title)+'</h1>'+
    '<p>'+esc(p.question)+'</p><a class="rf-reference" href="#'+p.id+'-docs">К документам ↓</a>'+device(p.era)+'</header>'+
    '<article class="article-body rf-prose">'+paras(p.intro)+body+'</article>'+witnesses+
    '<footer class="author-card rf-editor">Редактор: Фёдор Милованов</footer>'+
    '<nav aria-label="По книге" class="rf-next">'+step(previous,'← Назад')+step(next,'Далее →')+'</nav></div>';
}
