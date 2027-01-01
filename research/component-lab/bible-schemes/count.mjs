// eBible RUSSYN 2022-11-25 in data/bible/public-domain-russyn.json.
// Labels follow data/bible/books.json, with "От" for the four Gospels.
// Expected counts guard against loss of final verses or whole chapters.
const edition = {
  'GEN': ['Бытие', 50, 1533],
  'EXO': ['Исход', 40, 1213],
  'LEV': ['Левит', 27, 858],
  'NUM': ['Числа', 36, 1288],
  'DEU': ['Второзаконие', 34, 959],
  'JOS': ['Иисус Навин', 24, 661],
  'JDG': ['Судей', 21, 618],
  'RUT': ['Руфь', 4, 85],
  '1SA': ['1 Царств', 31, 811],
  '2SA': ['2 Царств', 24, 695],
  '1KI': ['3 Царств', 22, 816],
  '2KI': ['4 Царств', 25, 719],
  '1CH': ['1 Паралипоменон', 29, 942],
  '2CH': ['2 Паралипоменон', 36, 822],
  'EZR': ['Ездра', 10, 280],
  'NEH': ['Неемия', 13, 406],
  'EST': ['Есфирь', 10, 167],
  'JOB': ['Иов', 42, 1070],
  'PSA': ['Псалтирь', 150, 2526],
  'PRO': ['Притчи', 31, 918],
  'ECC': ['Екклесиаст', 12, 222],
  'SNG': ['Песнь Песней', 8, 116],
  'ISA': ['Исаия', 66, 1291],
  'JER': ['Иеремия', 52, 1364],
  'LAM': ['Плач Иеремии', 5, 154],
  'EZK': ['Иезекииль', 48, 1273],
  'DAN': ['Даниил', 12, 357],
  'HOS': ['Осия', 14, 197],
  'JOL': ['Иоиль', 3, 73],
  'AMO': ['Амос', 9, 146],
  'OBA': ['Авдий', 1, 21],
  'JON': ['Иона', 4, 48],
  'MIC': ['Михей', 7, 105],
  'NAM': ['Наум', 3, 47],
  'HAB': ['Аввакум', 3, 56],
  'ZEP': ['Софония', 3, 53],
  'HAG': ['Аггей', 2, 38],
  'ZEC': ['Захария', 14, 211],
  'MAL': ['Малахия', 4, 55],
  'MAT': ['От Матфея', 28, 1071],
  'MRK': ['От Марка', 16, 678],
  'LUK': ['От Луки', 24, 1151],
  'JHN': ['От Иоанна', 21, 879],
  'ACT': ['Деяния', 28, 1006],
  'ROM': ['Римлянам', 16, 433],
  '1CO': ['1 Коринфянам', 16, 437],
  '2CO': ['2 Коринфянам', 13, 255],
  'GAL': ['Галатам', 6, 149],
  'EPH': ['Ефесянам', 6, 155],
  'PHP': ['Филиппийцам', 4, 104],
  'COL': ['Колоссянам', 4, 95],
  '1TH': ['1 Фессалоникийцам', 5, 89],
  '2TH': ['2 Фессалоникийцам', 3, 47],
  '1TI': ['1 Тимофею', 6, 113],
  '2TI': ['2 Тимофею', 4, 83],
  'TIT': ['Титу', 3, 46],
  'PHM': ['Филимону', 1, 25],
  'HEB': ['Евреям', 13, 303],
  'JAS': ['Иакова', 5, 108],
  '1PE': ['1 Петра', 5, 105],
  '2PE': ['2 Петра', 3, 61],
  '1JN': ['1 Иоанна', 5, 105],
  '2JN': ['2 Иоанна', 1, 13],
  '3JN': ['3 Иоанна', 1, 15],
  'JUD': ['Иуды', 1, 25],
  'REV': ['Откровение', 22, 404],
};

function check(ok, where) {
  if (!ok) throw new Error('Review RUSSYN corpus at ' + where);
}

export function countBooks(corpus) {
  const { _meta: meta, books } = corpus ?? {};
  check(meta?.publicationState === 'PUBLICATION_APPROVED' &&
    meta.rightsState === 'PUBLICATION_ELIGIBLE', 'publication approval');
  check(meta.source === 'eBible.org RUSSYN, 2022-11-25' &&
    meta.zipSHA256 === 'acd200046b4a4cb9bca8ca375544bc9d58ae10dc64f1862a2b7b73e225931a77' &&
    meta.verses === 31169 && meta.books === 66 &&
    books && Object.keys(books).length === 66, 'edition');
  return Object.entries(edition).map(([code, [name, length, total]]) => {
    const data = books[code];
    check(data && meta.bookIds?.[code] && Object.keys(data).length === total, code);
    const chapters = Array(length).fill(0);
    for (const [ref, verse] of Object.entries(data)) {
      const match = /^([1-9]\d*):([1-9]\d*)$/.exec(ref);
      check(match && Number(match[1]) <= length && typeof verse === 'string' &&
        verse.trim().length > 0, code + ' ' + ref);
      chapters[Number(match[1]) - 1]++;
    }
    // Count actual records, including numbered psalm superscriptions.
    // PSA contains chapters 1–150. No truncation or title subtraction.
    chapters.forEach((count, i) => {
      const chapter = i + 1;
      check(count > 0, code + ' ' + chapter);
      for (let verse = 1; verse <= count; verse++) {
        const key = chapter + ':' + verse;
        check(Object.hasOwn(data, key), code + ' ' + key);
      }
    });
    return { name, code, chapters };
  });
}
