import { defineSeriesConfig, SERIES_CONFIGS, type SeriesConfig } from './seriesConfig';
import { GILL_LEARNING_QUIZ } from '../../gill-series/gillLearningData';
import { GILL_SERIES_ITEMS, GILL_PAGE_DATA } from '../../gill-series/gillSeriesData';

/** Первый инстанс: Джон Гилл — собран из существующих gillSeriesData. */
export const GILL_SERIES: SeriesConfig = defineSeriesConfig({
  seriesId: 'dzhon-gill',
  seriesTitle: 'Джон Гилл',
  seriesTitleFull: 'Джон Гилл (1697–1771)',
  railBackHref: '../../biografii/',
  quiz: GILL_LEARNING_QUIZ,
  breadcrumbParent: { label: 'Биографии служителей', href: '../../biografii/' },
  items: GILL_SERIES_ITEMS,
  pages: GILL_PAGE_DATA,
});

SERIES_CONFIGS[GILL_SERIES.seriesId] = GILL_SERIES;
