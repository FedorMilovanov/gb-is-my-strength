/**
 * Public book composition for «Баптисты России».
 *
 * The full page chrome data and the original flat publication inventory remain
 * in baptistFlatSeriesConfig.ts. This module is the public source of truth for
 * the reader and the landing: four book chapters group the nine already
 * published historical articles, while the source reference remains an
 * endpaper. No route, reading time or article body is duplicated here.
 */
import {
  SERIES_CONFIGS,
  type SeriesConfig,
  type SeriesItem,
  defineSeriesConfig,
} from './seriesConfig';
import { BAPTIST_SERIES as BAPTIST_FLAT_SERIES } from './baptistFlatSeriesConfig';

export interface BaptistBookChapter {
  id: string;
  roman: string;
  title: string;
  shortTitle: string;
  description: string;
  articleIds: readonly string[];
}

export const BAPTIST_BOOK_META = {
  title: 'Баптисты России',
  subtitle: 'История Евангелия, свободы и совести',
  deck: 'От крещения Никиты Воронина в Тифлисе до обсуждения будущего общего Союза в 1991 году',
  publishedLabel: '4 главы · 9 статей + справочник',
  roadmapLabel: 'Расширяемая редакционная архитектура · 17–20 статей',
  /** Authentic archival composition: preserve document details and full source frame; no synthetic title card. */
  coverFit: 'contain',
} as const;

export const BAPTIST_BOOK_CHAPTERS: readonly BaptistBookChapter[] = [
  {
    id: 'origins-and-first-brotherhood',
    roman: 'I',
    title: 'Рождение братства',
    shortTitle: '1867–1884 · Тифлис, юг и первые союзы',
    description: 'Кто крестил первых верующих в Тифлисе и на юге? О чём сумели договориться общины, когда их представители впервые встретились?',
    articleIds: ['noch-na-kure', 'yuzhnaya-shtunda', 'dva-sezda-1884'],
  },
  {
    id: 'awakening-unions-and-conscience',
    roman: 'II',
    title: 'Пробуждение, союзы и свобода совести',
    shortTitle: '1874–1929 · Петербург, Проханов и военный вопрос',
    description: 'Кто открывал свои дома для чтения Евангелия? Почему много лет спустя братьям по вере пришлось решать, можно ли взять в руки оружие?',
    articleIds: ['peterburgskaya-liniya', 'goneniya-i-sovest'],
  },
  {
    id: 'soviet-night-and-one-union',
    roman: 'III',
    title: 'Советская ночь и единый центр',
    shortTitle: '1929–1945 · Разгром, война и ВСЕХиБ',
    description: 'Что оставалось от жизни общины после закрытия молитвенного дома? Как во время войны два братства пришли к решению избрать общий совет?',
    articleIds: ['sovetskaya-noch', 'vsehib-1944'],
  },
  {
    id: 'conscience-split-and-underground-memory',
    roman: 'IV',
    title: 'Разлом совести и подпольная память',
    shortTitle: '1960–1991 · Совет Церквей, узники и самиздат',
    description: 'В 1961 году служители попросили созвать съезд. Через пять лет двоих членов Совета Церквей судили в Москве. Из суда, тюрем и лагерей в общины шли вести, которые сохранила подпольная печать.',
    articleIds: ['iniciativnaya-gruppa', 'podpolnaya-pechat'],
  },
];

function requireFlatItem(id: string): SeriesItem {
  const item = BAPTIST_FLAT_SERIES.items.find((entry) => entry.id === id);
  if (!item) throw new Error(`[baptists-book] Missing published item: ${id}`);
  return item;
}

function minutesOf(id: string): number {
  const minutes = Number.parseInt(requireFlatItem(id).readingTime, 10);
  if (!Number.isFinite(minutes)) throw new Error(`[baptists-book] Invalid reading time: ${id}`);
  return minutes;
}

const bookItems: SeriesItem[] = BAPTIST_BOOK_CHAPTERS.flatMap((chapter) => {
  const firstArticle = requireFlatItem(chapter.articleIds[0]);
  const chapterMinutes = chapter.articleIds.reduce((sum, id) => sum + minutesOf(id), 0);
  const chapterItem: SeriesItem = {
    id: chapter.id,
    mark: { kind: 'roman', value: chapter.roman },
    title: chapter.title,
    shortTitle: chapter.shortTitle,
    href: firstArticle.href,
    readingTime: `${chapter.articleIds.length} статьи · ${chapterMinutes} мин`,
    tier: 'chapter',
  };

  const articleItems = chapter.articleIds.map((id, index): SeriesItem => {
    const flatItem = requireFlatItem(id);
    const page = BAPTIST_FLAT_SERIES.pages[id];
    if (!page) throw new Error(`[baptists-book] Missing page chrome data: ${id}`);
    return {
      ...flatItem,
      mark: { kind: 'arabic', value: String(index + 1) },
      title: page.title,
      tier: 'core',
      parent: chapter.id,
    };
  });

  return [chapterItem, ...articleItems];
});

bookItems.push(requireFlatItem('spravochnik'));

export const BAPTIST_SERIES: SeriesConfig = defineSeriesConfig({
  ...BAPTIST_FLAT_SERIES,
  seriesId: 'russian-baptism',
  seriesTitle: BAPTIST_BOOK_META.title,
  seriesTitleFull: `${BAPTIST_BOOK_META.title} · ${BAPTIST_BOOK_META.subtitle}`,
  shape: 'book',
  items: bookItems,
});

// The base module registers its flat witness first; the public book composition
// deliberately replaces that registry entry after successful validation.
SERIES_CONFIGS[BAPTIST_SERIES.seriesId] = BAPTIST_SERIES;
