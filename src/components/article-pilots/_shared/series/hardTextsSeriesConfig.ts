/**
 * hardTextsSeriesConfig.ts — серия «Тайны человеческого сердца» на общем
 * series-движке (второй инстанс после Гилла).
 *
 * Всё серия-специфичное ДЕРИВИРУЕТСЯ из heartSeriesData (единый источник
 * порядка/минут/лент) — руками здесь живут только оглавления частей
 * (partToc), снятые с собранных статей, и обложки карточки «Сейчас читаете».
 * Quiz пуст → вкладка «Тест» в «Обучении» скрыта движком.
 *
 * СПУТНИКИ (SERIES-ENGINE-GUIDE §1): 18 материалов пяти Движений А–Д —
 * ярус tier:'satellite' с mark {kind:'letter'} и parent. В рельс и счёт
 * «Часть N из M» не входят; живут в аккордеоне «Оглавление части» под своей
 * родительской частью. Родители выбраны по канонической архитектуре серии
 * (docs/HEART-SERIES-ARCHITECTURE-2026-07-12.md):
 *   Движение А (где прячется сердце)      → часть I  (krajne, диагноз);
 *   Движения Б+В (выходы сердца; тьма)    → часть II (rimlyanam, война);
 *   Движение Г (война и перемена)         → часть III (novoe, перелом);
 *   Движение Д (помощь и финал)           → часть IV (serdce-duh, жизнь Духом).
 */
import { SERIES_CONFIGS, type SeriesConfig, type SeriesItem, type SeriesPageChromeData, type SeriesPartTocItem, defineSeriesConfig, sectionLabel } from './seriesConfig';
import covers from '../heart/heartArticleCovers.json';
import { HEART_SERIES_ITEMS, type HeartPageId } from '../heartSeriesData';

/** Оглавления частей ядра (H2 из собранных статей; карточка «Коротко» не
 *  входит — это резюме, а не раздел). Первый ряд каждой части помечен current
 *  для стартового состояния аккордеона. */
const HARD_TEXTS_PART_TOC: Record<HeartPageId, SeriesPartTocItem[]> = {
  prolog: [
    { href: '#nepravilno-slyshim', label: 'Почему мы неправильно слышим слово «сердце»', level: 2, current: true },
    { href: '#vnutrenniy-chelovek', label: 'Сердце — весь внутренний человек перед Богом', level: 2 },
    { href: '#serdce-dusha-duh', label: 'Сердце, душа, дух и ум: один человек с разных сторон', level: 2 },
    { href: '#bog-trebuet-vsyo', label: 'Бог требует всё сердце', level: 2 },
    { href: '#bog-vidit-serdce', label: 'Бог видит и испытывает сердце', level: 2 },
    { href: '#serdce-myslit', label: 'Сердце мыслит, помнит, рассуждает', level: 2 },
    { href: '#serdce-reshaet', label: 'Сердце решает: воля, намерение, направление', level: 2 },
    { href: '#serdce-lyubit', label: 'Сердце любит, доверяет и ищет сокровище', level: 2 },
    { href: '#serdce-chuvstvuet', label: 'Да, сердце чувствует — но чувство не одно', level: 2 },
    { href: '#serdce-govorit', label: 'Сердце говорит и действует: источник', level: 2 },
    { href: '#serdce-sovest', label: 'Сердце как совесть: внутренний свидетель', level: 2 },
    { href: '#padshee-serdce', label: 'Падшее сердце: обман, ожесточение, нечистота', level: 2 },
    { href: '#novoe-serdce', label: 'Новое сердце: обетование и Дух', level: 2 },
    { href: '#serdce-veruet', label: 'Сердцем веруют', level: 2 },
    { href: '#hranit-serdce', label: 'Сердце верующего: хранить и освящать', level: 2 },
    { href: '#serdce-boga', label: 'У Бога тоже есть сердце', level: 2 },
    { href: '#karta-pisaniya', label: 'Карта Писания: сердце по граням', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Чего не мог видеть Илий', level: 2 },
    { href: '#vyhod', label: 'Выход: не «слушай сердце», а неси сердце к Богу', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  krajne: [
    { href: '#istoricheskiy-fon', label: 'I. Исторический фон: почему Иеремия говорит так резко', level: 2, current: true },
    { href: '#greh-vyrezannyy', label: 'II. Иеремия 17:1–4 — грех, вырезанный в человеке', level: 2 },
    { href: '#dva-obraza-doveriya', label: 'III. Иеремия 17:5–8 — два образа доверия', level: 2 },
    { href: '#serdce-istochnik-samoobmana', label: 'IV. Иеремия 17:9–10 — сердце как источник самообмана', level: 2 },
    { href: '#otnositsya-li-k-veruyushchemu', label: 'V. Относится ли Иеремия 17:9 к верующему?', level: 2 },
    { href: '#chto-izmenilos', label: 'VI. Что изменилось у верующего — и что ещё не исчезло', level: 2 },
    { href: '#kak-greh-stanovitsya-strukturoy', label: 'VII. Как грех становится структурой', level: 2 },
    { href: '#kak-nelzya-primenyat', label: 'VIII. Как нельзя применять эти тексты к христианину', level: 2 },
    { href: '#praktika', label: 'IX. Практика: как жить с этим диагнозом', level: 2 },
    { href: '#velikaya-nadezhda', label: 'X. Великая надежда: Бог пишет поверх того, что не смогли стереть мы', level: 2 },
    { href: '#sec-quiz', label: 'Проверь себя', level: 2 },
    { href: '#zaklyuchenie', label: 'Заключение', level: 2 },
    { href: '#istochniki', label: 'Использованные источники', level: 2 },
    { href: '#literatura', label: 'Рекомендуемая литература', level: 2 },
    { href: '#spravka', label: 'Часто задаваемые вопросы', level: 2 },
  ],
  rimlyanam: [
    { href: '#vopros', label: 'I. В чём именно вопрос', level: 2, current: true },
    { href: '#struktura', label: 'II. Римлянам 6–8: три звена одной цепи', level: 2 },
    { href: '#tekst', label: 'III. Что именно повторяется в Рим. 7:14–25', level: 2 },
    { href: '#pozitsiya-veruyushchiy', label: 'IV. Позиция 1: Павел описывает верующего', level: 2 },
    { href: '#pozitsiya-neveruyushchiy', label: 'V. Позиция 2: Павел описывает человека под законом до освобождения Духом', level: 2 },
    { href: '#lloyd-jones', label: 'VI. Ллойд-Джонс: не зрелый христианин и не обычный невозрождённый', level: 2 },
    { href: '#tmsj', label: 'VII. TMSJ / Джей Стрит: старозаветная борьба глазами Нового Завета', level: 2 },
    { href: '#vyvod', label: 'VIII. Почему я считаю, что Рим. 7 применим к верующему', level: 2 },
    { href: '#pastyrskoe', label: 'IX. Пастырский вывод: кому Рим. 7 утешение, а кому предупреждение', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'О чём умолчал завистник', level: 2 },
    { href: '#kak-otlichit', label: 'Первый разговор после молитвы', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  novoe: [
    { href: '#ne-radi-vas', label: 'Из-за кого народы заговорили о Господе', level: 2, current: true },
    { href: '#obrezanie-serdca', label: 'Когда же они обратятся всем сердцем?', level: 2 },
    { href: '#dam-serdce-novoe', label: '«Дам вам сердце новое»', level: 2 },
    { href: '#sotvorite-sebe', label: 'Зачем же Бог велит сотворить себе сердце?', level: 2 },
    { href: '#ne-remont-a-rozhdenie', label: 'Что должен был знать учитель Израиля', level: 2 },
    { href: '#zavet-na-serdce', label: 'Завет, написанный на сердце', level: 2 },
    { href: '#chto-novo-chto-net', label: 'Зачем писать письмо на плоти?', level: 2 },
    { href: '#lidiya', label: 'Кто открыл сердце Лидии?', level: 2 },
    { href: '#fundament', label: 'О чём я прошу, когда молюсь за другого', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Чем Лидия убедила апостолов', level: 2 },
    { href: '#kak-uznat', label: 'Как узнать новое сердце в себе', level: 2 },
    { href: '#vyhod', label: 'Что вспомнит Израиль и чего не вспомнит Бог', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  'serdce-duh': [
    { href: '#net-osuzhdeniya', label: 'Начало — не усилие, а «нет осуждения»', level: 2, current: true },
    { href: '#pomyshleniya', label: 'Новый строй мыслей', level: 2 },
    { href: '#duh-zhivet', label: 'Дух живёт в вас', level: 2 },
    { href: '#duh-usynovleniya', label: 'Дух усыновления, а не рабства', level: 2 },
    { href: '#stenanie-tvari', label: 'Стенание твари и стенание сердца', level: 2 },
    { href: '#sila-i-nemoshch', label: 'Дух ходатайствует в немощи', level: 2 },
    { href: '#zolotaya-cep', label: 'Золотая цепь спасения', level: 2 },
    { href: '#ostatok', label: 'Избран народ. А как же я?', level: 2 },
    { href: '#esli-bog-za-nas', label: 'Если Бог за нас', level: 2 },
    { href: '#dvoynoe-hodatajstvo', label: 'Кто осудит? Двойное ходатайство', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'О чём я побоюсь попросить отца', level: 2 },
    { href: '#kak-uznat', label: 'Как узнать жизнь по Духу в себе', level: 2 },
    { href: '#vyhod', label: 'Выход: ничто не отлучит', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  spravochnik: [
    { href: '#formula', label: 'I. Что Библия называет сердцем', level: 2, current: true },
    { href: '#indeks', label: 'II. Где Писание говорит о сердце', level: 2 },
    { href: '#slovar', label: 'III. Словарь оригинала', level: 2 },
    { href: '#sostoyaniya', label: 'IV. Четыре состояния сердца и четыре свободы воли', level: 2 },
    { href: '#setki', label: 'V. Вопросы для самоиспытания', level: 2 },
    { href: '#citaty', label: 'VI. Слова Писания и мысли двух проповедников', level: 2 },
    { href: '#ispovedanie', label: 'VII. О чём говорят баптисты в исповедании 1689 года', level: 2 },
    { href: '#vyvody', label: 'VIII. Шесть вопросов о перемене сердца', level: 2 },
    { href: '#seriya', label: 'IX. Вся серия по порядку', level: 2 },
    { href: '#istochniki', label: 'Источники справочника', level: 2 },
  ],
};

/** Обложка карточки «Сейчас читаете» (относительно /articles/<slug>/). */
const RAIL_COVERS: Record<HeartPageId, string> = {
  prolog: '../../images/og-series-heart-600w.webp',
  krajne: '../../images/og-krajne-isporcheno-600w.webp',
  rimlyanam: '../../images/og-rimlyanam-7-600w.webp',
  novoe: '../../images/ieremia-new-heart-600w.webp',
  'serdce-duh': '../../images/og-series-heart-600w.webp',
  spravochnik: '../../images/og-serdce-spravochnik-600w.webp',
};

/* ============================ СПУТНИКИ (А–Д) ============================ */

interface HeartSatelliteDef {
  id: string;
  slug: string;
  minutes: number;
  railTitle: string;       // заголовок карточки «Сейчас читаете» / оверлея
  shortTitle: string;      // строка спутника в аккордеоне
}

const HEART_SATELLITES: HeartSatelliteDef[] = [
  // Движение А. Где прячется сердце → часть I (диагноз)
  { id: 'idoly', slug: 'skrytye-idoly-serdca', minutes: 22,
    railTitle: 'Скрытые идолы сердца', shortTitle: 'Чему сердце поклоняется, не замечая' },
  { id: 'religioznoe', slug: 'religioznoe-serdce', minutes: 14,
    railTitle: 'Религиозное сердце', shortTitle: 'Зачем фарисею понадобился мытарь' },
  { id: 'sovest', slug: 'sovest-vnutrenniy-sud', minutes: 21,
    railTitle: 'Совесть: внутренний суд', shortTitle: 'Судья, с которым сердце торгуется' },
  { id: 'myslennaya', slug: 'myslennaya-zhizn-serdca', minutes: 22,
    railTitle: 'Мысленная жизнь сердца', shortTitle: 'Поток мыслей и библейская медитация' },
  { id: 'dorozhki', slug: 'starye-dorozhki-serdca', minutes: 23,
    railTitle: 'Старые дорожки сердца', shortTitle: 'Привычка, детство и стыд' },
  // Движение Б. Сердце выходит наружу → часть II (война в членах)
  { id: 'yazyk', slug: 'serdce-i-yazyk', minutes: 21,
    railTitle: 'Сердце и язык', shortTitle: 'Кто заговорил об отречении' },
  { id: 'telo', slug: 'serdce-i-telo', minutes: 20,
    railTitle: 'Сердце и тело', shortTitle: 'Кому служат мои руки' },
  { id: 'sokrovishche', slug: 'serdce-i-sokrovishche', minutes: 16,
    railTitle: 'Сердце и сокровище', shortTitle: 'Хлеба много. Откуда взялись годы?' },
  // Движение В. Сердце в темноте → часть II («бедный я человек»)
  { id: 'tma', slug: 'tma-na-serdce', minutes: 18,
    railTitle: 'Тьма на сердце', shortTitle: 'Всегда ли уныние — грех?' },
  { id: 'skorb', slug: 'serdce-pod-skorbyu', minutes: 21,
    railTitle: 'Сердце под скорбью', shortTitle: 'Кого Павел ждал в Троаде' },
  // Движение Г. Война и перемена → часть III (перелом)
  { id: 'menyaetsya', slug: 'kak-menyaetsya-serdce', minutes: 24,
    railTitle: 'Как меняется сердце', shortTitle: 'Умерщвление греха и новая любовь' },
  { id: 'iskushenie', slug: 'serdce-i-iskushenie', minutes: 20,
    railTitle: 'Сердце и искушение', shortTitle: 'Чему обрадовался пианист' },
  { id: 'hranit', slug: 'kak-hranit-serdce', minutes: 18,
    railTitle: 'Как хранить сердце', shortTitle: 'Кто бодрствовал в саду' },
  { id: 'strah', slug: 'strah-bozhij-rabskij-ili-synovnij', minutes: 22,
    railTitle: 'Страх Божий', shortTitle: 'В день жатвы пошёл дождь' },
  { id: 'svoboda', slug: 'svoboda-vo-hriste', minutes: 20,
    railTitle: 'Свобода во Христе', shortTitle: 'Почему освобождённые ещё воюют' },
  // Движение Д. Помощь и финал → часть IV (жизнь Духом)
  { id: 'odinochku', slug: 'serdce-ne-v-odinochku', minutes: 22,
    railTitle: 'Сердце не в одиночку', shortTitle: 'Когда вдвоём легче заблуждаться' },
  { id: 'hrista', slug: 'serdce-hrista-k-nemoshchnym', minutes: 26,
    railTitle: 'Сердце Христа', shortTitle: 'Образ Отца, Спаситель врагов, сила немощным' },
  { id: 'osvobozhdennoe', slug: 'osvobozhdennoe-serdce', minutes: 25,
    railTitle: 'Освобождённое сердце', shortTitle: 'Конец войне: вечный покой' },
];

/** Оглавления спутников (H2 собранных статей). */
const HEART_SATELLITE_TOC: Record<string, SeriesPartTocItem[]> = {
  idoly: [
    { href: '#serdce-poklonyaetsya', label: 'Праздник назначили на завтра', level: 2, current: true },
    { href: '#serdce-ishchet-sokrovishche', label: 'Чего недоставало в земле, где течёт молоко и мёд', level: 2 },
    { href: '#idol-vnutri', label: 'Приём у пророка', level: 2 },
    { href: '#masterskaya-idolov', label: 'Что делает рука, когда ум уже закончил свою работу', level: 2 },
    { href: '#mehanizm-obmena', label: 'Кто кормит ефесского серебряника', level: 2 },
    { href: '#tverdo-no-chestno', label: 'Тот, без кого мне трудно жить', level: 2 },
    { href: '#rentgen-serdca', label: 'Что следовало сделать с медным змеем', level: 2 },
    { href: '#peremena-novaya-lyubov', label: 'Как один идол изгоняет другого', level: 2 },
    { href: '#zaklyuchenie', label: 'Когда допоют последний куплет', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  religioznoe: [
    { href: '#ustami-chtut', label: 'Что услышал отец, когда сын заговорил о Боге', level: 2, current: true },
    { href: '#pochti-hristianin', label: 'Когда моё служение действительно кому-то помогло', level: 2 },
    { href: '#farisey-mytar', label: 'Зачем фарисею понадобился мытарь', level: 2 },
    { href: '#prakticheskiy-ateizm', label: 'Кто распоряжается днём поста', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'После тяжёлого разговора с церковью', level: 2 },
    { href: '#kak-otlichit', label: 'Когда я успел отойти от зеркала', level: 2 },
    { href: '#vyhod', label: 'С чем идти домой', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  sovest: [
    { href: '#chto-takoe-sovest', label: 'Свидетель, которого можно вызвать в свою пользу', level: 2, current: true },
    { href: '#vnutrennyaya-advokatura', label: 'В чём Павел себе не доверял', level: 2 },
    { href: '#tipologiya-sovesti', label: 'Кому принадлежат три манго', level: 2 },
    { href: '#lozhnyj-mir', label: 'Чему научился брат, глядя, как я ем', level: 2 },
    { href: '#ozhestochenie-vs-borba', label: 'Капище, мясной ряд и обед у соседа', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Две благодарственные молитвы', level: 2 },
    { href: '#klejmo-i-krov', label: 'Когда испорченная совесть вводит новые запреты', level: 2 },
    { href: '#serdce-bolshe-serdca', label: 'Что именно обо мне знает Бог', level: 2 },
    { href: '#kak-otlichit', label: 'Разговор, о котором умолчал водитель', level: 2 },
    { href: '#vyhod', label: 'Для чего очищена совесть', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  myslennaya: [
    { href: '#potok-myslej-sledy-serdca', label: 'Чего ждал хозяин, пока гость ел', level: 2, current: true },
    { href: '#voobrazhenie-fabrika-boga', label: 'У кого я научился так думать о Боге', level: 2 },
    { href: '#myslednye-pomysly', label: 'Кому в доме приготовлена постель', level: 2 },
    { href: '#ne-vsyakaya-mysl-eto-ty', label: 'Если гость так и не уходит', level: 2 },
    { href: '#bibleiskaya-meditatsiya', label: 'О чём размышляют в первых двух псалмах', level: 2 },
    { href: '#obekty-meditatsii', label: 'Светильник у ног человека, попавшего в беду', level: 2 },
    { href: '#protokol', label: 'Асаф не мог сомкнуть глаз', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Две сестры, о которых Павел помнил доброе', level: 2 },
    { href: '#kak-otlichit', label: 'Почему Павел поправил себя, поблагодарив за подарок', level: 2 },
    { href: '#vyhod', label: 'У дверей после собрания', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  dorozhki: [
    { href: '#ya-prosto-takoj', label: 'Голос, который сын слышал ещё в субботу', level: 2, current: true },
    { href: '#skorost-ne-napravlenie', label: 'Сколько воли было в том, что теперь выходит невольно', level: 2 },
    { href: '#vtoraya-natura', label: 'Что осталось от льняного пояса', level: 2 },
    { href: '#pamyat-i-telo', label: 'Человек в амфитеатре закрыл глаза', level: 2 },
    { href: '#detstvo', label: 'Что увидел внук', level: 2 },
    { href: '#styd', label: 'Две женщины по имени Фамарь', level: 2 },
    { href: '#strah-cheloveka', label: 'Кому послали одежду и кому послали печать', level: 2 },
    { href: '#bystrota-ne-prigovor', label: 'Опять можно идти домой без брата', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Два сына у моего отца', level: 2 },
    { href: '#kak-otlichit', label: 'Чему ещё можно научиться', level: 2 },
    { href: '#vyhod', label: 'Путевые знаки на обратной дороге', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  yazyk: [
    { href: '#yazyk-forma-serdca', label: 'Кому Христос вернул речь', level: 2, current: true },
    { href: '#dazhe-prazdnoe-slovo', label: 'Что будет предъявлено на суде', level: 2 },
    { href: '#malenkij-chlen', label: 'Кто в доме уже стал учителем', level: 2 },
    { href: '#blagoslovenie-i-proklyatie', label: 'Один голос на оба дела', level: 2 },
    { href: '#ne-lechitsya-vezhlivostyu', label: 'Просьба, которую произносит сам язык', level: 2 },
    { href: '#smert-i-zhizn', label: 'Какую правду Доик рассказал царю', level: 2 },
    { href: '#ne-zakryvat-rot-plachushchemu', label: 'Кому можно рассказать о чужом грехе', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Что передала бы Моника', level: 2 },
    { href: '#kak-otlichit', label: 'Кому я ещё должен позвонить', level: 2 },
    { href: '#vyhod', label: 'Кто заговорил об отречении', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  telo: [
    { href: '#telo-ne-vrag', label: 'Что обещано смертному телу', level: 2, current: true },
    { href: '#chleny-oruzhie', label: 'Кому я отдал свои руки', level: 2 },
    { href: '#hram-kuplennyj', label: 'Зачем говорить о воскресении человеку, идущему к блуднице', level: 2 },
    { href: '#zhivaya-zhertva', label: 'Кто решает, чьим телом жертвовать', level: 2 },
    { href: '#komfort-gospodin', label: 'Дорогая чашка чая', level: 2 },
    { href: '#ustalost', label: 'Зачем ангел вернулся к Илии', level: 2 },
    { href: '#ne-hlebom-odnim', label: 'За чьим столом я научился есть', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Что Павел усмирял в себе', level: 2 },
    { href: '#kak-otlichit', label: 'Кто вышел из синагоги с ожесточённым сердцем', level: 2 },
    { href: '#vyhod', label: 'Что остаётся тому, кого кормят с ложки', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  sokrovishche: [
    { href: '#bogatyj-bezumec', label: 'Откуда он взял столько лет', level: 2, current: true },
    { href: '#koren-ne-dengi', label: 'Кто заработал на благочестии', level: 2 },
    { href: '#dovolstvo-vyuchennoe', label: 'Хорошо ли поступили филиппийцы', level: 2 },
    { href: '#osnovanie-prisutstvie', label: 'Можно ли довольному человеку просить о помощи', level: 2 },
    { href: '#bednaya-i-bogataya-zhadnost', label: 'Просьба, которую трудно повторить за Агуром', level: 2 },
    { href: '#hristos-obnishchal', label: 'Чья нужда будет следующей', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Кому принадлежит то, что я собираюсь пожертвовать', level: 2 },
    { href: '#kak-otlichit', label: 'Куда вслед за деньгами отправилось сердце', level: 2 },
    { href: '#vyhod', label: 'Если бы братья вернулись вместе', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  tma: [
    { href: '#pered-bogom', label: 'Сначала — человек перед Богом', level: 2, current: true },
    { href: '#ditya-sveta-vo-tme', label: 'Дитя света, ходящее во тьме', level: 2 },
    { href: '#psalmopevec-sporit', label: 'Псалмопевец спорит с собственной душой', level: 2 },
    { href: '#ne-odin-diagnoz', label: 'Одна тьма — несколько уровней вопроса', level: 2 },
    { href: '#kogda-tma-bolezn', label: 'Болезнь души — но не вне тела', level: 2 },
    { href: '#iliya-pod-mozhzhevelnikom', label: 'Илия под можжевельником', level: 2 },
    { href: '#kogda-vina-realna', label: 'Когда тьма связана с реальной виной: Давид', level: 2 },
    { href: '#oblichenie-i-obvinenie', label: 'Обличение и обвинение — не одно и то же', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Кто будет петь восемьдесят седьмой псалом', level: 2 },
    { href: '#so-svoej-tmoj', label: 'Как быть с собственной тьмой', level: 2 },
    { href: '#vyhod', label: 'Выход: не свет по требованию, а верность в темноте', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  skorb: [
    { href: '#stradanie-vskryvaet', label: 'Что Павел решил рассказать о себе', level: 2, current: true },
    { href: '#ne-vsyakaya-bol-nakazanie', label: 'Что забыли положить на весы', level: 2 },
    { href: '#ispytanie-ne-iskushenie', label: 'Зачем надеющемуся ещё одна надежда', level: 2 },
    { href: '#plach-forma-very', label: 'Когда не можешь допеть псалом', level: 2 },
    { href: '#providenie-ne-molotok', label: 'Чего мы не знаем за два стиха до обещания', level: 2 },
    { href: '#uteshenie-bez-deshevyh-otvetov', label: 'Дважды услышанные слова', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Слёзы, которых никто не видел', level: 2 },
    { href: '#kak-otlichit', label: 'Можно ли просить, чтобы Господь это убрал', level: 2 },
    { href: '#vyhod', label: 'Человек, которого не было в Троаде', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  menyaetsya: [
    { href: '#dva-nevernyh-otveta', label: 'За что я благодарен чужой беде', level: 2, current: true },
    { href: '#ostayushchiysya-i-carstvuyushchiy', label: 'Кому я ещё должен', level: 2 },
    { href: '#ne-zakon-a-blagodat', label: 'Где состоялся суд над грехом', level: 2 },
    { href: '#umershchvlenie', label: 'Почему сразу после угрозы слышно «Авва, Отче!»', level: 2 },
    { href: '#novaya-lyubov', label: 'Отчего Павел радуется успеху соперников', level: 2 },
    { href: '#gde-idyot-boj', label: 'Гнев ушёл. Что стало с братом?', level: 2 },
    { href: '#odezhda', label: 'Куда в разговоре о моей душе вошёл скиф', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'У Филимона просят успокоить одно сердце', level: 2 },
    { href: '#dlya-sebya', label: 'Если завтра я опять окажусь прав', level: 2 },
    { href: '#vyhod', label: 'Кто поедет за стариками', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  iskushenie: [
    { href: '#iskushenie-ne-greh', label: 'Кто привёл Сына в пустыню', level: 2, current: true },
    { href: '#anatomiya', label: 'Два рождения в одном абзаце', level: 2 },
    { href: '#vojti-v-iskushenie', label: 'Пока я ещё ничего не сделал', level: 2 },
    { href: '#primanka-i-kryuchok', label: 'Кому я уже успел сыграть', level: 2 },
    { href: '#znaj-svoj-sostav', label: 'Когда я решил отказаться', level: 2 },
    { href: '#ne-tolko-strah', label: 'Что осталось в руке у жены Потифара', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Даст ли Бог больше, чем я могу вынести', level: 2 },
    { href: '#dlya-sebya', label: 'Можно ли покаяться в понедельник', level: 2 },
    { href: '#vyhod', label: 'Что сказать брату по телефону', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  hranit: [
    { href: '#istochnik', label: 'Что отец велел сыну хранить дважды', level: 2, current: true },
    { href: '#ne-razovaya-pobeda', label: 'Что изменится у дверей дома', level: 2 },
    { href: '#sezony', label: 'О чём легче молиться на голодный желудок', level: 2 },
    { href: '#sredstva-blagodati', label: 'Как пронести ссору через всю проповедь', level: 2 },
    { href: '#slovo-v-serdce', label: 'Слово, которое пришлось вспомнить дважды', level: 2 },
    { href: '#pamyat-strazh', label: 'Когда о заповеди спросит сын', level: 2 },
    { href: '#bditelnost', label: 'Кто молился в ту ночь', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Кого велел дождаться Павел', level: 2 },
    { href: '#kak-otlichit', label: 'Проверять ли сердце ещё раз перед сном', level: 2 },
    { href: '#vyhod', label: 'Что Пётр посоветовал остальным', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  strah: [
    { href: '#dva-straha', label: 'Не бойтесь. Только бойтесь Господа', level: 2, current: true },
    { href: '#sinai', label: 'Чего недоставало людям, которые дрожали у горы?', level: 2 },
    { href: '#gonit-proch', label: 'Что Адам сумел сказать о себе', level: 2 },
    { href: '#vlechet-k-bogu', label: 'Для чего у Господа прощение', level: 2 },
    { href: '#pochemu-putayut', label: 'Какой страх изгоняет любовь', level: 2 },
    { href: '#sud-otca', label: 'Почему Пётр напоминает детям о суде', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Когда возвращается прежний ужас', level: 2 },
    { href: '#kak-otlichit', label: 'Чему Давид начинает учить детей', level: 2 },
    { href: '#otvet', label: 'Когда страшно отвечать за правду', level: 2 },
    { href: '#vyhod', label: 'Кого я боюсь огорчить', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  svoboda: [
    { href: '#vopros-pavla', label: 'Зачем Павел задаёт один вопрос дважды?', level: 2, current: true },
    { href: '#mehanizm', label: 'Что вы исповедали в крещении?', level: 2 },
    { href: '#prestol-ne-prisutstvie', label: 'Если мы умерли для греха, зачем ему противиться?', level: 2 },
    { href: '#net-svobody-bez-hozyaina', label: 'Свобода человека, который стал рабом Богу', level: 2 },
    { href: '#slova-hrista', label: 'Кто останется в доме?', level: 2 },
    { href: '#svoboda-dlya-lyubvi', label: 'Что стало с руками, которыми он крал?', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Можно ли судить по силе искушения?', level: 2 },
    { href: '#kak-menyaet-borbu', label: 'Когда опять пора выписывать счёт', level: 2 },
    { href: '#vyhod', label: 'Чем кончится эта борьба?', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  odinochku: [
    { href: '#greh-trebuet-odinochestva', label: 'Когда вдвоём легче заблуждаться', level: 2, current: true },
    { href: '#ezhednevnoe-slovo', label: 'Сколько раз может наступить «ныне»', level: 2 },
    { href: '#nevozmozhno', label: 'Дважды «невозможно» в одной главе', level: 2 },
    { href: '#ispoved', label: 'Кто у постели больного попросит прощения', level: 2 },
    { href: '#vosstanovlenie', label: 'Носите бремена. Каждый понесёт своё', level: 2 },
    { href: '#priobresti-brata', label: 'Кто ещё должен услышать наш разговор', level: 2 },
    { href: '#dvoe-luchshe', label: 'У кого есть время поднять упавшего', level: 2 },
    { href: '#kogda-cerkov-vredit', label: 'Когда человеку опасно идти наедине', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Есть ли у брата право знать обо мне всё', level: 2 },
    { href: '#kak-otlichit', label: 'Когда церковь должна остановиться', level: 2 },
    { href: '#vyhod', label: 'О чём говорить, пока ещё можно сказать «сегодня»', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  hrista: [
    { href: '#obraz-otca', label: '«Видевший Меня видел Отца»', level: 2, current: true },
    { href: '#sovershennyj-chelovek', label: 'Что испытал Тот, Кто не согрешил', level: 2 },
    { href: '#pot-krik-borenie', label: 'Если Его услышали, почему Он умер?', level: 2 },
    { href: '#dva-estestva-odno-lico', label: 'Кого распяли в Иерусалиме?', level: 2 },
    { href: '#umer-za-vragov', label: 'Если за врагов Он умер, что сделает для примирённых?', level: 2 },
    { href: '#plot-nepobedimyj-vrag', label: 'Что теперь делать с враждой в себе', level: 2 },
    { href: '#serdce-hrista', label: 'Зачем уставшему человеку иго?', level: 2 },
    { href: '#nadlomlennaya-trost', label: 'Надломленная трость и курящийся лён', level: 2 },
    { href: '#slabaya-vera', label: 'Слабая вера — всё же вера', level: 2 },
    { href: '#slabost-vs-uverennost', label: 'Когда утешение становится оправданием', level: 2 },
    { href: '#plod-ne-spektakl', label: 'По каким плодам нас узнают', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Зачем в синагоге спросили о субботе', level: 2 },
    { href: '#kak-otlichit', label: 'Кого мы оставили стоять посреди спора', level: 2 },
    { href: '#vyhod', label: 'Зачем Он велел Марии идти к братьям', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
  osvobozhdennoe: [
    { href: '#vopl-i-otvet', label: 'Что ещё можно дать тому, кто уже со Христом', level: 2, current: true },
    { href: '#usynovlenie', label: 'Почему дети ещё ждут усыновления', level: 2 },
    { href: '#pervenets', label: 'Что, если мёртвые не воскресают?', level: 2 },
    { href: '#ne-besplotnoe-parenie', label: 'Что посеяли в землю', level: 2 },
    { href: '#chetyre-sostoyaniya', label: 'А если в новом мире всё начнётся сначала?', level: 2 },
    { href: '#ne-sposobno-greshit', label: 'Что останется от любви, если я уже не смогу изменить Господу?', level: 2 },
    { href: '#pobeda-nad-vragom', label: 'Чем смерть ещё может меня уязвить', level: 2 },
    { href: '#tverdo-ne-dubinkoy', label: 'Зачем очищать себя, если очищение довершит Христос', level: 2 },
    { href: '#kak-menyaet-borbu', label: 'На что в Коринфе пойдут деньги в первый день недели', level: 2 },
    { href: '#vyhod', label: 'Адрес в кармане пиджака', level: 2 },
    { href: '#istochniki', label: 'Источники и сверка', level: 2 },
  ],
};

/* ============================ Сборка конфига ============================ */

/* КНИГА (владелец 2026-07-15): «римские цифры — просто названия глав, а не
   статьи; внутри они раскрываются, как submenu, и там уже 1, 2, 3, 4 обычными
   цифрами статьи. Как в книге». Серия «Сердце» — первый книжный инстанс:
   бывшие «части» стали статьёй №1 своей главы, бывшие спутники — статьями
   2…N. Названия глав — по канонической архитектуре серии (диагноз / война /
   перелом / жизнь Духом). */

interface HeartChapterDef {
  id: string;
  roman: string;         // номер главы (I…IV)
  title: string;         // название главы — заголовок, НЕ статья
  lead: HeartPageId;     // бывшая «часть» — статья №1 главы
  extras: string[];      // бывшие спутники — статьи №2…N (в порядке чтения)
}

const HEART_CHAPTERS: HeartChapterDef[] = [
  { id: 'ch1', roman: 'I',   title: 'Диагноз сердца',      lead: 'krajne',     extras: ['idoly', 'religioznoe', 'sovest', 'myslennaya', 'dorozhki'] },
  { id: 'ch2', roman: 'II',  title: 'Сердце на войне',     lead: 'rimlyanam',  extras: ['yazyk', 'telo', 'sokrovishche', 'tma', 'skorb'] },
  { id: 'ch3', roman: 'III', title: 'Перелом и перемена',  lead: 'novoe',      extras: ['menyaetsya', 'iskushenie', 'hranit', 'strah', 'svoboda'] },
  { id: 'ch4', roman: 'IV',  title: 'Жизнь Духом',         lead: 'serdce-duh', extras: ['odinochku', 'hrista', 'osvobozhdennoe'] },
];

const satById = new Map(HEART_SATELLITES.map((s) => [s.id, s]));
const coreById = new Map(HEART_SERIES_ITEMS.map((i) => [i.id, i]));
const declOf = (n: number) => (n === 1 ? 'статья' : n < 5 ? 'статьи' : 'статей');

interface HeartBookPageDef {
  id: string;
  minutes: number;
}

function requireCorePage(pageId: HeartPageId) {
  const page = coreById.get(pageId);
  if (!page) throw new Error(`Missing heart core page: ${pageId}`);
  return page;
}

function requireSatellitePage(pageId: string) {
  const page = satById.get(pageId);
  if (!page) throw new Error(`Missing heart satellite page: ${pageId}`);
  return page;
}

/**
 * Единственная последовательность фактических страниц книги. Заголовки глав
 * сюда намеренно не входят: они группируют статьи, но не добавляют минуты.
 */
const HEART_BOOK_SEQUENCE: readonly HeartBookPageDef[] = [
  requireCorePage('prolog'),
  ...HEART_CHAPTERS.flatMap((chapter) => [
    requireCorePage(chapter.lead),
    ...chapter.extras.map(requireSatellitePage),
  ]),
  requireCorePage('spravochnik'),
].map(({ id, minutes }) => ({ id, minutes }));

const HEART_BOOK_TOTAL_MIN = HEART_BOOK_SEQUENCE.reduce((sum, page) => sum + page.minutes, 0);

const heartBookProgressById = new Map<string, { doneMin: number; partMin: number; totalMin: number }>();
let heartBookDoneMin = 0;
for (const page of HEART_BOOK_SEQUENCE) {
  if (heartBookProgressById.has(page.id)) throw new Error(`Duplicate heart book page: ${page.id}`);
  heartBookProgressById.set(page.id, {
    doneMin: heartBookDoneMin,
    partMin: page.minutes,
    totalMin: HEART_BOOK_TOTAL_MIN,
  });
  heartBookDoneMin += page.minutes;
}

function heartBookProgress(pageId: string) {
  const progress = heartBookProgressById.get(pageId);
  if (!progress) throw new Error(`Page is absent from heart book sequence: ${pageId}`);
  return progress;
}

const items: SeriesItem[] = [];
const pages: Record<string, SeriesPageChromeData> = {};

/** Страница-форзац (Введение/Справочник) — как раньше, вне глав. */
function pushLabelPage(pageId: HeartPageId): void {
  const item = coreById.get(pageId)!;
  const partWord = item.labelMark === 'Справ.' ? 'Справочник' : item.labelMark ?? '';
  const prog = heartBookProgress(item.id);
  const toc = HARD_TEXTS_PART_TOC[item.id];
  items.push({
    id: item.id,
    mark: { kind: 'label' as const, value: item.labelMark ?? '' },
    title: item.railTitle,
    shortTitle: item.railSub,
    href: `/articles/${item.slug}/`,
    readingTime: `${item.minutes} мин`,
    ribbon: item.ribbon,
  });
  pages[item.id] = {
    id: item.id,
    label: item.railTitle,
    title: item.railTitle,
    mobileSection: toc[0]?.label ?? item.railTitle,
    partLabel: `${partWord} · Содержание`,
    readingProgressDoneMin: prog.doneMin,
    readingProgressPartMin: prog.partMin,
    readingProgressTotalMin: prog.totalMin,
    railNowTitle: item.railTitle,
    railCover: RAIL_COVERS[item.id],
    partDialogLabel: `${partWord} · ${item.railTitle}`,
    partToc: toc,
  };
}

pushLabelPage('prolog');

for (const ch of HEART_CHAPTERS) {
  const lead = coreById.get(ch.lead)!;
  const extras = ch.extras.map((id) => satById.get(id)!);
  const chapterTitle = `Глава ${ch.roman}. ${ch.title}`;
  // Глава — заголовок-группа: не страница, href ведёт на первую статью.
  items.push({
    id: ch.id,
    mark: { kind: 'roman' as const, value: ch.roman },
    title: chapterTitle,
    shortTitle: ch.title,
    href: `/articles/${lead.slug}/`,
    readingTime: `${1 + extras.length} ${declOf(1 + extras.length)}`,
    tier: 'chapter' as const,
  });
  // Статья №1 — бывшая «часть» (полный хром, прогресс части как раньше).
  const leadProg = heartBookProgress(lead.id);
  const leadToc = HARD_TEXTS_PART_TOC[lead.id];
  items.push({
    id: lead.id,
    mark: { kind: 'arabic' as const, value: '1' },
    title: lead.railTitle,
    shortTitle: lead.railSub,
    href: `/articles/${lead.slug}/`,
    readingTime: `${lead.minutes} мин`,
    parent: ch.id,
  });
  pages[lead.id] = {
    id: lead.id,
    label: lead.railTitle,
    title: lead.railTitle,
    mobileSection: leadToc[0]?.label ?? lead.railTitle,
    partLabel: `Глава ${ch.roman} · Статья 1 · Содержание`,
    readingProgressDoneMin: leadProg.doneMin,
    readingProgressPartMin: leadProg.partMin,
    readingProgressTotalMin: leadProg.totalMin,
    railNowTitle: `1. ${lead.railTitle}`,
    railCover: RAIL_COVERS[lead.id],
    partDialogLabel: `Глава ${ch.roman} · ${lead.railTitle}`,
    partToc: leadToc,
  };
  // Статьи №2…N — бывшие спутники: полноценные статьи главы.
  extras.forEach((sat, i) => {
    const n = i + 2;
    const prog = heartBookProgress(sat.id);
    const toc = HEART_SATELLITE_TOC[sat.id];
    items.push({
      id: sat.id,
      mark: { kind: 'arabic' as const, value: String(n) },
      title: sat.railTitle,
      shortTitle: sat.shortTitle,
      href: `/articles/${sat.slug}/`,
      readingTime: `${sat.minutes} мин`,
      parent: ch.id,
    });
    pages[sat.id] = {
      id: sat.id,
      label: sat.railTitle,
      title: sat.railTitle,
      mobileSection: toc[0]?.label ?? sat.railTitle,
      partLabel: `Глава ${ch.roman} · Статья ${n} · Содержание`,
      readingProgressDoneMin: prog.doneMin,
      readingProgressPartMin: sat.minutes,
      readingProgressTotalMin: prog.totalMin,
      railNowTitle: `${n}. ${sat.railTitle}`,
      railCover: (covers as Partial<Record<string, { thumb: string }>>)[sat.id]?.thumb ?? '../../images/og-series-heart-600w.webp',
      partDialogLabel: `Глава ${ch.roman} · ${sat.railTitle}`,
      partToc: toc,
    };
  });
}

pushLabelPage('spravochnik');

export const HARD_TEXTS_SERIES: SeriesConfig = defineSeriesConfig({
  seriesId: 'hard-texts',
  seriesTitle: 'Тайны человеческого сердца',
  seriesTitleFull: 'Тайны человеческого сердца',
  shape: 'book',
  railBackHref: '../../hard-texts/',
  quiz: [],
  breadcrumbParent: { label: 'Публикации', href: '../../articles/' },
  items,
  pages,
});

// Регистрируем инстанс в общем реестре движка (lookup по seriesId).
SERIES_CONFIGS[HARD_TEXTS_SERIES.seriesId] = HARD_TEXTS_SERIES;

/** SITE_CONFIG and both Reader menus share the same section labels and anchors. */
export function heartPageToc(id: string) {
  return [
    { id: 'summary-title-auto', label: 'Коротко' },
    ...HARD_TEXTS_SERIES.pages[id].partToc.map(({ href, label }) => ({
      id: href.slice(1),
      label: sectionLabel(HARD_TEXTS_SERIES, label),
    })),
  ];
}
