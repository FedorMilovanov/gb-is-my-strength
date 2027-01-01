// A bibliography entry or definition can be cited from several passages.
// Number occurrences per destination, in DOM order, when enhancing the markers.
const counts = new Map<string, number>();

export function identifyPassage(trigger: HTMLElement, target: string) {
  const occurrence = (counts.get(target) ?? 0) + 1;
  counts.set(target, occurrence);
  trigger.id = `passage-${target}-${occurrence}`;
}

// Called only for an unmodified activation of a card's local link.
// Both directions use native fragments, focus and browser history.
export function rememberPassage(trigger: HTMLElement | null, link: HTMLAnchorElement) {
  if (!trigger?.id || !link.hash || link.origin !== location.origin ||
      link.pathname !== location.pathname || link.search !== location.search) return;
  const entry = document.getElementById(link.hash.slice(1));
  if (!entry?.matches('.lawson-bibliography > ol > li, .lawson-glossary-card')) return;
  let back = entry.querySelector<HTMLAnchorElement>(':scope > .lawson-passage-return');
  if (!back) {
    back = document.createElement('a');
    back.className = 'lawson-passage-return';
    back.setAttribute('data-reader-exclude', '');
    back.setAttribute('data-pagefind-ignore', '');
    back.textContent = 'Вернуться к тексту';
    entry.prepend(back);
  }
  back.href = '#' + trigger.id;
}
