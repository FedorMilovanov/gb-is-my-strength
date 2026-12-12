#!/usr/bin/env node
/**
 * a07-rodosloviye-arrival.mjs — round 70 measurement.
 *
 * Question: what does a reader actually receive at /rodosloviye/ in a real
 * production-like build? The genealogy atlas is a `client:only` React island,
 * so its props are serialized into <astro-island props="...">. This script
 * decodes that attribute from dist HTML, recounts the graph independently,
 * and compares it with the adapter output computed from repository sources.
 *
 * Usage: node a07-rodosloviye-arrival.mjs --dist=/tmp/dist70/dist [--root=.] [--json]
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};

const distRoot = resolve(flag('dist', '/tmp/dist70/dist'));
const repoRoot = resolve(flag('root', process.cwd()));
const asJson = flag('json', false) === true;

const pagePath = join(distRoot, 'rodosloviye', 'index.html');
if (!existsSync(pagePath)) {
  console.error(`missing page: ${pagePath}`);
  process.exit(2);
}
const html = readFileSync(pagePath, 'utf8');

// ---------------------------------------------------------------- island span
const islandStart = html.indexOf('<astro-island');
const islandEnd = html.indexOf('>', islandStart);
const islandTag = html.slice(islandStart, islandEnd + 1);
const propsMatch = islandTag.match(/ props="([^"]*)"/);
if (!propsMatch) {
  console.error('no props attribute on the island');
  process.exit(2);
}
const clientAttr = (islandTag.match(/ client="([^"]*)"/) || [])[1] ?? null;
const componentUrl = (islandTag.match(/ component-url="([^"]*)"/) || [])[1] ?? null;

const decodeEntities = s => s
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Astro props encoding (mirrors the inlined astro-island runtime):
//   value := [type, payload]; type 0 = generic (object -> decode entries, else raw),
//   type 1 = array, types 2..11 = RegExp/Date/Map/Set/BigInt/URL/TypedArrays/Infinity.
function decodeTuple([type, payload]) {
  if (type === 0) return decodeGeneric(payload);
  if (type === 1) return payload.map(decodeTuple);
  if (type === 11) return Infinity * payload;
  return payload;
}
function decodeGeneric(node) {
  if (typeof node !== 'object' || node === null) return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = decodeTuple(v);
  return out;
}

const props = decodeGeneric(JSON.parse(decodeEntities(propsMatch[1])));
const persons = props.persons ?? [];
const relations = props.relations ?? [];

// ------------------------------------------------------- independent recount
const ids = new Set(persons.map(p => p.id));
const missingParents = [];
let fatherEdges = 0, motherEdges = 0, spousePairs = 0;
const parentOf = new Map();
for (const p of persons) {
  for (const role of ['father', 'mother']) {
    const parentId = p[role];
    if (!parentId) continue;
    if (role === 'father') fatherEdges++; else motherEdges++;
    if (!ids.has(parentId)) missingParents.push(`${p.id}.${role}->${parentId}`);
    if (!parentOf.has(p.id)) parentOf.set(p.id, []);
    parentOf.get(p.id).push(parentId);
  }
  spousePairs += p.spouse.length;
}

// children arrays must mirror father/mother exactly, in both directions
const childMismatch = [];
for (const p of persons) {
  for (const childId of p.children) {
    const child = persons.find(c => c.id === childId);
    if (!child) { childMismatch.push(`${p.id} -> missing child ${childId}`); continue; }
    if (child.father !== p.id && child.mother !== p.id) {
      childMismatch.push(`${p.id} lists ${childId} but ${childId} names another parent`);
    }
  }
  for (const [childId, parents] of parentOf) {
    if (parents.includes(p.id) && !p.children.includes(childId)) {
      childMismatch.push(`${p.id} missing reverse child ${childId}`);
    }
  }
}

// name-script integrity inside the served payload
const HEBREW = /[\u0590-\u05FF]/;
const GREEK = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const names = { withHebrew: 0, withGreek: 0, withNeither: 0, hebrewSlotNotHebrew: [], greekSlotNotGreek: [] };
for (const p of persons) {
  const he = p.name?.he, greek = p.name?.greek;
  if (he) names.withHebrew++;
  if (greek) names.withGreek++;
  if (!he && !greek) names.withNeither++;
  if (he && !HEBREW.test(he)) names.hebrewSlotNotHebrew.push(`${p.id}=${he}`);
  if (greek && !GREEK.test(greek)) names.greekSlotNotGreek.push(`${p.id}=${greek}`);
}

// connected components over parent edges (undirected)
const adj = new Map();
for (const id of ids) adj.set(id, []);
for (const [child, parents] of parentOf) {
  for (const parent of parents) {
    if (!ids.has(parent)) continue;
    adj.get(child).push(parent);
    adj.get(parent).push(child);
  }
}
for (const p of persons) {
  for (const sp of p.spouse) {
    if (!ids.has(sp)) continue;
    adj.get(p.id).push(sp);
    adj.get(sp).push(p.id);
  }
}
const seen = new Set();
const components = [];
for (const id of ids) {
  if (seen.has(id)) continue;
  const stack = [id]; seen.add(id);
  const members = [];
  while (stack.length) {
    const cur = stack.pop(); members.push(cur);
    for (const nb of adj.get(cur) ?? []) {
      if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
    }
  }
  components.push(members);
}
components.sort((a, b) => b.length - a.length);

// golden path from the messiah, production rule (Jesus -> Mary)
const messenger = persons.find(p => p.role === 'messiah') ?? null;
let golden = 0;
if (messenger) {
  let cur = messenger; const guard = new Set();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id); golden++;
    if (cur.id === 'jesus' && cur.mother) cur = persons.find(p => p.id === cur.mother);
    else cur = cur.father ? persons.find(p => p.id === cur.father) : undefined;
  }
}

// ----------------------------------------------------- adapter parity check
const adapterUrl = pathToFileURL(join(repoRoot, 'src/components/genealogy/publishableAdapter.mjs')).href;
const { adaptPublishableGenealogy, adaptPublishableRelationEvidence } = await import(adapterUrl);
const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
const srcPersons = readJson(join(repoRoot, 'data/genealogy/v2/publishable/persons.json'));
const srcRelations = readJson(join(repoRoot, 'data/genealogy/v2/publishable/relations.json'));
const srcAssertions = readJson(join(repoRoot, 'data/genealogy/v2/publishable/textual-assertions.json'));
const expectedPersons = adaptPublishableGenealogy({ persons: srcPersons, relations: srcRelations });
const expectedEvidence = adaptPublishableRelationEvidence({
  persons: srcPersons, relations: srcRelations, textualAssertions: srcAssertions,
});
const parity = {
  persons: JSON.stringify(props.persons) === JSON.stringify(expectedPersons),
  evidence: JSON.stringify(props.relations) === JSON.stringify(expectedEvidence),
};

// -------------------------------------------------- served-text visibility
const outsideProps = html.slice(0, islandStart) + html.slice(islandEnd + 1);
const stripTags = s => s.replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ');
const visibleText = decodeEntities(stripTags(outsideProps));
// Names counted twice: anywhere outside the island, and in the <body> only
// (so a name that survives solely in <title>/<meta> is not scored as body copy).
const bodyStart = html.indexOf('<body');
const bodyText = decodeEntities(stripTags(html.slice(bodyStart, islandStart) + html.slice(islandEnd + 1)));
const namesAnywhere = persons.filter(p => p.name?.ru && visibleText.includes(p.name.ru)).map(p => p.name.ru);
const namesInBody = persons.filter(p => p.name?.ru && bodyText.includes(p.name.ru)).map(p => p.name.ru);
const jsonLd = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map(m => {
  try { return JSON.parse(m[1]); } catch { return null; }
}).filter(Boolean);
const jsonLdTypes = jsonLd.flatMap(x => (x['@graph'] ?? [x])).map(x => x['@type']).filter(Boolean);
const personNodes = jsonLd.flatMap(x => (x['@graph'] ?? [x])).filter(x => x['@type'] === 'Person').length;

const report = {
  page: { path: pagePath, bytes: Buffer.byteLength(html) },
  island: {
    client: clientAttr,
    componentUrl,
    propsBytes: Buffer.byteLength(decodeEntities(propsMatch[1])),
    shareOfPagePercent: +(100 * Buffer.byteLength(propsMatch[1]) / Buffer.byteLength(html)).toFixed(1),
  },
  graph: {
    persons: persons.length,
    relations: relations.length,
    fatherEdges, motherEdges,
    spouseLinks: spousePairs,
    missingParentTargets: missingParents.length,
    childMirrorMismatches: childMismatch.length,
    components: components.length,
    componentSizes: components.map(c => c.length),
    goldenPathLength: golden,
    messiah: messenger?.id ?? null,
  },
  names,
  parity,
  visible: {
    personNamesOutsideIsland: namesAnywhere.length,
    personNamesInBody: namesInBody.length,
    sampleNames: namesAnywhere.slice(0, 5),
    jsonLdTypes,
    jsonLdPersonNodes: personNodes,
    fallbackHeading: visibleText.includes('Загружаем интерактивный атлас'),
  },
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const r = report;
  console.log(`page            ${r.page.bytes} B  (${r.page.path})`);
  console.log(`island          client="${r.island.client}"  props ${r.island.propsBytes} B = ${r.island.shareOfPagePercent}% of the page`);
  console.log(`graph           ${r.graph.persons} persons, ${r.graph.relations} relations`);
  console.log(`edges           father ${r.graph.fatherEdges}, mother ${r.graph.motherEdges}, spouse links ${r.graph.spouseLinks}`);
  console.log(`integrity       missing parents ${r.graph.missingParentTargets}, child mirror mismatches ${r.graph.childMirrorMismatches}`);
  console.log(`topology        ${r.graph.components} components, sizes ${r.graph.componentSizes.join(',')}`);
  console.log(`golden path     ${r.graph.goldenPathLength} nodes (messiah: ${r.graph.messiah})`);
  console.log(`name scripts    he ${r.names.withHebrew}, greek ${r.names.withGreek}, neither ${r.names.withNeither}; wrong-script slots ${r.names.hebrewSlotNotHebrew.length + r.names.greekSlotNotGreek.length}`);
  console.log(`parity          persons ${r.parity.persons ? 'OK' : 'DIFF'}, relation evidence ${r.parity.evidence ? 'OK' : 'DIFF'}`);
  console.log(`visible text    ${r.visible.personNamesInBody} of ${r.graph.persons} names in <body>, ${r.visible.personNamesOutsideIsland} anywhere outside the island`);
  console.log(`JSON-LD         types ${r.visible.jsonLdTypes.join(',') || 'none'}; Person nodes ${r.visible.jsonLdPersonNodes}`);
}

const failures = [];
if (!parity.persons) failures.push('persons differ from adapter output');
if (!parity.evidence) failures.push('relation evidence differs from adapter output');
if (missingParents.length) failures.push(`${missingParents.length} parent targets missing`);
if (childMismatch.length) failures.push(`${childMismatch.length} child mirror mismatches`);
process.exitCode = failures.length ? 1 : 0;
if (failures.length && !asJson) console.error(`FAIL: ${failures.join('; ')}`);
