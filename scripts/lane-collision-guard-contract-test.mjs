#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  analyzeCollisions,
  ownershipRoster,
  certifyOwnership,
  addedRegistryRouteKeys,
  disjointRegistryRouteAdditions,
  isDerivedProjectionPath,
  normalizeRepoPath,
  predecessorSupersededByCurrent,
} from './lane-collision-guard.mjs';

const repo = 'FedorMilovanov/gb-is-my-strength';
const current = { number: 1057, repo, baseRef: 'main' };

{
  const result = analyzeCollisions({
    current,
    currentFiles: ['src/components/home/HomeSections/Quote.astro', 'scripts/home-browser-contract.mjs'],
    candidates: [{
      number: 1056,
      title: 'fix(home): make quote mirror static',
      body: '',
      baseRef: 'main',
      headRepo: repo,
      files: ['src/components/home/HomeSections/Quote.astro', 'data/scripture-search-index.json'],
    }],
  });
  assert.deepEqual(result.blockers.map((entry) => entry.number), [1056]);
  assert.deepEqual(result.blockers[0].files, ['src/components/home/HomeSections/Quote.astro']);
}

{
  const result = analyzeCollisions({
    current: { number: 1152, repo, baseRef: 'main' },
    currentFiles: ['scripts/live-release-contract.mjs'],
    candidates: [{
      number: 1150,
      title: 'independent Home change',
      body: '',
      baseRef: 'main',
      headRepo: repo,
      files: ['src/components/home/HomeMarginalia.astro'],
    }],
  });
  assert.equal(result.blockers.length, 0);
  assert.equal(result.warnings.length, 0);
}

{
  const result = analyzeCollisions({
    current,
    currentFiles: ['data/scripture-search-index.json', 'src/lib/asset-version.js'],
    candidates: [{
      number: 1055,
      title: 'independent generated projection',
      body: '',
      baseRef: 'main',
      headRepo: repo,
      files: ['data/scripture-search-index.json', 'src/lib/asset-version.js'],
    }],
  });
  assert.equal(result.blockers.length, 0);
  assert.deepEqual(result.warnings[0].files, ['data/scripture-search-index.json', 'src/lib/asset-version.js']);
}

{
  const candidate = {
    number: 1056,
    title: '[SUPERSEDED BY #1057 — DO NOT MERGE] old lane',
    body: '',
    baseRef: 'main',
    headRepo: repo,
    files: ['src/components/home/HomeSections/Quote.astro'],
  };
  assert.equal(predecessorSupersededByCurrent(candidate, 1057), true);
  const result = analyzeCollisions({
    current,
    currentFiles: ['src/components/home/HomeSections/Quote.astro'],
    candidates: [candidate],
  });
  assert.equal(result.blockers.length, 0);
  assert.deepEqual(result.ignored, [{ number: 1056, reason: 'explicitly-superseded-by-current' }]);
}

{
  const result = analyzeCollisions({
    current,
    currentFiles: ['js/site-utils.js'],
    candidates: [{
      number: 1060,
      title: 'newer duplicate',
      body: '',
      baseRef: 'main',
      headRepo: repo,
      files: ['js/site-utils.js'],
    }],
  });
  assert.equal(result.blockers.length, 0);
  assert.deepEqual(result.ignored, [{ number: 1060, reason: 'newer-pr-does-not-own-precedence' }]);
}

{
  const result = analyzeCollisions({
    current,
    currentFiles: ['js/site-utils.js'],
    candidates: [{
      number: 1050,
      title: 'fork contribution',
      body: '',
      baseRef: 'main',
      headRepo: 'someone/fork',
      files: ['js/site-utils.js'],
    }],
  });
  assert.equal(result.blockers.length, 0);
  assert.deepEqual(result.ignored, [{ number: 1050, reason: 'different-head-repository' }]);
}


{
  const base = { version: 2, updated: '2026-11-11', description: 'Canonical ownership', routes: {
    '/articles/existing/': { owner: 'astro', source: 'src/pages/articles/existing/index.astro', status: 'production-dist' },
  } };
  const g3 = structuredClone(base); g3.updated = '2026-11-22';
  g3.routes['/journal/dossiers/g3/history/'] = { owner: 'astro', source: 'src/pages/journal/dossiers/g3/history/index.astro', status: 'production-dist' };
  const independent = structuredClone(base);
  independent.routes['/articles/rabstvo-svobody/'] = { owner: 'astro', source: 'src/pages/articles/rabstvo-svobody/index.astro', status: 'production-dist' };
  assert.deepEqual([...addedRegistryRouteKeys(base,g3)], ['/journal/dossiers/g3/history/']);
  assert.equal(disjointRegistryRouteAdditions(base,g3,base,independent), true, 'different article route keys do not collide');
  const same = structuredClone(base); same.routes['/journal/dossiers/g3/history/'] = g3.routes['/journal/dossiers/g3/history/'];
  assert.equal(disjointRegistryRouteAdditions(base,g3,base,same), false, 'same history route must collide');
  const mutated = structuredClone(base); mutated.routes['/articles/existing/'].owner = 'legacy';
  assert.equal(disjointRegistryRouteAdditions(base,g3,base,mutated), false, 'mutation of an existing owner must fail closed');
  const deleted = structuredClone(base); delete deleted.routes['/articles/existing/'];
  assert.equal(addedRegistryRouteKeys(base,deleted), null, 'deleting route cannot claim shared projection exemption');
  const schemaDrift = structuredClone(g3); schemaDrift.version = 3;
  assert.equal(addedRegistryRouteKeys(base,schemaDrift), null, 'registry schema drift is a blocking change');
}

{
  // Exact Git pathnames are now supplied by resolveCandidateOwnership, not the
  // mutable GitHub PR-files API (native Git fixtures live in shared-diff test).
  const files = ['misc/owner.css', 'css/owner.css', 'css/текст.css', 'misc/literal\\name.txt'];
  const result = analyzeCollisions({
    current,
    currentFiles: ['css/owner.css', 'css/текст.css', 'misc/literal/name.txt'],
    candidates: [{ number: 1056, baseRef: 'main', headRepo: repo, files }],
  });
  assert.deepEqual(result.blockers[0].files, ['css/owner.css', 'css/текст.css'].sort(),
    'rename source and UTF-8 paths must collide; literal backslash is not a slash');
  assert.equal(normalizeRepoPath('misc/literal\\name.txt'), 'misc/literal\\name.txt');
}
{
  const snapshot = { ...current, headSha: 'a'.repeat(40) };
  const row = (number, sha, title = '') => ({ number, title, body: '',
    base: { ref: 'main' }, head: { sha, repo: { full_name: repo } } });
  const self = row(current.number, snapshot.headSha);
  const earlier = row(1056, 'b'.repeat(40));
  const roster = ownershipRoster([self, earlier], snapshot);
  assert.deepEqual(ownershipRoster([earlier, self, row(1060, 'c'.repeat(40))], snapshot), roster);
  assert.notDeepEqual(ownershipRoster([self, row(1056, 'c'.repeat(40))], snapshot), roster);
  assert.notDeepEqual(ownershipRoster([self, row(1056, earlier.head.sha, 'superseded by #1057')], snapshot), roster);
  assert.notDeepEqual(ownershipRoster([self], snapshot), roster);
  assert.throws(() => ownershipRoster([earlier], snapshot), /Current PR missing/);
  assert.throws(() => ownershipRoster([row(current.number, 'd'.repeat(40)), earlier], snapshot), /Current PR head or target changed/);
  assert.throws(() => ownershipRoster([self, earlier, earlier], snapshot), /duplicate/);
  assert.throws(() => ownershipRoster([self, row(1056, '')], snapshot), /Missing immutable PR head/);

  const before = [self, earlier];
  const after = [self, row(1056, 'c'.repeat(40))];
  const replay = async (sequence, expected, visits) => {
    const seen = [];
    const outcome = certifyOwnership(snapshot, async () => sequence.shift(), pulls => {
      const sha = pulls[1].head.sha;
      seen.push(sha[0]);
      return sha[0] === 'c' ? 'collision' : 'clear';
    });
    if (expected instanceof RegExp) await assert.rejects(outcome, expected);
    else assert.equal(await outcome, expected);
    assert.deepEqual(seen, visits);
    assert.equal(sequence.length, 0);
  };
  await replay([before, before], 'clear', ['b']);
  await replay([before, after, after], 'collision', ['b', 'c']);
  await replay([after, before, before], 'clear', ['c', 'b']);
  await replay([before, after, before], /changed twice/, ['b', 'c']);
  await replay([before, [row(current.number, 'd'.repeat(40)), earlier]], /Current PR head/, ['b']);
  await replay([before, null], /Missing open PR roster/, ['b']);
}
assert.equal(normalizeRepoPath('./src/lib/asset-version.js'), 'src/lib/asset-version.js');
assert.equal(isDerivedProjectionPath('data/legacy-reference-ledger/references-3.json'), true);
assert.throws(() => normalizeRepoPath('../escape'), /Unsafe repository path/);
assert.throws(() => normalizeRepoPath('/absolute'), /Unsafe repository path/);

console.log('Lane collision guard contract: PASS (6 collision scenarios + 6 distinct-route ownership proofs + path boundary checks)');
