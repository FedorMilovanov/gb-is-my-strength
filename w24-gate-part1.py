from pathlib import Path
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'scripts/teen-series-release-contract.mjs'
s=p.read_text(encoding='utf-8')
def once(old,new):
 global s
 assert s.count(old)==1,(old,s.count(old))
 s=s.replace(old,new)
def section(start,end,body):
 global s
 assert s.count(start)==1,(start,s.count(start))
 assert s.count(end)==1,(end,s.count(end))
 i=s.index(start);j=s.index(end,i)
 s=s[:i]+body+s[j:]
once("const SERIES_KEY = 'teen-double-life';","const SERIES_KEY = 'teen-double-life';\nconst ADULT_KEY = 'adult-children-family';")
for old,new in [
("['IV', 'adult-child-authority', 'sovershennoletie-roditelskaya-vlast-chto-menyaetsya', 35, 114, '06-adult-authority.webp']","['ОСНОВА', 'adult-child-authority', 'sovershennoletie-roditelskaya-vlast-chto-menyaetsya', 35, 0, '06-adult-authority.webp']"),
("['V', 'adult-child-home-money', 'vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya', 36, 149, '05-home-money.webp']","['ДОМ', 'adult-child-home-money', 'vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya', 36, 0, '05-home-money.webp']"),
("['VI', 'adult-child-left-home', 'vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie', 37, 185, '04-left-home.webp']","['УХОД', 'adult-child-left-home', 'vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie', 37, 0, '04-left-home.webp']"),
("['VII', 'adult-daughter-marriage', 'vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti', 42, 222, '07-daughter-marriage.webp']","['БРАК', 'adult-daughter-marriage', 'vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti', 42, 0, '07-daughter-marriage.webp']")]:
 once(old,new)
once("];\nconst railFor = (heroFile)", """];
const GROUPS = [
  { key: SERIES_KEY, configName: 'TEEN_DOUBLE_LIFE_SERIES', rows: ITEMS.slice(0, 3), kind: 'roman', total: 114 },
  { key: ADULT_KEY, configName: 'ADULT_CHILDREN_SERIES', rows: ITEMS.slice(3), kind: 'label' },
];
const railFor = (heroFile)""")
a='if (!config.includes("seriesId: '+chr(39)+'teen-double-life'+chr(39)+'"))'
b="if (wrapper.includes('PASTOR_SERIES')"
section(a,b,"""if (!config.includes("seriesId: 'teen-double-life'") ||
    !config.includes("seriesId: 'adult-children-family'"))
  fail('reader configs must include separate teen/adult series IDs');
if (config.includes("coreSequence: { stepLabel: 'Шаг' }"))
  fail('forbidden forced seven-step core sequence');
if (!read('src/components/article-pilots/gill-series/GillSeriesRail.astro').includes('coreStepMeta(config, parentId)'))
  fail('shared rail no longer consumes optional typed core progress');
if (!wrapper.includes('const series = TEEN_DOUBLE_LIFE_SERIES.pages[pageId]') ||
    !wrapper.includes('ADULT_CHILDREN_SERIES.pages[pageId]') ||
    !wrapper.includes('config={series}') ||
    !wrapper.includes('data-gbs2-series={series.seriesId}'))
  fail('article wrapper must select correct series by pageId');
if (!config.includes("railBackHref: '/podrostok-za-kadrom/'") ||
    !config.includes("railBackHref: '/podrostok-za-kadrom/#adult-studies'"))
  fail('independent series landing destinations missing');
if (!config.includes('teenSeriesMediaFor')) fail('route-specific media authority missing');
if (/PREPUBLICATION_RAIL_COVER|icons\\/icon-512\\.png|TEEN_SERIES_RAIL_COVER/.test(config))
  fail('legacy/prepublication rail cover leaked into reader config');
for (const [, pageId] of ITEMS) {
  if (!config.includes("railCover: teenSeriesMediaFor('" + pageId + "').rail"))
    fail(pageId + ': route-specific rail cover missing');
}
if (!landingSource.includes('adultCards') || !landingSource.includes('id="adult-studies"'))
  fail('separate adult thematic landing section missing');
""")
a='const registered = series[SERIES_KEY];'
b='const requiredOwnership = ['
section(a,b,"""const expectedSlugs = ITEMS.map(([, , slug]) => slug);
for (const group of GROUPS) {
  const registered = series[group.key];
  if (!registered) { fail('data/series.json missing ' + group.key); continue; }
  const cfgIndex = config.indexOf('export const ' + group.configName);
  const configItemStart = config.indexOf('  items: [', cfgIndex);
  const configItemEnd = config.indexOf('\\n  pages: {', configItemStart);
  if (cfgIndex < 0 || configItemStart < 0 || configItemEnd < 0)
    fail(group.key + ': config item/page boundaries missing');
  const itemSource = configItemStart < 0 || configItemEnd < 0 ? '' : config.slice(configItemStart, configItemEnd);
  const foundOrder = [...itemSource.matchAll(/\\bhref:\\s*'\\/articles\\/([^/]+)\\/'/g)].map((x) => x[1]);
  const expected = group.rows.map(([, , slug]) => slug);
  if (foundOrder.length !== expected.length || foundOrder.some((slug, i) => slug !== expected[i]))
    fail(group.key + ': reader item order mismatch: ' + foundOrder.join(' -> '));
  for (const [mark, pageId, slug, minutes, done] of group.rows) {
    const start = itemSource.indexOf("id: '" + pageId + "'");
    const stop = itemSource.indexOf('\\n    },', start);
    const item = start < 0 || stop < 0 ? '' : itemSource.slice(start, stop);
    const expectedMark = "mark: { kind: '" + group.kind + "', value: '" + mark + "' }";
    if (!item.includes(expectedMark)) fail(slug + ': reader mark must reflect separate series');
    if (!item.includes("readingTime: '" + minutes + " мин'")) fail(slug + ': reading minutes drift');
    const pageStart = config.indexOf("'" + pageId + "': {", configItemEnd);
    const pageEnd = config.indexOf('\\n    },', pageStart);
    const page = pageStart < 0 || pageEnd < 0 ? '' : config.slice(pageStart, pageEnd);
    if (!page.includes('readingProgressDoneMin: ' + done)) fail(slug + ': progress offset drift');
    if (!page.includes('readingProgressPartMin: ' + minutes)) fail(slug + ': reading minutes drift');
    const total = group.kind === 'roman' ? 'TEEN_TOTAL_MIN' : String(minutes);
    if (!page.includes('readingProgressTotalMin: ' + total))
      fail(slug + ': independent progress total missing');
  }
  const siteKey = "'" + group.key + "': [";
  const ix = siteData.indexOf(siteKey);
  const siteBody = ix >= 0 ? siteData.slice(ix + siteKey.length, siteData.indexOf(']', ix)) : '';
  const order = [...siteBody.matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
  if (order.length !== expected.length || order.some((slug, i) => slug !== expected[i]))
    fail(group.key + ': src/data/site.ts SERIES_ORDER mismatch');
  if (registered.baseUrl !== '/articles/') fail(group.key + ': wrong registry baseUrl');
  if (registered.searchPolicy?.landingRoute !== LANDING) fail(group.key + ': wrong landing');
  if ((registered.parts || []).length !== group.rows.length)
    fail(group.key + ': series part count mismatch');
  group.rows.forEach(([mark, , slug, minutes], i) => {
    const entry = registered.parts?.[i];
    const n = group.kind === 'roman' ? mark : String(i + 1);
    if (!entry || String(entry.n) !== n || entry.slug !== slug ||
        entry.readingTime !== minutes || entry.status !== 'published')
      fail(group.key + ': registry/reader mismatch for ' + slug);
  });
}
if (new Set(expectedSlugs).size !== 7)
  fail('seven canonical source article routes must remain unique');
""")
p.write_text(s,encoding='utf-8')
print('RELEASE_GATE_PART1_UPDATED')
