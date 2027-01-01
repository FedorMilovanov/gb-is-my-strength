#!/usr/bin/env node
// Review build only. This command never registers or publishes an Astro route.
// node scripts/atlas-shvatim-study.mjs > /tmp/atlas.html
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const require = createRequire(import.meta.url);
const {loadSheetInputs} = require('./lib/atlas-sheet-inputs.js');
const {regionLinks, regionTint} = require('./lib/regions-grammar.js');
const Engine = require('../karty/_engine/map-engine.js');
const asset = name => readFileSync(new URL('../src/components/karty/shvatim/'+name,import.meta.url),'utf8');
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const plain = html => String(html || '').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const coast = (svg,start) => {
  const match=svg.split('d="M'+start)[1]?.split('"')[0];
  assert(match && /^[\dMLCHVQSTAZ., \n-]+$/i.test(match), 'missing base outline '+start);
  return 'M'+start+match;
};
const refuges = [
  ['naphtali','Кедес','В Галилее, в горах Неффалима',
    'Кедес вместе с двумя другими городами Неффалима достался потомкам Гирсона. Из Кедеса Неффалимова Девора вызвала Варака и велела ему собрать людей на горе Фавор.',
    'Нав 21:32–33 · Суд 4:6–10'],
  ['ephraim','Сихем','В горах Ефрема',
    'Сихем с его предместьями передали левитам из потомков Каафа. Здесь, в конце книги, Иисус Навин собрал все колена Израиля и заключил с народом завет.',
    'Нав 21:20–21, 24:1, 25–27'],
  ['judah','Хеврон','Кириаф-Арбы, в горах Иуды',
    'Как мог Хеврон принадлежать и Халеву, и священникам? Халев получил поле и селения вокруг города. Сам город с предместьями отдали сыновьям Аарона.',
    'Нав 14:13–14, 21:10–13'],
  ['reuben','Бецер','На равнине в пустыне',
    'Моисей отделил три города к востоку от Иордана. Первым в перечне стоит Бецер из удела Рувима. В книге Иисуса Навина он назван среди городов потомков Мерари.',
    'Втор 4:41–43 · Нав 21:34–36'],
  ['gad','Рамоф','В Галааде',
    'В списке убежищ Рамоф стоит между Бецером и Голаном. В перечне городов левитов рядом с ним уже другое имя, Маханаим. Оба города колено Гада передало потомкам Мерари.',
    'Втор 4:43 · Нав 21:34, 38–40'],
  ['manasseh_e','Голан','В Васане',
    'Голан выделили из восточной половины колена Манассии. Вместе с Беештерой и предместьями обоих городов его передали потомкам Гирсона. Другое их убежище, Кедес, лежало за Иорданом на западе.',
    'Нав 21:27, 32–33']
];
// Label rails are layout positions in Levant SVG units, never town coordinates.
const rails={asher:642,zebulun:673,issachar:703,manasseh_w:734,ephraim:766,dan:798,judah:840,simeon:879,
  naphtali:630,manasseh_e:673,gad:739,benjamin:779,reuben:827};
const eastLabels=new Set(['naphtali','manasseh_e','gad','benjamin','reuben']);
const eventY={hazor_conquest:645,mount_ebal:720,ai:757,gibeon:808,jericho:824};
const icon=`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="23"/><circle cx="32" cy="32" r="19"/><path d="M32 0L37 27L64 32L37 37L32 64L27 37L0 32L27 27Z" fill="currentColor"/><path d="M11 11L43 32M11 53L32 21M53 53L21 32M53 11L32 43"/><circle cx="32" cy="32" r="3" fill="white"/></svg>`;
function water(svg){
  const paths=['-400,254','647,794','657,664'].map(start=>`<path d="${coast(svg,start)}"/>`).join('');
  const rivers=['668,620','655,646','654,692','712,748','702,842'].map(start=>`<path d="${coast(svg,start)}"/>`).join('');
  return `<g class="lakes">${paths}<ellipse cx="656" cy="641" rx="3.4" ry="4.6" transform="rotate(-12 656 641)"/></g>
  <g class="rivers">${rivers}</g>`;
}
function chart(rows,svg){
  const areas=rows.filter(x=>x.type==='land');
  const outline=areas.map(x=>`<path class="land" data-zone="${x.id}" d="${x.d}" fill="${x.tint}"><title>${esc(x.name)}</title></path>`).join('');
  const labels=rows.map(x=>{
    const {id,type,name,region}=x, east=type==='event'?['jericho','hazor_conquest','mount_ebal'].includes(id):eastLabels.has(region);
    const y=type==='event'?eventY[id]:rails[region];
    const left=east?725:428, end=east?726:535;
    const [px,py]=x.anchor||[];
    const number=type==='land'?x.badge:type==='event'?x.order:'✧';
    // City labels point to a whole allotment. Only the event layer has point markers.
    const line=`<path class="lead" d="M${px},${py} L${east?716:545},${y} H${end}"/>` +
      (x.context?`<path class="context" d="${x.context}"/>`:type==='refuge'?'':`<circle class="pin" cx="${px}" cy="${py}" r="${type==='event'?3.1:2.4}"/>`);
    return `<a class="callout" data-region="${x.region||''}" data-mode="${type}" data-id="${id}" href="#${id}" aria-label="${esc(name)}">
      ${line}<g transform="translate(${left} ${y})"><rect class="rail" x="0" y="-11" width="106" height="22" rx="4"/>
      <circle cx="10" cy="0" r="7.5" fill="${x.tint}"/><text class="num" x="10" y="2.8">${number}</text>
      <text class="name" x="21" y="3">${esc(name.replace('Манассия · запад','Манассия · З').replace('Манассия · восток','Манассия · В'))}</text></g></a>`;
  }).join('');
  const hills=Array.from({length:25},(_,i)=>`<path d="M${714+i*4},910 q${36-i},-32 19,-76 t15,-85 t-10,-65 t-7,-87"/>`).join('');
  return `<svg class="map" viewBox="418 597 424 330" role="group" aria-label="Схема уделов. Север вверху. Выберите подпись на карте.">
    <defs>
      <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22V0H22" fill="none" stroke="currentColor" opacity=".14" stroke-width=".45"/></pattern>
      <pattern id="ripples" width="9" height="6" patternUnits="userSpaceOnUse"><path d="M0 3Q2 2 4.5 3T9 3" fill="none" stroke="#fff" opacity=".26" stroke-width=".58"/></pattern>
    </defs>
    <g class="contours">${hills}</g>${water(svg)}
    <path d="${coast(svg,'-400,254')}" fill="url(#ripples)"/>
    <rect x="418" y="597" width="424" height="330" fill="url(#grid)" pointer-events="none"/>
    <g class="zones">${outline}</g>
    <g aria-hidden="true" class="water-label">
      <text transform="translate(561 755) rotate(-73)">Великое море</text>
      <text transform="translate(659 759) rotate(-86)">Иордан</text>
      <text transform="translate(646 849) rotate(-90)" class="salt">Солёное море</text>
    </g>
    <g transform="translate(463 615)" class="compass"><text y="-5">С</text><path d="M0 -3 4 10 0 7 -4 10Z"/></g>
    ${labels}
  </svg>`;
}
export function generate(){
  const {route,baseSvg}=loadSheetInputs('shvatim');
  const links=regionLinks(route);
  const study=JSON.parse(asset('readings.json'));
  const groups=['north','south','transjordan'].map(id=>Engine.getStoryState(route,id));
  const rows=route.regions.map(r=>{
    const place=links.get(r.id), addition=study[r.id];
    const group=groups.filter(g=>g.placeIds.includes(place.id));
    assert.equal(group.length,1);
    assert(group[0].stageIds.includes(place.stage));
    assert(addition && links.has(addition.related));
    const quote=(place.bible_extra || place.story).match(/<p class="bib-note">(«[^<>]+» \(Нав [^<>]+\)\.)<\/p>$/);
    assert(quote,place.id);
    return {type:'land',region:r.id,id:r.id,name:r.name,badge:r.badge,tint:regionTint(r.tint),
      group:group[0].story.label,body:plain(place.story.split('<p class="bib-note">')[0]),ref:place.ep1,quote:quote[1],
      he:place.he?.split(' · ')[0],anchor:r.labelPos,d:r.d,...addition};
  });
  const land=id=>rows.find(x=>x.id===id);
  for(const [region,name,where,body,parallel] of refuges){
    const z=land(region);
    rows.push({id:'refuge-'+region,region,type:'refuge',name,tint:z.tint,group:z.name,title:where,
      anchor:z.anchor,body,ref:parallel,related:region,
      note:'Здесь мог найти защиту до суда тот, кто лишил другого жизни без умысла. У ворот города он рассказывал о случившемся старейшинам.',
      parallel:'Нав 20:1–9 · Чис 35:6–7, 13–15'});
  }
  const events=Engine.getStoryState(route,'conquest').placeIds.map(id=>Engine.getPlaceById(route,id));
  const order=['jericho','ai','mount_ebal','gibeon','hazor_conquest'];
  events.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)).forEach((p,i)=>{
    assert(Engine.hasRenderablePoint(p) && p.noRoute && !p.asRegion && order[i]===p.id);
    rows.push({type:'event',id:p.id,order:i+1,name:p.name.split(' · ')[0],group:'Книга Иисуса Навина',ref:p.ep1,
      // The inherited Hazor anchor falls outside Naphtali. Use its later allotment
      // (Josh 19:36) as context, never a new city coordinate.
      ...(p.id==='hazor_conquest' ? {context:land('naphtali').d,anchor:land('naphtali').anchor} : {anchor:[p.x,p.y]}),
      body:plain(p.story.split('<p class="bib-note">')[0]),tint:'#a46c32',
      quote:p.bible_extra?.match(/<p class="bib-note">(«[^<>]+» \(Нав [^<>]+\)\.)<\/p>$/)?.[1],
      note:plain(p.bible_extra?.split('<p class="bib-note">«')[0]),title:p.id2,
      warning:({ai:'Расположение Гая остаётся спорным. Знак условный.',mount_ebal:'Показана гора. Отождествление постройки на склоне с жертвенником остаётся спорным.',hazor_conquest:'Пунктир очерчивает будущий удел Неффалима, где в Нав 19:36 назван Асор. Место самого города здесь не отмечено.'})[p.id]});
  });
  const nav=rows.map(x=>`<a data-mode="${x.type}" data-id="${x.id}" class="item" href="#${x.id}"><i style="--swatch:${x.tint}">${x.badge||x.order||'✧'}</i><span>${esc(x.name)}</span></a>`).join('');
  const cards=rows.map(x=>`<article data-mode="${x.type}" id="${x.id}" tabindex="-1">
    <div class="eyebrow">${esc(x.group)} ${x.he?`<span lang="he" dir="rtl">${esc(x.he)}</span>`:''}</div>
    <h2>${esc(x.name)}</h2><h3>${esc(x.title)}</h3>
    <p>${esc(x.body)}</p><span class="ref">${esc(x.ref)}</span>
    ${x.warning?`<p class="warning">${esc(x.warning)}</p>`:''}
    ${x.towns?`<div class="towns">${esc(x.towns)}</div>`:''}
    ${x.quote?`<blockquote>${esc(x.quote)}</blockquote>`:''}
    ${x.note?`<p class="note">${esc(x.note)}</p>`:''}
    ${x.parallel?`<span class="ref">${esc(x.parallel)}</span>`:''}
    ${x.related?`<a class="related" href="#${x.related}">${esc(land(x.related).name)} <span>→</span></a>`:''}
  </article>`).join('');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow"><title>Уделы колен Израиля · Библейский атлас</title><style>${asset('study.css')}</style></head>
  <body data-mode="land">
  <header><div class="brand">${icon}Библейский атлас</div><div class="rule"></div><small>Книга Иисуса Навина</small>
    <button id="theme" class="js" aria-pressed="false">Тёмная тема</button><button class="js print" onclick="window.print()">Печать</button></header>
  <main><div class="heading"><h1>Уделы колен Израиля</h1>
   <div class="tabs js" role="group" aria-label="Тема карты"><button data-tab="land">Уделы</button><button data-tab="refuge">Убежища</button><button data-tab="event">События</button></div></div>
  <div class="spread">
  <nav aria-label="Указатель"><div class="nav-title eyebrow">Указатель</div>${nav}</nav>
  <section class="canvas" aria-label="Карта"><div class="mapbox">${chart(rows,baseSvg)}</div>
  <div class="caption"><span id="legend">Условные границы</span><button class="js" id="guide">Как читать карту</button></div></section>
  <div class="reading"><div class="turn js"><button id="prev" aria-label="Предыдущая карточка">←</button><span id="counter"></span><button id="next" aria-label="Следующая карточка">→</button></div>
  <div class="pages" aria-live="polite">${cards}</div></div>
  </div>
  <aside id="explanation"><button class="js close" aria-label="Закрыть пояснение">×</button><div class="eyebrow">Нав 13–21</div>
    <h2>Почему тринадцать областей?</h2>
    <p>В разделе земли Иосиф представлен двумя сыновьями, Ефремом и Манассией. Земли Манассии лежали по обе стороны Иордана. На карте у них один цвет и общий номер 4. Западные земли распределили между девятью с половиной коленами, восточные достались двум с половиной.</p>
    <p>Левитам выделили города с предместьями среди других колен. Шесть из сорока восьми левитских городов служили убежищами. В них человек, лишивший другого жизни без умысла, мог укрыться от мстителя до суда. Этим правом пользовались и пришельцы. В разделе «Убежища» линия ведёт к уделу, из которого выделили город. Точное положение города на схеме не отмечено.</p>
    <p>Цветом показана общая схема наследования. Среди соседних уделов встречались города другого колена. Перечни городов и рубежей не дают непрерывной линии границы. Надел Симеона показан внутри Иуды.</p>
    <p>В разделе «События» номера соответствуют порядку рассказа до раздела земли. Точками показаны примерные места. Для Асора пунктиром обозначен будущий удел Неффалима, где город упоминается позднее.</p>
    <span class="ref">Нав 14:1–5, 16:9, 17:9–13, 19:1–9, 20:1–9, 21:41, 22:7 · Чис 35:6–7, 13–15</span>
  </aside></main><script>${asset('study.js')}</script></body></html>`;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) process.stdout.write(generate());
