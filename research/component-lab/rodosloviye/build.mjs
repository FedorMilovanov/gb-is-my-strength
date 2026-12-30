/** Assemble a portable proof using the route's actual adapters, never a hand-written tree. */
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
const source = { book, edges, sequences };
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
const css = file('folio.css').replace(
  /url\((\w+\.webp)\)/g,
  (_, name) => 'url(data:image/webp;base64,' + readFileSync(join(dir, name)).toString('base64') + ')',
);
const js = ['model', 'plates', 'chapters', 'sculpture', 'app'].map((k) => file(k + '.js')).join('\n');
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
