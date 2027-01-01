// A shared series cover belongs to the group, not to one of the links.
// Compare resolved URLs, without conflating crops, revisions or <picture>
// alternatives. No image requests, decoding or layout reads are needed.
export function installArticleRelatedCovers() {
  for (const list of document.querySelectorAll('main .related-articles > .related-articles__list')) {
    const cards = [...list.children];
    if (cards.length < 2 || !cards.every(card => card.matches('.related-articles__item'))) continue;
    const images = cards.map(card => card.querySelector(
      ':scope > div.related-articles__img-wrap:not([role], [tabindex]) > img.related-articles__img:only-child:not([srcset], [usemap], [tabindex])'
    ));
    const src = images[0]?.src;
    if (!src || !images.every(img => img?.getAttribute('src')?.trim() && img.src === src)) continue;

    const group = document.createElement('div');
    group.className = 'related-articles__collection';
    const artwork = images[0].parentElement;
    // The title of the first recommendation no longer describes the illustration.
    images[0].alt = '';
    list.before(group);
    group.append(artwork);
    // Preserve keyboard focus if a deep link reached the list before startup.
    if (group.moveBefore) group.moveBefore(list, null);
    else group.append(list);
  }
}
