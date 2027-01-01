// The Cleveland Museum of Art · Open Access (CC0), checked 2027-01-01.
// Stable object record and full view: https://www.clevelandart.org/art/{id}
// All plates retain the full composition, transcoded to WebP. Small index
// thumbnails are decorative. These are contextual illustrations, not proof.
export type Plate = {
  id:string; author:string; date:string; title:string; caption:string;
  alt:string; width:number; height:number; credit:string;
};
const plates: Readonly<Record<string,Plate>> = {
  "title": {
    "id": "2019.33",
    "author": "Филипс Галле по рисунку Яна ван дер Страта",
    "date": "около 1591",
    "title": "Sculptura in Aes, The Workshop of an Engraver",
    "caption": "Мастерская гравёра. Путь от медной доски до оттиска можно проследить по рукам мастеров.",
    "alt": "Слева мастер вращает колесо пресса. За столом работают резцами, справа рассматривают готовый лист.",
    "width": 900,
    "height": 698,
    "credit": "The A. W. Ellenberger, Sr., Endowment Fund"
  },
  "vvedenie": {
    "id": "1972.29",
    "author": "Альбрехт Дюрер",
    "date": "1514",
    "title": "St. Jerome in his Study",
    "caption": "Святой Иероним в келье. Дюрер перенёс переводчика Писания из поздней Античности в комнату своего времени.",
    "alt": "Иероним пишет за столом у окна. На подоконнике лежит череп, на полу рядом со львом спит собака.",
    "width": 459,
    "height": 600,
    "credit": "Leonard C. Hanna Jr. Fund"
  },
  "evropa": {
    "id": "1939.564",
    "author": "Альбрехт Дюрер",
    "date": "1526",
    "title": "Desiderius Erasmus of Rotterdam",
    "caption": "Эразм Роттердамский. На переднем плане раскрыта книга. Сам Эразм занят следующей строкой.",
    "alt": "Эразм в мягкой шапке пишет за наклонным пюпитром. Рядом стоит ваза с цветами.",
    "width": 467,
    "height": 600,
    "credit": "Gift of Edward B. Greene"
  },
  "indulgencii": {
    "id": "1925.55",
    "author": "Лукас Кранах Старший",
    "date": "на листе 1521",
    "title": "Martin Luther",
    "caption": "Мартин Лютер в монашеском одеянии. На портрете стоит дата MDXXI. Четыре года отделяют её от спора об индульгенциях.",
    "alt": "Лютер в широком берете и капюшоне повёрнут влево. Под портретом несколько строк на латыни.",
    "width": 436,
    "height": 600,
    "credit": "Gift of Ralph King"
  },
  "worms": {
    "id": "1956.283",
    "author": "Питер ван Сомпел по Питеру Саутману",
    "date": "1644",
    "title": "Portrait of Emperor Charles V",
    "caption": "Карл V в лавровом венке. Так представили императора спустя более века после Вормсского рейхстага.",
    "alt": "Бородатый император в парадных доспехах. Овальную раму окружают орлы.",
    "width": 490,
    "height": 600,
    "credit": "Gift of The Print Club of Cleveland"
  },
  "zurich": {
    "id": "1955.71",
    "author": "Мастерская Ханса Рюттера",
    "date": "1593",
    "title": "Heraldic Roundel with Arms of the Canton of Zürich",
    "caption": "За гербом империи видны два льва, по краю стекла идут гербы швейцарских земель и городов. Витраж создан через семь десятилетий после первого цюрихского диспута.",
    "alt": "Круглый витраж. Два золотых льва держат корону над щитом с двуглавым орлом.",
    "width": 883,
    "height": 893,
    "credit": "Purchase from the J. H. Wade Fund"
  },
  "marburg": {
    "id": "1926.112",
    "author": "Альбрехт Дюрер",
    "date": "1510",
    "title": "The Last Supper",
    "caption": "Тайная вечеря. Прежде чем читать о споре в Марбурге, всмотритесь в неприметную фигуру слева. За столом наполняют чашу.",
    "alt": "Под каменным сводом Христос и ученики сидят за длинным столом. На переднем плане слева человек наливает в чашу.",
    "width": 662,
    "height": 893,
    "credit": "Gift of The Print Club of Cleveland in memory of Ralph King"
  },
  "schleitheim": {
    "id": "1953.143",
    "author": "Лукас Кранах Старший",
    "date": "1530-е годы",
    "title": "The Baptism of Christ",
    "caption": "Крещение Христа. Кранах написал евангельскую сцену. О порядке крещения у швейцарских братьев рассказывает первая статья их исповедания.",
    "alt": "Иоанн льёт воду на голову Христа. Над рекой парит белый голубь, вдали на холме виден город.",
    "width": 1000,
    "height": 743,
    "credit": "Gift of Mrs. Charles E. Roseman in memory of Charles E. Roseman Jr."
  },
  "krestyane": {
    "id": "1993.23",
    "author": "Альбрехт Дюрер",
    "date": "около 1497",
    "title": "Three Peasants in Conversation",
    "caption": "Три крестьянина. Корзина яиц и меч оказались рядом ещё за четверть века до восстания.",
    "alt": "Трое мужчин беседуют. Один повёрнут к зрителю спиной, у другого на боку меч, третий держит корзину.",
    "width": 438,
    "height": 600,
    "credit": "Gift of Howard E. Wise in memory of his parents, Samuel D. and May W. Wise by exchange and John L. Severance Fund"
  },
  "opravdanie": {
    "id": "1998.324",
    "author": "Ханс Зебальд Бехам",
    "date": "1520",
    "title": "Christ and the Apostles: St. Peter and St. Paul",
    "caption": "Пётр и Павел. Гравёр дал одному ключи, другому меч. В споре об оправдании предстоит услышать, как о вере Авраама говорят Павел и Иаков.",
    "alt": "Два апостола идут рядом. Слева Пётр с ключами на плече, справа Павел с рукой на рукояти меча.",
    "width": 452,
    "height": 600,
    "credit": "Bequest of Gordon K. Mott"
  },
  "geneva": {
    "id": "1939.579",
    "author": "Якоб Голе",
    "date": "1675–1737",
    "title": "John Calvin",
    "caption": "Жан Кальвин с раскрытой книгой. Этот портрет выполнен в технике меццо-тинто больше века спустя после смерти реформатора.",
    "alt": "На фоне книжных полок сидит бородатый человек в тёмной шапке и одежде с меховой отделкой. Перед ним раскрыта книга.",
    "width": 450,
    "height": 600,
    "credit": "Gift of Robert Hays Gries"
  },
  "ostrova": {
    "id": "1957.356",
    "author": "Последователь Ганса Гольбейна Младшего",
    "date": "XVII век",
    "title": "Sir Thomas More",
    "caption": "Томас Мор. Посмертный портрет английского канцлера работы последователя Гольбейна.",
    "alt": "На круглом портрете Мор в чёрной шапке и тяжёлой золотой цепи смотрит вправо.",
    "width": 640,
    "height": 626,
    "credit": "The Edward B. Greene Collection"
  },
  "nantes": {
    "id": "1946.308",
    "author": "Николо делла Каза",
    "date": "1547",
    "title": "Henri II, King of France, at the age of 28",
    "caption": "Генрих II в двадцать восемь лет. Между этим портретом и Нантским эдиктом Генриха IV прошло полвека.",
    "alt": "Король в рельефных доспехах держит скипетр с лилией. Рядом с ним шлем.",
    "width": 421,
    "height": 600,
    "credit": "In memory of Ralph King, gift of Mrs. Ralph King; Ralph T. Woods, Charles G. King; and Frances King Schafer"
  },
  "posle-propovedi": {
    "id": "1922.503",
    "author": "Ганс Гольбейн Младший",
    "date": "около 1526",
    "title": "The Dance of Death: The Preacher; The Priest",
    "caption": "Проповедник из «Пляски смерти». Посмотрите, кто поднялся на кафедру вслед за ним.",
    "alt": "Слушатели смотрят на проповедника. За его плечом у края кафедры виден скелет.",
    "width": 473,
    "height": 600,
    "credit": "Gift of Leonard C. Hanna Jr."
  },
  "epilog": {
    "id": "1922.94.3",
    "author": "Альбрехт Дюрер",
    "date": "1511",
    "title": "Revelation of St. John: St. John Beholding the Seven Candlesticks",
    "caption": "Иоанн и семь светильников. Дюрер начинает с видения первой главы Откровения (Откр. 1:12–20).",
    "alt": "Иоанн стоит на коленях перед Христом среди семи светильников. Из уст Христа исходит меч.",
    "width": 441,
    "height": 600,
    "credit": "Gift of The Print Club of Cleveland"
  }
};

export function plate(key: string) {
  const item = Object.hasOwn(plates, key) && plates[key];
  if (!item) throw new Error('Нет музейного листа для ' + key);
  return {...item, src:'/reformation/plates/'+item.id+'.webp', url:'https://www.clevelandart.org/art/'+item.id};
}
