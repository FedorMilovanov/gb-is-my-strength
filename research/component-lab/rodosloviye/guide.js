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
  if (!push && history.state?.readingPanel) return;
  if (!page) return;
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  if (page.name === 'explore') url.search = explore.url(page.ex);
  else if (page.name !== 'book') {
    url.searchParams.set('guide', page.name);
    if (page.name === 'sons') {
      url.searchParams.set('mother', motherKeys[page.group]);
      if (page.flat) url.searchParams.set('plane', '2d');
      if (page.sort) url.searchParams.set('order', 'family');
      if (page.lateral) url.searchParams.set('birth', page.birth + 1);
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
  // Only cards carry an active family lens. The cover and other chapters open the default view.
  const fromCard = !page && view.id && from && name === 'sons';
  if (fromCard && from === 'jacob' && motherKeys.includes(view.cam.layer)) from = view.cam.layer;
  page = fresh(name);
  if (fromCard) page.flat = view.mode === '2d';
  if (!add) {
    const q = initial.searchParams;
    page.flat = q.get('plane') === '2d';
    page.sort = q.get('order') === 'family';
    page.group = Math.max(0, motherKeys.indexOf(q.get('mother')));
    page.tilt = page.name === 'sons' ? 1.525 : page.tilt;
    if (page.name === 'sons') page.yaw = (page.group * Math.PI) / 2;
    if (page.name === 'sons' && /^(?:[1-9]|1[0-2])$/.test(q.get('birth')))
      focusSon(Number(q.get('birth')) - 1);
    page.step = clamp(parseInt(q.get('step'), 10) || 0, 0, 3);
    page.reigns = page.name === 'gap' && q.get('reigns') === '1';
    page.reveal = page.name === 'gap' && (page.reigns || q.get('reveal') === '1');
  }
  if (from) {
    if (name === 'sons') {
      if (sons.includes(from)) focusSon(sons.indexOf(from));
      else if (motherKeys.includes(from)) {
        page.group = motherKeys.indexOf(from);
        page.yaw = (page.group * Math.PI) / 2;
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
 <nav class="coverNotes" aria-label="Заметки и разборы"><span>Разборы</span><button data-rp="josephs" aria-haspopup="dialog">Схемы по стихам</button>${readingsIndex.map(([key, title]) => `<button data-guide="${key}">${title}</button>`).join('')}</nav></div>`;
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
    art = `${familyButtons(group)}${flat ? weave(group, sort, false, page.lateral ? sons[page.birth] : null) +
        '<div class="orderCaption">' + orderCaption() + '</div>' : `<div class="sky"><div class="medal">${meridian()}</div><div class="orbit" tabindex="0" role="group" aria-label="Четыре ветви. Влево и вправо — поворот. Вверх и вниз — выбор."></div><div class="birthStrip" ${page.lateral ? '' : 'hidden'}>${birthStrip(page.birth)}</div></div>`}
   <div class="transforms">${flat ? `<button data-plane="3d">${glyph('cube')} Крона</button><button data-sort aria-pressed="${sort}">${glyph('path')} ${sort ? 'В порядке рождения' : 'Собрать по матерям'}</button>` : `<button data-lift>${glyph('turn')} ${page.lateral ? 'По матерям' : 'По рождению'}</button><button data-plane="2d">${glyph('branch')} Два порядка</button>`}</div>`;
    article = page.lateral ? birthText(page.birth) : familyText(group);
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
  const printControl = host.querySelector('[data-act=print]');
  printControl.title = page.name === 'book' ? 'Печать всех ' + sheets.length + ' листов' : 'Печать главы';
  printControl.setAttribute('aria-label', printControl.title);
  document.title = guide.querySelector('h1').innerText.replace(/\s+/g, ' ') + ' · Родословие';
  const box = guide.querySelector('.orbit');
  if (box) orbit = orbitMount(box, page.name, page);
  if (focus) {
    const trigger = page.name === 'sons' && page.returnTo && guide.querySelector(page.returnTo);
    (trigger || guide.querySelector('h1')).focus(focusOptions);
    delete page.returnTo;
  }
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
  refresh(trigger);
  const target = trigger?.isConnected ? trigger : guide.querySelector('[data-plane]');
  target?.focus(focusOptions);
  if (!trigger?.isConnected) target?.scrollIntoView({ block: 'nearest' });
  else if (guide.scrollTop && page.lateral) {
    const current = guide.querySelector(page.flat ? '[data-trace][aria-pressed=true]' : '.stemName');
    current.scrollIntoView({ block: 'nearest' });
  }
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
function focusSon(i) {
  page.lateral = true;
  page.birth = i;
  page.group = families.findIndex((f) => f.ids.includes(sons[i]));
  page.yaw = angleForBirth();
  page.tilt = 0;
}
function selectBirth(i, keyboard = true) {
  if (!Number.isInteger(i) || i < 0 || i >= sons.length) return;
  focusSon(i);
  guide.querySelector('article').innerHTML = birthText(i);
  guide.querySelectorAll('.geneTabs button').forEach((b, k) =>
    b.setAttribute('aria-pressed', String(k === page.group)));
  guide.querySelector('.studyRead').scrollTop = 0;
  if (page.flat) {
    // The slot below the chart keeps the rows steady as the comparison changes.
    guide.querySelector('.weave').outerHTML = weave(page.group, page.sort, false, sons[i]);
    guide.querySelector('.orderCaption').innerHTML = orderCaption();
    if (keyboard) guide.querySelector('[data-trace="' + sons[i] + '"]').focus(focusOptions);
  } else {
    const strip = guide.querySelector('.birthStrip');
    const was = [...strip.children].indexOf(document.activeElement);
    strip.innerHTML = birthStrip(i);
    strip.hidden = false;
    guide.querySelector('[data-lift]').innerHTML = glyph('turn') + ' По матерям';
    if (was >= 0)
      (strip.children[was].disabled ? strip.children[1] : strip.children[was]).focus(focusOptions);
    orbit.fly(page.yaw, page.tilt);
  }
  savePlace();
}
function toggleBirth() {
  if (page.lateral) return updateGroup(page.group);
  const branch = families[page.group].ids;
  selectBirth(branch.includes(sons[page.birth]) ? page.birth : sons.indexOf(branch[0]));
}
function updateGroup(group) {
  if (page.lateral && !page.flat) {
    guide.querySelector('[data-lift]').innerHTML = glyph('turn') + ' По рождению';
    guide.querySelector('.birthStrip').hidden = true;
  }
  page.lateral = false;
  page.tilt = 1.525;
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
guide.addEventListener('keydown', (e) => {
  const button = e.target.closest('[data-trace]');
  if (!button || e.altKey || e.ctrlKey || e.metaKey) return;
  const rows = [...guide.querySelectorAll('.weave [data-trace]')];
  const i = rows.indexOf(button);
  const step = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: rows.length - 1 }[e.key];
  if (!Number.isInteger(step)) return;
  e.stopPropagation();
  e.preventDefault();
  selectBirth(sons.indexOf(rows[clamp(step, 0, rows.length - 1)].dataset.trace));
  document.activeElement.scrollIntoView({ block: 'nearest' });
});
guide.addEventListener('click', (e) => {
  const b = e.target.closest('button,[role=button],[data-strand]');
  if (!b) return;
  e.stopPropagation();
  const d = b.dataset;
  if (d.guide) return begin(d.guide, true, d.from, 'compare' in d ? { d: 'time' } : {});
  if (d.x) return explore.change(d.x, d.val, b);
  if ('back' in d) return returnFromChapter();
  if (page.name === 'sons') {
    if (d.tip) {
      selectBirth(sons.indexOf(d.tip));
      guide.querySelector('.birthFocus').focus(focusOptions);
      return;
    }
    if (d.trace || d.strand) return selectBirth(sons.indexOf(d.trace || d.strand), !e.detail);
    if ('verses' in d || 'up' in d) {
      const target = 'verses' in d ? guide.querySelector('.pairTitle h2') :
        guide.querySelector(page.flat ? '[data-trace][aria-pressed=true]' : '.birthFocus');
      target.focus(focusOptions);
      if ('verses' in d) {
        guide.querySelector('.studyRead').scrollTop = 0;
        guide.querySelector('.studyRead').scrollIntoView({ block: 'start' });
      } else {
        guide.querySelector('.studyArt').scrollIntoView({ block: 'start' });
        target.scrollIntoView({ block: 'nearest' });
      }
      savePlace();
      return;
    }
    if ('group' in d && b.closest('.pairTitle')) {
      updateGroup(page.group);
      const tab = guide.querySelector('.geneTabs [aria-pressed=true]');
      tab.focus(focusOptions);
      tab.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (d.enter || 'house' in d) {
      const mode = page.flat ? '2d' : '3d';
      // Restore the exact originating action, including a tap which never received focus.
      if ('house' in d) {
        page.returnTo = '[data-house]';
        const layer = families[page.group].key || '';
        return enter('jacob', mode, { familyOnly: true, cam: { ...originalCam(), layer } });
      }
      const region = ['orderCaption', 'birthStrip', 'childLinks', 'readActions', 'orbit']
        .find((name) => b.closest('.' + name));
      if (region) page.returnTo = region === 'orbit' ? '.stemName' : '.' + region + ' [data-enter="' + d.enter + '"]';
      if (b.closest('.childLinks')) page.birth = sons.indexOf(d.enter);
      return enter(d.enter, mode);
    }
  }
  if (d.enter) return enter(d.enter, d.dimension || (page.name === 'book' ? '3d' : '2d'));
  if (d.regal) return enter(null, '2d', { kings: true, selectedKing: d.regal, kingsFilter: 'all' });
  if (d.go === 'kings') return enter(null, '2d', { kings: true, kingsFilter: 'all' });
  if (d.go === 'gospelTree') return enter(null, '3d', { cam: { ...originalCam(), chapter: 1 } });
  if (d.go === 'tree') return enter(null, '3d');
  if (d.go === 'line') return enter(null);
  if (d.go === 'gap') return enter(null, '2d', { kings: true, kingsFilter: 'gap' });
  if ('group' in d) return updateGroup(+d.group);
  if ('lift' in d) return toggleBirth();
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
function sonsEntry(label, cls) {
  const button = (from, caption) =>
    `<button class="${cls}" data-guide="sons" data-from="${from}">${caption} ${icon('book', 17)}</button>`;
  if (view.cam.layer !== 'unknown') return button('jacob', label);
  // One missing-parent filter in the graph spans two different verses.
  return families.filter((f) => !f.key)
    .map((f) => button(motherKeys[families.indexOf(f)], f.name + ' · ' + sources.passages[f.keyVerse][0])).join('');
}
// The printed notes and on-screen reader share the same ordered references.
function studyKeys(id) {
  const related = {
    jesus: ['MAT.1.16'], arphaxad: ['GEN.10.24'], cainan_2: ['GEN.10.24', 'LUK.3.35'], shelah: ['GEN.10.24', 'LUK.3.35', 'LUK.3.36'],
    japheth: ['GEN.10.2', 'GEN.10.4'], reuben: ['1CH.5.1', '1CH.5.2'],
    phinehas: ['NUM.25.13', 'PSA.105.30', 'PSA.105.31'],
    enoch: ['GEN.5.24'], jesse: ['ISA.11.1'], bathsheba: ['MAT.1.6'],
    issachar: ['GEN.49.14', 'GEN.49.15'], zebulun: ['GEN.49.13'], dan: ['GEN.49.16', 'GEN.49.17'],
    gad: ['GEN.49.19'], asher: ['GEN.49.20'], naphtali: ['GEN.49.21'],
    shem: ['GEN.10.22'], aaron: ['EXO.6.20', 'EXO.6.23'], kohath: ['EXO.6.18'], amram: ['EXO.6.20'],
  };
  return [...new Set([...(related[id] || []), sources.anchors[id]])].filter(k => sources.passages[k]);
}
function sourceStudy(id) {
  const key = sources.anchors[id];
  const link =
    readingLinks[id] ||
    (sons.includes(id) ? 'sons' : id.startsWith('king:') && judahLine.includes(id.slice(5)) ? 'gap' : null);
  if (!key && !link) return '';
  const words = studyKeys(id).map((k) => {
    const topic = id === 'jesus' ? (k === 'MAT.1.16' ? 'Родословие' : 'Пророчество') : 'Читать стих';
    const note = topic === 'Читать стих' && k === key ? '<p class="studyNote">Ссылка из указателя имён. Имя в переводе может отличаться.</p>' : '';
    return `<details><summary>${glyph('book', 17)} ${topic} · ${escapeHTML(sources.passages[k][0])}</summary>${scripture(k)}${note}</details>`;
  }).join('');
  const next = id === 'jacob' && view.cam.layer === 'unknown'
    ? sonsEntry('', '')
    : link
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
