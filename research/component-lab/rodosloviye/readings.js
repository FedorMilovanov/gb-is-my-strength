const families = [
  {
    name: 'Лия',
    key: 'leah',
    mat: 3,
    ids: ['reuben', 'simeon', 'levi', 'judah', 'issachar', 'zebulun'],
    keyVerse: 'GEN.35.23',
    note: 'В рассказе о рождении между Иудой и Иссахаром названы ещё четверо сыновей. Здесь все шестеро сыновей Лии стоят рядом.',
  },
  {
    name: 'Рахиль',
    key: 'rachel',
    mat: 2,
    ids: ['joseph', 'benjamin'],
    keyVerse: 'GEN.35.24',
    note: 'Иосиф и Вениамин завершают рассказ о рождении сыновей. В перечне по матерям их имена идут сразу после сыновей Лии.',
  },
  {
    name: 'Валла',
    mat: 4,
    ids: ['dan', 'naphtali'],
    keyVerse: 'GEN.35.25',
    note: 'Рахиль даёт имена двум сыновьям своей служанки Валлы (Быт 30:3–8). В перечне оба названы сыновьями Валлы.',
  },
  {
    name: 'Зелфа',
    mat: 5,
    ids: ['gad', 'asher'],
    keyVerse: 'GEN.35.26',
    note: 'Лия даёт имена Гаду и Асиру, родившимся у её служанки Зелфы (Быт 30:9–13). В перечне они названы последними.',
  },
];
const readingsIndex = [
  ['sons', 'Дом Иакова', 'Почему изменился порядок сыновей?', 'Бытие 29–35', 'I'],
  ['ruth', 'От Руфи до Давида', 'Кем Руфь приходится царю?', 'Руфь 4', 'II'],
  ['gap', 'Три пропущенных царя', 'Кого не назвал Матфей?', 'Мф 1 · 1 Пар 3', 'III'],
];
function scripture(key) {
  const [ref, words] = sources.passages[key];
  return `<figure class="verse"><blockquote>${escapeHTML(words)}</blockquote><figcaption>${escapeHTML(ref)} · Синодальный перевод</figcaption></figure>`;
}
const glyph = (i, n = 18) => icon(i, n);
function familyButtons(selected) {
  return `<div class="geneTabs" role="group" aria-label="По матери">${families.map((f, i) => `<button data-group="${i}" class="shade${i}" aria-pressed="${i === selected}">${f.name} <small>${f.ids.length}</small></button>`).join('')}</div>`;
}
function svgAction(attrs, x, y, w, label, content) {
  return `<g role="button" tabindex="0" aria-label="${escapeHTML(label)}" ${attrs} transform="translate(${x} ${y})"><rect rx="4" x="${-w / 2}" y="-14" width="${w}" height="28" fill="transparent"/>${content}</g>`;
}
// The order of the four verses is independent of the graph's parent edges.
const household = families.flatMap((f) => f.ids);
const motherKeys = ['leah', 'rachel', 'bilhah', 'zilpah'];
function weave(group, sort, printing = false, picked = null) {
  const small = !printing && matchMedia('(max-width: 760px), (max-height: 580px)').matches;
  const widePhone = !printing && matchMedia('(max-height: 510px) and (orientation: landscape) and (min-width: 641px)').matches;
  const order = sort ? household : sons;
  const w = widePhone ? 412 : small ? 366 : 620,
    a = small ? 133 : 205,
    b = w - (small ? 131 : 201),
    num = widePhone ? 24 : small ? 30 : 37,
    top = widePhone ? 32 : small ? 46 : 54,
    h = top + 11 * num + num / 2;
  const y = (i) => top + i * num;
  const focused = picked !== null;
  let threads = '', active = '', names = '', targets = '', hits = '';
  for (const [j, id] of order.entries()) {
    const idx = household.indexOf(id),
      g = families.findIndex((f) => f.ids.includes(id)),
      first = sons.indexOf(id),
      chosen = picked === id,
      path = `M${a} ${y(j)} C${a + (b - a) * .5} ${y(j)} ${b - (b - a) * .5} ${y(idx)} ${b} ${y(idx)}`;
    const ink = `shade${g} ${chosen ? 'picked' : ''}`;
    const line = `<g class="${ink}">${chosen ? `<path class="rim" d="${path}"/>` : ''}
      <path class="ribbon ${!focused && group === g ? 'chosen' : ''}" d="${path}"/>
      <circle cx="${a}" cy="${y(j)}" r="2.6" fill="currentColor"/>
      <circle cx="${b}" cy="${y(idx)}" r="2.6" fill="currentColor"/>
      <text class="number rank" x="${b + 15}" y="${y(idx)}" text-anchor="middle">${idx + 1}</text></g>`;
    if (!printing) hits += `<g data-strand="${id}" aria-hidden="true">
      <path d="${path}"/><rect x="${b}" y="${y(idx) - num / 2}" width="28" height="${num}"/></g>`;
    if (chosen) active = line;
    else threads += line;
    const label = `${short(id)}. По рождению ${first + 1}, в Бытии 35 — ${idx + 1}. Мать — ${families[g].name}. Сопоставить стихи`;
    const action = printing ? '' : `role="button" tabindex="0" data-trace="${id}" aria-pressed="${chosen}" aria-label="${label}"`;
    names += `<g ${action} class="${ink}" transform="translate(0 ${y(j)})">
      <rect x="1" y="${-num / 2}" rx="5" width="${a - 3}" height="${num}" fill="transparent"/>
      <text x="16" class="number rank" text-anchor="middle">${first + 1}</text>
      <text x="${small ? 33 : 44}" class="son">${short(id)}</text></g>`;
  }
  let k = 0;
  for (const [g, f] of families.entries()) {
    const start = y(k), end = y(k + f.ids.length - 1), mid = (start + end) / 2;
    const x = b + 30;
    targets += `<g class="shade${g}"><path class="bracket" d="M${x - 3} ${start}h5V${end}h-5M${x + 2} ${mid}h9"/></g>`;
    targets += svgAction(
      `class="shade${g}" data-group="${g}" aria-pressed="${g === group}"`,
      (x + w) / 2, mid, w - x,
      f.name + ', ' + f.ids.length + '. ' + sources.passages[f.keyVerse][0],
      `<text class="mother" x="${(x - w) / 2 + 16}" y="-7">${f.name}</text><text class="number" x="${(x - w) / 2 + 16}" y="12">${sources.passages[f.keyVerse][0]}</text>`,
    );
    k += f.ids.length;
  }
  return `<svg class="weave ${small ? 'compact' : ''}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Два порядка сыновей Иакова. Слева номер по рождению, справа место в Бытии 35.">
    <text class="label" x="6" y="13">По рождению</text>
    <text class="label" x="${b + 4}" y="13">Бытие 35</text>
    <path class="orderRule" d="M4 ${widePhone ? 21 : 27}H${w - 5}"/>${threads}${active}${hits}${names}${targets}</svg>`;
}
function orderCaption() {
  if (!page.lateral) return '<span>Выберите имя, чтобы сопоставить два стиха</span>';
  const id = sons[page.birth];
  return `<button data-verses>${glyph('book', 17)} ${short(id)} · Два стиха</button>
    <button data-enter="${id}" aria-label="Семья · ${short(id)}">Семья ${glyph('next', 16)}</button>`;
}
function houseLink(g) {
  const f = families[g];
  const label = f.key ? 'Ветвь в родословии' : 'Все сыновья Иакова';
  return `<button class="textAction" data-house="${g}">${label} ${glyph('next')}</button>`;
}
function familyText(g) {
  const f = families[g];
  const memo = f.key
    ? 'У каждого имени можно проверить основание связи с матерью.'
    : 'В этом издании родословия мать не указана в связях этих сыновей. Здесь её имя взято из текста Бытия.';
  return `<div class="asideTitle shade${g}">${f.key ? portrait(f.key, 54) : glyph('book', 31)}<h2>${f.name}</h2></div>
 ${scripture(f.keyVerse)}<p>${f.note}</p>
 ${readingPanels.link('births', f.ids[0])}
 <div class="childLinks">${f.ids
   .map((id) => {
     const link = f.key && index.get(id).find((q) => q.id === f.key);
     return `<button data-enter="${id}"><span>${short(id)}</span><small>${link ? status(link.e) : 'По тексту'}</small>${glyph('right', 13)}</button>`;
   })
   .join('')}</div><p class="studyNote">${memo}</p>
 ${houseLink(g)}`;
}
const ruthTrail = episodes.ruth.line;
const ruthPages = [
  [
    'На поле Вооза',
    'Руфь приходит в Вифлеем вместе с Ноеминью. Она выходит собирать колосья и попадает на поле Вооза.',
    'RUT.2.3',
  ],
  [
    'Имя ребёнка',
    'Соседки радуются за Ноеминь. А кто родил Овида? Сопоставьте эту строку с Руфь 4:13 и Мф 1:5.',
    'RUT.4.17',
  ],
  [
    'Смена голоса',
    'В рассказе женщины дают ребёнку имя. В родословии Матфея читаем ту же историю в нескольких словах. Там мать Овида названа прямо.',
    'MAT.1.5',
  ],
  [
    'Прабабушка Давида',
    'От Руфи до Давида три перехода. Книга, начавшаяся с голода в Вифлееме, заканчивается именем царя.',
    'RUT.4.22',
  ],
];
function ruthPlate(step) {
  return `<div class="wheat"><div class="folioArt" aria-hidden="true" style="--column:100%"></div><div class="wheatTitle"><span lang="he" dir="rtl">רוּת</span><strong>Руфь</strong><small>Вифлеем · Начало жатвы</small></div></div>
 <div role="group" class="trail" aria-label="Линия к Давиду">${ruthTrail.map((id, i) => `<button data-step="${i}" aria-pressed="${step === i}"><i></i>${short(id)}<small>${['Мать', 'Сын', 'Внук', 'Правнук'][i]}</small></button>`).join('')}</div>`;
}
function ruthText(step) {
  const [name, comment, key] = ruthPages[step];
  const id = ruthTrail[step],
    next = ruthTrail[(step + 1) % 4];
  const rel = index.get(id).find((e) => e.id === next);
  return `<h2>${name}</h2>${scripture(key)}<p>${comment}</p>
 ${step === 1 ? `<details><summary>Прочитать Руфь 4:13</summary>${scripture('RUT.4.13')}</details>` : ''}
 ${rel ? `<p class="studyNote">${short(id)} → ${short(next)} · ${status(rel.e)}</p>` : ''}
 <button class="studyPrimary" data-step="${(step + 1) % 4}">${step < 3 ? 'Дальше · ' + short(next) : 'К началу рассказа'} ${glyph('next')}</button>
 <button class="textAction" data-enter="${id}">Открыть семью · ${short(id)} ${glyph('branch')}</button>`;
}
function regalia(id) {
  const r = kingById.get(id);
  return `<button class="regal" data-regal="${id}">${glyph('crown', 23)}<strong>${escapeHTML(r.label.replace(' Иудейский', ''))}</strong><small>${spanBC(r)}</small></button>`;
}
function royalPlate(reveal) {
  return `<div class="diptych" data-open="${reveal}"><div class="smallCaps">Матфей · 1:8</div>
 <div class="endKings">${regalia(judahLine[0])}<div class="regalWire"><button data-reveal aria-expanded="${reveal}">${reveal ? 'Свернуть' : 'Кто между ними?'}</button></div>${regalia('uzziah')}</div>
 <div class="missingKings">${reveal ? intervening.map(regalia).join('') : '<span>Ⅰ</span><span>Ⅱ</span><span>Ⅲ</span>'}</div>
 <div class="smallCaps">1 Паралипоменон · 3:11–12</div>
 <div class="studyNote">Периоды правления приблизительны · до Р. Х.</div></div>`;
}
function royalText(reveal) {
  return reveal
    ? `<h2>Три поколения</h2>${scripture('1CH.3.11')}${scripture('1CH.3.12')}<p>Азария здесь — Озия. Это видно при сопоставлении 4 Цар 14:21 и 2 Пар 26:1. У Матфея между Иорамом и Озией нет трёх имён. «Родил» в этой строке передаёт преемство поколений.</p>
 <details><summary>Проверить два имени царя</summary>${scripture('2KI.14.21')}${scripture('2CH.26.1')}</details><button class="studyPrimary" data-go="gap">Открыть летопись ${glyph('next')}</button>`
    : `<h2>Сын или потомок?</h2>${scripture('MAT.1.8')}<p>У Матфея Иорам и Озия названы подряд. Что происходит с этой связью, если прочесть родословие в Первой книге Паралипоменон?</p><button class="studyPrimary" data-reveal>Раскрыть три имени ${glyph('next')}</button>`;
}
// Mark whole inflected names in escaped source text. Preserve the wording and punctuation.
function namedVerse(key, id, rank, caption) {
  const [ref, words] = sources.passages[key];
  const name = id === 'benjamin' && key === sources.anchors[id] ? 'Вениамином' : short(id);
  const verse = escapeHTML(words).split(/(\p{L}+)/u)
    .map((word) => word === name ? '<mark>' + word + '</mark>' : word).join('');
  return `<figure class="verse parallel"><figcaption><b>${rank}</b> ${caption} <span>${escapeHTML(ref)}</span></figcaption><blockquote>${verse}</blockquote></figure>`;
}
function birthText(which) {
  const id = sons[which],
    g = families.findIndex((m) => m.ids.includes(id)),
    f = families[g],
    right = household.indexOf(id) + 1,
    link = f.key && index.get(id).find((q) => q.id === f.key);
  const proof = link ? 'Связь с матерью · ' + status(link.e) : 'Мать названа в тексте. Связи с ней в дереве пока нет.';
  const note = id === 'benjamin'
    ? 'Бенони и Вениамин — один сын. Первое имя дала мать, второе — отец. В перечне он стоит рядом с Иосифом среди сыновей Рахили.'
    : which < 4 ? 'В обоих отрывках имя стоит на том же месте. Перечень в Быт 35 начинается с сыновей Лии.' : f.note;
  return `<div class="pairTitle shade${g}"><h2 tabindex="-1">${short(id)}</h2>
   <button data-group="${g}">Мать · ${f.name} ${glyph('right', 13)}</button></div>
   <div class="parallelText shade${g}">
   ${namedVerse(sources.anchors[id], id, which + 1, 'По рождению')}
   ${namedVerse(f.keyVerse, id, right, 'По матерям')}</div>
   <p>${note}</p>
   ${readingPanels.link('births', id)}
   <p class="studyNote">Синодальный перевод. ${proof}${page.flat ? '' : '<br>Чем выше цветок, тем позднее рождение в рассказе. Высота не обозначает возраст.'}</p>
   <div class="readActions"><button class="textAction" data-enter="${id}">Семья · ${short(id)} ${glyph('next')}</button>
   <button class="textAction" data-up>${page.flat ? 'К схеме' : 'К кроне'} ↑</button></div>`;
}
function birthStrip(i) {
  return `<button data-birth="${i - 1}" aria-label="Предыдущий сын" ${i === 0 ? 'disabled' : ''}>${glyph('back', 20)}</button>
 <button class="birthFocus" data-enter="${sons[i]}" data-dimension="3d"><small>${i + 1} / 12</small> ${short(sons[i])} · ${book[sons[i]].first}</button>
 <button data-birth="${i + 1}" aria-label="Следующий сын" ${i === 11 ? 'disabled' : ''}>${glyph('next', 20)}</button>`;
}

// The line of descent and the succession to the throne answer different questions.
const reignSequence = ['jehoram-judah', 'ahaziah-judah', 'athaliah', 'joash-judah', 'amaziah', 'uzziah'];
function thronePlate() {
  const rows = reignSequence.map((k) => kingById.get(k));
  const first = rows[0].start,
    last = rows.at(-1).end;
  const at = (yr) => (100 * (yr - first)) / (last - first);
  const markers = [first, -825, -800, -775, last];
  return `<div class="throne">
 <div class="smallCaps">Иудея · годы правления</div>
 <div class="ruleYears" aria-hidden="true">${markers.map((yr) => `<span style="left:${at(yr)}%">${-yr}</span>`).join('')}</div>
 ${rows
   .map(
     (r) => `<button data-regal="${r.id}" class="reignLine ${r.id === 'athaliah' ? 'woman' : ''}">
  <span>${escapeHTML(r.label.replace(' Иудейский', ''))}</span>
  <span class="reignBar"><i style="left:${at(r.start)}%;width:${at(r.end) - at(r.start)}%"></i></span>
  <small>${spanBC(r)}</small></button>`,
   )
   .join('')}
 <p class="studyNote">До Р. Х. · Даты приблизительны. Некоторые правления перекрываются.</p>
 </div>`;
}
function throneText() {
  return `<h2>Пока Иоас был скрыт</h2>${scripture('2KI.11.3')}
  <p>Охозия был отцом Иоаса. После смерти Охозии шесть лет царствовала его мать Гофолия. Иосавеф спрятала Иоаса, и на престол он вступил семилетним.</p>
  <details><summary>Прочитать о спасении Иоаса</summary>${scripture('2KI.11.2')}${scripture('2KI.11.21')}</details>
  <button class="textAction" data-regal="athaliah">Гофолия в летописи ${glyph('next')}</button>`;
}
const checks = {
  sons: [
    'Кто назван сразу после Иуды в перечне по матерям?',
    ['Дан', 'Иссахар', 'Иосиф'],
    1,
    'При рождении за Иудой следует Дан. В Быт 35:23 сначала перечислены все сыновья Лии.',
    'GEN.35.23',
  ],
  ruth: [
    'Кем Овид приходится Давиду?',
    ['Отцом', 'Дедом', 'Прадедом'],
    1,
    'Овид — отец Иессея, а Иессей — отец Давида.',
    'RUT.4.22',
  ],
  gap: [
    'Кто царствовал, пока Иоас был скрыт?',
    ['Гофолия', 'Амасия', 'Озия'],
    0,
    'В родословии сопоставляются поколения. Сроки правления отвечают на другой вопрос.',
    '2KI.11.3',
  ],
};
function selfCheck() {
  const [question, options, right, why, key] = checks[page.name];
  return `<details class="selfCheck" ${page.checkOpen ? 'open' : ''}><summary>Проверить себя</summary><fieldset><legend>${question}</legend>
 <div>${options.map((v, i) => `<button data-answer="${i}" aria-pressed="${i === page.answer}">${v}</button>`).join('')}</div></fieldset>
 <div class="response" role="status">${page.answer === undefined ? '' : `<p><b>${page.answer === right ? 'Верно.' : 'Сверьтесь со стихом.'}</b> ${why}</p>${scripture(key)}`}</div></details>`;
}
function handout() {
  const [, title, question, ref, no] = readingsIndex.find((x) => x[0] === page.name);
  let illustration = '',
    passages = [],
    caption = '';
  if (page.name === 'sons') {
    illustration = weave(-1, false, true);
    passages = families.map((f) => f.keyVerse);
    caption =
      'Слева порядок рождения по Быт 29–30 и 35:18. Справа место в перечне по матерям в Быт 35:23–26. Сведения о Валле и Зелфе приведены по тексту Писания.';
  } else if (page.name === 'ruth') {
    illustration = ruthPlate(3);
    passages = ['RUT.4.13', 'RUT.4.17', 'MAT.1.5', 'RUT.4.22'];
    caption =
      'Соседки радуются о Ноемини. Кто родил Овида? Сравните, как об этом говорят рассказ о Руфи и родословие в Евангелии от Матфея.';
  } else {
    illustration = royalPlate(true) + thronePlate();
    passages = ['MAT.1.8', '1CH.3.11', '1CH.3.12', '2KI.11.3'];
    caption =
      'Азария и Озия — два имени одного царя (4 Цар 14:21 и 2 Пар 26:1). Сравните родословие и порядок восшествия на престол.';
  }
  return `<div class="printBand"><span>Книга родов</span><span>Глава ${no}　·　${ref}</span></div>
 <div class="printHead"><h1>${title}</h1>${question}</div>
 <div class="printColumns"><div class="printArt">${illustration}</div><div class="printText">${passages.map(scripture).join('')}<p>${caption}</p></div></div>
 <div class="printBand"><span>Библейское родословие</span><span>${checks[page.name][0]}</span></div>`;
}
