const $ = (q) => document.querySelector(q);
const stage = $('#stage'),
  reader = $('#reader'),
  dialog = $('#dialog');
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const focusOptions = { preventScroll: true };
const pref = matchMedia('(prefers-color-scheme: dark)');

const ownTheme = () => {
  try {
    return localStorage.getItem('gb-folio-theme');
  } catch {
    return null;
  }
};
let theme = ownTheme() || (pref.matches ? 'dark' : 'light');
let allPrint = false,
  world,
  dispose,
  scene,
  view,
  modal,
  raf,
  clickOff = false;

const originalCam = () => ({ z: 1, x: 0, y: 0, yaw: 0, tilt: 0.1, chapter: 0 });
function readState() {
  const q = new URLSearchParams(location.search);
  const id = known(q.get('person') || q.get('focus'));
  const cluster = q.get('cluster');
  const familyHints = new Map([
    ['abraham-family', 'abram'],
    ['family', 'abram'],
    ['house-of-david', 'david'],
    ['levites', 'levi'],
    ['nations', 'noah'],
  ]);
  const person = id || familyHints.get(cluster) || null;
  const ring = !person && ['tribes-12', 'twelve-tribes', 'tribes'].includes(cluster);
  const mode = !ring && q.get('mode') === '3d' ? '3d' : '2d';
  const cam = originalCam();
  if (mode === '3d' && !person && q.get('compare') === 'gospels') {
    cam.chapter = 1;
    cam.position = clamp(parseInt(q.get('step') || '1', 10) || 0, 0, 42);
  }
  if (person && mode === '3d' && layersFor(person).has(q.get('layer'))) cam.layer = q.get('layer');
  return { id: person, mode, ring, cam, depth: 0 };
}
function writeState(push = false) {
  const url = new URL(location.href);
  const set = (k, v) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
  set('person', view.id);
  set('mode', view.mode === '3d' ? '3d' : '');
  set('cluster', view.ring ? 'tribes-12' : null);
  set('layer', view.cam.layer);
  set('story', null);
  set('compare', view.cam.chapter ? 'gospels' : null);
  set('step', view.cam.chapter ? String(view.cam.position ?? 1) : null);
  if (url.searchParams.has('focus')) set('focus', view.id ? book[view.id].uid : null);
  try {
    history[push ? 'pushState' : 'replaceState']({ folio: view }, '', url);
  } catch {
    history[push ? 'pushState' : 'replaceState']({ folio: view }, '');
  }
}
function move(data, push = true) {
  if (dialog.open && modal === 'storybook') {
    history.replaceState(
      {
        folio: view,
        story: dialog.dataset.story,
        scroll: dialog.scrollTop,
        episode: [...dialog.querySelectorAll('details')].findIndex((x) => x.open),
      },
      '',
    );
  }
  if (dialog.open && modal === 'thread') {
    history.replaceState(
      { folio: view, thread: Number(dialog.dataset.thread), scroll: dialog.scrollTop },
      '',
    );
  }
  if (dialog.open && modal === 'spread') {
    history.replaceState(
      {
        folio: view,
        sheet: Number(dialog.dataset.sheet),
        scroll: dialog.querySelector('.sheetScroll').scrollLeft,
      },
      '',
    );
  }
  if (dialog.open) dialog.close();
  view = { ...view, ...data, cam: data.cam || originalCam(), depth: view.depth + Number(push) };
  writeState(push);
  draw(true);
}
function back() {
  if (dialog.open) return dialog.close();
  if (view.depth) history.back();
  else move({ id: null, ring: false }, false);
}
addEventListener('popstate', () => {
  if (dialog.open) dialog.close();
  view = history.state?.folio || readState();
  draw(true);
  if (history.state?.story) {
    storybook(history.state.story, history.state.episode);
    dialog.scrollTop = history.state.scroll;
  }
  if (Number.isInteger(history.state?.thread)) {
    openThread(history.state.thread);
    dialog.scrollTop = history.state.scroll;
  }
  if (Number.isInteger(history.state?.sheet)) {
    openSpread(history.state.sheet);
    dialog.querySelector('.sheetScroll').scrollLeft = history.state.scroll || 0;
  }
});
const button = (act, k, name) =>
  '<button data-act="' + act + '" title="' + name + '" aria-label="' + name + '">' + icon(k) + '</button>';
function tint() {
  document.documentElement.dataset.theme = theme;
  const b = $('[data-act=theme]');
  b.innerHTML = icon(theme === 'light' ? 'moon' : 'sun', 21);
  b.title = theme === 'light' ? 'Тёмная тема' : 'Светлая тема';
  b.setAttribute('aria-label', b.title);
}
function draw(changed = false) {
  const { id, mode, ring } = view;
  const has = id ? index.get(id) : [];
  const keys =
    (has.some((t) => !verified(t.e)) ? '<span class="key pending">Ожидает сверки</span>' : '') +
    (has.some((t) => interpretation(t.e)) ? '<span class="key pending">Толкование</span>' : '') +
    (has.some((t) => t.e.kind === 'legal-parent')
      ? '<span class="key legalKey">Законное отцовство</span>'
      : '') +
    (has.some((t) => t.e.kind === 'spouse') ? '<span class="key married">Супруги</span>' : '');

  if (dispose) {
    dispose();
    dispose = scene = null;
  }
  const space = mode === '3d';
  document.body.classList.toggle('space', space);
  document.body.classList.toggle('detail', !!id);
  document
    .querySelectorAll('#modes button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  reader.hidden = !id;
  if (!id) reader.replaceChildren();
  if (id && reader.dataset.name !== id) {
    reader.innerHTML = essay(id);
    reader.scrollTop = 0;
  }
  reader.dataset.name = id || '';
  const head = id
    ? title(id)
    : ring
      ? 'Двенадцать сыновей'
      : space
        ? view.cam.chapter
          ? 'Матфей и Лука'
          : 'Древо поколений'
        : 'От Адама до Христа';
  const tag = id
    ? space
      ? 'Семья в пространстве'
      : 'Ближайшее родство'
    : ring
      ? 'Иаков · Бытие 35'
      : space
        ? view.cam.chapter
          ? 'От Давида до Христа'
          : 'От Адама до Христа'
        : 'Библейская родословная';
  $('#mast').innerHTML =
    (id || ring
      ? '<button class="back" data-act="back" aria-label="Назад">' +
        icon('back') +
        '<span>Назад</span></button>'
      : '') +
    '<div class="eyebrow">' +
    tag +
    '</div><h1>' +
    head +
    '</h1>';
  document.title = head + ' · Родословие';
  $('#legend').innerHTML = space
    ? ''
    : ring
      ? '<span>Иаков и его сыновья · Быт 35:22–26</span>'
      : id
        ? keys
        : '<span class="key">Избранная линия</span><button data-act="sheets">' +
          icon('book', 16) +
          ' Все ' +
          people.length +
          ' имён на схеме</button><button data-act="info">Условные знаки ' +
          icon('info', 15) +
          '</button>';
  $('#lens').innerHTML =
    '<div class="lensbar">' +
    (space ? button('left', 'prev', 'Повернуть влево') + button('right', 'next', 'Повернуть вправо') : '') +
    button('minus', 'minus', 'Отдалить') +
    button('plus', 'plus', 'Приблизить') +
    button('reset', 'reset', 'Исходный вид') +
    '</div>';
  const nav = [
    ['home', 'branch', 'Обзор'],
    ['ring', 'ring', 'Сыновья Иакова'],
    ['gospel', 'book', 'Матфей и Лука'],
    ['path', 'path', 'Найти родство'],
    ['index', 'list', 'Все имена'],
  ];
  $('#chapters').innerHTML = nav
    .map(
      ([a, i, n], k) =>
        '<button data-act="' +
        a +
        '" aria-current="' +
        Boolean(!id && ((!ring && !k) || (ring && k === 1))) +
        '">' +
        icon(i, 20) +
        '<span>' +
        n +
        '</span></button>',
    )
    .join('');
  if (id && space) familyKey(id, view.cam);
  const w = stage.clientWidth,
    h = stage.clientHeight;
  if (!w || !h) return;
  if (space) {
    scene = sculpture(stage, w, h, id, view.cam, theme);
    dispose = scene.dispose;
    world = null;
  } else {
    stage.innerHTML =
      '<div class="world">' + (id ? family(w, h, id) : ring ? fan(w, h) : overview(w, h)) + '</div>';
    world = stage.firstElementChild;
    paint();
  }
  if (changed) {
    $('#status').textContent = head;
    if (id) reader.querySelector('h2').focus(focusOptions);
    else stage.focus(focusOptions);
  }
}
function paint() {
  const c = view.cam;
  if (world) world.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px) scale(' + c.z + ')';
  if (scene) scene.paint();
}
function zoom(f, px = 0, py = 0) {
  const c = view.cam;
  const z = clamp(c.z * f, 0.63, 4);
  if (!scene) {
    c.x = px + ((c.x - px) * z) / c.z;
    c.y = py + ((c.y - py) * z) / c.z;
  }
  c.z = z;
  paint();
  writeState();
}
function personButton(id, prefix = '') {
  return (
    '<button class="entry" data-person="' +
    id +
    '"><span>' +
    prefix +
    title(id) +
    '</span><small>' +
    escapeHTML(book[id].first) +
    '</small>' +
    icon('right', 16) +
    '</button>'
  );
}
function evidence(e) {
  const statusClass = conflict(e) || !verified(e) ? 'wait' : interpretation(e) ? 'interpret' : 'checked';
  return '<span class="' + statusClass + '">' + status(e) + '</span>';
}
function proof(e) {
  const witnesses = [...new Set(e.textualAssertions.flatMap((t) => [t.fromRef, t.toRef]))];
  const refs = escapeHTML(
    e.evidence.refs.join(' · ') || (witnesses.length ? 'Порядок в тексте · ' + witnesses.join(' · ') : ''),
  );
  const detail = conflict(e)
    ? 'В этом срезе смешаны два Нахора. В Быт 22:20–23 назван брат Авраама. Связь исключена из путей.'
    : e.note || (!verified(e) ? 'Редакторы ещё не сверили основание этой связи.' : '');
  return (
    '<div class="proof">' +
    (refs ? '<b>' + refs + '</b>' : '') +
    (detail ? '<p>' + escapeHTML(detail) + '</p>' : '') +
    '</div>'
  );
}
function essay(id) {
  const p = book[id],
    he = p.name.he || p.name.greek;
  const links = index
    .get(id)
    .slice()
    .sort((a, b) => Number(a.e.from === id) - Number(b.e.from === id));
  const body = reading(id);
  const sequence = sequences.map((line) => occurrence(line, id)).filter(Boolean);
  const mt = p.chronology?.mt;
  return (
    '<div class="capline"><span class="caps">О человеке</span><button class="iconbtn" data-act="back" aria-label="Вернуться">' +
    icon('close') +
    '</button></div>' +
    '<h2 tabindex="-1">' +
    title(id) +
    '</h2>' +
    (he ? '<div class="original" dir="auto">' + escapeHTML(he) + '</div>' : '') +
    '<p class="story">' +
    escapeHTML(body) +
    '</p><p class="refs">' +
    escapeHTML(p.ref) +
    '</p>' +
    (episodes[id]
      ? '<button class="storyLink" data-story="' +
        id +
        '">' +
        icon('book', 18) +
        ' Читать историю ' +
        icon('right', 16) +
        '</button>'
      : '') +
    (mt?.lifespan ? '<p class="chrono">Лет жизни по масоретскому тексту · ' + mt.lifespan + '</p>' : '') +
    (id === 'jacob'
      ? '<button class="action" data-act="ring">Круг двенадцати сыновей ' + icon('ring') + '</button>'
      : '') +
    '<button class="action" data-sheet="' +
    sheets.findIndex((s) => s.cells.has(id)) +
    '">Открыть на полном листе ' +
    icon('book') +
    '</button>' +
    '<button class="action" data-act="path">Проследить родство ' +
    icon('path') +
    '</button>' +
    '<h3>Семейные связи</h3>' +
    links
      .map(
        ({ id: b, e }) =>
          '<div class="kin">' +
          personButton(b, '<em>' + label(e, b) + '</em>') +
          '<details><summary>' +
          evidence(e) +
          ' · основание</summary>' +
          proof(e) +
          '</details></div>',
      )
      .join('') +
    (sequence.length
      ? '<button class="action" data-act="gospel">В евангельских перечнях ' + icon('book') + '</button>'
      : '') +
    (p.disputed?.positions?.length
      ? '<details><summary>Разные толкования</summary>' +
        p.disputed.positions
          .map((x) => '<p>' + escapeHTML(x.view) + ' ' + escapeHTML(x.evidence) + '</p>')
          .join('') +
        '</details>'
      : '')
  );
}
function modalOpen(label, html, type) {
  modal = type;
  dialog.className = type;
  dialog.innerHTML =
    '<div class="capline"><h2 id="modalHeading">' +
    label +
    '</h2><button class="iconbtn" data-act="close" aria-label="Закрыть">' +
    icon('close', 22) +
    '</button></div><div class="scroll">' +
    html +
    '</div>';
  if (!dialog.open) {
    dialog.showModal();
  }
  dialog.scrollTop = 0;
  dialog.querySelector('input,button[data-act=close]')?.focus(focusOptions);
}
function search(path = false, all = false, from = view.id || 'abram') {
  const placeholder = path ? 'К кому провести путь?' : 'Имя или место Писания';
  modalOpen(
    path ? 'Проследить родство' : all ? 'Указатель имён' : 'Поиск по родословию',
    (path
      ? '<div class="route-start">Отправная точка <button data-change="' +
        from +
        '">' +
        title(from) +
        ' ↕</button></div>'
      : '') +
      '<input type="search" aria-label="' +
      placeholder +
      '" placeholder="' +
      placeholder +
      '"><div id="results"></div>',
    path ? 'journey' : 'search',
  );
  const input = dialog.querySelector('input');
  const render = () => {
    const results = findPeople(input.value).filter((p) => !path || p.id !== from);
    const items =
      !all && !input.value
        ? [
            ...new Set([...anchors, 'ruth', 'moses', 'mary', 'joseph_nt', 'aaron', 'judah', 'solomon']),
          ].filter((x) => !path || x !== from)
        : results.map((p) => p.id);
    const heading = document.createElement('p');
    heading.className = 'caps';
    heading.textContent = input.value || all ? 'Имен · ' + results.length : 'Быстрый переход';
    const list = $('#results');
    list.replaceChildren(heading);
    const fragment = document.createDocumentFragment();
    for (const id of items) {
      const b = document.createElement('button');
      b.className = 'entry';
      if (path) {
        b.dataset.from = from;
        b.dataset.to = id;
      } else b.dataset.person = id;
      const name = document.createElement('span'),
        ref = document.createElement('small');
      name.textContent = book[id].name.ru;
      ref.textContent = book[id].first;
      b.append(name, ref);
      b.insertAdjacentHTML('beforeend', icon('right', 16));
      fragment.append(b);
    }
    if (!items.length) fragment.append('Совпадений нет. Попробуйте часть имени.');
    list.append(fragment);
  };
  input.addEventListener('input', render);
  render();
  input.focus();
}
function chooseLayer() {
  const groups = layersFor(view.id);
  const options = [...groups]
    .map(
      ([key, ids]) =>
        '<button class="layerChoice" data-layer="' +
        key +
        '"><strong>' +
        layerName(key) +
        ' · ' +
        ids.length +
        '</strong><span>' +
        ids.map(short).join(', ') +
        '</span></button>',
    )
    .join('');
  modalOpen(
    'Второй родитель',
    '<p>Поверните древо, чтобы увидеть ветви на разной глубине. Можно оставить одну из них. Группа «Нет записи» включает детей, у которых второй родитель в срезе не указан.</p>' +
      options +
      '<button class="action" data-layer="">Вернуть все ветви ' +
      icon('branch') +
      '</button>',
    'info',
  );
}
function pathway(a, b) {
  const path = route(a, b);
  if (!path) {
    modalOpen('Разрыв в данных', '<p>Подтверждённый переход между семьями отсутствует.</p>', 'journey');
    return;
  }
  modalOpen(
    'Путь между именами',
    '<p>Один из кратчайших путей в семейном графе. Пунктиром отмечены несверенные связи. Супружество и законное отцовство показаны отдельно. Порядок в перечне может пропускать поколения.</p>' +
      personButton(a) +
      path
        .map(
          ({ id, e }) =>
            '<div class="step ' +
            (!verified(e) ? 'dashed' : '') +
            '"><b>' +
            label(e, id) +
            '</b> · ' +
            evidence(e) +
            proof(e) +
            '</div>' +
            personButton(id),
        )
        .join('') +
      '<button class="action" data-act="path">Другой путь</button>',
    'journey',
  );
}
function gospel(source = false) {
  modalOpen(
    'Матфей и Лука',
    '<p>После Давида Матфей называет Соломона, а Лука — Нафана. В Лк 3:23 стоят имена Иосифа и Илия. Связь через Марию относится к толкованию.</p>' +
      '<button class="action" data-act="' +
      (source ? 'parallel' : 'source') +
      '">' +
      (source ? 'Сопоставить от Давида' : 'Открыть в порядке Писания') +
      icon('book') +
      '</button><div class="twins">' +
      sequences
        .map((l, i) => {
          let items = [...l.occurrences];
          if (!source) {
            if (i) items.reverse();
            items = items.slice(items.findIndex((t) => t.sourcePersonId === 'david'));
          }
          return (
            '<section><h3>' +
            l.sourceRef +
            '</h3><p>' +
            (source
              ? i
                ? 'От Иисуса к Адаму'
                : 'От Авраама ко Христу'
              : i
                ? 'От Давида · обратный порядок'
                : 'От Давида · прямой порядок') +
            '</p>' +
            items
              .map(
                (x) =>
                  '<button class="occur" data-person="' +
                  x.sourcePersonId +
                  '"><span>' +
                  escapeHTML(source ? x.sourceForm : x.name) +
                  '</span><small>' +
                  escapeHTML(x.ref) +
                  '</small></button>',
              )
              .join('') +
            '</section>'
          );
        })
        .join('') +
      '</div><p>' +
      escapeHTML(sequences[1].notes.at(-1)) +
      '</p>',
    'gospel',
  );
}
function explain() {
  modalOpen(
    'Как читать древо',
    '<p>В этом срезе ' +
      people.length +
      ' имён и ' +
      edges.length +
      ' семейных связей. Из них ' +
      edges.filter(verified).length +
      ' прошли редакционную сверку, включая отдельно обозначенное толкование. Остальные ожидают сверки.</p><h3>Схема</h3><p>Золотая линия соединяет избранные имена через поколения. Нажмите на число или многоточие, чтобы раскрыть промежуточный ряд. У Давида линия делится на два евангельских перечня. Порядок имён сам по себе не доказывает прямое отцовство.</p><p>В семье сплошная линия означает сверенную связь. Пунктир требует сверки или оговорки. Штрих с точкой обозначает брак. Точные основания раскрываются в разделе «Семейные связи».</p><h3>Древо</h3><p>Поверните древо, чтобы разделить ветви, которые перекрываются спереди. Высота передаёт порядок ветвления. Даты на древе не показаны. Выберите имя для разбора семьи. В верхней части медная ветвь ведёт по Матфею, бирюзовая — по Луке. У сыновей Иакова синим показана ветвь Лии, зелёным — Рахили. Охра отмечает группу без указания матери в этом срезе. Повторное нажатие на название группы возвращает все ветви. Эти цвета различают ветви внутри конкретной семьи. Статус сверки указан в основаниях связей. Полный состав доступен через указатель.</p><h3>Управление</h3><p>Колесо или два пальца меняют масштаб. Стрелки перемещают сцену. Клавиша / открывает поиск, Esc возвращает назад. Печать даёт плоскую схему текущей семьи.</p><p>Гравюры и иллюстрации — художественные образы. Текст в «Историях» — авторский пересказ по указанным местам Писания. Сведения о людях и основания связей приведены по данным проекта. Ветви показывают только семьи, представленные в срезе.</p><button class="action" data-act="print">Печатать схему ' +
      icon('print') +
      '</button>',
    'info',
  );
}
function printSheet() {
  allPrint = dialog.open && modal === 'spread';
  if (dialog.open) dialog.close();
  window.print();
}
addEventListener('beforeprint', () => {
  if (allPrint || (dialog.open && modal === 'spread')) {
    $('#paper').className = 'fullPrint';
    $('#paper').innerHTML = sheets
      .map(
        (s, i) =>
          '<section class="spreadPage"><div class="pageHead"><span>Книга родов</span><span>Библейское родословие</span><span>Лист ' +
          (i + 1) +
          ' из ' +
          sheets.length +
          '</span></div><h2>' +
          s.name +
          '</h2><p>' +
          s.caption +
          '</p>' +
          sheetGraphic(s) +
          '<p>Пунктир — связь ожидает сверки или требует оговорки. Штрих с точкой — брак. Зелёная линия — материнская.</p><div class="pageFoot"><span>' +
          (i ? '‹ ' + sheets[i - 1].name : 'От Адама до Христа') +
          '</span><span>' +
          (sheets[i + 1] ? sheets[i + 1].name + ' ›' : 'Конец родословия') +
          '</span></div></section>',
      )
      .join('');
    return;
  }
  const { id, ring } = view;
  $('#paper').innerHTML =
    '<h1>' +
    (id ? title(id) : ring ? 'Двенадцать сыновей Иакова' : 'От Адама до Христа') +
    '</h1><div id="printgraph">' +
    (id ? family(1020, 490, id) : ring ? fan(1020, 490) : overview(1020, 490)) +
    '</div>' +
    '<p>' +
    (id
      ? escapeHTML(book[id].ref) + ' · Пунктир — ожидает сверки или толкование. Штрих с точкой — брак.'
      : 'Цифра между именами показывает число промежуточных имён. Евангельские перечни отражают порядок текста. Пунктир — связь с оговоркой или в ожидании сверки.') +
    '</p>' +
    (id
      ? '<section><h2>' +
        title(id) +
        '</h2><p>' +
        escapeHTML(reading(id)) +
        '</p>' +
        index
          .get(id)
          .map(
            (t) =>
              '<p><b>' +
              label(t.e, t.id) +
              ' · ' +
              title(t.id) +
              '</b> — ' +
              status(t.e) +
              ' ' +
              escapeHTML(t.e.evidence.refs.join(', ')) +
              '</p>',
          )
          .join('') +
        '</section>'
      : '');
});
addEventListener('afterprint', () => {
  allPrint = false;
  $('#paper').className = '';
  $('#paper').replaceChildren();
});
function action(a) {
  const c = view.cam;
  switch (a) {
    case 'stories':
      return storybook(episodes[view.id] ? view.id : 'abram');
    case 'search':
      return search();
    case 'index':
      return search(false, true);
    case 'sheets':
      return openSpread();
    case 'print':
      return printSheet();
    case 'back':
      return back();
    case 'home':
      return move({ id: null, ring: false });
    case 'ring':
      return move({ mode: '2d', id: null, ring: true });
    case 'close':
      return dialog.close();
    case 'gospel':
    case 'parallel':
      return gospel();
    case 'source':
      return gospel(true);
    case 'path':
      return search(true);
    case 'info':
      return explain();
    case 'theme':
      theme = theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('gb-folio-theme', theme);
      } catch {}
      tint();
      draw();
      return;
    case 'leaves':
      c.bare = !c.bare;
      draw();
      writeState();
      $('.leaves').focus(focusOptions);
      return;
    case 'above':
      c.tilt = c.tilt > 0.75 ? 0.1 : 1.27;
      break;
    case 'layers':
      return chooseLayer();
    case 'reset':
      return move({ cam: { ...originalCam(), chapter: c.chapter } }, false);
    case 'plus':
      return zoom(1.24);
    case 'minus':
      return zoom(1 / 1.24);
    case 'left':
      c.yaw -= Math.PI / 6;
      break;
    case 'right':
      c.yaw += Math.PI / 6;
      break;
  }
  paint();
  writeState();
}
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('button,[role=button]');
  if (!el && scene && ev.target === stage && !clickOff) {
    const rect = stage.getBoundingClientRect();
    const person = scene.pick(ev.clientX - rect.left, ev.clientY - rect.top);
    if (person && person !== view.id) return move({ id: person, ring: false });
  }
  if (!el || (clickOff && stage.contains(el))) return;
  const d = el.dataset;
  if (d.story) return storybook(d.story);
  if (d.branch) {
    move({ cam: { ...originalCam(), layer: view.cam.layer === d.branch ? '' : d.branch } }, false);
    document.querySelectorAll('.branchKey button').forEach((button) => {
      if (button.dataset.branch === d.branch) button.focus(focusOptions);
    });
    return;
  }
  if (d.layer !== undefined) return move({ cam: { ...originalCam(), layer: d.layer } }, false);
  if (d.sheet !== undefined) return openSpread(+d.sheet);
  if (d.act) return action(d.act);
  if (d.space !== undefined) {
    move({ cam: { ...originalCam(), chapter: Number(d.space) } }, false);
    return;
  }
  if (d.mode && d.mode !== view.mode)
    return move({ mode: d.mode, ring: false, id: view.ring ? 'jacob' : view.id }, false);
  if (d.person && known(d.person)) {
    if (view.id === d.person && dialog.open) return dialog.close();
    if (view.id === d.person && !dialog.open) {
      reader.querySelector('h2').focus(focusOptions);
      reader.scrollTop = 0;
      return;
    }
    return move({ id: d.person, ring: false });
  }
  if (d.to) return pathway(d.from, d.to);
  if (d.change) {
    search(false, true);
    $('#modalHeading').textContent = 'От кого начать?';
    $('#results').addEventListener('click', (event) => {
      const name = event.target.closest('button')?.dataset.person;
      if (name) {
        event.stopPropagation();
        search(true, false, name);
      }
    });
    return;
  }
  if (d.run !== undefined) return openThread(+d.run);
});
// A restored chapter, branch or plate is a return target only while its dialog remains open.
dialog.addEventListener('close', () => {
  const prior = history.state;
  if (!dialog.open && (prior?.story || Number.isInteger(prior?.thread) || Number.isInteger(prior?.sheet))) {
    writeState();
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      dialog.close();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('[role=button]') && [' ', 'Enter'].includes(e.key)) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return;
  }
  if (e.target.matches('input,textarea,select')) {
    if (e.key === 'Enter') $('#results button')?.click();
    return;
  }
  if (e.key === '/' && !dialog.open) {
    e.preventDefault();
    search();
    return;
  }
  if (e.key === 'Escape' && !dialog.open && (view.id || view.ring)) {
    e.preventDefault();
    back();
    return;
  }
  if (!stage.contains(e.target) || e.target.closest('.stepper')) return;
  if (e.key === '+' || e.key === '=') return zoom(1.2);
  if (e.key === '-') return zoom(1 / 1.2);
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const c = view.cam,
      dx = (e.key === 'ArrowRight') - (e.key === 'ArrowLeft'),
      dy = (e.key === 'ArrowDown') - (e.key === 'ArrowUp');
    if (scene) {
      c.yaw += dx * 0.25;
      c.tilt = clamp(c.tilt + dy * 0.1, -0.5, 1.22);
    } else {
      c.x += dx * 32;
      c.y += dy * 32;
    }
    paint();
    writeState();
  }
});
const fingers = new Map();
let gesture;
const point = () => {
  const [a, b] = fingers.values(),
    r = stage.getBoundingClientRect();
  return {
    x: (b ? (a.x + b.x) / 2 : a.x) - r.left - r.width / 2,
    y: (b ? (a.y + b.y) / 2 : a.y) - r.top - r.height / 2,
    span: b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0,
  };
};
stage.addEventListener('pointerdown', (e) => {
  if (e.button || e.target.closest('.stepper,.exhibit')) return;
  fingers.set(e.pointerId, e);
  gesture = point();
  clickOff = fingers.size > 1;
});
stage.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, e);
  const p = point(),
    dx = p.x - gesture.x,
    dy = p.y - gesture.y;
  if (!clickOff && Math.hypot(dx, dy) < 4) return;
  clickOff = true;
  if (stage.hasPointerCapture(e.pointerId) === false) stage.setPointerCapture(e.pointerId);
  const c = view.cam;
  if (p.span && gesture.span) zoom(p.span / gesture.span, gesture.x, gesture.y);
  if (scene && !p.span) {
    c.yaw += dx * 0.009;
    c.tilt = clamp(c.tilt + dy * 0.006, -0.55, 1.3);
  } else {
    c.x += dx;
    c.y += dy;
  }
  gesture = p;
  paint();
});
for (const event of ['pointerup', 'pointercancel'])
  window.addEventListener(event, (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) gesture = point();
    else {
      writeState();
      setTimeout(() => {
        clickOff = false;
      }, 0);
    }
  });
stage.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    zoom(
      Math.exp(-clamp(e.deltaY, -150, 150) * 0.0015),
      e.clientX - r.left - r.width / 2,
      e.clientY - r.top - r.height / 2,
    );
  },
  { passive: false },
);
for (const i of document.querySelectorAll('i[data-icon]')) i.innerHTML = icon(i.dataset.icon);
$('#seal').innerHTML = treeSeal();
const initialStory = new URL(location.href).searchParams.get('story');
const initialCluster = new URL(location.href).searchParams.get('cluster');
view = history.state?.folio || readState();
tint();
writeState();
draw();
if (initialStory) storybook(initialStory);
else if (['matthew-1', 'luke-3'].includes(initialCluster) && !view.id) gospel(true);
addEventListener('resize', () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => draw());
});
document.fonts.ready.then(() => {
  if (!scene) paint();
});
function openSpread(n = 0) {
  n = clamp(n, 0, sheets.length - 1);
  const item = sheets[n];
  modalOpen(
    item.name,
    '<div class="sheet-nav">' +
      '<button class="iconbtn" data-sheet="' +
      (n - 1) +
      '" ' +
      (n === 0 ? 'disabled' : '') +
      ' aria-label="Предыдущий лист">' +
      icon('prev') +
      '</button>' +
      '<select aria-label="Лист родословия">' +
      sheets
        .map(
          (s, i) =>
            '<option value="' +
            i +
            '" ' +
            (n === i ? 'selected' : '') +
            '>' +
            (i + 1) +
            ' · ' +
            s.name +
            '</option>',
        )
        .join('') +
      '</select>' +
      '<button class="iconbtn" data-sheet="' +
      (n + 1) +
      '" ' +
      (n === sheets.length - 1 ? 'disabled' : '') +
      ' aria-label="Следующий лист">' +
      icon('next') +
      '</button>' +
      '<button class="iconbtn" data-act="print" aria-label="Печать всех листов">' +
      icon('print') +
      '</button></div>' +
      '<p>' +
      item.caption +
      '</p><div class="readerPan"><span>Весь лист</span><input type="range" min="0" max="100" step="1" value="0" aria-label="Горизонтальная прокрутка листа"></div><div class="sheetScroll">' +
      sheetGraphic(item) +
      '</div><p class="footnote">Лист ' +
      (n + 1) +
      ' из ' +
      sheets.length +
      ' · Нажмите имя для сверки. Пунктир — связь ожидает сверки или требует оговорки. Штрих с точкой — брак. Зелёная линия — материнская.</p>',
    'spread',
  );
  dialog.dataset.sheet = n;
  dialog.querySelector('select').addEventListener('change', (ev) => openSpread(+ev.target.value));
  dialog.querySelector('select').focus(focusOptions);
  dialog.scrollTop = 0;
  const scroller = dialog.querySelector('.sheetScroll');
  const slider = dialog.querySelector('.readerPan input');
  const range = () => scroller.scrollWidth - scroller.clientWidth;
  slider.addEventListener('input', () => {
    scroller.scrollLeft = (range() * slider.valueAsNumber) / 100;
  });
  scroller.addEventListener(
    'scroll',
    () => {
      slider.value = String(Math.round((100 * scroller.scrollLeft) / Math.max(1, range())));
    },
    { passive: true },
  );
  const here = item.cells.get(view.id);
  if (here) scroller.scrollLeft = (here.x / 1060) * scroller.scrollWidth - scroller.clientWidth / 2;
}
