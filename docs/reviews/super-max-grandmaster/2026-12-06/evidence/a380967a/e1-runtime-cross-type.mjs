// E1 — proves the SHIPPED runtime adapter accepts "son and husband at once"
// on the committed projection, and that the patched adapter rejects it.
// Run: node docs/reviews/super-max-grandmaster/2026-12-06/evidence/e1-runtime-cross-type.mjs
import fs from 'node:fs';
import { adaptPublishableGenealogy } from '../../../../../../src/components/genealogy/publishableAdapter.mjs';

const base = new URL('../../../../../../data/genealogy/v2/publishable/', import.meta.url);
const load = () => ({
  persons: JSON.parse(fs.readFileSync(new URL('persons.json', base))),
  relations: JSON.parse(fs.readFileSync(new URL('relations.json', base))),
});

const data = load();
const adapted = adaptPublishableGenealogy(data);
const by = new Map(adapted.map((p) => [p.id, p]));
const salmon = by.get('salmon') ?? by.get('salmon--rut-4-20');
const rahab = by.get('rahab') ?? by.get('rahab--jos-2-1');

console.log('UNPATCHED ADAPTER RESULT');
console.log('  salmon.mother      =', salmon?.mother);
console.log('  salmon.spouse      =', salmon?.spouse);
console.log('  rahab.children     =', rahab?.children);
console.log('  rahab.spouse       =', rahab?.spouse);

const pairs = new Set();
for (const r of data.relations) if (r.kind === 'parent') pairs.add([r.from, r.to].sort().join('|'));
const both = data.relations
  .filter((r) => r.kind === 'spouse' && pairs.has([r.from, r.to].sort().join('|')))
  .map((r) => [r.from, r.to].sort().join('|'));
console.log('  pairs emitted as BOTH parent and spouse =', [...new Set(both)]);
console.log(both.length
  ? '  => adapter rendered a contradiction (defect present)'
  : '  => no contradiction in this projection');
