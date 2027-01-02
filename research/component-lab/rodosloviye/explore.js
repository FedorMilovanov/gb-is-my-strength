/** The same book, history stack and source index, seen across five questions. */
const explore = (() => {
  const { maps, bases, links, dates, nations, boundary } = research;
  const tabs = { geo: 'Места', time: 'Годы', mothers: 'Матери', nations: 'Народы', threshold: 'За порогом' };
  const captions = {
    geo: 'Где проходит путь семьи?',
    time: 'Сравнить два имени',
    mothers: 'Матери и дети',
    nations: 'От трёх сыновей Ноя',
    threshold: 'Где кончается схема?',
  };
  const H = escapeHTML,
    unique = (a) => [...new Set(a)],
    by = (a, id) => a.find((x) => x.id === id);
  const women = people.filter((p) => p.gender === 'f');
  const maternal = edges.filter((e) => e.kind === 'parent' && book[e.from].gender === 'f');
  const children = unique(edges.filter((e) => e.kind === 'parent').map((e) => e.to));
  const related = (id) =>
    index.get(id)?.filter((x) => x.e.kind === 'parent' && !interpretation(x.e) && !conflict(x.e)) || [];
  const loc = (id) => links.filter((x) => x.person === id);
  const ids = unique(links.map((l) => l.person));
  const dated = (id) => dates.find((x) => x[0] === id);
  const lives = (y) => dates.filter(([, a, b]) => (b === null ? a === y : a <= y && y <= b)).map((x) => x[0]);
  const entry = (id) => by(nations, id);
  const shelf = (id) => (Object.hasOwn(book, id) ? 'inside' : by(boundary, id) ? 'outside' : 'only');
  const groups = { inside: 'В древе', outside: 'За порогом', only: 'Только в таблице' };
  const fmt = (n) => String(n).padStart(2, '0');
  const opt = (a, k) =>
    a.map(([v, t]) => `<option value="${v}"${v === k ? ' selected' : ''}>${H(t)}</option>`).join('');
  const choose = (key, t, items, k) =>
    `<label class="xSelect"><span>${t}</span><select data-x="${key}" aria-label="${t}">${opt(items, k)}</select></label>`;
  const tag = (t) => `<div class="xTag">${t}</div>`;
  const name = (id) => book[id].name.ru.split(' (')[0];
  const nav = (key, v, label, pressed, style = '') =>
    `<button class="${style}" data-x="${key}" data-val="${v}"${pressed == null ? '' : ' aria-pressed="' + pressed + '"'}>${label}</button>`;
  const enterBtn = (id) =>
    `<button class="xInk" data-enter="${id}">${short(id)} ${icon('branch', 17)}</button>`;
  const verse = (key) => {
    const [ref, text] = sources.passages[key];
    return `<blockquote>${H(text)}<cite>${H(ref)} · Синодальный перевод</cite></blockquote>`;
  };
  const placeName = (p) => p.name.replace(/ · кандидат$/, '');
  const mapOf = (id) => by(maps, id);
  const mks = {
    area: 'Без точки',
    hold: 'Нужна сверка',
    cand: 'Кандидат',
    debate: 'Спорное место',
    open: 'Точность не указана',
  };
  const now = () => page?.ex;
  const pointOf = (x) => by(mapOf(x.map).places, x.place);
  const numbered = (value, fallback, min, max) =>
    value == null || !/^\d+$/.test(value) ? fallback : clamp(+value, min, max);
  function parse(q, from) {
    const person = Object.hasOwn(book, from)
      ? from
      : Object.hasOwn(book, q.get('person'))
        ? q.get('person')
        : null;
    const d = Object.hasOwn(tabs, q.get('d')) ? q.get('d') : !person || loc(person).length ? 'geo' : 'time';
    const t = { d };
    if (d === 'geo') {
      let first = loc(person)[0];
      const m = mapOf(q.get('map')) || mapOf(first?.map) || mapOf('avraam');
      const ps = unique(links.filter((l) => l.map === m.id).map((l) => l.person));
      const lead = { avraam: 'abram', yeshua: 'jesus', ishod: 'moses', melachim: 'david' }[m.id];
      const place = by(m.places, q.get('place'));
      t.map = m.id;
      t.person = ps.includes(person) ? person : lead || ps[0] || null;
      t.stage = place ? place.stage + 1 : numbered(q.get('stage'), 0, 0, m.stages.length);
      t.place = place?.id || (!t.stage ? null : m.places.find((p) => p.stage === t.stage - 1)?.id);
      if (!t.place && first?.map === m.id && !q.has('stage') && person) {
        t.place = first.place;
        t.stage = pointOf(first).stage + 1;
      }
      t.family = q.get('family') === '1' ? 1 : 0;
      if (q.has('year')) t.year = numbered(q.get('year'), 2108, 0, 4000);
    }
    if (d === 'time') {
      t.person = person || 'abram';
      t.pair =
        Object.hasOwn(book, q.get('pair')) && q.get('pair') !== t.person
          ? q.get('pair')
          : t.person === 'abram'
            ? 'jacob'
            : related(t.person).find((r) => dated(r.id))?.id || related(t.person)[0]?.id || 'abram';
      t.year = numbered(q.get('year'), Math.max(dated(t.person)?.[1] || 0, dated(t.pair)?.[1] || 0), 0, 4000);
    }
    if (d === 'mothers')
      t.person = by(women, person)?.id || maternal.find((e) => e.to === person)?.from || 'leah';
    if (d === 'threshold') t.node = by(boundary, q.get('node'))?.id || 'zerah';
    if (d === 'nations') {
      t.filter = Object.hasOwn(groups, q.get('filter')) ? q.get('filter') : 'all';
      const ok = (n) => t.filter === 'all' || shelf(n.id) === t.filter;
      const n = entry(q.get('node')) || entry(person) || entry('javan');
      t.node = (ok(n) ? n : nations.find(ok)).id;
    }
    return t;
  }
  function url(t) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(t)) if (v != null && !(k === 'family' && !v)) params.set(k, v);
    return params;
  }
  function spread(left, right) {
    return `<div class="xSpread"><section class="xLeaf x-${now().d}">${left}</section><section class="xNotes" aria-label="Чтение и источники">${right}</section></div>`;
  }
  const pathBtn = (a, b) => {
    const total = kinshipOptions(a, b).length;
    return total
      ? `<div class="xPair">${nav('path', a + ',' + b, 'Путь в 3D ' + icon('cube', 16))}${nav('path2', a + ',' + b, 'На схеме ' + icon('branch', 16))}<button class="forkMore" data-x="routes">${total === 1 ? 'Связи' : routeTotal(total)} ${icon('list', 15)}</button></div>`
      : '';
  };
  const across = (id) =>
    `<div class="xLinks">${enterBtn(id)}${loc(id).length && now().d !== 'geo' ? nav('geo', id, 'Места') : ''}${now().d !== 'time' ? nav('time', id, 'Годы') : ''}${now().d !== 'mothers' && (book[id].gender === 'f' || maternal.some((e) => e.to === id)) ? nav('mothers', id, 'Матери') : ''}</div>`;
  function render() {
    const t = now();
    const body = { geo: geography, time: years, mothers: familiesPage, nations: peoples, threshold: outside }[
      t.d
    ]();
    return `<div class="xTop"><button data-back aria-label="Вернуться">${icon('back')}</button><nav aria-label="Пять измерений">${Object.entries(
      tabs,
    )
      .map(([v, k]) => nav('tab', v, k, v === t.d))
      .join('')}</nav>
 ${nav('share', '', 'Ссылка ' + icon('path', 15))}</div>
 <div class="xBody"><div class="xTitle"><h1 tabindex="-1">${captions[t.d]}</h1><div>${t.d === 'geo' ? nav('export', 'svg', 'SVG') + nav('export', 'png', 'PNG') : ''}${nav('paper', '', 'Печать ' + icon('print', 16))}</div></div>
 <div id="xLive" role="status"></div>${body}</div>`;
  }
  function placesList(m, t) {
    const list = m.places.filter((p) => !t.stage || p.stage === t.stage - 1);
    return `<div class="xPlaces">${list.map((p) => nav('place', p.id, `<i class="xm-${p.mark}"></i>${H(placeName(p))}`, p.id === t.place)).join('')}</div>`;
  }
  const activeLinks = (t) => {
    const who =
      t.year != null ? lives(t.year) : [t.person, ...(t.family ? related(t.person).map((r) => r.id) : [])];
    return links.filter((l) => l.map === t.map && who.includes(l.person));
  };
  function geography() {
    const t = now(),
      m = mapOf(t.map),
      p = by(m.places, t.place),
      s = m.stages[t.stage - 1],
      person = t.person;
    const members = unique(links.filter((l) => l.map === m.id).map((l) => l.person));
    const at = links.filter((l) => l.place === p?.id && l.map === m.id);
    const chosen = activeLinks(t);
    const tied = at.filter((a) => chosen.includes(a)),
      other = unique(at.map((a) => a.person));
    const area = s && m.places.every((z) => z.stage !== t.stage - 1 || z.x === null);
    const family = related(person);
    const left = `<div class="xBar">${choose(
      'map',
      'Карта',
      maps.map((x) => [x.id, x.title]),
      m.id,
    )}
 ${
   person
     ? choose(
         'person',
         'В центре',
         members.map((id) => [id, name(id)]),
         person,
       )
     : ''
 }
 ${person && t.year == null ? nav('family', '', icon('branch', 16) + ' Родители и дети', !!t.family) : ''}</div>
 <div class="xPlate"></div>
 ${t.year != null ? yearSlider(t) + yearContext(t, chosen) : ''}<div class="xAfter">
 <div class="xKey"><span><i class="xm-hero"></i>${t.year != null ? 'По шкале лет' : person ? short(person) : 'Выбор'}</span>${t.family ? '<span><i class="xm-kin"></i>Родные</span>' : ''}<span><i class="xm-cand"></i>Кандидат</span><span><i class="xm-debate"></i>Спорно</span><span><i class="xm-hold"></i>На сверке</span><span><i class="xm-open"></i>Без оценки</span></div>
 <p class="xFine">${m.id === 'avraam' ? 'Авраам · W13' : 'Лист «' + H(m.title) + '»'} · Точек с координатами — ${m.places.filter((z) => z.x != null).length}. Форма обозначает статус места. Цвет связывает эпизод с именем. Привязки стихов ожидают сверки.</p>
 <details><summary>Все места листа</summary>${placesList(m, { ...t, stage: 0 })}</details></div>`;
    const detail = p
      ? `${tag(p.x == null ? (area ? 'Этап без точки · показан обзор' : 'Место без координат') : mks[p.mark])}<h2>${H(p.name)}</h2>
 <p class="xFine">${H([p.ref, p.hint].filter(Boolean).join(' · '))}</p>
 ${unique(tied.map((a) => a.ref))
   .map(verse)
   .join('')}
 ${!tied.length && s?.[2] ? '<p>' + H(s[2]) + '</p>' : ''}
 ${other.length ? tag('Имена из разных рассказов') + '<div class="xLinks">' + other.map((id) => nav('local', id, short(id), id === person)).join('') + '</div>' : ''}`
      : `${tag('Лист ' + fmt(maps.indexOf(m) + 1) + ' из ' + maps.length)}<h2>${H(m.title)}</h2>
 <p>${person ? 'Выберите этап или подпись на карте. Золотом отмечены места, связанные с выбранным именем.' : 'Для этой эпохи в книге нет привязанных имён. Откройте место, чтобы увидеть ссылку на источник.'}</p>`;
    const right = `<div class="xStages">${nav('stage', 0, 'Обзор', t.stage === 0 && !t.place)}${m.stages.map((s, i) => nav('stage', i + 1, '<span aria-label="' + H(s[0]) + '">' + fmt(i + 1) + '</span>', t.stage === i + 1)).join('')}</div>
 ${s ? `<h3>${H(s[0])}</h3><div class="xFine">${H(s[1] || '')}</div>${placesList(m, t)}` : ''}
 ${detail}
 ${
   person
     ? `<div class="xRule">${across(person)}
 ${t.family ? `${tag('Одно поколение в обе стороны')}${family.map(({ id, e }) => `<div class="xRelation">${nav('compare', id, short(id) + ' ↗')}<small>${status(e)} · ${loc(id).filter((a) => a.map === t.map).length ? 'есть эпизод' : 'нет привязки'}</small></div>`).join('') || '<p>Прямые связи в срезе отсутствуют.</p>'}` : ''}
 <div class="xLinks">${nav('yearmap', '', t.year != null ? 'Убрать шкалу' : 'Кто жил в это время?')}</div></div>`
     : ''
 }
 <details><summary>Как читать этот лист</summary><p>Пунктир задаёт порядок чтения. Точки одного листа могут встречаться и в рассказах других эпох.</p><p>В указателе ${ids.length} имён и ${links.length} привязок к стихам. Они ожидают редакторской сверки. Упоминание может относиться к семье, дороге или погребению. Для одного места возможны разные эпохи. Положение человека в конкретный год неизвестно.</p><p>Локализация и связь с эпизодом требуют собственной редакторской проверки. Связи древа имеют отдельный статус.</p><small>SHA-256 · ${m.sha}</small></details>`;
    return spread(left, right);
  }

  // Map projection is preserved within each source family. Labels live in screen coordinates.
  function engraving(t, w, h, night = false) {
    const m = mapOf(t.map),
      focus = by(m.places, t.place);
    const active = activeLinks(t);
    const paper = night ? '#122931' : '#fff6df',
      ink = night ? '#fff1c9' : '#34271d';
    const terrain =
      m.base === 'w13'
        ? `<image width="1900" height="1430" preserveAspectRatio="none" href="${bases.w13}"/><path d="${bases.rivers}" stroke="#225c79" stroke-width="1.85" fill="none" opacity=".8"/>`
        : bases[m.base];
    const points = m.places.filter((p) => p.x !== null);
    const group = t.stage ? points.filter((p) => p.stage === t.stage - 1) : [];
    const shown = group.length ? group : points;
    const calc = (k) => [Math.min(...shown.map((p) => p[k])), Math.max(...shown.map((p) => p[k]))];
    const [x0, x1] = calc('x'),
      [y0, y1] = calc('y');
    const scale = Math.min(
      w / Math.max(m.base === 'w13' ? 310 : 125, (x1 - x0) * 1.31),
      h / Math.max(m.base === 'w13' ? 240 : 125, (y1 - y0) * 1.37),
    );
    const align = (size, limit, center) =>
      size <= limit * scale
        ? clamp(size / 2 - center * scale, size - limit * scale, 0)
        : (size - limit * scale) / 2;
    const dx = align(w, 1900, (x0 + x1) / 2),
      dy = align(h, 1430, (y0 + y1) / 2);
    const pts = points.map((p) => ({
      ...p,
      x: p.x * scale + dx,
      y: p.y * scale + dy,
      hero: active.some((l) => l.place === p.id && l.person === t.person),
      kin: active.some((l) => l.place === p.id && l.person !== t.person),
      chosen: p.id === t.place,
      on: !group.length || p.stage === t.stage - 1,
    }));
    const priority = (p) =>
      p.chosen
        ? 1000
        : (p.on ? 120 : 0) +
          (p.hero ? 40 : p.kin ? 32 : 0) +
          (p.mark === 'cand' ? -8 : 0) +
          (p.stage === 0 ? 10 : 0);
    const priorityPts = pts.slice().sort((a, b) => priority(b) - priority(a));
    const visible = priorityPts.filter((p) => p.x >= 5 && p.y >= 5 && p.x < w - 5 && p.y < h - 5);
    const small = w < 550,
      fs = small ? 12 : Math.min(18, Math.max(14, w / 59));
    const labels = [],
      boxes = [
        [w - 74, 0, 74, 81],
        [0, h - 40, 126, 40],
      ];
    const overlap = ([x, y, a, b], [xx, yy, c, d]) =>
      x < xx + c + 4 && xx < x + a + 4 && y < yy + d + 3 && yy < y + b + 3;
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = 'bold ' + fs + 'px Georgia, serif';
    for (const p of visible) {
      if (!p.on || labels.length >= (small ? 6 : 13)) continue;
      const text = placeName(p).split(/ · | \(/)[0];
      const a = Math.min(w - 22, Math.ceil(pen.measureText(text).width * 1.14) + 13),
        b = fs + 13;
      let best,
        score = Infinity;
      for (let i = 0; i < 9; i++)
        for (const k of [1, -1])
          for (const side of [1, -1]) {
            const x = clamp(p.x + (side === 1 ? 17 : -17 - a), 10, w - a - 10),
              y = clamp(p.y - b / 2 + k * i * (b + 2), 10, h - b - 10);
            const rect = [x, y, a, b];
            if (
              boxes.some((z) => overlap(z, rect)) ||
              visible.some((z) => overlap(rect, [z.x - 5, z.y - 5, 10, 10]))
            )
              continue;
            const cost = Math.hypot(p.x - clamp(p.x, x, x + a), p.y - y - b / 2);
            if (cost < score) {
              score = cost;
              best = rect;
            }
          }
      if (!best || (!p.chosen && score > Math.min(w * 0.28, 142))) continue;
      boxes.push(best);
      const [x, y] = best;
      labels.push(
        `<g data-place="${p.id}"><path d="M${p.x} ${p.y}L${clamp(p.x, x, x + a)} ${y + b / 2}" stroke="${ink}" stroke-width="1.1"/><rect x="${x}" y="${y}" rx="3" width="${a}" height="${b}" fill="${p.chosen ? '#173f3b' : paper}" stroke="${p.chosen ? '#ffde90' : '#a08a60'}" fill-opacity=".98"/><text x="${x + a / 2}" y="${y + b / 2 + fs * 0.35}" text-anchor="middle" fill="${p.chosen ? '#fff5cd' : ink}" font-family="Georgia,serif" font-size="${fs}" font-weight="bold">${H(text)}</text></g>`,
      );
    }
    const chain = {
      avraam: 'ur harran shechem bethel',
      ishod:
        'rameses succoth etham pihahiroth marah elim rephidim sinai kadesh_barnea aaron_mount plains_moab',
      yeshua: 'bethlehem nazareth jerusalem_temple jordan_baptism capernaum',
    }[m.id];
    const trace = chain
      ?.split(' ')
      .map((id) => by(pts, id))
      .map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y)
      .join(' ');
    const paths =
      trace && !group.length
        ? `<path d="${trace}" fill="none" stroke="#432618" stroke-width="4" opacity=".8"/><path d="${trace}" fill="none" stroke="#ffd681" stroke-width="2.2" stroke-dasharray="6 4"/>`
        : '';
    const nodes = visible
      .slice()
      .reverse()
      .map((p) => {
        const color = p.hero || (t.year != null && p.kin) ? '#ffcb64' : p.kin ? '#6cffe0' : '#fffbe9',
          r = p.chosen ? 8 : p.hero || p.kin ? 6 : 4.7;
        const shape =
          p.mark === 'debate'
            ? `<path d="M0 -9L8 0 0 9 -8 0Z"/>`
            : p.mark === 'hold'
              ? '<rect x="-6" y="-6" width="12" height="12"/>'
              : `<circle r="${r}" ${p.mark === 'cand' ? 'stroke-dasharray="3 2"' : ''}/>`;
        return `<g data-place="${p.id}" transform="translate(${p.x} ${p.y})" opacity="${p.on ? 1 : 0.42}"><title>${H(p.name)} · ${mks[p.mark]}</title><circle r="12" fill="transparent"/>${p.chosen ? '<circle r="13" fill="#43261852" stroke="white" stroke-width="2"/><circle r="16" stroke="#764930" fill="none"/>' : ''}<g stroke="#40251d" stroke-width="2.2" fill="${color}">${shape}</g></g>`;
      })
      .join('');
    const defs = {
      landG: '#e5cd98',
      seaG: '#4b91a1',
      mtG: '#aa8756',
      sinaiG: '#ddb387',
      jordanG: '#90a471',
      desertG: '#edcf96',
      negevG: '#ddbb83',
      fertileG: '#a1a578',
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Лист «${H(m.title)}». Все места доступны в списке под картой"><defs>
 ${Object.entries(defs)
   .map(
     ([id, c]) =>
       `<linearGradient id="${id}" x2=".4" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${id === 'seaG' ? '#225674' : '#e0c290'}"/></linearGradient>`,
   )
   .join('')}
 <pattern id="gridX" patternUnits="userSpaceOnUse" width="64" height="64"><path d="M64 0H0V64" fill="none" stroke="#ffefc5" opacity=".32"/></pattern>
 <pattern id="mountainHatch" patternUnits="userSpaceOnUse" width="4" height="4"><path d="M1 4L4 1" stroke="#66441d" stroke-width=".35"/></pattern>
 <radialGradient id="washX"><stop stop-color="#ab955a" stop-opacity="0"/><stop offset="1" stop-color="#302222" stop-opacity=".29"/></radialGradient>
 </defs><rect width="100%" height="100%" fill="#d2b37e"/><g transform="translate(${dx} ${dy}) scale(${scale})">${terrain}</g>
 <rect width="100%" height="100%" fill="url(#gridX)"/><rect width="100%" height="100%" fill="url(#washX)"/>
 ${night ? '<rect width="100%" height="100%" fill="#081e2f" opacity=".41"/>' : ''}
 <rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="none" stroke="#ffefbc" opacity=".68"/>
 ${paths}${nodes}${labels.join('')}
 <g transform="translate(${w - 42} 47)" stroke="#654222" fill="#fff3cd"><circle r="20" fill="#fff3cd" fill-opacity=".85"/><path d="M0 -24L5 -5L22 0L5 5L0 24L-5 5L-22 0L-5 -5Z"/><path fill="#734025" d="M0 -24L0 0L-5 -5ZM0 0L22 0L5 5ZM0 0L0 24L5 5ZM0 0L-22 0L-5 -5Z"/><text x="0" y="-25" text-anchor="middle" font-family="Georgia" font-size="12" paint-order="stroke" stroke-width="2">С</text></g>
 <rect x="12" y="${h - 33}" width="110" height="21" rx="3" fill="#132d32" opacity=".88"/><text x="67" y="${h - 19}" text-anchor="middle" fill="#fff7df" font-size="11" font-family="Arial">${m.id === 'avraam' ? 'АВРААМ · W13' : 'ЛИСТ ' + fmt(maps.indexOf(m) + 1)}</text></svg>`;
  }
  let observer;
  function mount() {
    observer?.disconnect();
    const target = guide.querySelector('.xPlate');
    if (!target) return;
    let last = '';
    const paint = () => {
      const { clientWidth: w, clientHeight: h } = target;
      if (!w || !h || last === w + ':' + h) return;
      last = w + ':' + h;
      target.innerHTML = engraving(now(), w, h, theme === 'dark');
    };
    observer = new ResizeObserver(paint);
    observer.observe(target);
    paint();
  }
  function yearSlider(t) {
    return `<div class="xRange"><output>${t.year} <small>от Адама</small></output><input data-x="year" type="range" min="0" max="4000" value="${t.year}" aria-label="Год от Адама"><div>${[0, 1056, 2008, 2168, 2920, 4000].map((y) => nav('year', y, y, y === t.year)).join('')}</div></div>`;
  }
  function yearContext(t, list) {
    const active = lives(t.year);
    return `<p>${active.length ? 'На шкале — ' + active.map(short).join(', ') + '.' : 'В книге нет датированных имён для этого года.'} ${list.length ? 'Отмечены места их рассказов.' : 'У этих имён нет привязки на листе.'} Где человек находился в этот год, по шкале определить нельзя.</p>`;
  }
  const yearsWord = (n) =>
    n % 10 === 1 && n % 100 !== 11
      ? 'год'
      : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)
        ? 'года'
        : 'лет';
  function atYear(id, y) {
    const row = dated(id);
    if (!row) return 'даты не указаны';
    const [, a, b] = row;
    if (b == null) return y === a ? 'начало отсчёта' : 'известна одна дата';
    if (y < a) return 'до рождения · ' + (a - y) + ' ' + yearsWord(a - y);
    if (y > b) return 'за пределами жизни';
    return y === a ? 'год рождения' : y - a + ' ' + yearsWord(y - a);
  }
  function lifePlate(t) {
    const ab = [t.person, t.pair],
      rows = ab.map(dated);
    const complete = rows.every((r) => r?.[2] != null);
    if (!complete) {
      const absent = ab.filter((id) => !dated(id));
      const note = absent.length
        ? absent.map(short).join(' и ') + ' · даты не указаны на шкале проекта.'
        : '';
      const point = ab
        .filter((id) => dated(id)?.[2] === null)
        .map((id) => short(id) + ' · известна только начальная отметка.')
        .join(' ');
      return '<p class="xFine">' + note + ' ' + point + ' Можно сравнить семейные связи.</p>';
    }
    const first = Math.min(...rows.map((r) => r[1])),
      last = Math.max(...rows.map((r) => r[2]));
    const lo = Math.max(...rows.map((r) => r[1])),
      hi = Math.min(...rows.map((r) => r[2]));
    const duration = Math.abs(hi - lo);
    const unit = (y) => (100 * (y - first)) / (last - first);
    const windowStart = unit(Math.min(lo, hi)),
      width = unit(Math.max(lo, hi)) - windowStart;
    const headline =
      hi === lo
        ? 'Один пограничный год'
        : (hi > lo ? 'В одно время · ' : 'Разрыв · ') + duration + ' ' + yearsWord(duration);
    const ticks = Array.from({ length: 21 }, (_, i) => '<i style="left:' + i * 5 + '%"></i>').join('');
    const age = (id, i) =>
      `<div class="lifeRow"><div><b>${short(id)}</b><span data-age="${id}">${atYear(id, t.year)}</span></div><div class="lifeTrack"><i style="left:${unit(rows[i][1])}%;right:${100 - unit(rows[i][2])}%"></i></div></div>`;

    return `
    <div class="lifeFact"><strong>${headline}</strong><span>${Math.min(lo, hi)}–${Math.max(lo, hi)} AM</span></div>
    <div class="lifeScale" style="--cursor:${unit(t.year)}%">
      <div class="lifeBand ${hi < lo ? 'lifeGap' : ''}" style="left:${windowStart}%;width:${width}%" aria-hidden="true"></div>
      ${ab.map(age).join('')}
      <div class="lifeTicks" aria-hidden="true">${ticks}</div>
      <div class="lifeDates"><span>${first}</span><b>Год от Адама</b><span>${last}</span></div>
      <div class="lifeNeedle" aria-hidden="true" ${t.year < first || t.year > last ? 'hidden' : ''}></div>
      <input type="range" min="${first}" max="${last}" value="${clamp(t.year, first, last)}" data-x="probe" aria-label="Год для сравнения возрастов" aria-valuetext="${t.year} год от Адама${t.year < first || t.year > last ? ', вне шкалы пары' : ''}">
    </div>
    <div class="lifeYear"><span>${t.year < first || t.year > last ? 'Вне шкалы пары' : 'Выбран год'}</span><output>${t.year}</output>${nav('year', lo, hi >= lo ? 'К началу периода' : 'К поздней дате рождения')}</div>
    <p class="xFine">По шкале проекта (AM). ${ab.includes('enoch') ? 'Для Еноха отмечен год взятия. ' : ''}${hi >= lo ? 'Совпадение лет само по себе не свидетельствует о встрече.' : 'Периоды жизни не пересекаются.'}</p>`;
  }
  function familyBalance(t) {
    const ids = [t.person, t.pair];
    const sides = ids.map((id) => {
      const all = index.get(id).filter((r) => !conflict(r.e));
      return [
        all.filter((r) => r.e.kind !== 'spouse' && r.e.to === id),
        all.filter((r) => r.e.kind === 'spouse'),
        all.filter((r) => r.e.kind !== 'spouse' && r.e.from === id),
      ];
    });
    const maximum = Math.max(1, ...sides.flat().map((g) => g.length));
    const arm = (group) =>
      `<span class="arm"><b>${group.length}</b><span>${group.map(({ e }) => '<i class="' + (interpretation(e) ? 'interpreted' : verified(e) ? 'checked' : 'waiting') + '" style="width:' + 100 / maximum + '%"></i>').join('')}</span></span>`;
    const labels = ['Выше', 'Супруги', 'Ниже'];
    const rows = labels
      .map(
        (role, i) =>
          `<div class="familyLine">${arm(sides[0][i])}<span>${role}</span>${arm(sides[1][i])}</div>`,
      )
      .join('');
    const total = sides.map((groups) => groups.flat().length);
    const listed = sides
      .map(
        (groups, i) =>
          '<div>' +
          groups
            .flat()
            .map(
              ({ id, e }) =>
                '<button data-enter="' +
                id +
                '"><small>' +
                label(e, id) +
                ' · ' +
                status(e) +
                '</small>' +
                short(id) +
                '</button>',
            )
            .join('') +
          '</div>',
      )
      .join('');
    return `<section class="familyBalance"><h2>Семьи в записях</h2><p class="xFine">Только ближайшие связи на схеме. Выше — к предкам, ниже — к потомкам. В перечнях возможны пропуски поколений.</p>
      <div class="familyHeads">${ids.map((id, i) => '<span>' + short(id) + (short(ids[0]) === short(ids[1]) ? ' (' + (homonymHint(id) || book[id].first) + ')' : '') + ' · ' + total[i] + '</span>').join('')}</div>
      ${rows}<p class="xFine">Одно деление соответствует одной связи. Сплошная заливка — сверено, штриховка — на сверке, точки — толкование.</p>
      <details><summary>Имена и статусы связей</summary><div class="balanceDetails">${listed}</div></details></section>`;
  }
  // Only infer a family term when both steps themselves describe parenthood.
  // An entry in a list may span generations. Keep the actual route in that case.
  function pairReading(a, b) {
    const steps = readingRoute(a, b);
    if (!steps?.length) return '<div class="pairRoles">В этой схеме путь между именами не найден.</div>';
    const roles = (x, y, note) =>
      '<div class="pairRoles">' +
      short(a) +
      ' · ' +
      x +
      ' — ' +
      short(b) +
      ' · ' +
      y +
      ' <small>' +
      note +
      '</small></div>';
    const first = steps[0].e;
    if (steps.length === 1)
      return roles(label(first, a).toLowerCase(), label(first, b).toLowerCase(), status(first));
    const pending = steps.filter((s) => !verified(s.e)).length;
    const note = [
      steps.some((s) => interpretation(s.e)) ? 'Есть толкование' : '',
      pending ? 'На сверке · ' + pending : 'Все связи сверены',
    ].filter(Boolean).join(' · ');
    if (crossedReadings(steps))
      return '<div class="pairRoles">Два чтения родословия<br><small>' + variantText + ' ' + note + '</small></div>';
    if (
      steps.length === 2 &&
      steps.every(({ e }) => e.kind === 'parent' && ['Отец', 'Мать'].includes(label(e, e.from)))
    ) {
      const middle = steps[0].id,
        second = steps[1].e;
      const kin = (id, m, f) => (book[id].gender === 'f' ? f : m);
      const elder = (id) => kin(id, 'дед', 'бабушка'),
        younger = (id) => kin(id, 'внук', 'внучка');
      if (first.from === a && second.to === b) return roles(elder(a), younger(b), note);
      if (first.to === a && second.from === b) return roles(younger(a), elder(b), note);
      if (first.from === middle && second.from === middle) {
        const shared = kinshipOptions(a, b)
          .filter(({ steps: s }) => s.every(({ e }) => e.kind === 'parent' &&
            e.from === s[0].id && ['Отец', 'Мать'].includes(label(e, e.from))))
          .map(({ steps: s }) => short(s[0].id) + (s.every(({ e }) => verified(e)) ? ' — сверено' : ' — на сверке'));
        return roles(kin(a, 'брат', 'сестра'), kin(b, 'брат', 'сестра'), shared.join(' · ') || note);
      }
    }
    const names = [a, ...steps.map((x) => x.id)];
    const path =
      names.length <= 5 ? names.map(short) : [short(a), short(names[1]), '…', short(names.at(-2)), short(b)];
    return '<div class="pairRoles">' + path.join(' → ') + ' <small>' + note + '</small></div>';
  }
  function years() {
    const t = now(),
      pair = [t.person, t.pair],
      active = lives(t.year);
    const options = (key, caption) =>
      '<div class="xSelect"><span>' +
      caption +
      '</span><button aria-haspopup="dialog" class="namePick" data-x="pick" data-val="' +
      key +
      '" aria-label="' +
      caption +
      ' · ' +
      title(t[key]) +
      '. Выбрать имя">' +
      short(t[key]) +
      icon('search', 15) +
      '</button></div>';
    const direct = pairReading(...pair);
    const left = `<div class="eraHead"><h2>Современники</h2><span>${dates.length} из ${people.length} имён на шкале</span></div>
      ${yearSlider(t)}
      <div class="eraNames" aria-label="Имена на шкале">${activeNames(t.year)}</div>
      <div class="xLifes" style="--at:${t.year / 40}%">${dates.map(([id, a, b]) => `<button data-x="pair" data-val="${id}" aria-pressed="${pair.includes(id)}" class="${pair.includes(id) ? 'xChosen' : ''} ${active.includes(id) ? 'xAlive' : ''}"><span>${short(id)}</span><i aria-hidden="true"><em style="left:${a / 40}%;width:${b == null ? 0 : (b - a) / 40}%"></em></i><small>${a}${b != null ? '–' + b : ''}</small></button>`).join('')}</div>
      <p class="xFine">Шкала проекта по масоретскому тексту. Границы включены. Для Еноха отмечен год взятия. Для Христа указана только начальная отметка. Без шкалы — ${people.length - dates.length}.</p>`;
    const pick = (key, caption) => {
      const id = t[key],
        r = dated(id);
      const interval = r
        ? r[1] + (r[2] === null ? ' · начало' : '–' + r[2])
        : H(homonymHint(id) || book[id].first || 'даты не указаны');
      return (
        '<div><button data-enter="' +
        id +
        '" aria-label="Открыть · ' +
        title(id) +
        '">' +
        portrait(id, 54) +
        '</button>' +
        options(key, caption) +
        '<small>' +
        interval +
        '</small><b class="paperName">' +
        title(id) +
        ' · ' +
        interval +
        '</b></div>'
      );
    };
    const right = `<div class="xDuet">${pick('person', 'Первое имя')}${pick('pair', 'Второе имя')}</div>
      ${lifePlate(t)}${direct}
      ${pathBtn(t.person, t.pair)}
      ${familyBalance(t)}`;
    return (
      '<div class="timeSpread xSpread"><section class="xNotes" aria-label="Сравнить два имени">' +
      right +
      '</section><section class="xLeaf x-time">' +
      left +
      '</section></div>'
    );
  }
  function activeNames(y) {
    const active = lives(y);
    const places = [...new Set(links.filter((l) => active.includes(l.person)).map((l) => l.map))];
    return `<div class="xLinks">${active.map((id) => nav('pair', id, short(id))).join('') || 'Датированных имён нет'}</div><div class="eraActions">${nav('coeval', '', 'В 3D ' + icon('cube', 16), null, 'xInk')}${places.map((id) => nav('inYear', id, mapOf(id).title + ' · на карте ' + icon('right', 15), null, 'xInk')).join('')}</div><small>${places.length ? 'Показаны места рассказов за всю жизнь. ' : ''}${active.length ? 'Нажмите имя для сравнения.' : 'Измените год на шкале.'}</small>`;
  }

  function familiesPage() {
    const id = now().person,
      lines = maternal
        .filter((e) => e.from === id)
        .sort((a, b) => {
          const order = [
            ...sons,
            'cain',
            'abel',
            'seth',
            'esau',
            'jacob',
            'miriam',
            'aaron',
            'moses',
            'nathan_prince',
            'solomon',
          ];
          return order.indexOf(a.to) - order.indexOf(b.to);
        });
    const matrix = women.map((p) => ({ p, records: maternal.filter((e) => e.from === p.id) }));
    const max = Math.max(...matrix.map((x) => x.records.length), 1);
    const motherBars = matrix
      .map(({ p, records }) =>
        nav(
          'person',
          p.id,
          '<span>' +
            short(p.id) +
            '</span><b>' +
            records.length +
            '</b><i aria-hidden="true">' +
            records
              .map(
                (e) =>
                  '<em style="width:' +
                  100 / max +
                  '%" class="' +
                  (verified(e) ? 'read' : 'pendingLine') +
                  '"></em>',
              )
              .join('') +
            '</i>',
          id === p.id,
        ),
      )
      .join('');
    const left = `<div class="xLadies">${nav('women', '', 'Все женщины в 3D ' + icon('cube', 16), null, 'xInk')}</div><div class="motherTitle">Связи с детьми <span>Всего · ${maternal.length}</span></div><div class="xMatrons">${motherBars}</div><div class="dataKey"><span>Сверено</span>${maternal.some((e) => !verified(e)) ? '<span>На сверке</span>' : ''}</div>
 <div class="xKin"><div class="xSeal">${portrait(id, 82)}<h2>${short(id)}</h2></div>
 <div class="xChildren">${lines.map((e) => `<button data-x="compare" data-val="${e.to}" class="${verified(e) ? '' : 'xPending'}">${short(e.to)}<small>${status(e)}</small></button>`).join('') || '<p>Связи с детьми в этом срезе отсутствуют.</p>'}</div></div>
 <p class="xFine">Сплошная линия означает проверенную связь, пунктир — ожидающую сверки. Женщин в книге — ${women.length}, материнских связей — ${maternal.length}. У ${children.filter((k) => !maternal.some((e) => e.to === k)).length} из ${children.length} детей указан родитель, но в схеме нет материнской связи.</p>`;
    const linksAt = [id, ...lines.map((e) => e.to)].filter((k) => loc(k).length);
    const right = `${tag('Первое упоминание')}<h2>${short(id)}</h2>${verse(sources.anchors[id])}${across(id)}
 ${
   linksAt.length
     ? `<div class="xRule">${tag('Места семьи')}<div class="xLinks">${linksAt.map((k) => nav('house', k, short(k) + ' ↗')).join('')}</div><p class="xFine">Без привязки — ${
         [id, ...lines.map((e) => e.to)]
           .filter((k) => !loc(k).length)
           .map(short)
           .join(', ') || 'никого'
       }.</p></div>`
     : '<p>В этом указателе места семьи пока не размечены.</p>'
 }
 <div class="xRule">${tag('В доме Иакова')}<p>Валла и Зелфа названы в Быт 35. Их сыновья входят в древо, сами матери доступны в отдельной главе по тексту Писания.</p><button class="xInk" data-guide="sons" data-from="${id}">Четыре ветви в 3D ${icon('cube', 17)}</button></div>`;
    return spread(left, right);
  }
  function peoples() {
    const t = now(),
      n = entry(t.node);
    const selected = nations.filter((r) => t.filter === 'all' || shelf(r.id) === t.filter);
    const chain = [];
    let v = n;
    while (v) {
      chain.unshift(v);
      v = entry(v.parent);
    }
    const roots = nations.filter((r) => !r.parent);
    const extent = Math.max(...roots.map((r) => nations.filter((n) => n.root === r.id).length));
    const bars = roots
      .map((r) => {
        const rows = selected.filter((n) => n.root === r.id);
        const pieces = Object.keys(groups)
          .map((k) => {
            const count = rows.filter((n) => shelf(n.id) === k).length;
            return count
              ? '<i class="' +
                  k +
                  '" style="width:' +
                  (100 * count) / extent +
                  '%" aria-label="' +
                  groups[k] +
                  ' · ' +
                  count +
                  '">' +
                  (count >= 2 ? count : '') +
                  '</i>'
              : '';
          })
          .join('');
        return (
          '<button data-x="root" data-val="' +
          r.id +
          '" ' +
          (rows.length ? '' : 'disabled') +
          '><span>' +
          H(r.ru) +
          '</span><span class="rootPlot">' +
          pieces +
          '</span><b>' +
          rows.length +
          '</b>' +
          icon('right', 14) +
          '</button>'
        );
      })
      .join('');
    const left = `<div class="xFilter">${Object.entries({ all: 'Все', ...groups })
      .map(([k, label]) =>
        nav(
          'filter',
          k,
          label + ' · ' + (k === 'all' ? nations.length : nations.filter((y) => shelf(y.id) === k).length),
          k === t.filter,
        ),
      )
      .join('')}</div>
 <div class="nationPlot" aria-label="Число записей по ветвям">${bars}</div>
 ${readingPanels.link('twins', n.id)}
 <div class="xNations">${nations
   .filter((r) => !r.parent)
   .map(
     (r) => `<section data-root="${r.id}"><div><h2>${H(r.ru)}</h2><small>${H(r.region)}</small></div>
 ${selected
   .filter((x) => x.root === r.id)
   .map(
     (x) =>
       `<button data-x="node" data-val="${x.id}" aria-pressed="${x.id === t.node}" class="x${shelf(x.id)}" style="--level:${!x.parent ? 0 : x.parent === r.id ? 1 : 2}"><i></i>${H(x.ru)}</button>`,
   )
   .join('')}</section>`,
   )
   .join('')}</div>`;
    const level = { certain: 'Уверенно', probable: 'Вероятно', obscure: 'Неясно', disputed: 'Спорно' };
    const right = `${tag(groups[shelf(n.id)])}<h2>${H(n.ru)}</h2><div class="xLinks">${chain.map((x) => nav('relative', x.id, H(x.ru))).join(' › ')}</div>
 ${verse(n.ref)}
 <div class="xRule">${tag('Отождествление · ' + (level[n.confidence] || 'область'))}<p>${H(n.ident || n.region || '')}</p><p class="xFine">${H(n.identNote || '')}</p></div>
 ${shelf(n.id) === 'inside' ? across(n.id) : shelf(n.id) === 'outside' ? nav('threshold', n.id, 'Показать границу', null, 'xInk') : ''}
 <p class="xFine">В Быт 10 рядом с именами людей приведены группы и названия народов. Оценки относятся к отождествлению в указателе проекта. Границы расселения условны.</p>`;
    return spread(left, right);
  }
  const boundaryGroup = (n) =>
    entry(n.id)
      ? 'Бытие 10'
      : n.field === 'spouse'
        ? 'Супруги'
        : n.via.some((id) => ['kohath', 'aaron', 'moses'].includes(id))
          ? 'Дом Левия'
          : 'Родные';
  function outside() {
    const t = now(),
      n = by(boundary, t.node);
    const group = boundaryGroup(n);
    const rows = boundary.filter((r) => boundaryGroup(r) === group);
    const left = `<div class="xFilter">${unique(boundary.map(boundaryGroup))
      .map((g) =>
        nav(
          'node',
          boundary.find((z) => boundaryGroup(z) === g).id,
          g + ' · ' + boundary.filter((x) => boundaryGroup(x) === g).length,
          g === group,
        ),
      )
      .join('')}</div>
 <div class="xThreshold"><div>${n.via.map((id) => `<button data-enter="${id}">${portrait(id, 62)}<strong>${short(id)}</strong></button>`).join('')}</div><svg aria-hidden="true" viewBox="0 0 100 180" preserveAspectRatio="none"><path d="M56 0V180" stroke="var(--line)"/>${n.via.map((id, i) => `<path d="M0 ${n.via.length === 1 ? 90 : i ? 137 : 43} C45 ${n.via.length === 1 ? 90 : i ? 137 : 43} 30 90 100 90" fill="none" stroke="var(--green)" stroke-width="2" stroke-dasharray="4 3"/>`).join('')}<circle cx="98" cy="90" r="4" fill="var(--green)"/></svg>
 <div><small>За порогом</small><h2>${H(n.name)}</h2></div></div>
 <div class="xBoundary">${rows.map((x) => nav('node', x.id, H(x.name), x.id === n.id)).join('')}</div>`;
    const right = `${tag('Граница среза')}<h2>${boundary.length} записей</h2><p>Число ссылок из книги — ${boundary.reduce((c, r) => c + r.via.length, 0)}. У Зары две линии, от Иуды и от Фамари. Нажмите на имя в книге, чтобы продолжить чтение.</p>
 ${nav('node', 'zerah', 'Показать обе линии', null, 'xInk')}
 <div class="xRule">${tag(n.field === 'spouse' ? 'Поле «супруги»' : 'Поле «дети»')}<h3>${H(n.name)}</h3>
 ${n.id === 'zerah' ? verse('MAT.1.3') : entry(n.id) ? verse(entry(n.id).ref) : ''}
 ${entry(n.id) ? nav('nations', n.id, 'К таблице Бытия 10', null, 'xInk') : ''}
 <div class="xLinks">${n.via.map(enterBtn).join('')}</div><p class="xFine">Пунктир ведёт к внешней записи. Это могут быть целые группы, варианты имени или служебные записи. Эти ссылки не входят в число проверенных родственных связей.</p></div>`;
    return spread(left, right);
  }
  function exportSVG(t) {
    const m = mapOf(t.map),
      p = by(m.places, t.place),
      s = m.stages[t.stage - 1];
    const text = [s?.[0], p?.name].filter(Boolean).join('  ·  ') || 'Все этапы';
    const chart = engraving(t, 1160, 634).replace('<svg ', '<svg x="20" y="106" ');
    const refs = unique(
      activeLinks(t)
        .filter((l) => !p || l.place === p.id)
        .map((l) => sources.passages[l.ref][0]),
    )
      .slice(0, 5)
      .join('   ·   ');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="880" viewBox="0 0 1200 880"><rect width="100%" height="100%" fill="#fff7e6"/><g fill="#292418" font-family="Georgia,serif">
 <text x="30" y="46" font-size="33">Книга родов  /  ${H(m.title)}${t.year != null ? '   ·   ' + t.year + ' AM' : t.person ? '   ·   ' + short(t.person) + (t.family ? ' и семья' : '') : ''}</text>
 <text x="30" y="85" font-size="22">${H(text.slice(0, 91))}</text>${chart}
 <text x="28" y="773" font-size="19">${H((refs || p?.ref || s?.[1] || m.stages.map((s) => s[1]).join(' · ')).slice(0, 106))}</text>
 <text x="28" y="805" font-size="17">Ромб — спорно · Квадрат — на сверке · Пунктирный круг — кандидат · Линия — порядок чтения.</text>
 <text x="28" y="833" font-size="15">Места связаны с рассказами. Из них нельзя заключить, где находился человек в данном году.</text>
 <text x="28" y="860" font-family="monospace" font-size="15">${m.id === 'avraam' ? 'W13 · ' : ''}SHA-256 ${m.sha}</text></g></svg>`;
  }
  function handout() {
    const t = now();
    if (t.d === 'geo') {
      const m = mapOf(t.map);
      return `<div class="xPage">${exportSVG(t)}<ol>${m.stages.map((s) => `<li>${H(s[0])} · ${H(s[1] || '')}</li>`).join('')}</ol></div>`;
    }
    const source = guide.querySelector('.xNotes').cloneNode(true);
    source
      .querySelectorAll('button:not(.xDuet button),.xLinks,.xPair,.xBar,input,details,.xSelect,.xDuet small')
      .forEach((b) => b.remove());
    if (['time', 'mothers', 'nations'].includes(t.d)) {
      let chart = '';
      if (t.d === 'time') {
        const family = source.querySelector('.familyBalance');
        chart = source.innerHTML.replace(family.outerHTML, '');
        source.replaceChildren(family);
        const names = [t.person, t.pair].map((id) => {
          const records = index.get(id).filter((x) => !conflict(x.e));
          const refs = unique(records.filter((x) => verified(x.e)).flatMap((x) => x.e.evidence.refs)).slice(
            0,
            4,
          );
          return (
            '<p><b>' +
            short(id) +
            '</b> · ' +
            records
              .map((x) => short(x.id) + (interpretation(x.e) ? ' (толк.)' : verified(x.e) ? '' : '*'))
              .join(', ') +
            (refs.length ? '<br><small>' + refs.map(H).join(' · ') + '</small>' : '') +
            '</p>'
          );
        });
        source.insertAdjacentHTML(
          'beforeend',
          names.join('') +
            '<small>* Связь на сверке. Ссылки приведены выборочно для сверенных связей.</small>',
        );
      } else {
        const selectors =
          t.d === 'mothers' ? '.motherTitle,.xMatrons,.dataKey,.xChildren' : '.xFilter,.nationPlot';
        chart = Array.from(guide.querySelectorAll(selectors), (el) =>
          el.matches('.xChildren')
            ? '<p><b>' + short(t.person) + ' · дети в схеме</b></p>' + el.outerHTML
            : el.outerHTML,
        ).join('');
      }
      return (
        '<div class="xPrint diagramPrint"><div class="printBand"><span>Книга родов</span><span>' +
        people.length +
        ' имён · ' +
        edges.length +
        ' связей</span></div><h1>' +
        captions[t.d] +
        '</h1><div class="diagramColumns"><div class="x-' +
        t.d +
        '">' +
        chart +
        '</div><div>' +
        source.innerHTML +
        '</div></div><small>' +
        H('?' + url(t)) +
        '</small></div>'
      );
    }
    return `<div class="xPrint"><h1>${captions[t.d]}</h1>${source.innerHTML}<small>Книга родов · ${H('?' + url(t))}</small></div>`;
  }
  async function download(kind) {
    const svg = exportSVG(now());
    let blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    if (kind === 'png') {
      const img = new Image(),
        src = URL.createObjectURL(blob);
      try {
        img.src = src;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 2400;
        canvas.height = 1760;
        canvas.getContext('2d').drawImage(img, 0, 0, 2400, 1760);
        blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      } finally {
        URL.revokeObjectURL(src);
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'GB-' + now().map + '-' + (now().place || 'overview') + '.' + kind;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function share() {
    const local = location.protocol === 'file:';
    const text = local ? '?' + url(now()) : location.href;
    const live = guide.querySelector('#xLive');
    try {
      await navigator.clipboard.writeText(text);
      live.textContent = local
        ? 'Параметры скопированы. Добавьте их после имени HTML-файла.'
        : 'Ссылка скопирована.';
    } catch {
      live.innerHTML = '<label>Адрес вида <input readonly value="' + H(text) + '"></label>';
      live.querySelector('input').select();
    }
  }
  function change(key, value, el) {
    const t = now();
    let next = { ...t },
      top = false;
    const jump = (d, props = {}) => {
      next = { d, ...props };
      top = true;
    };
    switch (key) {
      case 'pick':
        return search(false, true, null, {
          heading: value === 'person' ? 'Первое имя' : 'Второе имя',
          choose: (id) => {
            dialog.close();
            if (id === t[value]) return;
            change(value, id, el);
          },
        });
      case 'routes':
        return pathway(t.person, t.pair);
      case 'share':
        return share();
      case 'paper':
        return window.print();
      case 'export':
        return download(value).catch(() => {
          guide.querySelector('#xLive').textContent = 'Не удалось сохранить рисунок. Доступна печать листа.';
        });
      case 'path':
      case 'path2':
        return enter(null, key === 'path' ? '3d' : '2d', {
          atlasPath: value.split(','),
          pathVia: selectedRoute(...value.split(','))?.key || '',
          atlas: key === 'path2',
        });
      case 'tab':
        if (value === t.d) return;
        jump(value);
        break;
      case 'geo':
      case 'house':
        jump('geo', { person: value, family: key === 'house' ? 1 : 0 });
        break;
      case 'mothers':
      case 'time':
        jump(key, { person: value });
        break;
      case 'nations':
      case 'threshold':
        jump(key, { node: value });
        break;
      case 'compare':
        jump('time', { person: t.person, pair: value });
        break;
      case 'filter':
        next.filter = value;
        break;
      case 'root': {
        const block = guide.querySelector('[data-root="' + value + '"]');
        block.querySelector('button')?.focus(focusOptions);
        block.scrollIntoView({ block: 'start' });
        return;
      }
      case 'relative':
        next.filter = 'all';
        next.node = value;
        break;
      case 'node':
        next.node = value;
        break;
      case 'local':
        next.person = value;
        break;
      case 'family':
        next.family = t.family ? 0 : 1;
        break;
      case 'yearmap':
        if (t.year != null) delete next.year;
        else next.year = dated(t.person)?.[1] ?? 2108;
        break;
      case 'women':
        return enter(null, '3d', { cam: { ...originalCam(), women: true } });
      case 'coeval':
        return enter(null, '3d', { cam: { ...originalCam(), am: t.year } });
      case 'inYear':
        jump('geo', { map: value, year: t.year, stage: 0 });
        break;
      case 'map':
        jump('geo', { map: value, stage: 0 });
        break;
      case 'stage':
        next.stage = +value;
        delete next.place;
        break;
      case 'place':
        next.place = value;
        break;
      case 'person':
      case 'pair':
        if (t.d === 'geo') {
          delete next.place;
          delete next.stage;
        }
        if (t.d === 'time') {
          if (t.person === value && key === 'pair') next.person = t.pair;
          if (t.pair === value && key === 'person') next.pair = t.person;
          delete next.year;
        }
        next[key] = value;
        break;
      case 'probe':
      case 'year':
        if (t.d === 'time') {
          t.year = +value;
          updateYear(t.year);
          writePlace();
          return;
        }
        next.year = +value;
        break;
      default:
        return;
    }
    if (top && next.d !== t.d && key !== 'tab') return begin('explore', true, null, next);
    const scroll = guide.scrollTop;
    const old = el?.tagName;
    page.ex = parse(url(next));
    page.scroll = top ? 0 : scroll;
    writePlace();
    displayGuide(top);
    if (top) return;
    if (el?.dataset.x === 'pick') {
      guide.querySelector('[data-x=pick][data-val="' + key + '"]')?.focus(focusOptions);
      return;
    }
    const b = [...guide.querySelectorAll('[data-x]')].find(
      (x) => x.dataset.x === key && x.tagName === old && (x.dataset.val === value || x.value === value),
    );
    if (b) b.focus(focusOptions);
    else guide.querySelector('h1').focus(focusOptions);
    if (
      (innerWidth <= 850 &&
        ['place', 'node', 'stage', 'relative', 'person'].includes(key) &&
        old !== 'SELECT') ||
      (key === 'pair' && old !== 'SELECT')
    ) {
      guide
        .querySelector(
          key === 'person' && t.d === 'mothers'
            ? '.xKin'
            : key === 'place' || key === 'stage'
              ? '.xPlate'
              : t.d === 'threshold'
                ? '.xThreshold'
                : '.xNotes',
        )
        ?.scrollIntoView({ block: 'start' });
    }
  }
  function updateYear(y) {
    const plate = guide.querySelector('.lifeScale');
    if (plate) {
      const input = plate.querySelector('input'),
        first = +input.min,
        last = +input.max;
      input.value = clamp(y, first, last);
      const outside = y < first || y > last;
      guide.querySelector('.lifeYear span').textContent = outside ? 'Вне шкалы пары' : 'Выбран год';
      input.setAttribute('aria-valuetext', y + ' год от Адама' + (outside ? ', вне шкалы пары' : ''));
      plate.querySelector('.lifeNeedle').hidden = y < first || y > last;
      plate.style.setProperty('--cursor', (100 * (y - first)) / (last - first) + '%');
      plate.querySelectorAll('[data-age]').forEach((el) => {
        el.textContent = atYear(el.dataset.age, y);
      });
      guide.querySelector('.lifeYear output').textContent = y;
    }
    const global = guide.querySelector('.xRange');
    global.querySelector('output').innerHTML = y + ' <small>от Адама</small>';
    global.querySelector('input').value = y;
    global
      .querySelectorAll('button')
      .forEach((el) => el.setAttribute('aria-pressed', String(+el.dataset.val === y)));
    const chart = guide.querySelector('.xLifes'),
      active = lives(y);
    chart.style.setProperty('--at', y / 40 + '%');
    chart
      .querySelectorAll('button')
      .forEach((b) => b.classList.toggle('xAlive', active.includes(b.dataset.val)));
    const names = guide.querySelector('.eraNames');
    if (names.dataset.active !== active.join(',')) {
      names.innerHTML = activeNames(y);
      names.dataset.active = active.join(',');
    }
  }
  function connect() {
    guide.addEventListener('change', (e) => {
      if (e.target.matches('select[data-x],input[data-x]'))
        change(e.target.dataset.x, e.target.value, e.target);
    });
    guide.addEventListener('input', (e) => {
      if (e.target.matches('input[data-x]') && now()?.d === 'time') return updateYear(+e.target.value);
      if (!e.target.matches('input[data-x="year"]')) return;
      const y = +e.target.value;
      guide.querySelector('output').innerHTML = y + ' <small>от Адама</small>';
      const chart = guide.querySelector('.xLifes');
      chart?.style.setProperty('--at', y / 40 + '%');
      const current = lives(y);
      chart
        ?.querySelectorAll('button')
        .forEach((b) => b.classList.toggle('xAlive', current.includes(b.dataset.val)));
      const plate = guide.querySelector('.xPlate');
      if (plate)
        plate.innerHTML = engraving(
          { ...now(), year: y },
          plate.clientWidth,
          plate.clientHeight,
          theme === 'dark',
        );
    });
    guide.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-place]');
      if (btn) change('place', btn.dataset.place, btn);
    });
  }
  return {
    parse,
    url,
    render,
    mount,
    change,
    handout,
    connect,
    loc,
    lives,
    disconnect: () => observer?.disconnect(),
  };
})();
