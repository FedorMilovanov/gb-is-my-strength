from pathlib import Path
r=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=r/'src/components/article-pilots/_shared/series/teenSeriesConfig.ts'
s=p.read_text('utf8')
pairs=[
("  { href: '#lozh', label: 'Тайна и управление правдой', level: 2 },","  { href: '#gnev-i-beschinstvo', label: 'Раздражительность и бесчинство', level: 2 },\n  { href: '#lozh', label: 'Тайна и управление правдой', level: 2 },"),
("  { href: '#ne-spasiteli-ne-zriteli', label: 'Родители не спасители — и не зрители', level: 2 },","  { href: '#granitsy-tela-v-seme', label: 'Телесные границы внутри семьи', level: 2 },\n  { href: '#ne-spasiteli-ne-zriteli', label: 'Родители не спасители — и не зрители', level: 2 },"),
("  { href: '#rebenok-kotoryy-est', label: 'Границы и новая жизнь', level: 2 },","  { href: '#gnev-nepokornost-beschinstvo', label: 'Гнев, непокорность и бесчинство', level: 2 },\n  { href: '#rebenok-kotoryy-est', label: 'Границы и новая жизнь', level: 2 },"),
("  { href: '#cerkov-ne-zamena-seme', label: 'Церковь не заменяет семью', level: 2 },","  { href: '#granitsy-semejnoi-blizosti', label: 'Границы семейной близости', level: 2 },\n  { href: '#cerkov-ne-zamena-seme', label: 'Церковь не заменяет семью', level: 2 },"),
("  { href: '#pomoshch-ne-ravna-nalichnym', label: 'Помощь не равна наличным', level: 2 },","  { href: '#bezopasnost-bratev-i-sester-v-obschem-dome', label: 'Безопасность братьев и сестёр дома', level: 3 },\n  { href: '#pomoshch-ne-ravna-nalichnym', label: 'Помощь не равна наличным', level: 2 },")
]
for a,b in pairs:
 if s.count(a)!=1:raise RuntimeError('UNEXPECTED_TOC_ANCHOR: '+a+' count='+str(s.count(a)))
 s=s.replace(a,b)
p.write_text(s,encoding='utf8',newline='\n')
print('READER_TOC_ADDED=5')
for old,new in pairs:print('  '+new.split("'")[1])

