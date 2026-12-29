from pathlib import Path
import json,re
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'data/series.json'
obj=json.loads(p.read_text(encoding='utf-8'))
old=obj['teen-double-life']
all_parts=old['parts']
assert len(all_parts)==7 and all_parts[3]['slug']=='sovershennoletie-roditelskaya-vlast-chto-menyaetsya'
old['parts']=all_parts[:3]
old['searchPolicy']['topicCategory']='Подростки'
adult={
 'title':'Взрослые дети: почитание, границы и ответственность',
 'baseUrl':'/articles/',
 'searchPolicy':{'landingRoute':'/podrostok-za-kadrom/','librarySection':'Семья','topicCategory':'Взрослые дети и родители','includeLandingInManifest':False},
 'parts':[{**item,'n':i+1,'title':re.sub(r'^Часть (?:IV|V|VI|VII)\. ','',item['title'])} for i,item in enumerate(all_parts[3:])]
}
result={}
for k,v in obj.items():
    result[k]=v
    if k=='teen-double-life':result['adult-children-family']=adult
assert len(result['teen-double-life']['parts'])==3 and len(result['adult-children-family']['parts'])==4
q=root/'src/data/site.ts'
site=q.read_text(encoding='utf-8')
m=re.search(r"(?s)(\s+'teen-double-life': \[)(.*?)(\n\s+\],)",site)
assert m, 'SITE_ORDER_NOT_FOUND'
ls=[l for l in m.group(2).splitlines() if "'" in l]
assert len(ls)==7,ls
new=site[:m.start()]+m.group(1)+'\n'+'\n'.join(ls[:3])+m.group(3)+"\n  'adult-children-family': [\n"+'\n'.join(ls[3:])+'\n  ],'+site[m.end():]
assert new.count("'adult-children-family'")==1
rel=root/'data/relations.json'
s=rel.read_text(encoding='utf-8')
for entry in all_parts[3:]:
    s=s.replace('series-teen-double-life-'+entry['slug'],'series-adult-children-family-'+entry['slug'])
# Source-name stability: relation ID must be identical, only node references migrate.
before=json.loads(rel.read_text(encoding='utf-8'))
after=json.loads(s)
assert len(before)==len(after)
p.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
q.write_text(new,encoding='utf-8')
rel.write_text(s,encoding='utf-8')
print('OK registry teen=3 adult=4, site two keys, graph ids preserved')