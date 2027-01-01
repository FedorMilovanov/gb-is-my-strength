// Build-only template. Interpolate each validated input once, without scanning the corpus for placeholders.
export function documentShell({fonts,styles,themeGlyphs,data,volumes,code,art1,art2}){
 return `<!doctype html>
<html lang="ru" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Библия в схемах и числах · Господь Бог</title>
<meta name="description" content="Сколько стихов в каждой главе? Сравните книги Синодального перевода и исследуйте родословия, историю Израиля и Евангелия по схемам.">
<script>
try{
 const theme=localStorage.getItem('gb.schemes.theme');
 document.documentElement.dataset.theme=theme==='dark'||(!theme&&matchMedia('(prefers-color-scheme:dark)').matches)?'dark':'light';
}catch{}
</script>
<style>${fonts}
${styles}</style>
</head>
<body>
<svg style="position:absolute;width:0;height:0" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs>
<image id="art1" href="${art1}" width="1536" height="1024"/>
<image id="art2" href="${art2}" width="1536" height="1024"/>
<g id="star" fill="var(--gold)">
<path d="M0 -12Q1 -2 10 0Q1 2 0 12Q-1 2 -10 0Q-1 -2 0 -12Z"/>
<path d="M-7 -7L7 7M7 -7L-7 7" fill="none" stroke="var(--line)" stroke-width=".8"/><circle r="1.8" fill="var(--paper)"/></g>
<g id="leaf" stroke="var(--gold)" stroke-width="1" fill="none">
<path d="M0 0Q3 -15 25 -11Q16 3 0 0ZM0 0L21 -10M6 -3L10 -9M11 -5L18 -5"/>
</g>
<g id="sprig" fill="none" stroke="var(--gold)" stroke-width="1">
<path d="M0 0Q59 -5 102 -42M36 -8L46 -22M62 -19L76 -17"/>
<use href="#leaf" transform="translate(7 -1) rotate(-23)"/><use href="#leaf" transform="translate(13 -2) scale(1 -1)"/>
<use href="#leaf" transform="translate(37 -8) rotate(-32)"/><use href="#leaf" transform="translate(43 -10) rotate(-16) scale(1 -1)"/>
<use href="#leaf" transform="translate(64 -19) rotate(-33)"/><use href="#leaf" transform="translate(72 -23) rotate(-23) scale(.9 -.9)"/>
<use href="#leaf" transform="translate(89 -33) rotate(-18)"/>
<circle cx="47" cy="-25" r="2"/><circle cx="74" cy="-15" r="2.5"/><circle cx="33" cy="-13" r="2"/>
</g>
<g id="mark" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M2 9Q11 7 19 13Q27 7 36 9V30Q27 28 19 33Q11 28 2 30ZM19 13V33M5 6Q13 5 19 10Q25 5 33 6M7 15l7 1m-7 4 7 1m10 -5 7 -1m-7 6 7 -1"/><use href="#star" transform="translate(19 3) scale(.38)"/></g>
</defs></svg>
<a class="skip" href="#content">К содержанию</a>
<header><div class="wrap mast">
<a href="#home" class="brand"><svg viewBox="0 -3 38 39" width="38" height="39" aria-hidden="true"><use href="#mark"/></svg>Господь Бог</a>
<nav aria-label="Разделы">
<a href="#home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg><span>Обзор</span></a>
<a href="#library"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 7v5M5 16v-4h14v4"/></svg><span>Схемы</span></a>
<a href="#books"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21h20M5 17v-6m7 6V3m7 14V7" stroke-width="2.1"/></svg><span>Статистика</span></a>
<a href="#words"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5C5 6 3 10 3 16v2h7v-7H6q1-3 4-3ZM21 5c-5 1-7 5-7 11v2h7v-7h-4q1-3 4-3Z"/></svg><span>Слова</span></a>
<a href="#synopsis"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h5c3 0 4 2 4 4 0-2 1-4 4-4h5v15h-5c-2 0-3 .5-4 2-1-1.5-2-2-4-2H3zM12 8v13M6 8h3m-3 4h3m6-4h3m-3 4h3"/></svg><span>Евангелия</span></a>
<a href="#texts"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5h12M8 3v2m3 0q-1 7-8 12M5 9q2 4 6 6m1 6 5-13 5 13m-8-4h6"/></svg><span>Переводы</span></a>
</nav>
<div class="utilities">
<a href="#memory" class="memo-jump" title="Запомнить по образу" aria-label="Запомнить по образу"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Zm3 6 2 2 4-4"/></svg><span>Запомнить</span></a>
<button type="button" id="lookup" aria-label="Найти стих" title="Поиск по Библии (/)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg><span>Найти стих</span></button>
<button id="theme" class="theme-toggle" type="button" aria-label="Тёмная тема" aria-pressed="false" title="Тема">
${themeGlyphs}
</button>
</div>
</div></header>
<main id="content" class="wrap" tabindex="-1"><noscript>Для просмотра интерактивных схем включите JavaScript. <a href="https://gospod-bog.ru/">На сайт ГБ</a></noscript></main>
<footer><div class="wrap foot"><a href="https://gospod-bog.ru/">Господь Бог</a><a href="https://gospod-bog.ru/rodosloviye/">Родословие</a><a href="https://gospod-bog.ru/karty/">Карты</a><a href="https://gospod-bog.ru/bible-history-archaeology/">История и археология</a><a href="https://gospod-bog.ru/hard-texts/">Трудные тексты</a><button id="about">Как считали</button></div></footer>
<dialog id="reading" aria-labelledby="dialog-title"><div class="dialogbar"><h2 id="dialog-title"></h2><button id="close" aria-label="Закрыть">×</button></div><div id="passage"></div></dialog>
<script type="application/json" id="source">${data}</script>
${volumes}
<script type="module">${code}</script>
</body></html>
`;
}
