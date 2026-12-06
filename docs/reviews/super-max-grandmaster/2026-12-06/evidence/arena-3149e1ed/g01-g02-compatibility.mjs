import fs from 'node:fs';
import { adaptPublishableGenealogy } from './adapter-2447.mjs';

// Composite: G02's adapter (d967aeb4, the one that ADMITS reviewed
// children-index mothers into topology) run against G01's corrected corpus
// (430e5572). This is exactly the state after merging #2450 first and
// rebasing #2447 onto it.
const pj = JSON.parse(fs.readFileSync('./persons.json', 'utf8'));
const rj = JSON.parse(fs.readFileSync('./relations.json', 'utf8'));
const persons = pj.persons ?? pj;
const relations = rj.relations ?? Object.values(rj);

const out = adaptPublishableGenealogy({ persons, relations });
const byId = new Map(out.map((p) => [p.id, p]));
const links = out.reduce((n, p) => n + Number(Boolean(p.father)) + Number(Boolean(p.mother)), 0);

// G02's contract asserts === 171.
const G02_HARDCODED = 171;

const explicitField = relations.filter(
  (r) => r.kind === 'parent' && r.authority === 'curated-v1-explicit-field'
).length;
const childrenIndex = relations.filter(
  (r) => r.kind === 'parent' && r.authority === 'curated-v1-children-index'
).length;

// Did the reviewed maternal links actually materialize?
const expectedMothers = [
  ['abel', 'eve'], ['cain', 'eve'], ['seth', 'eve'],
  ['issachar', 'leah'], ['levi', 'leah'], ['reuben', 'leah'],
  ['simeon', 'leah'], ['zebulun', 'leah'], ['benjamin', 'rachel'],
  ['joseph', 'rachel'], ['jacob', 'rebekah'], ['perez', 'tamar'],
];
const missing = expectedMothers.filter(([c, m]) => byId.get(c)?.mother !== m);

let contradictory = 0;
for (const p of out) {
  const s = new Set(p.spouse || []);
  for (const c of p.children || []) if (s.has(c)) contradictory++;
}

console.log('G01 corpus (430e5572) + G02 adapter (d967aeb4)');
console.log('  relations            :', relations.length);
console.log('    explicit-field     :', explicitField);
console.log('    children-index     :', childrenIndex);
console.log('  materialized links   :', links);
console.log('  G02 contract asserts :', G02_HARDCODED, '->', links === G02_HARDCODED ? 'PASS' : 'FAIL');
console.log('  reviewed mothers     :', expectedMothers.length - missing.length, '/', expectedMothers.length, 'materialized');
if (missing.length) console.log('    missing            :', JSON.stringify(missing));
console.log('  child==spouse pairs  :', contradictory);
console.log('  cain.mother          :', JSON.stringify(byId.get('cain')?.mother));

// Derived expectation (what the fix proposes): explicit-field + admitted children-index
console.log('  derived expectation  :', explicitField, '+', expectedMothers.length, '=', explicitField + expectedMothers.length);
