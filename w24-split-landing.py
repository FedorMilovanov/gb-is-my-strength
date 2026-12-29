from pathlib import Path
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'src/pages/podrostok-za-kadrom/index.astro'
s=p.read_text(encoding='utf-8')
def rep(a,b):
 global s
 assert s.count(a)==1,('EXPECTED_UNIQUE',a,s.count(a))
 s=s.replace(a,b)
rep("import { TEEN_DOUBLE_LIFE_SERIES } from '@/components/article-pilots/_shared/series/teenSeriesConfig';","import { TEEN_DOUBLE_LIFE_SERIES, ADULT_CHILDREN_SERIES } from '@/components/article-pilots/_shared/series/teenSeriesConfig';")
rep("const description = 'Семь материалов о скрытой жизни подростка, реакции родителей и церкви, взрослении, границах и возвращении — с Писанием как главным ориентиром.';","const description = 'Три материала о двойной жизни подростка и отдельный цикл из четырёх самостоятельных исследований об отношениях со взрослыми детьми — с Писанием как главным ориентиром.';")
rep("const cards = items.map((item) => ({ ...item, media: teenSeriesMediaFor(item.id) }));","const cards = items.map((item) => ({ ...item, media: teenSeriesMediaFor(item.id) }));\nconst adultCards = ADULT_CHILDREN_SERIES.items.map((item) => ({ ...item, media: teenSeriesMediaFor(item.id) }));")
rep('Серия · 7 материалов · {totalMinutes} мин','Подростковая трилогия · 3 материала · {totalMinutes} мин')
rep('Шаг {index + 1} из {cards.length} · {item.readingTime}','Часть {index + 1} из {cards.length} · {item.readingTime}')
old='''<section aria-labelledby="how-to-use">'''
adult='''<section id="adult-studies" aria-labelledby="adult-studies-title">
          <h2 id="adult-studies-title">Взрослые дети и родители: отдельный цикл</h2>
          <p>Четыре самостоятельных исследования об отношениях с совершеннолетними детьми. Они не являются шагами IV–VII подростковой истории: выбирайте тему в соответствии со своей ситуацией.</p>
          <div class="teen-series-grid">
            {adultCards.map((item) => (
              <a class="teen-series-card" href={item.href}>
                <img class="teen-series-card__image" src={item.media.rail}
                  srcset={item.media.rail + ' 600w, ' + item.media.hero + ' 1200w'}
                  sizes="(max-width: 47.499rem) 100vw, 410px"
                  width="600" height="315" alt="" loading="lazy" decoding="async" />
                <span class="teen-series-card__content">
                  <span class="teen-series-card__mark" aria-hidden="true">{item.mark.value}</span>
                  <span class="teen-series-card__body">
                    <span class="teen-series-card__eyebrow">Отдельное исследование · {item.readingTime}</span>
                    <strong>{item.title}</strong>
                    <span>{item.shortTitle}</span>
                  </span>
                </span>
              </a>
            ))}
          </div>
        </section>

        <section aria-labelledby="how-to-use">'''
rep(old,adult)
rep('Первые три материала разбирают двойную жизнь подростка, действия родителей после разоблачения и ответственность церкви. Главы IV–VII продолжают тему после совершеннолетия: сначала раскрывают, как меняются родительская власть и ответственность взрослого человека, затем применяют эти принципы к совместному дому и деньгам, уходу и восстановлению отношений, наконец — к брачному выбору взрослой дочери.','Первые три материала разбирают двойную жизнь подростка, действия родителей после разоблачения и ответственность церкви. В отдельном блоке представлены самостоятельные исследования о взрослом ребёнке: родительская власть после совершеннолетия, совместный дом, уход и возвращение, брачный выбор дочери.')
rep('Все семь глав I–VII составляют единое последовательное чтение. Порядок — от причин подростковой двойной жизни к реакции семьи и церкви, затем к богословию взрослости и конкретным семейным решениям. Каждая глава сохраняет собственный вопрос и отличает библейскую норму от пастырского применения.','Подростковая серия состоит только из частей I–III. Исследования об отношениях со взрослыми детьми можно читать в любом порядке — по своей ситуации, а не как обязательные этапы истории подростка.')
assert 'Шаг {index + 1}' not in s and s.count('adultCards.map')==1
p.write_text(s,encoding='utf-8')
print('OK landing 3 teen and 4 independent adult cards')