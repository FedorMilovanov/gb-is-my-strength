// Three authored readings. Pointers below refer to people in the shared adapter.
// Narrative milestones are distinct from assertions about family edges.
const episodes = {
  abram: {
    heading: 'Авраам',
    subtitle: 'Под звёздами',
    family: 'Семья Авраама',
    line: ['terah', 'abram', 'isaac', 'jacob'],
    text: 'У шатра темнеет. За все годы странствий у Аврама и Сары так и не родился сын. Когда Аврам спрашивает, кто унаследует его дом, Бог выводит его наружу и велит сосчитать звёзды. Столько будет у него потомков. Аврам верит Господу.',
    ref: 'Бытие 15:1–6',
    events: [
      [
        'Из Харрана',
        'Быт 12:1–5',
        'Авраму семьдесят пять лет. Вместе с Сарой и Лотом он покидает Харран и направляется в Ханаан. Обещание великого народа дано ещё в начале пути.',
      ],
      [
        'Два новых имени',
        'Быт 17:1–8, 15–19',
        'Аврам получает имя Авраам. Сара будет зваться Саррой. Бог называет по имени и их будущего сына — Исаака.',
      ],
      [
        'Смех Сарры',
        'Быт 21:1–7',
        'У Сарры родился сын. Аврааму уже сто лет. В словах Сарры вновь звучит смех, теперь это радость, которой она делится со всяким, кто услышит о рождении Исаака.',
      ],
    ],
  },
  jacob: {
    heading: 'Иаков',
    subtitle: 'До рассвета',
    family: 'Семья Иакова',
    line: ['isaac', 'jacob', 'judah', 'perez'],
    text: 'На другом берегу Иавока уже вся семья. Иаков остался один. До самой зари с ним борется Некто. Раненный в бедро, Иаков держится за Него и просит благословения. Солнце восходит над переправой. Навстречу Исаву идёт хромающий человек с новым именем — Израиль.',
    ref: 'Бытие 32:22–32',
    events: [
      [
        'Братья',
        'Быт 25:21–26',
        'Когда родился Исав, его брат Иаков держал его за пяту. Ещё до рождения близнецов Ревекка слышит о двух народах, которые произойдут от её сыновей.',
      ],
      [
        'Встреча с Исавом',
        'Быт 33:1–11',
        'Иаков выходит перед своей семьёй и кланяется. Исав бежит ему навстречу. Братья обнимаются и плачут.',
      ],
      [
        'Двенадцать сыновей',
        'Быт 35:22–26',
        'В конце главы сыновья Иакова перечислены по матерям. Одна из линий ведёт через Иуду к Давиду. Другая через Левия приводит к семье Аарона и Моисея.',
      ],
    ],
  },
  ruth: {
    heading: 'Руфь',
    subtitle: 'В начале жатвы',
    family: 'Семья Руфи',
    line: ['ruth', 'obed', 'jesse', 'david'],
    text: 'Две вдовы входят в Вифлеем, когда начинается жатва ячменя. Ноеминь возвращается домой. Для Руфи здесь всё чужое. Она выходит собирать оставшиеся за жнецами колосья и попадает на поле Вооза, родственника покойного мужа Ноемини.',
    ref: 'Руфь 1:19–2:7',
    events: [
      [
        'Дорога из Моава',
        'Руфь 1:6–18',
        'Ноеминь убеждает снох вернуться к родным. Руфь остаётся с ней. Она принимает народ Ноемини как свой, а её Бога как своего Бога.',
      ],
      [
        'Вода для жнецов',
        'Руфь 2:8–13',
        'Вооз просит Руфь остаться на его поле и разрешает пить из сосудов работников. Он уже слышал о том, что она сделала для свекрови.',
      ],
      [
        'Имя в родословии',
        'Руфь 4:13–22',
        'У Руфи и Вооза рождается Овид. Его внуком станет Давид. Так рассказ о двух женщинах заканчивается родословием царя.',
      ],
    ],
  },
};
function storybook(id, openPage = -1) {
  const ids = Object.keys(episodes),
    position = ids.indexOf(id);
  if (position < 0) return;
  const part = episodes[id];
  const nav = ids
    .map(
      (k, i) =>
        '<button data-story="' +
        k +
        '" aria-pressed="' +
        (k === id) +
        '"><b>' +
        ['I', 'II', 'III'][i] +
        '</b> ' +
        title(k) +
        '</button>',
    )
    .join('');
  const chain = part.line
    .map((key, i) => {
      const prior = part.line[i - 1];
      const e = prior && index.get(key).find((t) => t.id === prior).e;
      return (
        (e
          ? '<span class="proseEdge ' + (verified(e) ? '' : 'unread') + '" title="' + status(e) + '"></span>'
          : '') +
        '<button data-person="' +
        key +
        '" ' +
        (key === id ? 'class="here"' : '') +
        '>' +
        short(key) +
        '</button>'
      );
    })
    .join('');
  const scenes = part.events
    .map(
      ([name, ref, s], i) =>
        '<details name="episode" ' +
        (openPage === i ? 'open' : '') +
        '><summary><span>' +
        name +
        '</span><small>' +
        ref +
        '</small></summary><p>' +
        s +
        '</p></details>',
    )
    .join('');
  modalOpen(
    'Книга родов',
    '<div class="folioArt" style="--column:' +
      position * 50 +
      '%" aria-hidden="true"></div>' +
      '<div class="prose">' +
      '<nav aria-label="Иллюстрированные главы" class="booknav">' +
      nav +
      '</nav>' +
      '<div class="chapterTitle"><span class="caps">' +
      part.subtitle +
      '</span><h3>' +
      part.heading +
      '</h3><span dir="rtl" lang="he">' +
      escapeHTML(book[id].name.he) +
      '</span></div>' +
      '<p class="lead">' +
      part.text +
      '</p><p class="where">' +
      icon('book', 15) +
      ' ' +
      part.ref +
      '</p>' +
      '<div class="episodes">' +
      scenes +
      '</div>' +
      '<div class="proseKin" aria-label="Избранная линия">' +
      chain +
      '</div>' +
      '<div class="storyActions">' +
      '<button class="familyLink" data-person="' +
      id +
      '">' +
      icon('branch', 18) +
      part.family +
      icon('right', 16) +
      '</button>' +
      '<button class="familyLink secondary" data-person3d="' +
      id +
      '">' +
      icon('tree', 18) +
      'На 3D-древе' +
      icon('right', 16) +
      '</button></div>' +
      '</div>',
    'storybook',
  );
  dialog.dataset.story = id;
}
const threads = [
  [
    'Вместо Авеля',
    'Рассказ о детях Адама и Евы продолжается через Сифа. Рядом с его именем Бытие напоминает о погибшем брате Авеле.',
    'Быт 4:25–5:32',
    0,
  ],
  [
    'После потопа',
    'После разветвлённого перечня народов повествование вновь сужается до одной семьи. Через Сима родословие приводит к Фарре и Авраму.',
    'Быт 10–11',
    2,
  ],
  [
    'Сын обетования',
    'Между Авраамом и Иаковом одно имя — Исаак. Два поколения объединены и другой линией. Мать Иакова, Ревекка, происходит из семьи брата Авраама.',
    'Быт 22:20–23, 24, 25:19–26',
    3,
  ],
  [
    'Дом Иуды',
    'Из двенадцати сыновей Иакова эта ветвь продолжается через Иуду. У Фареса, Вооза и Овида показаны матери, которых Матфей упоминает в первых стихах Евангелия.',
    'Руфь 4:18–22 · Мф 1:2–6',
    6,
  ],
];
function openThread(n) {
  const [heading, text, ref, sheet] = threads[n],
    a = anchors[n],
    b = anchors[n + 1];
  const steps = [{ id: a }, ...downward(a, b)];
  const otherBranches = steps
    .map(({ id, e }, i) => {
      const second =
        e &&
        index
          .get(id)
          .find((t) => t.e.kind === 'parent' && t.e.to === id && t.id !== steps[i - 1].id && !conflict(t.e));
      return (
        '<li class="' +
        (e && !verified(e) ? 'unread' : '') +
        '">' +
        '<div class="generation">' +
        personButton(id) +
        (second
          ? '<button class="sideKin" data-person="' +
            second.id +
            '">' +
            label(second.e, second.id) +
            ' · ' +
            short(second.id) +
            '</button>'
          : '') +
        '</div>' +
        (e ? '<details><summary>' + evidence(e) + ' · основание</summary>' + proof(e) + '</details>' : '') +
        '</li>'
      );
    })
    .join('');
  modalOpen(
    title(a) + ' — ' + title(b),
    '<aside><div class="threadEnds">' +
      portrait(a, 68) +
      '<i></i>' +
      portrait(b, 68) +
      '</div><h3>' +
      heading +
      '</h3><p>' +
      text +
      '</p><p class="where">' +
      ref +
      '</p>' +
      '<button class="action" data-sheet="' +
      sheet +
      '">К схеме семей ' +
      icon('branch') +
      '</button></aside><ol>' +
      otherBranches +
      '</ol>',
    'thread',
  );
  dialog.dataset.thread = n;
}
