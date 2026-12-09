# A07 — рабочий список по дефектам адресатов

Сгенерировано `a07-worklist.mjs` из отчёта адресатов и артефакта починки. База: main b8b2f4aa2 (post-#2514: figure is not a section).
Ранг раздела — его позиция среди секционных id страницы (прокси «сколько просмотреть», не пиксели).
Кандидат — это кандидат: какой раздел редакционно правильный, решают контент-владельцы.
* — покрывает все цитаты, но это блок сносок/навигации, а не место, где изложен текст:
решение, годится ли такой адресат, редакционное.
Ранги считаются по `dist` на месте, поэтому для перегенерации нужна сборка
(`npm run -s strangler:build:production-like`), иначе ранги и «что видит читатель» не воспроизведутся.

Всего 70 строк / 97 вхождений. Читателю стоят денег 36 строк (46 вхождений) — §AV. Ниже они и перечислены.

### A. Корень документа — читатель приезжает в начало статьи — 33

| маршрут | якорь сейчас | вхождений | что видит читатель | раздел-кандидат | ранг раздела |
|---|---|---|---|---|---|
| `/articles/chto-bibliya-nazyvaet-serdcem/` | `#main-content` | 1 | верх страницы (main) | `#bog-trebuet-vsyo` (h2) | 5 / 23 |
| `/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/` | `#content` | 1 | верх страницы (main) | `#sec-question-posed` (h4) | 8 / 17 |
| `/articles/kak-menyaetsya-serdce/` | `#main-content` | 1 | верх страницы (main) | `#dva-nevernyh-otveta` (h2) | 2 / 13 |
| `/articles/krajne-li-isporcheno-serdce/` | `#main-content` | 1 | верх страницы (main) | `#articles-krajne-li-isporcheno-serdce-faq-a1` (div) | — (не заголовок) |
| `/articles/lot-i-sodom/` | `#content` | 2 | верх страницы (main) | нет покрывающего раздела (контент) | — |
| `/articles/myslennaya-zhizn-serdca/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 14 |
| `/articles/novoe-serdce/` | `#main-content` | 1 | верх страницы (main) | `#chto-novo-chto-net` (h2) | 7 / 15 |
| `/articles/osvobozhdennoe-serdce/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 12 |
| `/articles/religioznoe-serdce/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 11 |
| `/articles/rimlyanam-7-veruyushchiy-ili-neveruyushchiy/` | `#main-content` | 1 | верх страницы (main) | `#vopros` (h2) | 2 / 16 |
| `/articles/serdce-hrista-k-nemoshchnym/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 18 |
| `/articles/serdce-i-duh/` | `#main-content` | 1 | верх страницы (main) | `#kak-uznat` (h2) | 12 / 16 |
| `/articles/serdce-i-iskushenie/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 13 |
| `/articles/serdce-i-sokrovishche/` | `#main-content` | 1 | верх страницы (main) | `#bogatyj-bezumec` (h2) | 2 / 13 |
| `/articles/serdce-i-telo/` | `#main-content` | 1 | верх страницы (main) | `#chleny-oruzhie` (h2) | 3 / 14 |
| `/articles/serdce-i-yazyk/` | `#main-content` | 1 | верх страницы (main) | `#yazyk-forma-serdca` (h2) | 2 / 14 |
| `/articles/serdce-ne-v-odinochku/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 14 |
| `/articles/serdce-pod-skorbyu/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 13 |
| `/articles/skrytye-idoly-serdca/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 13 |
| `/articles/sovest-vnutrenniy-sud/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 14 |
| `/articles/starye-dorozhki-serdca/` | `#main-content` | 1 | верх страницы (main) | `#vtoraya-natura` (h2) | 4 / 15 |
| `/articles/strah-bozhij-rabskij-ili-synovnij/` | `#main-content` | 1 | верх страницы (main) | `#dva-straha` (h2) | 2 / 11 |
| `/articles/svoboda-vo-hriste/` | `#main-content` | 1 | верх страницы (main) | `#summary-title-auto` (h2) | 1 / 13 |
| `/articles/tma-na-serdce/` | `#main-content` | 1 | верх страницы (main) | `#psalmopevec-sporit` (h2) | 4 / 15 |
| `/hard-texts/angely-pod-mrakom-iuda-6-7-2-petra-2/` | `#main-content` | 2 | верх страницы (main) | `#footnote-label` (h2) * | 25 / 27 |
| `/hard-texts/blagovestie-mertvym-1-petra-4-5-6/` | `#main-content` | 2 | верх страницы (main) | `#footnote-label` (h2) * | 20 / 22 |
| `/hard-texts/duhi-v-temnice-noi-kreshchenie-pobeda/` | `#main-content` | 2 | верх страницы (main) | `#footnote-label` (h2) * | 26 / 28 |
| `/hard-texts/enoh-prorochestvoval-iuda-14-15-4q204/` | `#main-content` | 2 | верх страницы (main) | `#footnote-label` (h2) * | 21 / 23 |
| `/hard-texts/kniga-enoha-kotoroy-ne-bylo-kak-raznye-proizvedeniya-stali-korpusom/` | `#main-content` | 2 | верх страницы (main) | `#footnote-label` (h2) * | 58 / 60 |
| `/hard-texts/mozhno-li-doveryat-1-enohu-kanonicheskiy-audit/` | `#main-content` | 2 | верх страницы (main) | `#footnote-label` (h2) * | 42 / 44 |
| `/nagornaya/chast-1/` | `#main-content` | 2 | верх страницы (main) | `#x-финал-два-строителя` (h2) | 13 / 14 |
| `/nagornaya/chast-2/` | `#main-content` | 2 | верх страницы (main) | нет покрывающего раздела (контент) | — |
| `/nagornaya/chast-3/` | `#main-content` | 1 | верх страницы (main) | `#sec-5` (h2) | 6 / 12 |

### B. Контролы — читатель приезжает на элемент управления — 3

| маршрут | якорь сейчас | вхождений | что видит читатель | раздел-кандидат | ранг раздела |
|---|---|---|---|---|---|
| `/articles/krajne-li-isporcheno-serdce/` | `#articles-krajne-li-isporcheno-serdce-faq-q1` | 1 | кнопка вопроса FAQ; ответ в одном клике | `#summary-title-auto` (h2) | 1 / 20 |
| `/articles/krajne-li-isporcheno-serdce/` | `#articles-krajne-li-isporcheno-serdce-faq-q2` | 1 | кнопка вопроса FAQ; ответ в одном клике | `#summary-title-auto` (h2) | 1 / 20 |
| `/nagornaya/` | `#nagFontInc` | 2 | кнопка «A+» в панели читалки — не текст | `#пять-частей-серии` (h2) | 2 / 4 |

Замечание к двум строкам FAQ: «нет покрывающего раздела» здесь означает не тупик, а другой адресат — соседнее тело
ответа (`<div role="region" id="…-faq-aN">`), которое уже существует. Это ссылка на тело, а не раздел, поэтому
в §AR такие строки идут как «чинится якорем», а не как правка контента; решение — за контент-владельцем.

### C. Свёрнутые ответы аккордеона — 20 строк / 27 вхождений: не работа, а решение

Переякорять их **не нужно**: статически ответ раскрыт CSS-фолбэком, после гидратации рантайм раскрывает ровно тот ответ,
на который указывает фрагмент (измерено 20/20, §AU). Нужно решение — считать ли такое состояние дефектом гейта;
предложенная правка контракта описана в §AU отчёта и не применена.

### D. Видимые адресаты — 10 строк / 20 вхождений: чинить нечего, но обещание в интерфейсе

Все они не скрыты и несут текст в самой цели или стоят вплотную к заголовку раздела (§AW).
Расхождение — в подписи «Переход к разделу»: раздел обещан, а переход ведёт в абзац, подпись рисунка или маркер перед заголовком.
Это вопрос к тексту интерфейса, а не к разметке статей.
