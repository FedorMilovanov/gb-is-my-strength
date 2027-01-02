import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { nagornaya } from '../../../../../data/series.json';
import { defineSeriesConfig, SERIES_CONFIGS, type SeriesItem, type SeriesPageChromeData } from './seriesConfig';

// Build-time metadata only. The actual chapter is always rendered by Astro.
// Reuse each authored heading, including its original Unicode fragment.
const parts = nagornaya.parts.filter(part => part.status === 'published');
const total = parts.reduce((sum, part) => sum + part.readingTime, 0);
const pages: Record<string, SeriesPageChromeData> = Object.create(null);
const items: SeriesItem[] = [];
let done = 0;
for (const part of parts) {
  const { slug, n, title, readingTime } = part;
  const ordinal = ['I', 'II', 'III', 'IV', 'V'][n - 1];
  if (!ordinal || slug !== 'chast-' + n) throw new Error('Invalid Nagornaya part ' + slug);
  const source = readFileSync(resolve('src/components/nagornaya', slug, 'NagornayaChast' + n + 'MainShell.astro'), 'utf8');
  const label = 'Часть ' + ordinal;
  const partToc: SeriesPageChromeData['partToc'] = [];
  for (const match of source.matchAll(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([^<]+)<\/h2>/gu)) {
    if (match[1] === 'summary-title-auto') continue;
    partToc.push({ href: '#' + match[1], label: match[2].trim(), level: 2, current: !partToc.length });
  }
  if (!source.includes('>' + title + '</h1>') || partToc.length < 2)
    throw new Error('Check title and headings of ' + slug);
  items.push({ id: slug, mark: { kind: 'roman', value: ordinal }, title, shortTitle: title,
    href: nagornaya.baseUrl + slug + '/', readingTime: readingTime + ' мин' });
  pages[slug] = { id: slug, label, title, mobileSection: nagornaya.title, partLabel: label,
    readingProgressDoneMin: done, readingProgressPartMin: readingTime, readingProgressTotalMin: total,
    railNowTitle: title, railCover: '/images/og-nagornaya-propoved-' + slug + '.webp',
    partDialogLabel: label + '. ' + title, partToc };
  done += readingTime;
}

export const NAGORNAYA_SERIES = defineSeriesConfig({
  seriesId: 'nagornaya', shape: 'flat', theme: 'nagornaya',
  seriesTitle: nagornaya.title, seriesTitleFull: nagornaya.title,
  railBackHref: nagornaya.baseUrl, breadcrumbParent: { href: nagornaya.baseUrl, label: nagornaya.title },
  directory: {
    catalogHref: '/articles/',
    links: [
      { href: nagornaya.baseUrl + 'seriya/', title: 'О серии' },
      { href: nagornaya.baseUrl + 'nakhodki/', title: 'Находки' },
      { href: nagornaya.baseUrl + 'istochniki/', title: 'Источники' },
    ],
  },
  quiz: [], items, pages,
});
SERIES_CONFIGS[NAGORNAYA_SERIES.seriesId] = NAGORNAYA_SERIES;
