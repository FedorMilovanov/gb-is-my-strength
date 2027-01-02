// A reading aid over the current workspace. Positions, gestures and names in
// Genesis 10 never enter the graph. Gospel links resolve by occurrence, not spelling.
const readingPanels = (() => {
  const H = escapeHTML;
  const [mt, lk] = sequences.map((s) => s.occurrences);
  const nations = new Map(research.nations.map((n) => [n.id, n]));
  const sheets = new Map();
  function witness(seq, keys) {
    return keys.map((key) => {
      const i = seq.findIndex((o) => o.occurrenceId === key);
      const o = seq[i];
      const ref = (seq === mt ? 'MAT.1.' : 'LUK.3.') + key.split('-')[2];
      return { key, ref, id: o.sourcePersonId, form: o.sourceForm, name: o.name, seq, i };
    });
  }
  function registerSheet(key, title, lead, rows, plot, note, start = rows[0].key) {
    sheets.set(key, { key, title, lead, rows, plot, note, start });
  }
  function pick(row, active, body, label = '', cls = '') {
    return `<button type="button" class="rpPick ${cls}" data-spot="${row.key}"
      aria-pressed="${row.key === active.key}" ${label ? `aria-label="${H(label)}"` : ''}>${body}</button>`;
  }
  const cite = (row) => sources.passages[row.ref][0];
  const order = (rows, active) => rows.map((r) => {
    const a = r.seq[r.i - 1].name, b = r.seq[r.i + 1].name;
    return pick(r, active, `<small>${cite(r)} · место ${r.i + 1}</small>
      <span>${H(a)}</span><b>${H(r.name)}</b><span>${H(b)}</span>`,
      `${cite(r)}, место ${r.i + 1}. ${a}, ${r.name}, ${b}`, 'rpOrder');
  }).join('');
  registerSheet('josephs', 'Четыре Иосифа у Луки',
    'Читайте слева направо. Выберите строку и сверьте соседние имена со стихом.',
    witness(lk, ['luke-3-23-2', 'luke-3-24-5', 'luke-3-26-4', 'luke-3-30-3']), order,
    (r) => r.id === 'josech_lk'
      ? 'В перечне это Иосиф. Карточка «Иосиев (Лк)» относится к Лк 3:26. Слово «Иосиев» в Лк 3:29 относится к другому человеку.'
      : 'Места считаются от Иисуса Христа. Иосиф, сын Иакова из книги Бытия, жил задолго до этих четырёх тёзок.');
  registerSheet('cainan', 'Два Каинана',
    'Оба раза Лука пишет «Каинанов». Посмотрите, чьи имена стоят рядом.',
    witness(lk, ['luke-3-36-1', 'luke-3-37-5']), order,
    (r) => r.id === 'cainan_2'
      ? 'Между Салой и Арфаксадом. Имя Салы завершает предыдущий стих, а Каинан открывает следующий.'
      : 'Между Малелеилом и Еносом. Это Каинан из пятой главы Бытия. Имя Еноса стоит в начале Лк 3:38.');
  function parallel(rows, active) {
    return `<div class="rpParallel">${[mt, lk].map((s) => {
      const pair = rows.filter((r) => r.seq === s);
      return `<div><strong>${s === mt ? 'Матфей' : 'Лука'}</strong>
        <span>${H(s[pair[0].i - 1].name)}</span>
        ${pair.map((r) => pick(r, active, H(r.name), cite(r) + ' · ' + r.name,
          r.id.startsWith('zerubbabel') ? 'rpTeal' : '')).join('')}
        <span>${H(s[pair[1].i + 1].name)}</span></div>`;
    }).join('')}</div>`;
  }
  registerSheet('exile', 'Салафииль и Зоровавель',
    'Читайте оба столбца сверху вниз. Матфей идёт к Христу, Лука начинает с Него.',
    [...witness(mt, ['matthew-1-12-1', 'matthew-1-12-2']),
     ...witness(lk, ['luke-3-27-3', 'luke-3-27-4'])], parallel,
    (r) => (r.seq === mt ? 'У Матфея рядом Иехония и Авиуд (Мф 1:11–13).' :
      'У Луки рядом Рисай и Нирий (Лк 3:27).') + ' Само совпадение имён ещё не доказывает, что в обоих перечнях названы одни и те же люди.');

  const births = sons.map((id, i) => ({
    key: id, id, rank: i + 1, name: short(id), ref: sources.anchors[id],
    group: families.findIndex((m) => m.ids.includes(id)),
  }));
  births.splice(births.findIndex((r) => r.id === 'joseph'), 0,
    { key: 'dinah', name: 'Дина', group: 0, ref: 'GEN.30.21' });
  function sequence(rows, active) {
    return `<div class="rpBirths">${rows.map((r, i) => pick(r, active,
      `<small>${i + 1}</small><b>${r.name}</b><span>${families[r.group].name}</span>`,
      `${i + 1}. ${r.name}. Мать — ${families[r.group].name}`, 'rpMother' + r.group)).join('')}</div>`;
  }
  registerSheet('births', 'Дети Иакова',
    'Порядок рождений в Быт 29–30 и 35. Выберите имя, чтобы увидеть стих и место среди сыновей.',
    births, sequence, (r) => !r.rank
      ? 'Дина — дочь Лии. В рассказе о рождении детей она названа после Завулона, перед Иосифом. В перечне двенадцати сыновей её имени нет.'
      : `Мать — ${families[r.group].name}. ${r.name} — ${r.rank}-й сын Иакова.${r.rank > 10
        ? ' Если считать вместе с Диной, его место в рассказе — ' + (r.rank + 1) + '-е.' : ''}`, 'dinah');

  function hands(rows, active) {
    const [first, younger] = rows;
    const curve = (r, a, b) => {
      const path = `M${a} 0 C${a} 46 ${b} 45 ${b} 94`;
      return `<g class="${r === active ? 'rpLit' : ''}"><path d="${path}" stroke="var(--paper)" stroke-width="12"/>
        <path d="${path}" stroke="currentColor"/><path d="M${b-5} 87l5 8 5-8" stroke="currentColor"/></g>`;
    };
    return `<div class="rpHands"><strong>Иаков <small>Израиль</small></strong>
      <div><span>Правая рука</span><span>Левая рука</span></div>
      <svg viewBox="0 0 320 98" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke-linecap="round">
        ${curve(first, 240, 80)}${curve(younger, 80, 240)}</svg>
      <div>${rows.map((r) => pick(r, active, `<b>${r.name}</b><small>${r.role}</small>`,
        r.name + ' · ' + r.hand + ' рука', r === younger ? 'rpTeal' : '')).join('')}</div></div>`;
  }
  registerSheet('blessing', 'Благословение Иакова',
    'Иосиф подвёл к отцу двух сыновей. Иаков скрестил руки. Выберите сына, чтобы проследить жест.',
    [{ key: 'firstborn', name: 'Манассия', role: 'первенец', hand: 'левая', form: 'Манассии', ref: 'GEN.48.14', other: 'GEN.41.51' },
     { key: 'younger', name: 'Ефрем', role: 'младший', hand: 'правая', form: 'Ефрему', ref: 'GEN.48.14', other: 'GEN.41.52' }],
    hands, (r) => r.key === 'younger'
      ? 'Правую руку Иаков положил на голову младшего, Ефрема. В Быт 48:19 он объясняет свой выбор Иосифу.'
      : 'На голову первенца Иаков положил левую руку. Этот Манассия — сын Иосифа. Царь Манассия, сын Езекии, жил много позже.', 'younger');

  function branches(rows, active) {
    return ['ham', 'shem'].map((root) => `<div class="rpNation"><strong>Ветвь ${root === 'ham' ? 'Хама' : 'Сима'}</strong>
      ${rows.filter((r) => r.n.root === root).map((r) => pick(r, active,
        `<span>${r.trail.map((name) => H(name)).join(' → ')}</span><b>${H(r.n.ru)}</b>`,
        r.trail.join(', ') + ', ' + r.n.ru + ', ' + cite(r), r.n.ru === 'Шева' ? 'rpTeal' : '')).join('')}</div>`).join('');
  }
  registerSheet('twins', 'Шева и Хавила',
    'В десятой главе Бытия оба имени повторяются. Проследите, через кого идёт каждая ветвь.',
    [['havilah_gen10', 'Хавила'], ['sheba-c', 'Шева'], ['sheba-j', 'Шеву'], ['havilah-j', 'Хавилу']].map(([key, form]) => {
      const n = nations.get(key);
      const trail = [nations.get(n.parent).ru];
      if (n.parent === 'raamah') trail.unshift(nations.get('cush').ru);
      return { key, form, n, trail, ref: n.ref };
    }), branches, (r) => r.n.root === 'ham'
      ? 'Сева и Шева в одном стихе — разные имена. Среди сыновей Хуша названы Сева, Хавила и Раама. Шева назван среди сыновей Раамы.'
      : 'Ветвь Сима проходит через Арфаксада, Салу и Евера к Иоктану. Оба имени входят в перечень сыновей Иоктана (Быт 10:26–29).');

  function verse(ref, form) {
    const [label, text] = sources.passages[ref];
    const pos = form ? text.indexOf(form) : -1;
    const body = pos < 0 ? H(text) : H(text.slice(0, pos)) + '<mark>' + H(form) + '</mark>' + H(text.slice(pos + form.length));
    return `<blockquote><cite>${H(label)}</cite>${body}</blockquote>`;
  }
  function context(sheet, row) {
    if (sheet.key === 'blessing') return [row.other, 'GEN.48.13', 'GEN.48.17', 'GEN.48.18', 'GEN.48.19', 'GEN.48.20'];
    if (row.key === 'dinah') return ['GEN.30.20', 'GEN.30.24', 'GEN.35.23'];
    if (row.seq) return [...new Set([row.i - 1, row.i + 1].map((i) =>
      row.ref.slice(0, row.ref.lastIndexOf('.') + 1) + row.seq[i].occurrenceId.split('-')[2]))].filter((r) => r !== row.ref);
    if (row.n) return row.n.root === 'shem' ? ['GEN.10.26', 'GEN.10.27', 'GEN.10.28', 'GEN.10.29'].filter((r) => r !== row.ref) : ['GEN.10.6'];
    return [families[row.group].keyVerse];
  }
  function evidence(sheet, row) {
    const refs = context(sheet, row);
    const id = row.id || (sheet.key === 'blessing' ? 'joseph' : null);
    const who = row.hand ? row.name + ' · ' + row.hand + ' рука' :
      row.n ? row.n.ru + ' · ' + (row.n.root === 'ham' ? 'ветвь Хама' : 'ветвь Сима') :
      row.seq ? row.name + ' · место ' + (row.i + 1) : row.name;
    return `<h3>${H(who)}</h3>
      ${verse(row.ref, row.form || row.name)}<p>${sheet.note(row)}</p>
      ${id ? `<button type="button" class="rpCard" data-rp-card="${id}">${row.hand ? 'Отец' : 'В дереве'} · ${title(id)}${icon('next')}</button>` : ''}
      ${refs.length ? `<details><summary>${row.hand ? 'Рождение и благословение' : row.key === 'dinah' ? 'Завулон, Иосиф и сыновья Лии' : row.group !== undefined ?
        'По матерям · ' + sources.passages[refs[0]][0] : 'Соседние стихи'}</summary>${refs.map((ref) => verse(ref)).join('')}</details>` : ''}`;
  }
  function link(key, spot, label) {
    const sheet = sheets.get(key);
    const r = choose(sheet, spot);
    return `<button type="button" class="rpLink" aria-haspopup="dialog" data-rp="${key}" data-rp-key="${r.key}">
      ${icon('branch', 21)}<span><small>Схема</small>${label || sheet.title}</span>${icon('right', 18)}</button>`;
  }
  function choose(sheet, spot) {
    return sheet.rows.find((r) => r.key === spot || (spot && r.id === spot)) ||
      sheet.rows.find((r) => r.key === sheet.start);
  }
  function person(id) {
    if (id === 'jacob') return link('births', 'dinah', 'Двенадцать сыновей и Дина');
    if (id === 'joseph') return link('blessing');
    if (['ham', 'shem', 'noah', 'cush', 'joktan'].includes(id))
      return link('twins', ['shem', 'joktan'].includes(id) ? 'sheba-j' : 'sheba-c');
    for (const [k, sheet] of sheets) if (sheet.rows.some((r) => r.id === id)) return link(k, id);
    return '';
  }

  // Keep the underlying scroll position, camera and modal alive on a normal
  // Back. A return from a card also works after reload, without storing DOM.
  let panel, current, trigger;
  function save(push = false) {
    const url = new URL(location.href);
    url.searchParams.set('plate', current.sheet);
    url.searchParams.set('spot', current.spot);
    const state = { folio: view, study: page, readingPanel: current };
    const method = push ? 'pushState' : 'replaceState';
    try { history[method](state, '', url); }
    catch { history[method](state, ''); }
  }
  function show(key, spot, push = false) {
    const sheet = sheets.get(key), row = choose(sheet, spot);
    if (key !== current.sheet) Object.assign(current, { top: 0, onCard: false, expanded: false });
    current.sheet = key;
    current.spot = row.key;
    save(push);
    const count = [...sheets.keys()].indexOf(key) + 1;
    panel.innerHTML = `<div class="rpBar"><label>${icon('list', 18)} Схемы · ${count} из ${sheets.size}
      <select aria-label="Выбрать схему">${[...sheets].map(([k, s]) =>
        `<option value="${k}" ${k === key ? 'selected' : ''}>${s.title}</option>`).join('')}</select></label>
      <button type="button" data-rp-print aria-label="Распечатать схему" title="Распечатать схему">${icon('print', 19)}</button>
      <button type="button" data-rp-close>Закрыть ${icon('close', 18)}</button></div>
      <div class="rpBody"><h2 id="rpTitle" tabindex="-1">${sheet.title}</h2><p>${sheet.lead}</p>
      <button class="rpJump" data-rp-read>${cite(row)} · К стиху ↓</button>
      <div class="rpGrid"><div class="rpDrawing" role="group" aria-labelledby="rpTitle">${sheet.plot(sheet.rows, row)}</div>
      <div class="rpText" aria-live="polite" aria-atomic="true">${evidence(sheet, row)}</div></div>
      <button class="rpJump" data-rp-return>↑ К выбранному имени</button></div>`;
    panel.scrollTop = 0;
    panel.querySelector('#rpTitle').focus(focusOptions);
  }
  function select(key) {
    const sheet = sheets.get(current.sheet), row = choose(sheet, key);
    if (row.key === current.spot) return revealVerse();
    panel.querySelector('[data-rp-read]').textContent = cite(row) + ' · К стиху ↓';
    current.spot = row.key;
    panel.querySelectorAll('[data-spot]').forEach((el) => el.setAttribute('aria-pressed', el.dataset.spot === row.key));
    current.onCard = current.expanded = false;
    current.top = 0;
    save();
    if (row.hand) panel.querySelectorAll('.rpHands g').forEach((g, i) => g.classList.toggle('rpLit', sheet.rows[i] === row));
    const text = panel.querySelector('.rpText');
    text.innerHTML = evidence(sheet, row);
    revealVerse();
  }
  function revealVerse(focus = false) {
    const text = panel.querySelector('.rpText');
    const title = text.querySelector('h3');
    if (focus) {
      title.tabIndex = -1;
      title.focus(focusOptions);
    }
    const bar = panel.querySelector('.rpBar').getBoundingClientRect().bottom + 8;
    const bottom = panel.getBoundingClientRect().bottom - 12;
    const top = title.getBoundingClientRect().top;
    const end = text.querySelector('blockquote').getBoundingClientRect().bottom;
    if (top < bar || end > bottom)
      panel.scrollTop += Math.min(top - bar, end - bottom);
  }
  function unmount() {
    panel.close();
    panel.remove();
    panel = current = null;
    trigger?.focus(focusOptions);
    trigger = null;
  }
  function exit() {
    if (current.pushed) return history.back();
    const url = new URL(location.href);
    url.searchParams.delete('plate');
    url.searchParams.delete('spot');
    const { readingPanel, ...state } = history.state;
    try { history.replaceState(state, '', url); }
    catch { history.replaceState(state, ''); }
    unmount();
  }
  function mount(data, push) {
    current = data;
    panel = document.createElement('dialog');
    panel.className = 'readingPanel';
    panel.setAttribute('aria-labelledby', 'rpTitle');
    document.body.append(panel);
    panel.addEventListener('keydown', (e) => e.stopPropagation());
    panel.addEventListener('cancel', (e) => { e.preventDefault(); exit(); });
    panel.addEventListener('change', (e) => show(e.target.value));
    panel.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('button');
      if (b?.hasAttribute('data-rp-print')) return window.print();
      if (b?.hasAttribute('data-rp-close')) return exit();
      if (b?.hasAttribute('data-rp-read')) return revealVerse(true);
      if (b?.hasAttribute('data-rp-return')) {
        const picked = panel.querySelector('[data-spot][aria-pressed=true]');
        picked.focus(focusOptions);
        picked.scrollIntoView({block:'center'});
        return;
      }
      if (b?.dataset.spot) return select(b.dataset.spot);
      if (b?.dataset.rpCard) {
        const id = b.dataset.rpCard, fromPanel = sheets.get(current.sheet).title;
        current.top = panel.scrollTop;
        current.expanded = !!panel.querySelector('details[open]');
        current.onCard = true;
        save();
        unmount();
        if (dialog.open) dialog.close();
        return move({ id, fromPanel, ring: false, atlas: false, kings: false, selectedKing: null });
      }
      if (e.target === panel) {
        const r = panel.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) exit();
      }
    });
    show(data.sheet, data.spot, push);
    panel.showModal();
    panel.querySelector(data.onCard ? '.rpCard' : '#rpTitle')?.focus(focusOptions);
    if (data.expanded && panel.querySelector('details')) panel.querySelector('details').open = true;
    panel.scrollTop = data.top || 0;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rp]');
    if (!b || panel) return;
    e.stopPropagation();
    trigger = b;
    if (page) savePlace();
    else rememberPanel();
    const origin = dialog.open ? { search: dialog.querySelector('#searchComboInput')?.value, gospel: modal === 'gospel', source: dialog.dataset.order === 'source',
      step: Number(dialog.dataset.step), top: dialog.scrollTop } : null;
    const token = Date.now();
    history.replaceState({ ...history.state, folio: view, study: page, rpOrigin: token }, '');
    mount({ sheet: b.dataset.rp, spot: b.dataset.rpKey, opener: b.dataset.rp,
      pushed: true, token, origin }, true);
  }, true);
  function returned() {
    if (!panel) return false;
    const same = current.pushed && history.state?.rpOrigin === current.token;
    unmount();
    return same;
  }
  function restore(first = false) {
    const data = history.state?.readingPanel || (first && {
      sheet: initial.searchParams.get('plate'), spot: initial.searchParams.get('spot'),
    });
    if (!data || !sheets.has(data.sheet)) return;
    if (data.origin) {
      if (data.origin.search) {
        search();
        const field = dialog.querySelector('#searchComboInput');
        field.value = data.origin.search;
        field.dispatchEvent(new Event('input'));
      } else if (data.origin.gospel) gospel(data.origin.source, data.origin.step);
      else if (view.child) branchProof();
      dialog.scrollTop = data.origin.top;
    }
    trigger = [...(dialog.open ? dialog : page ? guide : reader).querySelectorAll('[data-rp]')].find((b) => b.dataset.rp === data.opener && b.getClientRects().length);
    mount(data, false);
  }
  function printTo(paper) {
    if (!panel?.open) return false;
    const sheet = sheets.get(current.sheet), row = choose(sheet, current.spot);
    const notes = {
      josephs: 'Порядок имён у Луки, начиная с Иисуса Христа. Места 2, 8, 17 и 36.',
      cainan: 'Лука называет Каинана дважды. Соседние имена помогают различить эти два места.',
      exile: 'В обоих столбцах имена идут сверху вниз. Матфей ведёт перечень к Христу, Лука начинает с Него.',
      births: 'Двенадцать сыновей Иакова и Дина в порядке рассказа о рождении детей (Быт 29–30 и 35). Под каждым именем указана мать.',
      blessing: 'Иосиф подвёл к отцу двух сыновей. Стрелки показывают, как Иаков положил руки на головы внуков.',
      twins: 'В десятой главе Бытия оба имени повторяются. Ветви различаются по отцам.',
    };
    const comparison = {
      josephs: ['LUK.3.23', 'LUK.3.24', 'LUK.3.26', 'LUK.3.30'],
      cainan: ['LUK.3.35', 'LUK.3.36', 'LUK.3.37', 'LUK.3.38'],
      exile: ['MAT.1.11', 'MAT.1.12', 'MAT.1.13', 'LUK.3.27'],
      twins: ['GEN.10.7', 'GEN.10.26', 'GEN.10.28', 'GEN.10.29'],
      blessing: [row.other, 'GEN.48.19'],
    };
    const related = (comparison[sheet.key] || context(sheet, row)).filter((ref) => ref !== row.ref);
    paper.className = 'rpPrint';
    paper.innerHTML = `<div class="rpPrintBar"><span>Книга родов</span><span>Схемы по стихам · ${[...sheets.keys()].indexOf(sheet.key) + 1} / ${sheets.size}</span></div>
      <h2>${sheet.title}</h2><p>${notes[sheet.key]}</p>
      <div class="rpGrid"><div class="rpDrawing">${sheet.plot(sheet.rows, row)}</div>
      <div class="rpText">${panel.querySelector('.rpText h3').outerHTML}
      ${verse(row.ref, row.form || row.name)}<p>${sheet.note(row)}</p></div></div>
      <strong class="rpCompare">Для сопоставления</strong>
      <div class="rpPrintRefs">${related.map((ref) => verse(ref)).join('')}</div>
      <div class="rpPrintBar"><span>Библия · Синодальный перевод</span><span>Родословие</span></div>`;
    return true;
  }
  return { link, person, restore, returned, printTo };
})();
