import { parseFragment, serialize, type DefaultTreeAdapterTypes as DOM } from 'parse5';

type Element = DOM.Element;
const elements = (node: DOM.ParentNode) => node.childNodes.filter((c): c is Element => 'tagName' in c);
const text = (node: DOM.ChildNode): string => 'childNodes' in node
  ? node.childNodes.map(text).join('') : 'value' in node ? node.value : '';
const attr = (node: Element, key:string) => node.attrs.find(a=>a.name===key);
const role = (node: Element, value:string) => node.attrs.push({name:'role', value});

// On small screens every comparison reads down a single column. Preserve the
// native header relationships and supply visible labels from the same headings.
function prepareTable(table: Element) {
  const head = elements(table).find(e=>e.tagName==='thead');
  const body = elements(table).find(e=>e.tagName==='tbody');
  if (!head || !body || elements(head).length !== 1) throw Error('Таблица без заголовков');
  const header = elements(head)[0];
  const cols = elements(header);
  if (!cols.length || cols.some(c=>c.tagName!=='th'||!text(c).trim())) throw Error('Не указано имя столбца');
  role(table,'table');
  role(head,'rowgroup');
  role(body,'rowgroup');
  role(header,'row');
  for (const cell of cols) {
    role(cell,'columnheader');
    cell.attrs.push({name:'scope', value:'col'});
  }
  for (const tr of elements(body)) {
    const cells = elements(tr);
    if (cells.length !== cols.length) throw Error('Число ячеек отличается от числа заголовков');
    role(tr,'row');
    cells.forEach((cell,i)=>{
      role(cell,'cell');
      const label = elements(parseFragment('<span class="at-col-label" aria-hidden="true"></span>'))[0];
      label.childNodes.push({nodeName:'#text', value:text(cols[i]).trim(), parentNode:label});
      label.parentNode=cell;
      cell.childNodes.unshift(label);
    });
  }
}

// Keep the manuscript number in the heading, including in its accessible
// name and in copied text. The generated id and the TOC stay unchanged.
function markSectionNumber(h:Element) {
  const first = h.childNodes[0];
  if (first?.nodeName !== '#text' || !('value' in first)) return;
  const number = first.value.match(/^\d+\.(?=\s)/)?.[0];
  if (!number) return;
  const mark = elements(parseFragment('<span class="at-section-number"></span>'))[0];
  mark.childNodes.push({nodeName:'#text', value:number, parentNode:mark});
  mark.parentNode=h;
  first.value=first.value.slice(number.length);
  h.childNodes.unshift(mark);
}

export function prepareReading(code:string, paths:ReadonlyMap<string,string>, filename:string) {
  const document = parseFragment(code);
  const links: {heading:string, url:string}[] = [];
  let heading = '';
  function walk(node:Element) {
    if (['h2','h3'].includes(node.tagName)) heading = attr(node,'id')?.value ?? '';
    if (node.tagName==='h2') markSectionNumber(node);
    if (node.tagName==='table') prepareTable(node);
    const href = attr(node,'href');
    if (node.tagName==='a' && href) {
      const url = href.value;
      if (/^https?:\/\//i.test(url)) {
        links.push({heading,url:new URL(url).href});
      } else if (url.startsWith('../')) {
        // Research notes remain private. Keep their inline text and emphasis.
        node.nodeName = node.tagName = 'span';
        node.attrs = [];
      } else {
        const [file,...fragment] = url.replace(/^\.\//,'').split('#');
        const target = paths.get(file || filename);
        if (!target) throw Error('Неизвестная ссылка ' + url + ' в ' + filename);
        href.value = target + (fragment.length ? '#' + fragment.join('#') : '');
      }
    }
    elements(node).forEach(walk);
  }
  elements(document).forEach(walk);
  return { body:serialize(document),links };
}
