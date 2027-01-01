import { prepareReading } from './reading';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import { defineSeriesConfig, SERIES_CONFIGS, type SeriesItem, type SeriesPageChromeData } from '@/components/article-pilots/_shared/series/seriesConfig';

const root = process.env.ATONEMENT_RESEARCH;
if (!root) throw new Error('Укажите ATONEMENT_RESEARCH — путь к проверенной копии Research.');
const files = resolve(root, 'ИСКУПЛЕНИЕ');
const registry = JSON.parse(readFileSync(resolve(files, 'evidence/synchronization_2026-11-02.json'), 'utf8'));
const plan = readFileSync(resolve(files, 'synthesis/01_SERIES_PLAN_AND_ARTICLE_COUNT.md'), 'utf8');
const inventory = [...plan.matchAll(/^\|\s*(\d+)\s*\|.*?\(drafts\/(article\d\d_[\w-]+\.md)\)/gm)];
if (registry.publicationEligible !== false || inventory.length !== 18 || registry.postReviewDrafts.length !== inventory.length) {
  throw new Error('Проверьте канонический план и статус черновиков.');
}
const renderer = await createSatteriMarkdownProcessor({ syntaxHighlight: false });
const roman = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII'];
export const groups = [
  { start: 1, title: 'Дело Христа', passage: 'Мк. 10:45', blurb: 'От пасхального агнца до ходатайства воскресшего Сына.' },
  { start: 7, title: 'За кого Он умер?', passage: 'Ин. 10:11', blurb: 'Овцы, мир, отступники и трудные слова апостолов.' },
  { start: 14, title: 'Язык спора', passage: '1 Ин. 2:2', blurb: 'От древней Церкви до Прокопенко, Уэра и Шульца.' },
  { start: 17, title: 'Слово к человеку', passage: 'Ин. 6:37', blurb: 'Приглашение, уверенность, святость и утешение.' },
];
const chapterLink = (n: number) => '/iskuplenie/' + String(n).padStart(2, '0') + '/';
const map = new Map(inventory.map(([,num,filename]) => [filename, chapterLink(Number(num))]));
const read = async ([,num,filename]: RegExpMatchArray, index: number) => {
  const n = index + 1;
  const path = 'ИСКУПЛЕНИЕ/synthesis/drafts/' + filename;
  const record = registry.postReviewDrafts.find((r: { path: string }) => r.path === path);
  const bytes = readFileSync(resolve(files,'synthesis/drafts', filename));
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (Number(num) !== n || Number(filename.slice(7,9)) !== n || record?.sha256 !== digest || record.publicationEligible !== false) {
    throw new Error('Порядок, контрольная сумма или статус не совпадают: ' + filename);
  }
  const parts = bytes.toString('utf8').replace(/\r\n/g, '\n').split(/^## Научное приложение/mu);
  const [heading,...lines] = parts[0].split('\n');
  if (parts.length !== 2 || !heading.startsWith('# ') || !lines.some(l => l.startsWith('>') && /DRAFT/.test(l))) {
    throw new Error('Граница рукописи не установлена: ' + filename);
  }
  while (lines.length && (!lines[0].trim() || lines[0].startsWith('>') || lines[0] === '---')) lines.shift();
  const markdown = lines.join('\n').replace(/\n---\s*$/,'').trim();
  if (/PUBLICATION_HOLD|RIGHTS_HOLD|^## Научное приложение|<\/?[a-z][^>]*>/im.test(markdown)) throw new Error('Проверьте текст: ' + filename);
  const { code, metadata } = await renderer.render(markdown);
  const { body, links } = prepareReading(code, map, filename);
  const toc = metadata.headings.filter(h=>h.depth === 2 || h.depth === 3).map(h=>({
    href: '#' + h.slug, label: h.text.replace(/^\d+\.\s+/,''), level: h.depth as 2 | 3,
  }));
  const words = code.replace(/<[^>]*>/g, ' ').match(/[\p{L}\p{M}]+/gu)?.length ?? 0;
  if (!toc.length || words < 600) throw new Error('Неполная глава ' + n);
  const group = groups.filter(g=>g.start <= n).at(-1)!;
  return { id:'iskuplenie-'+num, n, roman:roman[index], title:heading.slice(2), group, body, toc, links,
    minutes: Math.ceil(words/180), href:chapterLink(n) };
};
export const chapters = await Promise.all(inventory.map(read));
const items: SeriesItem[] = [];
const pages: Record<string, SeriesPageChromeData> = {};
const total = chapters.reduce((sum,c)=>sum+c.minutes,0);
let done = 0;
for (const c of chapters) {
  const { id, title, minutes, href } = c;
  const label = 'Глава ' + c.roman;
  items.push({ id, title, shortTitle:title, href, mark:{kind:'roman',value:c.roman}, readingTime:minutes+' мин' });
  pages[id] = { id, title, label, mobileSection:label + ' · ' + c.group.title, partLabel:label,
    readingProgressDoneMin:done, readingProgressPartMin:minutes, readingProgressTotalMin:total,
    railNowTitle:title, railCover:'/veil.svg', partDialogLabel:label+' · '+title, partToc:c.toc };
  done += minutes;
}
export const series = defineSeriesConfig({
  seriesId:'iskuplenie', shape:'flat', theme:'veil', seriesTitle:'Искупление',
  seriesTitleFull:'Искупление · Дело Христа', railBackHref:'/', breadcrumbParent:{ label:'Искупление',href:'/' },
  items, pages, quiz:[],
});
SERIES_CONFIGS[series.seriesId] = series;

// Pick a verified link actually cited under this heading. A chapter-wide
// match could send a reader to the wrong edition or to another author's argument.
type RecordSource = {id:string, url:string, chapters:number[]};
const comparison = JSON.parse(readFileSync(resolve(files,'evidence/source_controls_2026-11-05.json'),'utf8')).modernComparison20270101;
export function sourceFor(id:string, chapter:typeof chapters[number], section:string, page?:number) {
  const entries = (comparison.sources as RecordSource[]).filter(s=>s.id===id && s.chapters.includes(chapter.n));
  if (entries.length!==1) throw Error('Проверьте запись источника ' + id);
  const target = new URL(entries[0].url);
  if (page) target.hash = 'page=' + page;
  if (target.protocol!=='https:' || !chapter.links.some(l=>l.heading===section && l.url===target.href)) {
    throw Error('Ссылка не совпадает с источником в разделе ' + section + ' — ' + id);
  }
  return target.href;
}
