/** Assemble a portable proof using the route's actual adapters, never a hand-written tree. */
import { explorerData } from './explore-data.mjs';
import { template } from './shell.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import {
  adaptPublishableGenealogy,
  adaptPublishableRelationEvidence,
} from '../../../src/components/genealogy/publishableAdapter.mjs';
const dir = fileURLToPath(new URL('.', import.meta.url));
const root = join(dir, '../../..');
const [, , target, folder = join(root, 'data/genealogy/v2/publishable')] = process.argv;
assert(target, 'node build.mjs <output.html> [publishable-directory]');
const read = (f) => JSON.parse(readFileSync(join(folder, f + '.json'), 'utf8'));
const input = {
  persons: read('persons'),
  relations: read('relations'),
  textualAssertions: read('textual-assertions'),
};
const people = adaptPublishableGenealogy(input);
const edges = adaptPublishableRelationEvidence(input);
const sequences = read('gospel-sequences').sequences;
const book = Object.fromEntries(
  people.map((p, i) => [p.id, { ...p, uid: input.persons[i].id, first: input.persons[i].firstRef.ru }]),
);
assert.deepEqual([people.length, edges.length], book.nahor_haran ? [155, 182] : [154, 181]);
assert.equal(book.bethuel.father, book.nahor_haran ? 'nahor_haran' : 'nahor_serug');
assert.equal(book.jacob.children.length, 12);
assert.equal(book.jesus.father, null);
assert.equal(book.jesus.mother, 'mary');
assert.ok(edges.some((e) => e.kind === 'legal-parent' && e.from === 'joseph_nt' && e.to === 'jesus'));
assert.ok(edges.every((e) => book[e.from] && book[e.to]));
assert.deepEqual(
  sequences.map((x) => x.occurrences.length),
  [42, 76],
);
for (const line of sequences)
  for (const entry of line.occurrences) assert.equal(book[entry.sourcePersonId]?.uid, entry.personId);
assert(!sequences[1].occurrences.some((e) => e.sourcePersonId === 'mary'));
const repositoryJSON = (path) => JSON.parse(readFileSync(join(root, 'data', path), 'utf8'));
const timeline = repositoryJSON('atlas/generated/timeline-kings-prophets.json');
const { united, israel, judah, empires, ...prophets } = timeline.lanes;
const entries = Object.values(timeline.lanes).flat();
const ids = new Set(entries.map((r) => r.id));
assert.equal(ids.size, entries.length);
assert.equal(united.length + israel.length + judah.length, timeline.stats.kings);
assert.equal(Object.values(prophets).flat().length, timeline.stats.prophets);
assert.equal(empires.length, timeline.stats.emperors);
assert.equal(timeline.events.length, timeline.stats.events);
assert.equal(new Set(timeline.events.map((e) => e.id)).size, timeline.events.length);
for (const { id, start, end, label } of entries) {
  assert(/^[a-z0-9-]+$/.test(id) && label && Number.isInteger(start) && Number.isInteger(end));
  assert(start <= end && start >= timeline.range.start && end <= timeline.range.end);
}
for (const { id, year } of timeline.events)
  assert(
    /^[a-z0-9-]+$/.test(id) &&
      Number.isInteger(year) &&
      year >= timeline.range.start &&
      year <= timeline.range.end,
  );
// A separate reference index. Never import unreviewed edges or join people by display name.
const published = new Map(people.map((p) => [book[p.id].uid, p.id]));
const register = repositoryJSON('genealogy/v2/persons.json').map(({ id, ru, firstRef }) => {
  assert(ru.name && firstRef.ru);
  return [ru.name, firstRef.ru, Boolean(ru.review), published.get(id) || null];
});

const fonts = [];
for (const [family, file, weights] of [
  ['Inter', 'inter', [400, 600]],
  ['Literata', 'literata', [400, 600]],
  ['CormorantGaramond', 'cormorant-garamond', [600]],
  ['NotoSerifHebrew', 'notoserifhebrew', [400]],
]) {
  for (const weight of weights)
    for (const lang of family === 'NotoSerifHebrew' ? ['hebrew'] : ['latin', 'cyrillic']) {
      const normal = (file === 'inter' && lang === 'cyrillic') || lang === 'hebrew' ? '' : '-normal';
      const name =
        family + '/' + file + '-' + (lang === 'hebrew' ? '' : lang + '-') + weight + normal + '.woff2';
      const bytes = readFileSync(join(root, 'fonts', name)).toString('base64');
      fonts.push(
        '@font-face{font-family:' +
          family +
          ';font-weight:' +
          weight +
          ';src:url(data:font/woff2;base64,' +
          bytes +
          ') format("woff2");unicode-range:' +
          (lang === 'cyrillic'
            ? 'U+0400-052F'
            : lang === 'hebrew'
              ? 'U+0590-05FF'
              : 'U+0000-024F,U+2000-206F') +
          '}',
      );
    }
}
const file = (name) => readFileSync(join(dir, name), 'utf8');
const bible = repositoryJSON('bible/public-domain-russyn.json');
assert.equal(bible._meta.publicationState, 'PUBLICATION_APPROVED');
assert.equal(bible._meta.rightsState, 'PUBLICATION_ELIGIBLE');

const greek = JSON.parse(file('greek.json'));
const passages = {};
const anchors = {};
const names = {
  NUM: 'Чис',
  PSA: 'Пс',
  JHN: 'Ин',
  '1SA': '1 Цар',
  GEN: 'Быт',
  MAT: 'Мф',
  LUK: 'Лк',
  EXO: 'Исх',
  '2KI': '4 Цар',
  RUT: 'Руфь',
  '1KI': '3 Цар',
  '2SA': '2 Цар',
  '1CH': '1 Пар',
  ISA: 'Ис',
  JOS: 'Нав',
  '2CH': '2 Пар',
};
function add(osis) {
  const [raw, c, v] = osis.split('.');
  const code = raw.toUpperCase();
  const txt = bible.books[code]?.[c + ':' + v];
  assert(txt && names[code], 'Missing reading ' + osis);
  const key = code + '.' + c + '.' + v;
  passages[key] = [names[code] + ' ' + c + ':' + v, txt];
  return key;
}
for (const row of input.persons) anchors[row.v1Id] = add(row.firstRef.osis);
for (const [prefix, list] of Object.entries({
  'GEN.35': [18, 23, 24, 25, 26],
  'GEN.29': [32, 33, 34, 35],
  'GEN.30': [6, 8, 11, 13, 18, 20, 21, 24],
  'GEN.41': [51, 52],
  'GEN.48': [13, 14, 17, 18, 19, 20],
  'GEN.10': [2, 4, 6, 7, 26, 27, 28, 29],
  'GEN.49': [13, 14, 15, 16, 17, 19, 20, 21],
  'GEN.5': [24],
  '1CH.5': [1, 2],
  'NUM.25': [13],
  'PSA.105': [30, 31],
  'ISA.11': [1],
  'RUT.1': [16, 22],
  'RUT.2': [2, 3, 12],
  'RUT.4': [13, 17, 21, 22],
  'MAT.1': [3, 5, 6, 8, 11, 12, 13, 16],
  '1CH.3': [11, 12],
  '2KI.11': [1, 2, 3, 21],
  '2KI.14': [21],
  '2CH.26': [1],
  'LUK.3': [23, 24, 25, 26, 27, 30, 31, 35, 36, 37, 38],
}))
  for (const v of list) add(prefix + '.' + v);
const rawPeople = repositoryJSON('genealogy/v2/persons.json');
for (const uid of ['bilhah--gen-29-29', 'zilpah--gen-29-24']) {
  assert(rawPeople.some((r) => r.id === uid));
  assert(!input.persons.some((r) => r.id === uid), 'A text-only mother was admitted. Reconcile the chapter.');
}
// Resolve only references already attached to an edge. A person's first
// appearance is not evidence that the two people are related.
const codesByName = new Map(Object.entries(names).map(([code, ru]) => [ru.replaceAll(' ', ''), code]));
codesByName.set('Руф', 'RUT');
codesByName.set('Числ', 'NUM');
const citations = {};
for (const e of edges) {
  const refs = [...e.evidence.refs, ...e.textualAssertions.flatMap((t) => [t.fromRef, t.toRef])];
  for (const ref of refs) {
    if (Object.hasOwn(citations, ref)) continue;
    const match = /^(.+?)\s+(\d+):(\d+)(?:[–-](\d+))?$/u.exec(ref);
    assert(match, 'Unsupported edge citation ' + ref);
    const [, abbr, chapter, start, end = start] = match;
    const code = codesByName.get(abbr.replaceAll(' ', ''));
    assert(code && Number(start) <= Number(end), 'Unknown book or range ' + ref);
    citations[ref] = [];
    for (let n = Number(start); n <= Number(end); n++)
      citations[ref].push(add(code + '.' + chapter + '.' + n));
  }
}
const sources = { passages, citations, anchors, supplement: [], translation: bible._meta.translation };
for (const [k, [uid, term]] of Object.entries(greek)) {
  const p = book[k];
  assert(p && p.uid === uid && /[\u0370-\u03ff\u1f00-\u1fff]/u.test(term));
  if (!p.name.he && !p.name.greek) {
    p.name.greek = term;
    sources.supplement.push(k);
  }
}
for (const p of Object.values(book)) assert(p.name.he || p.name.greek);
assert.equal(sources.supplement.length, 47);
const research = explorerData({ root, book, read, input, add });
const source = { research, book, edges, sequences, timeline, register, sources };
const css = (
  file('folio.css') +
  '\n' +
  file('guide.css') +
  '\n' +
  file('explore.css') +
  '\n' +
  file('valley.css') + '\n' + file('kinship.css') + '\n' + file('weave.css') + '\n' + file('panels.css')
).replace(
  /url\((\w+\.webp)\)/g,
  (_, name) => 'url(data:image/webp;base64,' + readFileSync(join(dir, name)).toString('base64') + ')',
);
const js = [
  'model',
  'kinship',
  'weave',
  'plates',
  'atlas',
  'kings',
  'chapters',
  'sculpture',
  'readings',
  'garden',
  'explore',
  'guide',
  'panels',
  'app',
]
  .map((k) => file(k + '.js'))
  .join('\n');
assert(!/<\/script/i.test(js));
const html = template
  .replace('/*STYLE*/', () => fonts.join('\n') + css)
  .replace('/*BOOK*/', () => JSON.stringify(source).replaceAll('<', '\\u003c'))
  .replace('/*APP*/', () => js);
assert(!/url\([\x22']?[a-z]+\.webp/.test(html), 'unembedded artwork');
assert(!/\/\*(BOOK|STYLE|APP)\*\//.test(html), 'incomplete template');
writeFileSync(target, html);
console.log(
  people.length,
  'persons;',
  edges.length,
  'relations;',
  edges.filter((e) => e.evidence.refsStatus === 'editorially-reviewed').length,
  'reviewed;',
  Buffer.byteLength(html),
  'bytes',
);
