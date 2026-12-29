from pathlib import Path
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
slugs=[
 'sovershennoletie-roditelskaya-vlast-chto-menyaetsya',
 'vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya',
 'vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie',
 'vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti']
for slug in slugs:
    p=root/'src/content/articles'/(slug+'.mdx')
    s=p.read_text(encoding='utf-8')
    front=s.split('---',2)[1]
    assert front.count('series: "teen-double-life"')==1,(slug,front[:400])
    front=front.replace('series: "teen-double-life"','series: "adult-children-family"',1)
    p.write_text('---'+front+'---'+s.split('---',2)[2],encoding='utf-8')
    print('FRONTMATTER_MIGRATED',slug)
p=root/'src/components/article-pilots/teen-series/TeenSeriesArticlePage.astro'
s=p.read_text(encoding='utf-8')
s=s.replace('// Та же семишаговая позиция, что и на лендинге/в desktop-рельсе. Шапка\n// статьи видна и на desktop, и на mobile, поэтому закрывает обе поверхности.','// Независимые серии не навязывают общего «Шаг N из 7». Только явный coreSequence\n// может вывести дополнительную метку в шапке выбранного цикла.')
p.write_text(s,encoding='utf-8')
print('OVERLAY_ONLY_NO_GIT_STAGE')