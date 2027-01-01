const $ = (q) => document.querySelector(q);
const stage = $('#stage'),
  reader = $('#reader'),
  dialog = $('#dialog');
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const focusOptions = { preventScroll: true };
const pref = matchMedia('(prefers-color-scheme: dark)');

const ownTheme = () => {
  try {
    return localStorage.getItem('gb-folio-theme');
  } catch {
    return null;
  }
};
let theme = ownTheme() || (pref.matches ? 'dark' : 'light');
let allPrint = false,
  world,
  dispose,
  scene,
  view,
  modal,
  raf,
  lastAtlasOut = null,
  pointerClicking = false,
  clickOff = false;

const originalCam = () => ({ z: 1, x: 0, y: 0, yaw: 0, tilt: 0.1, chapter: 0 });
function readState() {
  const q = new URLSearchParams(location.search);
  const id = known(q.get('person') || q.get('focus'));
  const cluster = q.get('cluster');
  const familyHints = new Map([
    ['abraham-family', 'abram'],
    ['family', 'abram'],
    ['house-of-david', 'david'],
    ['levites', 'levi'],
    ['nations', 'noah'],
  ]);
  const person = id || familyHints.get(cluster) || null;
  const ring = !person && ['tribes-12', 'twelve-tribes', 'tribes'].includes(cluster);
  const atlas = !person && !ring && ['atlas', 'atlas-155'].includes(cluster);
  const kings =
    !person &&
    !ring &&
    !atlas &&
    (cluster === 'kings' || q.get('mode') === 'kings' || kingById.has(q.get('king')));
  const selectedKing = kings && kingById.has(q.get('king')) ? q.get('king') : null;
  const requested = royalFilter(q.get('kfilter'));
  const kingsFilter =
    !selectedKing || royalSelection(requested, '').some((r) => r.id === selectedKing) ? requested : 'all';
  const mode = !ring && !atlas && !kings && q.get('mode') === '3d' ? '3d' : '2d';
  const cam = originalCam();
  if (mode === '3d' && !person && (q.get('compare') === 'gospels' || q.get('chapter') === '1')) {
    cam.chapter = 1;
    cam.position = clamp(parseInt(q.get('step') || '1', 10) || 0, 0, 42);
  }
  if (person && q.has('layer')) {
    const groups = layersFor(person);
    if (groups.size > 1 && groups.has(q.get('layer'))) cam.layer = q.get('layer');
  }
  const rawPath = (q.get('atlasPath') || '').split(',').map((s) => known(s.trim()));
  const atlasPath =
    !person &&
    !cam.chapter &&
    (atlas || mode === '3d') &&
    rawPath.length === 2 &&
    rawPath.every(Boolean) &&
    rawPath[0] !== rawPath[1] &&
    route(...rawPath)
      ? rawPath
      : null;
  if (mode === '3d' && !person && !cam.chapter && !atlasPath && /^\d+$/.test(q.get('am') || ''))
    cam.am = clamp(Number(q.get('am')), 0, 4000);
  if (
    mode === '3d' &&
    !person &&
    !cam.chapter &&
    !atlasPath &&
    cam.am == null &&
    q.get('highlight') === 'women'
  )
    cam.women = true;
  const pathStep = atlasPath
    ? clamp((Number.parseInt(q.get('pathStep'), 10) || 1) - 1, 0, people.length - 1)
    : 0;
  const pathVia = atlasPath ? selectedRoute(...atlasPath, q.get('via'))?.key || '' : '';
  const along = atlasPath && readCompanion(atlasPath, pathVia, q.get('along'));
  if (along && mode === '3d')
    Object.assign(
      cam,
      weaveCamera(atlasPath[0], [
        selectedRoute(...atlasPath, pathVia),
        selectedRoute(...atlasPath, companionKey(along)),
      ]),
    );
  return {
    id: person,
    child: branchSteps(person, cam.layer).find((s) => s.id === q.get('child'))?.id || null,
    mode,
    ring,
    atlas,
    kings,
    selectedKing,
    kingsFilter,
    cam,
    atlasPath,
    pathVia,
    along,
    trackB: !!along && q.get('track') === 'b',
    pathStep,
    pathWide: Boolean(atlasPath && q.get('pathView') === 'tree' && route(...atlasPath).length > 1),
    depth: 0,
  };
}
function writeState(push = false) {
  if (!push && history.state?.readingPanel) return;
  if (page) return writePlace(push);
  const url = new URL(location.href);
  const set = (k, v) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
  for (const k of [
    'plate',
    'spot',
    'guide',
    'chapter',
    'birth',
    'mother',
    'plane',
    'order',
    'reveal',
    'reigns',
    'd',
    'map',
    'place',
    'stage',
    'year',
    'pair',
    'family',
    'filter',
    'node',
  ])
    set(k, null);
  set('person', view.id);
  set('child', view.child);
  set(
    'mode',
    view.mode === '3d' ? '3d' : view.kings ? 'kings' : !view.id && !view.ring && !view.atlas ? '2d' : '',
  );
  set('cluster', view.ring ? 'tribes-12' : view.atlas ? 'atlas' : view.kings ? 'kings' : null);
  set('king', view.kings ? view.selectedKing : null);
  set('kfilter', view.kings && view.kingsFilter && view.kingsFilter !== 'all' ? view.kingsFilter : null);
  set('layer', view.cam.layer);
  set('highlight', view.mode === '3d' && !view.id && view.cam.women ? 'women' : null);
  set('am', view.mode === '3d' && !view.id && Number.isInteger(view.cam.am) ? String(view.cam.am) : null);
  set(
    'atlasPath',
    (view.atlas || view.mode === '3d') && view.atlasPath?.length === 2 ? view.atlasPath.join(',') : null,
  );
  set('via', (view.atlasPath && view.pathVia) || null);
  set('along', view.along || null);
  set('track', view.along && view.trackB ? 'b' : null);
  set('pathView', view.atlasPath && view.pathWide ? 'tree' : null);
  set('pathStep', view.atlasPath && view.pathStep ? String(view.pathStep + 1) : null);
  set('story', null);
  set('compare', view.cam.chapter ? 'gospels' : null);
  set('step', view.cam.chapter ? String(view.cam.position ?? 1) : null);
  if (url.searchParams.has('focus')) set('focus', view.id ? book[view.id].uid : null);
  try {
    history[push ? 'pushState' : 'replaceState']({ folio: view }, '', url);
  } catch {
    history[push ? 'pushState' : 'replaceState']({ folio: view }, '');
  }
}
// The outgoing and incoming trees have different geometry. Carry only the selected
// fork's viewport point across the change. Camera offsets never enter the URL or history.
function departingFork(id) {
  if (!id || dialog.open || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return page?.name === 'book' ? orbit?.point(id) : !page && scene?.point(id);
}
function move(data, push = true) {
  const current = page ? null : view.id;
  const target = 'id' in data ? data.id : view.id;
  const same = current && target === current;
  const landing = !same && push && (data.mode || view.mode) === '3d' ? departingFork(target) : null;
  if (current) rememberPanel();
  // Within a family, stay in the chosen workspace. An explicit search starts a fresh card.
  const changeMode = same && data.mode && data.mode !== view.mode;
  const cameras = same ? { ...view.cameras, [view.mode]: view.cam } : {};
  const from = data.fromPanel ? null : same ? view.from : current && target && push && !dialog.open ? current : null;
  const panel =
    changeMode && view.panel?.place === 'read'
      ? { ...view.panel, place: 'split' }
      : same
        ? view.panel
        : target && (data.familyOnly || (from && fullFamily && !view.child))
          ? { place: 'chart' }
          : null;

  if (page) {
    savePlace();
    resetGuide();
    push = true;
  }
  if (view.kings && push) {
    view.royalTop = stage.querySelector('.chronicleList')?.scrollTop || 0;
    writeState();
  }
  const word = dialog.open && dialog.querySelector('.wordStudy');
  if (push && word && data.id) {
    history.replaceState({ folio: view, word: { key: word.dataset.position,
      top: dialog.scrollTop, variants: word.querySelector('details').open } }, '');
  }
  if (dialog.open && modal === 'storybook') {
    history.replaceState(
      {
        folio: view,
        story: dialog.dataset.story,
        scroll: dialog.scrollTop,
        episode: [...dialog.querySelectorAll('details')].findIndex((x) => x.open),
      },
      '',
    );
  }
  if (dialog.open && modal === 'families' && push) {
    history.replaceState(
      {
        folio: view,
        familyIndex: {
          id: branchOwner,
          expanded: !!dialog.querySelector('details[open]'),
          offset: dialog.scrollTop,
          target: data.atlasPath?.join(','),
        },
      },
      '',
    );
  }
  if (
    dialog.open &&
    push &&
    (modal === 'parallel' || (modal === 'journey' && dialog.querySelector('.forkReading')))
  ) {
    const picked = dialog.querySelector('.forkGo [data-atlas-path]').dataset;
    history.replaceState(
      {
        ...history.state,
        fork: {
          pair: picked.atlasPath.split(','),
          key: picked.choice,
          along: picked.along,
          trackB: picked.active === 'b',
          openRefs: [...dialog.querySelectorAll('.weave .edgeReading')].flatMap((el, i) =>
            el.open ? [i] : [],
          ),
          step: Number(picked.atStep) || 0,
          expanded: !!dialog.querySelector('.trailAll[open]'),
          choices: dialog.querySelector('.trailChoices')?.open,
          fromPair: !!dialog.querySelector('.trailCursor :focus'),
          top: dialog.scrollTop,
          target: data.id,
          mode: data.mode,
        },
      },
      '',
    );
  }
  if (dialog.open && modal === 'gospel' && push && !page) {
    history.replaceState(
      {
        folio: view,
        witness: {
          source: dialog.dataset.order === 'source',
          top: dialog.scrollTop,
          step: Number(dialog.dataset.step),
          target: data.id,
        },
      },
      '',
    );
  }
  if (dialog.open && modal === 'thread') {
    history.replaceState(
      { folio: view, thread: Number(dialog.dataset.thread), scroll: dialog.scrollTop },
      '',
    );
  }
  if (push && dialog.open && modal === 'hiddenNames' && data.id) {
    history.replaceState({ folio: view, hiddenReturn: data.id }, '');
  }
  if (dialog.open && modal === 'spread') {
    history.replaceState(
      {
        folio: view,
        sheet: Number(dialog.dataset.sheet),
        scroll: dialog.querySelector('.sheetScroll').scrollLeft,
        listMode: !dialog.querySelector('.sheetMobileList').hidden,
        listTop: dialog.querySelector('.sheetMobileList').scrollTop,
        sheetTop: dialog.scrollTop,
        sheetPerson: data.id,
      },
      '',
    );
  }
  if (dialog.open) dialog.close();
  view = {
    ...view,
    ...data,
    panel,
    from,
    cameras,
    // Geometry belongs to each projection. The selected family belongs to both.
    cam: data.cam || (changeMode
      ? { ...(cameras[data.mode] || originalCam()), layer: view.cam.layer || '' }
      : originalCam()),
    fromPanel: data.fromPanel || (!push && same ? view.fromPanel : null),
    depth: view.depth + Number(push),
  };
  delete view.familyOnly;
  if (!view.child) delete view.branchOrigin;
  if ((!same && !data.child) || (view.child && !branchSteps(view.id, view.cam.layer).some((t) => t.id === view.child)))
    view.child = null;
  if (view.id || view.ring || view.mode === '3d') view.kings = view.atlas = false;
  if (view.atlas) view.kings = false;
  if (!view.kings) {
    view.selectedKing = null;
    view.kingsFilter = 'all';
    view.royalQuery = '';
    view.royalTop = 0;
  }
  if (view.id || view.cam.chapter || (!view.atlas && view.mode !== '3d')) view.atlasPath = null;
  if (!view.atlasPath || (data.atlasPath && data.pathStep == null)) {
    view.pathVia = (view.atlasPath && data.pathVia) || '';
    view.pathStep = 0;
    view.pathMap = false;
  }
  if (!view.atlasPath || (data.atlasPath && push)) {
    view.along = view.atlasPath && readCompanion(view.atlasPath, view.pathVia, data.along);
    view.trackB = !!view.along && !!data.trackB;
  }
  if (!view.atlasPath || (data.atlasPath && push && !data.pathWide)) view.pathWide = false;
  if (!view.atlas) view.atlasThread = false;
  writeState(push);
  draw(true, landing);
}
function back() {
  if (dialog.open) return dialog.close();
  if (!view.depth && view.kings && view.selectedKing) return move({ selectedKing: null }, false);
  if (view.depth) history.back();
  else move({ id: null, ring: false, atlas: false, kings: false, selectedKing: null }, false);
}
addEventListener('popstate', () => {
  if (readingPanels.returned()) return;
  const destination = history.state?.folio;
  const landing =
    destination?.mode === '3d' &&
    !history.state?.study &&
    !history.state?.familyIndex &&
    !destination.cam?.chapter &&
    !destination.atlasPath &&
    !destination.cam?.women &&
    destination.cam?.am == null
      ? departingFork(destination.id || view.id)
      : null;
  if (page) resetGuide();
  if (allowed.includes(history.state?.study?.name)) page = history.state.study;
  if (dialog.open) dialog.close();
  const previous = view.selectedKing;
  view = history.state?.folio || readState();
  draw(true, landing);
  const fork = history.state?.fork;
  if (fork) {
    if (fork.along) {
      weaveOpen(...fork.pair, fork.key, companionKey(fork.along), fork.step, fork.trackB);
      dialog
        .querySelectorAll('.weave .edgeReading')
        .forEach((el, i) => (el.open = fork.openRefs.includes(i)));
    } else pathway(...fork.pair, fork.key, false, fork.step);
    const all = dialog.querySelector('.trailAll');
    if (all) all.open = !!fork.expanded;
    const choices = dialog.querySelector('.trailChoices');
    if (choices && fork.choices !== undefined) choices.open = fork.choices;
    dialog.scrollTop = fork.top;
    const target = fork.target
      ? [
          ...dialog.querySelectorAll(
            fork.along
              ? '.weaveEvidence [data-person]'
              : fork.fromPair || !fork.expanded
                ? '.trailCursor [data-person], .forkReading:not(.trailReading) .forkTrail [data-person]'
                : '.trailAll [data-person]',
          ),
        ].find((el) => el.dataset.person === fork.target)
      : dialog.querySelector(fork.mode === '3d' ? '.forkGo [data-tree-path]' : '.forkGo [data-atlas-path]');
    target?.focus(focusOptions);
    if (
      target &&
      (target.getBoundingClientRect().top < dialog.querySelector('.capline').getBoundingClientRect().bottom ||
        target.getBoundingClientRect().bottom > dialog.getBoundingClientRect().bottom)
    )
      target.scrollIntoView({ block: 'center' });
  }
  const kin = history.state?.kin;
  if (kin && view.id === kin.owner && !reader.hidden && !page) restoreKin(kin);
  if (previous && view.kings && !view.selectedKing) {
    stage.querySelector('[data-king="' + previous + '"]')?.focus();
  }
  const saved = history.state?.familyIndex;
  if (saved && anchors.includes(saved.id) && !page && view.mode === '3d' && !view.id) {
    showBranches(saved.id);
    const group = dialog.querySelector('details');
    if (saved.expanded && group) group.open = true;
    dialog.scrollTop = saved.offset;
    const link = [...dialog.querySelectorAll('[data-tree-path]')].find(
      (el) => el.dataset.treePath === saved.target,
    );
    const target = link || dialog.querySelector('.branchOpen');
    target.focus(focusOptions);
    // A turn of the phone can leave the old scroll offset behind the sticky title.
    const box = target.getBoundingClientRect();
    if (
      box.top < dialog.querySelector('.capline').getBoundingClientRect().bottom + 4 ||
      box.bottom > dialog.getBoundingClientRect().bottom - 6
    ) {
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }
  if (history.state?.word && !page) {
    const { key, top, variants } = history.state.word;
    openWord(key);
    const article = dialog.querySelector('.wordStudy');
    if (article) {
      article.querySelector('details').open = variants;
      article.querySelector('dd button').focus(focusOptions);
      dialog.scrollTop = top;
    }
  }
  if (history.state?.witness && !page) {
    const { source, top, step, target } = history.state.witness;
    gospel(source, step);
    dialog.scrollTop = top;
    const link = [...dialog.querySelectorAll('[data-person]')].find((el) => el.dataset.person === target);
    (link || dialog.querySelector('[data-act=witness-tree]'))?.focus(focusOptions);
  }
  if (history.state?.story) {
    storybook(history.state.story, history.state.episode);
    dialog.scrollTop = history.state.scroll;
  }
  if (Number.isInteger(history.state?.thread)) {
    openThread(history.state.thread);
    dialog.scrollTop = history.state.scroll;
  }
  if (Number.isInteger(history.state?.sheet)) {
    const saved = history.state;
    openSpread(saved.sheet);
    const toggle = dialog.querySelector('.sheetListToggle');
    const inList = saved.listMode && toggle.getClientRects().length;
    if (inList) toggle.click();
    const area = dialog.querySelector(inList ? '.sheetMobileList' : '.sheetScroll');
    if (inList) area.scrollTop = saved.listTop || 0;
    else if (!saved.listMode) area.scrollLeft = saved.scroll || 0;
    dialog.scrollTop = saved.sheetTop || 0;
    const origin = [...area.querySelectorAll('[data-person]')].find(el => el.dataset.person === saved.sheetPerson);
    if (origin) {
      origin.focus(focusOptions);
      origin.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  if (history.state?.hiddenReturn && view.mode === '3d') {
    const target = history.state.hiddenReturn;
    requestAnimationFrame(() => {
      if (history.state?.hiddenReturn !== target || dialog.open) return;
      const more = $('#mast [data-act="hidden-names"]');
      if (more?.dataset.names?.split(',').includes(target)) {
        more.click();
        dialog.querySelector('[data-person="' + target + '"]')?.focus();
      } else {
        stage.querySelector('[data-person="' + target + '"]')?.focus(focusOptions);
      }
    });
  }
  readingPanels.restore();
});
const button = (act, k, name) =>
  '<button data-act="' + act + '" title="' + name + '" aria-label="' + name + '">' + icon(k) + '</button>';
function tint() {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const b = $('[data-act=theme]');
  b.innerHTML = icon(theme === 'light' ? 'moon' : 'sun', 21);
  b.title = theme === 'light' ? 'Тёмная тема' : 'Светлая тема';
  b.setAttribute('aria-label', b.title);
}
let fullFamily = null;
const compactPanel = matchMedia('screen and (max-width: 780px)');
const sheetLayout = matchMedia('screen and (max-width: 780px) and (orientation: portrait)');

function returnButton(id) {
  if (id && view.fromPanel) return '<button class="back" data-act="back" aria-label="Вернуться к схеме · ' +
    escapeHTML(view.fromPanel) + '">' + icon('back') + '<span>К схеме</span></button>';
  const origin = id && known(view.from);
  const link = origin && index.get(id).find(({ id: v, e }) => origin === v && !conflict(e));
  const role = link ? label(link.e, origin) : '';
  const name = origin ? short(origin) : 'Назад';
  const hint = origin
    ? 'Назад · ' + title(origin) + (role ? ' · ' + role + ' · ' + status(link.e) : '')
    : name;
  return (
    '<button class="back" data-act="back" aria-label="' +
    hint +
    '" title="' +
    hint +
    '">' +
    icon('back') +
    '<span>' +
    name +
    (role && role.length <= 6
      ? '<small' + (!verified(link.e) ? ' class="needsReview"' : '') + '>' + role + '</small>'
      : '') +
    '</span></button>'
  );
}

// Store only article UI in the history entry. Shared links still open at the first line.
function rememberPanel() {
  if (pull || page || !view.id || reader.hidden || reader.dataset.name !== view.id) return;
  const open = Array.from(reader.querySelectorAll('details'), (node, i) => (node.open ? i : -1)).filter(
    (i) => i >= 0,
  );
  view.panel = { place: view.panel?.place || 'split', top: reader.scrollTop, open };
  if (history.state?.folio?.id === view.id) history.replaceState({ ...history.state, folio: view }, '');
}
let panelTimer;
function queuePanelSave() {
  clearTimeout(panelTimer);
  const entry = view;
  panelTimer = setTimeout(() => {
    if (entry === view) rememberPanel();
  }, 120);
}
reader.addEventListener('scroll', queuePanelSave);
reader.addEventListener('toggle', queuePanelSave, true);

// The sticky header owns vertical sheet gestures. The article keeps native scrolling
// and the canvas keeps its own orbit/pinch pointer stream. Rebuild only on release.
let pull = null;
function stopPull() {
  const prior = pull;
  pull = null;
  if (prior) {
    $('main').classList.remove('movingSheet');
    reader.style.removeProperty('--pull-height');
    if (prior.dragging) reader.scrollTop = prior.top;
    if (prior.bar.hasPointerCapture(prior.pointer)) prior.bar.releasePointerCapture(prior.pointer);
  }
  return prior;
}
reader.addEventListener('pointerdown', (event) => {
  const bar = event.target.closest('.kinHeader');
  if (pull) stopPull();
  if (!bar || !event.isPrimary || event.button || !sheetLayout.matches) return;
  const rect = reader.getBoundingClientRect();
  pull = {
    pointer: event.pointerId,
    bar,
    start: event.clientY,
    height: rect.height,
    limit: rect.bottom - $('#mast').getBoundingClientRect().bottom,
    top: reader.scrollTop,
    at: event.timeStamp,
    expanded: $('main').classList.contains('readerExpanded'),
  };
});
reader.addEventListener('pointermove', (event) => {
  if (!pull || pull.pointer !== event.pointerId) return;
  const dy = event.clientY - pull.start;
  if (!pull.dragging && Math.abs(dy) < 7) return;
  if (!pull.dragging) {
    pull.dragging = true;
    pull.bar.setPointerCapture(event.pointerId);
    $('main').classList.add('movingSheet');
  }
  reader.style.setProperty('--pull-height', clamp(pull.height - dy, 52, pull.limit) + 'px');
});
reader.addEventListener('pointerup', (event) => {
  if (!pull || pull.pointer !== event.pointerId) return;
  const drag = stopPull();
  if (!drag.dragging) {
    if (event.target === drag.bar && Math.abs(event.clientY - drag.start) < 7)
      setPanel(drag.expanded ? 'split' : 'read');
    return;
  }
  // Pointer capture retargets the ensuing click to the bar, never a button.
  const dy = event.clientY - drag.start;
  const threshold = event.timeStamp - drag.at < 240 ? 26 : Math.min(64, drag.height * 0.2);
  if (dy > threshold) setPanel(drag.expanded ? 'split' : 'chart');
  else if (!drag.expanded && dy < -threshold) setPanel('read');
});
for (const name of ['pointercancel', 'lostpointercapture'])
  reader.addEventListener(name, (event) => {
    if (pull?.pointer === event.pointerId && (name === 'pointercancel' || event.target === pull.bar))
      stopPull();
  });
window.addEventListener('blur', stopPull);

function setPanel(place, focusSwitch = false) {
  if (!view.id) return;
  view.child = null;
  rememberPanel();
  view.panel = { ...view.panel, place };
  writeState();
  draw();
  if (place === 'chart' || focusSwitch) $('.familyView')?.focus(focusOptions);
  $('#status').textContent =
    place === 'chart' ? 'Вся семья' : place === 'read' ? 'Подробности' : 'Семья и карточка';
  if (!reader.hidden) reader.scrollTop = view.panel.top || 0;
}

// Two equally short routes can go through different parents. Choose once
// for an unordered pair so reversing a reading retraces the very same edges.
function readingRoute(a, b) {
  return a === b ? [] : selectedRoute(a, b)?.steps || null;
}
// The same indexed edge drives the names, the citation and both renderers.
function pathReading() {
  if (!view.atlasPath || view.id || view.cam.chapter || (!view.atlas && view.mode !== '3d')) return null;
  const [a, b] = view.atlasPath;
  const options = kinshipOptions(a, b);
  const primary = options.find((p) => p.key === view.pathVia) || options[0];
  const companion = view.along && options.find((p) => p.key === companionKey(view.along));
  const steps = primary?.steps;
  if (!steps?.length) return null;
  const i = clamp(view.pathStep || 0, 0, steps.length - 1);
  const x = i ? steps[i - 1].id : a;
  const { id: y, e } = steps[i];
  return { a, b, steps, i, x, y, e, primary, companion };
}
function passageHeader(r, updating = false) {
  const { a, b, steps, i, x, y, e } = r;
  const nr = steps.length;
  const witness = edgeRef(e);
  const link = (id) =>
    `<button data-person="${id}" aria-label="${title(id)} · ${label(e, id)}"><b>${short(id)}</b><small>${label(e, id)}</small></button>`;
  return `<div class="passage">
 <div class="passHead">
 <button data-walk="reverse" aria-label="Поменять направление" title="Поменять направление">⇄</button>
 <h1><button ${r.companion ? 'data-walk="compare"' : `data-from="${a}" data-to="${b}"`} title="${r.companion ? 'Сравнить пути' : 'Открыть все связи'}">${short(a)} → ${short(b)} ${r.companion ? weaveIcon() : icon('list', 14)}</button></h1>
 <button data-act="clear-atlas-path" aria-label="Закрыть путь">${icon('close', 17)}</button></div>
 ${r.companion && !updating ? weaveTabs(r) : ''}
 <div class="passPair"><button data-walk="prev" aria-label="Предыдущая связь" ${i === 0 ? 'disabled' : ''}>${icon('prev', 19)}</button>
 ${link(x)}<span aria-hidden="true">${e.kind === 'spouse' ? '∞' : '→'}</span>${link(y)}
 <button data-walk="next" aria-label="Следующая связь" ${i === nr - 1 ? 'disabled' : ''}>${icon('next', 19)}</button></div>
 <div class="passKey">${nr < 4 || updating ? `<span>${i + 1} из ${nr}</span>` : `<label class="stepMenu"><span>${i + 1} из ${nr}</span>${icon('list', 15)}${trailSelect(a, steps, i)}</label>`}
 ${nr > 1 ? `<input type="range" min="1" max="${nr}" value="${i + 1}" aria-label="Шаг пути родства" aria-valuetext="${i + 1} из ${nr}, ${short(x)} — ${short(y)}">` : '<i></i>'}
 <button data-walk="proof" title="Основание связи">${witness ? escapeHTML(witness) + ' · ' : ''}${status(e)} ${icon('book', 14)}</button></div></div>`;
}
function passageLine(r) {
  if (r.companion) return weaveLine(r);
  const row = (id) =>
    `<button data-person="${id}" class="linePerson">${portrait(id, 46)}<span><b>${short(id)}</b><small>${homonymHint(id) ? escapeHTML(homonymHint(id)) + ' · ' : ''}${reference(id)}</small></span><i lang="he" dir="rtl">${escapeHTML(book[id].name.he || '')}</i></button>`;
  const edges = r.steps
    .map(({ id, e }, i) => {
      const source = edgeRef(e);
      const verb = e.kind === 'spouse' ? 'Супружество' : interpretation(e) ? 'Толкование' : label(e, id);
      return (
        `<button class="lineEdge ${verified(e) ? '' : 'pending'}" data-segment="${i}" aria-label="${verb}${source ? ' · ' + escapeHTML(source) : ''}${!verified(e) ? ' · На сверке' : ''} · ${short(id)} · Шаг ${i + 1}"><span>${verb}${source ? ' · ' + escapeHTML(source) : ''}</span>${!verified(e) ? '<small>На сверке</small>' : ''}</button>` +
        row(id)
      );
    })
    .join('');
  return (
    '<div class="lineFlow ' + (r.steps.length <= 3 ? 'shortFlow' : '') + '">' + row(r.a) + edges + '</div>'
  );
}
function revealSegment(r) {
  const line = $('#lineage');
  if (!line || !line.offsetWidth) return;
  if (r.companion) return weaveCenter(r, line);
  const edge = line.querySelector('[data-segment="' + r.i + '"]');
  if (!edge) return;
  for (const node of line.querySelectorAll('[aria-current]')) node.removeAttribute('aria-current');
  edge.setAttribute('aria-current', 'step');
  for (const n of [edge.previousElementSibling, edge.nextElementSibling])
    n.setAttribute('aria-current', 'true');
  // A verse, Hebrew spelling or namesake hint can make one row taller.
  // Frame the two actual names, including on the first step after rotation.
  const first = edge.previousElementSibling.querySelector('b').getBoundingClientRect();
  const last = edge.nextElementSibling.querySelector('b').getBoundingClientRect();
  const top = line.getBoundingClientRect().top + line.clientTop;
  line.scrollTop += (first.top + last.bottom - line.clientHeight) / 2 - top;
}

function centerPair(r) {
  revealSegment(r);
  const ids = [r.x, r.y];
  if (scene) {
    stopInertia();
    cancelAnimationFrame(camAnim);
    return scene.followPair(ids);
  }
  if (!lastAtlasOut) return;
  const [a, b] = ids.map((id) => lastAtlasOut.minimapNodes.find((n) => n.id === id));
  if (!a || !b) return;
  const { sw, sh } = atlasMetrics();
  let fit = Math.min((sw - 24) / (Math.abs(a.x - b.x) + 132), (sh - 24) / (Math.abs(a.y - b.y) + 64), 1.5);
  const together = fit >= 0.88;
  let destination = together ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : b;
  if (r.companion) {
    // Include both sides when they fit at reading size. On a wide fork
    // keep the current pair legible and leave the full lines in the rail.
    const extra = trailPair(r.a, r.companion.steps, r.i);
    const group = [a, b, ...lastAtlasOut.minimapNodes.filter((n) => [extra.x, extra.y].includes(n.id))];
    const xs = group.map((n) => n.x),
      ys = group.map((n) => n.y);
    const minX = Math.min(...xs),
      minY = Math.min(...ys),
      maxX = Math.max(...xs),
      maxY = Math.max(...ys);
    const both = Math.min((sw - 24) / (maxX - minX + 132), (sh - 24) / (maxY - minY + 64), 1.5);
    if (both >= 0.88) {
      fit = both;
      destination = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    }
  }
  stage.querySelectorAll('svg.atlas g[data-person]').forEach((node) => {
    const active = ids.includes(node.dataset.person);
    node.parentNode.classList.toggle('onPassage', active);
    node.parentNode.classList.toggle('trackB', active && !!view.trackB);
    node.setAttribute('tabindex', node.dataset.person === r.y ? '0' : '-1');
  });
  view.cam = originalCam();
  jumpToAtlasPoint(destination.x, destination.y, together ? fit : 1.24);
}
function advancePath(position, focus) {
  const old = pathReading();
  if (!old) return;
  view.pathStep = clamp(position, 0, old.steps.length - 1);
  const r = pathReading();
  const range = $('.passKey input');
  const fresh = document.createElement('div');
  fresh.innerHTML = passageHeader(r, true);
  const menu = $('.stepMenu select');
  if (menu) menu.value = r.i;
  // Keep the live range during a drag, including native keyboard interaction.
  $('.passPair').replaceWith(fresh.querySelector('.passPair'));
  $('.passKey button').replaceWith(fresh.querySelector('.passKey button'));
  $('.passKey span').textContent = fresh.querySelector('.passKey span').textContent;
  if (range) {
    range.value = r.i + 1;
    range.setAttribute('aria-valuetext', fresh.querySelector('input').getAttribute('aria-valuetext'));
  }
  centerPair(r);
  writeState();
  $('#status').textContent = [
    r.i + 1 + ' из ' + r.steps.length,
    short(r.x),
    label(r.e, r.x),
    short(r.y),
    label(r.e, r.y),
    status(r.e),
  ].join(' · ');
  if (focus)
    ($('.passPair [data-walk="' + focus + '"]:enabled') || $('.passPair [data-walk]:enabled'))?.focus(
      focusOptions,
    );
}
$('#mast').addEventListener('change', (event) => {
  if (event.target.matches('.stepMenu select')) advancePath(+event.target.value);
});
$('#mast').addEventListener('input', (event) => {
  if (event.target.matches('.passKey input')) advancePath(Number(event.target.value) - 1);
});
function walkAction(action) {
  const r = pathReading();
  if (!r) return;
  if (action === 'compare' && r.companion) {
    const [left, right] = weaveOrder(r);
    return weaveOpen(r.a, r.b, left.key, right.key, r.i, view.trackB);
  }
  if (action === 'wide' && scene && r.steps.length > 1) {
    stopInertia();
    cancelAnimationFrame(camAnim);
    view.pathWide = !view.pathWide;
    scene.setPathWide(view.pathWide);
    writeState();
    $('#status').textContent = view.pathWide
      ? 'Весь путь на древе. Нажмите на линию, чтобы выбрать связь.'
      : 'Текущая пара крупно';
    return;
  }
  if (action === 'map') {
    move({ pathMap: !view.pathMap }, false);
    $('.toggleLine')?.focus(focusOptions);
    return;
  }
  if (action === 'proof')
    return modalOpen(
      'Основание связи',
      personButton(r.x) +
        '<div class="step ' +
        (!verified(r.e) ? 'dashed' : '') +
        '"><b>' +
        label(r.e, r.y) +
        '</b> · ' +
        evidence(r.e) +
        proof(r.e, true) +
        '</div>' +
        personButton(r.y) +
        '<button class="action" data-from="' +
        r.a +
        '" data-to="' +
        r.b +
        '">Весь путь · ' +
        short(r.a) +
        ' → ' +
        short(r.b) +
        '</button>',
      'journey',
    );
  if (action === 'reverse') {
    move({ atlasPath: [r.b, r.a], pathStep: r.steps.length - 1 - r.i, cam: view.cam }, false);
    $('.passHead [data-walk]')?.focus(focusOptions);
    return;
  }
  advancePath(r.i + (action === 'next' ? 1 : -1), action);
}

function draw(changed = false, landing = null) {
  releaseBranch();
  showKinPreview(null);
  stopPull();
  if (page) {
    $('#lineage')?.remove();
    if (dispose) {
      stopInertia();
      cancelAnimationFrame(camAnim);
      dispose();
      dispose = scene = null;
    }
    displayGuide(changed);
    return;
  }
  const { id, mode, ring, atlas, kings, selectedKing } = view;
  const has = id ? index.get(id) : [];
  const keys =
    (has.some((t) => !verified(t.e)) ? '<span class="key pending">Ожидает сверки</span>' : '') +
    (has.some((t) => interpretation(t.e)) ? '<span class="key pending">Толкование</span>' : '') +
    (has.some((t) => t.e.kind === 'legal-parent')
      ? '<span class="key legalKey">Законное отцовство</span>'
      : '') +
    (has.some((t) => t.e.kind === 'spouse') ? '<span class="key married">Супруги</span>' : '');

  const retained = mode === '3d' ? scene?.device : null;
  if (dispose) {
    stopInertia();
    cancelAnimationFrame(camAnim);
    dispose(Boolean(retained));
    dispose = scene = null;
    // The retired canvas still has its intrinsic pixel width. It must leave
    // the grid before the incoming mode measures the available space.
    stage.replaceChildren();
  }
  const space = mode === '3d';
  const showKings = !space && !id && !ring && !!kings;
  const showKingReader = showKings && !!selectedKing;
  document.body.classList.toggle('space', space);
  document.body.classList.toggle('detail', !!id || showKingReader);
  document.body.classList.toggle('kingsMode', showKings);
  document.body.classList.toggle('atlasMode', !space && !id && !ring && !!atlas);
  stage.setAttribute('aria-label', showKings ? 'Цари и пророки' : 'Родословное древо');
  document.body.classList.toggle('branchStudy', !!view.child);
  fullFamily = id && (view.child || view.panel?.place === 'chart') ? id : null;
  const expanded = !!id && !view.child && view.panel?.place === 'read' && compactPanel.matches;
  $('main').classList.toggle('readerExpanded', expanded);
  document
    .querySelectorAll('#modes button')
    .forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        String(showKings ? b.dataset.mode === 'kings' : b.dataset.mode === mode),
      ),
    );
  const readerKey = id || (showKingReader ? 'king:' + selectedKing : '');
  const wasHidden = reader.hidden;
  reader.hidden = !readerKey || Boolean(fullFamily);
  if (!readerKey) reader.replaceChildren();
  // Jacob's text-only group offers two chapter links instead of one.
  // Refresh only across that boundary, using the usual article scroll/details restoration.
  const textMothers = id === 'jacob' && view.cam.layer === 'unknown';
  const changedSources = reader.hasAttribute('data-text-mothers') !== textMothers ||
    (id && reader.dataset.layer !== (view.cam.layer || ''));
  if (readerKey && (changedSources || reader.dataset.name !== readerKey || (id && reader.dataset.mode !== mode))) {
    reader.toggleAttribute('data-text-mothers', textMothers);
    reader.dataset.layer = view.cam.layer || '';
    reader.dataset.mode = mode;
    reader.innerHTML = id ? essay(id) : kingEssay(selectedKing);
    if (id) {
      const blocks = reader.querySelectorAll('details');
      for (const i of view.panel?.open || []) {
        const node = blocks[i];
        if (!node) continue;
        node.dataset.restoring = 'true';
        node.open = true;
      }
    }
    reader.scrollTop = view.panel?.top || 0;
  }
  reader.dataset.name = readerKey;
  if (wasHidden && !reader.hidden && id) reader.scrollTop = view.panel?.top || 0;
  if (id && !reader.hidden) alignBirthLine();
  const expandButton = reader.querySelector('.kinHeader .expandBtn');

  if (expandButton && expandButton.getAttribute('aria-expanded') !== String(expanded)) {
    expandButton.innerHTML = (expanded ? 'Свернуть' : 'Подробнее') + icon('right', 14);
    expandButton.setAttribute('aria-expanded', String(expanded));
    expandButton.setAttribute('aria-label', expanded ? 'Свернуть панель' : 'Развернуть панель');
  }
  const head = id
    ? title(id)
    : showKings
      ? 'Цари и пророки'
      : ring
        ? 'Двенадцать сыновей'
        : !space && atlas
          ? 'Единый атлас · ' + people.length + ' имён'
          : space
            ? view.cam.chapter
              ? 'Матфей и Лука'
              : Number.isInteger(view.cam.am)
                ? 'Современники'
                : view.cam.women
                  ? 'Женщины родословия'
                  : 'Древо поколений'
            : 'От Адама до Христа';
  const tag = id
    ? 'Наведите на имя, чтобы увидеть связь'
    : showKings
      ? 'Израиль и Иудея · Летопись'
      : ring
        ? 'Иаков · Бытие 35'
        : !space && atlas
          ? 'Все ветви родословия'
          : space
            ? view.cam.chapter
              ? 'От Давида до Христа'
              : 'От Адама до Христа'
            : 'Библейская родословная';
  $('#mast').innerHTML =
    (id || ring || (!space && atlas) || showKings ? returnButton(id) : '') +
    (id
      ? '<button class="familyView" data-act="family-view" aria-controls="reader" aria-expanded="' +
        !fullFamily +
        '" title="' +
        (fullFamily ? 'Вернуть описание' : 'Рассмотреть семью на всём поле') +
        '">' +
        icon(fullFamily ? 'book' : 'reset', 17) +
        '<span>' +
        (fullFamily ? 'Карточка' : 'Вся семья') +
        '</span></button>'
      : '') +
    '<div class="eyebrow">' +
    tag +
    '</div><h1>' +
    head +
    '</h1>';
  document.title = head + ' · Родословие';
  let atlasOut = null;
  let activePathIds = null;
  const passage = pathReading();
  const printControl = $('header [data-act="print"]');
  if (printControl) {
    const what = passage ? 'Печать пути родства' : id ? 'Печать семьи · ' + sceneCaption() :
      !space && !ring && !showKings ? 'Печать всей книги · ' + sheets.length + ' листов' : 'Печать · ' + head;
    printControl.title = what;
    printControl.setAttribute('aria-label', what);
  }
  if (passage) {
    view.pathStep = passage.i;
    activePathIds = [passage.a, ...passage.steps.map((s) => s.id)];
    $('#mast').innerHTML = passageHeader(passage);
    document.title = short(passage.a) + ' → ' + short(passage.b) + ' · Родословие';
  }
  $('#lineage')?.remove();
  if (passage && !space) {
    stage.insertAdjacentHTML(
      'afterend',
      '<section id="lineage" aria-label="Линия родства">' + passageLine(passage) + '</section>',
    );
    $('#field').classList.toggle('mapOpen', !!view.pathMap);
  }
  if (view.child) drawBranch();
  else if (id && !expanded) familyKey(id, view.cam);
  const w = stage.clientWidth,
    h = stage.clientHeight;
  // A zoomed portrait plate can clip both outer columns when the phone turns.
  // Remember each pose separately, including on Back from a different person.
  if (id && !space && w && h) {
    const cam = view.cam,
      layout = innerWidth > innerHeight ? 'wide' : 'tall';
    if (cam.layout && cam.layout !== layout) {
      const { x, y, z } = cam;
      Object.assign(cam, cam.otherLayout || { x: 0, y: 0, z: 1 });
      cam.otherLayout = { x, y, z };
    }
    cam.layout = layout;
  }
  if (!space && !id && !ring && atlas && typeof renderFullAtlas === 'function') {
    atlasOut = renderFullAtlas(w || 1200, h || 700, id, view.atlasScroll ? 'scroll' : 'vertical', {
      thread: Boolean(view.atlasThread),
      pathIds: activePathIds,
      companions:
        passage?.companion && weaveOrder(passage).map((path) => [passage.a, ...path.steps.map((s) => s.id)]),
    });
  }
  lastAtlasOut = atlasOut;
  $('#legend').innerHTML =
    space || showKings
      ? ''
      : ring
        ? '<span>Иаков и его сыновья · Быт 35:22–26</span>'
        : atlasOut
          ? '<span class="atlasStats">Имен · ' +
            atlasOut.stats.nodes +
            '</span>' +
            '<button data-act="atlas-fit" class="atlasBtn">Вся схема</button>' +
            '<button data-act="atlas-orient" class="atlasBtn" title="Переключить вертикальный свиток и горизонтальную ленту">' +
            (view.atlasScroll ? 'Свиток ↕' : 'Лента ↔') +
            '</button>' +
            '<button data-act="atlas-thread" class="atlasBtn" aria-pressed="' +
            Boolean(view.atlasThread) +
            '" title="Подсветить линию обетования ко Христу и открыть путеводитель">' +
            'Нить ко Христу' +
            '</button>' +
            (atlasOut.eraTargets || [])
              .map(
                (t) =>
                  '<button class="eraJump" data-jump-x="' +
                  Math.round(t.x) +
                  '" data-jump-y="' +
                  Math.round(t.y) +
                  '" title="' +
                  t.name +
                  '">' +
                  escapeHTML(t.label) +
                  '</button>',
              )
              .join('') +
            '<button data-act="sheets">' +
            icon('book', 16) +
            ' 13 листов</button><button data-act="export-svg">SVG</button>'
          : id
            ? keys
            : '<span class="key">Избранная линия</span><button data-act="sheets" aria-label="Листы. Все ' +
              people.length +
              ' имён на схеме">' +
              icon('book', 16) +
              ' <span class="allSheets">Все ' +
              people.length +
              ' имён на схеме</span><span class="miniSheets">Листы</span></button><button data-act="atlas" class="atlasBtn">Атлас ' +
              people.length +
              '</button><button data-act="info">Условные знаки ' +
              icon('info', 15) +
              '</button>';
  if (passage && !space)
    $('#legend').insertAdjacentHTML(
      'afterbegin',
      '<button class="toggleLine" data-walk="map">' +
        icon('branch', 16) +
        (view.pathMap ? 'Линия родства' : 'Все ветви') +
        '</button>',
    );
  $('#lens').innerHTML =
    (space && !id && !passage && !view.cam.chapter && !Number.isInteger(view.cam.am) && !view.cam.women
      ? '<button class="familyJump" data-act="families" aria-haspopup="dialog">' +
        icon('branch', 17) +
        'Ветви</button>'
      : '') +
    '<div class="lensbar">' +
    (space ? button('left', 'prev', 'Повернуть влево') + button('right', 'next', 'Повернуть вправо') : '') +
    button('minus', 'minus', 'Отдалить') +
    button('plus', 'plus', 'Приблизить') +
    button('reset', 'reset', 'Исходный вид') +
    '</div>';
  const nav = [
    ['home', 'branch', 'Обзор'],
    ['ring', 'ring', 'Сыновья Иакова'],
    ['kings', 'crown', 'Цари'],
    ['gospel', 'book', 'Матфей и Лука'],
    ['path', 'path', 'Найти родство'],
    ['index', 'list', 'Все имена'],
  ];
  $('#chapters').innerHTML = nav
    .map(
      ([a, i, n], k) =>
        '<button data-act="' +
        a +
        '" aria-current="' +
        Boolean(
          !id && !atlas && ((!ring && !showKings && !k) || (ring && k === 1) || (showKings && k === 2)),
        ) +
        '">' +
        icon(i, 20) +
        '<span>' +
        n +
        '</span></button>',
    )
    .join('');
  if (id && !expanded && !space && layersFor(id).size > 1) {
    if (innerWidth <= 780) {
      // Preserve the meaning of dotted lines beside the comparison control.
      const pending = $('#legend .key.pending');
      if (pending) {
        pending.textContent = 'На сверке';
        $('#legend .key.married')?.remove();
      }
    }
    $('#legend').insertAdjacentHTML('afterbegin', layerButton(id, view.cam, w));
  }
  if (passage && !space) revealSegment(passage);
  if ((!w || !h) && !showKings) {
    retained?.destroy();
    if (id && changed && expanded) {
      $('#status').textContent = head;
      reader.querySelector('h2').focus(focusOptions);
    }
    return;
  }
  if (showKings) {
    world = null;
    showChronicle(changed);
  } else if (space) {
    scene = sculpture(
      stage,
      w,
      h,
      id,
      view.cam,
      theme,
      passage ? [passage.x, passage.y] : null,
      landing,
      passage && {
        names: activePathIds,
        steps: passage.steps,
        wide: view.pathWide,
        trackB: view.trackB,
        other: passage.companion && {
          names: [passage.a, ...passage.companion.steps.map((s) => s.id)],
          steps: passage.companion.steps,
        },
      },
      retained,
    );
    dispose = scene.dispose;
    world = null;
  } else {
    let extras = '';
    if (atlasOut) {
      const aw = atlasOut.stats.width,
        ah = atlasOut.stats.height;
      const mw = view.atlasScroll ? 176 : Math.max(54, (168 * aw) / ah);
      const mh = Math.max(40, Math.min(168, Math.round((mw * ah) / Math.max(1, aw))));
      const pathOn = Boolean(activePathIds?.length >= 2);
      const focusActive = pathOn || view.atlasThread;
      const mmMap = pathOn ? new Map((atlasOut.minimapNodes || []).map((n) => [n.id, n])) : null;
      const mmLine = pathOn
        ? '<polyline fill="none" stroke="var(--wine)" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" opacity="0.88" points="' +
          activePathIds
            .map((pid) => mmMap.get(pid))
            .filter(Boolean)
            .map((n) => n.x.toFixed(0) + ',' + n.y.toFixed(0))
            .join(' ') +
          '"/>'
        : '';
      const dots = (atlasOut.minimapNodes || [])
        .map(
          (n) =>
            '<circle cx="' +
            n.x.toFixed(0) +
            '" cy="' +
            n.y.toFixed(0) +
            '" r="' +
            (pathOn && n.inThread ? 46 : n.anchor ? 52 : 24) +
            '" fill="' +
            (pathOn && n.inThread
              ? 'var(--wine)'
              : n.anchor || (view.atlasThread && n.inThread)
                ? 'var(--gold)'
                : 'var(--muted)') +
            '" opacity="' +
            (focusActive && !n.inThread ? '0.22' : '0.88') +
            '"/>',
        )
        .join('');
      extras +=
        '<div id="atlasMinimap" role="region" aria-label="Миникарта Атласа" data-aw="' +
        aw +
        '" data-ah="' +
        ah +
        '" style="width:' +
        mw +
        'px;height:' +
        mh +
        'px"><svg viewBox="0 0 ' +
        aw +
        ' ' +
        ah +
        '" preserveAspectRatio="none" aria-hidden="true">' +
        mmLine +
        dots +
        '</svg><div class="mmViewport"></div></div>';
      if (!passage && view.atlasThread && atlasOut.tour?.length) {
        const ti = clamp(view.atlasTourIdx || 0, 0, atlasOut.tour.length - 1);
        const step = atlasOut.tour[ti];
        extras +=
          '<aside id="atlasTour" aria-label="Вехи Завета">' +
          '<div class="tourTop"><b>' +
          step.title +
          '</b><span>' +
          (ti + 1) +
          ' / ' +
          atlasOut.tour.length +
          '</span><button class="iconbtn" data-act="atlas-thread" aria-label="Закрыть гид">✕</button></div>' +
          '<small>' +
          step.ref +
          '</small><p>' +
          step.text +
          '</p>' +
          '<div class="tourNav">' +
          '<button data-act="tour-prev"' +
          (ti === 0 ? ' disabled' : '') +
          '>‹ Назад</button>' +
          '<button data-person="' +
          step.id +
          '">Карточка</button>' +
          (ti === atlasOut.tour.length - 1
            ? '<button data-person3d="jesus">В 3D-крону</button>'
            : '<button data-act="tour-next">Далее ›</button>') +
          '</div></aside>';
      }
    }
    // The old 3D controls can temporarily widen the grid after a mode
    // change. Use both final dimensions for SVG and HTML portraits.
    const width = stage.clientWidth,
      height = stage.clientHeight;
    stage.innerHTML =
      '<div class="world">' +
      (id
        ? family(width, height, id, view.cam.layer)
        : ring
          ? fan(width, height)
          : atlasOut
            ? atlasOut.svg
            : overview(width, height)) +
      '</div>' +
      extras;
    world = stage.firstElementChild;
    if (view.child) markBranch();
    if (atlasOut) {
      const first = activePathIds?.[0] || atlasOut.tour[view.atlasTourIdx || 0]?.id;
      const target = view.atlasThread || activePathIds ? first : 'abram';
      const nodes = stage.querySelectorAll('svg.atlas g[data-person]');
      nodes.forEach((g) => g.setAttribute('tabindex', g.dataset.person === target ? '0' : '-1'));
      if (passage && (!view.cam.atlasCenter || view.cam.atlasCenter.fit !== atlasMetrics().fit))
        centerPair(passage);
      else if (!view.cam.atlasCenter) {
        const center = atlasOut.minimapNodes.find((n) => n.id === target);
        jumpToAtlasPoint(center.x, center.y, 1.07);
      } else {
        paint();
      }
    } else {
      paint();
    }
  }
  if (changed) {
    if (!view.child) $('#status').textContent = passage ? document.title : head;
    if (view.child) $('.branchWalk [data-person]').focus(focusOptions);
    else if (fullFamily) stage.focus(focusOptions);
    else if (id || showKingReader) reader.querySelector('h2').focus(focusOptions);
    else if (passage) $('.passHead h1 button').focus(focusOptions);
    else stage.focus(focusOptions);
  }
  if (window.scrollX) window.scrollTo(0, window.scrollY);
}
// Keep the full atlas in SVG coordinates. Scaling a single bitmap of the fitted
// tree makes the text illegible and changes the selected branch on rotation.
function atlasMetrics() {
  const { width, height } = lastAtlasOut.stats;
  const sw = stage.clientWidth,
    sh = stage.clientHeight;
  const fit = Math.min(sw / width, sh / height);
  return { width, height, sw, sh, fit };
}
function jumpToAtlasPoint(ax, ay, minScale = 1) {
  if (!lastAtlasOut || !world) return;
  const { width, height, fit, sw, sh } = atlasMetrics();
  if (!fit) return;
  const c = view.cam;
  const scale = clamp(Math.max(c.z * fit, minScale), fit, 2.8);
  c.z = scale / fit;
  c.x = (width / 2 - ax) * scale;
  c.y = (height / 2 - ay) * scale;
  const tour = $('#atlasTour');
  if (tour && sw < 900) c.y -= Math.min(sh / 3, (tour.clientHeight + 20) / 2);
  paint();
  writeState();
}
function paint() {
  const c = view.cam;
  if (scene) scene.paint();
  if (!world) return;
  if (!lastAtlasOut) {
    world.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px) scale(' + c.z + ')';
    return;
  }
  const { width, height, sw, sh, fit } = atlasMetrics();
  if (!fit) return;
  // Preserve the point under the centre of the viewport when the stage resizes.
  if (c.atlasCenter && c.atlasCenter.fit !== fit) {
    const { x, y, scale } = c.atlasCenter;
    c.z = scale / fit;
    c.x = (width / 2 - x) * scale;
    c.y = (height / 2 - y) * scale;
  }
  const scale = fit * c.z;
  c.x = clamp(c.x, (-width * scale) / 2, (width * scale) / 2);
  c.y = clamp(c.y, (-height * scale) / 2, (height * scale) / 2);
  const x = width / 2 - c.x / scale,
    y = height / 2 - c.y / scale;
  c.atlasCenter = { x, y, scale, fit };
  const w = sw / scale,
    h = sh / scale;
  const left = x - w / 2,
    top = y - h / 2;
  world.querySelector('svg.atlas').setAttribute('viewBox', [left, top, w, h].join(' '));
  const vp = $('#atlasMinimap .mmViewport');
  if (vp) {
    const l = Math.max(0, left),
      t = Math.max(0, top);
    vp.style.left = (100 * l) / width + '%';
    vp.style.top = (100 * t) / height + '%';
    vp.style.width = (100 * (Math.min(width, left + w) - l)) / width + '%';
    vp.style.height = (100 * (Math.min(height, top + h) - t)) / height + '%';
  }
}
function zoom(f, px = 0, py = 0) {
  const c = view.cam;
  const atlas2d = Boolean(lastAtlasOut);
  const minZ = atlas2d ? 1 : 0.63;
  const maxZ = atlas2d ? 2.8 / atlasMetrics().fit : 4;
  const z = clamp(c.z * f, minZ, maxZ);
  if (!scene) {
    c.x = px + ((c.x - px) * z) / c.z;
    c.y = py + ((c.y - py) * z) / c.z;
  } else if (arguments.length > 1) scene.zoomAt(px, py, z / c.z);
  c.z = z;
  paint();
  writeState();
}
function personButton(id, prefix = '') {
  const hint = homonymHint(id);
  return (
    '<button class="entry" data-person="' +
    id +
    '"><span>' +
    prefix +
    title(id) +
    '</span><small>' +
    escapeHTML(hint || book[id].first) +
    '</small>' +
    icon('right', 16) +
    '</button>'
  );
}
function evidence(e) {
  const statusClass = conflict(e) || !verified(e) ? 'wait' : interpretation(e) ? 'interpret' : 'checked';
  return '<span class="' + statusClass + '">' + status(e) + '</span>';
}
function relationNature(e) {
  if (e.kind === 'legal-parent') return 'Законное отцовство (не биологическое)';
  if (e.kind === 'spouse') return 'Супружеский союз';
  if (interpretation(e)) return 'Редакционное согласование перечней';
  if (e.evidence.assertion === 'explicit-genealogical-text')
    return 'Порядок имён в родословии. Возможны пропуски поколений.';
  return verified(e)
    ? 'Семейная связь по тексту Писания'
    : e.textualAssertions.length
      ? 'Порядок имён известен. Степень родства ещё проверяется.'
      : 'Основание связи ожидает сверки';
}
function edgeReadings(e, openFirst) {
  const refs = e.evidence.refs;
  const order = [...new Set(e.textualAssertions.flatMap((t) => [t.fromRef, t.toRef]))].filter(
    (ref) => !refs.includes(ref),
  );
  function reading(ref, i) {
    const keys = sources.citations[ref];
    const verses = keys
      .map((key) => {
        const [, words] = sources.passages[key];
        return `<p><sup>${key.split('.')[2]}</sup> ${escapeHTML(words)}</p>`;
      })
      .join('');
    return `<details class="edgeReading"${openFirst && i === 0 ? ' open' : ''}><summary>${escapeHTML(ref)}</summary><blockquote>${verses}<cite>Синодальный перевод</cite></blockquote></details>`;
  }
  return (
    (variantLink(e) ? '<details class="edgeReading"' + (openFirst ? ' open' : '') +
      '><summary>Сопоставить чтения · Быт 10:24 и Лк 3:35–36</summary>' +
      ['GEN.10.24', 'LUK.3.35', 'LUK.3.36'].map(scripture).join('') + '</details>' : '') +
    refs.map(reading).join('') +
    (order.length
      ? '<div class="orderContext">Порядок имён в перечне</div>' +
        order.map((ref, i) => reading(ref, refs.length + i)).join('')
      : '')
  );
}
function proof(e, openFirst = false) {
  const detail = conflict(e)
    ? 'В этом срезе смешаны два Нахора. В Быт 22:20–23 назван брат Авраама. Связь исключена из путей.'
    : variantLink(e) ? variantText : e.note || '';
  const nature = relationNature(e);
  const readings = edgeReadings(e, openFirst);
  return (
    '<div class="proof"><div class="relBasis">' +
    (!verified(e) && !readings && !detail
      ? 'Для этой связи в книге пока не указан стих. Ссылки у имён ведут к первым упоминаниям.'
      : nature) +
    '</div>' +
    (detail && interpretation(e) ? '<p>' + escapeHTML(detail) + '</p>' : '') +
    readings +
    (detail && !interpretation(e) ? '<p>' + escapeHTML(detail) + '</p>' : '') +
    '</div>'
  );
}
function mapBridgeLink(id) {
  if (!explore.loc(id).length) return '';
  return (
    '<button class="action mapBridge" data-guide="explore" data-from="' +
    id +
    '">' +
    'Места семьи' +
    ' ' +
    icon('right', 16) +
    '</button>'
  );
}
// Preserve a relative's reading position across a change of orientation or text size.
function restoreKin(kin) {
  const link = Array.from(reader.querySelectorAll('.familyLinks button')).find(
    (el) => el.dataset.person === kin.target,
  );
  if (!link || !link.closest('.familyLinks').offsetWidth) return;
  const expand = reader.querySelector('.expandBtn');
  if (
    kin.expanded &&
    compactPanel.matches &&
    expand.offsetWidth &&
    !$('main').classList.contains('readerExpanded')
  ) {
    setPanel('read');
  }
  const panel = reader.querySelector('.familyLinks details');
  if (panel && kin.open && !panel.open) {
    panel.dataset.restoring = 'true';
    panel.open = true;
  }
  const start = reader.querySelector('.kinHeader').getBoundingClientRect().bottom;
  const box = link.getBoundingClientRect();
  const limit = reader.getBoundingClientRect().bottom - start - box.height - 4;
  reader.scrollTop += box.top - start - clamp(kin.offset, 0, Math.max(0, limit));
  centerBrother(link);
  link.focus(focusOptions);
  link.classList.add('returnKin');
  link.addEventListener('blur', () => link.classList.remove('returnKin'), { once: true });
}
reader.addEventListener(
  'toggle',
  (event) => {
    const panel = event.target;
    if (!panel.matches('.familyLinks details') || !panel.offsetHeight) return;
    if (panel.dataset.restoring) {
      delete panel.dataset.restoring;
      if (panel.open) return;
    }
    const header = reader.querySelector('.kinHeader');
    if (panel.open)
      reader.scrollTop += panel.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    else reader.scrollTop = 0;
  },
  true,
);
// The birth order here is the same curated sequence as in the circular plate.
// A horizontal list leaves vertical swipes to the article, even at its two ends.
function brothers(id) {
  if (!sons.includes(id)) return '';
  const family = index.get('jacob');
  const stops = sons
    .map((v, i) => {
      const step = family.find((s) => s.id === v && s.e.from === 'jacob' && !conflict(s.e));
      if (!step) return '';
      const n = i + 1,
        current = id === v;
      return (
        '<button data-person="' +
        v +
        '" ' +
        (current ? 'aria-current="true"' : '') +
        ' class="' +
        (verified(step.e) ? '' : 'waiting') +
        '" aria-label="' +
        n +
        '. ' +
        title(v) +
        ' · ' +
        status(step.e) +
        '"><span>' +
        n +
        '</span>' +
        short(v) +
        '</button>'
      );
    })
    .join('');
  return (
    '<div class="birthLine"><div>Сыновья Иакова <span>по порядку рождения</span></div><div class="brothers" role="group" aria-label="Сыновья Иакова по порядку рождения">' +
    stops +
    '</div></div>'
  );
}
function alignBirthLine() {
  const track = reader.querySelector('.brothers');
  if (!track?.clientWidth) return;
  centerBrother(track.querySelector('.returnKin') || track.querySelector('[aria-current]'));
  fadeEnds(track);
}
function fadeEnds(track) {
  track.classList.toggle('moreLeft', track.scrollLeft > 2);
  track.classList.toggle('moreRight', track.scrollLeft + track.clientWidth < track.scrollWidth - 2);
}
reader.addEventListener(
  'scroll',
  (event) => {
    if (event.target.matches('.brothers')) fadeEnds(event.target);
  },
  true,
);
function centerBrother(node) {
  const track = node?.closest('.brothers');
  if (track?.clientWidth)
    track.scrollLeft +=
      node.getBoundingClientRect().left -
      track.getBoundingClientRect().left +
      (node.offsetWidth - track.clientWidth) / 2;
}

function branchEntry(id) {
  const count = branchSteps(id, id === view.id ? view.cam.layer : '').length;
  if (count < 2) return '';
  const text = id === 'jacob' ? 'Сыновья по одному' : 'Связи по одной';
  return `<button class="branchStart" data-act="branch-start" data-owner="${id}">${icon('path', 17)} ${text} · ${count} ${icon('right', 16)}</button>`;
}
function branchSelection() {
  const steps = branchSteps(view.id, view.cam.layer);
  const pos = steps.findIndex((t) => t.id === view.child);
  const { id, e } = steps[pos];
  const family = view.id === 'jacob' && families.find((f) => f.ids.includes(id));
  const role = label(e, view.id);
  const parent = ['Отец', 'Мать'].includes(role) ? role + ' · ' + short(view.id) : short(view.id);
  const context = family ? parent + '   /   Мать · ' + family.name : parent;
  const ref = family ? e.evidence.refs.join(', ') : edgeRef(e);
  return { steps, pos, id, e, family, context, ref, relation: label(e, id) };
}
function drawBranch() {
  const { steps, pos, id, e, context, ref, relation } = branchSelection();
  const arrow = (n) => {
    const next = steps[(pos + steps.length + n) % steps.length];
    const hint = n < 0 ? 'Назад' : 'Вперёд';
    return `<button data-advance="${n}" aria-label="${hint} · ${title(next.id)}" ${steps.length === 1 ? 'disabled' : ''}>
      ${icon(n < 0 ? 'prev' : 'next', 20)}</button>`;
  };
  $('#mast').innerHTML = `<div class="branchWalk">
    <div><button data-act="branch-end">${icon('back', 16)} Семья</button>
    <button data-act="branch-proof" aria-haspopup="dialog">${icon('book', 15)}
    ${ref ? escapeHTML(ref) + ' · ' : ''}${status(e)}</button></div>
    <nav aria-label="Связи по одной">${arrow(-1)}
      <h1><button data-person="${id}" aria-label="Открыть карточку · ${title(id)}">
      <small>${context}</small>
      <span>${short(id)} ${icon('right', 16)}</span>
      <small>${relation} · ${pos + 1} из ${steps.length}</small></button></h1>
      ${arrow(1)}</nav></div>`;
  document.title = sceneCaption() + ' · Родословие';
  $('#status').textContent = [context, relation + ' · ' + short(id),
    (pos + 1) + ' из ' + steps.length, status(e), ref].filter(Boolean).join('. ');
}
function markBranch(root = stage) {
  for (const el of root.querySelectorAll('[data-person],[data-kin-trace]')) {
    const name = el.dataset.person || el.dataset.kinTrace;
    el.classList.toggle('kinPeer', name === view.id || name === view.child);
  }
}
function stepBranch(n) {
  const { steps, pos } = branchSelection();
  view.child = steps[(pos + n + steps.length) % steps.length].id;
  writeState();
  drawBranch();
  if (scene) scene.paint();
  else markBranch();
  const control = $('header [data-act="print"]');
  if (control) {
    control.title = 'Печать семьи · ' + sceneCaption();
    control.setAttribute('aria-label', control.title);
  }
  $('.branchWalk [data-advance="' + n + '"]').focus(focusOptions);
}
// Only edge evidence carries a review decision. The mother's list is a separate reading.
function familyEvidence({ id, e, family }) {
  const maternal = index.get(id).find((t) => t.id === family.key && t.e.kind === 'parent')?.e;
  const row = (who, edge) => [who, edge ? status(edge) : 'По тексту перечисления',
    edge?.evidence.refs.join(', ')].filter(Boolean).join(' · ');
  return [row('Отец · Иаков', e), row('Мать · ' + family.name, maternal)];
}
function familySource(selection) {
  return '<p class="familyVerseLabel">Сыновья Иакова по матерям</p>' + scripture(selection.family.keyVerse);
}
function branchProof() {
  const selection = branchSelection();
  const { id, e, family, relation } = selection;
  modalOpen(short(view.id) + ' → ' + short(id), family
    ? '<div class="edgeParents">' + familyEvidence(selection).map((text) =>
        '<p>' + escapeHTML(text) + '</p>').join('') + '</div>' +
      readingPanels.link('births', id) + familySource(selection) + (verified(e) ? proof(e, false) :
        '<p class="recordNote">Этот стих помогает найти имя в перечне. Связь с Иаковом ещё ожидает редакторской сверки.</p>')
    : '<p>' + relation + ' · ' + status(e) + '</p>' + proof(e, true), 'info');
}
function familyLinks(id, links) {
  const family = links.filter(({ e }) => !conflict(e));
  const parents = family.filter(({ e }) => e.kind !== 'spouse' && e.to === id);
  const partners = family.filter(({ e }) => e.kind === 'spouse');
  const next = family.filter(({ e }) => e.kind !== 'spouse' && e.from === id);
  const birthOrder = id === 'jacob' && next.length > 0 && next.every(({ id: v }) => sons.includes(v));
  if (birthOrder) next.sort((a, b) => sons.indexOf(a.id) - sons.indexOf(b.id));
  const chip = ({ e, id: v }) => {
    const kind = label(e, v),
      name = short(v);
    const description = escapeHTML(
      [kind, book[v].name.ru, homonymHint(v), status(e)].filter(Boolean).join(' · '),
    );
    return `<button data-person="${v}" aria-label="${description}" class="${verified(e) ? '' : 'waiting'}"><small>${kind}</small><b>${name}</b>${icon('right', 13)}</button>`;
  };
  const pair = (items) => (items.length ? `<div class="kinPair">${items.map(chip).join('')}</div>` : '');
  const roles = new Set(next.map(({ e, id: v }) => label(e, v)));
  const heading =
    roles.size === 1 && roles.has('Сын')
      ? 'Сыновья'
      : roles.size === 1 && roles.has('Дочь')
        ? 'Дочери'
        : [...roles].every((x) => ['Сын', 'Дочь'].includes(x))
          ? 'Дети'
          : 'Следующие в родословии';
  return `<nav class="familyLinks" aria-label="Близкие связи · ${short(id)}">
  ${pair(parents)}${brothers(id)}${pair(partners)}
  ${branchEntry(id)}
  ${next.length > 2 ? `<details><summary>${heading} · ${next.length}${birthOrder ? ' по порядку рождения' : ''}</summary>${pair(next)}</details>` : pair(next)}
  <small class="kinKey">${family.some(({ e }) => !verified(e)) ? 'Пунктир — на сверке · ' : ''}Удерживайте имя ${view.mode === '3d' ? 'на дереве' : 'на схеме'}, чтобы увидеть связь</small>
  </nav>`;
}

// A position in the printed list is distinct from a person and from a parent edge.
const differentName = (o) => normalize(o.name) !== normalize(short(o.sourcePersonId));
function openWord(key) {
  const [i, n] = key.split(':').map(Number);
  const items = sequences[i]?.occurrences;
  const o = items?.[n];
  if (!o) return;
  const id = o.sourcePersonId;
  const passage = Object.values(sources.passages).find(([ref]) => ref === o.ref);
  const verse = passage?.[1].split(/(\p{L}+)/gu).map((w) =>
    w === o.sourceForm ? '<mark>' + escapeHTML(w) + '</mark>' : escapeHTML(w)).join('');
  const neighbour = (j, label) => {
    const row = items[j];
    return row ? `<button data-word="${i}:${j}"><small>${label} · ${row.ref}</small>
      <strong>${escapeHTML(row.name)}</strong></button>` : '<span></span>';
  };
  const variants = sequences.flatMap(({ occurrences }, lane) => occurrences.flatMap((row, j) =>
    differentName(row) ? [`<button data-word="${lane}:${j}" ${row === o ? 'aria-current="true"' : ''}>
      <small>${row.ref}</small><span>${short(row.sourcePersonId)}</span>
      <strong>${escapeHTML(row.name)}</strong></button>`] : []));
  const other = { josech_lk: 'joshua_lk', joshua_lk: 'josech_lk',
    shealtiel: 'shealtiel_lk', shealtiel_lk: 'shealtiel' }[id];
  const lane = other && sequences.findIndex((s) => occurrence(s, other));
  const alt = lane >= 0 && occurrence(sequences[lane], other);
  const compare = alt ? `<button class="wordCompare" data-word="${lane}:${sequences[lane].occurrences.indexOf(alt)}">
    Другая запись · ${alt.ref} «${escapeHTML(alt.sourceForm)}» ${icon('right', 14)}</button>` : '';
  modalOpen(o.ref, `<article class="wordStudy" data-position="${i}:${n}">
    <div class="caps">Синодальный перевод</div>
    <blockquote>${verse || 'Текст стиха недоступен'}</blockquote>
    <dl><div><dt>В перечне</dt><dd>${escapeHTML(o.name)}</dd></div>
      <div><dt>В карточке</dt><dd><button data-person="${id}">${title(id)} ${icon('right', 14)}</button></dd></div></dl>
    ${sources.supplement.includes(id) ? '<small>Греческая форма имени ожидает сверки.</small>' : ''}
    ${compare}
    <div class="wordProgress">${i ? 'Лука' : 'Матфей'} · ${n + 1} из ${items.length} · по порядку текста</div>
    <nav aria-label="Соседние имена в тексте">${neighbour(n - 1, '← Ранее')}${neighbour(n + 1, 'Далее →')}</nav>
    <details><summary>Различия имён · ${variants.length}</summary>
      <small>Здесь сопоставлены названия из двух списков проекта. Причину каждого различия нужно сверять отдельно.</small>
      <div class="wordTable"><div><span>Стих</span><span>Карточка</span><span>Перечень</span></div>
      ${variants.join('')}</div></details>
    </article>`, 'info');
}
function essay(id) {
  const p = book[id],
    he = p.name.he || p.name.greek;
  const links = index
    .get(id)
    .slice()
    .sort((a, b) => Number(a.e.from === id) - Number(b.e.from === id));
  const body = reading(id);
  const sequence = sequences.map((line) => occurrence(line, id)).filter(Boolean);
  const gospelEntries = sequences
    .map((line, i) => {
      const occ = occurrence(line, id);
      if (!occ) return '';
      return `<button class="witnessRow" data-word="${i}:${line.occurrences.indexOf(occ)}">
        <b>${escapeHTML(occ.ref)}</b><span>«${escapeHTML(occ.sourceForm)}»
        ${differentName(occ) ? '<small>В перечне · ' + escapeHTML(occ.name) + '</small>' : ''}</span>
        ${icon('book', 17)}</button>`;
    })
    .filter(Boolean)
    .join('');
  const mt = p.chronology?.mt;
  const revLinks = links.filter(({ e }) => verified(e)).length;
  const hint = homonymHint(id);
  return (
    '<div class="capline kinHeader"><span class="caps">О человеке</span><button class="kinHome" data-act="home">' +
    icon('branch', 17) +
    ' Всё древо</button><button class="expandBtn" data-act="reader-expand" aria-label="Развернуть панель" aria-expanded="false">Подробнее' +
    icon('right', 14) +
    '</button><button class="iconbtn" data-act="back" aria-label="Вернуться">' +
    icon('back') +
    '</button></div>' +
    familyLinks(id, links) +
    '<h2 tabindex="-1">' +
    title(id) +
    '</h2>' +
    (hint ? '<div class="homonymBadge">' + escapeHTML(hint) + '</div>' : '') +
    (he
      ? '<div class="original">' +
        (p.name.he
          ? '<span lang="he" dir="rtl">' + escapeHTML(p.name.he) + '</span>'
          : '<span lang="grc">' +
            escapeHTML(p.name.greek) +
            '</span>' +
            (sources.supplement.includes(id) ? '<small>Греческая форма · ожидает сверки</small>' : '')) +
        '</div>'
      : '') +
    '<div class="kinStats"><span>Связей: <b>' +
    links.length +
    '</b></span><span>Сверено: <b>' +
    revLinks +
    '/' +
    links.length +
    '</b></span>' +
    (sequence.length ? '<span>Евангелия: <b>' + sequence.length + '</b></span>' : '') +
    '</div>' +
    '<button class="pairLink" data-guide="explore" data-from="' +
    id +
    '" data-compare="' +
    (view.from !== id && Object.hasOwn(book, view.from) ? view.from : '') +
    '">' +
    icon('path', 17) +
    ' Сравнить с другим человеком ' +
    icon('right', 14) +
    '</button>' +
    sourceStudy(id) +
    '<p class="story">' +
    escapeHTML(body) +
    '</p><p class="refs">' +
    escapeHTML(readingRef(id)) +
    '</p>' +
    readingPanels.person(id) +
    (gospelEntries
      ? '<div class="witnessBox"><div class="caps">Упоминание в Евангелиях</div>' +
        gospelEntries +
        (sequence.length === 2 ? '<small>Встречается в обоих перечнях</small>' : '') +
        '</div>'
      : '') +
    royalWitness(id) +
    (id === 'jeconiah' || id === 'jehoiakim'
      ? '<p class="witnessBox">В Синодальном переводе Мф 1:11 Иоаким стоит между Иосией и Иехонией. Ср. 1 Пар 3:15–16.</p>'
        : '') +
    (episodes[id]
      ? '<button class="storyLink" data-story="' +
        id +
        '">' +
        icon('book', 18) +
        ' Читать историю ' +
        icon('right', 16) +
        '</button>'
      : '') +
    (mt?.lifespan ? '<p class="chrono">Лет жизни по масоретскому тексту · ' + mt.lifespan + '</p>' : '') +
    (id === 'jacob'
      ? '<button class="action" data-act="ring">Круг двенадцати сыновей ' + icon('ring') + '</button>'
      : '') +
    '<button class="action" data-mode="' +
    (view.mode === '3d' ? '2d' : '3d') +
    '">' +
    (view.mode === '3d' ? 'Схема семьи (2D)' : 'Семья на 3D-древе') +
    ' ' +
    icon(view.mode === '3d' ? 'branch' : 'cube') +
    '</button>' +
    '<button class="action" data-sheet="' +
    sheets.findIndex((s) => s.cells.has(id)) +
    '">Открыть на полном листе ' +
    icon('book') +
    '</button>' +
    '<button class="action" data-act="path">Проследить родство ' +
    icon('path') +
    '</button>' +
    (view.mode === '2d'
      ? '<button class="action" data-act="export-svg">Экспорт схемы в SVG ' + icon('print') + '</button>'
      : '<button class="action" data-act="export-png">Сохранить 3D-вид в PNG ' +
        icon('print') +
        '</button>') +
    mapBridgeLink(id) +
    '<h3>Семейные связи</h3>' +
    links
      .map(
        ({ id: b, e }) =>
          '<div class="kin">' +
          personButton(b, '<em>' + label(e, b) + '</em>') +
          '<details><summary>' +
          evidence(e) +
          ' · основание</summary>' +
          proof(e) +
          '</details></div>',
      )
      .join('') +
    (sequence.length
      ? '<button class="action" data-act="gospel">В евангельских перечнях ' + icon('book') + '</button>'
      : '') +
    (p.disputed?.positions?.length
      ? '<details><summary>Разные толкования</summary>' +
        p.disputed.positions
          .map((x) => '<p>' + escapeHTML(x.view) + ' ' + escapeHTML(x.evidence) + '</p>')
          .join('') +
        '</details>'
      : '')
  );
}
function modalOpen(label, html, type) {
  modal = type;
  dialog.className = type;
  dialog.innerHTML =
    '<div class="capline"><h2 id="modalHeading">' +
    label +
    '</h2><button class="iconbtn" data-act="close" aria-label="Закрыть">' +
    icon('close', 22) +
    '</button></div><div class="scroll">' +
    html +
    '</div>';
  if (!dialog.open) {
    dialog.showModal();
  }
  dialog.scrollTop = 0;
  dialog.querySelector('input,button[data-act=close]')?.focus(focusOptions);
}
function search(path = false, all = false, from = view.id || 'abram', picker = null) {
  const dates = new Map(research.dates.map((r) => [r[0], r.slice(1)]));
  const choosing = Boolean(picker);

  const placeholder = path ? 'К кому провести путь?' : 'Имя или место Писания';
  let activeFilter = 'all';
  let showAll = all;
  let activeIdx = -1;
  const gospelSet = new Set(sequences.flatMap((s) => sequenceIds(s)));
  const pendingSet = new Set(
    people.filter((p) => index.get(p.id).some((t) => !verified(t.e))).map((p) => p.id),
  );
  modalOpen(
    picker?.heading || (path ? 'Проследить родство' : all ? 'Указатель имён' : 'Поиск по родословию'),
    (choosing
      ? '<div class="filterPills" role="group" aria-label="Список имён"><button data-filter="all" aria-pressed="true">Все имена</button><button data-filter="dated" aria-pressed="false">С датами</button></div>'
      : path
        ? '<div class="route-start">От кого <button data-change="' +
          from +
          '">' +
          short(from) +
          ' · изменить</button></div>' +
          (from === 'abram'
            ? '<div class="pathExamples"><span>Проследить путь</span><button data-tree-path="abram,jacob">До Иакова</button><button data-tree-path="abram,david">До Давида</button></div>'
            : '')
        : '<label class="searchScope"><span>Раздел</span><select aria-label="Где искать">' +
          [
            ['all', 'Книга родов · ' + people.length],
            ['royal', 'Цари и пророки'],
            ['register', 'Справочник · ' + register.length],
            ['story', 'Истории · ' + Object.keys(episodes).length],
            ['gospel', 'Евангелия · ' + gospelSet.size],
            ['pending', 'Есть связи на сверке · ' + pendingSet.size],
          ]
            .map(([value, caption]) => '<option value="' + value + '">' + caption + '</option>')
            .join('') +
          '</select></label>') +
      '<input id="searchComboInput" type="search" role="combobox" aria-expanded="true" aria-controls="results" aria-label="' +
      placeholder +
      '" placeholder="' +
      placeholder +
      '" autocomplete="off" enterkeyhint="search"><div class="nameCount" role="status"></div><div id="results"></div>',
    path ? 'journey' : 'search',
  );
  const input = dialog.querySelector('#searchComboInput');
  const container = input.parentElement;
  const count = container.querySelector('.nameCount');
  container.classList.add('nameFinder');
  const panel = document.createElement('div');
  panel.className = 'lookupBar';
  container.prepend(panel);
  const fromLabel = container.querySelector('.route-start');
  if (fromLabel) panel.append(fromLabel);
  panel.append(input);
  const matchFilter = (id) =>
    activeFilter === 'all' ||
    (activeFilter === 'dated' && dates.has(id)) ||
    (activeFilter === 'story' && Boolean(episodes[id])) ||
    (activeFilter === 'gospel' && gospelSet.has(id)) ||
    (activeFilter === 'pending' && pendingSet.has(id));
  const render = () => {
    activeIdx = -1;
    input.removeAttribute('aria-activedescendant');
    const list = $('#results');
    list.setAttribute('role', 'listbox');
    const raw = input.value.trim();
    const qVal =
      raw.replace(/[,，«»()]/gu, ' ').replace(/[\s\p{P}]+$/gu, '').trim().replace(/\s+/gu, ' ') || raw;
    container.scrollTop = 0;
    count.hidden = true;
    input.dataset.ambiguous = '';
    const examples = dialog.querySelector('.pathExamples');
    if (examples) examples.hidden = Boolean(qVal);

    if (!path && ['royal', 'register'].includes(activeFilter)) {
      const royal = activeFilter === 'royal';
      const q = normalize(qVal);
      const hits = royal
        ? royalSelection('all', q).map((r) => [r.label, r.realm + ' · ' + spanBC(r), false, r.id])
        : register.filter(([name, ref]) => normalize(name + ' ' + ref).includes(q));
      const heading = document.createElement('p');
      if (!q || hits.length !== 1) input.dataset.ambiguous = 'true';
      heading.className = 'registerHint';
      heading.setAttribute('role', 'presentation');
      heading.textContent =
        (royal
          ? 'Хронология атласа · '
          : 'Исследовательский справочник. Указано первое упоминание. Родственные связи доступны только для имён из книги. Найдено · ') +
        hits.length +
        (hits.length > 100 ? ' · Уточните запрос, показаны первые 100' : '');
      list.replaceChildren(heading);
      hits.slice(0, 100).forEach(([name, ref, review, key], idx) => {
        const b = document.createElement('button');
        b.className = 'entry';
        b.id = 'sr-opt-' + idx;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', 'false');
        if (key) b.dataset[royal ? 'king' : 'person'] = key;
        else b.dataset.reference = String(register.indexOf(hits[idx]));
        b.innerHTML =
          '<span>' +
          escapeHTML(name) +
          '</span><small>' +
          escapeHTML(ref) +
          (review ? ' · Имя на сверке' : '') +
          '</small>' +
          icon('right', 16);
        list.append(b);
      });
      return;
    }
    const positions = gospelQuery(qVal);
    const results = findPeople(qVal).filter((p) => (!path || p.id !== from) && matchFilter(p.id));
    const items =
      !all && !qVal && activeFilter === 'all' && !showAll
        ? [
            ...new Set([...anchors, 'ruth', 'moses', 'mary', 'joseph_nt', 'aaron', 'judah', 'solomon']),
          ].filter((x) => !path || x !== from)
        : results.map((p) => p.id);
    const quick = !qVal && !all && !showAll && activeFilter === 'all';
    if (choosing && !qVal && activeFilter === 'dated')
      items.sort((a, b) => dates.get(a)[0] - dates.get(b)[0]);
    else if (choosing && !qVal) items.sort((a, b) => book[a].name.ru.localeCompare(book[b].name.ru, 'ru'));
    // Match only the current result set. A unique full name or alias has
    // priority over a prefix. A partial name cannot silently choose a namesake.
    const query = normalize(qVal);
    const allowed = new Set(items);
    const matches = query ? searchablePeople.filter(({ p }) => allowed.has(p.id)) : [];
    const exact = matches.filter(({ primary, forms }) => primary === query || forms.includes(query));
    const prefixes = exact.length
      ? exact
      : matches.filter(({ forms }) => forms.some((name) => name.startsWith(query)));
    const direct = new Set(prefixes.map(({ p }) => p.id));
    if (direct.size) items.sort((a, b) => Number(direct.has(b)) - Number(direct.has(a)));
    const ambiguous = direct.size > 1 || (query && !direct.size && items.length > 1);
    count.hidden = false;
    const caption = ambiguous
      ? 'Выберите нужное имя · ' + (direct.size || items.length)
      : quick
        ? 'Быстрый переход'
        : 'Найдено · ' + items.length;
    count.textContent = caption;
    // A name can exist in the full index even when only one person
    // has a connected card in this particular slice.
    const extra = activeFilter === 'all' && query
      ? register.filter(([name, , , id]) => !id && normalize(name) === query) : [];
    const uniqueVerse = positions?.length === 1 && items.length === 1;
    const onlyReference = !path && !choosing && !items.length && extra.length === 1;
    if (!onlyReference && ((!uniqueVerse && direct.size !== 1) || extra.length)) input.dataset.ambiguous = 'true';
    list.replaceChildren();
    const fragment = document.createDocumentFragment();
    items.forEach((id, idx) => {
      const b = document.createElement('button');
      b.className = 'entry';
      b.id = 'sr-opt-' + idx;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', 'false');
      if (path) {
        b.dataset.from = from;
        b.dataset.to = id;
      } else b.dataset.person = id;
      if (direct.size && idx === direct.size) {
        const more = document.createElement('p');
        more.className = 'nameCount';
        more.setAttribute('role', 'presentation');
        more.textContent = 'Другие совпадения в записях';
        fragment.append(more);
      }
      const person = book[id],
        hint = homonymHint(id);
      const ref = /\d+:\d+/.test(hint) ? '' : person.first;
      const date = dates.get(id);
      const match = nameRows.find((o) => o.sourcePersonId === id &&
        [o.sourceForm, o.name].some((word) => normalize(word) === query));
      const form = positions?.find(o => o.sourcePersonId === id) || (match && normalize(short(id)) !== query ? match :
        query && normalize(short(id)) === query && nameRows.find((o) => o.sourcePersonId === id && normalize(o.name) !== query));
      const info = (form && 'В стихе «' + form.sourceForm + '» · ' + form.ref) || hint || person.name.altName || person.name.birthName || '';

      const verse = lukeLocations.has(id) && hint === lukeLocations.get(id) ? hint.split(' · ')[0] : ref;
      const context = verse && info.startsWith(verse + ' · ') ? info.slice(verse.length + 3) : info;
      b.classList.add('nameEntry');
      const detail = choosing && date ? date.filter((n) => n != null).join('–') + ' AM' : form ? '' : verse;
      b.innerHTML =
        '<span><b>' +
        short(id) +
        '</b>' +
        (context ? '<small>' + escapeHTML(context) + '</small>' : '') +
        '</span>' +
        (detail ? '<em>' + escapeHTML(detail) + '</em>' : '') +
        icon('right', 15);
      if (choosing) {
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          picker.choose(id);
        });
      }
      fragment.append(b);
    });
    const mother = activeFilter === 'all' && families.find((f) => !f.key && normalize(f.name) === query);
    if (!path && !choosing && (extra.length || mother)) {
      const offer = (name, hint, data) => {
        const b = document.createElement('button');
        b.className = 'entry';
        b.id = 'sr-opt-' + fragment.querySelectorAll('.entry').length;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', 'false');
        Object.assign(b.dataset, data);
        b.innerHTML = '<span>' + escapeHTML(name) + '</span><small>' + escapeHTML(hint) + '</small>' + icon('right', 16);
        fragment.append(b);
      };
      // A reference-only exact name outranks a partial match in prose.
      const related = document.createDocumentFragment();
      if (!direct.size) related.append(...fragment.childNodes);
      for (const row of extra) {
        if (row[0] === 'Дина' && row[1] === sources.passages['GEN.30.21'][0])
          offer(row[0], row[1] + ' · Схема «Дети Иакова»', { rp: 'births', rpKey: 'dinah' });
        else offer(row[0], row[1] + ' · Только в указателе', { reference: register.indexOf(row) });
      }
      if (mother) offer(mother.name, sources.passages[mother.keyVerse][0] + ' · Сыновья Иакова', { guide: 'sons', from: mother.ids[0] });
      if (related.childNodes.length) {
        const heading = document.createElement('p');
        heading.className = 'nameCount';
        heading.setAttribute('role','presentation');
        heading.textContent = 'Другие совпадения';
        fragment.append(heading, related);
      }
      fragment.querySelectorAll('.entry').forEach((el,i) => el.id = 'sr-opt-' + i);
      const total = fragment.querySelectorAll('.entry').length;
      count.textContent = total === 1 ? 'Найдена одна запись' : 'Выберите запись · ' + total;
    } else if (extra.length && direct.size) {
      count.textContent = 'Есть тёзка вне схемы. Выберите имя для пути';
    } else if (!items.length) fragment.append('Совпадений нет. Попробуйте часть имени.');
    list.append(fragment);
  };
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && activeIdx < 0 && input.dataset.ambiguous) {
      e.preventDefault();
      e.stopPropagation();
      count.hidden = false;
      count.textContent = 'Уточните имя или выберите строку в списке';
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const opts = [...dialog.querySelectorAll('#results .entry')];
    if (!opts.length) return;
    e.preventDefault();
    activeIdx =
      e.key === 'ArrowDown'
        ? (activeIdx + 1) % opts.length
        : activeIdx <= 0
          ? opts.length - 1
          : activeIdx - 1;
    opts.forEach((o, k) => {
      const on = k === activeIdx;
      o.classList.toggle('isKeyboardActive', on);
      o.setAttribute('aria-selected', String(on));
    });
    const cur = opts[activeIdx];
    if (cur) {
      input.setAttribute('aria-activedescendant', cur.id);
      cur.scrollIntoView({ block: 'nearest' });
      const overlap = panel.getBoundingClientRect().bottom + 4 - cur.getBoundingClientRect().top;
      if (overlap > 0) container.scrollTop -= overlap;
    }
  });
  dialog.querySelectorAll('.filterPills button').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      if (activeFilter === 'all') showAll = true;
      dialog
        .querySelectorAll('.filterPills button')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      render();
    });
  });
  dialog.querySelector('.searchScope select')?.addEventListener('change', (ev) => {
    activeFilter = ev.target.value;
    showAll = true;
    render();
  });
  input.addEventListener('input', render);
  render();
  input.focus();
}
// The miniature index uses the very same edges and status labels as the paired reading.
let branchOwner = 'noah';
function showBranches(id = branchOwner) {
  if (!anchors.includes(id)) return;
  branchOwner = id;
  const tabs = anchors
    .map(
      (k) =>
        `<button data-family="${k}" aria-pressed="${id === k}">${portrait(k, 26)}<span>${k === 'jesus' ? 'Христос' : short(k)}</span></button>`,
    )
    .join('');
  modalOpen(
    'Ветви древа',
    `<div class="branchTabs" role="group" aria-label="Выберите семью">${tabs}</div><div class="branchOutline" aria-live="polite"></div>`,
    'families',
  );
  renderBranch(id);
}
function renderBranch(id) {
  if (modal !== 'families' || !anchors.includes(id)) return;
  branchOwner = id;
  dialog
    .querySelectorAll('[data-family]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.family === id)));
  const list = index.get(id).filter(({ e }) => !conflict(e));
  const relatives = list.filter(({ e }) => e.kind === 'spouse' || e.to === id);
  const children = list.filter(({ e }) => e.kind !== 'spouse' && e.from === id);
  const order = { jacob: sons, adam: ['cain', 'abel', 'seth'], noah: ['shem', 'ham', 'japheth'] }[id];
  if (order) children.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const fold = id === 'jacob' && children.length > 4 && children.every(({ id: k }) => sons.includes(k));
  const links = (items) =>
    items
      .map(({ id: k, e }) => {
        const role = label(e, k);
        const pair = e.kind === 'spouse' ? [id, k] : [e.from, e.to];
        const hint = [role, book[k].name.ru, status(e), 'Показать связь'].join(' · ');
        return `<button data-tree-path="${pair.join(',')}" aria-label="${escapeHTML(hint)}" class="${verified(e) ? '' : 'waiting'}"><span>${role}</span><b>${short(k)}</b>${icon('right', 13)}</button>`;
      })
      .join('');
  dialog.querySelector('.branchOutline').innerHTML =
    `<button class="branchOpen" data-person="${id}"><b>${short(id)}</b><span>Вся семья ${icon('right', 15)}</span></button>
   ${branchEntry(id)}<div class="branchPairs">${links(relatives)}${fold ? '' : links(children)}</div>
   ${fold ? `<details><summary>Сыновья · ${children.length} по порядку рождения</summary><div class="branchPairs">${links(children)}</div></details>` : ''}
   <p>Выберите имя, чтобы увидеть связь на древе.${list.some(({ e }) => !verified(e)) ? ' Пунктиром отмечены связи, ожидающие сверки.' : ''}</p>`;
  dialog.scrollTop = 0;
}
function chooseLayer() {
  const groups = layersFor(view.id);
  const total = [...groups.values()].flat().length;
  const jacob = view.id === 'jacob';
  const options = [...groups]
    .sort(([a], [b]) => layerRank(a) - layerRank(b))
    .map(([key, ids]) => {
      const selected = view.cam.layer === key;
      const label = layerName(key, view.id);
      // The graph and the list in Genesis are separate witnesses. Text-only
      // mothers explain the gap without creating any inferred parent edges.
      const ordered = jacob ? [...ids].sort((a, b) => sons.indexOf(a) - sons.indexOf(b)) : ids;
      const notes = jacob && key === 'unknown'
        ? families.filter((f) => !f.key && f.ids.some((id) => ids.includes(id)))
        : [];
      const names = notes.length && ordered.every((id) => notes.some((f) => f.ids.includes(id)))
        ? notes.map((f) => '<span class="witness">' + f.name + ' · ' +
            f.ids.filter((id) => ids.includes(id)).map(short).join(', ') +
            ' <small>Быт 35:' + f.keyVerse.split('.').pop() + '</small></span>').join('')
        : '<span>' + ordered.map(short).join(', ') + '</span>';
      return '<button class="layerChoice" data-layer="' + key + '" aria-pressed="' + selected +
        '"><strong>' + label + '</strong><b>' + ids.length + ' из ' + total +
        '</b><i aria-hidden="true" style="--share:' + (100 * ids.length / total) +
        '%"></i>' + names + '</button>';
    })
    .join('');
  modalOpen(
    jacob ? 'Сыновья Иакова' : 'Дети по второму родителю',
    '<p>Выберите ветвь. Она останется открытой и в 2D, и в 3D.</p>' +
      (view.child ? '' : branchEntry(view.id)) + options +
      '<button class="action" data-layer="">Показать всех ' + icon('branch') + '</button>' +
      (groups.has('unknown')
        ? '<p class="recordNote">' + (jacob
          ? 'Валла и Зелфа названы в Быт 35:25–26. В дереве для них пока нет отдельных записей. Четверо сыновей собраны здесь по тексту.'
          : '«Нет записи» означает, что в данных проекта нет связи со вторым родителем.') + '</p>'
        : '') +
      (jacob
        ? sonsEntry('Четыре матери · Быт 35:23–26', 'action')
        : ''),
    'info',
  );
}
function describeKinship(a, b, path) {
  if (crossedReadings(path)) return 'Путь соединяет разные чтения. ' + variantText;
  let down = 0,
    up = 0,
    spouses = 0,
    legal = 0,
    interp = 0,
    prev = a;
  for (const step of path) {
    const e = step.e;
    if (e.kind === 'spouse') spouses++;
    else if (e.from === prev) down++;
    else up++;
    if (e.kind === 'legal-parent') legal++;
    if (interpretation(e)) interp++;
    prev = step.id;
  }
  const notes = [];
  if (legal) notes.push('законное отцовство');
  if (interp) notes.push('толкование');
  if (spouses) notes.push('супружество');
  if (path.some(({ e }) => !verified(e))) notes.push('есть связи на сверке');
  if (
    path.length === 2 &&
    path[0].e.from === path[1].e.from &&
    path.every(({ e }) => e.kind === 'parent' && ['Отец', 'Мать'].includes(label(e, e.from)))
  ) {
    const parent = path[0].e.from;
    return [book[parent].gender === 'f' ? 'Общая мать' : 'Общий отец', book[parent].name.ru, ...notes].join(' · ');
  }
  if (spouses === 2 && path.length === 2) {
    const through = path[0].id;
    return [book[through].gender === 'm' ? 'Общий муж' : 'Общая жена', short(through),
      ...notes.filter((note) => note !== 'супружество')].join(' · ');
  }
  const summary =
    down && up ? 'Через разные ветви' : down ? 'Вниз по перечню' : up ? 'Вверх по перечню' : 'Семейная связь';
  return [summary, ...notes].join(' · ');
}
// Both visual readings use the same textual positions as the spatial comparison.
function recordsFromDavid() {
  return sequences.map((line, i) => {
    const entries = [...line.occurrences];
    if (i) entries.reverse();
    return entries.slice(entries.findIndex((x) => x.sourcePersonId === 'david'));
  });
}
function witnessFigure(lines, step) {
  const sources = ['Матфей', 'Лука'];
  const names = [];
  const strokes = lines
    .map((items, i) => {
      const k = Math.round((step * (items.length - 1)) / (lines[1].length - 1));
      const selected = items[k];
      names.push(
        `<button data-person="${selected.sourcePersonId}"><small>${sources[i]} · ${k + 1} из ${items.length}</small><b>${escapeHTML(selected.name)}</b><span>${escapeHTML(selected.ref)}</span></button>`,
      );
      // Separate the two branches between the recorded common IDs. A mark denotes an entry.
      const joseph = items.findIndex((o) => o.sourcePersonId === 'joseph_nt');
      const points = items.map((_, j) => {
        const u = Math.min(j / joseph, 1);
        const x = j > joseph ? 382 : 18 + 322 * u;
        const y = 57 + (i ? 1 : -1) * 36 * Math.sin(Math.PI * u) ** 0.61;
        return [x, y].map((n) => n.toFixed(2));
      });
      const path = 'M' + points.map((p) => p.join(' ')).join('L');
      return `<g class="strand${i}"><path d="${path}" stroke="currentColor" stroke-width="2.6" fill="none"/>${points
        .map(([x, y], j) => {
          const shared = j === 0 || j >= joseph;
          if (shared && i === 1 && j !== k) return '';
          return `<circle cx="${x}" cy="${y}" r="${shared ? 5.4 : 2.55}" fill="${shared ? 'var(--gold)' : 'var(--header)'}" stroke="${shared ? 'var(--gold)' : 'currentColor'}" stroke-width="1.7"/>`;
        })
        .join(
          '',
        )}<circle cx="${points[k][0]}" cy="${points[k][1]}" r="7.5" stroke="var(--header)" stroke-width="2" fill="${k === 0 || k >= joseph ? 'var(--gold)' : 'currentColor'}"/></g>`;
    })
    .join('');
  return `<svg viewBox="0 0 400 112" aria-hidden="true">${strokes}
    <g fill="var(--ink)" font-size="15" font-weight="600"><text x="5" y="34">Давид</text><text x="317" y="34">Иосиф</text><text x="398" text-anchor="end" y="88">Христос</text></g></svg>
    <div class="witnessNames">${names.join('')}</div>`;
}
function parallelReading(position) {
  const lines = recordsFromDavid();
  const step = position ?? (view.cam.chapter ? (view.cam.position ?? 1) : 1);
  return `<div class="witnessGraphic">
    <div class="caps">От Давида до Христа</div>
    <div class="witnessFigure" aria-live="polite">${witnessFigure(lines, step)}</div>
    <input type="range" min="0" max="${lines[1].length - 1}" value="${step}" aria-label="Доля прочитанного перечня">
    <div class="witnessFoot"><span>Позиция в тексте, не дата. У Луки порядок развёрнут.</span><button data-act="witness-tree">${icon('cube', 16)} В 3D</button></div>
    </div>`;
}
function syncWitness(step) {
  const figure = dialog.querySelector('.witnessFigure');
  if (!figure) return;
  dialog.dataset.step = step;
  figure.innerHTML = witnessFigure(recordsFromDavid(), step);
  const input = dialog.querySelector('.witnessGraphic input');
  input.value = step;
  input.setAttribute(
    'aria-valuetext',
    Array.from(figure.querySelectorAll('button'), (el) => el.innerText).join(' · '),
  );
}
dialog.addEventListener('input', (event) => {
  if (event.target.matches('.witnessGraphic input')) syncWitness(+event.target.value);
});

function gospel(source = false, position) {
  const offset = position ?? (dialog.open && modal === 'gospel' ? Number(dialog.dataset.step) : undefined);
  const matIds = new Set(sequenceIds(sequences[0]));
  const lukeIds = new Set(sequenceIds(sequences[1]));
  const shared = new Set([...matIds].filter((id) => lukeIds.has(id)));
  const sharedBar = ['abram', 'david', 'joseph_nt', 'jesus']
    .filter((id) => shared.has(id) && book[id])
    .map((id) => '<button data-person="' + id + '">' + short(id) + '</button>')
    .join('');
  modalOpen(
    'Матфей и Лука',
    (source
      ? '<div class="sourceCounts"><b>Мф 1 · ' +
        sequences[0].occurrences.length +
        '</b><b>Лк 3 · ' +
        sequences[1].occurrences.length +
        '</b><span>Общих лиц в обоих перечнях · ' +
        shared.size +
        '</span></div>'
      : parallelReading(offset)) +
      readingPanels.link('josephs', view.id, 'Иосиф, Каинан и другие тёзки') +
      '<p>После Давида Матфей называет Соломона, а Лука — Нафана. В Лк 3:23 стоят имена Иосифа и Илия. Связь через Марию относится к толкованию.</p>' +
      '<button class="action" data-guide="gap">Мф 1:8 · Почему пропущены три царя Иудеи? →</button>' +
      (source && sharedBar
        ? '<div class="sharedStrip"><span>Среди общих имён</span>' + sharedBar + '</div>'
        : '') +
      '<button class="action" data-act="' +
      (source ? 'parallel' : 'source') +
      '">' +
      (source ? 'Сопоставить от Давида' : 'Открыть в порядке Писания') +
      icon('book') +
      '</button><div class="twins">' +
      sequences
        .map((l, i) => {
          let items = [...l.occurrences];
          if (!source) {
            if (i) items.reverse();
            items = items.slice(items.findIndex((t) => t.sourcePersonId === 'david'));
          }
          return (
            '<section><h3>' +
            l.sourceRef +
            '</h3><p>' +
            (source
              ? i
                ? 'От Иисуса к Адаму'
                : 'От Авраама ко Христу'
              : i
                ? 'От Давида · обратный порядок'
                : 'От Давида · прямой порядок') +
            '</p>' +
            items
              .map(
                (x) =>
                  '<button class="occur' +
                  (shared.has(x.sourcePersonId) ? ' shared' : '') +
                  '" data-person="' +
                  x.sourcePersonId +
                  '"><span>' +
                  escapeHTML(source ? x.sourceForm : x.name) +
                  '</span><small>' +
                  (shared.has(x.sourcePersonId) ? 'в обоих · ' : '') +
                  escapeHTML(x.ref) +
                  '</small></button>',
              )
              .join('') +
            '</section>'
          );
        })
        .join('') +
      '</div><p>' +
      escapeHTML(sequences[1].notes.at(-1)) +
      '</p>',
    'gospel',
  );
  dialog.dataset.step = offset ?? (view.cam.chapter ? (view.cam.position ?? 1) : 1);
  dialog.dataset.order = source ? 'source' : 'parallel';
  const knob = dialog.querySelector('.witnessGraphic input');
  if (knob) syncWitness(+knob.value);
}
function explain() {
  modalOpen(
    'Как читать древо',
    (phoneGrove.matches
      ? '<button class="action" data-act="base-toggle">' +
        (mobileValley ? 'Поставить древо на подставку' : 'Показать корни на склоне') +
        '</button>'
      : '') +
      '<p>В этой книге показано <b>' +
      people.length +
      '</b> ключевых имён и <b>' +
      edges.length +
      '</b> семейных связей (из них ' +
      edges.filter(verified).length +
      ' прошли редакционную сверку). В разделе «Цари и пророки» можно сопоставить годы правления и служения. Даты взяты из атласа проекта. Реестр имён доступен отдельно в справочнике. Его записи не образуют новых родственных связей.</p><h3>Схема</h3><p>Золотая линия соединяет избранные имена через поколения. Нажмите на число или многоточие, чтобы раскрыть промежуточный ряд. У Давида линия делится на два евангельских перечня. Порядок имён сам по себе не доказывает прямое отцовство.</p><p>В семье сплошная линия означает сверенную связь. Пунктир требует сверки или оговорки. Штрих с точкой обозначает брак. Точные основания раскрываются в разделе «Семейные связи».</p><h3>Древо</h3><p>Поверните древо, чтобы разделить ветви, которые перекрываются спереди. Высота передаёт порядок ветвления. Даты на древе не показаны. Выберите имя для разбора семьи. В верхней части медная ветвь ведёт по Матфею, бирюзовая — по Луке. У сыновей Иакова синим показана ветвь Лии, зелёным — Рахили. Охра отмечает группу без указания матери в этом срезе. Повторное нажатие на название группы возвращает все ветви. Эти цвета различают ветви внутри конкретной семьи. Статус сверки указан в основаниях связей. Полный состав доступен через указатель.</p><h3>Управление</h3><p>Чтобы проследить ветвь на общем 3D-древе, наведите указатель на имя, перейдите к нему клавишей Tab или удерживайте имя пальцем. Когда хватает места, над древом появятся имена родителей или предков из перечня. Короткое касание открывает семью. Колесо или два пальца меняют масштаб. Стрелки перемещают сцену. Клавиша / открывает поиск, Esc возвращает назад. Печать даёт плоскую схему текущей семьи.</p><p>Гравюры и иллюстрации — художественные образы. Текст в «Историях» — авторский пересказ по указанным местам Писания. Сведения о людях и основания связей приведены по данным проекта. Ветви показывают только семьи, представленные в срезе.</p><button class="action" data-act="kings">Открыть Палату царей (43 царя) ' +
      icon('crown') +
      '</button><button class="action" data-act="print">Печатать схему ' +
      icon('print') +
      '</button>',
    'info',
  );
}
let singlePrintSheet = -1;
function familyPrintRank(step, id) {
  if (step.e.kind === 'spouse') return 1;
  if (step.e.to === id) return 0;
  return 2 + (id === 'jacob' ? sons.indexOf(step.id) : 0);
}
function printSheet(one = false) {
  allPrint = !one && dialog.open && modal === 'spread';
  singlePrintSheet = one && dialog.open && modal === 'spread' ? Number(dialog.dataset.sheet || 0) : -1;
  if (dialog.open) dialog.close();
  window.print();
}
function sceneCaption() {
  const { id, cam } = view;
  if (view.child) return book[id].name.ru + ' → ' + book[view.child].name.ru;
  if (id) return book[id].name.ru + (cam.layer ? ' · ' + layerName(cam.layer, id) : '');
  if (cam.chapter) return 'Матфей и Лука · от Давида до Христа';
  if (Number.isInteger(cam.am)) return 'Современники · ' + cam.am + ' AM';
  if (cam.women) return 'Женщины родословия';
  return 'От Адама до Христа';
}
function sceneNotes() {
  const { id, cam } = view;
  if (view.child) {
    const selection = branchSelection();
    if (selection.family) return familyEvidence(selection);
    const { e, context, ref, relation } = selection;
    return [context, [relation, status(e), ref].filter(Boolean).join(' · ')];
  }
  if (id === 'jacob' && cam.layer === 'unknown')
    return ['Валла — Дан и Неффалим (Быт 35:25). Зелфа — Гад и Асир (Быт 35:26).'];
  if (id) return ['Подписи с пунктиром обозначают связи на сверке или толкование.'];
  if (cam.chapter) return recordsFromDavid().map((line, i) => {
    const item = line[Math.round(((cam.position ?? 1) / 42) * (line.length - 1))];
    return (i ? 'Лука' : 'Матфей') + ' · ' + item.name + ' · ' + item.ref;
  }).concat('Сопоставлена доля текста. Порядок Луки развёрнут.');
  if (Number.isInteger(cam.am)) {
    const ages = explore.lives(cam.am).map((key) => book[key].name.ru + ' · ' +
      (cam.am - research.dates.find(([person]) => person === key)[1]));
    return [ages.join('    ') || 'Нет датированных имён в этом году.',
      'Возраст в годах по шкале от Адама. Совпадение лет не означает встречи.'];
  }
  if (cam.women) return [people.filter((p) => p.gender === 'f').map((p) => p.name.ru).join(', ')];
  return ['Избранные имена · ' + people.length + ' в книге родов'];
}
// Each strip is a walk through the recorded links, not a parent-to-child axis.
// Repeat the last name at the start of the next strip on long paths.
function paperTrail(start, steps, selected) {
  const ids = [start, ...steps.map((s) => s.id)];
  const strips = [];
  for (let i = 0; i < steps.length; i += 4) {
    const group = ids.slice(i, i + 5);
    const gap = 800 / (group.length - 1);
    const points = group.map((id, j) => {
      const x = 95 + gap * j;
      const active = i + j === selected || i + j === selected + 1;
      const edge = j && steps[i + j - 1].e;
      const segment = !edge ? '' : `<line x1="${x - gap}" x2="${x}" y1="32" y2="32"
        stroke="${i + j === selected + 1 ? '#925c17' : '#55776b'}" stroke-width="2"
        stroke-dasharray="${edge.kind === 'spouse' ? '10 4 2 4' : verified(edge) && !interpretation(edge) ? 'none' : '4 5'}"/>`;
      return segment + `<g transform="translate(${x},32)">
        <circle r="8" fill="${active ? '#925c17' : '#225947'}" stroke="white" stroke-width="2"/>
        <text y="33" font-size="21" font-weight="600">${short(id)}</text>
        <text y="54" font-size="14" fill="#604e39">${reference(id)}</text></g>`;
    });
    strips.push(`<svg class="paperWalk" viewBox="0 0 990 105" text-anchor="middle" fill="#184b41">${points.join('')}</svg>`);
  }
  return strips.join('');
}
function printSelection(path) {
  const rows = (items) => items.map(([name, text]) =>
    `<div class="paperRow"><b>${name}</b><span>${text}</span></div>`).join('');
  if (path) {
    const { a, b, i, primary, companion } = path;
    return `<h1>${title(a)} → ${title(b)}</h1>` +
      [primary, companion].filter(Boolean).map(({ steps }, lane) => {
        const links = steps.map(({ e, id }, j) => {
          const prev = j ? steps[j - 1].id : a;
          return [`${j + 1}. ${title(prev)} → ${title(id)}`,
            [label(e, prev) + ' → ' + label(e, id), status(e), edgeRef(e)].filter(Boolean).map(escapeHTML).join(' · ')];
        });
        return `<h2>${lane ? 'Второй путь' : 'Выбранный путь'} · шаг ${i + 1} из ${steps.length}</h2>
          <p>${escapeHTML(describeKinship(a, b, steps))}</p>${paperTrail(a, steps, i)}
          <p>Порядок чтения слева направо. Под именами даны ссылки на людей. Основания связей приведены отдельно.</p>${rows(links)}
          ${steps.some((s) => variantLink(s.e)) && !crossedReadings(steps) ? '<p>' + variantText + '</p>' : ''}`;
      }).join('');
  }
  const header = '<h1>' + escapeHTML(sceneCaption()) + '</h1>' +
    sceneNotes().map((note) => '<p>' + escapeHTML(note) + '</p>').join('');
  if (view.cam.chapter) {
    const lines = recordsFromDavid();
    return [0, 1].map((part) => {
      const lists = lines.map((line, i) => {
        const half = Math.ceil(line.length / 2);
        const first = half * part;
        const chosen = Math.round(((view.cam.position ?? 1) / 42) * (line.length - 1));
        const values = line.slice(first, first + half).map((o, j) => {
          const label = (first + j + 1) + '. ' + escapeHTML(o.name);
          return [first + j === chosen ? '<u>' + label + '</u>' : label,
            '«' + escapeHTML(o.sourceForm) + '» · ' + o.ref];
        });
        return '<div><h2>' + (i ? 'Лука' : 'Матфей') + ' · ' + (first + 1) + '–' +
          (first + values.length) + ' из ' + line.length + '</h2>' + rows(values) + '</div>';
      });
      return '<div class="paperGospel">' + header + '<div class="paperLists">' + lists.join('') + '</div></div>';
    }).join('');
  }
  const ids = view.cam.women ? people.filter((p) => p.gender === 'f').map((p) => p.id) : explore.lives(view.cam.am);
  return header + rows(ids.map((id) => [title(id), reference(id) + ' · ' + escapeHTML(reading(id))]));
}
addEventListener('beforeprint', () => {
  if (readingPanels.printTo($('#paper'))) return;
  if (page && page.name !== 'book' && !dialog.open) {
    $('#paper').className = 'guidePrint ' + page.name;
    $('#paper').innerHTML = page.name === 'explore' ? explore.handout() : handout();
    return;
  }
  if (view.kings && !allPrint && singlePrintSheet < 0 && !(dialog.open && modal === 'spread')) {
    $('#paper').innerHTML = royalPrint();
    return;
  }
  const path = !page && pathReading();
  if (!page && !allPrint && singlePrintSheet < 0 && !(dialog.open && modal === 'spread') &&
      (path || (!view.id && (view.cam.chapter || view.cam.women || Number.isInteger(view.cam.am))))) {
    $('#paper').className = 'selectionPrint';
    $('#paper').innerHTML = printSelection(path);
    return;
  }
  const wholeBook =
    page?.name === 'book' || (!page && !view.id && !view.ring && !view.kings && view.mode === '2d');
  if (wholeBook || allPrint || singlePrintSheet >= 0 || (dialog.open && modal === 'spread')) {
    const list =
      singlePrintSheet >= 0 ? [[sheets[singlePrintSheet], singlePrintSheet]] : sheets.map((s, i) => [s, i]);
    $('#paper').className = 'fullPrint';
    $('#paper').innerHTML = list
      .map(
        ([s, i]) =>
          '<section class="spreadPage"><div class="pageHead"><span>Книга родов</span><span>Библейское родословие</span><span>Лист ' +
          (i + 1) +
          ' из ' +
          sheets.length +
          '</span></div><h2>' +
          s.name +
          '</h2><p>' +
          s.caption +
          '</p>' +
          sheetGraphic(s) +
          '<p>Пунктир — связь ожидает сверки или требует оговорки. Штрих с точкой — брак. Зелёная линия — материнская.</p><div class="pageFoot"><span>' +
          (i ? '‹ ' + sheets[i - 1].name : 'От Адама до Христа') +
          '</span><span>' +
          (sheets[i + 1] ? sheets[i + 1].name + ' ›' : 'Конец родословия') +
          '</span></div></section>',
      )
      .join('');
    return;
  }
  const { id, ring } = view;
  if (view.child) $('#paper').className = 'branchPrint';
  $('#paper').innerHTML =
    '<h1>' +
    (id ? escapeHTML(sceneCaption()) : ring ? 'Двенадцать сыновей Иакова' : 'От Адама до Христа') +
    '</h1><div id="printgraph">' +
    (id ? family(1020, view.child ? 394 : 490, id, view.cam.layer) : ring ? fan(1020, 490) : overview(1020, 490)) +
    '</div>' +
    '<p>' +
    (id
      ? escapeHTML(readingRef(id)) + ' · Пунктир — ожидает сверки или толкование. Штрих с точкой — брак.'
      : 'Цифра между именами показывает число промежуточных имён. Евангельские перечни отражают порядок текста. Пунктир — связь с оговоркой или в ожидании сверки.') +
    '</p>' +
    (view.child
      ? '<section><p><strong>' + sceneNotes().map(escapeHTML).join('</strong></p><p><strong>') + '</strong></p>' +
        (branchSelection().family ? familySource(branchSelection()) : '') +
        '<p>' + escapeHTML(reading(view.child)) + '</p></section>'
      : id
      ? '<section class="familyNotes"><div class="pageHead"><span>Книга родов</span><span>Семья и источники</span></div><h2>' +
        title(id) +
        '</h2><p class="familyIntro">' + escapeHTML(reading(id)) +
        '</p><div class="noteColumns"><div><h3>Синодальный перевод</h3>' +
        studyKeys(id).map(k => {
          const [ref, verse] = sources.passages[k];
          return '<blockquote><b>' + escapeHTML(ref) + (k === sources.anchors[id] ? ' · Из указателя' : '') +
            '</b>' + escapeHTML(verse) + '</blockquote>';
        }).join('') +
        '</div><div><h3>Связи на схеме</h3>' +
        index
          .get(id)
          .filter((t) => !conflict(t.e) && (!view.cam.layer || t.e.kind === 'spouse' ||
            t.e.to === id || otherParent(id, t) === view.cam.layer))
          .sort((a,b) => familyPrintRank(a,id) - familyPrintRank(b,id))
          .map(
            (t) =>
              '<p><b>' +
              label(t.e, t.id) +
              ' · ' +
              title(t.id) +
              '</b> — ' +
              status(t.e) +
              ' ' +
              escapeHTML(t.e.evidence.refs.join(', ') || edgeRef(t.e)) +
              '</p>',
          )
          .join('') +
        '</div></div></section>'
      : '');
  const graph = $('#printgraph');
  if (view.child) markBranch(graph);
  // Print only the tiles that are on the page, not two full 1536px sprite sheets.
  for (const seat of graph.querySelectorAll('.seat')) {
    const portrait = seat.querySelector('.portrait');
    const crop = portraitTile(seat.dataset.person);
    if (crop) {
      portrait.classList.add('printCrop');
      // Chromium can replay drawImage from the original atlas while printing.
      // Freeze the cropped pixels before the print compositor captures the page.
      const ctx = crop.getContext('2d');
      ctx.putImageData(ctx.getImageData(0, 0, crop.width, crop.height), 0, 0);
      portrait.append(crop);
    }
  }
});
addEventListener('afterprint', () => {
  allPrint = false;
  singlePrintSheet = -1;
  $('#paper').className = '';
  $('#paper').replaceChildren();
});
let camAnim = 0;
function easeCam(target) {
  cancelAnimationFrame(camAnim);
  const c = view.cam;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !scene) {
    Object.assign(c, target);
    paint();
    writeState();
    return;
  }
  const start = { yaw: c.yaw, tilt: c.tilt, z: c.z, x: c.x, y: c.y };
  const t0 = performance.now();
  const dur = 320;
  function step(now) {
    const t = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - t, 3);
    // Only numeric camera axes interpolate. Chapter and selection are categorical.
    for (const k of Object.keys(start)) {
      if (!(k in target)) continue;
      const delta =
        k === 'yaw'
          ? ((((target[k] - start[k] + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
          : target[k] - start[k];
      c[k] = start[k] + delta * e;
    }
    paint();
    if (t < 1) {
      camAnim = requestAnimationFrame(step);
    } else {
      camAnim = 0;
      Object.assign(c, target);
      writeState();
    }
  }
  camAnim = requestAnimationFrame(step);
}
// Use the very same local engravings as the interactive seats. Load once
// so beforeprint (synchronous) can use them, with CSS as the fallback.
const portraitSheets = ['--patriarchs', '--households'].map((property) => {
  const url = getComputedStyle(document.documentElement).getPropertyValue(property).trim();
  const img = new Image();
  if (url.startsWith('url(')) img.src = url.slice(4, -1).replace(/^"|"$/g, '');
  return img;
});
function portraitTile(id) {
  const second = cameos.includes(id);
  const source = portraitSheets[Number(second)];
  const slot = (second ? cameos : anchors).indexOf(id);
  if (slot < 0 || !source.naturalWidth) return null;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 288;
  const ctx = tile.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#faf1dd';
  ctx.fillRect(0, 0, tile.width, tile.height);
  const w = source.naturalWidth / 3, h = source.naturalHeight / 2;
  ctx.drawImage(source, slot % 3 * w, Math.floor(slot / 3) * h, w, h, 0, 0, tile.width, tile.height);
  return tile;
}
function staticChart() {
  // A full sheet has a stable coordinate system independent of the phone
  // viewport, zoom, hover state and the user's current scroll position.
  const layout = document.createElement('div');
  const w = 1120, h = 660;
  const { id, child, ring } = view;
  layout.innerHTML = id ? family(w, h, id, view.cam.layer) : ring ? fan(w, h) : overview(w, h);
  const svg = layout.querySelector('svg');
  const name = id ? book[id].name.ru + (child ? ' → ' + book[child].name.ru : '') :
    ring ? 'Двенадцать сыновей Иакова' : 'От Адама до Христа';
  const ns = svg.namespaceURI;
  const add = (tag, attrs, value) => {
    const el = document.createElementNS(ns, tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (value !== undefined) el.textContent = value;
    svg.append(el);
    return el;
  };
  const caption = (x, y, value, size, color = 'ink') =>
    add('text', {x, y, style: 'font-size:' + size + 'px;fill:var(--' + color + ')'}, value);
  const notes = child ? sceneNotes() : [];
  const height = h + 134 + notes.length * 25;
  svg.setAttribute('viewBox', '0 -90 ' + w + ' ' + height);
  svg.setAttribute('height', height);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', name);
  svg.prepend(add('title', {}, name), add('rect', {width:w, height, y:-90, fill:'var(--paper)'}));
  caption(w/2, -60, 'К Н И Г А   Р О Д О В', 13, 'gold');
  caption(w/2, -29, name, 29);
  for (const y of [0, h-8]) add('line', {x1:35, x2:w-35, y1:y, y2:y, stroke:'var(--rule)'});
  for (const el of [...svg.querySelectorAll('g[role="button"]')]) {
    const hit = el.querySelector('.hit');
    if (hit && child && el.dataset.person === child) {
      const box = hit.cloneNode();
      box.removeAttribute('class');
      box.setAttribute('stroke', 'var(--gold)');
      box.setAttribute('stroke-width', '2');
      box.setAttribute('fill', 'none');
      el.before(box);
    }
    el.remove();
  }
  for (const trace of svg.querySelectorAll('.kinStroke')) {
    if (!child || trace.dataset.kinTrace !== child) trace.remove();
    else {
      trace.removeAttribute('data-kin-trace');
      trace.classList.remove('kinStroke');
      trace.style.cssText = 'color:var(--gold);stroke-width:3;stroke-linejoin:round';
    }
  }
  svg.querySelectorAll('[aria-hidden]').forEach((el) => el.removeAttribute('aria-hidden'));
  for (const seat of layout.querySelectorAll('.seat')) {
    const key = seat.dataset.person;
    const x = parseFloat(seat.style.left), y = parseFloat(seat.style.top);
    const d = parseFloat(seat.querySelector('.portrait').style.getPropertyValue('--diameter'));
    const tile = portraitTile(key);
    const circle = {cx:x,cy:y,r:d/2};
    add('circle', {...circle,fill:'var(--surface)'});
    if (tile) {
      const clip = 'portrait-' + key;
      add('clipPath', {id:clip}).append(add('circle', circle));
      add('image', {x:x-d/2,y:y-d/2,width:d,height:d,
        'clip-path':'url(#' + clip + ')',href:tile.toDataURL('image/jpeg',.92)});
    } else caption(x, y, short(key)[0], d*.48, 'gold');
    if (seat.querySelector('.caption')) {
      caption(x, y+d/2+24, short(key), 21, 'green');
      caption(x, y+d/2+48, book[key].first, 14, 'muted');
      const epoch = seat.querySelector('.epoch');
      if (epoch) caption(x, y+d/2+70, epoch.textContent, 13, 'gold');
    } else if (key === id) {
      const label = caption(x, y+d/2+14, short(key), 19, 'green');
      label.setAttribute('paint-order','stroke');
      label.setAttribute('stroke','var(--paper)');
      label.setAttribute('stroke-width','6');
    }
  }
  notes.forEach((s,i) => caption(w/2,h+16+25*i,s,16,'green'));
  caption(w/2, h+15+notes.length*25, id || ring
    ? 'Пунктир — связь на сверке или толкование. Штрих с точкой — брак.'
    : 'Числа обозначают промежуточные имена в перечне.', 14, 'muted');
  return svg;
}
async function exportCurrentSVG() {
  const svg =
    (dialog.open && modal === 'spread' ? dialog.querySelector('svg.sheet') : null) ||
    stage.querySelector('svg.chart, svg.atlas');
  if (!svg) return;
  const chart = svg.classList.contains('chart');
  if (chart && portraitSheets.some((img) => !img.complete)) {
    await Promise.allSettled(portraitSheets.map((img) => img.decode()));
    if (!svg.isConnected) return;
  }
  const clone = chart ? staticChart() : svg.cloneNode(true);
  if (lastAtlasOut && clone.classList.contains('atlas')) {
    const { width, height } = lastAtlasOut.stats;
    clone.setAttribute('viewBox', [0, 0, width, height].join(' '));
  }
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  const darkVars =
    ':root{--ink:#fff1d8;--muted:#c7bcac;--paper:#10232d;--header:#101e24;--gold:#ebc27f;--rule:#b49c7259;--line:#cb9953;--shade:#f7ce800b;--green:#82d8c0;--wine:#ffa993;--blue:#8dd3f2;--purple:#d5b3fc;--surface:#152d39;--serif:Georgia,serif;--ui:sans-serif}';
  const lightVars =
    ':root{--ink:#2c271e;--muted:#715f4b;--paper:#f8f2e5;--header:#fcf9f1;--gold:#976121;--rule:#b597634e;--line:#b28038;--shade:#4327000a;--green:#245e55;--wine:#913d37;--blue:#205971;--purple:#734577;--surface:#fffaf0;--serif:Georgia,serif;--ui:sans-serif}';
  style.textContent =
    (theme === 'dark' ? darkVars : lightVars) +
    'svg{background:var(--paper);color:var(--ink);font-family:var(--ui)}' +
    '.wire{stroke:currentColor;fill:none;stroke-width:1.45}.twig{stroke-width:1.1;opacity:.75}.waiting{stroke-dasharray:3 4}.spouse{stroke-dasharray:8 3 2 3}.legal{stroke-dasharray:13 3;stroke-width:2}' +
    '.dot{fill:var(--surface);stroke:currentColor;stroke-width:1.25}text{fill:currentColor;text-anchor:middle;dominant-baseline:middle;font:600 15px var(--serif)}' +
    '.note{fill:var(--muted);font:400 12px var(--ui)}.rubric{fill:var(--gold);font:600 10px var(--ui);letter-spacing:1.5px}.hit{fill:transparent}' +
    'svg.atlas .wire{vector-effect:none;stroke-width:2.1}svg.atlas .wire.twig{stroke-width:1.7}svg.atlas .wire.waiting{stroke-dasharray:6 6}svg.atlas .wire.spouse{stroke-dasharray:12 4 3 4}svg.atlas .dim{opacity:.2}svg.atlas .wire.messianic{stroke-width:3.4;opacity:1}.legal{stroke-dasharray:8 3}.unconfirmed{opacity:.68}';
  clone.prepend(style);
  const vb = (clone.getAttribute('viewBox') || '0 0 1200 700')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!chart && vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 180 && vb[3] > 120) {
    const [vx, vy, vw, vh] = vb;
    const sc = clamp(Math.min(vw / 1200, vh / 700), 0.72, 1.45);
    const sheet = dialog.open && modal === 'spread' && sheets[Number(dialog.dataset.sheet)];
    const title = sheet ? 'Лист ' + (Number(dialog.dataset.sheet) + 1) + ' · ' + sheet.name :
      'Родословие · ' +
      (view.atlasPath
        ? short(view.atlasPath[0]) + ' → ' + short(view.atlasPath[1])
        : view.id
          ? book[view.id].name.ru.split(' (')[0]
          : view.atlas
            ? 'Полный атлас (' + people.length + ')'
            : 'От Адама до Христа');
    const padX = Math.round(18 * sc),
      padY = Math.round(16 * sc),
      boxW = Math.round(Math.min(vw * 0.45, Math.max(210, title.length * 8.2) * sc)),
      boxH = Math.round(34 * sc);
    const cx = vx + vw - padX - Math.round(18 * sc),
      cy = vy + vh - padY - Math.round(18 * sc),
      r = Math.round(14 * sc);
    const stamp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    stamp.setAttribute('class', 'exportCartouche');
    stamp.innerHTML =
      '<rect x="' +
      (vx + padX) +
      '" y="' +
      (vy + vh - padY - boxH) +
      '" width="' +
      boxW +
      '" height="' +
      boxH +
      '" rx="4" fill="var(--header)" stroke="var(--gold)" stroke-width="' +
      (1.1 * sc).toFixed(2) +
      '" opacity="0.92"/>' +
      '<text x="' +
      (vx + padX + boxW / 2) +
      '" y="' +
      (vy + vh - padY - boxH / 2) +
      '" style="font:600 ' +
      Math.round(12 * sc) +
      'px var(--serif);fill:var(--ink)">' +
      escapeHTML(title) +
      '</text>' +
      '<g transform="translate(' +
      cx +
      ',' +
      cy +
      ')" opacity="0.82">' +
      '<circle r="' +
      r +
      '" fill="var(--header)" stroke="var(--gold)" stroke-width="' +
      (1 * sc).toFixed(2) +
      '"/>' +
      '<polygon points="0,' +
      (-r + 2) +
      ' ' +
      Math.round(3 * sc) +
      ',-2 0,' +
      -Math.round(4 * sc) +
      ' ' +
      -Math.round(3 * sc) +
      ',-2" fill="var(--wine)"/>' +
      '<polygon points="0,' +
      (r - 2) +
      ' ' +
      Math.round(3 * sc) +
      ',2 0,' +
      Math.round(4 * sc) +
      ' ' +
      -Math.round(3 * sc) +
      ',2" fill="var(--gold)"/>' +
      '<line x1="' +
      (-r + 3) +
      '" y1="0" x2="' +
      (r - 3) +
      '" y2="0" stroke="var(--gold)" stroke-width="' +
      (0.9 * sc).toFixed(2) +
      '"/></g>';
    clone.append(stamp);
  }
  const data = '<?xml version="1.0" encoding="utf-8"?>\n' + clone.outerHTML;
  const blob = new Blob([data], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = dialog.open && modal === 'spread' ? 'list-' + (Number(dialog.dataset.sheet) + 1) + '.svg'
    : (view.id || (view.atlas ? 'atlas' : 'rodosloviye')) + '.svg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCurrentPNG() {
  const src = stage.querySelector('canvas');
  if (!src || !src.width || !src.height) return;
  if (scene?.renderNow) scene.renderNow();
  else paint();
  const reading = pathReading();
  if (reading) return exportTrailPNG(src, reading);
  // Composite the current projection synchronously, before WebGL discards its buffer.
  // Use the positions chosen by the collision solver, not a second label layout.
  const rect = src.getBoundingClientRect();
  const { width: w, height: h } = rect;
  if (!w || !h) return;
  const dark = theme === 'dark';
  const ink = dark ? '#fff4da' : '#2c251d';
  const gold = dark ? '#edc783' : '#875722';
  const ground = dark ? '#10242c' : '#fff8e9';
  const out = document.createElement('canvas');
  const ctx = out.getContext('2d');
  const labels = [], missing = [];
  for (const el of stage.querySelectorAll('.joint[data-person]')) {
    const box = el.getBoundingClientRect();
    const id = el.dataset.person;
    if (!box.width || !box.height || getComputedStyle(el).visibility === 'hidden') {
      if (view.id && (!view.child || id === view.id || id === view.child)) missing.push(book[id].name.ru);
      continue;
    }
    const x = box.left - rect.left, y = box.top - rect.top;
    labels.push({ el, x, y, width: box.width, height: box.height, point: scene?.point(id) });
  }
  const notes = sceneNotes();
  if (missing.length) notes.push('Вне подписей этого ракурса · ' + missing.join(', '));
  const pad = w < 500 ? 14 : 26;
  const fs = w < 500 ? 13 : 16;
  const bodyFont = fs + 'px Georgia, serif';
  ctx.font = bodyFont;
  const lines = [];
  for (const note of notes) {
    let line = '';
    for (const word of note.split(' ')) {
      if (line && ctx.measureText(line + ' ' + word).width > w - pad * 2) {
        lines.push(line);
        line = '';
      }
      line += (line ? ' ' : '') + word;
    }
    if (line) lines.push(line);
  }
  const scale = Math.max(src.width / w, Math.min(2, 3600 / Math.max(w, h)));
  const total = h + 4.4 * fs + lines.length * fs * 1.36;
  out.width = Math.ceil(w * scale);
  out.height = Math.ceil(total * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w + 1, total + 1);
  const sky = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.66);
  sky.addColorStop(0, dark ? '#244653' : '#ffedcb');
  sky.addColorStop(1, dark ? '#081821' : '#faf5ec');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  for (const { x, y, width, height, point } of labels) {
    if (!point) continue;
    const px = point.x - rect.left, py = point.y - rect.top;
    ctx.strokeStyle = ctx.fillStyle = gold;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(clamp(px, x, x + width), clamp(py, y, y + height));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { el, x, y, width, height } of labels) {
    const chosen = el.classList.contains('chosen');
    const waiting = el.classList.contains('unreviewed');
    ctx.fillStyle = chosen ? '#195f55' : ground;
    ctx.strokeStyle = chosen ? '#7ec8ae' : gold;
    ctx.setLineDash(waiting ? [2, 3] : []);
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, Math.min(12, height * 0.44));
    ctx.fill();
    ctx.stroke();
    for (const part of el.querySelectorAll('span, small')) {
      const row = part.getBoundingClientRect();
      if (!row.height) continue;
      const style = getComputedStyle(part);
      ctx.fillStyle = chosen ? '#fff9e4' : part.localName === 'small' ? gold : ink;
      ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      ctx.fillText(part.textContent, x + width / 2, row.y - rect.top + row.height / 2, Math.max(1, width - 6));
    }
  }
  ctx.setLineDash([]);
  ctx.textAlign = 'left';
  ctx.fillStyle = gold;
  ctx.fillRect(pad, h + 5, w - pad * 2, 1);
  ctx.font = '600 ' + fs * 1.46 + 'px Georgia, serif';
  ctx.fillText(sceneCaption(), pad, h + fs * 2.1, w - pad * 2);
  ctx.font = bodyFont;
  ctx.fillStyle = ink;
  lines.forEach((s, i) => ctx.fillText(s, pad, h + fs * (3.9 + 1.36 * i), w - pad * 2));
  const suffix = view.id || (view.cam.chapter ? 'gospels' : view.cam.women ? 'women' :
    Number.isInteger(view.cam.am) ? 'am-' + view.cam.am : 'rodosloviye');
  savePNG(out, suffix + '-3d.png');
}
function savePNG(out, filename) {
  out.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/png');
}
function action(a) {
  const c = view.cam;
  switch (a) {
    case 'branch-end':
      // Entering from a family pushes exactly one history entry for the
      // whole reading. Direct child URLs have no in-app family to go back to.
      if (view.child && view.branchOrigin === view.id && view.depth) return history.back();
      return move({ child: null, cam: c }, false);
    case 'branch-proof':
      return branchProof();
    case 'hidden-names': {
      const hidden = $('#mast [data-act="hidden-names"]')?.dataset.names || '';
      const choices = hidden.split(',').filter((person) => book[person]).map((person) => {
        const link = index.get(view.id)?.find((s) => s.id === person);
        return personButton(person, link ? label(link.e, person) + ' · ' : '');
      });
      const sonsOnly = view.id === 'jacob' && hidden.split(',').every(id => sons.includes(id));
      return modalOpen(sonsOnly ? 'Сыновья Иакова' : 'Другие имена',
        '<p>Эти имена не поместились на дереве. Выберите человека, чтобы увидеть его семью.</p>' +
        choices.join('') + '<button class="action" data-act="reset">Исходный вид</button>', 'hiddenNames');
    }
    case 'stories':
      return storybook(episodes[view.id] ? view.id : 'abram');
    case 'search':
      return search();
    case 'index':
      return search(false, true);
    case 'sheets':
      return openSpread();
    case 'atlas':
      return move({ mode: '2d', id: null, ring: false, atlas: true, kings: false, selectedKing: null });
    case 'kings':
      return view.kings && !view.selectedKing && view.kingsFilter === 'all' && !view.royalQuery
        ? undefined
        : filterChronicle('all');
    case 'atlas-fit':
      if (lastAtlasOut) {
        view.cam = originalCam();
        paint();
        writeState();
      }
      return;
    case 'atlas-orient':
      return move(
        {
          mode: '2d',
          id: null,
          ring: false,
          atlas: true,
          atlasScroll: !view.atlasScroll,
          cam: originalCam(),
        },
        false,
      );
    case 'clear-atlas-path':
      return move({ id: null, ring: false, atlas: view.mode !== '3d', atlasPath: null }, false);
    case 'atlas-thread': {
      const on = !view.atlasThread;
      move(
        { mode: '2d', id: null, ring: false, atlas: true, atlasPath: null, atlasThread: on, atlasTourIdx: 0 },
        false,
      );
      if (on && lastAtlasOut?.tour?.[0]) {
        const pt = lastAtlasOut.minimapNodes?.find((n) => n.id === lastAtlasOut.tour[0].id);
        if (pt) jumpToAtlasPoint(pt.x, pt.y, 1.07);
      }
      return;
    }
    case 'tour-prev':
    case 'tour-next': {
      if (!lastAtlasOut?.tour?.length) return;
      const idx = clamp(
        (view.atlasTourIdx || 0) + (a === 'tour-next' ? 1 : -1),
        0,
        lastAtlasOut.tour.length - 1,
      );
      view.atlasTourIdx = idx;
      draw();
      const targetId = lastAtlasOut.tour[idx].id;
      const pt = lastAtlasOut.minimapNodes?.find((n) => n.id === targetId);
      if (pt) jumpToAtlasPoint(pt.x, pt.y, 1.07);
      return;
    }
    case 'export-svg':
      return exportCurrentSVG();
    case 'export-png':
      return exportCurrentPNG();
    case 'family-view': {
      if (!view.id) return;
      const shortCard = view.id === 'jacob' && view.mode === '2d' && !view.cam.layer &&
        sheetLayout.matches && innerHeight >= 550 && innerHeight <= 603;
      return setPanel(fullFamily ? (shortCard ? 'read' : 'split') : 'chart', true);
    }
    case 'reader-expand': {
      return setPanel($('main').classList.contains('readerExpanded') ? 'split' : 'read');
    }
    case 'print':
      return printSheet(false);
    case 'print-one':
      return printSheet(true);
    case 'back':
      return back();
    case 'home':
      return move({ id: null, ring: false, atlas: false, atlasPath: null, kings: false, selectedKing: null });
    case 'ring':
      return move({ mode: '2d', id: null, ring: true, atlas: false, kings: false, selectedKing: null });
    case 'close':
      return dialog.close();
    case 'witness-tree': {
      const position = Number(dialog.querySelector('.witnessGraphic input').value);
      return move({
        mode: '3d',
        id: null,
        ring: false,
        kings: false,
        atlas: false,
        cam: { ...originalCam(), chapter: 1, position },
      });
    }
    case 'gospel':
    case 'parallel':
      return gospel();
    case 'source':
      return gospel(true);
    case 'path':
      return search(true);
    case 'base-toggle':
      mobileValley = !mobileValley;
      try {
        localStorage.setItem('gb-folio-base', mobileValley ? 'valley' : 'turntable');
      } catch {}
      dialog.close();
      if (page) savePlace();
      draw();
      return;
    case 'info':
      return explain();
    case 'theme':
      if (page) savePlace();
      theme = theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('gb-folio-theme', theme);
      } catch {}
      tint();
      draw();
      return;
    case 'leaves':
      c.bare = !c.bare;
      draw();
      writeState();
      $('.leaves').focus(focusOptions);
      return;
    case 'above':
      return easeCam({ tilt: c.tilt > 0.75 ? 0.1 : 1.27 });
    case 'families':
      return showBranches();
    case 'layers':
      return chooseLayer();
    case 'reset':
      if (dialog.open) dialog.close();
      if (pathReading()) {
        if (scene) Object.assign(view.cam, originalCam());
        centerPair(pathReading());
        writeState();
        return;
      }
      if (scene) return easeCam({ ...originalCam(), chapter: c.chapter, layer: c.layer,
        position: c.position, am: c.am, women: c.women, bare: c.bare });
      if (view.atlas && !view.id && view.mode === '2d') return move({ cam: originalCam() }, false);
      return move({ cam: { ...originalCam(), chapter: c.chapter, layer: c.layer } }, false);
    case 'plus':
      return zoom(1.24);
    case 'minus':
      return zoom(1 / 1.24);
    case 'left':
      return easeCam({ yaw: c.yaw - Math.PI / 6 });
    case 'right':
      return easeCam({ yaw: c.yaw + Math.PI / 6 });
  }
  paint();
  writeState();
}
document.addEventListener('click', (ev) => {
  // A compatibility click can arrive several tasks after touchend. Consume
  // the gesture, not a time window. Keyboard/assistive clicks have detail 0.
  pointerClicking = false;
  if (ev.detail && clickOff && stage.contains(ev.target)) {
    if (!fingers.size) clickOff = false;
    ev.preventDefault();
    return;
  }
  const el = ev.target.closest('button,[role=button]');
  if (!el && scene && ev.target === stage) {
    const rect = stage.getBoundingClientRect();
    const hit = scene.pickRoute(ev.clientX - rect.left, ev.clientY - rect.top);
    if (hit) return hit.other ? switchTrack(hit.index) : advancePath(hit.index);
    const person = scene.pick(ev.clientX - rect.left, ev.clientY - rect.top);
    if (person && person === fullFamily) return setPanel('split', true);
    if (person && person !== view.id) return move({ id: person, ring: false });
  }
  if (!el) return;
  const d = el.dataset;
  if (d.act === 'branch-start' && known(d.owner)) {
    const layer = d.owner === view.id ? view.cam.layer : '';
    const first = branchSteps(d.owner, layer)[0];
    if (first) move({
      id: d.owner, child: first.id,
      branchOrigin: d.owner === view.id && !view.child && !page ? d.owner : null,
      cam: { ...originalCam(), layer, bare: view.cam.bare },
    });
    return;
  }
  if (d.advance && view.child) return stepBranch(Number(d.advance));
  if (d.word) return openWord(d.word);
  if (d.segment !== undefined) {
    const r = pathReading();
    if (r?.companion && d.lane && (d.lane === 'b') !== !!view.trackB) {
      switchTrack(Number(d.segment));
      $('#lineage [aria-current=step]')?.focus(focusOptions);
      return;
    }
    if (r?.i === Number(d.segment)) return walkAction('proof');
    if (r) return advancePath(Number(d.segment));
  }
  if (d.track) {
    if ((d.track === 'b') !== !!view.trackB) switchTrack(pathReading().i, true);
    return;
  }
  if (d.walk) return walkAction(d.walk);
  if (d.matron) return begin('explore', true, null, { d: 'mothers', person: d.from });
  if (d.guide || el === brand) {
    if (d.guide || page?.name !== 'book')
      begin(d.guide || 'book', true, d.from, 'compare' in d ? { d: 'time', pair: d.compare } : {});
    else guide.scrollTop = 0;
    return;
  }
  if (page?.name === 'sons' && ['2d', '3d'].includes(d.mode)) {
    if (page.flat !== (d.mode === '2d')) switchPlane(d.mode, el);
    return;
  }
  if (page && d.mode)
    return enter(null, d.mode === 'kings' ? '2d' : d.mode, { kings: d.mode === 'kings', kingsFilter: 'all' });
  if (d.story) return storybook(d.story);
  if (d.family) return renderBranch(d.family);
  if (d.branch !== undefined) {
    move({ cam: { ...originalCam(), layer: view.cam.layer === d.branch ? '' : d.branch } }, false);
    document.querySelectorAll('.branchKey button').forEach((button) => {
      if (button.dataset.branch === d.branch) button.focus(focusOptions);
    });
    return;
  }
  if (d.layer !== undefined) return move({ child: null, cam: { ...originalCam(), layer: d.layer } }, false);
  if (d.jumpX !== undefined && d.jumpY !== undefined) {
    jumpToAtlasPoint(+d.jumpX, +d.jumpY, 1.07);
    return;
  }
  if (d.sheet !== undefined) return openSpread(+d.sheet);
  if (d.act) return action(d.act);
  if (d.kfilter) {
    const milestone = el.matches('.kEvent');
    filterChronicle(milestone && view.kingsFilter === d.kfilter ? 'all' : d.kfilter);
    if (milestone) {
      const pin = stage.querySelector('.kEvent[data-kfilter="' + d.kfilter + '"]');
      pin?.focus(focusOptions);
      pin?.scrollIntoView({block:'nearest',inline:'nearest'});
    } else $('#reignFilter')?.focus(focusOptions);
    return;
  }
  if (d.king) return openKing(d.king);
  if (d.reference !== undefined) {
    const [name, ref, review] = register[Number(d.reference)];
    const msg = review ? 'Русская форма имени требует сверки.' : '';
    const info = dialog.querySelector('.registerHint') || dialog.querySelector('.nameCount');
    info.textContent = [name, 'Первое упоминание · ' + ref, msg, 'Связи в этой книге пока не показаны.']
      .filter(Boolean)
      .join(' ');
    info.setAttribute('role', 'status');
    info.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (d.co === 'on' && Number.isInteger(view.cam.am)) return;
  if (d.co === 'on')
    return move({ id: null, mode: '3d', atlasPath: null, cam: { ...originalCam(), am: 2168 } }, true);
  if (d.space !== undefined) {
    move({ atlasPath: null, cam: { ...originalCam(), chapter: Number(d.space) } }, false);
    return;
  }
  if (d.mode) {
    if (d.mode === 'kings') {
      return view.kings && !view.selectedKing && view.kingsFilter === 'all' && !view.royalQuery
        ? undefined
        : filterChronicle('all');
    }
    if (pathReading()) {
      if (d.mode !== view.mode)
        move(
          {
            mode: d.mode,
            atlas: d.mode === '2d',
            atlasThread: false,
            ...(view.along && d.mode === '3d'
              ? { cam: { ...originalCam(), ...weaveCamera(view.atlasPath[0], weaveOrder(pathReading())) } }
              : {}),
          },
          false,
        );
      return;
    }
    if (d.mode !== view.mode || view.kings || view.atlas)
      return move(
        {
          mode: d.mode,
          ring: false,
          atlas: false,
          kings: false,
          selectedKing: null,
          id: view.ring ? 'jacob' : view.id,
        },
        false,
      );
  }
  if (d.person3d && known(d.person3d)) {
    return move({ mode: '3d', id: d.person3d, ring: false, atlas: false, kings: false, selectedKing: null });
  }
  if (d.person && known(d.person)) {
    if (view.id === d.person && dialog.open) return dialog.close();
    if (view.id === d.person && !dialog.open) {
      if (fullFamily) setPanel('split');
      reader.querySelector('h2').focus(focusOptions);
      reader.scrollTop = 0;
      return;
    }
    if (el.closest('.familyLinks')) {
      history.replaceState(
        {
          folio: view,
          kin: {
            owner: view.id,
            target: d.person,
            expanded: $('main').classList.contains('readerExpanded'),
            open: !!reader.querySelector('.familyLinks details[open]'),
            offset:
              el.getBoundingClientRect().top -
              reader.querySelector('.kinHeader').getBoundingClientRect().bottom,
          },
        },
        '',
      );
    }
    return move({
      familyOnly: el.classList.contains('branchOpen'),
      id: d.person,
      ring: false,
      atlas: false,
      kings: false,
      selectedKing: null,
    });
  }
  const trackB = d.active === 'b' && !!d.along;
  const along = trackB ? d.choice || 'first' : d.along;
  const choice = trackB ? companionKey(d.along) : d.choice;
  if (d.atlasPath) {
    const [pa, pb] = d.atlasPath.split(',');
    if (known(pa) && known(pb) && pa !== pb && route(pa, pb)) {
      move({
        mode: '2d',
        id: null,
        ring: false,
        atlas: true,
        atlasThread: false,
        atlasPath: [pa, pb],
        along,
        trackB,
        pathWide: !!d.along,
        pathVia: selectedRoute(pa, pb, choice)?.key || '',
        ...(d.atStep !== undefined ? { pathStep: Number(d.atStep), pathMap: false } : {}),
      });
    }
    return;
  }
  if (d.treePath) {
    const [pa, pb] = d.treePath.split(',');
    if (known(pa) && known(pb) && pa !== pb && route(pa, pb)) {
      move({
        mode: '3d',
        id: null,
        ring: false,
        atlas: false,
        kings: false,
        selectedKing: null,
        atlasPath: [pa, pb],
        along,
        trackB,
        pathVia: selectedRoute(pa, pb, choice)?.key || '',
        ...(d.atStep !== undefined ? { pathStep: Number(d.atStep), pathMap: false } : {}),
        pathWide:
          !!d.along ||
          Boolean(view.pathWide && view.atlasPath?.join(',') === d.treePath && d.atStep !== undefined),
        cam: {
          ...originalCam(),
          ...(d.along
            ? weaveCamera(pa, [selectedRoute(pa, pb, d.choice), selectedRoute(pa, pb, companionKey(d.along))])
            : optimalPathCam(pa, pb)),
        },
      });
    }
    return;
  }
  if (d.changeEnd) return search(true, false, d.changeEnd);
  if (d.to)
    return pathway(
      d.from,
      d.to,
      d.choice ?? (view.atlasPath?.join(',') === d.from + ',' + d.to ? view.pathVia : undefined),
      false,
      Number(d.atStep ?? (view.atlasPath?.join(',') === d.from + ',' + d.to ? view.pathStep : 0)),
    );
  if (d.change)
    return search(false, true, null, {
      heading: 'От кого начать?',
      choose: (name) => search(true, false, name),
    });
  if (d.run !== undefined) return openThread(+d.run);
});
// A restored chapter, branch or plate is a return target only while its dialog remains open.
dialog.addEventListener('close', () => {
  const prior = history.state;
  if (!dialog.open && prior?.fork) {
    const { fork, ...rest } = prior;
    history.replaceState(rest, '');
  }
  if (!dialog.open && prior?.familyIndex) {
    const trigger = [...document.querySelectorAll('[data-act=families]')].find((el) => el.offsetWidth);
    trigger?.focus(focusOptions);
  }
  if (
    !dialog.open &&
    (prior?.familyIndex ||
      prior?.witness ||
      prior?.story ||
      Number.isInteger(prior?.thread) ||
      Number.isInteger(prior?.sheet))
  ) {
    writeState();
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      dialog.close();
  }
});
document.addEventListener('keydown', (e) => {
  pointerClicking = false;
  if (e.target.matches('[role=button]') && [' ', 'Enter'].includes(e.key)) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return;
  }
  if (e.target.matches('input,textarea,select')) {
    if (!e.isComposing && e.key === 'Enter' && e.target.id === 'searchComboInput')
      ($('#results .isKeyboardActive') || $('#results button'))?.click();
    return;
  }
  if (e.key === '/' && !dialog.open) {
    e.preventDefault();
    search();
    return;
  }
  if (!page && !dialog.open && view.child) {
    if (e.key === 'Escape') return action('branch-end');
    if (e.target.closest('.branchWalk') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      return stepBranch(e.key === 'ArrowLeft' ? -1 : 1);
    }
  }
  if (e.key === 'Escape' && !dialog.open && $('#kinPreview')) {
    scene?.setHover(null);
    showKinPreview(null);
    return;
  }
  if (!page && !dialog.open && view.atlasPath && e.key === 'Escape') {
    e.preventDefault();
    return move({ atlasPath: null }, false);
  }
  if (e.key === 'Escape' && page && !dialog.open) {
    e.preventDefault();
    return returnFromChapter();
  }
  if (e.key === 'Escape' && !dialog.open && view.atlas && e.target.closest('svg.atlas g[data-person]')) {
    e.preventDefault();
    ($('#legend [data-act="atlas-fit"]') || $('.back'))?.focus(focusOptions);
    $('#status').textContent = 'Выход со схемы';
    return;
  }
  if (e.key === 'Escape' && !dialog.open && (view.id || view.ring || view.atlas || view.kings)) {
    e.preventDefault();
    if (view.id && (fullFamily || $('main').classList.contains('readerExpanded'))) setPanel('split', true);
    else back();
    return;
  }
  if (view.kings || !stage.contains(e.target) || e.target.closest('.stepper,#atlasTour')) return;
  if (e.key === '+' || e.key === '=') return zoom(1.2);
  if (e.key === '-') return zoom(1 / 1.2);
  if ((e.key === 'Home' || e.key === 'End') && lastAtlasOut) {
    const focusedNode = e.target.closest('g[data-person]');
    const nodes = lastAtlasOut.minimapNodes || [];
    if (focusedNode && nodes.length) {
      e.preventDefault();
      const target = e.key === 'Home' ? nodes[0] : nodes[nodes.length - 1];
      const el = stage.querySelector('g[data-person="' + target.id + '"]');
      if (el) {
        stage
          .querySelectorAll('svg.atlas g[data-person][tabindex="0"]')
          .forEach((g) => g.setAttribute('tabindex', '-1'));
        el.setAttribute('tabindex', '0');
        el.focus(focusOptions);
        $('#status').textContent = short(target.id);
        jumpToAtlasPoint(target.x, target.y, 0.85);
      }
      return;
    }
  }
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const dx = (e.key === 'ArrowRight') - (e.key === 'ArrowLeft'),
      dy = (e.key === 'ArrowDown') - (e.key === 'ArrowUp');
    const focusedNode = lastAtlasOut && e.target.closest('g[data-person]');
    if (focusedNode) {
      const curId = focusedNode.dataset.person;
      const nodes = lastAtlasOut.minimapNodes || [];
      const cur = nodes.find((n) => n.id === curId);
      if (cur) {
        let best = null,
          bestScore = Infinity;
        for (const n of nodes) {
          if (n.id === curId) continue;
          const vx = n.x - cur.x,
            vy = n.y - cur.y;
          const proj = vx * dx + vy * dy;
          if (proj <= 10) continue;
          const ortho = Math.abs(vx * dy - vy * dx);
          const score = proj + ortho * 2.2;
          if (score < bestScore) {
            bestScore = score;
            best = n;
          }
        }
        if (best) {
          const el = stage.querySelector('g[data-person="' + best.id + '"]');
          el?.focus(focusOptions);
          $('#status').textContent = short(best.id);
          jumpToAtlasPoint(best.x, best.y, 0.85);
          return;
        }
      }
    }
    const c = view.cam;
    if (scene) {
      c.yaw += dx * 0.25;
      c.tilt = clamp(c.tilt + dy * 0.1, portableGrove.matches ? -0.5 : -0.04, 1.22);
    } else {
      c.x += dx * 32;
      c.y += dy * 32;
    }
    paint();
    writeState();
  }
});
const fingers = new Map();
let gesture;
let velYaw = 0,
  velTilt = 0,
  lastMoveAt = 0,
  inertiaRaf = 0;
function stopInertia() {
  cancelAnimationFrame(inertiaRaf);
  inertiaRaf = 0;
  velYaw = 0;
  velTilt = 0;
}
function runInertia() {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !scene || performance.now() - lastMoveAt > 90) {
    velYaw = 0;
    velTilt = 0;
    return;
  }
  if (Math.abs(velYaw) < 0.001 && Math.abs(velTilt) < 0.0008) return;
  const c = view.cam;
  let prev = performance.now();
  const step = (now) => {
    if (!scene || fingers.size || (Math.abs(velYaw) < 0.0007 && Math.abs(velTilt) < 0.0005)) {
      inertiaRaf = 0;
      writeState();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.004, (now - prev) / 1000));
    prev = now;
    const frameScale = dt * 60;
    c.yaw += velYaw * frameScale;
    c.tilt = clamp(c.tilt + velTilt * frameScale, portableGrove.matches ? -0.55 : -0.04, 1.3);
    const damp = Math.exp(-6.8 * dt);
    velYaw *= damp;
    velTilt *= damp;
    paint();
    inertiaRaf = requestAnimationFrame(step);
  };
  inertiaRaf = requestAnimationFrame(step);
}
const point = () => {
  const [a, b] = fingers.values(),
    r = stage.getBoundingClientRect();
  return {
    x: (b ? (a.x + b.x) / 2 : a.x) - r.left - r.width / 2,
    y: (b ? (a.y + b.y) / 2 : a.y) - r.top - r.height / 2,
    span: b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0,
  };
};
// Read the edge, never the first mention of a person or a nearby name in a list.
function kinEdge(name) {
  return view.id && name && index.get(view.id)?.find((step) => step.id === name && !conflict(step.e))?.e;
}
function showKinPreview(name, pointY) {
  if (view.child && name) return;
  const prior = $('#kinPreview');
  const e = kinEdge(name);
  if (!e && !prior) return;
  if (e && prior?.dataset.peer === name) return;
  prior?.remove();
  for (const el of stage.querySelectorAll('.kinPeer')) el.classList.remove('kinPeer');
  if (!e) return;
  const panel = document.createElement('div');
  panel.id = 'kinPreview';
  panel.dataset.peer = name;
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-atomic', 'true');
  const field = $('#field');
  const boundary = field.getBoundingClientRect();
  const related = Array.from(stage.querySelectorAll('[data-person]')).filter(
    (el) => el.dataset.person === name || el.dataset.person === view.id,
  );
  for (const el of related) el.classList.add('kinPeer');
  if (!scene) {
    const trace = Array.from(stage.querySelectorAll('[data-kin-trace]')).find(
      (p) => p.dataset.kinTrace === name,
    );
    trace?.classList.add('kinPeer');
  }
  const anchor = related.find((el) => el.dataset.person === name && el.getClientRects().length);
  const y = pointY ?? anchor?.getBoundingClientRect().top ?? boundary.top;
  const narrow = boundary.width < 720;
  const shortField = boundary.height < 500;
  panel.classList.toggle('slim', shortField);
  panel.classList.toggle('narrow', narrow);
  panel.classList.toggle('below', y < boundary.top + (narrow ? boundary.height / 2 : 104));
  panel.classList.toggle('uncertain', !verified(e) || interpretation(e));
  const person = (key) =>
    '<div><strong>' + short(key) + '</strong><span>' + escapeHTML(label(e, key)) + '</span></div>';
  const ref = e.evidence.refs[0];
  const mark = interpretation(e) ? '†' : e.kind === 'legal-parent' ? '□' : e.role === 'mother' ? '◇' : '·';
  field.append(panel);
  panel.innerHTML =
    person(e.from) +
    '<i aria-hidden="true">' +
    mark +
    '</i>' +
    person(e.to) +
    '<small>' +
    (ref ? escapeHTML(ref) + ' · ' : '') +
    escapeHTML(status(e)) +
    '</small>';
}
stage.addEventListener('pointerover', (e) => {
  if (!scene && view.id && e.pointerType !== 'touch' && !fingers.size)
    showKinPreview(e.target.closest('[data-person]')?.dataset.person, e.clientY);
});
// A stationary hold previews a bough. A normal tap still opens the person.
let branchHold = 0,
  heldBranch = false;
function releaseBranch() {
  clearTimeout(branchHold);
  if (heldBranch) {
    scene?.setHover(null);
    showKinPreview(null);
  }
  heldBranch = false;
}
stage.addEventListener('pointerdown', (e) => {
  if (!fingers.size) clickOff = false;
  if (view.kings) return;
  const mm = e.target.closest('#atlasMinimap');
  if (mm) {
    const r = mm.getBoundingClientRect();
    const ax = clamp((e.clientX - r.left) / r.width, 0, 1) * (+mm.dataset.aw || 1);
    const ay = clamp((e.clientY - r.top) / r.height, 0, 1) * (+mm.dataset.ah || 1);
    jumpToAtlasPoint(ax, ay, 0.85);
    return;
  }
  if (e.button || e.target.closest('.stepper,.exhibit,#atlasTour')) return;
  pointerClicking = true;
  stopInertia();
  fingers.set(e.pointerId, e);
  gesture = point();
  clickOff = fingers.size > 1;
  releaseBranch();
  if ((scene || view.id) && e.pointerType === 'touch' && !clickOff) {
    const current = scene;
    const rect = stage.getBoundingClientRect();
    const name =
      e.target.closest('[data-person]')?.dataset.person ||
      scene?.pick(e.clientX - rect.left, e.clientY - rect.top);
    if (name && (!view.id || kinEdge(name)))
      branchHold = setTimeout(() => {
        if (current !== scene || !fingers.has(e.pointerId) || clickOff) return;
        heldBranch = clickOff = true;
        if (current) current.setHover(name);
        else showKinPreview(name, e.clientY);
      }, 350);
  }
});
stage.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) {
    if (scene && !fingers.size && e.pointerType !== 'touch') {
      const jointBtn = e.target.closest?.(
        '.joint[data-person], .eraRuler [data-person], .exhibit [data-person]',
      );
      const rect = stage.getBoundingClientRect();
      const hit = jointBtn
        ? jointBtn.dataset.person
        : scene.pick(e.clientX - rect.left, e.clientY - rect.top);
      stage.style.cursor =
        hit || scene.pickLink(e.clientX - rect.left, e.clientY - rect.top) >= 0 ? 'pointer' : '';
      scene.setHover?.(hit);
    }
    return;
  }
  fingers.set(e.pointerId, e);
  const p = point(),
    dx = p.x - gesture.x,
    dy = p.y - gesture.y;
  if ((!clickOff || heldBranch) && Math.hypot(dx, dy) < 4) return;
  releaseBranch();
  clickOff = true;
  if (stage.hasPointerCapture(e.pointerId) === false) stage.setPointerCapture(e.pointerId);
  const c = view.cam;
  if (p.span && gesture.span) zoom(p.span / gesture.span, gesture.x, gesture.y);
  if (scene && !p.span) {
    lastMoveAt = performance.now();
    velYaw = dx * 0.009;
    velTilt = dy * 0.006;
    c.yaw += velYaw;
    c.tilt = clamp(c.tilt + velTilt, portableGrove.matches ? -0.55 : -0.04, 1.3);
  } else {
    c.x += dx;
    c.y += dy;
  }
  gesture = p;
  paint();
});
for (const event of ['pointerup', 'pointercancel'])
  window.addEventListener(event, (e) => {
    if (!fingers.delete(e.pointerId)) return;
    releaseBranch();
    if (fingers.size) gesture = point();
    else {
      writeState();
      if (scene) runInertia();
      // A fresh primary pointerdown starts a new gesture even if the previous
      // hold, pinch or drag generated no click at all.
      if (event === 'pointercancel') pointerClicking = false;
    }
  });
stage.addEventListener('pointerleave', () => {
  stage.style.cursor = '';
  scene?.setHover?.(null);
  showKinPreview(null);
});
stage.addEventListener(
  'wheel',
  (e) => {
    if (view.kings) return;
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    zoom(
      Math.exp(-clamp(e.deltaY, -150, 150) * 0.0015),
      e.clientX - r.left - r.width / 2,
      e.clientY - r.top - r.height / 2,
    );
  },
  { passive: false },
);
stage.addEventListener('scroll', () => {
  if (stage.scrollLeft || stage.scrollTop) {
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
  }
});
stage.addEventListener('focusin', (e) => {
  if (pointerClicking) return;
  if (!scene && view.id) showKinPreview(e.target.closest('[data-person]')?.dataset.person);
  const joint =
    scene && e.target.closest('.joint[data-person], .eraRuler [data-person], .exhibit [data-person]');
  if (joint) scene.setHover?.(joint.dataset.person);
  const g = lastAtlasOut && e.target.closest('g[data-person]');
  if (g) {
    const key = g.dataset.person;
    const pt = lastAtlasOut.minimapNodes?.find((n) => n.id === key);
    if (pt) jumpToAtlasPoint(pt.x, pt.y, 1.07);
  }
});
stage.addEventListener('focusout', (e) => {
  if (view.id && !scene) showKinPreview(null);
  const next = e.relatedTarget;
  if (scene && (!next || !stage.contains(next) || (view.id && !next.closest?.('.joint'))))
    scene.setHover?.(null);
});
for (const i of document.querySelectorAll('i[data-icon]')) i.innerHTML = icon(i.dataset.icon);
$('#seal').innerHTML = treeSeal();
const initialStory = new URL(location.href).searchParams.get('story');
const initialCluster = new URL(location.href).searchParams.get('cluster');
view = history.state?.folio || readState();
tint();
startBook();
if (initialStory) storybook(initialStory);
else if (['matthew-1', 'luke-3'].includes(initialCluster) && !view.id) gospel(true);
readingPanels.restore(true);
addEventListener('resize', () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const previous = document.activeElement;
    const scope = previous.closest('#stage, #bookGuide, #mast, #legend, #lens');
    const key = scope && ['trace', 'person', 'branch', 'act', 'strand', 'walk', 'segment'].find(
      (k) => previous.dataset[k] !== undefined);
    if (page) savePlace();
    draw();
    // Mobile browser chrome can resize the viewport between two arrow keys.
    // Only restore a control actually removed by this redraw.
    if (key && !previous.isConnected && document.activeElement === document.body) {
      const selector = previous.localName + '[data-' + key + '="' + CSS.escape(previous.dataset[key]) + '"]';
      const target = [...(document.getElementById(scope.id)?.querySelectorAll(selector) || [])]
        .find((el) => el.getClientRects().length);
      target?.focus(focusOptions);
    }
  });
});
document.fonts.ready.then(() => {
  alignBirthLine();
  if (scene) scene.measureNames();
  else if (!page) paint();
});
function openSpread(n = 0) {
  n = clamp(n, 0, sheets.length - 1);
  const item = sheets[n];
  modalOpen(
    item.name,
    '<div class="sheet-nav">' +
      '<button class="iconbtn" data-sheet="' +
      (n - 1) +
      '" ' +
      (n === 0 ? 'disabled' : '') +
      ' aria-label="Предыдущий лист">' +
      icon('prev') +
      '</button>' +
      '<select aria-label="Лист родословия">' +
      sheets
        .map(
          (s, i) =>
            '<option value="' +
            i +
            '" ' +
            (n === i ? 'selected' : '') +
            '>' +
            (i + 1) +
            ' · ' +
            s.name +
            '</option>',
        )
        .join('') +
      '</select>' +
      '<button class="iconbtn" data-sheet="' +
      (n + 1) +
      '" ' +
      (n === sheets.length - 1 ? 'disabled' : '') +
      ' aria-label="Следующий лист">' +
      icon('next') +
      '</button>' +
      '<button class="iconbtn" data-act="print-one" title="Печать этого листа" aria-label="Печать этого листа">' +
      icon('print') +
      '</button>' +
      '<button class="iconbtn" data-act="print" title="Печать всех 13 листов" aria-label="Печать всех листов">' +
      icon('book') +
      '</button><button class="iconbtn svgBtn" data-act="export-svg" title="Скачать векторный SVG" aria-label="Скачать SVG">SVG</button></div>' +
      '<p>' +
      item.caption +
      '</p><div class="readerPan"><span>Весь лист</span><input type="range" min="0" max="100" step="1" value="0" aria-label="Горизонтальная прокрутка листа"></div><div class="sheetScroll">' +
      sheetGraphic(item) +
      '</div><div class="sheetModeRow"><button class="sheetListToggle" type="button" aria-pressed="false">Список имён (' +
      item.cells.size +
      ')</button></div><div class="sheetMobileList" hidden></div><p class="footnote">Лист ' +
      (n + 1) +
      ' из ' +
      sheets.length +
      ' · Нажмите имя для сверки. Пунктир — связь ожидает сверки или требует оговорки. Штрих с точкой — брак. Зелёная линия — материнская.</p>',
    'spread',
  );
  dialog.dataset.sheet = n;
  dialog.querySelector('select').addEventListener('change', (ev) => openSpread(+ev.target.value));
  dialog.querySelector('select').focus(focusOptions);
  dialog.scrollTop = 0;
  const scroller = dialog.querySelector('.sheetScroll');
  const mobileList = dialog.querySelector('.sheetMobileList');
  const toggleBtn = dialog.querySelector('.sheetListToggle');
  toggleBtn?.addEventListener('click', () => {
    const listMode = toggleBtn.getAttribute('aria-pressed') !== 'true';
    toggleBtn.setAttribute('aria-pressed', String(listMode));
    toggleBtn.textContent = listMode ? 'Показать схему' : 'Список имён (' + item.cells.size + ')';
    scroller.hidden = listMode;
    dialog.querySelector('.readerPan').hidden = listMode;
    mobileList.innerHTML = listMode ? [...item.cells.keys()].map((id) => personButton(id)).join('') : '';
    mobileList.hidden = !listMode;
  });
  const slider = dialog.querySelector('.readerPan input');
  const range = () => scroller.scrollWidth - scroller.clientWidth;
  slider.addEventListener('input', () => {
    scroller.scrollLeft = (range() * slider.valueAsNumber) / 100;
  });
  scroller.addEventListener(
    'scroll',
    () => {
      slider.value = String(Math.round((100 * scroller.scrollLeft) / Math.max(1, range())));
    },
    { passive: true },
  );
  const here = item.cells.get(view.id);
  if (here) scroller.scrollLeft = (here.x / 1060) * scroller.scrollWidth - scroller.clientWidth / 2;
}
