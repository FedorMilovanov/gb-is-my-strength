/** Shared build-time editorial admission; no independent publication registry. */
/** @param {unknown} value */
export function hasExplicitUpdateDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}

/**
 * @param {{status?: string, publicationStatus?: string, publicationGate?: string}|undefined} item
 * @param {{status?: string, publicationStatus?: string, publicationGate?: string}|undefined} owner
 */
export function isPublishedRoute(item, owner) {
  const held = /** @param {{status?: string, publicationStatus?: string, publicationGate?: string}|undefined} record */ (record) => [record?.status, record?.publicationStatus, record?.publicationGate].includes('PUBLICATION_HOLD');
  return owner?.status === 'production-dist' && !held(owner) && !held(item);
}

/**
 * @param {{id: string, articleUrl: string, date: string}} entry
 * @param {{url?: string, type?: string, publishedTime?: string, modifiedTime?: string, status?: string, publicationStatus?: string, publicationGate?: string}|undefined} item
 * @param {{status?: string, publicationStatus?: string, publicationGate?: string}|undefined} owner
 */
export function assertPublishedEditorialUpdate(entry, item, owner) {
  if (!item || item.type !== 'article' || item.url !== entry.articleUrl || !isPublishedRoute(item, owner)) {
    throw Error('Editorial update article is not admitted for publication: ' + entry.id);
  }
  const published = Date.parse(item.publishedTime || '');
  const modified = Date.parse(item.modifiedTime || '');
  const event = Date.parse(entry.date || '');
  if (!hasExplicitUpdateDate(entry.date) || !Number.isFinite(published) || !Number.isFinite(modified) || published > event || event > modified) {
    throw Error('Editorial update date outside publication interval: ' + entry.id);
  }
}
