import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const descriptions = [
  'Свет падает на каменные плиты сквозь разорванную завесу',
  'Три пустых креста на холме за городской стеной',
  'Ягнёнок у порога дома в пасхальные сумерки',
  'Терновый венец на мокрой каменной ступени',
  'Раскрытые кандалы на полу темницы',
  'Оставленные погребальные пелены и утренний сад за входом в гробницу',
  'Плодоносящая ветвь на старой виноградной лозе',
  'Человек выходит в ночь, оставив на столе хлеб и чашу',
  'Пастух ведёт стадо через горное ущелье',
  'Человек смотрит с террасы на приморский город в сумерках',
  'Слушатели в оживлённой гавани',
  'Разбитая лодка на скалах у кромки прибоя',
  'Луч света над озером и горными хребтами после грозы',
  'Перевязанный свиток, расколотая печать и две монеты',
  'Мартин Лютер перед собранием в Вормсе на картине Антона фон Вернера',
  'Делегаты Дордрехтского синода за длинными столами на гравюре XVII века',
  'Два собеседника обсуждают прочитанное в Библии',
  'Слушатели в молитвенном доме во время проповеди',
  'Посетитель держит за руку пожилого человека у постели',
];

const originals: Record<number,{ credit:string, url:string }> = {
  14: {
    credit:'Антон фон Вернер. Лютер на Вормсском рейхстаге. 1877 год. Художник изобразил события 1521 года.',
    url:'https://commons.wikimedia.org/wiki/File:Luther_at_the_Diet_of_Worms.jpg',
  },
  15: {
    credit:'Открытие Дордрехтского синода. Фрагмент гравюры 1618–1619 годов. Рейксмюсеум, RP-P-OB-77.281.',
    url:'https://hdl.handle.net/10934/RM0001.COLLECT.358952',
  },
};

// One local image per entry, shared by the card, reader, rail and metadata.
// Reject duplicates by bytes, including files renamed to pass a path check.
const hashes = new Set<string>();
export const covers = descriptions.map((alt,n) => {
  const base = '/images/iskuplenie/' + String(n).padStart(2,'0');
  const src = base + '.webp', thumb = base + '-600w.webp';
  const width = n === 0 ? 1600 : 1200;
  for (const file of [src, thumb]) {
    const data = readFileSync(resolve('research/iskuplenie/art',file.slice(1)));
    const hash = createHash('sha256').update(data).digest('hex');
    if (hashes.has(hash) || data.toString('ascii',0,4)!=='RIFF' || data.toString('ascii',8,12)!=='WEBP') {
      throw Error('Повтор или неверный формат обложки ' + file);
    }
    hashes.add(hash);
  }
  return { src, thumb, width, height:width*0.525, alt,
    srcset:thumb + ' 600w, ' + src + ' ' + width + 'w', source:originals[n] ?? null };
});
