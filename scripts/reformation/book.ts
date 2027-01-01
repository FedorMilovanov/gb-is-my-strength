import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  defineSeriesConfig,
  type SeriesConfig, type SeriesItem, type SeriesPageChromeData,
} from '../../src/components/article-pilots/_shared/series/seriesConfig';

export type Witness = { title: string; locator: string; url: string; note: string };
export type Cycle = { mark: string; dates: string; title: string; chapters: Part[] };
export type Section = { id: string; title: string; level: 2 | 3; paragraphs: string[] };
export type Part = {
  id: string; title: string; short: string; number: number; era: 'ancient' | 'press' | 'hope';
  date: string; question: string; sections: Section[]; intro: string[]; sources: Witness[];
  minutes: number;
};
export const root = '/reformation/';
const ghdi = 'https://germanhistorydocs.org/de/von-den-reformationen-bis-zum-dreissigjaehrigen-krieg-1500-1648/ghdi:document-';
const bible = 'https://ebible.org/russyn/';

// Editorial captions only. The manuscripts, running order, headings, cycle
// boundaries and registered witness URLs come from the supplied local Research checkout.
type Link = [string, string, string, string];
const entries: [string, string, string, string, Link[]][] = [
  ['vvedenie', 'От Эдема до Европы', 'Введение', 'Кто вправе исправлять царя, когда царь решил исправить богослужение?', [
    ['Четвёртая книга Царств', '22:3–13 · Синодальный перевод', bible+'2KI22.htm', 'Шафан докладывает о деньгах на ремонт храма, затем читает книгу Закона. Проследите, что заставило Иосию разодрать одежды.'],
    ['Чтение перед народом', '4 Цар. 23:1–3 · Синодальный перевод', bible+'2KI23.htm', 'В первом рассказе читал писец. Теперь читает сам царь. Меняются и слушатели, и ответственность каждого.'],
  ]],
  ['evropa', 'Европа перед 1517 годом', '1450–1517', 'О какой реформе говорили с кафедры за девять лет до виттенбергского спора?', [
    ['Иоганн Гейлер. «Муравьи»', '20 марта 1508 · четвёртый довод · немецкий текст', ghdi+'4205', 'Проповедник вверяет совету город, а горожанину собственный дом. У слова «реформа» уже есть история. Программа Лютера из этой проповеди ещё не следует.'],
  ]],
  ['indulgencii', 'Индульгенции и покаяние', '1517', 'Мимо кого прошёл человек, который торопился купить индульгенцию?', [
    ['Мартин Лютер. 95 тезисов', 'Тезисы 43–45 · Оксфордская транскрипция · латынь', 'P01', 'В тезисе 43 Лютер сравнивает покупку с помощью бедному. В тезисе 45 появляется нуждающийся, которого покупатель увидел и оставил без помощи.'],
  ]],
  ['worms', 'Книги Лютера и Вормс', '1520–1521', 'Почему имперскому эдикту понадобилось перечислять, что читатель может сделать с книгой?', [
    ['Вормсский эдикт', 'Строки 438–447 · издание Дармштадта · немецкий текст', 'P40', 'Запрет касается и тех, кто покупает, хранит или переписывает книги. Перечень показывает замысел власти. Для суждения о том, как исполняли указ, нужны другие свидетельства.'],
  ]],
  ['zurich', 'Цюрих и городской совет', '1523–1525', 'Что делать общине, если совет и читатели Писания расходятся в вопросе о крещении?', [
    ['Конрад Гребель и его единомышленники. Письмо Томасу Мюнцеру', '5 сентября 1524 · раздел о крещении · немецкий текст', ghdi+'4313', 'Подписавшие просят крестить лишь верующих. По содержанию письма нельзя установить, прочёл ли его адресат.'],
  ]],
  ['marburg', 'Спор о Вечере в Марбурге', '1529', 'Как подписать общую статью о Вечере и сохранить несогласие?', [
    ['Марбургские статьи', 'Статьи XIV–XV · английский перевод по Веймарскому изданию', 'P13', 'Дочитайте последнюю статью до конца. За общим исповеданием следует оговорка о телесном присутствии, а за ней просьба о христианской любви.'],
  ]],
  ['schleitheim', 'Крещение, община и меч', '1527–1529', 'Кого община допускала к крещению и как она понимала власть меча?', [
    ['Шляйтхаймские статьи', 'Статьи I и VI · 1527 · английский перевод', 'P10', 'Сопоставьте слова о собственной просьбе крещаемого с тем, кому вверен меч. Это голос конкретного братства. Другие группы могли отвечать иначе.'],
  ]],
  ['krestyane', 'Лютер и Крестьянская война', '1524–1525', 'Почему крестьяне включили в одно требование свободу и повиновение?', [
    ['Двенадцать статей швабских крестьян', 'Статья III · 1525 · немецкий текст', ghdi+'4323', 'Крестьяне обосновывают искуплением Христовым требование личной свободы. В той же статье они обещают повиноваться власти в правых делах.'],
  ]],
  ['opravdanie', 'Оправдание по вере', '1530–1563', 'Если Бог обещает награду за доброе дело, можно ли назвать это дело заслугой?', [
    ['Тридентский собор. Декрет об оправдании', 'Сессия VI · главы V, VIII, XVI и канон XXXII · английский перевод', 'P20', 'Заметьте, когда меняется предмет рассуждения. Сперва речь о том, что предшествует оправданию, затем о делах уже оправданного человека.'],
    ['Гейдельбергский катехизис', 'Вопросы 60–64 · воскресные дни 23–24 · английский перевод', 'P77', 'Вопрос 63 вводит возражение о награде. Следующий спрашивает, не приведёт ли такое учение к беспечности. Два ответа читаются вместе.'],
  ]],
  ['geneva', 'Женева Кальвина', '1535–1555', 'Где кончались полномочия консистории и начиналась власть магистрата?', [
    ['Церковные установления Женевы', '1541 · четыре служения и порядок увещания · английский перевод', 'P22-TRANSLATION', 'После перечня пасторов, учителей, старейшин и диаконов найдите оговорку о гражданской юрисдикции. Свод правил ещё не раскрывает ход каждого дела.'],
  ]],
  ['ostrova', 'Англия и Шотландия', '1534–1581', 'Как различить голос исповедания и решение парламента, утвердившего его?', [
    ['Шотландское исповедание в парламентском акте', 'Ратификация 1567 · глава XIX · английская версия издания RPS', 'P25-1567', 'В главе о признаках истинной церкви перечислены проповедь, таинства и дисциплина. Дата парламентского акта относится к утверждению документа.'],
  ]],
  ['nantes', 'Франция и Нантский эдикт', '1545–1599', 'Мог ли житель города исповедовать свою веру и всё же идти на богослужение в соседнее село?', [
    ['Нантский эдикт. Парижская печать', '1599 · статья VI, строки 309–324 · статья XI, 423–463 · французский текст', 'P27', 'Проследите, о каком месте идёт речь в конце строки 440. В строках 447–455 различаются соседние селения и владения духовенства.'],
  ]],
  ['posle-propovedi', 'Книги, школы и семья', '1520–1600', 'Что менялось у школьного порога, в больнице и за семейным столом?', [
    ['Кого принимать в школу и госпиталь', 'Нантский эдикт · статья XXII, строки 610–617 · французский текст', 'P27', 'В одной статье рядом стоят ученики, больные и бедные. Указ запрещает различать их по вере при приёме. Сколько людей приняли на деле, из указа узнать нельзя.'],
  ]],
  ['epilog', 'Христос и новое творение', 'Эпилог', 'Видит ли Иоанн два сражения или одно сражение дважды?', [
    ['Откровение Иоанна Богослова', '19:15, 19–21 · Синодальный перевод', bible+'REV19.htm', 'Проверьте, где названы народы, а где названы цари и войска. Кого видит Иоанн перед Всадником?'],
    ['Связывание и освобождение', 'Откр. 20:1–10 · Синодальный перевод', 'P82', 'Сопоставьте стих 3 со стихами 7–9. Сначала обольщение народов пресечено. Оно возобновляется после освобождения сатаны.'],
    ['Первое послание к Коринфянам', '15:23–24 · греческий текст SBLGNT', 'https://github.com/Faithlife/SBLGNT/blob/master/data/sblgnt/text/1Cor.txt#L379-L380', 'Два наречия указывают порядок событий. Их значение само по себе не определяет длительность промежутка.'],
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

function asPart(n: number, body: string, next: string | undefined, sources: Map<string, string>): Part {
  const [id, short, date, question, reading] = entries[n];
  const [reader, apparatus] = body.split('\n---\n');
  if (!apparatus?.trimStart().startsWith('## Источниковед')) throw Error('Нарушена граница текста в части ' + n);
  if (/REF-[PS]\d|HOLD|https?:|^\|/m.test(reader)) throw Error('Проверьте читательский слой ' + n);
  const links = Array.from(reader.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g));
  if (links.length !== (next ? 1 : 0) || links[0]?.[2] !== next) throw Error('Переход из части ' + n);
  const blocks = reader.trim().replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').split(/\n\s*\n|\n(?=#{2,3} )/);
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
      if (/^#|\]\(/m.test(block)) throw Error('Неизвестный блок в ' + id);
      (sections.at(-1)?.paragraphs ?? intro).push(block);
    }
  }
  if (!sections.length) throw Error('Нет разделов в ' + id);
  const minutes = Math.ceil(reader.trim().split(/\s+/).length / 180);
  return {id, short, title, number:n, date, question, sections, intro, minutes,
    era:n===0?'ancient':n===13?'hope':'press',
    sources:reading.map(([name, locator, ref, note])=>{
      const url = ref.startsWith('https://') ? ref : sources.get('REF-'+ref);
      if (!url || new URL(url).protocol !== 'https:') throw Error('Не найден документ ' + ref);
      return {title:name, locator, url, note};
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
  const registry: {sources: {id:string;url:string}[]} = JSON.parse(read('source-registry-v1.json'));
  const urls = new Map(registry.sources.map(s=>[s.id,s.url] as const));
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
