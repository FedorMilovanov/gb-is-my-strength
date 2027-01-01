// The printable notes and fragment links also work without JS. Upgrade only
// once the shared Reader can own placement, focus, scroll locking and Escape.
function connectReadingNotes() {
  const controller = window.GBArticleTooltips;
  if (controller?.owner !== 'article-inline-tooltip') return;
  for (const article of document.querySelectorAll('.rf-prose')) {
    for (const link of article.querySelectorAll('a.rf-marker')) {
      const id = link.hash.slice(1);
      const note = document.getElementById(id);
      const source = note?.querySelector('.rf-original');
      const locator = note?.querySelector('small');
      const commentary = note?.querySelector('p');
      if (!source || !locator || !commentary) continue;

      const marker = document.createElement('span');
      marker.className = 'rf-marker fn-marker';
      marker.dataset.noteId = id;
      marker.dataset.readerExclude = 'note';
      marker.dataset.ttsPolicy = 'exclude';
      marker.setAttribute('aria-label', link.getAttribute('aria-label'));
      marker.setAttribute('aria-haspopup', 'dialog');
      marker.textContent = link.textContent;

      const tip = document.createElement('span');
      tip.className = 'tooltip rf-document';
      tip.setAttribute('role', 'dialog');
      tip.setAttribute('aria-label', link.getAttribute('aria-label'));
      tip.inert = true;
      const title = source.cloneNode(true);
      title.className = 'rf-document-title';
      const text = document.createElement('span');
      text.textContent = commentary.textContent;
      const close = document.createElement('button');
      close.type = 'button';
      close.dataset.tooltipClose = '';
      close.textContent = 'Закрыть';
      const header = document.createElement('span');
      header.className = 'rf-document-bar';
      const label = note.querySelector('.rf-label')?.textContent ?? '';
      header.append('Источник ' + label, close);
      tip.append(header, title, locator.cloneNode(true), text);
      marker.append(tip);
      link.replaceWith(marker);
    }
    controller.init(article);
  }
}

if (window.GBArticleTooltips) connectReadingNotes();
else window.addEventListener('gb:article-interactions-ready', connectReadingNotes, {once:true});
