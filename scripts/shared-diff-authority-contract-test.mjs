#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  derivePullRequestDiffAuthority,
  listRangeFiles,
  mergeBase,
  resolveCandidateOwnership,
  resolvePullRequestDiffAuthority,
} from './shared-diff-authority.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    timeout: 10_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'shared-diff-authority-'));
try {
  git(['init', '--initial-branch=main', '.'], fixture);
  git(['config', 'user.name', 'Shared Diff Contract'], fixture);
  git(['config', 'user.email', 'shared-diff@example.invalid'], fixture);

  write(path.join(fixture, 'README.md'), 'base\n');
  git(['add', 'README.md'], fixture);
  git(['commit', '-m', 'base'], fixture);
  const originalPayloadBase = git(['rev-parse', 'HEAD'], fixture);

  git(['switch', '-c', 'feature'], fixture);
  write(path.join(fixture, 'feature.txt'), 'feature-owned\n');
  git(['add', 'feature.txt'], fixture);
  git(['commit', '-m', 'feature work'], fixture);
  const headBeforeRefresh = git(['rev-parse', 'HEAD'], fixture);

  git(['switch', 'main'], fixture);
  write(path.join(fixture, '.github/workflows/base-only-protected.yml'), 'name: base-only\n');
  git(['add', '.github/workflows/base-only-protected.yml'], fixture);
  git(['commit', '-m', 'main adds protected file'], fixture);
  const liveBaseAfterMove = git(['rev-parse', 'HEAD'], fixture);

  // 1. Base moved after PR creation: effective ownership starts at the real common ancestor.
  const movedMergeBase = mergeBase(liveBaseAfterMove, headBeforeRefresh, fixture);
  assert.equal(movedMergeBase, originalPayloadBase);
  const moved = derivePullRequestDiffAuthority({
    liveBaseSha: liveBaseAfterMove,
    headSha: headBeforeRefresh,
    mergeParents: [liveBaseAfterMove, headBeforeRefresh],
    mergeBaseSha: movedMergeBase,
    payloadBaseSha: originalPayloadBase,
  });
  assert.equal(moved.effectiveBaseSha, originalPayloadBase);

  // 3. A stale payload SHA is recorded but does not become diff authority.
  assert.equal(moved.payloadBaseStale, true);
  assert.notEqual(moved.liveBaseSha, moved.payloadBaseSha);

  // 4. A protected file already merged only on the target side disappears from feature ownership.
  assert.deepEqual(listRangeFiles(moved.effectiveBaseSha, moved.headSha, fixture), ['feature.txt']);
  assert.equal(
    listRangeFiles(moved.effectiveBaseSha, moved.headSha, fixture)
      .includes('.github/workflows/base-only-protected.yml'),
    false,
  );

  // 2. After the feature absorbs current main, the live target itself becomes the merge-base.
  git(['switch', 'feature'], fixture);
  git(['merge', '--no-edit', 'main'], fixture);
  write(path.join(fixture, 'feature-after-refresh.txt'), 'post-refresh feature work\n');
  git(['add', 'feature-after-refresh.txt'], fixture);
  git(['commit', '-m', 'feature after main refresh'], fixture);
  const headAfterRefresh = git(['rev-parse', 'HEAD'], fixture);
  const refreshedMergeBase = mergeBase(liveBaseAfterMove, headAfterRefresh, fixture);
  assert.equal(refreshedMergeBase, liveBaseAfterMove);
  const refreshed = derivePullRequestDiffAuthority({
    liveBaseSha: liveBaseAfterMove,
    headSha: headAfterRefresh,
    mergeParents: [liveBaseAfterMove, headAfterRefresh],
    mergeBaseSha: refreshedMergeBase,
    payloadBaseSha: originalPayloadBase,
  });
  assert.equal(refreshed.effectiveBaseSha, liveBaseAfterMove);
  assert.equal(refreshed.payloadBaseStale, true);
  assert.deepEqual(
    listRangeFiles(refreshed.effectiveBaseSha, refreshed.headSha, fixture),
    ['feature-after-refresh.txt', 'feature.txt'],
  );

  // Fail closed when the checked PR merge ref cannot prove current base/head parentage.
  assert.throws(() => derivePullRequestDiffAuthority({
    liveBaseSha: liveBaseAfterMove,
    headSha: headAfterRefresh,
    mergeParents: [originalPayloadBase, headAfterRefresh],
    mergeBaseSha: refreshedMergeBase,
    payloadBaseSha: originalPayloadBase,
  }), /Stale PR merge reference.*does not match live target.*fresh PR check/);
  assert.throws(() => derivePullRequestDiffAuthority({
    liveBaseSha: liveBaseAfterMove,
    headSha: headAfterRefresh,
    mergeParents: [liveBaseAfterMove, originalPayloadBase],
    mergeBaseSha: refreshedMergeBase,
    payloadBaseSha: originalPayloadBase,
  }), /does not match current PR head/);

  // A fresh fetched merge ref cannot certify scripts from an old checkout.
  const oldMerge = git(['commit-tree', git(['rev-parse', headBeforeRefresh + '^{tree}'], fixture),
    '-p', originalPayloadBase, '-p', headBeforeRefresh, '-m', 'old synthetic merge'], fixture);
  // Keep the feature head fixed while main advances. Construct its new
  // merge tree from the real merge of the two branches.
  git(['switch', '--detach', liveBaseAfterMove], fixture);
  git(['merge', '--no-edit', '--no-ff', headBeforeRefresh], fixture);
  const freshMerge = git(['rev-parse', 'HEAD'], fixture);
  git(['update-ref', 'refs/remotes/origin/main', liveBaseAfterMove], fixture);
  git(['update-ref', 'refs/remotes/pull/42/merge', freshMerge], fixture);
  const options = { prNumber: 42, baseRef: 'main', headSha: headBeforeRefresh, cwd: fixture, fetchRemote: false };
  git(['switch', '--detach', oldMerge], fixture);
  assert.throws(() => resolvePullRequestDiffAuthority(options), /Actual checkout .* does not match checked PR merge ref/);
  git(['switch', '--detach', freshMerge], fixture);
  const certified = resolvePullRequestDiffAuthority(options);
  assert.equal(certified.checkoutSha, freshMerge);
  assert.equal(certified.mergeRefSha, freshMerge);
  assert.equal(certified.checkoutEquivalence, 'exact-commit');

  // A regenerated synthetic merge can differ only in commit metadata.
  // Build actual Git objects, not mocked SHA strings.
  const freshTree = git(['rev-parse', freshMerge + '^{tree}'], fixture);
  const synthetic = (tree, parents, message) => git([
    'commit-tree', tree, ...parents.flatMap(parent => ['-p', parent]), '-m', message,
  ], fixture);
  const regenerated = synthetic(freshTree, [liveBaseAfterMove, headBeforeRefresh], 'regenerated merge metadata');
  assert.notEqual(regenerated, freshMerge);
  git(['switch', '--detach', regenerated], fixture);
  const equivalent = resolvePullRequestDiffAuthority(options);
  assert.equal(equivalent.checkoutSha, regenerated);
  assert.equal(equivalent.mergeRefSha, freshMerge);
  assert.equal(equivalent.checkoutTreeSha, freshTree);
  assert.equal(equivalent.mergeRefTreeSha, freshTree);
  assert.equal(equivalent.checkoutEquivalence, 'same-parents-and-tree');
  assert.deepEqual(equivalent.changedFiles, certified.changedFiles);

  // A matching tree alone is not sufficient; ordered parentage is mandatory.
  // Conversely, identical parents cannot authorize a different tree.
  const invalidCheckouts = [
    synthetic(freshTree, [originalPayloadBase, headBeforeRefresh], 'stale base, same tree'),
    synthetic(freshTree, [liveBaseAfterMove, originalPayloadBase], 'stale head, same tree'),
    synthetic(freshTree, [headBeforeRefresh, liveBaseAfterMove], 'reversed parents, same tree'),
    synthetic(git(['rev-parse', headBeforeRefresh + '^{tree}'], fixture),
      [liveBaseAfterMove, headBeforeRefresh], 'different tree, same parents'),
    synthetic(freshTree, [liveBaseAfterMove], 'single parent, same tree'),
    synthetic(freshTree, [liveBaseAfterMove, headBeforeRefresh, originalPayloadBase], 'third parent, same tree'),
  ];
  for (const invalid of invalidCheckouts) {
    git(['switch', '--detach', invalid], fixture);
    assert.throws(() => resolvePullRequestDiffAuthority(options), /Actual checkout .* ordered parents or tree differ/);
  }
  git(['switch', 'feature'], fixture);

  // The earlier and later head are independently usable immutable evidence.
  const earlier = resolveCandidateOwnership({ liveBaseSha: liveBaseAfterMove, headSha: headBeforeRefresh, cwd: fixture });
  const later = resolveCandidateOwnership({ liveBaseSha: liveBaseAfterMove, headSha: headAfterRefresh, cwd: fixture });
  assert.deepEqual(earlier.files, ['feature.txt']);
  assert.deepEqual(later.files, ['feature-after-refresh.txt', 'feature.txt']);
  assert.equal(earlier.headSha, headBeforeRefresh);
  assert.equal(later.headSha, headAfterRefresh);
  assert.throws(() => resolveCandidateOwnership({ liveBaseSha: liveBaseAfterMove,
    headSha: '0'.repeat(40), cwd: fixture }), /not a locally available commit/);

  // Both collision accounting and protected-file enforcement must see
  // original names, rename destinations, Unicode and type changes.
  git(['config', 'core.quotePath', 'true'], fixture);
  git(['config', 'diff.renames', 'true'], fixture);
  for (const name of ['css/owner.css', 'css/текст.css', 'misc/type', ' leading.txt']) {
    write(path.join(fixture, name), 'original\n');
  }
  write(path.join(fixture, 'misc/incoming.css'), 'incoming\n');
  git(['add', '--', '.'], fixture);
  git(['commit', '-m', 'path fixture base'], fixture);
  const pathBase = git(['rev-parse', 'HEAD'], fixture);
  git(['mv', 'css/owner.css', 'misc/owner.css'], fixture);
  git(['mv', 'misc/incoming.css', 'css/incoming.css'], fixture);
  write(path.join(fixture, 'css/текст.css'), 'changed\n');
  write(path.join(fixture, ' leading.txt'), 'changed\n');
  const expectedPaths = [' leading.txt', 'css/incoming.css', 'css/owner.css',
    'css/текст.css', 'misc/incoming.css', 'misc/owner.css'];
  if (process.platform !== 'win32') {
    fs.unlinkSync(path.join(fixture, 'misc/type'));
    fs.symlinkSync('owner.css', path.join(fixture, 'misc/type'));
    write(path.join(fixture, 'misc/line\nbreak.txt'), 'new\n');
    write(path.join(fixture, 'misc/literal\\name.txt'), 'new\n');
    expectedPaths.push('misc/type', 'misc/line\nbreak.txt', 'misc/literal\\name.txt');
  }
  git(['add', '--', '.'], fixture);
  git(['commit', '-m', 'rename and path changes'], fixture);
  const pathHead = git(['rev-parse', 'HEAD'], fixture);
  assert.deepEqual(listRangeFiles(pathBase, pathHead, fixture), expectedPaths.sort());
  assert.deepEqual(resolveCandidateOwnership({ liveBaseSha: pathBase, headSha: pathHead, cwd: fixture }).files, expectedPaths);
  assert.deepEqual(listRangeFiles(pathHead, pathHead, fixture), []);
  assert.throws(() => listRangeFiles('missing-ref', pathHead, fixture), /not a locally available commit/);

  // Execute the actual existing protected-file CLI, not a copy of its logic.
  const guardFile = path.join(fixture, 'scripts/guard-shared-files.js');
  fs.mkdirSync(path.dirname(guardFile), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/guard-shared-files.js'), guardFile);
  const cliOptions = { cwd: fixture, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };
  const ranged = ['--base', pathBase, '--head', pathHead, '--branch', 'scratch/noncanonical'];
  assert.throws(() => execFileSync(process.execPath, [guardFile, ...ranged], cliOptions),
    error => error.status === 1 && /3 protected/.test(error.stdout) &&
      /css\/owner\.css/.test(error.stdout) && /css\/текст\.css/.test(error.stdout),
    'rename source, destination and Unicode paths must block a noncanonical branch');
  const allowed = execFileSync(process.execPath, [guardFile, ...ranged.slice(0, -1), 'lane/fixture'], cliOptions);
  assert.match(allowed, /3 protected/);
  assert.match(allowed, /guard passed/);
  write(path.join(fixture, 'css/текст.css'), 'working tree change\n');
  assert.throws(() => execFileSync(process.execPath, [guardFile, '--branch', 'scratch/noncanonical'],
    { ...cliOptions, env: { ...process.env, GITHUB_ACTIONS: 'false' } }),
    error => error.status === 1 && /1 protected/.test(error.stdout) && /css\/текст\.css/.test(error.stdout));
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}

const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/shared-files-guard.yml'), 'utf8');
assert.ok(workflow.includes("    name: ${{ github.event_name == 'push' && github.ref != 'refs/heads/main' && 'guard (branch push)' || 'guard' }}"),
  'PR guard must retain its required name while branch pushes use a separate check context');
assert.match(workflow, /id: collision\s+if: github\.event_name == 'pull_request'/,
  'active lane ownership is checked on PRs');
assert.match(workflow, /id: pr-authority/, 'Shared Files workflow must resolve one PR diff authority');
assert.match(
  workflow,
  /types: \[opened, synchronize, reopened, edited\]/,
  'Open-PR edited events must remain subscribed for body, lease, and collision changes',
);
assert.match(
  workflow,
  /jobs:\n  guard:\n    if: github\.event_name != 'pull_request' \|\| github\.event\.pull_request\.state != 'closed'/,
  'Shared Files Guard must classify explicitly closed PR payloads as non-applicable before checkout/fetch',
);
const guardApplies = ({ eventName, prState }) =>
  eventName !== 'pull_request' || prState !== 'closed';
for (const action of ['opened', 'synchronize', 'reopened', 'edited']) {
  assert.equal(
    guardApplies({ eventName: 'pull_request', prState: 'open' }),
    true,
    `${action} on an open PR must remain strictly applicable`,
  );
}
assert.equal(
  guardApplies({ eventName: 'pull_request', prState: 'closed' }),
  false,
  'An edited merged/closed PR is lifecycle N/A and must not enter PR diff authority',
);
assert.equal(guardApplies({ eventName: 'push' }), true, 'Push behavior must remain applicable');
assert.equal(
  guardApplies({ eventName: 'pull_request', prState: undefined }),
  true,
  'Unknown PR lifecycle state must fail closed by running the guard rather than bypassing it',
);
assert.ok(
  (workflow.match(/steps\.pr-authority\.outputs\.effective_base/g) || []).length >= 2,
  'Collision accounting and protected diff must consume the same effective base output',
);
assert.ok(
  (workflow.match(/steps\.pr-authority\.outputs\.effective_head/g) || []).length >= 2,
  'Collision accounting and protected diff must consume the same effective head output',
);
assert.equal(
  workflow.includes('BASE_SHA: ${{ github.event.pull_request.base.sha || github.event.before }}'),
  false,
  'Historical PR payload base SHA must not directly drive protected diff',
);

const authoritySource = fs.readFileSync(path.join(ROOT, 'scripts/shared-diff-authority.mjs'), 'utf8');
assert.match(
  authoritySource,
  /\+refs\/pull\/\$\{number\}\/merge:\$\{mergeRef\}/,
  'Applicable open PRs must still fetch the live merge ref and fail closed when it is absent',
);

const collisionSource = fs.readFileSync(path.join(ROOT, 'scripts/lane-collision-guard.mjs'), 'utf8');
assert.match(collisionSource, /listRangeFiles\(effectiveBaseSha, effectiveHeadSha\)/);
assert.equal(
  collisionSource.includes('/pulls/${prNumber}/files'),
  false,
  'Current PR ownership must not come from an independently based PR-files payload',
);

console.log('Shared PR diff authority contract: PASS (open/closed lifecycle applicability, base move, absorbed main, stale payload, merged protected-file retirement + synthetic merge tree/ordered-parent equivalence + fail-closed merge-parent proof)');
