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
    "caption": "Мастерская гравёра. Так в конце XVI века печатали изображения с медных досок.",
    "alt": "В мастерской гравёра мастера прокатывают доску через станок и изучают оттиски.",
    "width": 900,
    "height": 698,
    "credit": "The A. W. Ellenberger, Sr., Endowment Fund"
  },
  "vvedenie": {
    "id": "1972.29",
    "author": "Альбрехт Дюрер",
    "date": "1514",
    "title": "St. Jerome in his Study",
    "caption": "Иероним в келье. Переводчик Писания IV–V веков в интерьере времён Дюрера.",
    "alt": "Иероним пишет у окна. На полу лежат лев и собака.",
    "width": 459,
    "height": 600,
    "credit": "Leonard C. Hanna Jr. Fund"
  },
  "evropa": {
    "id": "1939.564",
    "author": "Альбрехт Дюрер",
    "date": "1526",
    "title": "Desiderius Erasmus of Rotterdam",
    "caption": "Эразм Роттердамский за работой. Портрет создан уже после начала Реформации.",
    "alt": "Эразм пишет стоя за пюпитром, рядом раскрыты книги.",
    "width": 467,
    "height": 600,
    "credit": "Gift of Edward B. Greene"
  },
  "indulgencii": {
    "id": "1925.55",
    "author": "Лукас Кранах Старший",
    "date": "на листе 1521",
    "title": "Martin Luther",
    "caption": "Мартин Лютер. На портрете стоит дата на четыре года позднее публикации тезисов.",
    "alt": "Мартин Лютер в профиль, в докторской шапке и мантии.",
    "width": 436,
    "height": 600,
    "credit": "Gift of Ralph King"
  },
  "worms": {
    "id": "1956.283",
    "author": "Питер ван Сомпел по Питеру Саутману",
    "date": "1644",
    "title": "Portrait of Emperor Charles V",
    "caption": "Карл V. Парадный образ императора создан более века спустя после Вормсского рейхстага.",
    "alt": "Карл V в доспехах и лавровом венке в овальной раме.",
    "width": 490,
    "height": 600,
    "credit": "Gift of The Print Club of Cleveland"
  },
  "zurich": {
    "id": "1955.71",
    "author": "Мастерская Ханса Рюттера",
    "date": "1593",
    "title": "Heraldic Roundel with Arms of the Canton of Zürich",
    "caption": "Герб кантона Цюрих. Витраж создан через семьдесят лет после первого диспута.",
    "alt": "Два льва держат щиты Цюриха. По краю круглого витража расположены гербы.",
    "width": 883,
    "height": 893,
    "credit": "Purchase from the J. H. Wade Fund"
  },
  "marburg": {
    "id": "1926.112",
    "author": "Альбрехт Дюрер",
    "date": "1510",
    "title": "The Last Supper",
    "caption": "Тайная вечеря. Дюрер создал эту гравюру за девятнадцать лет до встречи в Марбурге.",
    "alt": "Христос и ученики за столом под сводами зала.",
    "width": 662,
    "height": 893,
    "credit": "Gift of The Print Club of Cleveland in memory of Ralph King"
  },
  "schleitheim": {
    "id": "1953.143",
    "author": "Лукас Кранах Старший",
    "date": "1530-е годы",
    "title": "The Baptism of Christ",
    "caption": "Крещение Христа. Евангельский сюжет в искусстве XVI века.",
    "alt": "Иоанн крестит Христа в реке на фоне лесистого берега.",
    "width": 1000,
    "height": 743,
    "credit": "Gift of Mrs. Charles E. Roseman in memory of Charles E. Roseman Jr."
  },
  "krestyane": {
    "id": "1993.23",
    "author": "Альбрехт Дюрер",
    "date": "около 1497",
    "title": "Three Peasants in Conversation",
    "caption": "Три беседующих крестьянина. Гравюра появилась за четверть века до восстания.",
    "alt": "Трое крестьян остановились поговорить, один держит за спиной меч.",
    "width": 438,
    "height": 600,
    "credit": "Gift of Howard E. Wise in memory of his parents, Samuel D. and May W. Wise by exchange and John L. Severance Fund"
  },
  "opravdanie": {
    "id": "1998.324",
    "author": "Ханс Зебальд Бехам",
    "date": "1520",
    "title": "Christ and the Apostles: St. Peter and St. Paul",
    "caption": "Пётр и Павел. Образ апостолов накануне споров о формулировках исповеданий.",
    "alt": "На гравюре два апостола. Один из них опирается на длинный меч.",
    "width": 452,
    "height": 600,
    "credit": "Bequest of Gordon K. Mott"
  },
  "geneva": {
    "id": "1939.579",
    "author": "Якоб Голе",
    "date": "конец XVII — начало XVIII века",
    "title": "John Calvin",
    "caption": "Кальвин в поздней голландской гравюре. Точная дата листа неизвестна.",
    "alt": "Жан Кальвин с раскрытой книгой на овальном портрете.",
    "width": 450,
    "height": 600,
    "credit": "Gift of Robert Hays Gries"
  },
  "ostrova": {
    "id": "1957.356",
    "author": "Последователь Ганса Гольбейна Младшего",
    "date": "XVII век",
    "title": "Sir Thomas More",
    "caption": "Томас Мор. Посмертный портрет английского канцлера.",
    "alt": "Томас Мор в тёмной шапке и цепи на круглом портрете.",
    "width": 640,
    "height": 626,
    "credit": "The Edward B. Greene Collection"
  },
  "nantes": {
    "id": "1946.308",
    "author": "Николо делла Каза",
    "date": "1547",
    "title": "Henri II, King of France, at the age of 28",
    "caption": "Генрих II. Портрет французского короля до начала религиозных войн.",
    "alt": "Генрих II в парадных доспехах, со шлемом и перчатками.",
    "width": 421,
    "height": 600,
    "credit": "In memory of Ralph King, gift of Mrs. Ralph King; Ralph T. Woods, Charles G. King; and Frances King Schafer"
  },
  "posle-propovedi": {
    "id": "1922.503",
    "author": "Ганс Гольбейн Младший",
    "date": "около 1526",
    "title": "The Dance of Death: The Preacher; The Priest",
    "caption": "Проповедник. Лист из «Пляски смерти» напоминает о смертности и слушателя, и проповедника.",
    "alt": "Проповедник обращается с кафедры к стоящим и сидящим слушателям.",
    "width": 473,
    "height": 600,
    "credit": "Gift of Leonard C. Hanna Jr."
  },
  "epilog": {
    "id": "1922.94.3",
    "author": "Альбрехт Дюрер",
    "date": "1511",
    "title": "Revelation of St. John: St. John Beholding the Seven Candlesticks",
    "caption": "Видение Иоанна среди семи светильников. Лист из «Апокалипсиса» по Откр. 1:12–20.",
    "alt": "Иоанн преклонил колени перед Христом среди семи светильников.",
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
