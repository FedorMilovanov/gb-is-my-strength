import { valley } from './valley.mjs';
// Build-only document template. No standalone public page is emitted in the checkout.
export const template = `<!doctype html>
<html lang="ru" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Родословие · От Адама до Христа</title>
<style>/*STYLE*/</style>
</head>
<body>
<a class="skip" href="#main-content">К родословию</a>
<div id="folio">
<header>
<button class="brand" data-act="home" aria-label="Родословие. К общему виду"><span id="seal"></span>Родословие</button>
<nav id="modes" aria-label="Представление">
<button data-mode="2d"><i data-icon="branch"></i><span>Схема</span> 2D</button>
<button data-mode="3d"><i data-icon="cube"></i><span>Древо</span> 3D</button>
<button data-mode="kings"><i data-icon="crown"></i><span>Цари</span></button>
</nav>
<div class="tools">
<button data-guide="explore" aria-label="Исследовать. Места, годы, матери, народы и границы древа" title="Пять измерений"><i data-icon="compass"></i><span>Исследовать</span></button>
<button data-act="stories" aria-label="Истории в лицах" title="Истории в лицах"><i data-icon="book"></i><span>Истории</span></button>
<button data-act="search" aria-label="Найти имя (клавиша /)"><i data-icon="search"></i><span>Найти имя</span><kbd aria-hidden="true">/</kbd></button>
<button data-act="print" aria-label="Печать схемы" title="Печать схемы"><i data-icon="print"></i></button>
<button data-act="theme" aria-label="Сменить тему"></button>
<button data-act="info" aria-label="Как читать родословие"><i data-icon="info"></i></button>
</div>
</header>
<main id="main-content" tabindex="-1" data-genealogy-app>
<div id="field">
${valley()}
<div class="land"></div>
<div id="mast"></div>
<section id="stage" tabindex="0" aria-label="Родословное древо"></section>
<div id="lens"></div>
<div id="legend"></div>
</div>
<aside id="reader" aria-label="О человеке" hidden></aside>
</main>
<footer><nav id="chapters" aria-label="Разделы родословия"></nav></footer>
</div>
<dialog id="dialog" aria-labelledby="modalHeading"></dialog>
<div id="status" role="status" class="sr"></div>
<div id="paper"></div>
<noscript>Для интерактивного просмотра включите JavaScript. <a href="/rodosloviye/">Открыть раздел родословия</a></noscript>
<script id="book" type="application/json">/*BOOK*/</script>
<script>
'use strict';
/*APP*/
</script>
</body></html>`;
