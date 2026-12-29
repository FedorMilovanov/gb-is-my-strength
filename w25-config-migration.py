from pathlib import Path
import json,re
r=Path(r'E:\GB_TEEN_SYSTEM_W24')
def read(p): return (r/p).read_text(encoding='utf-8')
def write(p,t): (r/p).write_text(t,encoding='utf-8',newline='\n');print('EDITED',p,len(t))
def repl(s,a,b):
 if s.count(a)!=1: raise Exception('NOT_UNIQUE '+a[:100]+' '+str(s.count(a)))
 return s.replace(a,b)
p='src/components/article-pilots/_shared/series/teenSeriesConfig.ts'
s=read(p);start=s.index('export const TEEN_DOUBLE_LIFE_SERIES: SeriesConfig = defineSeriesConfig({')
head=repl(s[:start],'const TOTAL_MIN = 264;','const TEEN_TOTAL_MIN = 114;\nconst ADULT_TOTAL_MIN = 150;')
is0=s.index('  items: [\n',start); ps0=s.index('  pages: {\n',is0); ie=s.rindex('  ],\n',is0,ps0);pe=s.index('\n  },\n});',ps0)
items=s[is0+len('  items: [\n'):ie];pages=s[ps0+len('  pages: {\n'):pe]
ic="    {\n      id: 'adult-child-authority'";pc="    'adult-child-authority': {"
assert items.count(ic)==1 and pages.count(pc)==1
teenitems,adultitems=items.split(ic);adultitems=ic+adultitems
teenpages,adultpages=pages.split(pc);adultpages=pc+adultpages
for before,after in [('IV','I'),('V','II'),('VI','III'),('VII','IV')]:
 adultitems=repl(adultitems,"mark: { kind: 'roman', value: '"+before+"' }","mark: { kind: 'roman', value: '"+after+"' }")
 adultitems=adultitems.replace("title: 'Часть "+before+".","title: 'Часть "+after+".")
 adultpages=adultpages.replace('Часть '+before,'Часть '+after)
for a,b in [(114,0),(149,35),(185,71),(222,108)]:
 adultpages=repl(adultpages,'readingProgressDoneMin: '+str(a)+',','readingProgressDoneMin: '+str(b)+',')
teenpages=teenpages.replace('readingProgressTotalMin: TOTAL_MIN','readingProgressTotalMin: TEEN_TOTAL_MIN')
adultpages=adultpages.replace('readingProgressTotalMin: TOTAL_MIN','readingProgressTotalMin: ADULT_TOTAL_MIN')
teenheader=s[start:is0].replace("seriesTitleFull: 'Подросток за кадром: двойная жизнь, семья и взросление'","seriesTitleFull: 'Подросток за кадром: двойная жизнь, семья и церковь'")
teenheader=re.sub(r'  // GBS-TEEN-SERIES-CORE-STEP-PROGRESS:[\s\S]*?  coreSequence: \{ stepLabel: \'Шаг\' \},\n','',teenheader)
assert 'coreSequence:' not in teenheader
for a,b in [
("  { href: '#lozh', label: 'Тайна и управление правдой', level: 2 },","  { href: '#gnev-i-beschinstvo', label: 'Раздражительность и бесчинство', level: 2 },\n  { href: '#lozh', label: 'Тайна и управление правдой', level: 2 },"),
("  { href: '#ne-spasiteli-ne-zriteli', label: 'Родители не спасители — и не зрители', level: 2 },","  { href: '#granitsy-tela-v-seme', label: 'Когда нарушаются границы тела в семье', level: 2 },\n  { href: '#ne-spasiteli-ne-zriteli', label: 'Родители не спасители — и не зрители', level: 2 },"),
("  { href: '#rebenok-kotoryy-est', label: 'Границы и новая жизнь', level: 2 },","  { href: '#gnev-nepokornost-beschinstvo', label: 'Раздражительность, непокорность и бесчинство', level: 2 },\n  { href: '#rebenok-kotoryy-est', label: 'Границы и новая жизнь', level: 2 },"),
("  { href: '#cerkov-ne-zamena-seme', label: 'Церковь не заменяет семью', level: 2 },","  { href: '#granitsy-semejnoi-blizosti', label: 'Новые границы семейной близости', level: 2 },\n  { href: '#cerkov-ne-zamena-seme', label: 'Церковь не заменяет семью', level: 2 },"),
("  { href: '#prakticheskaya-matritsa', label: 'Матрица перед крупным решением', level: 2 },","  { href: '#bezopasnost-bratev-i-sester-v-obschem-dome', label: 'Безопасность братьев и сестёр', level: 3 },\n  { href: '#prakticheskaya-matritsa', label: 'Матрица перед крупным решением', level: 2 },")
]:head=repl(head,a,b)
teen=head+teenheader+'  items: [\n'+teenitems+'  ],\n  pages: {\n'+teenpages+'\n  },\n});\n'
adult="""\nexport const ADULT_CHILDREN_SERIES: SeriesConfig = defineSeriesConfig({
  seriesId: 'adult-children',
  seriesTitle: 'Взрослые дети',
  seriesTitleFull: 'Взрослые дети: почитание, границы и ответственность',
  railBackHref: '/podrostok-za-kadrom/#adult-cycle',
  quiz: [],
  breadcrumbParent: { label: 'Взрослые дети', href: '/podrostok-za-kadrom/#adult-cycle' },
  items: [
"""+adultitems+"""  ],
  pages: {
"""+adultpages+"""
  },
});
export function familySeriesForPage(pageId: string): SeriesConfig {
  if (TEEN_DOUBLE_LIFE_SERIES.pages[pageId]) return TEEN_DOUBLE_LIFE_SERIES;
  if (ADULT_CHILDREN_SERIES.pages[pageId]) return ADULT_CHILDREN_SERIES;
  throw new Error('Unknown family-series page: ' + pageId);
}
SERIES_CONFIGS[TEEN_DOUBLE_LIFE_SERIES.seriesId] = TEEN_DOUBLE_LIFE_SERIES;
SERIES_CONFIGS[ADULT_CHILDREN_SERIES.seriesId] = ADULT_CHILDREN_SERIES;
"""
write(p,teen+adult)
p='data/series.json';s=read(p);j=json.loads(s);x=j['teen-double-life'];assert len(x['parts'])==7
y={'title':'Взрослые дети: почитание, границы и ответственность','baseUrl':'/articles/','parts':[]}
for idx,item in enumerate(x['parts'][3:]):
 q=dict(item);q['n']=['I','II','III','IV'][idx];y['parts'].append(q)
x['parts']=x['parts'][:3];out={}
for k,v in j.items():
 out[k]=v
 if k=='teen-double-life':out['adult-children']=y
write(p,json.dumps(out,ensure_ascii=False,indent=2)+'\n')
p='src/data/site.ts';s=read(p);s=repl(s,"    'podrostok-za-kadrom-chto-delat-tserkvi',\n    'sovershennoletie-roditelskaya-vlast-chto-menyaetsya',","    'podrostok-za-kadrom-chto-delat-tserkvi',\n  ],\n  'adult-children': [\n    'sovershennoletie-roditelskaya-vlast-chto-menyaetsya',");write(p,s)
for slug in ['sovershennoletie-roditelskaya-vlast-chto-menyaetsya','vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya','vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie','vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti']:
 p='src/content/articles/'+slug+'.mdx';s=read(p);write(p,repl(s,'series: "teen-double-life"','series: "adult-children"'))
p='data/relations.json';s=read(p)
for slug in ['sovershennoletie-roditelskaya-vlast-chto-menyaetsya','vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya','vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie','vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti']:
 s=s.replace('series-teen-double-life-'+slug,'series-adult-children-'+slug)
write(p,s)
print('STAGE_ONE_SPLIT_READY')
