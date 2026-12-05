// Disposable proof, based on the independently authored PR #2456 invariant
// and PR #2450 data correction. Neither branch nor Product files are modified.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const fixed = process.argv.includes('--fixed');
const root = process.cwd();
const readJson = async p => JSON.parse(await readFile(path.join(root,p),'utf8'));
const inputs = {
  v1: await readJson('data/genealogy/genealogy.json'),
  persons: await readJson('data/genealogy/v2/persons.json'),
  gospelSequences: await readJson('data/genealogy/v2/gospel-sequences.json'),
  edgeAnnotations: await readJson('data/genealogy/v2/edge-annotations.json'),
  rawMeta: await readJson('data/genealogy/v2/meta.json'), sourceHashes: {},
};
const dir = await mkdtemp(path.join(tmpdir(), 'gb-gene-proof-'));
try {
  let src = await readFile('scripts/genealogy-build/lib/publishable-projection.mjs','utf8');
  await writeFile(path.join(dir,'textual-assertions.mjs'), await readFile('scripts/genealogy-build/lib/textual-assertions.mjs'));
  if (fixed) {
    // Equivalent pair-space check to A05/#2456: parent and spouse must not
    // overlap; legal-parent remains a separately qualified kind.
    const marker='  const projectedGospels = {';
    assert.equal(src.split(marker).length,2);
    src=src.replace(marker, `  {\n    const pairs = new Set([...relations.values()].filter(r => r.kind === 'parent').map(r => JSON.stringify([r.from,r.to].sort())));\n    for (const r of relations.values()) if (r.kind === 'spouse' && pairs.has(JSON.stringify([r.from,r.to].sort()))) throw new Error('Conflicting parent/spouse: '+r.from+' / '+r.to);\n  }\n\n`+marker);
  }
  await writeFile(path.join(dir,'projection.mjs'),src);
  const {buildPublishableProjection}=await import(pathToFileURL(path.join(dir,'projection.mjs')));
  const pair=(r,a,b,k)=>r.kind===k && [r.from,r.to].sort().join('|')===[a,b].sort().join('|');
  const a='rahab--jos-2-1', b='salmon--rut-4-20';
  if (!fixed) {
    const out=buildPublishableProjection(inputs);
    const stored=await readJson('data/genealogy/v2/publishable/relations.json');
    assert.deepEqual(out.relations,stored,'fresh generator should reproduce committed projection');
    assert(!(out.relations.some(r=>pair(r,a,b,'parent')) && out.relations.some(r=>pair(r,a,b,'spouse'))), 'a pair must not be both parent and spouse');
  } else {
    assert.throws(()=>buildPublishableProjection(inputs),/Conflicting parent\/spouse/,'real uncorrected corpus must fail closed');
    // Copy-only correction aligns with #2450; does not claim independent authorship.
    const people=new Map(inputs.v1.persons.map(p=>[p.id,p]));
    people.get('rahab').children=people.get('rahab').children.filter(x=>x!=='salmon');
    people.get('salmon').mother=null;
    people.get('jochebed').children=people.get('jochebed').children.filter(x=>x!=='amram');
    people.get('jochebed').father='levi';
    people.get('levi').children.push('jochebed');
    people.get('amram').mother=null;
    people.get('amram').spouse=['jochebed'];
    const out=buildPublishableProjection(inputs);
    assert(!out.relations.some(r=>pair(r,a,b,'parent')));
    assert(out.relations.some(r=>pair(r,a,b,'spouse')));
    assert(out.relations.some(r=>r.kind==='parent' && r.from==='levi--gen-29-34' && r.to==='jochebed--exo-6-20'));
    assert(!out.relations.some(r=>r.kind==='parent' && r.from==='jochebed--exo-6-20' && r.to==='amram--exo-6-18'));
    assert(out.relations.some(r=>pair(r,'jochebed--exo-6-20','amram--exo-6-18','spouse')));
    assert(out.relations.some(r=>r.kind==='legal-parent'),'legal parent preserved');
    // Inject a new contradictory reciprocal spouse pair on an existing parent.
    const m=people.get('moses'), p=people.get('amram');
    m.spouse=[...(m.spouse||[]),'amram']; p.spouse=[...(p.spouse||[]),'moses'];
    assert.throws(()=>buildPublishableProjection(inputs),/Conflicting parent\/spouse/,'new contradiction must fail closed');
    console.log('PASS: real conflict refused; corrected copy yields',out.relations.length,'relations; legal parent retained; injected contradiction refused');
  }
} finally { await rm(dir,{recursive:true,force:true}); }
