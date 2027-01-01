// Offline edition. The book order and chapter lengths come from countBooks.
const shortNames = {
  GEN:'Быт', EXO:'Исх', LEV:'Лев', NUM:'Чис', DEU:'Втор', JOS:'Нав', JDG:'Суд', RUT:'Руфь',
  '1SA':'1 Цар', '2SA':'2 Цар', '1KI':'3 Цар', '2KI':'4 Цар', '1CH':'1 Пар', '2CH':'2 Пар',
  EZR:'Езд', NEH:'Неем', EST:'Есф', JOB:'Иов', PSA:'Пс', PRO:'Притч', ECC:'Еккл',
  SNG:'Песн', ISA:'Ис', JER:'Иер', LAM:'Плач', EZK:'Иез', DAN:'Дан', HOS:'Ос',
  JOL:'Иоил', AMO:'Ам', OBA:'Авд', JON:'Ион', MIC:'Мих', NAM:'Наум', HAB:'Авв',
  ZEP:'Соф', HAG:'Агг', ZEC:'Зах', MAL:'Мал',
  MAT:'Мф', MRK:'Мк', LUK:'Лк', JHN:'Ин', ACT:'Деян', ROM:'Рим', '1CO':'1 Кор', '2CO':'2 Кор',
  GAL:'Гал', EPH:'Еф', PHP:'Флп', COL:'Кол', '1TH':'1 Фес','2TH':'2 Фес','1TI':'1 Тим','2TI':'2 Тим',
  TIT:'Тит', PHM:'Флм', HEB:'Евр', JAS:'Иак', '1PE':'1 Пет','2PE':'2 Пет','1JN':'1 Ин',
  '2JN':'2 Ин','3JN':'3 Ин', JUD:'Иуд', REV:'Откр'
};

export function readChapters(corpus,books){
  const volumes={};
  for(const book of books){
    const {code,chapters}=book;
    book.short=shortNames[code];
    if(!book.short)throw Error('Missing reference name for '+code);
    volumes[code]=chapters.map((n,k)=>Array.from({length:n},(_,i)=>{
      const key=(k+1)+':'+(i+1),verse=corpus.books[code][key];
      if(!verse?.trim())throw Error('Missing '+code+' '+key);
      return verse;
    }));
  }
  return volumes;
}
