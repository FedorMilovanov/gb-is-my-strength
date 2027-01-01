const host = document.getElementById('folio');
const guide = document.createElement('section');
guide.id = 'bookGuide';
guide.setAttribute('role', 'main');
guide.hidden = true;
guide.setAttribute('aria-label', 'Путеводитель по родословию');
host.insertBefore(guide, host.querySelector('main'));
const brand = host.querySelector('.brand');
brand.title = 'Родословие — Книга родов · к началу';
brand.setAttribute('aria-label', brand.title);
explore.connect();
const allowed = ['book', 'explore', ...readingsIndex.map((r) => r[0])];
const initial = new URL(location.href);
let page = null,
  orbit = null;
function resetGuide() {
  explore.disconnect();
  orbit?.destroy();
  orbit = null;
  host.querySelector('[data-act=print]').title = 'Печать схемы';
  page = null;
  guide.hidden = true;
  guide.replaceChildren();
  host.classList.remove('studyOpen');
  document.querySelector('.skip').href = '#main-content';
}
function fresh(name) {
  return {
    name,
    group: 0,
    step: 0,
    reveal: false,
    flat: false,
    sort: false,
    lateral: false,
    birth: 0,
    yaw: name === 'book' ? -0.08 : 0,
    tilt: name === 'book' ? 0.09 : 1.525,
  };
}
function writePlace(push = false) {
  if (!page) return;
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  if (page.name === 'explore') url.search = explore.url(page.ex);
  else if (page.name !== 'book') {
    url.searchParams.set('guide', page.name);
    if (page.name === 'sons') {
      url.searchParams.set('mother', ['leah', 'rachel', 'bilhah', 'zilpah'][page.group]);
      if (page.flat) url.searchParams.set('plane', '2d');
      if (page.sort) url.searchParams.set('order', 'family');
      if (page.lateral && !page.flat) url.searchParams.set('birth', page.birth + 1);
    }
    if (page.name === 'ruth') url.searchParams.set('step', page.step);
    if (page.reveal) url.searchParams.set('reveal', 1);
    if (page.reigns) url.searchParams.set('reigns', 1);
  }
  const state = { folio: view, study: page };
  const method = push ? 'pushState' : 'replaceState';
  try {
    history[method](state, '', url);
  } catch {
    history[method](state, '');
  }
}
function savePlace() {
  if (page) {
    page.scroll = guide.scrollTop;
    page.column = guide.querySelector('.studyRead')?.scrollTop || 0;
    page.balanceOpen = !!guide.querySelector('.familyBalance details[open]');
    page.balanceIndex = [...guide.querySelectorAll('.balanceDetails button')].indexOf(document.activeElement);
    page.checkOpen = !!guide.querySelector('.selfCheck')?.open;
    writePlace();
  }
}
function begin(name, add = true, from = null, chapterQuery = {}) {
  if (!allowed.includes(name)) return;
  if (page) savePlace();
  else if (add) rememberPanel();
  if (scene) {
    stopInertia();
    cancelAnimationFrame(camAnim);
    releaseBranch();
    showKinPreview(null);
    dispose?.();
    dispose = scene = null;
  }
  if (dialog.open) dialog.close();
  page = fresh(name);
  if (!add) {
    const q = initial.searchParams;
    page.flat = q.get('plane') === '2d';
    page.sort = q.get('order') === 'family';
    page.group = Math.max(0, ['leah', 'rachel', 'bilhah', 'zilpah'].indexOf(q.get('mother')));
    page.tilt = page.name === 'sons' ? 1.525 : page.tilt;
    if (page.name === 'sons') page.yaw = (page.group * Math.PI) / 2;
    if (page.name === 'sons' && !page.flat && q.has('birth')) {
      page.lateral = true;
      page.birth = clamp((Number.parseInt(q.get('birth'), 10) || 1) - 1, 0, 11);
      page.group = families.findIndex((m) => m.ids.includes(sons[page.birth]));
      page.tilt = 0;
      page.yaw = angleForBirth();
    }
    page.step = clamp(parseInt(q.get('step'), 10) || 0, 0, 3);
    page.reigns = page.name === 'gap' && q.get('reigns') === '1';
    page.reveal = page.name === 'gap' && (page.reigns || q.get('reveal') === '1');
  }
  if (from) {
    if (name === 'sons') {
      if (sons.includes(from)) {
        page.lateral = true;
        page.birth = sons.indexOf(from);
        page.group = families.findIndex((m) => m.ids.includes(from));
        page.tilt = 0;
        page.yaw = angleForBirth();
      } else if (from === 'rachel') {
        page.group = 1;
        page.yaw = Math.PI / 2;
      }
    }
    if (name === 'ruth') page.step = Math.max(0, ruthTrail.indexOf(from));
    if (name === 'gap') page.reveal = true;
  }
  if (name === 'explore')
    page.ex = explore.parse(add ? new URLSearchParams(chapterQuery) : initial.searchParams, from);
  page.previous = add;
  view = {
    mode: '2d',
    id: null,
    atlas: false,
    ring: false,
    kings: false,
    kingsFilter: 'all',
    cam: originalCam(),
    depth: view.depth + Number(add),
  };
  writePlace(add);
  displayGuide(add);
}
function enter(id, mode = '2d', extras = {}) {
  move({ id, mode, ring: false, atlas: false, kings: false, selectedKing: null, atlasPath: null, ...extras });
}
function cover() {
  const horizon = document.querySelector('#field > .depth').outerHTML.replaceAll('haze', 'bookHaze');
  return `<div class="opening">${horizon}<div class="landDepth" aria-hidden="true"><div class="land land-far"></div><div class="land land-mid"></div><div class="land land-near"></div><div class="landMist"></div></div>
 <div class="overture"><div class="smallCaps"><i></i> Библейская родословная</div>
 <h1 tabindex="-1">От Адама <br>до Христа</h1>
 <p>Проследите путь от одной семьи к другой. Откройте имя, чтобы увидеть его место в родословии и прочитать стих.</p>
 <div class="coverActions"><button class="studyPrimary" data-go="tree">Древо 3D ${glyph('next', 20)}</button>
 <button class="textAction" data-go="line">${glyph('branch')} Схема 2D</button></div>
 </div>
 <div class="sky"><div class="skyAura" aria-hidden="true"></div><div class="orbit" tabindex="0" role="group" aria-label="Древо. Поверните его стрелками или проведите по кроне. Выберите имя для чтения."></div>
 <div class="drift">${glyph('turn', 17)} Поверните древо</div></div></div>
 <div class="bookIndex"><nav class="exhibits" aria-label="Разделы родословия">
 ${[
   [
     'data-go="kings"',
     portrait('david', 77),
     'Иудея и Израиль',
     'Царская династия',
     'Правления от Саула и Давида до плена',
   ],
   [
     'data-guide="explore" data-compare',
     portrait('abram', 77),
     'Люди и время',
     'Сравнить семьи',
     'Годы жизни, родство и современники',
   ],
   [
     'data-go="gospelTree"',
     portrait('jesus', 77),
     'Два Евангелия',
     'Матфей и Лука',
     'Две линии от Давида ко Христу',
   ],
 ]
   .map(
     ([action, art, tag, title, caption]) =>
       `<button ${action}><span class="coverArt">${art}</span><span class="coverChapter"><small>${tag}</small><strong>${title}</strong><span>${caption}</span></span>${glyph('right', 19)}</button>`,
   )
   .join('')}</nav>
 <nav class="coverNotes" aria-label="Заметки и разборы"><span>Разборы</span>${readingsIndex.map(([key, title]) => `<button data-guide="${key}">${title}</button>`).join('')}</nav></div>`;
}
function lesson() {
  const { name, flat, group, step, reveal, sort } = page;
  const k = readingsIndex.findIndex((r) => r[0] === name);
  const [, title, question, ref, no] = readingsIndex[k],
    next = readingsIndex[(k + 1) % 3];
  let art = '',
    article = '',
    tabs = '';
  if (k === 0) {
    tabs = `<button data-go="tree" class="fullTree" aria-label="Всё древо — общее древо поколений">${glyph('branch', 17)} <span>Всё древо</span></button>`;
    art = `${familyButtons(group)}${flat ? weave(group, sort) : `<div class="sky"><div class="medal">${meridian()}</div><div class="orbit" tabindex="0" role="group" aria-label="Четыре ветви. Влево и вправо — поворот. Вверх и вниз — выбор."></div><div class="birthStrip" ${page.lateral ? '' : 'hidden'}>${birthStrip(page.birth)}</div></div>`}
   <div class="transforms">${flat ? `<button data-plane="3d">${glyph('cube')} Крона</button><button data-sort aria-pressed="${sort}">${glyph('path')} ${sort ? 'В порядке рождения' : 'Собрать по матерям'}</button>` : `<button data-lift>${glyph('turn')} ${page.lateral ? 'По матерям' : 'По рождению'}</button><button data-plane="2d">${glyph('branch')} Два порядка</button>`}</div>`;
    article = page.lateral && !flat ? birthText(page.birth) : familyText(group);
  } else if (k === 1) {
    art = ruthPlate(step);
    article = ruthText(step);
  } else {
    art = '<div class="royalLand land"></div>' + (page.reigns ? thronePlate() : royalPlate(reveal));
    article = page.reigns ? throneText() : royalText(reveal);
    if (reveal)
      art +=
        '<div class="transforms"><button data-reigns aria-pressed="' +
        Boolean(page.reigns) +
        '">' +
        glyph(page.reigns ? 'branch' : 'crown') +
        (page.reigns ? ' Вернуться к поколениям' : ' Кто занимал престол?') +
        '</button></div>';
  }
  return `<div class="studyHead"><button data-back aria-label="Назад">${glyph('back')}<span>Назад</span></button><div><div class="smallCaps">${no}　·　${ref}</div><h1 tabindex="-1">${title}</h1></div>${tabs}</div>
 <div class="studyPair">
 <div class="studyArt">${art}</div>
 <div class="studyRead" tabindex="0" aria-label="Текст и пояснение">
 <div class="studyQuestion">${question}</div>
 <article aria-live="polite">${article}</article>${selfCheck()}
 <button class="continueReading" data-guide="${next[0]}"><small>Следующая глава</small>${next[1]} ${glyph('next', 19)}</button></div></div>`;
}
function displayGuide(focus = false) {
  orbit?.destroy();
  orbit = null;
  host.classList.add('studyOpen');
  reader.hidden = true;
  reader.dataset.name = '';
  reader.replaceChildren();
  document.body.classList.remove('space', 'detail', 'kingsMode', 'atlasMode');
  guide.hidden = false;
  guide.dataset.chapter = page.name;
  document.querySelector('.skip').href = '#bookGuide';
  guide.tabIndex = -1;
  host
    .querySelectorAll('#modes button')
    .forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        String(page.name === 'sons' && b.dataset.mode === (page.flat ? '2d' : '3d')),
      ),
    );
  explore.disconnect();
  guide.innerHTML = page.name === 'book' ? cover() : page.name === 'explore' ? explore.render() : lesson();
  if (page.name === 'explore') explore.mount();
  host.querySelector('[data-act=print]').title =
    page.name === 'book' ? 'Печать всех 13 листов' : 'Печать главы';
  document.title = guide.querySelector('h1').innerText.replace(/\s+/g, ' ') + ' · Родословие';
  const box = guide.querySelector('.orbit');
  if (box) orbit = orbitMount(box, page.name, page);
  if (focus) guide.querySelector('h1').focus(focusOptions);
  const details = guide.querySelector('.familyBalance details');
  if (details && page.balanceOpen) {
    details.open = true;
    details.querySelectorAll('.balanceDetails button')[page.balanceIndex]?.focus(focusOptions);
  }
  guide.scrollTop = page.scroll || 0;
  const read = guide.querySelector('.studyRead');
  if (read) read.scrollTop = page.column || 0;
}
function switchPlane(mode, trigger) {
  page.flat = mode === '2d';
  page.lateral = false;
  page.tilt = 1.525;
  page.yaw = (page.group * Math.PI) / 2;
  refresh(trigger);
  if (trigger?.isConnected) trigger.focus(focusOptions);
}
function refresh(b) {
  const sel = b?.getAttributeNames().find((s) => s.startsWith('data-'));
  const addr = sel && '[' + sel + '="' + CSS.escape(b.getAttribute(sel)) + '"]';
  page.scroll = guide.scrollTop;
  page.column = 0;
  page.checkOpen = !!guide.querySelector('.selfCheck')?.open;
  displayGuide();
  if (addr) guide.querySelector(addr)?.focus(focusOptions);
  savePlace();
}
function angleForBirth() {
  const f = families[page.group];
  const fraction = f.ids.indexOf(sons[page.birth]) / (f.ids.length - 1) - 0.5;
  return (page.group * Math.PI) / 2 + fraction * (f.ids.length > 2 ? 1.27 : 0.66) - 0.51;
}
function selectBirth(i) {
  if (i < 0 || i > 11) return;
  const strip = guide.querySelector('.birthStrip');
  const was = strip.contains(document.activeElement)
    ? [...strip.children].indexOf(document.activeElement)
    : -1;
  page.birth = i;
  page.group = families.findIndex((m) => m.ids.includes(sons[i]));
  page.yaw = angleForBirth();
  page.tilt = 0;
  guide.querySelector('article').innerHTML = birthText(i);
  strip.innerHTML = birthStrip(i);
  strip.hidden = false;
  if (was >= 0) (strip.children[was].disabled ? strip.children[1] : strip.children[was]).focus(focusOptions);
  guide
    .querySelectorAll('.geneTabs button')
    .forEach((b, k) => b.setAttribute('aria-pressed', String(k === page.group)));
  guide.querySelector('.studyRead').scrollTop = 0;
  orbit.fly(page.yaw, page.tilt);
  savePlace();
}
function toggleBirth(b) {
  page.lateral = !page.lateral;
  b.innerHTML = glyph('turn') + (page.lateral ? ' По матерям' : ' По рождению');
  guide.querySelector('.birthStrip').hidden = !page.lateral;
  if (page.lateral) {
    if (!families[page.group].ids.includes(sons[page.birth]))
      page.birth = sons.indexOf(families[page.group].ids[0]);
    selectBirth(page.birth);
  } else {
    page.tilt = 1.525;
    updateGroup(page.group);
  }
}
function updateGroup(group) {
  if (page.lateral && !page.flat) return selectBirth(sons.indexOf(families[group].ids[0]));
  page.group = group;
  page.yaw = (group * Math.PI) / 2;
  if (page.flat) {
    refresh(guide.querySelector('.geneTabs [data-group="' + group + '"]'));
    return;
  }
  orbit.fly(page.yaw, page.tilt);
  guide
    .querySelectorAll('[data-group]')
    .forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.group === group)));
  guide.querySelector('article').innerHTML = familyText(group);
  guide.querySelector('.studyRead').scrollTop = 0;
  savePlace();
}
function returnFromChapter() {
  if (page.name !== 'book' && page.previous && history.state?.study) history.back();
  else if (page.name !== 'book') begin('book');
  else if (page.previous) history.back();
}
guide.addEventListener('click', (e) => {
  const b = e.target.closest('button,[role=button]');
  if (!b) return;
  e.stopPropagation();
  const d = b.dataset;
  if (d.guide) return begin(d.guide, true, d.from, 'compare' in d ? { d: 'time' } : {});
  if (d.x) return explore.change(d.x, d.val, b);
  if ('back' in d) return returnFromChapter();
  if (d.enter) return enter(d.enter, d.dimension || (page.name === 'book' ? '3d' : '2d'));
  if (d.regal) return enter(null, '2d', { kings: true, selectedKing: d.regal, kingsFilter: 'all' });
  if (d.go === 'kings') return enter(null, '2d', { kings: true, kingsFilter: 'all' });
  if (d.go === 'gospelTree') return enter(null, '3d', { cam: { ...originalCam(), chapter: 1 } });
  if (d.go === 'tree') return enter(null, '3d');
  if (d.go === 'line') return enter(null);
  if (d.go === 'gap') return enter(null, '2d', { kings: true, kingsFilter: 'gap' });
  if ('group' in d) return updateGroup(+d.group);
  if ('lift' in d) return toggleBirth(b);
  if ('birth' in d) return selectBirth(Number(d.birth));
  if ('answer' in d) {
    page.answer = Number(d.answer);
    page.checkOpen = true;
    const box = guide.querySelector('.selfCheck');
    box.outerHTML = selfCheck();
    guide.querySelector('[data-answer="' + page.answer + '"]').focus(focusOptions);
    const area = guide.querySelector('.response');
    if (area.getBoundingClientRect().bottom > innerHeight) area.scrollIntoView({ block: 'nearest' });
    savePlace();
    return;
  }
  if ('reigns' in d) page.reigns = !page.reigns;
  if ('plane' in d) return switchPlane(d.plane, b);
  if ('step' in d) {
    page.step = Number(d.step);
    const direct = !!b.closest('.trail');
    refresh(b);
    if (!direct) guide.querySelector('article').scrollIntoView({ block: 'nearest' });
    return;
  }
  if ('sort' in d) page.sort = !page.sort;
  if ('reveal' in d) page.reveal = !page.reveal;
  refresh(b);
});
const readingLinks = {
  jacob: 'sons',
  leah: 'sons',
  rachel: 'sons',
  ruth: 'ruth',
  boaz: 'ruth',
  obed: 'ruth',
  jesse: 'ruth',
  david: 'ruth',
  joram: 'gap',
  uzziah: 'gap',
};
function sourceStudy(id) {
  const key = sources.anchors[id];
  const link =
    readingLinks[id] ||
    (sons.includes(id) ? 'sons' : id.startsWith('king:') && judahLine.includes(id.slice(5)) ? 'gap' : null);
  if (!key && !link) return '';
  const words = key
    ? `<details><summary>${glyph('book', 17)} Читать стих · ${escapeHTML(sources.passages[key][0])}</summary>${scripture(key)}<p class="studyNote">Ссылка из указателя имён. Имя в переводе может отличаться.</p></details>`
    : '';
  const next = link
    ? `<button data-guide="${link}" data-from="${id}">${readingsIndex.find((x) => x[0] === link)[2]} ${glyph('next', 16)}</button>`
    : '';
  return '<div class="sourceStudy">' + words + next + '</div>';
}
function startBook() {
  const requested = initial.searchParams.get('guide');
  if (allowed.includes(history.state?.study?.name)) {
    page = history.state.study;
    displayGuide();
  } else if (initial.searchParams.has('d')) begin('explore', false);
  else if (allowed.includes(requested)) begin(requested, false);
  else if (
    !initial.hash &&
    ![...initial.searchParams.keys()].some((k) =>
      ['person', 'mode', 'cluster', 'king', 'focus', 'story', 'atlasPath'].includes(k),
    ) &&
    !history.state?.folio?.depth
  )
    begin('book', false);
  else {
    writeState();
    draw();
  }
}

document.getElementById('reader').addEventListener(
  'toggle',
  (e) => {
    if (e.target.dataset.restoring && e.target.closest('.sourceStudy')) {
      delete e.target.dataset.restoring;
      return;
    }
    if (e.target.open && e.target.closest('.sourceStudy')) {
      const r = e.currentTarget.getBoundingClientRect(),
        box = e.target.getBoundingClientRect();
      e.currentTarget.scrollTop += Math.max(0, Math.min(box.top - r.top - 50, box.bottom - r.bottom + 18));
    }
  },
  true,
);
