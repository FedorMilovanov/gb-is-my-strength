// Genesis 35:23–26 is already in the folio. The last two women have
// textual mentions only. No person, parent edge or review state is created.
export const mothers = [
  { id: 'leah', name: 'Лия', genitive: 'Лии', ref: 'GEN.35.23' },
  { id: 'rachel', name: 'Рахиль', genitive: 'Рахили', ref: 'GEN.35.24' },
  { name: 'Валла', genitive: 'Валлы', ref: 'GEN.35.25', mentions: ['dan', 'naphtali'] },
  { name: 'Зелфа', genitive: 'Зелфы', ref: 'GEN.35.26', mentions: ['gad', 'asher'] },
];
export function motherOf(book, id) {
  return mothers.find((row) => (row.id ? book[id].mother === row.id : row.mentions.includes(id)));
}
