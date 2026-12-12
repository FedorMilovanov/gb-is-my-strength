export const LIBRARY_SECTION = 'Библия — история и археология';
export const BATCH_SIZE = 20;
export const DIRECTIONS = [
  { id: 'archaeology', title: 'Археология', categories: ['Библейская археология', 'Археология'], description: 'Таблички, надписи, печати, города и материальные свидетельства библейской эпохи.' },
  { id: 'manuscripts', title: 'Древние рукописи', categories: ['Древние рукописи'], description: 'Свитки, кодексы, текстовые традиции и история передачи библейского текста.' },
  { id: 'documents', title: 'Исторические документы', categories: ['Исторические документы'], description: 'Царские хроники, архивы, административные записи и свидетельства соседних народов.' },
  { id: 'geography', title: 'Историческая география', categories: ['Историческая география'], description: 'Древние города, маршруты, границы царств и география библейских событий.' },
  { id: 'languages', title: 'Языки и культура', categories: ['Языки и культура'], description: 'Аккадский, арамейский, древнееврейский, титулы, обычаи и повседневность древнего мира.' },
  { id: 'history', title: 'История библейского мира', categories: ['История библейского мира'], description: 'Народы, империи, правители и исторические обстоятельства, в которых разворачивалась библейская история.' },
];
interface PublicationRecord { status?: string; publicationStatus?: string; publicationGate?: string }
interface CatalogItem extends PublicationRecord { url: string; type?: string; title?: string; section?: string; description?: string; priority?: number; modifiedTime?: string; readTime?: number }
interface RoutePolicy extends PublicationRecord { librarySection?: string; topicCategory?: string; contentKind?: string; searchManifestPolicy?: string; indexPolicy?: string }
const held = (record?: PublicationRecord) => [record?.status,record?.publicationStatus,record?.publicationGate].includes('PUBLICATION_HOLD');
const num = (value?: number) => Number.isFinite(value) ? Number(value) : 0;
const date = (value?: string) => { const t=Date.parse(value || ''); return Number.isFinite(t) ? t : 0; };
export function buildResearchCatalog(items: readonly CatalogItem[], owners: Record<string, PublicationRecord>, policies: Record<string, RoutePolicy>) {
  const occurrences = new Map<string, number>();
  for (const item of items) occurrences.set(item.url,(occurrences.get(item.url)||0)+1);
  const published = items.filter(item => {
    const owner=owners[item.url], policy=policies[item.url];
    return item.type==='article' && item.section===LIBRARY_SECTION &&
      /^\/articles\/(?:[a-z0-9-]+\/)+$/.test(item.url) && occurrences.get(item.url)===1 &&
      Boolean(item.title?.trim()) && owner?.status==='production-dist' &&
      policy?.librarySection===LIBRARY_SECTION && policy.contentKind==='article' &&
      policy.searchManifestPolicy==='include' && policy.indexPolicy==='index' &&
      !held(item) && !held(owner) && !held(policy);
  }).sort((a,b)=>num(b.priority)-num(a.priority)||date(b.modifiedTime)-date(a.modifiedTime)||String(a.title).localeCompare(String(b.title),'ru')||a.url.localeCompare(b.url));
  const groups = [...DIRECTIONS,{id:'other',title:'Другие исследования',categories:[],description:''}].map(direction=>{
    const rows=published.filter(item=>{
      const category=policies[item.url].topicCategory||'';
      return direction.id==='other' ? !DIRECTIONS.some(d=>d.categories.includes(category)) : direction.categories.includes(category);
    });
    const batches=Array.from({length:Math.ceil(rows.length/BATCH_SIZE)},(_,i)=>rows.slice(i*BATCH_SIZE,(i+1)*BATCH_SIZE));
    return {...direction,rows,batches};
  });
  return {published,groups};
}
