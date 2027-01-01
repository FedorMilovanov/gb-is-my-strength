// Distances decrease on every link, so a walk cannot loop through a spouse.
// Canonical endpoint order preserves the old default and keeps a fork stable on reversal.
function kinshipOptions(start, end) {
  const flipped = start > end;
  const [a, b] = flipped ? [end, start] : [start, end];
  if (!index.has(a) || !index.has(b) || a === b) return [];
  const distance = new Map([[b, 0]]);
  for (const [id, d] of distance) {
    if (d >= distance.get(a)) break;
    for (const s of index.get(id)) {
      if (!conflict(s.e) && !distance.has(s.id)) distance.set(s.id, d + 1);
    }
  }
  if (!distance.has(a)) return [];
  const routes = [],
    trail = [];
  function walk(x) {
    if (x === b) {
      routes.push(trail.slice());
      return;
    }
    for (const s of index.get(x)) {
      if (conflict(s.e) || distance.get(s.id) !== distance.get(x) - 1) continue;
      trail.push(s);
      walk(s.id);
      trail.pop();
    }
  }
  walk(a);
  // Retain only enough intermediate people to distinguish the alternatives.
  // Some shortest paths diverge for dozens of entries in the Gospel lists.
  const positions = [];
  function key(path) {
    return positions.map((k) => path[k].id).join(',');
  }
  let keys = new Set(['']);
  for (let i = 0; i < routes[0].length - 1 && keys.size < routes.length; i++) {
    const next = new Set(routes.map((p) => key(p) + ',' + p[i].id));
    if (next.size > keys.size) {
      positions.push(i);
      keys = next;
    }
  }
  return routes.map((path, i) => {
    const via = positions.map((k) => path[k].id);
    const steps = flipped ? path.map(({ e }, j) => ({ e, id: j ? path[j - 1].id : a })).reverse() : path;
    return { steps, via: flipped ? via.reverse() : via, key: i ? key(path) : '' };
  });
}
// A missing choice starts a new reading. An explicit empty key still means
// the historical first route, including in an old link without a via parameter.
function chooseRoute(paths, key) {
  if (key === undefined && paths.length > 1 && paths.every(({ steps }) =>
      steps.length === 2 && steps[0].e.from === steps[1].e.from &&
      steps.every(({ e }) => e.kind === 'parent' && ['Отец', 'Мать'].includes(label(e, e.from))))) {
    const checked = paths.find(({ steps }) => steps.every(({ e }) => verified(e)));
    if (checked) return checked;
  }
  return paths.find((p) => p.key === key) || paths[0];
}
function selectedRoute(a, b, key) {
  return chooseRoute(kinshipOptions(a, b), key);
}
function routeTotal(n) {
  return n + ' ' + (n === 1 ? 'путь' : n < 5 ? 'пути' : 'путей');
}
function routeEndpoint(id) {
  return `<span><b>${short(id)}</b><small>${escapeHTML(homonymHint(id) || book[id].first)}</small></span>`;
}
function routeDiagram(a, b, options, choice) {
  if (options.length === 1) return '';
  const count = options.length;
  const branches = options
    .map(({ steps, via, key }, i) => {
      const selected = key === choice.key;
      const unreviewed = steps.filter((s) => !verified(s.e)).length;
      const note = [
        unreviewed ? 'На сверке · ' + unreviewed : 'Сверено',
        steps.some((s) => interpretation(s.e)) ? 'Есть толкование' : '',
        steps.some((s) => s.e.kind === 'spouse') ? 'Через брак' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const middle = via.map(short).join(' · ');
      const t = ((i + 0.5) * 100) / count;
      return `<button type="button" class="forkChoice" data-via="${key}" aria-pressed="${selected}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M1 50 C7 50 6 ${t} 15 ${t} M85 ${t} C94 ${t} 93 50 99 50" vector-effect="non-scaling-stroke"/></svg>
      <span><b>${middle}</b><small>${note}</small></span>
    </button>`;
    })
    .join('');
  return `<div class="forkTitle"><span>Через кого пройти?</span><small>${routeTotal(count)}</small></div>
  <div class="forkPlot" role="group" aria-label="Равные по длине пути">${branches}</div>`;
}
function pathway(a, b, key, focusFork = false, at = 0) {
  const options = kinshipOptions(a, b);
  const choice = chooseRoute(options, key);
  if (!choice) return modalOpen('Разрыв в данных', '<p>В этом срезе нет пути между именами.</p>', 'journey');
  const path = choice.steps;
  const n = path.length;
  const position = clamp(at || 0, 0, n - 1);
  if (n >= 4) return trailReading(a, b, options, choice, position, focusFork);
  const summary = describeKinship(a, b, path);
  const list = [personButton(a)];
  for (const { e, id } of path) {
    list.push(
      `<div class="step ${!verified(e) ? 'dashed' : ''}"><b>${label(e, id)}</b> · ${evidence(e)}${proof(e)}</div>`,
      personButton(id),
    );
  }
  const route = a + ',' + b;
  const offset = focusFork ? dialog.scrollTop : 0;
  modalOpen(
    'Путь родства',
    `<div class="forkReading"><div class="forkMap">
    <div class="forkEnds">${routeEndpoint(a)}<button data-from="${b}" data-to="${a}" data-choice="${choice.key}" data-at-step="${n - 1 - position}" aria-label="Поменять направление" title="Поменять направление">⇄</button>${routeEndpoint(b)}</div>
    ${routeDiagram(a, b, options, choice)}
    <div class="forkSummary" role="status"><span>Переходов · ${n}</span><span>Сверено · ${path.filter((s) => verified(s.e)).length} из ${n}</span></div>
    <div class="forkGo"><button data-atlas-path="${route}" data-choice="${choice.key}" data-at-step="${position}">${icon('branch', 16)} На схеме</button><button data-tree-path="${route}" data-choice="${choice.key}" data-at-step="${position}">${icon('cube', 16)} В 3D</button></div>
    <div class="forkCaption">${escapeHTML(summary)}</div>
    </div><div class="forkProof"><div class="forkTrail">${list.join('')}</div>
    <p>Пунктир отмечает связи на сверке. В библейском перечне между соседними именами возможны пропуски поколений.</p>
    <button class="action" data-change-end="${a}">Выбрать другое имя ${icon('right', 16)}</button></div></div>`,
    'journey',
  );
  weaveEntry(a, b, options, choice);
  const plot = dialog.querySelector('.forkPlot');
  if (plot)
    plot.addEventListener('click', (ev) => {
      const button = ev.target.closest('[data-via]');
      if (!button) return;
      ev.stopPropagation();
      pathway(a, b, button.dataset.via, true, position);
    });
  if (focusFork) {
    dialog.scrollTop = offset;
    const button = dialog.querySelector('[data-via][aria-pressed=true]');
    button?.focus(focusOptions);
    if (
      button &&
      button.getBoundingClientRect().top < dialog.querySelector('.capline').getBoundingClientRect().bottom
    )
      button.scrollIntoView({ block: 'center' });
  }
}

// A choice is independent only between two people shared by every route at
// the same depth. Retain the whole subpath inside each such interval.
function routeForks(start, options, chosen) {
  if (options.length < 2) return [];
  const spans = [];
  let left = 0;
  const path = chosen.steps;
  for (let right = 1; right <= path.length; right++) {
    if (!options.every((o) => o.steps[right - 1].id === path[right - 1].id)) continue;
    if (right > left + 1) {
      // Only offer paths that leave every other decision untouched.
      const choices = options.filter((o) =>
        o.steps.every((s, i) => (i >= left && i < right) || s.e === path[i].e),
      );
      spans.push({
        left,
        right,
        from: left ? path[left - 1].id : start,
        to: path[right - 1].id,
        choices: choices.map((o) => ({
          key: o.key,
          ids: o.steps.slice(left, right - 1).map((s) => s.id),
          steps: o.steps.slice(left, right),
        })),
      });
    }
    left = right;
  }
  return spans;
}
function forkRows(spans, key, total) {
  if (!spans.length) return '';
  const rows = spans
    .map(({ from, to, left, right, choices }) => {
      const heading = short(from) + ' → ' + short(to);
      const buttons = choices
        .map(({ ids, key: via, steps }) => {
          const waits = steps.filter((s) => !verified(s.e)).length;
          const note = [
            steps.some((s) => s.e.kind === 'spouse') ? 'Брак' : '',
            steps.some((s) => interpretation(s.e)) ? 'Толкование' : '',
            waits ? 'На сверке · ' + waits : 'Сверено',
          ]
            .filter(Boolean)
            .join(' · ');
          return `<button data-via="${via}" data-start="${left}" aria-pressed="${via === key}"><b>${ids.map(short).join(' → ')}</b><small>${note}</small></button>`;
        })
        .join('');
      return `<div class="trailFork" data-start="${left}" data-end="${right}" role="group" aria-label="${heading}"><div>${heading}<small>Шаги ${left + 1}–${right}</small></div><div class="trailButtons${choices.length > 2 ? ' stacked' : ''}">${buttons}</div></div>`;
    })
    .join('');
  const names = spans
    .flatMap((g) => g.choices.find((c) => c.key === key).ids)
    .map(short)
    .join(' · ');
  const compact = matchMedia(
    '(max-width:719px) and (max-height:730px), (max-width:959px) and (min-height:521px) and (max-height:795px)',
  ).matches;
  return `<details class="trailChoices" ${!compact ? 'open' : ''}><summary><span>Через кого пройти?</span><small>${routeTotal(total)} ${icon('right', 14)}</small><b>${names}</b></summary><div class="trailForks">${rows}</div><button class="trailDone" type="button">Готово ${icon('right', 14)}</button></details>`;
}
function trailPair(start, steps, pos) {
  const x = pos ? steps[pos - 1].id : start;
  const { id: y, e } = steps[pos];
  return { x, y, e, caption: short(x) + ' → ' + short(y) };
}
function trailSelect(start, steps, active = 0) {
  const options = steps
    .map((s, i) => {
      const { caption } = trailPair(start, steps, i);
      return `<option value="${i}" ${i === active ? 'selected' : ''}>${i + 1}. ${caption} · ${status(s.e)}</option>`;
    })
    .join('');
  return `<select aria-label="Перейти к связи">${options}</select>`;
}
// The vertical offset encodes direction in the records, never elapsed years.
// Marriage keeps the same level. Each link has the same horizontal extent.
function trailProfile(start, steps) {
  const heights = [0];
  for (const { id, e } of steps)
    heights.push(heights.at(-1) + (e.kind === 'spouse' ? 0 : e.from === id ? -1 : 1));
  const lo = Math.min(...heights),
    hi = Math.max(...heights);
  const x = (i) => 10 + (380 * i) / steps.length;
  const y = (i) => (hi === lo ? 44 : 12 + (62 * (heights[i] - lo)) / (hi - lo));
  const points = heights.map((_, i) => x(i) + ',' + y(i));
  const line = steps
    .map(
      ({ e }, i) =>
        `<path class="${verified(e) ? 'known' : 'waiting'}" d="M${points[i]} L${points[i + 1]}"/>`,
    )
    .join('');
  const knots = points
    .map(
      (pt, i) =>
        `<circle cx="${x(i)}" cy="${y(i)}" r="${steps.length > 38 ? 1.7 : steps.length > 18 ? 2.45 : 3}"/>`,
    )
    .join('');
  const controls = trailSelect(start, steps);
  return `<div class="trailScale">
   <div class="trailIndex"><b></b><label>Выбрать шаг${controls}${icon('list', 16)}</label></div>
   <div class="trailGraph">
    <svg viewBox="0 0 400 88" aria-hidden="true" preserveAspectRatio="none">
     <defs><linearGradient id="traceInk" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".19"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>
     <path class="trailShade" d="M10 84 L${points.join(' L')} L390 84Z" fill="url(#traceInk)"/>
     <path d="M10 84H390 M10 44H390 M10 4H390" stroke="var(--rule)" stroke-dasharray="3 5"/>
     <g class="traceLine">${line}</g><g class="traceKnots">${knots}</g>
     <g class="tracePin"></g>
    </svg>
    <input type="range" style="--rail-inset:${2.5 + 47.5 / steps.length}%" min="1" max="${steps.length}" aria-label="Шаг на линии родства" title="Выберите связь на линии">
   </div>
   <div class="trailKey"><span><svg aria-hidden="true" width="13" height="13" viewBox="0 0 14 14"><path d="M1 12L12 2M4 2h8v8"/></svg>к предкам</span><span><svg aria-hidden="true" width="13" height="13" viewBox="0 0 14 14"><path d="M1 2L12 12M4 12h8V4"/></svg>к потомкам</span>${steps.some((s) => s.e.kind === 'spouse') ? '<span>— брак</span>' : ''}</div>
   <div class="trailCursor"><button data-shift="-1" aria-label="Предыдущая связь">${icon('prev')}</button><div aria-live="polite" aria-atomic="true"></div><button data-shift="1" aria-label="Следующая связь">${icon('next')}</button></div>
  </div>`;
}
function mountTrail(a, b, choice, position, focus) {
  const steps = choice.steps,
    n = steps.length;
  const root = dialog.querySelector('.trailReading');
  const range = root.querySelector('input'),
    select = root.querySelector('select');
  const knots = root.querySelectorAll('.traceKnots circle');
  let i = position;
  function refresh(pos) {
    i = clamp(pos, 0, n - 1);
    const { x, y, e, caption } = trailPair(a, steps, i);
    const info = [caption, label(e, x), label(e, y), status(e)].join(' · ');
    range.value = i + 1;
    range.setAttribute('aria-valuetext', i + 1 + ' из ' + n + ' · ' + info);
    select.value = i;
    root.querySelector('.trailIndex b').textContent = 'Шаг ' + (i + 1) + ' из ' + n;
    const px = (j) => +knots[j].getAttribute('cx'),
      py = (j) => +knots[j].getAttribute('cy');
    const mid = (px(i) + px(i + 1)) / 2;
    root.querySelector('.tracePin').innerHTML =
      `<path d="M${mid} 3V85"/><path d="M${px(i)} ${py(i)}L${px(i + 1)} ${py(i + 1)}"/><circle cx="${px(i)}" cy="${py(i)}" r="4.6"/><circle cx="${px(i + 1)}" cy="${py(i + 1)}" r="4.6"/>`;
    root.querySelector('[data-shift="-1"]').disabled = i === 0;
    root.querySelector('[data-shift="1"]').disabled = i === n - 1;
    const person = (id) =>
      `<button data-person="${id}" title="${escapeHTML(homonymHint(id) || book[id].first)}"><b>${short(id)}</b><small>${label(e, id)}</small></button>`;
    root.querySelector('.trailCursor div').innerHTML =
      person(x) + '<span>' + (e.kind === 'spouse' ? '∞' : '→') + '</span>' + person(y);
    root.querySelector('.trailDetail').innerHTML = evidence(e) + proof(e);
    for (const btn of root.querySelectorAll('.forkGo button')) btn.dataset.atStep = i;
    root.querySelector('.forkEnds button').dataset.atStep = n - 1 - i;
    for (const node of root.querySelectorAll('.trailFork')) {
      const first = Number(node.dataset.start);
      const end = Number(node.dataset.end);
      node.classList.toggle('readingHere', i >= first && i < end);
    }
  }
  // The range thumb travels between segment centres. The chart margins
  // outside that track still select the first or the last connection.
  root.querySelector('.trailGraph').addEventListener('click', (event) => {
    if (event.target === range) return;
    const rect = range.getBoundingClientRect();
    refresh(event.clientX < rect.left ? 0 : n - 1);
    range.focus(focusOptions);
  });
  range.addEventListener('input', () => refresh(+range.value - 1));
  select.addEventListener('change', () => refresh(+select.value));
  root.addEventListener('click', (ev) => {
    const button = ev.target.closest('button');
    if (!button) return;
    const data = button.dataset;
    if (button.matches('.trailDone')) {
      const group = button.closest('details');
      group.open = false;
      group.querySelector('summary').focus(focusOptions);
      dialog.scrollTop = 0;
    } else if (data.shift) {
      ev.stopPropagation();
      refresh(i + Number(data.shift));
      if (button.disabled) range.focus(focusOptions);
    } else if (data.via !== undefined) {
      ev.stopPropagation();
      const left = +data.start;
      const end = Number(button.closest('.trailFork').dataset.end);
      pathway(a, b, data.via, true, i >= left && i < end ? i : left);
    }
  });
  refresh(position);
  if (focus) {
    root.querySelector('.trailChoices').open = true;
    const target = root.querySelector('.readingHere [aria-pressed=true]');
    target?.focus(focusOptions);
  }
}
function trailReading(a, b, options, choice, position, focus) {
  const { steps, key } = choice;
  const spans = routeForks(a, options, choice);
  const n = steps.length,
    ok = steps.filter((s) => verified(s.e)).length;
  const noun = { one: 'имя', few: 'имени', many: 'имён' }[new Intl.PluralRules('ru').select(n + 1)];
  const offset = focus ? dialog.scrollTop : 0;
  const heading = `<div class="forkEnds">${routeEndpoint(a)}<button data-from="${b}" data-to="${a}" data-choice="${key}" aria-label="Поменять направление" title="Поменять направление">⇄</button>${routeEndpoint(b)}</div>`;
  const count = `<div class="trailCount"><span>Сверено · ${ok}</span><span>На сверке · ${n - ok}</span></div>`;
  modalOpen(
    'Путь родства',
    `<div class="forkReading trailReading${spans.length ? ' hasForks' : ''}">
    <div class="trailOverview">${heading}${forkRows(spans, key, options.length)}${count}</div>
    <div class="trailReadout">${trailProfile(a, steps)}
    <div class="forkGo"><button data-atlas-path="${a},${b}" data-choice="${key}">${icon('branch', 16)} На схеме</button><button data-tree-path="${a},${b}" data-choice="${key}">${icon('cube', 16)} В 3D</button></div>
    <div class="trailDetail"></div>
    <details class="trailAll"><summary>Весь путь · ${n + 1} ${noun}</summary>
    <div class="forkTrail">${personButton(a)}${steps.map(({ id, e }) => `<div class="step ${verified(e) ? '' : 'dashed'}"><b>${label(e, id)}</b> · ${evidence(e)}${proof(e)}</div>${personButton(id)}`).join('')}</div></details>
    <button class="action" data-change-end="${a}">Выбрать другое имя ${icon('right', 16)}</button>
    </div></div>`,
    'journey',
  );
  mountTrail(a, b, choice, position, focus);
  weaveEntry(a, b, options, choice);
  dialog.scrollTop = offset;
}

// Export the current projection, including its vector layer and HTML names.
// Capture before decoding the SVG so a later swipe cannot mix two steps.
async function exportTrailPNG(src, r) {
  const box = stage.getBoundingClientRect();
  const w = box.width,
    h = box.height;
  const dark = theme === 'dark';
  const out = document.createElement('canvas');
  const ratio = Math.max(src.width / w, Math.min(3, 1100 / w));
  const size = clamp(w / 48, 14, 24);
  const top = Math.round(size * 4.6),
    bottom = Math.round(size * (r.companion && view.pathWide ? 7.3 : 5.25));
  out.width = Math.round(w * ratio);
  out.height = Math.round((h + top + bottom) * ratio);
  const ctx = out.getContext('2d');
  ctx.scale(ratio, ratio);
  const gold = dark ? '#edca85' : '#8d5b22';
  const ink = dark ? '#fff1d8' : '#2c271e';
  const bg = dark ? '#101e24' : '#fcf9f1';
  const tint = dark ? '#94ddc8' : '#20594e';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h + top + bottom);
  const wash = ctx.createLinearGradient(0, top, 0, top + h);
  wash.addColorStop(0, dark ? '#0c1820' : '#f6ead1');
  wash.addColorStop(0.68, dark ? '#203e4a' : '#fff7e2');
  wash.addColorStop(1, dark ? '#102128' : '#d7c6a9');
  ctx.fillStyle = wash;
  ctx.fillRect(0, top, w, h);
  ctx.drawImage(src, 0, top, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function caption(text, y, font, fill) {
    ctx.fillStyle = fill;
    ctx.font = font;
    ctx.fillText(text, w / 2, y, w - 24);
  }
  const ui = '500 ' + size + 'px Inter, sans-serif';
  const heading = '600 ' + Math.round(size * 1.52) + 'px Literata, serif';
  caption('Родословие  ·  Шаг ' + (r.i + 1) + ' из ' + r.steps.length, 1.22 * size, ui, gold);
  caption(short(r.a) + '  →  ' + short(r.b), 3.05 * size, heading, ink);
  const y = top + h;
  caption(short(r.x) + '  →  ' + short(r.y), y + size * 1.35, heading, ink);
  caption(label(r.e, r.x) + '  ·  ' + label(r.e, r.y), y + size * 2.85, ui, tint);
  const ref = edgeRef(r.e);
  caption([status(r.e), ref].filter(Boolean).join('  ·  '), y + size * 4.13, ui, gold);
  if (r.companion && view.pathWide) {
    weaveOrder(r).forEach((path, j) => {
      const { caption } = trailPair(r.a, path.steps, r.i);
      captionLine(caption, j);
    });
  }
  function captionLine(text, j) {
    const color = j ? (dark ? '#ffae96' : '#913d37') : tint;
    caption(
      (j ? 'Б' : 'А') + '   ' + text + '   ·   ' + status(weaveOrder(r)[j].steps[r.i].e),
      y + size * (5.2 + j * 1.1),
      ui,
      color,
    );
  }
  const labels = [...stage.querySelectorAll('.joint:not([hidden])')].map((el) => {
    const rect = el.getBoundingClientRect();
    return {
      x: rect.left - box.left,
      y: rect.top - box.top,
      width: rect.width,
      height: rect.height,
      font: getComputedStyle(el).fontSize,
      text: short(el.dataset.person),
      end: el.classList.contains('routeEnd'),
      coral: el.classList.contains('routeCoral'),
    };
  });
  const image = new Image(),
    svg = stage.querySelector('.callouts svg.chart').cloneNode(true);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.setAttribute('width', String(out.width));
  svg.setAttribute('height', String(Math.round(h * ratio)));
  const xml = svg.outerHTML.replaceAll('var(--rule)', '#a6805638').replaceAll('var(--gold)', gold);
  const link = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
  try {
    image.src = link;
    await image.decode();
    ctx.save();
    ctx.translate(0, top);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.drawImage(image, 0, 0, w, h);
    for (const entry of labels) {
      const { x, y, width, height, font, text, end, coral } = entry;
      ctx.fillStyle = coral ? '#532922' : end ? '#123431' : '#fff5d8';
      ctx.strokeStyle = coral ? '#ffae96' : end ? '#65c7b9' : '#95632c';
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, height / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = coral ? '#fff4df' : end ? '#dbfff7' : '#35200d';
      ctx.font = '600 ' + font + ' Literata, serif';
      ctx.fillText(text, x + width / 2, y + height / 2, width - 10);
    }
    ctx.restore();
    savePNG(out, r.a + '-' + r.b + '-' + (r.i + 1) + '-3d.png');
  } catch {
    $('#status').textContent = 'Не удалось сохранить путь. Повторите попытку.';
  } finally {
    URL.revokeObjectURL(link);
  }
}
