export interface LawsonTocItem {
  href: string;
  label: string;
  level: 2 | 3;
}

// One ordered list for the article, reader controls and mobile navigation.
export const LAWSON_TOC: LawsonTocItem[] = [
  { href: '#ramka', label: "Как читать эту историю", level: 2 },
  { href: '#long-arc', label: "Доверие складывалось годами", level: 2 },
  { href: '#statements', label: "Что именно заявили церковь и служение", level: 2 },
  { href: '#discovery', label: "Как это было обнаружено: две версии одного события", level: 2 },
  { href: '#macarthur', label: "МакАртур: здравое богословие и нравственная квалификация", level: 2 },
  { href: '#self-deception', label: "Лоусон сам учил о самообмане и совести", level: 2 },
  { href: '#six-roots', label: "Шесть тем книги в свете прежних проповедей", level: 2 },
  { href: '#autobiography', label: "Как проверить воспоминания автора", level: 2 },
  { href: '#repentance', label: "Покаяние и реальная подотчётность после 2024 года", level: 2 },
  { href: '#accountability', label: "Подотчётность, которую можно проверить", level: 2 },
  { href: '#lawsonLetter2026Title', label: "Обновление 13 ноября 2026 года: предполагаемое письмо старейшин о возможном служении Лоусона", level: 2 },
  { href: '#book', label: "Что меняет Mercy in the Wilderness", level: 2 },
  { href: '#authorship', label: "Спор об авторстве книги и что он показал", level: 2 },
  { href: '#wilderness', label: "Проблема метафоры «пустыни»", level: 2 },
  { href: '#economics', label: "Экономика книги: цена, тираж и «долгая игра»", level: 2 },
  { href: '#platform', label: "Прощение, должность, доверие и публичный голос", level: 2 },
  { href: '#gatekeeping', label: "Почему вопрос внешнего суждения остаётся", level: 2 },
  { href: '#catalog', label: "Что осталось в публичном доступе", level: 2 },
  { href: '#old-sermons', label: "Что делать с прежними проповедями Лоусона", level: 2 },
  { href: '#comment', label: "Октябрь 2026: сообщение Маркли о правке комментария", level: 2 },
  { href: '#objections', label: "Сильнейшие возражения против этой статьи", level: 2 },
  { href: '#versions', label: "Недоказанные версии: что выдерживает проверку", level: 2 },
  { href: '#signals', label: "Закономерности в действиях и публикациях", level: 2 },
  { href: '#pastoral', label: "Почему эта история касается не только Лоусона", level: 2 },
  { href: '#verdict', label: "Вывод: что теперь должно говорить громче слов", level: 2 },
  { href: '#glossary', label: "Краткий словарь", level: 2 },
  { href: '#sources', label: "Источники и пределы выводов", level: 2 },
];
