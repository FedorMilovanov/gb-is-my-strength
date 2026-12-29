from pathlib import Path
import re
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'src/components/article-pilots/_shared/series/teenSeriesConfig.ts'
s=p.read_text(encoding='utf-8')
start=s.index('export const TEEN_DOUBLE_LIFE_SERIES: SeriesConfig = defineSeriesConfig({')
a=s.index('  items: [',start)
b=s.index('\n  pages: {',a)
c=s.index('\n});',b)
prefix=s[:start]
items=re.findall(r'(?ms)^    \{\n.*?^    \},',s[a:b])
pages={m.group(1):m.group(0) for m in re.finditer(r"(?ms)^    '([^']+)': \{\n.*?^    \},",s[b:c])}
ids=['teen-double-life','teen-parents-after-disclosure','teen-church-response','adult-child-authority','adult-child-home-money','adult-child-left-home','adult-daughter-marriage']
assert len(items)==7 and list(pages)==ids,(len(items),list(pages))
for i,v in enumerate(items): assert f"id: '{ids[i]}'" in v
T=items[:3]
A=[]
for i,v in enumerate(items[3:]):
    mark=['IV','V','VI','VII'][i]
    old=f"mark: {{ kind: 'roman', value: '{mark}' }}"
    assert old in v
    A.append(v.replace(old,f"mark: {{ kind: 'label', value: '{['ОСНОВА','ДОМ','УХОД','БРАК'][i]}' }}").replace(f"Часть {mark}. ",''))
TP=[pages[k].replace('readingProgressTotalMin: TOTAL_MIN','readingProgressTotalMin: TEEN_TOTAL_MIN') for k in ids[:3]]
AP=[]
for k in ids[3:]:
    v=pages[k]
    m=re.search(r'readingProgressPartMin: (\d+)',v)
    assert m
    v=re.sub(r'readingProgressDoneMin: \d+','readingProgressDoneMin: 0',v,count=1)
    v=v.replace('readingProgressTotalMin: TOTAL_MIN',f'readingProgressTotalMin: {m.group(1)}')
    v=re.sub(r'Часть (IV|V|VI|VII)\. ','',v)
    v=re.sub(r"partLabel: '(?:Часть )?(?:IV|V|VI|VII) · ([^']+)'",r"partLabel: 'Тема · \1'",v)
    v=re.sub(r"partDialogLabel: '(?:Часть )?(?:IV|V|VI|VII) · ([^']+)'",r"partDialogLabel: 'Тема · \1'",v)
    AP.append(v)
def config(name,key,title,full,back,items,pages):
    return '\n'.join([
        f"export const {name}: SeriesConfig = defineSeriesConfig({{",
        f"  seriesId: '{key}',",
        f"  seriesTitle: '{title}',",
        f"  seriesTitleFull: '{full}',",
        f"  railBackHref: '{back}',",
        "  quiz: [],",
        f"  breadcrumbParent: {{ label: '{title}', href: '{back}' }},",
        "  items: [",*items,"  ],","  pages: {",*pages,"  },","});"])
prefix=prefix.replace('const TOTAL_MIN = 264;', 'const TEEN_TOTAL_MIN = 114;')
assert 'const TEEN_TOTAL_MIN = 114;' in prefix
teen=config('TEEN_DOUBLE_LIFE_SERIES','teen-double-life','Подросток за кадром','Подросток за кадром: двойная жизнь подростка','/podrostok-za-kadrom/',T,TP)
adult=config('ADULT_CHILDREN_SERIES','adult-children-family','Взрослые дети и родители','Взрослые дети: почитание, границы и ответственность','/podrostok-za-kadrom/#adult-studies',A,AP)
tail=s[c+len('\n});'):]
assert 'SERIES_CONFIGS[TEEN_DOUBLE_LIFE_SERIES.seriesId]' in tail
out=prefix+teen+'\n\n'+adult+'\n\n'+tail.strip()+'\nSERIES_CONFIGS[ADULT_CHILDREN_SERIES.seriesId] = ADULT_CHILDREN_SERIES;\n'
assert out.count('seriesId: ')==2
p.write_text(out,encoding='utf-8')
print('OK 3 teen / 4 adult config; bytes='+str(len(out)))
