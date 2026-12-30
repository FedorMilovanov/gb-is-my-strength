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
function weave(group, sort, printing = false) {
  const small = !printing && matchMedia('(max-width: 760px), (max-height: 530px)').matches;
  const order = sort ? families.flatMap((f) => f.ids) : sons;
  const to = families.flatMap((f) => f.ids),
    w = small ? 366 : 620,
    a = small ? 147 : 214,
    b = w - (small ? 112 : 179);
  const num = small ? 28 : 37,
    top = small ? 52 : 63,
    h = top + 11 * num + 26;
  const y = (i) => top + i * num;
  let threads = '',
    names = '',
    targets = '';
  for (const [j, id] of order.entries()) {
    const idx = to.indexOf(id),
      g = families.findIndex((f) => f.ids.includes(id));
    const orderNo = sons.indexOf(id) + 1;
    threads += `<path class="shade${g} ribbon ${g === group ? 'chosen' : ''}" d="M${a} ${y(j)} C${a + (b - a) * 0.49} ${y(j)} ${b - (b - a) * 0.49} ${y(idx)} ${b} ${y(idx)}"/>`;
    names += svgAction(
      `data-enter="${id}" class="shade${g}"`,
      a / 2,
      y(j),
      a,
      short(id) + ' · ' + book[id].first,
      `<text x="${-a / 2 + 9}" class="number">${orderNo}</text><text x="${-a / 2 + (small ? 34 : 45)}" class="son">${short(id)}</text><circle cx="${a / 2}" r="3" fill="currentColor"/>`,
    );
  }
  let k = 0;
  for (const [g, f] of families.entries()) {
    const start = y(k),
      end = y(k + f.ids.length - 1);
    const mid = (start + end) / 2;
    targets += `<g class="shade${g}"><path class="bracket" d="M${b} ${start}h8V${end}h-8M${b + 8} ${mid}h10"/>${f.ids.map((v, i) => `<circle cx="${b}" cy="${y(k + i)}" r="3" fill="currentColor"/>`).join('')}</g>`;
    targets += svgAction(
      `class="shade${g}" data-group="${g}" aria-pressed="${g === group}"`,
      (b + w) / 2,
      mid,
      w - b - 4,
      f.name + ', ' + f.ids.length,
      `<text class="mother" x="${(b - w) / 2 + 23}" y="-7">${f.name}</text><text class="number" x="${(b - w) / 2 + 23}" y="12">${sources.passages[f.keyVerse][0]}</text>`,
    );
    k += f.ids.length;
  }
  return `<svg class="weave ${small ? 'compact' : ''}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Сыновья Иакова в двух порядках"><text class="label" x="9" y="18">${sort ? 'По матерям' : 'По рождению'}</text><text class="label" text-anchor="end" x="${w - 10}" y="18">Бытие 35</text>${threads}${targets}${names}</svg>`;
}
function familyText(g) {
  const f = families[g];
  const memo = f.key
    ? 'У каждого имени можно проверить основание связи с матерью.'
    : 'В этом издании родословия мать не указана в связях этих сыновей. Здесь её имя взято из текста Бытия.';
  return `<div class="asideTitle shade${g}">${f.key ? portrait(f.key, 54) : glyph('book', 31)}<h2>${f.name}</h2></div>
 ${scripture(f.keyVerse)}<p>${f.note}</p>
 <div class="childLinks">${f.ids
   .map((id) => {
     const link = f.key && index.get(id).find((q) => q.id === f.key);
     return `<button data-enter="${id}"><span>${short(id)}</span><small>${link ? status(link.e) : 'По тексту'}</small>${glyph('right', 13)}</button>`;
   })
   .join('')}</div><p class="studyNote">${memo}</p>
 <button class="textAction" data-enter="jacob" data-dimension="3d">Семья в основном древе ${glyph('next')}</button>`;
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
function birthText(which) {
  const id = sons[which],
    f = families.find((m) => m.ids.includes(id));
  return `<div class="asideTitle"><h2>${short(id)}</h2><span class="smallCaps">${which + 1} из 12</span></div>
 ${scripture(sources.anchors[id])}
 <p>Мать — ${f.name}. ${f.note}</p>
 <details><summary>Сопоставить с перечнем по матерям</summary>${scripture(f.keyVerse)}</details>
 <div class="studyNote">Чем выше цветок, тем позднее рождение в рассказе Бытия. Расстояние между цветками не обозначает число лет.</div>
 <button class="textAction" data-enter="${id}" data-dimension="3d">Семья · ${short(id)} ${glyph('next')}</button>`;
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
      'Цифры показывают порядок рождения по Быт 29–30 и 35:18. Справа сыновья собраны по матерям. Сведения о Валле и Зелфе приведены по тексту Писания.';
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
