import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  defineSeriesConfig,
  type SeriesConfig, type SeriesItem, type SeriesPageChromeData,
} from '../../src/components/article-pilots/_shared/series/seriesConfig';

export type Witness = { title: string; locator: string; url: string; note: string; paragraphId: string };
export type Cycle = { mark: string; dates: string; title: string; chapters: Part[] };
export type Section = { id: string; title: string; level: 2 | 3; paragraphs: string[] };
export type Part = {
  id: string; title: string; short: string; number: number; era: 'ancient' | 'press' | 'hope';
  date: string; question: string; sections: Section[]; intro: string[]; sources: Witness[];
  minutes: number;
};
export const root = '/reformation/';

// Editorial captions only. The manuscripts, running order, headings, cycle
// boundaries and registered witness URLs come from the supplied local Research checkout.
type Link = [ref: string, paragraphStart: string, title: string, locator: string, note: string];
const entries: [string, string, string, string, Link[]][] = [
  ['vvedenie', 'От Эдема до Европы', 'Введение', 'Кто вправе исправлять царя, когда царь решил исправить богослужение?', [
    ['P116', 'Писец Шафан пришёл', 'Четвёртая книга Царств', '22:3–13 · Синодальный перевод', 'Шафан докладывает о деньгах на ремонт храма, затем читает книгу Закона. Проследите, что заставило Иосию разодрать одежды.'],
    ['P116:josiah', 'Книгу прочли ещё раз', 'Чтение перед народом', '4 Цар. 23:1–3 · Синодальный перевод', 'В первом рассказе читал писец. Теперь читает сам царь. Меняются и слушатели, и ответственность каждого.'],
  ]],
  ['evropa', 'Европа перед 1517 годом', '1450–1517', 'О какой реформе говорили с кафедры за девять лет до виттенбергского спора?', [
    ['P113', 'В четвёртом доводе Гейлер', 'Иоганн Гейлер. «Муравьи»', '20 марта 1508 · четвёртый довод · немецкий текст', 'Проповедник вверяет совету город, а горожанину собственный дом. У слова «реформа» уже есть история. Программа Лютера из этой проповеди ещё не следует.'],
  ]],
  ['indulgencii', 'Индульгенции и покаяние', '1517', 'Мимо кого прошёл человек, который торопился купить индульгенцию?', [
    ['P01', 'За что Лютер ставит помощь', 'Мартин Лютер. 95 тезисов', 'Тезисы 43–45 · Оксфордская транскрипция · латынь', 'В тезисе 43 Лютер сравнивает покупку с помощью бедному. В тезисе 45 появляется нуждающийся, которого покупатель увидел и оставил без помощи.'],
    ['P01', 'Как уловить разницу', 'Две сети Лютера', 'Тезисы 65–68 · Оксфордская транскрипция · латынь', 'Сравните окончания двух строк. Кого ловят в первой сети и что оказывается во второй? После этой перестановки иначе звучит похвала из следующего тезиса.'],
  ]],
  ['worms', 'Книги Лютера и Вормс', '1520–1521', 'Почему имперскому эдикту понадобилось перечислять, что читатель может сделать с книгой?', [
    ['P40', 'Что должен был сделать с книгой', 'Вормсский эдикт', 'Строки 435–455 · VD16 D 924 · немецкая транскрипция', 'В строках 443–445 перечислены действия читателя. В строках 448–455 появляется пища с каплей яда. Почему составители эдикта предусмотрели, что в запрещённой книге найдётся и доброе?'],
  ]],
  ['zurich', 'Цюрих и городской совет', '1523–1525', 'Что делать общине, если совет и читатели Писания расходятся в вопросе о крещении?', [
    ['P114', 'Что, если человек уже вырос', 'Конрад Гребель и его единомышленники. Письмо Томасу Мюнцеру', '5 сентября 1524 · раздел о крещении · немецкий текст', 'Начните с первого предложения раздела о крещении. Почему авторы ставят вопрос о церковном увещании ещё до крещения взрослого? Неизвестно, получил ли Мюнцер это письмо.'],
  ]],
  ['marburg', 'Спор о Вечере в Марбурге', '1529', 'Как подписать общую статью о Вечере и сохранить несогласие?', [
    ['P13:de', '**Пятнадцатая статья** начинается', 'Марбургские статьи на языке подписантов', 'Статья XV · 1529 · немецкая транскрипция по WA 30/3, с. 160–171', 'В первом абзаце найдите слово о духовном вкушении. О чём стороны всё ещё не договорились во втором? Затем сопоставьте английский перевод.'],
    ['P13', 'Но прочтём вторую часть статьи', 'Марбургские статьи', 'Статьи XIV–XV · английский перевод по Веймарскому изданию', 'Дочитайте последнюю статью до конца. За общим исповеданием следует оговорка о телесном присутствии, а за ней просьба о христианской любви.'],
  ]],
  ['schleitheim', 'Крещение, община и меч', '1527–1529', 'Кого община допускала к крещению и как она понимала власть меча?', [
    ['P10', '**Первая статья** начинает', 'Шляйтхаймские статьи', 'Статьи I–III · 1527 · английский перевод', 'Найдите просьбу самого крещаемого в статье I. В конце статьи II посмотрите, к какому моменту нужно закончить увещание. Что добавляет статья III?'],
    ['P116:brother', '**Вторая статья** говорит', 'Кто участвует во втором разговоре?', 'Мф. 18:15–17 · Синодальный перевод', 'В стихе 15 брат говорит с братом наедине. В стихе 16 появляются свидетели. Прочтите, при каком условии дело доходит до всей церкви.'],
    ['P117', 'Рядом с этими словами', 'Шляйтхаймские статьи на немецком', 'Статьи I–II · GHDI · по транскрипции музея Шляйтхайма', 'В конце статьи I стоит Мф. 27. В статье II найдите ссылку на Мф. 18. Прочтите следующее предложение до слов о единой чаше и сравните с английским текстом.'],
    ['P10', 'Рядом с этими словами', 'Те же места в английском переводе', 'Статьи I–II · GHDI · издание У. Эстепа, 1976, с. 100–105', 'В конце статьи I стоит Мф. 28. В последнем абзаце статьи II перед словами о преломлении хлеба напечатано «Mt. 5». По этим двум публикациям нельзя установить, кто и когда изменил ссылку.'],
    ['P116:gift', 'Что меняется, если прочесть оба места', 'Дар перед жертвенником', 'Мф. 5:23–24 · Синодальный перевод', 'Для сопоставления мы выбрали стихи 23–24. Почему Христос останавливает человека, который уже подошёл к жертвеннику? Проследите порядок действий вплоть до его возвращения.'],
    ['P10', 'Распространённое заблуждение связано с **шестой', 'Меч и отлучение', 'Шляйтхаймские статьи · статья VI · английский перевод', 'Сопоставьте первые два абзаца. Какую задачу братья признают за властью и какую меру оставляют общине?'],
  ]],
  ['krestyane', 'Лютер и Крестьянская война', '1524–1525', 'Почему крестьяне включили в одно требование свободу и повиновение?', [
    ['P115', '**Третья статья** ставит', 'Двенадцать статей швабских крестьян', 'Статья III · 1525 · немецкая транскрипция по изданию Гюнтера Франца, 1963', 'Крестьяне обосновывают искуплением Христовым требование личной свободы. В той же статье они обещают повиноваться власти в правых делах.'],
    ['P76', '**Третья статья** ставит', 'Как переведено слово «пастух»', 'Статья III · Джеймс Харви Робинсон · 1904–1906 · английский перевод', 'В немецком тексте рядом со знатным человеком стоит пастух. В переводе это противопоставление стало общим. Издание Робинсона вышло раньше собрания Франца 1963 года.'],
  ]],
  ['opravdanie', 'Оправдание по вере', '1530–1563', 'Если Бог обещает награду за доброе дело, можно ли назвать это дело заслугой?', [
    ['P20', 'Если, согласно собору', 'Тридентский собор. Декрет об оправдании', 'Сессия VI · главы V, VIII, XVI и канон XXXII · английский перевод', 'Заметьте, когда меняется предмет рассуждения. Сперва речь о том, что предшествует оправданию, затем о делах уже оправданного человека.'],
    ['P77', 'Если Бог обещает награду', 'Гейдельбергский катехизис', 'Вопросы 60–64 · воскресные дни 23–24 · английский перевод', 'Вопрос 63 вводит возражение о награде. Следующий спрашивает, не приведёт ли такое учение к беспечности. Два ответа читаются вместе.'],
  ]],
  ['geneva', 'Женева Кальвина', '1535–1555', 'Где кончались полномочия консистории и начиналась власть магистрата?', [
    ['P22-TRANSLATION', 'У кого искать помощи, если бедняк', 'За чей счёт лечили бедных', 'Женева · 1541 · о диаконах и о госпитале · английский перевод', 'Проверьте, где живут две группы людей, которым полагается помощь врача и хирурга. По этой норме ещё нельзя судить о расходах города.'],
    ['P22-TRANSLATION', 'Здесь имеется необходимое юридическое', 'Церковные установления Женевы', '1541 · четыре служения и порядок увещания · английский перевод', 'После перечня пасторов, учителей, старейшин и диаконов найдите оговорку о гражданской юрисдикции. Свод правил ещё не раскрывает ход каждого дела.'],
  ]],
  ['ostrova', 'Англия и Шотландия', '1534–1581', 'Как различить голос исповедания и решение парламента, утвердившего его?', [
    ['P25-1567', 'Шотландское исповедание называет', 'Шотландское исповедание в парламентском акте', 'RPS A1567/12/3 · глава 19 по нумерации издания · английский текст', 'В главе о признаках истинной церкви перечислены проповедь, таинства и дисциплина. Дата парламентского акта относится к утверждению документа.'],
  ]],
  ['nantes', 'Франция и Нантский эдикт', '1545–1599', 'Мог ли житель города исповедовать свою веру и всё же идти на богослужение в соседнее село?', [
    ['P27', 'В парижском издании 1599 года **статья XI', 'Нантский эдикт. Парижская печать', '1599 · статья VI, строки 309–324 · статья XI, 423–463 · французский текст', 'Проследите, о каком месте идёт речь в конце строки 440. В строках 447–455 различаются соседние селения и владения духовенства.'],
  ]],
  ['posle-propovedi', 'Книги, школы и семья', '1520–1600', 'Что менялось у школьного порога, в больнице и за семейным столом?', [
    ['P81', 'В Страсбурге **доминиканские монахини', 'Ответ сестёр Святой Маргариты', 'Страсбург · 1526 · л. 4v–5r · английский перевод по MS.1.392', 'Начните с возражения настоятельницы об обете. Обратите внимание, как приглашение на обед превращается в спор о свободе воли. Разговор передан со стороны сестёр.'],
    ['P27', 'Французский пример, подробно разобранный', 'Кого принимать в школу и госпиталь', 'Нантский эдикт · статья XXII, строки 610–617 · французский текст', 'В одной статье рядом стоят ученики, больные и бедные. Указ запрещает различать их по вере при приёме. Сколько людей приняли на деле, из указа узнать нельзя.'],
  ]],
  ['epilog', 'Христос и новое творение', 'Эпилог', 'Видит ли Иоанн два сражения или одно сражение дважды?', [
    ['P82:rider', 'Сколько сражений видит Иоанн', 'Откровение Иоанна Богослова', '19:15, 19–21 · Синодальный перевод', 'Проверьте, где названы народы, а где названы цари и войска. Кого видит Иоанн перед Всадником?'],
    ['P82', 'Другое различие — **связывание', 'Связывание и освобождение', 'Откр. 20:1–10 · Синодальный перевод', 'Сопоставьте стих 3 со стихами 7–9. Сначала обольщение народов пресечено. Оно возобновляется после освобождения сатаны.'],
    ['P88:order', 'В **1 Кор. 15:23–28** Павел', 'Первое послание к Коринфянам', '15:23–24 · греческий текст SBLGNT', 'Два наречия указывают порядок событий. Их значение само по себе не определяет длительность промежутка.'],
  ]],
];

const marks = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const label = (n: number) => n === 0 ? 'Введение' : n === 13 ? 'Эпилог' : 'Глава ' + n;

function cover(era: Part['era'], number: number) {
  const bg = {ancient:'#194641', press:'#712636', hope:'#223754'}[era];
  const mark = number === 0 ? 'Α' : number === 13 ? 'Ω' : String(number).padStart(2, '0');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="220" viewBox="0 0 160 220">'+
    '<path fill="'+bg+'" d="M0 0H160V220H0Z"/><g stroke="#dbbd88" fill="none">'+
    '<path d="M11 11H149V209H11ZM15 15H145V205H15ZM47 110L80 49L113 110L80 171Z"/>'+
    '<circle cx="80" cy="110" r="44"/></g><text x="80" y="122" font-family="serif" text-anchor="middle" fill="#fff1cd" font-size="35">'+mark+'</text></svg>';
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export const paragraphId = (section: string, index: number) => section + '-p' + (index + 1);

function asPart(n: number, body: string, next: string | undefined, sources: Map<string, string>): Part {
  const [id, short, date, question, reading] = entries[n];
  const [reader, apparatus] = body.split('\n---\n');
  if (!apparatus?.trimStart().startsWith('## Источниковед')) throw Error('Нарушена граница текста в части ' + n);
  if (/REF-[PS]\d|HOLD|https?:|^\|/m.test(reader)) throw Error('Проверьте читательский слой ' + n);
  const links = Array.from(reader.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g));
  if (links.length !== (next ? 1 : 0) || links[0]?.[2] !== next) throw Error('Переход из части ' + n);
  const blocks = reader.trim().split(/\n\s*\n|\n(?=#{2,3} )/);
  const h1 = blocks.shift();
  if (!h1?.startsWith('# ') || h1.includes('\n')) throw Error('Заголовок ' + n);
  const title = h1.replace(/^# (?:Эпизод \d+\. |Эпилог\. )?/, '');
  const sections: Section[] = [];
  const intro: string[] = [];
  for (const block of blocks) {
    const heading = block.match(/^(##|###) (.+)$/);
    if (heading) {
      sections.push({id:id+'-s'+(sections.length+1), title:heading[2], level:heading[1]==='##'?2:3, paragraphs:[]});
    } else {
      if (/^#|\]\(/m.test(block.replace(links[0]?.[0] ?? '', ''))) throw Error('Неизвестный блок в ' + id);
      (sections.at(-1)?.paragraphs ?? intro).push(block);
    }
  }
  if (!sections.length) throw Error('Нет разделов в ' + id);
  const minutes = Math.ceil(reader.trim().split(/\s+/).length / 180);
  return {id, short, title, number:n, date, question, sections, intro, minutes,
    era:n===0?'ancient':n===13?'hope':'press',
    sources:reading.map(([ref, prefix, name, locator, note])=>{
      const url = sources.get('REF-'+ref);
      if (!url || new URL(url).protocol !== 'https:') throw Error('Не найден документ ' + ref);
      // A section number can drift after an edit. Require one precise match
      // in the actual chapter, and generate both ends from the same match.
      const matches = sections.flatMap(s=>s.paragraphs.flatMap((p,i)=>
        p.startsWith(prefix) ? [paragraphId(s.id,i)] : []));
      if (matches.length !== 1) throw Error(id + ' · проверьте место в тексте для ' + name);
      return {title:name, locator, url, note, paragraphId:matches[0]};
    })};
}

export function loadBook(checkout = process.env.GB_REFORMATION_RESEARCH) {
  if (!checkout) throw Error('Укажите корень локального Research в GB_REFORMATION_RESEARCH.');
  const read = (file: string) => readFileSync(join(checkout, 'docs/research/reformation', file), 'utf8').replace(/\r\n/g, '\n');
  const blueprint = read('04_series_blueprint.md');
  const groups = Array.from(blueprint.matchAll(/^## Цикл ([IV]+)\. ([^:]+): (.+)$/gm));
  if (groups.length!==4 || groups.some((m,i)=>m[1]!==marks[i])) throw Error('Сверьте циклы с планом книги.');
  const rows = Array.from(read('README.md').matchAll(/^\| (Введение|\d\d|Эпилог) \| \[[^\]]+\]\(([\w-]+\.md)\) \|/gm));
  if (rows.length!==14 || rows.some((row,i)=>row[1] !== (i===0||i===13?label(i):String(i).padStart(2,'0')))) {
    throw Error('Сверьте 14 рукописей с оглавлением Research.');
  }
  type Row = {id:string; url?:string; readingUrls?:Record<string,string>; accessState:string; locatorState:string};
  const registry: {sources:Row[]} = JSON.parse(read('source-registry-v1.json'));
  const urls = new Map<string,string>();
  for (const row of registry.sources) {
    if (!['PARTIAL_OBJECT','FULL_OBJECT_VERIFIED'].includes(row.accessState)) continue;
    if (row.locatorState !== 'EXACT_LOCATOR_VERIFIED') continue;
    if (row.url) urls.set(row.id, row.url);
    for (const [location,url] of Object.entries(row.readingUrls ?? {})) {
      urls.set(row.id + ':' + location, url);
    }
  }
  const parts = rows.map((row,n)=>asPart(n,read(row[2]),rows[n+1]?.[2],urls));
  // The manuscript numbers chapters continuously (1–12), including its
  // cross-references. Cycles are editorial groupings on the contents page,
  // not reader steps. Each historical chapter gets a direct address in the rail.
  const cycles: Cycle[] = groups.map((group,i)=>({
    mark:group[1], dates:group[2], title:group[3][0].toUpperCase()+group[3].slice(1),
    chapters:parts.slice(1+i*3,4+i*3),
  }));
  const pages: Record<string, SeriesPageChromeData> = {};
  const items: SeriesItem[] = [];
  const total = parts.reduce((m,p)=>m+p.minutes,0);
  let done = 0;
  for (const p of parts) {
    const {id, number:n, minutes, title, short} = p;
    const href = root+id+'/';
    const mark: SeriesItem['mark'] = n > 0 && n <= marks.length
      ? {kind:'roman', value:marks[n-1]} : {kind:'label',value:label(n)};
    items.push({id,mark,title:short,shortTitle:p.date,href,readingTime:minutes+' мин',tier:'core'});
    pages[id] = {id, title, label:short, mobileSection:label(n),partLabel:label(n),
      readingProgressDoneMin:done, readingProgressPartMin:minutes, readingProgressTotalMin:total,
      railNowTitle:short,railCover:cover(p.era,n),partDialogLabel:'Оглавление · '+short,
      partToc:p.sections.map((s,i)=>({href:'#'+s.id,label:s.title,level:s.level,current:i===0}))};
    done+=minutes;
  }
  const config: SeriesConfig = defineSeriesConfig({
    seriesId:'reformation', shape:'flat', theme:'reformation', seriesTitle:'Реформация',
    seriesTitleFull:'Реформация XVI века', railBackHref:root, quiz:[], pages, items,
    breadcrumbParent:{label:'Реформация',href:root},
  });
  return {config, parts, cycles};
}
