from pathlib import Path
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'src/components/article-pilots/teen-series/TeenSeriesArticlePage.astro'
s=p.read_text(encoding='utf-8')
old="import { TEEN_DOUBLE_LIFE_SERIES } from '@/components/article-pilots/_shared/series/teenSeriesConfig';"
new="import { TEEN_DOUBLE_LIFE_SERIES, ADULT_CHILDREN_SERIES } from '@/components/article-pilots/_shared/series/teenSeriesConfig';"
assert s.count(old)==1
s=s.replace(old,new)
at="const item = seriesItem(TEEN_DOUBLE_LIFE_SERIES, pageId);"
assert s.count(at)==1
inject="""const series = TEEN_DOUBLE_LIFE_SERIES.pages[pageId]
  ? TEEN_DOUBLE_LIFE_SERIES
  : ADULT_CHILDREN_SERIES.pages[pageId]
    ? ADULT_CHILDREN_SERIES
    : null;
if (!series) throw new Error(\`Unknown family article page: \${pageId}\`);
"""
s=s.replace(at,inject+"const item = seriesItem(series, pageId);")
for old,new in [
("const page = TEEN_DOUBLE_LIFE_SERIES.pages[pageId];","const page = series.pages[pageId];"),
("coreStepMeta(TEEN_DOUBLE_LIFE_SERIES, pageId)","coreStepMeta(series, pageId)"),
("TEEN_DOUBLE_LIFE_SERIES.seriesTitleFull","series.seriesTitleFull"),
('\n    data-gbs2-series="teen-double-life"','\n    data-gbs2-series={series.seriesId}'),
("config={TEEN_DOUBLE_LIFE_SERIES}","config={series}"),
('<p class="section-label">Подросток за кадром · {partLabel}','<p class="section-label">{series.seriesTitle} · {partLabel}'),
("const partLabel = item.mark.kind === 'roman' ? \`Часть \${markText}\` : \`Раздел \${markText}\`;","const partLabel = item.mark.kind === 'roman' ? \`Часть \${markText}\` : 'Самостоятельное исследование';"),
('<span data-pagefind-meta="category" hidden>Подростки и взрослые дети</span>',"<span data-pagefind-meta=\"category\" hidden>{series.seriesId === 'teen-double-life' ? 'Подростки' : 'Взрослые дети и родители'}</span>"),
("name: 'Подросток за кадром', item: \`\${SITE.url}/podrostok-za-kadrom/\`","name: series.seriesTitle, item: \`\${SITE.url}/podrostok-za-kadrom/\`"),
('body[data-gbs2-series="teen-double-life"]','body:is([data-gbs2-series="teen-double-life"], [data-gbs2-series="adult-children-family"])')
]:
    old=old.replace(chr(92)+chr(96),chr(96)).replace(chr(92)+'$','$')
    new=new.replace(chr(92)+chr(96),chr(96)).replace(chr(92)+'$','$')
    assert old in s,('MARKER_MISSING',old)
    s=s.replace(old,new)
assert s.count('TEEN_DOUBLE_LIFE_SERIES')==3 and s.count('ADULT_CHILDREN_SERIES')==3
p.write_text(s,encoding='utf-8')
print('OK dynamic teen/adult wrapper; bytes='+str(len(s)))