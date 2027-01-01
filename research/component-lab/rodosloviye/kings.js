// The atlas is a chronology. Only these explicitly matched identities may cross into the family tree.
const royalPeople = new Map(Object.entries({
  "david": "david",
  "solomon": "solomon",
  "rehoboam": "rehoboam",
  "abijah": "abijah",
  "asa": "asa",
  "jehoshaphat": "jehoshaphat",
  "jehoram-judah": "joram",
  "uzziah": "uzziah",
  "jotham": "jotham",
  "ahaz": "ahaz",
  "hezekiah": "hezekiah",
  "manasseh": "manasseh",
  "amon": "amon",
  "josiah": "josiah",
  "jehoiakim": "jehoiakim",
  "jehoiachin": "jeconiah"
}));
const royalReadings = new Map(Object.entries({
  "saul": "1 Цар 9–31 · 1 Пар 10",
  "david": "1 Цар 16 – 3 Цар 2 · 1 Пар 11–29",
  "solomon": "3 Цар 1–11 · 2 Пар 1–9",
  "jeroboam1": "3 Цар 11:26–14:20 · 2 Пар 10–13",
  "nadab": "3 Цар 15:25–31",
  "baasha": "3 Цар 15:16–16:7 · 2 Пар 16",
  "elah": "3 Цар 16:8–14",
  "zimri": "3 Цар 16:15–20 (7 дней)",
  "tibni": "3 Цар 16:21–22 (соперник Амврия)",
  "omri": "3 Цар 16:16–28",
  "ahab": "3 Цар 16:29–22:40 · 2 Пар 18",
  "ahaziah-israel": "3 Цар 22:51 – 4 Цар 1",
  "joram-israel": "4 Цар 3, 8–9",
  "jehu": "4 Цар 9–10 · 2 Пар 22:7–9",
  "jehoahaz-israel": "4 Цар 13:1–9",
  "jehoash-israel": "4 Цар 13:10–25 · 2 Пар 25",
  "jeroboam2": "4 Цар 14:23–29 · Ам 7",
  "zechariah-israel": "4 Цар 15:8–12 (6 мес.)",
  "shallum": "4 Цар 15:13–15 (1 мес.)",
  "menahem": "4 Цар 15:14–22",
  "pekah": "4 Цар 15:27–31 · Ис 7",
  "pekahiah": "4 Цар 15:23–26",
  "hoshea": "4 Цар 15:30, 17:1–6",
  "rehoboam": "3 Цар 12, 14:21–31 · 2 Пар 10–12",
  "abijah": "3 Цар 15:1–8 · 2 Пар 13",
  "asa": "3 Цар 15:9–24 · 2 Пар 14–16",
  "jehoshaphat": "3 Цар 22:41–50 · 2 Пар 17–20",
  "jehoram-judah": "4 Цар 8:16–24 · 2 Пар 21",
  "ahaziah-judah": "4 Цар 8:25–29 · 2 Пар 22",
  "athaliah": "4 Цар 11 · 2 Пар 22:10–23:21",
  "joash-judah": "4 Цар 11–12 · 2 Пар 24",
  "amaziah": "4 Цар 14:1–20 · 2 Пар 25",
  "uzziah": "4 Цар 15:1–7 · 2 Пар 26 · Ис 6:1",
  "jotham": "4 Цар 15:32–38 · 2 Пар 27",
  "ahaz": "4 Цар 16 · 2 Пар 28 · Ис 7",
  "hezekiah": "4 Цар 18–20 · 2 Пар 29–32 · Ис 36–39",
  "manasseh": "4 Цар 21:1–18 · 2 Пар 33:1–20",
  "amon": "4 Цар 21:19–26 · 2 Пар 33:21–25",
  "josiah": "4 Цар 22–23:30 · 2 Пар 34–35",
  "jehoahaz-judah": "4 Цар 23:31–34 · 2 Пар 36:1–4 (3 мес.)",
  "jehoiakim": "4 Цар 23:36–24:6 · 2 Пар 36:5–8 · Иер 36",
  "jehoiachin": "4 Цар 24:8–15 · 2 Пар 36:9–10 · Иер 22:24–30 (3 мес.)",
  "zedekiah": "4 Цар 24:17–25:7 · 2 Пар 36:11–21 · Иер 37–39",
  "elijah": "3 Цар 17–19, 21 · 4 Цар 1–2",
  "elisha": "3 Цар 19:16 – 4 Цар 13:21",
  "jonah": "Ион",
  "amos": "Ам",
  "hosea": "Ос",
  "samuel": "1 Цар 1–25 · Деян 3:24",
  "nathan": "2 Цар 7, 12 · 3 Цар 1",
  "joel": "Иоил",
  "isaiah": "Ис",
  "micah": "Мих",
  "nahum": "Наум",
  "zephaniah": "Соф",
  "jeremiah": "Иер",
  "huldah": "4 Цар 22:14–20 · 2 Пар 34:22–28",
  "habakkuk": "Авв",
  "obadiah-prophet": "Авд",
  "daniel": "Дан",
  "ezekiel": "Иез",
  "haggai": "Агг",
  "zechariah-prophet": "Зах 1:1",
  "malachi": "Мал",
  "tiglath-pileser3": "4 Цар 15:29",
  "shalmaneser5": "4 Цар 17:3–6",
  "sargon2": "Ис 20:1",
  "sennacherib": "4 Цар 18–19 · Ис 36–37",
  "esarhaddon": "Езд 4:2",
  "nebuchadnezzar2": "Дан 1–4 · 4 Цар 24–25",
  "belshazzar": "Дан 5",
  "cyrus2": "Езд 1:1–4 · Ис 45:1",
  "darius1": "Езд 6 · Агг 1:1",
  "artaxerxes1": "Езд 7 · Неем 2"
}));
const royalTitles = new Map(Object.entries({
  united: 'Единое царство', israel: 'Израиль', judah: 'Иудея',
  assyria: 'Ассирия', babylon: 'Вавилон', persia: 'Персия',
}));
const royalAliases = new Map([
  ['uzziah', 'Азария'], ['jehoiakim', 'Елиаким'], ['jotham', 'Иоафам'], ['jehoiachin', 'Иехония'],
]);
const royalRows = Object.entries(timeline.lanes).flatMap(([lane, rows]) =>
  rows.map((r) => {
    const group = lane.startsWith('prophets-') ? 'prophets' : lane === 'empires' ? 'empires' : 'kings';
    const realm = royalTitles.get(r.realm || lane) || (r.id === 'huldah' ? 'Пророчица' : 'Пророк');
    const tree = royalPeople.get(r.id);
    const match = normalize([r.label, realm, royalAliases.get(r.id), tree && book[tree].name.ru].join(' '));
    return { ...r, lane, group, realm, tree, match };
  }),
).sort((a, b) => a.start - b.start || a.end - b.end);
const kingById = new Map(royalRows.map((r) => [r.id, r]));
const kingByTree = new Map(royalRows.filter((r) => r.tree).map((r) => [r.tree, r]));
const intervening = ['ahaziah-judah', 'joash-judah', 'amaziah'];
const judahLine = ['jehoram-judah', ...intervening, 'uzziah'];
const royalFilters = new Map([
  ['all', 'Все имена'], ['kings', 'Цари Израиля и Иудеи'], ['israel', 'Северное царство'],
  ['judah', 'Иудея'], ['prophets', 'Пророки'], ['empires', 'Правители держав'],
  ['matthew', 'В перечне Матфея'], ['gap', 'Три имени между Иорамом и Озией'],
]);
const inYear = (r, year) => r.start <= year && r.end >= year;
const spanBC = (r) => -r.start + (r.end === r.start ? '' : '–' + -r.end);
function royalFilter(filter) {
  return royalFilters.has(filter) || timeline.events.some((e) => e.id === filter) ? filter : 'all';
}
function royalSelection(filter, query) {
  const event = timeline.events.find((e) => e.id === filter);
  const q = normalize(query);
  return royalRows.filter((r) => {
    if (!r.match.includes(q)) return false;
    if (event) return inYear(r, event.year);
    if (filter === 'matthew') return r.tree && occurrence(sequences[0], r.tree);
    if (filter === 'gap') return intervening.includes(r.id);
    return filter === 'all' || filter === r.group || filter === r.lane;
  });
}
function royalLink(id, label) {
  return '<button class="reignLink" data-king="' + id + '">' +
    escapeHTML(label || kingById.get(id).label) + '</button>';
}
function compareRoyalLists(current) {
  if (!judahLine.includes(current)) return '';
  const token = (id) => {
    const name = id === 'uzziah' ? 'Азария (Озия)' : kingById.get(id).label.replace(' Иудейский', '');
    return current === id ? '<strong>' + name + '</strong>' : royalLink(id, name);
  };
  return '<section class="parallelKings"><h3>Между Иорамом и Озией</h3>' +
    '<p class="caps">Мф 1:8</p><p>Иорам → Озия</p>' +
    '<p class="caps">1 Пар 3:11–12</p><p>' + judahLine.map(token).join(' → ') + '</p>' +
    '<p>Матфей сокращает перечень. В Паралипоменон между этими именами названы три поколения. ' +
    'Сравните также 4 Цар 14:21 и 2 Пар 26:1.</p></section>';
}
function royalWitness(id) {
  const r = kingByTree.get(id);
  if (!r) return '';
  return '<button class="action" data-king="' + r.id + '">Открыть в летописи ' +
    icon('crown', 18) + '</button>' + compareRoyalLists(r.id);
}
const royalPeriod = r => r.group === 'prophets' ? 'Служение' : 'Правление';
function kingEssay(id) {
  const r = kingById.get(id);
  const gospel = r.tree && occurrence(sequences[0], r.tree);
  const events = timeline.events.filter((e) => inYear(r, e.year));
  const others = royalRows.filter((p) => p.id !== id && p.group !== r.group &&
    p.start <= r.end && p.end >= r.start);
  const reading = royalReadings.get(id);
  return '<div class="capline"><span class="caps">' + escapeHTML(r.realm) +
    '</span><button class="iconbtn" data-act="back" aria-label="Вернуться">' + icon('close') +
    '</button></div><h2 tabindex="-1">' + escapeHTML(r.label) + '</h2>' +
    '<p class="royalDates">' + royalPeriod(r) + ' · около ' + spanBC(r) + ' до Р. Х.</p>' +
    (reading ? '<p class="refs">' + escapeHTML(reading) + '</p>' : '') +
    sourceStudy('king:'+id)+
    (r.tree ? '<button class="action" data-person="' + r.tree + '">В родословии · ' +
      escapeHTML(book[r.tree].name.ru) + icon('branch', 18) + '</button>' +
      '<button class="action" data-person3d="' + r.tree + '">На 3D-древе · ' +
      escapeHTML(book[r.tree].name.ru) + icon('cube', 18) + '</button>' : '') +
    (gospel ? '<p>У Матфея — «' + escapeHTML(gospel.sourceForm) + '» (' + escapeHTML(gospel.ref) + ').</p>' : '') +
    compareRoyalLists(id) +
    (events.length ? '<h3>События этих лет</h3>' + events.map((e) =>
      '<button class="royalEvent" data-kfilter="' + e.id + '"' +
      (view.kingsFilter === e.id ? ' aria-current="true"' : '') + '><b>' + -e.year + '</b>' +
      escapeHTML(e.label) + '</button>').join('') : '') +
    (others.length ? '<h3>' + (r.group === 'prophets' ? 'Кто тогда правил' : 'Современники') +
      '</h3><div class="synchrony">' +
      others.map((p) => royalLink(p.id, p.label + ' · ' + spanBC(p))).join('') + '</div>' : '') +
    '<p class="royalNote">Годы приведены по хронологии атласа. Для правителей это годы правления, ' +
    'для пророков — годы служения. Датировки приблизительны. Совпадение лет само по себе ' +
    'не свидетельствует о встрече или родстве.</p>';
}
// One shared scale per selection. Keep the scale fixed while searching within it.
function reignScale(rows, event) {
  let {start, end} = timeline.range;
  if (rows.length && rows.length < royalRows.length) {
    const first = Math.min(...rows.map(r => r.start));
    const last = Math.max(...rows.map(r => r.end));
    const step = last - first > 180 ? 25 : last - first > 40 ? 10 : 5;
    start = Math.floor(first / step) * step - step;
    end = Math.ceil(last / step) * step + step;
    // A selected year at either extreme still needs room for its label.
    if (event) {
      const room = Math.ceil((end - start) / (4 * step)) * step;
      start = Math.min(start, event.year - room);
      end = Math.max(end, event.year + room);
    }
  }
  const position = year => (100 * (year - start) / (end - start)).toFixed(4) + '%';
  const ticks = [start, end];
  if (event) ticks.push(event.year);
  const step = [2,5,10,20,25,50,100,150,200].find(n => n >= (end - start) / 5);
  for (let year = Math.ceil(start / step) * step; year < end; year += step) {
    if (ticks.every(t => Math.abs(t - year) >= (end - start) * .17)) ticks.push(year);
  }
  const axis = ticks.sort((a,b) => a - b).map(y =>
    '<span style="left:' + position(y) + '"' + (event?.year === y ? ' class="yearMark"' : '') + '>' + -y + '</span>').join('');
  return {position, axis, event};
}
function reignRow(r, active, {position, event}) {
  const limits = '--from:' + position(r.start) + ';--until:' + position(r.end);
  const period = royalPeriod(r);
  const what = r.group === 'prophets' ? 'служения' : 'правления';
  const phase = !event || r.start === r.end ? '' :
    event.year === r.start ? 'Начало ' + what :
    event.year === r.end ? 'Конец ' + what : 'Во время ' + what;
  const isGap = intervening.includes(r.id);
  const inMatt = Boolean(r.tree && occurrence(sequences[0], r.tree));
  const tag = isGap
    ? '<span class="reignTag gap">Мф 1:8 · пропуск</span>'
    : inMatt
      ? '<span class="reignTag matt">Мф 1</span>'
      : '';
  return '<button class="reign" data-lane="' + r.lane + '" data-king="' + r.id +
    '"' + (isGap ? ' data-gap="true"' : '') + (inMatt ? ' data-matthew="true"' : '') +
    ' aria-current="' + (r.id === active) + '"><span class="reignPerson"><strong>' + escapeHTML(r.label) +
    '</strong><span class="reignRealm">' + escapeHTML(r.realm) + tag + '</span></span>' +
    '<span class="reignDates">' + period + '<b>' + spanBC(r) + '<span class="sr"> до Рождества Христова</span></b></span>' +
    '<span class="timeRule" aria-hidden="true" style="' + limits + '"><i></i></span>' +
    (event ? '<span class="phase">' + (phase || period) + '</span>' : '') + icon('right', 16) + '</button>';
}
function chronicleMilestones(chart) {
  const rail = chart.querySelector('.eventRail');
  rail.innerHTML = [...timeline.events].sort((a,b) => a.year - b.year).map(e =>
    '<button class="kEvent" data-kfilter="' + e.id + '" title="' + -e.year + ' · ' + escapeHTML(e.label) +
    '" aria-pressed="' + (view.kingsFilter === e.id) + '"><b>' + -e.year + ' до Р. Х.</b>' +
    escapeHTML(e.label) + '</button>').join('');
  const chosen = rail.querySelector('[aria-pressed=true]');
  let lastWidth = 0;
  const [prev,next] = chart.querySelectorAll('.eventStep');
  const sync = () => {
    // When the reader closes or the phone turns, the previously hidden
    // rail can acquire a width for the first time.
    if (chosen?.offsetWidth && lastWidth !== rail.clientWidth) {
      const slots = Math.round(rail.clientWidth / chosen.offsetWidth);
      rail.scrollLeft = chosen.offsetLeft - Math.floor(slots / 2) * chosen.offsetWidth;
    }
    lastWidth = rail.clientWidth;
    prev.disabled = rail.scrollLeft < 1;
    next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
  };
  const page = direction => {
    const stride = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
    rail.scrollBy({left: direction * Math.max(1, Math.round(rail.clientWidth / stride)) * stride});
  };
  prev.onclick = () => page(-1);
  next.onclick = () => page(1);
  rail.addEventListener('scroll', sync);
  rail.addEventListener('keydown', e => {
    if (!e.target.matches('.kEvent')) return;
    const dest = {ArrowRight:e.target.nextElementSibling, ArrowLeft:e.target.previousElementSibling,
      Home:rail.firstElementChild, End:rail.lastElementChild}[e.key];
    if (dest instanceof HTMLElement) {
      e.preventDefault();
      dest.focus({preventScroll:true});
      dest.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  });
  sync();
  return sync;
}
let chronicleResize;
function showChronicle(changed) {
  const previous = stage.querySelector('.chronicleList');
  const wasHidden = !previous?.clientHeight;
  const top = (changed ? view.royalTop : previous?.scrollTop) ?? 0;
  const focus = document.activeElement;
  const refocus = focus?.id;
  const wasKing = focus?.dataset.king;
  const options = [...royalFilters].map(([key, name]) =>
    '<option value="' + key + '">' + name + ' · ' + royalSelection(key, '').length + '</option>').join('');
  const events = timeline.events.map((e) =>
    '<option value="' + e.id + '">' + -e.year + ' · ' + escapeHTML(e.label) + '</option>').join('');
  stage.innerHTML = '<div class="chronicle"><div class="royalControls">' +
    '<select aria-label="Раздел или событие" id="reignFilter">' + options +
    '<optgroup label="Правление и служение в год события">' + events + '</optgroup></select>' +
    '<input type="search" id="reignSearch" aria-label="Поиск по летописи" placeholder="Имя или царство" maxlength="75">' +
    '<button data-kfilter="gap" class="compareJump">Пропуски <span>Мф 1:8</span></button></div>' +
    '<div class="kingsChart" role="group" aria-label="Выберите событие">' +
    '<button class="eventStep" aria-label="Более ранние события">' + icon('prev',18) + '</button>' +
    '<div class="eventRail"></div><button class="eventStep" aria-label="Более поздние события">' + icon('next',18) + '</button></div>' +
    '<div class="chronicleList" aria-label="Хронология" role="region"></div></div>';
  const chart = stage.querySelector('.kingsChart');
  chronicleResize?.disconnect();
  const sync = chronicleMilestones(chart);
  chronicleResize = new ResizeObserver(sync);
  chronicleResize.observe(chart);
  const event = timeline.events.find(e => e.id === view.kingsFilter);
  const scale = reignScale(royalSelection(view.kingsFilter, ''), event);
  const list = stage.querySelector('.chronicleList');
  const input = $('#reignSearch');
  const select = $('#reignFilter');
  select.value = view.kingsFilter;
  input.value = view.royalQuery || '';
  const updateRows = () => {
    const rows = royalSelection(view.kingsFilter, input.value);
    const title = event ? 'Кто правил или служил в ' + -event.year + ' году до Р. Х.?' :
      view.kingsFilter === 'all' ? 'Годы правления и служения' : royalFilters.get(view.kingsFilter);
    const gap = view.kingsFilter === 'gap';
    const intro = '<div class="reignIntro"><div><h2>' + escapeHTML(title) + '</h2>' +
      '<span id="reignCount" role="status">Показано имён — ' + rows.length + '</span>' +
      (event ? ' · Совпадение по времени не означает участия в событии.' : ' · Выберите событие, чтобы увидеть современников.') +
      '</div>' + (view.kingsFilter !== 'all' ? '<button data-kfilter="all">Вся летопись</button>' : '') + '</div>' +
      (gap ? '<button class="gapLink" data-guide="gap">Мф 1:8 · Почему пропущены три царя Иудеи? →</button>' : '') +
      '<div class="chronicleNote"></div>';
    list.classList.toggle('hasEvent', !!event);
    if (event) list.style.setProperty('--year', scale.position(event.year));
    list.innerHTML = intro + (rows.length ?
      '<div class="reignScale"><span>Годы до Р. Х. · даты приблизительны</span><div aria-hidden="true">' +
      scale.axis + '</div>' + (event ? '<b>В ' + -event.year + ' году</b>' : '') + '</div>' +
      rows.map(r => reignRow(r, view.selectedKing, scale)).join('') :
      '<p class="emptyReign">Имён с таким сочетанием нет. <button data-kfilter="all">Сбросить поиск</button></p>');
    const note = stage.querySelector('.chronicleNote');
    if (view.selectedKing && !rows.some(r => r.id === view.selectedKing)) {
      const reveal = document.createElement('button');
      reveal.className = 'showKing';
      reveal.textContent = 'Показать в списке';
      reveal.addEventListener('click', () => {
        input.value = view.royalQuery = '';
        updateRows();
        list.querySelector('[aria-current=true]')?.focus();
        view.royalTop = list.scrollTop;
        writeState();
      });
      note.replaceChildren(kingById.get(view.selectedKing).label + ' вне поиска. ', reveal);
    }
  };
  select.addEventListener('change', () => {
    filterChronicle(select.value);
    $('#reignFilter').focus(focusOptions);
  });
  input.addEventListener('input', () => {
    view.royalQuery = input.value;
    updateRows();
    list.scrollTop = 0;
    writeState();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') list.querySelector('.reign')?.click();
    if (e.key === 'ArrowDown') list.querySelector('.reign')?.focus();
  });
  updateRows();
  list.scrollTop = top;
  const row = list.querySelector('[aria-current=true]');
  const revealRow = () => {
    if (!row?.isConnected || !list.clientHeight || input.value) return;
    const bounds = list.getBoundingClientRect(), item = row.getBoundingClientRect();
    const ruler = list.querySelector('.reignScale');
    const inset = ruler && getComputedStyle(ruler).position === 'sticky' ? ruler.offsetHeight : 0;
    if (item.top < bounds.top + inset || item.bottom > bounds.bottom)
      list.scrollTop += item.top - bounds.top - inset - Math.max(0, (bounds.height - inset - item.height) / 2);
  };
  if (changed || wasHidden || !top) requestAnimationFrame(revealRow);
  if (!changed && previous) {
    if (refocus === 'reignSearch' || refocus === 'reignFilter') $('#' + refocus).focus(focusOptions);
    if (wasKing) list.querySelector('[data-king="' + wasKing + '"]')?.focus(focusOptions);
  }
}
function filterChronicle(filter) {
  move({ mode: '2d', id: null, ring: false, atlas: false, kings: true,
    selectedKing: null, royalQuery: '', royalTop: 0, kingsFilter: royalFilter(filter) });
}
function openKing(id) {
  if (!kingById.has(id)) return;
  const keep = view.kings && royalSelection(view.kingsFilter, view.royalQuery || '').some((r) => r.id === id);
  move({ mode: '2d', id: null, ring: false, atlas: false, kings: true, selectedKing: id,
    kingsFilter: keep ? view.kingsFilter : 'all', royalQuery: keep ? view.royalQuery : '' });
}
function royalPrint() {
  const title = '<h1>Цари и пророки</h1><p>Хронология атласа · даты приблизительные, до Р. Х.</p>';
  if (view.selectedKing) {
    const page = document.createElement('div');
    page.innerHTML = kingEssay(view.selectedKing);
    page.querySelector('.capline').remove();
    page.querySelectorAll('button.action, .sourceStudy button').forEach((b) => b.remove());
    page.querySelectorAll('details').forEach((el) => { el.open = true; });
    page.querySelectorAll('button.royalEvent').forEach((b) => {
      const row = document.createElement('p');
      row.textContent = b.querySelector('b').textContent + ' до Р. Х. — ' + b.lastChild.textContent;
      b.replaceWith(row);
    });
    page.querySelectorAll('button').forEach((b) => b.replaceWith(' ' + b.textContent + ' '));
    return title + page.innerHTML;
  }
  return title + royalSelection(view.kingsFilter, view.royalQuery || '').map((r) =>
    '<p><b>' + escapeHTML(r.label) + '</b> · ' + escapeHTML(r.realm) + ' · ' + spanBC(r) +
    '　' + escapeHTML(royalReadings.get(r.id) || '') + '</p>').join('');
}
