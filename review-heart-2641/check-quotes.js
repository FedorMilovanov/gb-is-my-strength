const fs = require('fs');
const path = require('path');

// --- synodal: full OT+NT from public-domain-russyn.json (eBible RUSSYN) ---
const russyn = JSON.parse(fs.readFileSync('data/bible/public-domain-russyn.json', 'utf8'));
const SYN = russyn.books;

// --- kassian: per-book JSON files in data/bible/kassian ---
function loadDir(dir) {
  const books = {};
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json')) continue;
    try { books[file.replace('.json', '')] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')); } catch (e) { }
  }
  return books;
}
const KAS = loadDir('data/bible/kassian');

const norm = s => s.replace(/[«»"“”'.,:;—()]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// citation book abbreviation -> russyn key / kassian file stem
const MAP = {
  'Лк': ['LUK', 'luki'], 'Мк': ['MAR', 'marka'], 'Мф': ['MAT', 'matfeya'], 'Ин': ['JHN', 'ioanna'],
  'Рим': ['ROM', 'rimlyanam'], '1Кор': ['1CO', '1korinfyanam'], '2Кор': ['2CO', '2korinfyanam'],
  'Гал': ['GAL', 'galatam'], 'Еф': ['EPH', 'efesyanam'], 'Флп': ['PHP', null], 'Флм': ['PHM', null],
  'Кол': ['COL', 'kolossyanam'], '1Пет': ['1PE', '1petra'], '2Пет': ['2PE', '2petra'],
  '1Ин': ['1JN', '1ioanna'], 'Деян': ['ACT', 'deyaniya'], 'Евр': ['HEB', 'evreyam'],
  'Иак': ['JAS', 'iakova'], 'Иер': ['JER', 'ieremiya'], 'Иез': ['EZK', 'iezekiil'],
  'Пс': ['PSA', 'psaltir'], 'Быт': ['GEN', 'bytie'], 'Притч': ['PRO', 'pritchi'],
};

function get(c, verse) { if (!c) return null; return (c[verse] !== undefined) ? c[verse] : null; }

function search(ref, quote) {
  const [abbr, vs] = ref.split(' ');
  const [synKey, kasKey] = MAP[abbr];
  const hitSyn = get(SYN[synKey], vs.split('-')[0]);
  const hitKas = kasKey ? get(KAS[kasKey], vs.split('-')[0]) : null;
  const b = norm(quote);
  const show = (hit, name) => hit ? `${name}: "${hit.replace(/\n/g, ' ')}"` : null;
  const synRes = hitSyn ? (norm(hitSyn).includes(b.slice(0, 20)) || b.includes(norm(hitSyn).slice(0, 20)) ? show(hitSyn, 'SYNODAL') : 'SYNODAL: DIFF') : 'SYNODAL: ABSENT';
  const kasRes = hitKas ? (norm(hitKas).includes(b.slice(0, 20)) || b.includes(norm(hitKas).slice(0, 20)) ? show(hitKas, 'KASSIAN') : 'KASSIAN: DIFF') : 'KASSIAN: ABSENT';
  return `${synRes} | ${kasRes}`;
}

const tests = [
  ['Лк 1:46', 'величит душа Моя Господа, и возрадовался дух Мой о Боге, Спасителе Моём'],
  ['Мк 12:30', 'всем сердцем твоим, и всею душею твоею, и всем разумением твоим, и всею крепостией твоею'],
  ['Рим 8:13', 'Ибо если живёте по плоти, то умрёте, а если духом умерщвляете дела плотские, то живы будете'],
  ['Рим 6:12', 'Итак, да не царствует грех в смертном вашем теле, чтобы вам повиноваться ему в похотях его'],
  ['Флм 12', 'Ты же прими его, как моё сердце'],
  ['Флм 18', 'Если же он чем обидел тебя или должен, считай это на меня'],
  ['Флп 3:21', 'Уничижённое тело наше преобразит так, что оно будет сообразно славному телу Его'],
  ['Деян 16:15', 'Если вы признали меня верною Господу, то войдите в дом мой и живите у меня'],
  ['Еф 4:28', 'Кто крал, вперёд не кради, а лучше трудись, делая своими руками полезное, чтобы было из чего уделять нуждающемуся'],
  ['Рим 8:7', 'потому что плотские помышления суть вражда против Бога; ибо закону Божию не покоряются, да и не могут'],
  ['Евр 4:15', 'Мы имеем не такого первосвященника, который не может сострадать нам в немощах наших, но Который, подобно нам, искушён во всём, кроме греха'],
  ['Рим 8:1', 'Итак, нет ныне никакого осуждения тем, которые во Христе Иисусе живут не по плоти, но по духу'],
];
for (const [ref, q] of tests) console.log('== ' + ref + ' ==\n   article: ' + q + '\n   check  : ' + search(ref, q) + '\n');
