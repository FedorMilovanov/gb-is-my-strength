(() => {
  const all = selector => [...document.querySelectorAll(selector)];
  const el = id => document.getElementById(id);
  const items = all('.item'), cards = all('article'), tabs = all('[data-tab]');
  const names = all('.callout'), zones = all('.land');
  const index = document.querySelector('nav');
  const reading = document.querySelector('.reading');
  const dialog = document.createElement('dialog');
  document.body.append(dialog);
  dialog.append(el('explanation'));
  dialog.querySelector('h2').id = 'guide-title';
  dialog.setAttribute('aria-labelledby', 'guide-title');
  el('guide').onclick = () => dialog.showModal();
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  el('theme').onclick = () => {
    const dark = document.body.classList.toggle('dark');
    el('theme').setAttribute('aria-pressed',String(dark));
    el('theme').textContent = dark ? 'Светлая тема' : 'Тёмная тема';
  };
  const last = { land:'manasseh_w',refuge:'refuge-naphtali',event:'jericho' };
  let choices, pos;
  function show() {
    const id = location.hash.slice(1);
    const active = names.find(a => a.dataset.id === id) || names.find(a => a.dataset.id === 'manasseh_w');
    const {mode,region} = active.dataset;
    const key = active.dataset.id;
    last[mode] = key;
    document.body.dataset.mode = mode;
    el('legend').textContent = {land:'Условные границы',refuge:'Цвет обозначает удел',event:'Примерные места'}[mode];
    choices = items.filter(a => a.dataset.mode === mode);
    pos = choices.findIndex(a => a.dataset.id === key);
    tabs.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.tab === mode)));
    cards.forEach(article => { article.hidden = article.id !== key; });
    for (const link of [...items,...names]) {
      link.toggleAttribute('hidden',link.dataset.mode !== mode);
      if (link.dataset.id === key) link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    }
    for (const area of zones) {
      const current = area.dataset.zone;
      area.classList.toggle('selected',current === region);
      area.classList.toggle('paired',mode === 'land' && region.startsWith('manasseh_') &&
        current.startsWith('manasseh_') && current !== region);
      const target = names.find(a => a.dataset.mode === mode && a.dataset.region === current);
      area.classList.toggle('included',Boolean(target));
      area.onclick = target ? () => select(target.dataset.id) : null;
    }
    const selected = choices[pos];
    index.scrollLeft = selected.offsetLeft - index.offsetLeft - (index.clientWidth - selected.offsetWidth) / 2;
    index.scrollTop = selected.offsetTop - index.offsetTop - (index.clientHeight - selected.offsetHeight) / 2;
    el('counter').textContent = (pos+1)+' / '+choices.length;
    reading.scrollTop = 0;
  }
  function select(id) {
    if (location.hash !== '#'+id) {
      try {history.pushState(null,'','#'+id);}
      catch {location.hash = id;}
    }
    show();
  }
  for(const a of all('a[href^="#"]')) a.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    const id = a.getAttribute('href').slice(1);
    select(id);
    if (a.matches('.related')) {
      el(id).focus({preventScroll:true});
      if (matchMedia('(max-width:860px)').matches) reading.scrollIntoView({block:'start'});
    }
  };
  for (const b of tabs) b.onclick = () => select(last[b.dataset.tab]);
  el('next').onclick = () => select(choices[(pos+1)%choices.length].dataset.id);
  el('prev').onclick = () => select(choices[(pos+choices.length-1)%choices.length].dataset.id);
  index.onkeydown = e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const at = choices.indexOf(e.target);
    if (at < 0) return;
    const next = {ArrowDown:at+1,ArrowRight:at+1,ArrowUp:at-1,ArrowLeft:at-1,Home:0,End:choices.length-1}[e.key];
    if (!Number.isInteger(next)) return;
    e.preventDefault();
    choices[(next+choices.length)%choices.length].focus();
  };
  addEventListener('hashchange',show);
  document.documentElement.classList.add('enabled');
  show();
})();