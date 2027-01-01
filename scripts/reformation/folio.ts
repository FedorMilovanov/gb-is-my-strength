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

// Hand-drawn printer's vignette. This is decoration, not a document facsimile.
function frontispiece(era: Part['era']) {
  const rays = Array.from({length:37},(_,i)=>
    '<path transform="rotate('+(i-18)*5+')" d="M0 -23V-'+(i%4===2?65:i%2?46:56)+'"/>').join('');
  const folio = '<path fill="currentColor" d="M0 11Q15 0 42 4L55 37Q25 33 4 44H0V11Z"/>'+
    '<path fill="var(--rf-paper)" d="M1 11Q16 1 43 2L52 33Q26 29 1 41ZM1 10Q13 -2 39 -2L47 26Q25 24 1 38Z"/>'+
    '<path d="M3 40Q26 27 49 30M7 25Q21 17 40 17M8 28Q23 19 41 20M9 31Q26 22 42 23" />'+
    Array.from({length:4},(_,i)=>'<path transform="translate('+i+' '+i*3+')" d="M5 11Q18 3 35 3"/>').join('')+
    '<path d="M0 10V42M7 43Q29 36 56 40L44 5M24 37L21 50L26 47L30 49L30 36"/>';
  const motif = era==='ancient'
    ? '<path d="M-21 -10Q0 -17 21 -10M-22 -6Q0 -13 22 -6M-21 -2Q0 -9 21 -2" />'
    : '<path d="M0 5V-29M-11 -18H11" stroke-width="3"/>';
  return '<svg class="rf-device" data-reader-decorative="true" aria-hidden="true" focusable="false" viewBox="-76 -92 152 160">'+
    '<g fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">'+
    '<g transform="translate(0 3)">'+rays+'<path d="M-19 2a19 19 0 0 1 38 0"/></g>'+
    '<path d="M-70 3a70 70 0 1 1 140 0M-74 3a74 74 0 1 1 148 0" stroke-width="1"/>'+
    '<path d="M-72 3a72 72 0 1 1 144 0" stroke-dasharray="1 3"/>'+motif+
    folio+'<g transform="scale(-1 1)">'+folio+'</g>'+
    '<path d="M-49 53H-9L0 57L9 53H49M-3 -78L0 -84L3 -78L0 -73Z" fill="currentColor"/></g></svg>';
}

// Original type ornament. It neither depicts nor reproduces an archival object.
function coverDevice() {
  const count = 16;
  const ring = Array.from({length:count},(_,i)=>
    '<g transform="rotate('+i*360/count+')">'+
    '<path d="M0 -43 Q-25 -78 0 -105 Q25 -78 0 -43M0 -62 Q-12 -81 0 -95 Q12 -81 0 -62Z"/>'+
    '<path d="M0 -80V-115 M-3 -111 L0 -118 L3 -111 L0 -105Z"/>'+
    '<circle cy="-123" r="1.7" fill="currentColor"/>'+
    '</g>').join('');
  const rays = Array.from({length:120},(_,i)=>
    '<path transform="rotate('+i*3+')" d="M0 -133v-'+(i%5===0?13:i%2?6:3)+'"/>').join('');
  const sign = 'XVI';
  return '<svg class="rf-device" data-reader-decorative="true" aria-hidden="true" focusable="false" viewBox="-150 -150 300 300">'+
    '<g stroke="currentColor" stroke-width="0.86" fill="none">'+
    rays+'<circle r="130"/><circle r="127"/><circle r="105"/>'+ring+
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
    '<a href="'+link(parts[0])+'">Читать с введения <span aria-hidden="true">→</span></a></div>'+coverDevice()+'</header>'+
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
    '<header class="article-header gbs2-head rf-heading"><div class="rf-label">'+rubric(p)+'</div><h1>'+esc(heading(p))+'</h1>'+
    '<p>'+esc(p.question)+'</p><a class="rf-reference" href="#'+p.id+'-docs" data-tts-policy="exclude"><span>'+(p.sources.length===1?'К документу':'К документам')+'</span> '+
    esc(p.sources[0].title)+(p.sources.length>1?' <small>+'+(p.sources.length-1)+'</small>':'')+' ↓</a>'+frontispiece(p.era)+'</header>'+
    '<article class="article-body rf-prose">'+paras(p.intro)+body+'</article>'+witnesses+
    '<footer class="author-card rf-editor">Редактор: Фёдор Милованов</footer>'+
    '<nav aria-label="По книге" class="rf-next">'+step(previous,'← Назад')+step(next,'Далее →')+'</nav></div>';
}
