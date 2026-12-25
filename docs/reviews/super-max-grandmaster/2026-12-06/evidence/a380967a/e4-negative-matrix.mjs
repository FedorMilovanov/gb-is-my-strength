// E4 — negative matrix for the runtime adapter.
// Uses the adapter that lives next to this file's repository root. Run it twice:
//   (a) on a clean tree  -> every case is ACCEPTED (that is the defect)
//   (b) after `git apply audit/arena-cohort/2026-12-06/evidence/a380967a/fix-a-runtime-cross-type.patch`
//       -> cases 1 and 3 are REJECTED, case 2 is ACCEPTED
// Run: node docs/reviews/super-max-grandmaster/2026-12-06/evidence/e4-negative-matrix.mjs
import fs from 'node:fs';
import { adaptPublishableGenealogy } from '../../../../../../src/components/genealogy/publishableAdapter.mjs';

const R = new URL('../../../../../../', import.meta.url).pathname;
const load = (p) => {
  const dir = p.startsWith('/') ? p : R + p;
  return {
    persons: JSON.parse(fs.readFileSync(dir + (dir.endsWith('/') ? '' : '/') + 'persons.json', 'utf8')),
    relations: JSON.parse(fs.readFileSync(dir + (dir.endsWith('/') ? '' : '/') + 'relations.json', 'utf8')),
  };
};
const MAIN = load('data/genealogy/v2/publishable/');
const arg = process.argv[2];
const ALT = arg ? load(arg) : null;

const corrupt = (d) => ({
  persons: d.persons,
  relations: [...d.relations, { kind: 'parent', from: 'jochebed--exo-6-20', to: 'amram--exo-6-18', role: 'mother', authority: 'curated-v1-explicit-field' }],
});

function attempt(label, data) {
  try {
    const adapted = adaptPublishableGenealogy(data);
    const by = new Map(adapted.map((p) => [p.id, p]));
    const am = by.get('amram'), jo = by.get('jochebed'), sa = by.get('salmon'), ra = by.get('rahab');
    console.log(`[${label}] ACCEPTED  amram.mother=${am?.mother} jochebed.spouse=${JSON.stringify(jo?.spouse)} salmon.mother=${sa?.mother} rahab.spouse=${JSON.stringify(ra?.spouse)}`);
  } catch (e) {
    console.log(`[${label}] REJECTED  ${e.message}`);
  }
}

attempt('1 current main projection        ', MAIN);
if (ALT) attempt('2 alternate projection (PR head) ', ALT);
attempt('3 same + synthetic contradiction ', corrupt(ALT ?? MAIN));
