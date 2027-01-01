// Offline readings in this edition of the diagrams.
const selected = {
  'JER': ['Иер', [1]], '2KI': ['4 Цар', [23,24,25]], 'PSA': ['Пс', [100,116,118]],
  'GEN': ['Быт', [1, 4, 5, 7, 9, 10, 11, 12, 16, 17, 21, 22, 23, 24, 25, 28, 29, 30, 35, 41, 47, 48]],
  'EXO': ['Исх', [6, 38]],
  'NUM': ['Чис', [1, 2, 26]],
  'RUT': ['Руфь', [4]],
  '1CH': ['1 Пар', [1, 3]],
  'JON': ['Ион', [1, 2, 3, 4]],
  'MAT': ['Мф', [1]],
  'MRK': ['Мк', [6, 8]],
  'LUK': ['Лк', [3]],
  'REV': ['Откр', [1, 2, 3, 22]],
};

// Pass the result of countBooks(corpus) as the second argument.
export function readChapters(corpus, books) {
  const verses = {};
  for (const [code, [label, selectedChapters]] of Object.entries(selected)) {
    const { chapters } = books.find(b => b.code === code);
    for (const chapter of selectedChapters) {
      const total = chapters[chapter - 1];
      if (!total) throw new Error('Missing ' + code + ' ' + chapter);
      for (let verse = 1; verse <= total; verse++) {
        const ref = chapter + ':' + verse;
        const text = corpus.books[code][ref];
        if (!text) throw new Error('Missing ' + code + ' ' + ref);
        verses[code + '.' + chapter + '.' + verse] = [label + ' ' + ref, text];
      }
    }
  }
  return verses;
}
