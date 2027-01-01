// Older templates use an hourglass, a stopwatch or plain minutes. Enhance
// only simple text spans. Authored SVG, links, dates and draft labels stay put.
export function installArticleBylines() {
  const selector = 'main .article-header > .article-byline > .article-byline__sep + span:not([class])';
  for (const span of document.querySelectorAll(selector)) {
    if (span.attributes.length || span.childElementCount) continue;
    const match = span.textContent.trim().match(/^(?:[⏳⏱]\uFE0F?\s*)?(\d+\s+мин)$/u);
    if (!match) continue;
    const ns = 'http://www.w3.org/2000/svg';
    const clock = document.createElementNS(ns, 'svg');
    clock.setAttribute('viewBox', '0 0 24 24');
    clock.setAttribute('width', '14');
    clock.setAttribute('height', '14');
    clock.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18ZM12 6.5V12l3.5 2');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    clock.append(path);
    span.className = 'article-byline__duration';
    span.replaceChildren(clock, ' ' + match[1]);
  }
}
