// Paths of minimum length can share a person only at the same distance
// from the start. Preserve each reunion, even between consecutive forks.
function weaveSpans(first, second) {
  const spans = [];
  let left = 0;
  for (let right = 1; right <= first.length; right++) {
    if (first[right - 1].id !== second[right - 1].id) continue;
    const shared = first[left].e === second[left].e;
    if (shared && spans.at(-1)?.shared) spans.at(-1).right = right;
    else spans.push({ left, right, shared });
    left = right;
  }
  return spans;
}
function weaveOther(options, main, position) {
  // Prefer a difference at the reader's current step, then the most
  // distinct complete path. Never join parts of unrelated routes.
  const score = (path) =>
    path.steps.reduce(
      (n, s, i) => n + (s.e === main.steps[i].e ? 0 : i === position ? path.steps.length + 1 : 1),
      0,
    );
  return options.reduce((best, p) => (score(p) > score(best) ? p : best));
}
function weaveIcon() {
  return '<svg aria-hidden="true" width="21" height="19" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M1 10C7 10 5 3 12 3S17 10 23 10M1 10C7 10 5 17 12 17S17 10 23 10"/></svg>';
}
function weaveEntry(a, b, options, choice) {
  if (options.length < 2) return;
  const button = document.createElement('button');
  button.className = 'comparePaths';
  button.innerHTML = weaveIcon() + 'Сравнить';
  button.setAttribute('aria-label', 'Сравнить два пути родства');
  button.onclick = () => {
    const i = Number(dialog.querySelector('.forkGo [data-atlas-path]').dataset.atStep) || 0;
    weaveOpen(a, b, choice.key, weaveOther(options, choice, i).key, i);
  };
  dialog.querySelector('.capline h2').after(button);
}
function weaveTitle(path) {
  return path.via.map(short).join(' · ');
}
function weaveRoute(options, path, other, side, i) {
  const { steps } = path;
  const family =
    steps.length === 2 &&
    steps[0].e.from === steps[1].e.from &&
    steps.every(({ e }) => e.kind === 'parent' && ['Отец', 'Мать'].includes(label(e, e.from)));
  const heading =
    family && options.length === 2
      ? book[steps[0].id].gender === 'f'
        ? 'Общая мать'
        : 'Общий отец'
      : weaveTitle(path);
  const choices =
    options.length > 2
      ? `${icon('next', 14)}<select aria-label="Выбрать путь ${side}" data-side="${side}">${options.map((o) => `<option value="${o.key}" ${o === path ? 'selected' : ''} ${o === other ? 'disabled' : ''}>${weaveTitle(o)}</option>`).join('')}</select>`
      : '';
  const ticks = steps
    .map(({ e }, j) => `<i class="${verified(e) ? '' : 'waiting'} ${i === j ? 'here' : ''}"></i>`)
    .join('');
  return `<div class="weaveRoute"><div class="weaveChoice"><b>${heading}</b>${choices}</div>
    <div class="weaveTicks" aria-hidden="true">${ticks}</div>
    <small>Сверено · ${steps.filter((s) => verified(s.e)).length} из ${steps.length}</small></div>`;
}
function weaveChart(a, paths, spans, i) {
  const point = (j) => (j ? paths[0].steps[j - 1].id : a);
  const joint = (j) => {
    const id = point(j);
    const hint = homonymHint(id);
    return `<div class="weaveJoint">${short(id)}${hint ? '<small>' + escapeHTML(hint) + '</small>' : ''}</div>`;
  };
  const rows = spans
    .map(({ left, right, shared }) => {
      const active = i >= left && i < right;
      const range = left + 1 === right ? 'Шаг ' + right : 'Шаги ' + (left + 1) + '–' + right;
      const start = `<button type="button" data-span="${left}" aria-pressed="${active}"`;
      if (shared)
        return `${start} class="weaveCommon"><span>${range} · общий участок</span></button>${joint(right)}`;
      const rails = paths
        .map(({ steps }, lane) => {
          const inner = steps.slice(left, right - 1);
          const n = inner.length;
          const focus = active ? Math.min(i - left, n - 1) : 0;
          const x = lane ? 75 : 25;
          // The entrance and exit curves always end outside the text block,
          // including when names wrap. Show a window for long Gospel lists.
          const bend = (out) =>
            `<svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0 C50 11 ${x} 4 ${x} 20" vector-effect="non-scaling-stroke" ${verified(steps[out ? right - 1 : left].e) ? '' : 'stroke-dasharray="3.5 3"'} /></svg>`;
          const start = n > 3 ? clamp(focus - 1, 0, n - 3) : 0;
          const end = Math.min(n, start + 3);
          const names = inner
            .slice(start, end)
            .map((s, k) => {
              const id = s.id;
              const line = k ? `<i class="${verified(s.e) ? '' : 'pending'}"></i>` : '';
              return line + `<b ${active && start + k === focus ? 'class="here"' : ''}>${short(id)}</b>`;
            })
            .join('');
          return `<span>${bend(false)}${start ? '<small>… ещё ' + start + '</small>' : ''}${names}${end < n ? '<small>… ещё ' + (n - end) + '</small>' : ''}${bend(true)}</span>`;
        })
        .join('');
      return `${start} class="weaveFork" aria-label="${range}. ${short(point(left))} — ${short(point(right))}. Пути расходятся">${rails}</button>${joint(right)}`;
    })
    .join('');
  return `<div class="weaveChart" role="group" aria-label="Общие участки и развилки">${joint(0)}${rows}</div>`;
}
function weaveEvidence(a, path, i) {
  const { id, e } = path.steps[i];
  const from = i ? path.steps[i - 1].id : a;
  const name = (who) =>
    `<button data-person="${who}" aria-label="${title(who)} · ${label(e, who)}">${short(who)}<small>${label(e, who)}</small></button>`;
  return `<section class="weaveEvidence"><div>${name(from)}<span aria-hidden="true">${e.kind === 'spouse' ? '∞' : '→'}</span>${name(id)}</div>${evidence(e)}${proof(e)}</section>`;
}
function weaveOpen(a, b, key, against, i, trackB = false) {
  const options = kinshipOptions(a, b);
  const primary = options.find((p) => p.key === key),
    secondary = options.find((p) => p.key === against);
  if (!primary || !secondary || primary === secondary) return pathway(a, b, key, false, i);
  const paths = [primary, secondary],
    n = primary.steps.length;
  const spans = weaveSpans(primary.steps, secondary.steps);
  const shared = spans.reduce((sum, s) => sum + (s.shared ? s.right - s.left : 0), 0);
  modalOpen('Два пути', '<div class="weave"></div>', 'parallel');
  dialog
    .querySelector('.capline')
    .insertAdjacentHTML(
      'afterbegin',
      `<button class="weaveBack" aria-label="Вернуться к одному пути">${icon('prev', 20)} К пути</button>`,
    );
  dialog.querySelector('.weaveBack').onclick = () => {
    pathway(a, b, trackB ? against : key, false, i);
    dialog.querySelector('.comparePaths')?.focus(focusOptions);
  };
  const root = dialog.querySelector('.weave');
  const controls = `data-choice="${key}" data-active="${trackB ? 'b' : 'a'}" data-along="${against || 'first'}"`;
  root.innerHTML = `<div class="weaveLeft">
   <div class="weaveHead"><b>${short(a)} → ${short(b)}</b><button aria-label="Поменять направление" data-flip>⇄</button></div>
   <div class="weaveRoutes"></div><div class="weavePlot"></div>
   <div class="weaveKey"><span>Сверено</span><span>На сверке</span></div>
   </div><div class="weaveRight">
   <div class="weaveNav"><button data-shift="-1" aria-label="Предыдущая связь">${icon('prev', 18)}</button>
   <label><b></b>${icon('list', 16)}<select aria-label="Выбрать шаг двух путей">${primary.steps
     .map((s, k) => {
       const first = trailPair(a, primary.steps, k).caption,
         second = trailPair(a, secondary.steps, k).caption;
       return `<option value="${k}">${k + 1}. ${first}${s.e === secondary.steps[k].e ? ' · общий участок' : ' / ' + second}</option>`;
     })
     .join('')}</select></label>
   <button data-shift="1" aria-label="Следующая связь">${icon('next', 18)}</button></div>
   <div class="weaveStatus" role="status"></div>
   <div class="forkGo"><button data-atlas-path="${a},${b}" ${controls}>${icon('branch', 16)} В 2D</button><button data-tree-path="${a},${b}" ${controls}>${icon('cube', 16)} Оба пути в 3D</button></div>
   <div class="weaveProof"></div></div>`;
  const find = (s) => root.querySelector(s);
  function show() {
    const same = primary.steps[i].e === secondary.steps[i].e;
    find('.weaveRoutes').innerHTML = paths
      .map((path, j) => weaveRoute(options, path, paths[1 - j], j ? 'Б' : 'А', i))
      .join('');
    find('.weavePlot').innerHTML = weaveChart(a, paths, spans, i);
    find('.weaveNav b').textContent = 'Шаг ' + (i + 1) + ' из ' + n;
    find('.weaveNav select').value = i;
    find('[data-shift="-1"]').disabled = !i;
    find('[data-shift="1"]').disabled = i === n - 1;
    root.querySelectorAll('.forkGo button').forEach((el) => (el.dataset.atStep = i));
    find('.weaveStatus').textContent = shared
      ? (same ? 'Общий участок' : 'Развилка') + ' · общих связей ' + shared + ' из ' + n
      : 'Пути без общих связей';
    find('.weaveProof').innerHTML = (same ? [primary] : paths).map((p) => weaveEvidence(a, p, i)).join('');
  }
  // A verse needs a full measure even when the comparison is narrow.
  root.addEventListener(
    'toggle',
    (event) => {
      const ref = event.target;
      if (ref.matches('.edgeReading[open]') && matchMedia('(max-width:620px)').matches) {
        ref.scrollIntoView({ block: 'nearest' });
        if (ref.getBoundingClientRect().top < dialog.querySelector('.capline').getBoundingClientRect().bottom)
          ref.scrollIntoView({ block: 'start' });
      }
    },
    true,
  );
  root.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.side) {
      const first = el.dataset.side === 'А';
      weaveOpen(a, b, first ? el.value : key, first ? against : el.value, i, trackB);
      dialog.querySelector('[data-side="' + el.dataset.side + '"]').focus(focusOptions);
    } else if (el.matches('.weaveNav select')) {
      i = Number(el.value);
      show();
    }
  });
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest('button');
    if (!el) return;
    const data = el.dataset;
    if (data.flip !== undefined) {
      weaveOpen(b, a, key, against, n - 1 - i, trackB);
      dialog.querySelector('[data-flip]').focus(focusOptions);
    } else if (data.shift || data.span !== undefined) {
      i = data.shift ? clamp(i + Number(data.shift), 0, n - 1) : Number(data.span);
      show();
      const focus = data.shift
        ? !el.disabled
          ? el
          : find('.weaveNav button:enabled')
        : find('.weaveNav select');
      focus.focus(focusOptions);
      const panel = find('.weaveRight').getBoundingClientRect();
      if (
        panel.top < dialog.querySelector('.capline').getBoundingClientRect().bottom ||
        panel.top + 235 > dialog.getBoundingClientRect().bottom
      )
        find('.weaveRight').scrollIntoView({ block: 'start' });
    }
  });
  show();
}
// Empty via is the original route. Distinguish it from "no comparison".
function companionKey(token) {
  return token === 'first' ? '' : token;
}
function readCompanion(pair, key, token) {
  const match = companionKey(token);
  return token && match !== key && kinshipOptions(...pair).some((p) => p.key === match) ? token : null;
}
function weaveOrder(r) {
  return view.trackB ? [r.companion, r.primary] : [r.primary, r.companion];
}
function weaveTabs(r) {
  return `<div class="weaveTabs" role="group" aria-label="Какой путь читать">${weaveOrder(r)
    .map(
      (path, i) =>
        `<button data-track="${i ? 'b' : 'a'}" aria-pressed="${path === r.primary}">${weaveTitle(path)}</button>`,
    )
    .join('')}</div>`;
}
function switchTrack(index, focus = false) {
  const r = pathReading();
  if (!r?.companion) return;
  const data = {
    pathVia: r.companion.key,
    along: r.primary.key || 'first',
    trackB: !view.trackB,
    pathStep: index,
  };
  if (scene) {
    Object.assign(view, data);
    scene.swapPaths();
    $('.weaveTabs').outerHTML = weaveTabs(pathReading());
    const menu = $('.stepMenu select');
    if (menu) menu.outerHTML = trailSelect(r.a, r.companion.steps, index);
    advancePath(index);
  } else move(data, false);
  if (focus) $('.weaveTabs [aria-pressed=true]')?.focus(focusOptions);
}
// On the narrow atlas the ribbon *is* the chart. Each shared name appears
// once. Connect to the actual neighbouring row and keep both full paths.
function weaveLine(r) {
  const paths = weaveOrder(r);
  const person = (id) =>
    `<button data-person="${id}" aria-label="${title(id)}"><b>${short(id)}</b><small>${escapeHTML(homonymHint(id) || book[id].first)}</small></button>`;
  const row = (ids) => `<div class="twinNames">${ids.map(person).join('')}</div>`;
  let html = row([r.a]),
    split = false;
  for (let j = 0; j < r.steps.length; j++) {
    const [a, b] = paths.map((p) => p.steps[j]);
    const diverge = a.id !== b.id;
    const edges = (a.e === b.e ? [a] : [a, b]).map(({ id, e }, lane) => {
      const x = a.e === b.e ? 50 : lane ? 75 : 25;
      const bend = (enter) => {
        const across = enter ? !split : !diverge;
        return `<svg aria-hidden="true" viewBox="0 0 100 20" preserveAspectRatio="none"><path d="M${across ? 50 : x} 0 C${across ? 50 : x} 12 ${x} 3 ${x} 20" stroke="currentColor" fill="none" vector-effect="non-scaling-stroke" stroke-width="1.8" ${verified(e) ? '' : 'stroke-dasharray="4 3"'}/></svg>`;
      };
      const ref = e.evidence.refs[0] || e.textualAssertions[0]?.fromRef;
      const role = e.kind === 'spouse' ? 'Супружество' : label(e, id);
      const note = [
        ref ? escapeHTML(ref) : '',
        !verified(e) ? 'На сверке' : interpretation(e) ? 'Толкование' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const track = a.e === b.e ? '' : lane ? 'b' : 'a';
      return `<button data-segment="${j}" data-lane="${track}" aria-label="Шаг ${j + 1}. ${short(j ? paths[lane].steps[j - 1].id : r.a)} → ${short(id)}. ${role}. ${status(e)}">${bend(true)}<span>${role}${note ? '<small>' + note + '</small>' : ''}</span>${bend(false)}</button>`;
    });
    html += `<div class="twinLinks">${edges.join('')}</div>` + row(diverge ? [a.id, b.id] : [a.id]);
    split = diverge;
  }
  return `<div class="twinFlow">${html}</div>`;
}
function weaveCenter(r, line) {
  const track = view.trackB ? 'b' : 'a';
  const edge = line.querySelector(`[data-segment="${r.i}"]:is([data-lane=""],[data-lane="${track}"])`);
  if (!edge) return;
  for (const el of line.querySelectorAll('[aria-current]')) el.removeAttribute('aria-current');
  edge.setAttribute('aria-current', 'step');
  const row = edge.parentElement;
  for (const node of [row.previousElementSibling, row.nextElementSibling]) {
    node.children[view.trackB && node.children.length > 1 ? 1 : 0].setAttribute('aria-current', 'true');
  }
  const center = row.getBoundingClientRect().top - line.getBoundingClientRect().top + row.offsetHeight / 2;
  line.scrollTop += center - line.clientHeight / 2;
}
