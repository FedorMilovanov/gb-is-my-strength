#!/usr/bin/env node
/**
 * a07-genealogy-arrival.mjs — round 66.
 *
 * /rodosloviye/ renders 154 persons out of 3056 in data/genealogy/v2/persons.json.
 * The projection is certified, but "certified" answers a different question than
 * "does this person / this edge reach the tree". This script runs the production
 * adapter (src/components/genealogy/publishableAdapter.mjs) and then accounts for
 * every relation: materialized as topology, or evidence-only.
 *
 * It also answers what the reader can actually see: roots, components, the
 * messianic chain, and chronology coherence along father→son edges.
 *
 * Usage: node audit/arena-cohort/2026-12-05/a07-genealogy-arrival.mjs [--root=DIR] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const ROOT = path.resolve(argOf('root', path.resolve(HERE, '..', '..', '..')));
const AS_JSON = args.includes('--json');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

const { adaptPublishableGenealogy, adaptPublishableRelationEvidence, PUBLISHABLE_RUNTIME_POLICY } =
  await import(path.join(ROOT, 'src/components/genealogy/publishableAdapter.mjs'));

const persons = readJson('data/genealogy/v2/publishable/persons.json');
const relations = readJson('data/genealogy/v2/publishable/relations.json');
const assertions = readJson('data/genealogy/v2/publishable/textual-assertions.json');

const tree = adaptPublishableGenealogy({ persons, relations });
const evidence = adaptPublishableRelationEvidence({ persons, relations, textualAssertions: assertions });
const byId = new Map(tree.map((p) => [p.id, p]));

/* ---------- 1. relation accounting ---------- */
const publishableIdByV1 = new Map(persons.map((p) => [p.v1Id, p.id]));
const materialized = new Set();
for (const person of tree) {
  // relation keys are publishable ids; runtime edges are v1 ids — normalise back
  const childPub = publishableIdByV1.get(person.id);
  if (person.father) materialized.add(`parent:${publishableIdByV1.get(person.father)}->${childPub}:father`);
  if (person.mother) materialized.add(`parent:${publishableIdByV1.get(person.mother)}->${childPub}:mother`);
}
const relationAudit = relations.map((r) => {
  const key = `${r.kind}:${r.from}->${r.to}:${r.role ?? ''}`;
  let arrives = false;
  if (r.kind === 'parent') arrives = materialized.has(key);
  else if (r.kind === 'spouse') arrives = true; // mirrored into both persons
  else arrives = false;
  return {
    key,
    kind: r.kind,
    role: r.role ?? null,
    authority: r.authority,
    arrives,
    why: arrives
      ? r.kind === 'spouse'
        ? 'spouse edge (mirrored both ways)'
        : 'materialized parent edge'
      : r.kind === 'legal-parent'
        ? 'non-topological kind by policy (legal parentage never becomes father)'
        : 'evidence-only: children-index parent without reviewed direct-text evidence',
  };
});
const byKind = {};
for (const r of relationAudit) {
  byKind[r.kind] ??= { total: 0, arrives: 0 };
  byKind[r.kind].total += 1;
  if (r.arrives) byKind[r.kind].arrives += 1;
}
const byAuthority = {};
for (const r of relationAudit) {
  byAuthority[r.authority] ??= { total: 0, arrives: 0 };
  byAuthority[r.authority].total += 1;
  if (r.arrives) byAuthority[r.authority].arrives += 1;
}

/* ---------- 2. roots and components ---------- */
const roots = tree.filter((p) => !p.father && !p.mother).map((p) => ({ id: p.id, name: p.name.ru, lineage: p.lineage }));
const adjacency = new Map(tree.map((p) => [p.id, new Set()]));
for (const p of tree) {
  for (const parentId of [p.father, p.mother]) {
    if (!parentId) continue;
    adjacency.get(p.id).add(parentId);
    adjacency.get(parentId).add(p.id);
  }
  for (const spouseId of p.spouse) {
    if (!byId.has(spouseId)) continue;
    adjacency.get(p.id).add(spouseId);
    adjacency.get(spouseId).add(p.id);
  }
}
const seen = new Set();
const components = [];
for (const p of tree) {
  if (seen.has(p.id)) continue;
  const stack = [p.id];
  const members = [];
  seen.add(p.id);
  while (stack.length) {
    const cur = stack.pop();
    members.push(cur);
    for (const next of adjacency.get(cur) || []) {
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(next);
    }
  }
  components.push(members.sort());
}
components.sort((a, b) => b.length - a.length);

/* ---------- 3. messianic chain ---------- */
const messianic = tree.filter((p) => p.lineage === 'messianic');
// Mirrors traceGoldenPath() in src/components/genealogy/layout.ts:21-33:
// start at role="messiah"; at Jesus follow the mother, otherwise the father.
const chain = [];
let cursor = tree.find((p) => p.role === 'messiah') || tree.find((p) => p.id === 'jesus');
while (cursor && !chain.some((c) => c.id === cursor.id)) {
  chain.push({ id: cursor.id, name: cursor.name.ru, lineage: cursor.lineage });
  const next = cursor.id === 'jesus' && cursor.mother ? cursor.mother : cursor.father;
  cursor = next ? byId.get(next) : null;
}
const goldenPath = new Set(chain.map((c) => c.id));
const messianicOffChain = messianic.filter((p) => !goldenPath.has(p.id)).map((p) => ({
  id: p.id,
  name: p.name.ru,
  father: p.father,
  gender: p.gender,
  twin: persons.find((x) => x.v1Id !== p.id && `${x.v1Id}_lk` === p.id)?.lineage ?? null,
}));

/* ---------- 3b. golden-path edges: how many carry a verse ---------- */
const publishableIdByV1Id = new Map(persons.map((p) => [p.v1Id, p.id]));
const relationByKey = new Map(relations.map((r) => [`${r.from}->${r.to}`, r]));
const goldenEdges = [];
for (let i = 0; i < chain.length - 1; i += 1) {
  const child = chain[i];
  const parent = chain[i + 1];
  const key = `${publishableIdByV1Id.get(parent.id)}->${publishableIdByV1Id.get(child.id)}`;
  const relation = relationByKey.get(key);
  goldenEdges.push({
    key,
    child: child.name,
    parent: parent.name,
    refs: relation?.evidence?.refs ?? [],
    refsStatus: relation?.evidence?.refsStatus ?? 'MISSING-EDGE',
  });
}
const goldenEdgeStats = {
  total: goldenEdges.length,
  reviewed: goldenEdges.filter((e) => e.refsStatus === 'editorially-reviewed').length,
  pending: goldenEdges.filter((e) => e.refsStatus === 'relation-level-review-pending').length,
  withRefs: goldenEdges.filter((e) => e.refs.length > 0).length,
  withoutRefs: goldenEdges.filter((e) => e.refs.length === 0).length,
  missingEdge: goldenEdges.filter((e) => e.refsStatus === 'MISSING-EDGE').length,
};

/* ---------- 3c. lineage claims that topology contradicts ---------- */
const lineageAnomalies = messianicOffChain
  .map((p) => {
    const person = persons.find((x) => x.v1Id === p.id);
    const twin = persons.find((x) => x.v1Id === `${p.id}_lk`);
    const female = person?.gender === 'f';
    let kind;
    if (female) kind = 'spouse-in-line'; // matriarchs: in the line, not a node of it
    else if (twin?.lineage === 'messianic-luke') kind = 'twin-class-mismatch';
    else if (person?.disputed?.level) kind = `variant-node-${person.disputed.level}`;
    else kind = 'unexplained';
    return { id: p.id, name: p.name, gender: person?.gender ?? null, twin: twin ? `${p.id}_lk` : null, twinLineage: twin?.lineage ?? null, kind };
  })
  .filter((a) => a.kind !== 'spouse-in-line');

/* ---------- 4. chronology along father edges ---------- */
const chrono = [];
for (const p of tree) {
  const chron = p.chronology?.mt;
  if (!chron) continue;
  if (Number.isInteger(chron.birthAM) && Number.isInteger(chron.deathAM)) {
    if (chron.lifespan != null && chron.deathAM - chron.birthAM !== chron.lifespan) {
      chrono.push({ code: 'lifespan-mismatch', person: p.name.ru, id: p.id, detail: `deathAM-birthAM=${chron.deathAM - chron.birthAM} but lifespan=${chron.lifespan}` });
    }
    if (chron.deathAM <= chron.birthAM) chrono.push({ code: 'death-before-birth', person: p.name.ru, id: p.id, detail: `birthAM=${chron.birthAM} deathAM=${chron.deathAM}` });
    for (const childId of p.children) {
      const child = byId.get(childId);
      const childChron = child?.chronology?.mt;
      if (!childChron || !Number.isInteger(childChron.birthAM)) continue;
      const expected = chron.birthAM + chron.ageAtSon;
      if (Number.isInteger(chron.ageAtSon) && expected !== childChron.birthAM) {
        // ageAtSon is one scalar per person, so a father with several children in the
        // tree can only be consistent with the child it was recorded for.
        const childrenWithChronology = p.children
          .map((id) => byId.get(id))
          .filter((c) => c && Number.isInteger(c.chronology?.mt?.birthAM)).length;
        chrono.push({
          code: childrenWithChronology > 1 ? 'age-at-son-scalar' : 'age-at-son-drift',
          person: p.name.ru,
          child: child.name.ru,
          detail: `father.birthAM+ageAtSon=${expected}, child.birthAM=${childChron.birthAM}, children with chronology=${childrenWithChronology}`,
        });
      }
      if (childChron.birthAM <= chron.birthAM) chrono.push({ code: 'child-before-parent', person: p.name.ru, child: child.name.ru, detail: `parent birthAM=${chron.birthAM} >= child birthAM=${childChron.birthAM}` });
    }
  }
}

/* ---------- 5. tree invariants ---------- */
const problems = [];
for (const p of tree) {
  for (const parentId of [p.father, p.mother]) {
    if (parentId && !byId.has(parentId)) problems.push({ code: 'missing-parent', id: p.id, detail: parentId });
    if (parentId === p.id) problems.push({ code: 'self-parent', id: p.id });
  }
  for (const spouseId of p.spouse) if (!byId.has(spouseId)) problems.push({ code: 'missing-spouse', id: p.id, detail: spouseId });
  for (const childId of p.children) if (!byId.has(childId)) problems.push({ code: 'missing-child', id: p.id, detail: childId });
}
// cycle detection over father links
for (const p of tree) {
  let cur = p;
  const path = new Set();
  while (cur && cur.father) {
    if (path.has(cur.id)) { problems.push({ code: 'father-cycle', id: p.id }); break; }
    path.add(cur.id);
    cur = byId.get(cur.father);
  }
}

/* ---------- 5b. original-language projection loss ---------- */
// DetailPanel and PersonNode both render name.greek / name.he. Any person whose
// source record has a Greek form but whose publishable record has none shows an
// empty original-language line.
const fullPersons = (() => {
  const raw = readJson('data/genealogy/v2/persons.json');
  return Array.isArray(raw) ? raw : (raw.persons || []);
})();
const fullByV1 = new Map();
for (const person of fullPersons) {
  const v1 = person?.skeleton?.v1Id;
  if (v1 && !fullByV1.has(v1)) fullByV1.set(v1, person);
}
const nameProjection = { hebrewInPublishable: 0, greekInPublishable: 0, greekInSource: 0, lostGreek: [], noOriginalLanguage: [] };
for (const person of persons) {
  const he = Boolean(person.names?.he);
  const greek = Boolean(person.names?.greek);
  if (he) nameProjection.hebrewInPublishable += 1;
  if (greek) nameProjection.greekInPublishable += 1;
  const sourceGreek = (fullByV1.get(person.v1Id)?.names || []).filter((n) => n.lang === 'G' && n.original);
  if (sourceGreek.length) nameProjection.greekInSource += 1;
  if (sourceGreek.length && !greek) {
    nameProjection.lostGreek.push({ id: person.v1Id, name: person.names.ru, greek: sourceGreek.map((n) => n.original).slice(0, 3) });
  }
  if (!he && !greek) nameProjection.noOriginalLanguage.push({ id: person.v1Id, name: person.names.ru });
}
const onGoldenPath = (id) => chain.some((c) => c.id === id);
nameProjection.noOriginalLanguageOnGoldenPath = nameProjection.noOriginalLanguage.filter((p) => onGoldenPath(p.id)).length;

/* ---------- 6. served file ---------- */
const ownership = readJson('migration/page-ownership.json').routes || {};
const legacyExists = fs.existsSync(path.join(ROOT, 'rodosloviye/index.html'));
const legacyCopied = (() => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts/copy-legacy-to-dist.js'), 'utf8');
  const dirs = [...(src.match(/const PUBLIC_DIRS = \[([\s\S]*?)\];/) || [, ''])[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return { listedInPublicDirs: dirs.includes('rodosloviye'), owner: ownership['/rodosloviye/']?.owner ?? null };
})();

const summary = {
  goldenPathEdges: goldenEdgeStats,
  lineageAnomalies: lineageAnomalies.length,
  greekInSource: nameProjection.greekInSource,
  greekInPublishable: nameProjection.greekInPublishable,
  nodesWithNoOriginalLanguage: nameProjection.noOriginalLanguage.length,
  personsInFullDataset: (() => { const raw = readJson('data/genealogy/v2/persons.json'); return Array.isArray(raw) ? raw.length : (raw.persons || []).length; })(),
  personsPublishable: tree.length,
  relationsPublishable: relations.length,
  relationsReachingTopology: relationAudit.filter((r) => r.arrives).length,
  components: components.length,
  largestComponent: components[0]?.length ?? 0,
  roots: roots.length,
  messianicPersons: messianic.length,
  goldenPathLength: chain.length,
  messianicOffGoldenPath: messianic.length - chain.filter((c) => byId.get(c.id)?.lineage === 'messianic').length,
  chronologyFindings: chrono.length,
  problems: problems.length,
};

const payload = {
  root: ROOT,
  summary,
  byKind,
  byAuthority,
  relationAudit,
  roots,
  components: components.map((c) => ({ size: c.length, members: c.slice(0, 6) })),
  messianicChain: chain,
  messianicOffChain,
  goldenEdges,
  goldenEdgeStats,
  lineageAnomalies,
  nameProjection,
  chronology: chrono,
  problems,
  served: { legacyExists, ...legacyCopied },
};

if (AS_JSON) {
  console.log(JSON.stringify(payload, null, 2));
} else {
  console.log('== projection ==');
  console.log(
    `${summary.personsPublishable} of ${summary.personsInFullDataset} persons, ${summary.relationsPublishable} relations, ${summary.relationsReachingTopology} reaching topology`,
  );
  console.log('\n== relations by kind (arriving / total) ==');
  for (const [kind, v] of Object.entries(byKind)) console.log(`${kind.padEnd(14)} ${v.arrives}/${v.total}`);
  console.log('\n== relations by authority (arriving / total) ==');
  for (const [auth, v] of Object.entries(byAuthority)) console.log(`${auth.padEnd(32)} ${v.arrives}/${v.total}`);
  console.log('\n== roots (no parent in the tree) ==');
  for (const r of roots) console.log(`${r.id.padEnd(28)} ${String(r.lineage).padEnd(11)} ${r.name}`);
  console.log('\n== components ==');
  for (const c of payload.components) console.log(`size=${String(c.size).padStart(3)}  ${c.members.join(', ')}${c.size > c.members.length ? ', …' : ''}`);
  console.log('\n== messianic chain (father links, Jesus upward) ==');
  console.log(chain.map((c) => c.name).join(' ← '));
  if (messianicOffChain.length) {
    console.log('\nmessianic persons off the chain:');
    for (const p of messianicOffChain) console.log(`  ${p.id.padEnd(28)} father=${String(p.father)} ${p.name}`);
  }
  console.log('\n== golden-path edges ==');
  console.log(JSON.stringify(goldenEdgeStats, null, 2));
  console.log('\n== messianic-class nodes off the golden path (non-matriarch) ==');
  for (const a of lineageAnomalies) console.log(`${a.id.padEnd(16)} ${a.name.padEnd(22)} ${a.kind.padEnd(22)} twin=${a.twin ?? '-'}${a.twinLineage ? ' (' + a.twinLineage + ')' : ''}`);
  console.log('\n== original-language projection ==');
  console.log(`hebrew in publishable: ${nameProjection.hebrewInPublishable}/${persons.length}`);
  console.log(`greek in source: ${nameProjection.greekInSource}, greek in publishable: ${nameProjection.greekInPublishable}`);
  console.log(`nodes with neither Hebrew nor Greek: ${nameProjection.noOriginalLanguage.length} (${nameProjection.noOriginalLanguageOnGoldenPath} on the golden path)`);
  for (const p of nameProjection.lostGreek.slice(0, 6)) console.log(`  lost: ${p.id.padEnd(14)} ${p.name.padEnd(18)} ${p.greek.join(', ')}`);
  console.log('\n== chronology findings ==');
  for (const c of chrono) console.log(`${c.code.padEnd(20)} ${c.person}${c.child ? ' → ' + c.child : ''}  ${c.detail}`);
  console.log('\n== problems ==');
  for (const p of problems) console.log(`${p.code.padEnd(16)} ${p.id.padEnd(28)} ${p.detail || ''}`);
  console.log('\n== served file ==');
  console.log(JSON.stringify(payload.served, null, 2));
  console.log('\n== summary ==');
  console.log(JSON.stringify(summary, null, 2));
}
