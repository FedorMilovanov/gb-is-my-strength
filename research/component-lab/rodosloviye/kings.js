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
    '<p class="royalDates">' + spanBC(r) + ' до Р. Х.</p>' +
    (reading ? '<p class="refs">' + escapeHTML(reading) + '</p>' : '') +
    sourceStudy('king:'+id)+
    (r.tree ? '<button class="action" data-person="' + r.tree + '">В родословии · ' +
      escapeHTML(book[r.tree].name.ru) + icon('branch', 18) + '</button>' +
      '<button class="action" data-person3d="' + r.tree + '">На 3D-древе · ' +
      escapeHTML(book[r.tree].name.ru) + icon('cube', 18) + '</button>' : '') +
    (gospel ? '<p>У Матфея — «' + escapeHTML(gospel.sourceForm) + '» (' + escapeHTML(gospel.ref) + ').</p>' : '') +
    compareRoyalLists(id) +
    (events.length ? '<h3>В эти годы</h3>' + events.map((e) =>
      '<button class="royalEvent" data-kfilter="' + e.id + '"><b>' + -e.year + '</b>' +
      escapeHTML(e.label) + '</button>').join('') : '') +
    (others.length ? '<h3>Пересечение по времени</h3><div class="synchrony">' +
      others.map((p) => royalLink(p.id, p.label + ' · ' + spanBC(p))).join('') + '</div>' : '') +
    '<p class="royalNote">Годы приведены по хронологии атласа. Для правителей это годы правления, ' +
    'для пророков — годы служения. Датировки приблизительны. Совпадение лет само по себе ' +
    'не свидетельствует о встрече или родстве.</p>';
}
function reignRow(r, active) {
  const { start, end } = timeline.range;
  const pct = (n) => (100 * n / (end - start)).toFixed(3) + '%';
  const position = '--from:' + pct(r.start - start) + ';--span:' + pct(r.end - r.start);
  const isGap = intervening.includes(r.id);
  const inMatt = Boolean(r.tree && occurrence(sequences[0], r.tree));
  const tag = isGap
    ? '<span class="reignTag gap">Мф 1:8 · пропуск</span>'
    : inMatt
      ? '<span class="reignTag matt">Мф 1</span>'
      : '';
  return '<button class="reign" data-lane="' + r.lane + '" data-king="' + r.id +
    '"' + (isGap ? ' data-gap="true"' : '') + (inMatt ? ' data-matthew="true"' : '') +
    ' aria-current="' + (r.id === active) + '"><span class="reignRealm">' + escapeHTML(r.realm) +
    tag + '</span><strong>' + escapeHTML(r.label) + '</strong><span class="reignDates">' + spanBC(r) +
    '<span class="sr"> до Рождества Христова</span></span><span class="timeRule" aria-hidden="true" style="' +
    position + '"><i></i></span>' + icon('right', 16) + '</button>';
}
// Each tick keeps the source year. Neighbouring ticks share a named picker
// when their controls would overlap, including events in the same year.
function chronicleMilestones(chart) {
  const width = chart.clientWidth;
  if (!width || chart.dataset.width === String(width)) return;
  chart.dataset.width = width;
  const { start, end } = timeline.range;
  const left = year => 38 + (year - start) * (width - 76) / (end - start);
  const groups = [];
  for (const event of [...timeline.events].sort((a,b) => a.year - b.year)) {
    const last = groups.at(-1);
    if (!last || left(event.year) - last.x >= 76) groups.push({ events: [event], x: left(event.year) });
    else {
      last.events.push(event);
      last.x = (left(last.events[0].year) + left(event.year)) / 2;
    }
  }
  chart.replaceChildren();
  for (const {x, events} of groups) {
    const first = events[0], a = -first.year, b = -events.at(-1).year;
    const years = a === b ? String(a) : a + '–' + b;
    const names = events.map(e => -e.year + ' · ' + e.label).join('\n');
    const active = events.some(e => e.id === view.kingsFilter);
    const pin = document.createElement('button');
    pin.className = 'kEvent';
    pin.type = 'button';
    pin.style.left = x + 'px';
    pin.title = names;
    pin.setAttribute('aria-label', events.length === 1 ? names + ' до Р. Х.' :
      years + ' до Р. Х. · Событий в группе ' + events.length + '. Выбрать событие');
    pin.setAttribute('aria-pressed', String(active));
    pin.innerHTML = '<span>' + (events.length > 1 ? events.length : '') + '</span>' + years;
    if (events.length === 1) pin.dataset.kfilter = first.id;
    else {
      pin.setAttribute('aria-haspopup','dialog');
      pin.addEventListener('click', () => {
        modalOpen(years + ' до Р. Х.', events.map(e =>
          '<button class="entry kEventChoice" data-kfilter="' + e.id + '" aria-pressed="' +
          (e.id === view.kingsFilter) + '"><b>' + -e.year + '</b><span>' +
          escapeHTML(e.label) + '</span>' + icon('right', 16) + '</button>').join(''), 'info');
        (dialog.querySelector('.kEventChoice[aria-pressed=true]') || dialog.querySelector('.kEventChoice')).focus();
      });
    }
    chart.append(pin);
  }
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
    '<optgroup label="Кто жил в год события">' + events + '</optgroup></select>' +
    '<input type="search" id="reignSearch" aria-label="Поиск по летописи" placeholder="Имя или царство" maxlength="75">' +
    '<button data-kfilter="gap" class="compareJump">Мф 1:8</button></div>' +
    '<div class="chronicleCaption"><span role="status" id="reignCount"></span>' +
    '<span class="chronicleNote">Даты приблизительные · до Р. Х.</span><span class="rulerDates" aria-hidden="true">' +
    '<span>' + -timeline.range.start + '</span><span>' + -timeline.range.end + '</span></span></div>' +
    '<div class="kingsChart" role="group" aria-label="События до Рождества Христова"></div>' +
    '<button class="gapLink" data-guide="gap">Мф 1:8 · Почему пропущены три царя Иудеи? →</button>' +
    '<div class="chronicleList" aria-label="Хронология" role="region"></div></div>';
  const chart = stage.querySelector('.kingsChart');
  chronicleResize?.disconnect();
  chronicleResize = new ResizeObserver(() => chronicleMilestones(chart));
  chronicleResize.observe(chart);
  chronicleMilestones(chart);
  const list = stage.querySelector('.chronicleList');
  const input = $('#reignSearch');
  const select = $('#reignFilter');
  select.value = view.kingsFilter;
  input.value = view.royalQuery || '';
  const updateRows = () => {
    const rows = royalSelection(view.kingsFilter, input.value);
    const count = $('#reignCount');
    count.textContent = 'Имён · ' + rows.length;
    const note = stage.querySelector('.chronicleNote');
    note.textContent = 'Даты приблизительные · до Р. Х.';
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
    list.innerHTML = rows.length ? rows.map((r) => reignRow(r, view.selectedKing)).join('') :
      '<p class="emptyReign">Имён с таким сочетанием нет. <button data-kfilter="all">Сбросить поиск</button></p>';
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
    if (item.top < bounds.top || item.bottom > bounds.bottom)
      list.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2;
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
