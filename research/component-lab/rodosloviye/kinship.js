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
function selectedRoute(a, b, key) {
  const paths = kinshipOptions(a, b);
  return paths.find((p) => p.key === key) || paths[0];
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
function pathway(a, b, key, focusFork = false) {
  const options = kinshipOptions(a, b);
  const choice = options.find((p) => p.key === key) || options[0];
  if (!choice) return modalOpen('Разрыв в данных', '<p>В этом срезе нет пути между именами.</p>', 'journey');
  const path = choice.steps;
  const n = path.length;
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
    <div class="forkEnds">${routeEndpoint(a)}<button data-from="${b}" data-to="${a}" data-choice="${choice.key}" aria-label="Поменять направление" title="Поменять направление">⇄</button>${routeEndpoint(b)}</div>
    ${routeDiagram(a, b, options, choice)}
    <div class="forkSummary" role="status"><span>Переходов · ${n}</span><span>Сверено · ${path.filter((s) => verified(s.e)).length} из ${n}</span></div>
    <div class="forkGo"><button data-atlas-path="${route}" data-choice="${choice.key}">${icon('branch', 16)} На схеме</button><button data-tree-path="${route}" data-choice="${choice.key}">${icon('cube', 16)} В 3D</button></div>
    <div class="forkCaption">${escapeHTML(summary)}</div>
    </div><div class="forkProof"><div class="forkTrail">${list.join('')}</div>
    <p>Пунктир отмечает связи на сверке. В библейском перечне между соседними именами возможны пропуски поколений.</p>
    <button class="action" data-change-end="${a}">Выбрать другое имя ${icon('right', 16)}</button></div></div>`,
    'journey',
  );
  const plot = dialog.querySelector('.forkPlot');
  if (plot)
    plot.addEventListener('click', (ev) => {
      const button = ev.target.closest('[data-via]');
      if (!button) return;
      ev.stopPropagation();
      pathway(a, b, button.dataset.via, true);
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
