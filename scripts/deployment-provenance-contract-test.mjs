#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ZERO_DIGEST,
  TREE_ALGORITHM,
  canonicalTreeStats,
  assertPublicPagesTree,
  prepareReleaseCandidate,
  verifyReleaseCandidate,
  verifyLegacyTtsLiveBytes,
} from './release-candidate-lib.mjs';
import {
  assertReleaseControlPlaneBoundary,
  writeDeploymentProvenance,
} from './write-deployment-provenance.mjs';

function write(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, value);
}
function writeJson(filePath, value) { write(filePath, `${JSON.stringify(value, null, 2)}\n`); }
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-provenance-'));
  const dist = path.join(root, 'dist');
  writeJson(path.join(root, 'data/release-toolchain.json'), { schemaVersion: 1, node: '22.23.4', npm: '10.9.9' });
  writeJson(path.join(root, 'data/route-profiles/home.json'), { route: '/', currentStatus: 'production-dist' });
  writeJson(path.join(root, 'data/route-profiles/about.json'), { route: '/about/', currentStatus: 'production-dist' });
  writeJson(path.join(root, 'package-lock.json'), { name: 'fixture', lockfileVersion: 3 });
  write(path.join(dist, '.nojekyll'), '');
  write(path.join(dist, 'index.html'), '<!doctype html><title>Home</title>');
  write(path.join(dist, 'about/index.html'), '<!doctype html><title>About</title>');
  write(path.join(dist, 'sitemap.xml'), '<urlset><url><loc>https://example.test/</loc></url><url><loc>https://example.test/about/</loc></url></urlset>');
  write(path.join(dist, 'feed.xml'), '<feed><title>Fixture</title></feed>');
  write(path.join(dist, 'pagefind/pagefind.js'), 'export const pagefind = true;');
  write(path.join(dist, 'pagefind/pagefind-entry.json'), '{}');
  write(path.join(dist, 'sw.js'), 'const CACHE = "fixture";');
  write(path.join(dist, 'js/floating-cluster-controller.js'), 'const engine="/js/vosk-tts-engine.js?v=11111111";');
  write(path.join(dist, 'js/vosk-tts-engine.js'), 'const css="/css/tts-download-notice.css?v=22222222";');
  write(path.join(dist, 'js/vosk-tts-worker.js'), 'importScripts("/js/vosk-tts-core.js");');
  write(path.join(dist, 'css/tts-download-notice.css'), '.notice{display:block}');
  return { root, dist };
}


async function testLegacyTtsLiveBytes(root) {
  const dist = path.join(root, 'legacy-live-fixture');
  const fixture = new Map([
    ['/nagornaya/istochniki/', ['nagornaya/istochniki/index.html', '<body data-tts-policy="disabled">Bibliography</body>']],
    ['/nagornaya/nakhodki/', ['nagornaya/nakhodki/index.html', '<body data-tts-policy="required">Findings</body>']],
    ['/js/site.js?v=03cfd746', ['js/site.js', 'legacy tts source\n']],
  ]);
  for (const [relative, value] of fixture.values()) {
    const file = path.join(dist, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  }
  const requested = [];
  const fetchFixture = (mutatedPath, mode) => async (url, attempt) => {
    requested.push(url);
    assert.equal(attempt, 7);
    const entry = fixture.get(url);
    assert.ok(entry, `unexpected live request: ${url}`);
    if (url === mutatedPath && mode === 'missing') throw new Error('HTTP 404');
    let buffer = Buffer.from(entry[1]);
    if (url === mutatedPath && mode === 'digest') { buffer = Buffer.from(buffer); buffer[0] ^= 1; }
    if (url === mutatedPath && mode === 'length') buffer = buffer.subarray(1);
    return { url: 'https://example.test' + url, buffer };
  };
  const evidence = await verifyLegacyTtsLiveBytes({ dist, fetchBuffer: fetchFixture(), attempt: 7 });
  assert.deepEqual(requested, [...fixture.keys()]);
  assert.deepEqual(Object.keys(evidence), ['legacy-bibliography', 'legacy-findings', 'legacy-runtime']);
  assert.equal(evidence['legacy-runtime'].path, '/js/site.js?v=03cfd746');
  for (const url of fixture.keys()) {
    await assert.rejects(verifyLegacyTtsLiveBytes({ dist, fetchBuffer: fetchFixture(url, 'digest'), attempt: 7 }), /live SHA-256 mismatch/);
    await assert.rejects(verifyLegacyTtsLiveBytes({ dist, fetchBuffer: fetchFixture(url, 'length'), attempt: 7 }), /live byte count mismatch/);
    await assert.rejects(verifyLegacyTtsLiveBytes({ dist, fetchBuffer: fetchFixture(url, 'missing'), attempt: 7 }), /HTTP 404/);
  }
  console.log('Legacy TTS live byte witness: positive + 9 negative controls PASS');
}

function gitRunner({ releaseSha, controlPlaneSha, checkedOutSha = releaseSha, mainSha = controlPlaneSha, ancestor = true }) {
  return (_command, args) => {
    if (args[0] === 'rev-parse' && args[2] === 'HEAD^{commit}') {
      return { status: 0, stdout: `${checkedOutSha}\n`, stderr: '' };
    }
    if (args[0] === 'rev-parse' && args[2] === 'refs/remotes/origin/main^{commit}') {
      return { status: 0, stdout: `${mainSha}\n`, stderr: '' };
    }
    if (args[0] === 'merge-base') return { status: ancestor ? 0 : 1, stdout: '', stderr: ancestor ? '' : 'not ancestor' };
    return { status: 128, stdout: '', stderr: `unexpected git args: ${args.join(' ')}` };
  };
}

const automaticSha = 'a'.repeat(40);
const identity = {
  repository: 'FedorMilovanov/gb-is-my-strength',
  releaseSha: automaticSha,
  controlPlaneSha: automaticSha,
  runId: 123456789,
  runAttempt: 2,
  eventName: 'push',
  actualNodeVersion: 'v22.23.4',
  actualNpmVersion: '10.9.9',
  generatedAt: '2026-07-26T00:00:00.000Z',
};

const { root, dist } = fixture();
try {
  await testLegacyTtsLiveBytes(root);
  const prepared = prepareReleaseCandidate({ root, dist, ...identity });
  const { manifest, pointer, stats } = prepared;
  assert.equal(manifest.schemaVersion, 4);
  assert.equal(pointer.schemaVersion, 3);
  assert.equal(manifest.releaseSha, identity.releaseSha);
  assert.equal(manifest.controlPlaneSha, identity.controlPlaneSha);
  assert.equal(manifest.workflow.controlPlaneSha, identity.controlPlaneSha);
  assert.equal(pointer.releaseSha, identity.releaseSha);
  assert.equal(pointer.controlPlaneSha, identity.controlPlaneSha);
  assert.equal(manifest.artifact.algorithm, TREE_ALGORITHM);
  assert.match(manifest.artifact.digest, /^sha256:[a-f0-9]{64}$/);
  assert.notEqual(manifest.artifact.digest, ZERO_DIGEST);
  assert.equal(pointer.artifact.digest, manifest.artifact.digest);
  assert.equal(manifest.artifact.candidateId, `${identity.releaseSha}:${identity.runId}-${identity.runAttempt}`);
  assert.equal(manifest.immutablePath, `/deployments/${identity.releaseSha}/${identity.runId}-${identity.runAttempt}.json`);
  assert.equal(manifest.workflow.stage, 'readiness');
  assert.deepEqual(manifest.build.routeCounts, { profiles: 2, html: 2, sitemap: 2 });
  assert.equal(manifest.build.node, '22.23.4');
  assert.equal(manifest.build.npm, '10.9.9');
  assert.ok(manifest.build.pagefindDigest.startsWith('sha256:'));
  assert.equal(Object.hasOwn(manifest, 'commitSha'), false, 'ambiguous commitSha must not remain');
  assert.equal(Object.hasOwn(manifest, 'tts'), false, 'TTS must not remain top-level');
  assert.ok(manifest.extensions?.tts?.assets, 'TTS extension is missing');
  assert.equal(manifest.extensions.tts.assets.worker.path, '/js/vosk-tts-worker.js');
  assert.deepEqual(manifest.extensions.tts.lazyNoPrecache, [
    'css/tts-download-notice.css',
    'js/vosk-tts-engine.js',
    'js/vosk-tts-worker.js',
  ]);
  assert.equal(stats.digest, manifest.artifact.digest);

  const exact = verifyReleaseCandidate({
    dist,
    expectedRepository: identity.repository,
    expectedReleaseSha: identity.releaseSha,
    expectedControlPlaneSha: identity.controlPlaneSha,
    expectedRunId: identity.runId,
    expectedRunAttempt: identity.runAttempt,
  });
  assert.equal(exact.manifest.artifact.digest, manifest.artifact.digest);


  // Prove the final Pages tar, not just the first transport or YAML spelling.
  // These are the Linux GNU tar arguments of pinned upload-pages-artifact v5.
  if (process.platform === 'linux') {
    const pages = fixture();
    try {
      const sealed = prepareReleaseCandidate({ ...pages, ...identity });
      const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
      const workflow = fs.readFileSync(path.join(repoRoot, '.github/workflows/deploy.yml'), 'utf8');
      const block = workflow.split('\n      - name: Verify Pages archive matches certified tree\n')[1]?.split('\n      - name: ')[0];
      assert.ok(block, 'missing Pages archive gate');
      const shell = block.split('\n        run: |\n')[1]?.split('\n      #')[0].trimEnd().split('\n').map(l => l.replace(/^          /, '')).join('\n');
      assert.ok(shell, 'missing executable Pages archive gate');
      const runnerTemp = path.join(pages.root, 'runner-temp');
      const tar = path.join(runnerTemp, 'artifact.tar');
      fs.mkdirSync(runnerTemp);
      fs.mkdirSync(path.join(pages.root, 'release-tools'));
      for (const file of ['release-candidate-lib.mjs', 'verify-release-candidate.mjs']) {
        fs.copyFileSync(path.join(repoRoot, 'scripts', file), path.join(pages.root, 'release-tools', file));
      }
      const pack = (hidden) => {
        const args = ['--dereference', '--hard-dereference', '--directory', pages.dist, '-cvf', tar,
          '--exclude=.git', '--exclude=.github', ...(hidden ? [] : ['--exclude=.[^/]*']), '.'];
        const result = spawnSync('tar', args, { encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
      };
      const check = (label, pass, overrides = {}) => {
        const result = spawnSync('bash', ['-c', shell + '\nprintf "PUBLISHER_CALLED\\n"'], {
          cwd: pages.root, encoding: 'utf8', timeout: 15000,
          env: { ...process.env, RUNNER_TEMP: runnerTemp,
            EXPECTED_REPOSITORY: identity.repository, EXPECTED_RELEASE_SHA: identity.releaseSha,
            EXPECTED_CONTROL_PLANE_SHA: identity.controlPlaneSha, EXPECTED_RUN_ID: String(identity.runId),
            EXPECTED_RUN_ATTEMPT: String(identity.runAttempt), EXPECTED_CANDIDATE_DIGEST: sealed.stats.digest, ...overrides },
        });
        assert.equal(result.error, undefined, label);
        assert.equal(result.status === 0, pass, label + ': ' + result.stdout + result.stderr);
        assert.equal((result.stdout.match(/PUBLISHER_CALLED/g) || []).length, Number(pass), label + ': publisher sentinel');
        return result.stdout + result.stderr;
      };
      pack(false);
      assert.match(check('old action silently loses hidden file', false), /\.nojekyll/);
      pack(true);
      assert.match(check('correct action preserves sealed tree', true), /Pages archive: exact certified file paths and bytes verified/);
      check('wrong expected canonical digest', false, { EXPECTED_CANDIDATE_DIGEST: 'sha256:' + 'f'.repeat(64) });
      write(path.join(pages.dist, 'about/index.html'), 'changed after packing');
      check('different file bytes', false);
      fs.rmSync(tar);
      check('missing tar', false);
      console.log('Final Pages archive: PASS (5 native GNU tar/gate controls, no publication)');
    } finally {
      fs.rmSync(pages.root, { recursive: true, force: true });
    }
  }

  const hidden = fixture();
  try {
    assert.deepEqual(assertPublicPagesTree(hidden.dist), ['.nojekyll']);
    for (const relative of ['.env', '.vite/manifest.json', 'nested/.git/config', 'nested/.github/workflow.yml']) {
      const target = path.join(hidden.dist, relative);
      write(target, 'fixture-only');
      assert.throws(() => prepareReleaseCandidate({ ...hidden, ...identity }), /unapproved hidden Pages entry/);
      fs.rmSync(path.join(hidden.dist, relative.split('/')[0]), { recursive: true, force: true });
    }
    fs.mkdirSync(path.join(hidden.dist, '.empty'));
    assert.throws(() => assertPublicPagesTree(hidden.dist), /unapproved hidden Pages entry/);
    fs.rmdirSync(path.join(hidden.dist, '.empty'));
    fs.rmSync(path.join(hidden.dist, '.nojekyll'));
    assert.throws(() => assertPublicPagesTree(hidden.dist), /requires \.nojekyll/);
    console.log('Public Pages hidden inventory: PASS (6 negative controls)');
  } finally {
    fs.rmSync(hidden.root, { recursive: true, force: true });
  }

  // The consumer verifies producer identity even when a later deployment
  // attempt uses the same immutable bytes; it must never rewrite the tree.
  const producer = fixture();
  try {
    const preparedOnce = prepareReleaseCandidate({ ...producer, ...identity, runAttempt: 1 });
    const original = canonicalTreeStats(producer.dist);
    for (const deploymentAttempt of [1, 2]) {
      assert.ok(deploymentAttempt >= preparedOnce.manifest.workflow.runAttempt);
      const checked = verifyReleaseCandidate({ dist: producer.dist,
        expectedRepository: identity.repository, expectedReleaseSha: identity.releaseSha,
        expectedControlPlaneSha: identity.controlPlaneSha, expectedRunId: identity.runId,
        expectedRunAttempt: 1 });
      assert.deepEqual(checked.stats, original);
      assert.equal(checked.manifest.artifact.candidateId, preparedOnce.manifest.artifact.candidateId);
    }
    assert.throws(() => verifyReleaseCandidate({ dist: producer.dist, expectedRunAttempt: 2 }), /release run attempt mismatch/);
    assert.deepEqual(canonicalTreeStats(producer.dist), original);
  } finally {
    fs.rmSync(producer.root, { recursive: true, force: true });
  }

  // A malformed producer can calculate a self-consistent tree digest.
  // Independently require pointer and manifest producer identity equality.
  const inconsistent = fixture();
  try {
    const preparedMismatch = prepareReleaseCandidate({ ...inconsistent, ...identity });
    const malformed = JSON.parse(fs.readFileSync(preparedMismatch.manifestPath, 'utf8'));
    const pointerCopy = JSON.parse(fs.readFileSync(preparedMismatch.pointerPath, 'utf8'));
    malformed.workflow.runAttempt += 1;
    for (let i = 0; i < 8; i++) {
      writeJson(preparedMismatch.manifestPath, malformed);
      const measured = canonicalTreeStats(inconsistent.dist);
      if (malformed.artifact.bytes === measured.bytes && malformed.artifact.files === measured.files) break;
      malformed.artifact.bytes = measured.bytes;
      malformed.artifact.files = measured.files;
    }
    const redigested = canonicalTreeStats(inconsistent.dist);
    malformed.artifact.digest = redigested.digest;
    pointerCopy.artifact.digest = redigested.digest;
    writeJson(preparedMismatch.manifestPath, malformed);
    writeJson(preparedMismatch.pointerPath, pointerCopy);
    assert.equal(canonicalTreeStats(inconsistent.dist).digest, redigested.digest);
    assert.throws(() => verifyReleaseCandidate({ dist: inconsistent.dist, expectedRunId: identity.runId,
      expectedRunAttempt: malformed.workflow.runAttempt }), /pointer\/manifest workflow identity mismatch/);
  } finally {
    fs.rmSync(inconsistent.root, { recursive: true, force: true });
  }

  const baselineDigest = canonicalTreeStats(dist).digest;
  write(path.join(dist, 'about/index.html'), '<!doctype html><title>Changed</title>');
  assert.notEqual(canonicalTreeStats(dist).digest, baselineDigest, 'any promoted byte change must change the tree digest');
  assert.throws(() => verifyReleaseCandidate({ dist }), /tree digest mismatch/);

  write(path.join(dist, 'about/index.html'), '<!doctype html><title>About</title>');
  assert.equal(canonicalTreeStats(dist).digest, baselineDigest, 'restoring bytes must restore the canonical digest');
  verifyReleaseCandidate({ dist });

  const pointerPath = path.join(dist, 'deployments/current.json');
  const pointerJson = JSON.parse(fs.readFileSync(pointerPath, 'utf8'));
  pointerJson.controlPlaneSha = 'b'.repeat(40);
  writeJson(pointerPath, pointerJson);
  assert.throws(
    () => verifyReleaseCandidate({ dist }),
    /release pointer workflow\/control-plane SHA mismatch|control-plane SHA pointer\/manifest mismatch|tree digest mismatch/,
  );

  fs.rmSync(pointerPath);
  assert.throws(() => verifyReleaseCandidate({ dist }), /current pointer is missing/);

  const symlinkFixture = fixture();
  try {
    if (process.platform !== 'win32') {
      fs.symlinkSync(path.join(symlinkFixture.dist, 'index.html'), path.join(symlinkFixture.dist, 'linked-index.html'));
      assert.throws(() => prepareReleaseCandidate({ root: symlinkFixture.root, dist: symlinkFixture.dist, ...identity }), /must not contain symlinks/);
    }
  } finally {
    fs.rmSync(symlinkFixture.root, { recursive: true, force: true });
  }

  const wrongToolchain = fixture();
  try {
    assert.throws(
      () => prepareReleaseCandidate({ root: wrongToolchain.root, dist: wrongToolchain.dist, ...identity, actualNpmVersion: '10.8.0' }),
      /runtime npm version does not match pinned toolchain/,
    );
  } finally {
    fs.rmSync(wrongToolchain.root, { recursive: true, force: true });
  }

  const manualReleaseSha = 'c'.repeat(40);
  const controlPlaneSha = 'd'.repeat(40);
  const manualRunner = gitRunner({ releaseSha: manualReleaseSha, controlPlaneSha });
  const allowed = assertReleaseControlPlaneBoundary({
    root,
    eventName: 'workflow_dispatch',
    releaseSha: manualReleaseSha,
    controlPlaneSha,
    gitRunner: manualRunner,
  });
  assert.deepEqual(allowed, {
    checked: true,
    eventName: 'workflow_dispatch',
    releaseSha: manualReleaseSha,
    controlPlaneSha,
    checkedOutSha: manualReleaseSha,
    mainSha: controlPlaneSha,
  });

  assert.throws(
    () => assertReleaseControlPlaneBoundary({
      root,
      eventName: 'workflow_dispatch',
      releaseSha: manualReleaseSha,
      controlPlaneSha,
      gitRunner: gitRunner({ releaseSha: manualReleaseSha, controlPlaneSha, checkedOutSha: 'e'.repeat(40) }),
    }),
    /checked-out HEAD must equal/,
  );
  assert.throws(
    () => assertReleaseControlPlaneBoundary({
      root,
      eventName: 'workflow_dispatch',
      releaseSha: manualReleaseSha,
      controlPlaneSha,
      gitRunner: gitRunner({ releaseSha: manualReleaseSha, controlPlaneSha, mainSha: 'e'.repeat(40) }),
    }),
    /control-plane SHA must equal/,
  );
  assert.throws(
    () => assertReleaseControlPlaneBoundary({
      root,
      eventName: 'workflow_dispatch',
      releaseSha: manualReleaseSha,
      controlPlaneSha,
      gitRunner: gitRunner({ releaseSha: manualReleaseSha, controlPlaneSha, ancestor: false }),
    }),
    /must already belong to the history/,
  );
  assert.throws(
    () => assertReleaseControlPlaneBoundary({
      root,
      eventName: 'push',
      releaseSha: manualReleaseSha,
      controlPlaneSha,
      gitRunner: manualRunner,
    }),
    /automatic main release must use the same/,
  );

  const manualWriterFixture = fixture();
  try {
    const report = writeDeploymentProvenance({
      root: manualWriterFixture.root,
      env: {
        RELEASE_SHA: manualReleaseSha,
        CONTROL_PLANE_SHA: controlPlaneSha,
        GITHUB_REPOSITORY: identity.repository,
        GITHUB_RUN_ID: String(identity.runId),
        GITHUB_RUN_ATTEMPT: String(identity.runAttempt),
        GITHUB_EVENT_NAME: 'workflow_dispatch',
        RELEASE_NPM_VERSION: identity.actualNpmVersion,
      },
      gitRunner: manualRunner,
    });
    assert.equal(report.releaseSha, manualReleaseSha);
    assert.equal(report.controlPlaneSha, controlPlaneSha);
    assert.equal(report.candidateId, `${manualReleaseSha}:${identity.runId}-${identity.runAttempt}`);
    assert.deepEqual(report.releaseControlPlaneBoundary, allowed);
    assert.equal(Object.hasOwn(report, 'commitSha'), false);
  } finally {
    fs.rmSync(manualWriterFixture.root, { recursive: true, force: true });
  }

  const rejectedWriterFixture = fixture();
  try {
    assert.throws(
      () => writeDeploymentProvenance({
        root: rejectedWriterFixture.root,
        env: {
          RELEASE_SHA: manualReleaseSha,
          CONTROL_PLANE_SHA: controlPlaneSha,
          GITHUB_REPOSITORY: identity.repository,
          GITHUB_RUN_ID: String(identity.runId),
          GITHUB_RUN_ATTEMPT: String(identity.runAttempt),
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          RELEASE_NPM_VERSION: identity.actualNpmVersion,
        },
        gitRunner: gitRunner({ releaseSha: manualReleaseSha, controlPlaneSha, ancestor: false }),
      }),
      /must already belong to the history/,
    );
    assert.equal(fs.existsSync(path.join(rejectedWriterFixture.root, 'deployments')), false);
    assert.equal(fs.existsSync(path.join(rejectedWriterFixture.root, 'reports', 'release-candidate.json')), false);
  } finally {
    fs.rmSync(rejectedWriterFixture.root, { recursive: true, force: true });
  }
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log('Deployment provenance schema v4 contract: PASS (whole-tree digest, independent release/control identities, Git boundary, tamper and toolchain fixtures).');