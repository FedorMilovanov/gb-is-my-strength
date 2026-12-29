#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { inspectTransition, createLiveReader, runPreflight } from './sw-release-generation-preflight.mjs';
import { auditSource } from './sw-generation-source-audit.mjs';
import { prepareReleaseCandidate } from './release-candidate-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const PINS = Object.freeze({
  checkout: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
  setupNode: 'actions/setup-node@820762786026740c76f36085b0efc47a31fe5020 # v7.0.0',
  uploadArtifact: 'actions/upload-artifact@043fb46d1a93c77aae656e7c1c64a875d1fc6a0a # v7.0.1',
  downloadArtifact: 'actions/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c # v8.0.1',
  uploadPages: 'actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9 # v5.0.0',
  deployPages: 'actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1',
});
const count = (s, re) => (s.match(re) || []).length;
const before = (s, a, b) => s.indexOf(a) >= 0 && s.indexOf(b) >= 0 && s.indexOf(a) < s.indexOf(b);

function jobs(yaml) {
  return {
    readiness: yaml.match(/\n  readiness:\n([\s\S]*?)\n  deploy:\n/)?.[1] || '',
    deploy: yaml.match(/\n  deploy:\n([\s\S]*)$/)?.[1] || '',
  };
}
function step(job, name) {
  const mark = `      - name: ${name}\n`;
  const start = job.indexOf(mark);
  if (start < 0) return '';
  const end = job.indexOf('\n      - name: ', start + mark.length);
  return job.slice(start, end < 0 ? job.length : end);
}
function mutateStep(yaml, name, from, to) {
  const j = jobs(yaml);
  const block = step(j.readiness, name) || step(j.deploy, name);
  assert.ok(block, `${name}: fixture missing`);
  assert.ok(block.includes(from), `${name}: mutation source missing`);
  return yaml.replace(block, block.replace(from, to));
}

function candidateJob(yaml, id) {
  const marker = '\n  ' + id + ':\n';
  const start = yaml.indexOf(marker);
  if (start < 0) return '';
  const body = yaml.slice(start + marker.length);
  const end = body.search(/\n  [a-z][a-z0-9-]*:\n/);
  return end < 0 ? body : body.slice(0, end);
}
function candidateShell(yaml, id, name) {
  const block = step(candidateJob(yaml, id), name);
  return (block.split('\n        run: |\n')[1] || '').trimEnd().split('\n')
    .map(line => line.replace(/^          /, '')).join('\n') + '\n';
}

export function validate({ workflow, candidateWorkflow, genealogyScope, diagnostics, toolchain, library, writer, verifier, live, tts, ttsWorkflow, ttsPolishWorkflow, indexNow }) {
  const p = [];
  const j = jobs(workflow);
  const has = (label, src, token) => { if (!src.includes(token)) p.push(label); };
  const matches = (label, src, re) => { if (!re.test(src)) p.push(label); };

  matches('release owns every main push', workflow, /push:\s*\n\s*branches:\s*\[main\][\s\S]{0,100}- '\*\*'/);
  has('control SHA from workflow', workflow, 'CONTROL_PLANE_SHA: ${{ github.sha }}');
  has('release SHA recovery selector', workflow, "RELEASE_SHA: ${{ github.event_name == 'workflow_dispatch' && inputs.release_sha || github.sha }}");
  has('candidate run-attempt name', workflow, 'RELEASE_ARTIFACT_NAME: pages-release-candidate-${{ github.run_id }}-${{ github.run_attempt }}');
  has('Pages run-attempt name', workflow, 'PAGES_ARTIFACT_NAME: github-pages-${{ github.run_id }}-${{ github.run_attempt }}');
  matches('Pages serialized without cancelling active release', workflow, /concurrency:\s*\n\s*group:\s*pages[\s\S]{0,220}cancel-in-progress:\s*false/);

  has('exact release checkout', j.readiness, 'ref: ${{ env.RELEASE_SHA }}');
  has('full checkout', j.readiness, 'fetch-depth: 0');
  has('checkout credentials disabled', j.readiness, 'persist-credentials: false');
  has('current main fetched', j.readiness, 'git fetch --no-tags origin "+main:refs/remotes/origin/main"');
  has('release ancestry proved', j.readiness, 'git merge-base --is-ancestor "$RELEASE_SHA" "$CONTROL_PLANE_SHA"');
  has('automatic identities equal', j.readiness, 'test "$RELEASE_SHA" = "$CONTROL_PLANE_SHA"');
  has('pinned Node', j.readiness, "node-version: '22.23.4'");
  has('pinned npm asserted', j.readiness, 'test "$(npm --version)" = "$RELEASE_NPM_VERSION"');
  has('source revisions checked', j.readiness, 'node scripts/cache-bust.js');
  has('static publication gates', j.readiness, 'npm run validate:static-publication');
  has('production-like build', j.readiness, 'npm run strangler:build:production-like');
  const indexNowStep = step(j.readiness, 'Prepare IndexNow URL list from last published release');
  has('IndexNow mapper from trusted control plane', indexNowStep, 'git show "${CONTROL_PLANE_SHA}:scripts/build-indexnow-urls.js" > release-tools/build-indexnow-urls.js');
  has('IndexNow baseline from live pointer', indexNowStep, 'https://gospod-bog.ru/deployments/current.json');
  has('IndexNow reads live release SHA', indexNowStep, "jq -r '.releaseSha // empty'");
  has('IndexNow validates live SHA object', indexNowStep, 'git cat-file -e "${LIVE_SHA}^{commit}"');
  has('IndexNow compares published release to candidate', indexNowStep, 'git diff --name-only "$LIVE_SHA" "$AFTER_SHA"');
  has('IndexNow passes published release for deletion detection', indexNowStep, '--previous-ref "$LIVE_SHA"');
  has('IndexNow conservative full-corpus fallback', indexNowStep, '--all-public');
  if (/github\.event\.before|HEAD~1/.test(indexNowStep)) p.push('IndexNow uses commit-adjacent baseline');
  matches('IndexNow public set uses production ownership + index policy', indexNow, /owner\?\.status === 'production-dist'[\s\S]{0,180}indexPolicy === 'index'/);
  has('IndexNow full public mode exists', indexNow, "process.argv.includes('--all-public')");
  has('IndexNow reads prior public registry', indexNow, 'loadPreviousPublicUrls(PREVIOUS_REF)');
  has('IndexNow submits removed routes', indexNow, 'if (!publicSet.has(url)) urls.add(url);');
  has('Pagefind build', j.readiness, 'npm run pagefind:build:dist');
  has('strict publication audit', j.readiness, 'node scripts/dist-publication-audit.js --require-pagefind --forbid-dev');
  has('SW deploy switch gate', j.readiness, 'npm run sw:dist:audit:deploy-switch');
  has('clean tracked source', j.readiness, 'git diff --exit-code');
  has('trusted tools from control plane', j.readiness, 'git show "${CONTROL_PLANE_SHA}:scripts/${file}" > "release-tools/${file}"');
  has('readiness release identity bound', j.readiness, 'EXPECTED_RELEASE_SHA: ${{ env.RELEASE_SHA }}');
  has('readiness control identity bound', j.readiness, 'EXPECTED_CONTROL_PLANE_SHA: ${{ env.CONTROL_PLANE_SHA }}');
  has('readiness attempt bound', j.readiness, 'EXPECTED_RUN_ATTEMPT: ${{ github.run_attempt }}');
  has('artifact ID output', j.readiness, 'transport_artifact_id: ${{ steps.candidate_upload.outputs.artifact-id }}');
  has('artifact digest output', j.readiness, 'transport_artifact_digest: ${{ steps.candidate_upload.outputs.artifact-digest }}');

  const candidate = step(j.readiness, 'Upload immutable release candidate');
  has('candidate hidden files retained', candidate, 'include-hidden-files: true');
  has('candidate missing files fail', candidate, 'if-no-files-found: error');
  has('candidate transport uncompressed', candidate, 'compression-level: 0');

  matches('deploy permissions exact', j.deploy, /permissions:\s*\n\s*actions:\s*read\s*\n\s*contents:\s*read\s*\n\s*pages:\s*write\s*\n\s*id-token:\s*write/);
  const download = step(j.deploy, 'Download exact readiness candidate by artifact ID');
  has('deploy downloads exact artifact ID', download, 'artifact-ids: ${{ needs.readiness.outputs.transport_artifact_id }}');
  has('deploy merges exact artifact into workspace', download, 'merge-multiple: true');
  const verify = step(j.deploy, 'Verify downloaded candidate identity');
  has('deploy release identity bound', verify, 'EXPECTED_RELEASE_SHA: ${{ needs.readiness.outputs.release_sha }}');
  has('deploy control identity bound', verify, 'EXPECTED_CONTROL_PLANE_SHA: ${{ needs.readiness.outputs.control_plane_sha }}');
  has('deploy run ID bound', verify, 'EXPECTED_RUN_ID: ${{ github.run_id }}');
  has('deploy digest bound', verify, 'EXPECTED_CANDIDATE_DIGEST: ${{ needs.readiness.outputs.candidate_digest }}');
  has('deploy binds producer attempt', verify, 'EXPECTED_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}');
  if (verify.includes('EXPECTED_RUN_ATTEMPT: ${{ github.run_attempt }}')) p.push('deploy incorrectly binds rerun attempt');
  has('deploy strict archive digest', download, 'digest-mismatch: error');
  const transport = step(j.deploy, 'Bind exact readiness transport metadata');
  has('deploy binds transport artifact digest', transport, '.digest == $digest');
  has('deploy transport numeric size', transport, '(.size_in_bytes | type == "number" and . > 0 and floor == .)');
  has('readiness emits actual producer attempt', j.readiness, 'producer_attempt: ${{ steps.provenance.outputs.producer_attempt }}');
  has('writer emits actual producer attempt', writer, 'producer_attempt=${report.workflowRunAttempt}');
  has('deploy binds transport producer name', transport, 'pages-release-candidate-$GITHUB_RUN_ID-$PRODUCER_ATTEMPT');
  if (!before(j.deploy, 'Bind exact readiness transport metadata', 'Download exact readiness candidate by artifact ID')) p.push('transport verification missing or late');

  for (const [label, source, invocation] of [
    ['release', j.readiness, 'bash scripts/genealogy-release-scope.sh --release "$LIVE_SHA" "$RELEASE_SHA"'],
    ['PR', candidateWorkflow, 'bash scripts/genealogy-release-scope.sh --pr "$PR_BASE_SHA" "$PR_HEAD_SHA"'],
  ]) {
    const scope = step(source, 'Determine genealogy release proof scope');
    has(label + ' shared genealogy scope', scope, invocation);
    has(label + ' default full genealogy proof', scope, 'run=true');
    has(label + ' skip only proven unrelated', scope, 'if ' + invocation + '; then\n                run=false');
    has(label + ' distinguish diff failure', scope, 'status=$?');
    if (/git diff[^\n]*\|\s*grep/.test(scope)) p.push(label + ' lossy genealogy pipeline');
  }
  has('genealogy scope rename source retained', genealogyScope, '--no-renames');
  has('genealogy scope uses native path status', genealogyScope, 'git diff --quiet');
  has('genealogy scope PR common ancestor', genealogyScope, 'git merge-base --all');
  has('genealogy scope live ancestor', genealogyScope, 'git merge-base --is-ancestor');
  has('genealogy scope includes its own source', genealogyScope, "':(top)scripts/'");
  for (const dependency of ["src/lib/asset-version.js","src/components/reader-platform/ReaderPreferencesHead.astro","fonts/","scripts/","migration/","public/","tsconfig.json","sw.js","data/scripture-search-index.json","icons/"]) {
    has('genealogy scope covers shared dependency ' + dependency, genealogyScope, "':(top)" + dependency + "'");
  }
  const candidateTrigger = candidateWorkflow.split('\njobs:')[0];
  matches('candidate starts for every main PR', candidateTrigger, /pull_request:\s*\n\s*branches:\s*\[main\]/);
  if (/^\s*paths(?:-ignore)?:/m.test(candidateTrigger)) p.push('candidate workflow can disappear due to path filters');
  const scopeJob = candidateJob(candidateWorkflow, 'candidate-scope');
  const buildJob = candidateJob(candidateWorkflow, 'production-like-candidate');
  const gateJob = candidateJob(candidateWorkflow, 'candidate-merge-gate');
  const scopeShell = candidateShell(candidateWorkflow, 'candidate-scope', 'Classify candidate diff');
  const gateShell = candidateShell(candidateWorkflow, 'candidate-merge-gate', 'Require proven candidate outcome');
  has('scope checkout exact head', scopeJob, 'ref: ${{ github.event.pull_request.head.sha || github.sha }}');
  has('scope checkout full history', scopeJob, 'fetch-depth: 0');
  has('scope checkout credential-free', scopeJob, 'persist-credentials: false');
  has('scope emits mode', scopeJob, 'mode: ${{ steps.scope.outputs.mode }}');
  has('scope verifies checked out SHA', scopeShell, 'test "$(git rev-parse HEAD)" = "$EXPECTED_SHA"');
  has('scope defaults to full', scopeShell, 'mode=full\nreason=manual-or-uncertain');
  has('scope requires current base ancestry', scopeShell, 'git merge-base --is-ancestor "$PR_BASE_SHA" "$EXPECTED_SHA"');
  has('scope reads complete raw Git diff', scopeShell, 'git diff --raw --no-abbrev -z --no-renames');
  has('scope excludes executable/symlink changes', scopeShell, '(000000|100644)');
  has('scope rejects unknown paths', scopeShell, '*) mode=full; reason=non-documentation-change; break ;;');
  has('build needs scope', buildJob, 'needs: candidate-scope');
  has('build conditional on proven full scope', buildJob, "if: ${{ needs.candidate-scope.outputs.mode == 'full' }}");
  has('stable candidate gate name', gateJob, 'name: Candidate Merge Gate');
  has('candidate gate always evaluates', gateJob, 'if: ${{ always() }}');
  has('gate waits for scope and build', gateJob, 'needs: [candidate-scope, production-like-candidate]');
  has('gate receives scope result', gateJob, 'SCOPE_RESULT: ${{ needs.candidate-scope.result }}');
  has('gate receives scope mode', gateJob, 'SCOPE_MODE: ${{ needs.candidate-scope.outputs.mode }}');
  has('gate receives build result', gateJob, 'BUILD_RESULT: ${{ needs.production-like-candidate.result }}');
  has('gate requires successful full build', gateShell, 'success:full:success)');
  has('gate allows only proven documentation skip', gateShell, 'success:documentation:skipped)');
  has('gate rejects unexpected outcomes', gateShell, 'exit 1 ;;');
  if (/continue-on-error:\s*true/.test(candidateWorkflow)) p.push('candidate workflow can waive failures');
  if (count(candidateWorkflow, /\bnpm ci\b/g) !== 1 || count(candidateWorkflow, /npm run strangler:build:production-like/g) !== 1) p.push('candidate workflow duplicates installation or build');
  const genealogyEvidence = step(j.readiness, 'Upload genealogy release evidence');
  has('genealogy evidence upload exists', j.readiness, 'Upload genealogy release evidence');
  has('genealogy evidence condition scoped', genealogyEvidence, "steps.genealogy-scope.outputs.run == 'true'");
  has('genealogy evidence attempt-specific', genealogyEvidence, 'name: genealogy-deploy-readiness-${{ github.run_id }}-${{ github.run_attempt }}');
  has('genealogy full-matrix evidence retained', genealogyEvidence, 'reports/genealogy-browser-contract-full/');
  has('genealogy reduced-motion evidence retained', genealogyEvidence, 'reports/genealogy-browser-contract/');
  has('genealogy evidence upload pinned', genealogyEvidence, PINS.uploadArtifact);

  const pagesUpload = step(j.deploy, 'Upload exact candidate as Pages artifact');
  has('Pages upload attempt-specific', pagesUpload, 'name: ${{ env.PAGES_ARTIFACT_NAME }}');
  has('Pages upload exact dist', pagesUpload, 'path: dist');
  has('Pages packaging retains certified hidden files', pagesUpload, 'include-hidden-files: true');
  const pagesArchive = step(j.deploy, 'Verify Pages archive matches certified tree');
  has('Pages archive extracts actual action tar', pagesArchive, 'tar --extract --file "$RUNNER_TEMP/artifact.tar"');
  has('Pages archive compares raw paths and bytes', pagesArchive, 'diff -qr --no-dereference dist "$unpacked"');
  has('Pages archive independently verifies digest', pagesArchive, 'RELEASE_CANDIDATE_DIST="$unpacked" node release-tools/verify-release-candidate.mjs');
  has('Pages archive exact producer digest', pagesArchive, 'EXPECTED_CANDIDATE_DIGEST: ${{ needs.readiness.outputs.candidate_digest }}');
  has('Pages archive exact producer attempt', pagesArchive, 'EXPECTED_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}');
  if (!before(j.deploy, 'Upload exact candidate as Pages artifact', 'Verify Pages archive matches certified tree') ||
      !before(j.deploy, 'Verify Pages archive matches certified tree', 'Revalidate authorized main immediately before Pages') ||
      /\n\s+(?:if:|continue-on-error:)/.test(pagesArchive)) p.push('Pages archive proof missing, waivable or out of order');
  has('candidate checks public hidden inventory', candidateWorkflow, "assertPublicPagesTree('dist')");
  has('candidate compares complete packed tree', step(buildJob, 'Verify Pages packing on production-like candidate'), 'assert.deepEqual(actual, expected);');
  has('release checks public hidden inventory before sealing', library, "console.log('Public hidden entries:', assertPublicPagesTree(dist));");
  const swStage = step(j.readiness, 'Stage immutable verification tools from trusted control plane');
  matches('SW preflight tool staged from control plane', swStage, /^\s+sw-release-generation-preflight\.mjs \\$/m);
  has('SW preflight syntax checked', swStage, 'node --check release-tools/sw-release-generation-preflight.mjs');
  const swGate = step(j.deploy, 'Verify live service worker generation transition');
  has('SW preflight repository bound', swGate, "EXPECTED_REPOSITORY: ${{ github.repository }}");
  has('SW preflight release bound', swGate, "EXPECTED_RELEASE_SHA: ${{ needs.readiness.outputs.release_sha }}");
  has('SW preflight control bound', swGate, "EXPECTED_CONTROL_PLANE_SHA: ${{ needs.readiness.outputs.control_plane_sha }}");
  has('SW preflight run bound', swGate, "EXPECTED_RUN_ID: ${{ github.run_id }}");
  has('SW preflight producer bound', swGate, "EXPECTED_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}");
  has('SW preflight digest bound', swGate, "EXPECTED_CANDIDATE_DIGEST: ${{ needs.readiness.outputs.candidate_digest }}");
  matches('SW preflight invocation bound', swGate, /^ {8}run: node release-tools\/sw-release-generation-preflight\.mjs$/m);
  matches('SW preflight shell bound', swGate, /^ {8}shell: bash$/m);
  if (count(swGate, /^ {8}run[ \t]*:/gm) !== 1 || count(swGate, /^ {8}shell[ \t]*:/gm) !== 1) p.push('SW preflight requires one canonical run and explicit Bash shell');
  if (!before(j.deploy, 'Verify Pages archive matches certified tree', 'Verify live service worker generation transition') ||
      !before(j.deploy, 'Wait for exact Pages artifact API visibility', 'Verify live service worker generation transition') ||
      !before(j.deploy, 'Verify live service worker generation transition', 'Revalidate authorized main immediately before Pages') ||
      /\n\s+(?:if:|continue-on-error:)/.test(swGate)) p.push('SW generation gate missing, waivable or out of order');
  if (count(j.deploy, /^ {8}run: node release-tools\/sw-release-generation-preflight\.mjs$/gm) !== 1) p.push('SW preflight must have exactly one invocation');

  const authorization = step(j.deploy, 'Revalidate authorized main immediately before Pages');
  has('publication checks live main', authorization, 'git ls-remote --exit-code --refs');
  has('publication binds exact ref response', authorization, 'refs/heads/main');
  has('publication binds readiness release', authorization, 'EXPECTED_RELEASE_SHA');
  has('publication binds readiness control', authorization, 'EXPECTED_CONTROL_PLANE_SHA');
  if (!before(j.deploy, 'Revalidate authorized main immediately before Pages', 'Deploy exact candidate to GitHub Pages')) p.push('publication freshness proof missing or too late');
  const pagesDeploy = step(j.deploy, 'Deploy exact candidate to GitHub Pages');
  if (/\n\s+(?:if:|continue-on-error:)/.test(authorization) || /\n\s+(?:if:|continue-on-error:)/.test(pagesDeploy)) p.push('Pages authorization/deploy may bypass failed SW gate');
  has('Pages deploy consumes exact artifact', pagesDeploy, 'artifact_name: ${{ env.PAGES_ARTIFACT_NAME }}');

  if (/CLOUDFLARE_(?:API_TOKEN|ZONE_ID)|cloudflare-release-purge|Purge Cloudflare release cache/.test(workflow)) {
    p.push('release unexpectedly depends on Cloudflare HTTP edge');
  }

  const liveStep = step(j.deploy, 'Verify generic live release contract');
  has('live release SHA bound', liveStep, 'RELEASE_SHA: ${{ needs.readiness.outputs.release_sha }}');
  has('live control SHA bound', liveStep, 'CONTROL_PLANE_SHA: ${{ needs.readiness.outputs.control_plane_sha }}');
  has('live candidate digest bound', liveStep, 'EXPECTED_CANDIDATE_DIGEST: ${{ needs.readiness.outputs.candidate_digest }}');
  has('live producer attempt bound', liveStep, 'PRODUCER_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}');
  has('live verifier uses producer attempt', live, 'expectedRunAttempt: producerAttempt');
  const liveEvidence = step(j.deploy, 'Upload generic live release evidence');
  has('live evidence deployment-bound', liveEvidence, "steps.deploy_pages.outcome == 'success'");
  has('live evidence terminal-bound', liveEvidence, "steps.live_release.outcome == 'success' || steps.live_release.outcome == 'failure'");
  if (liveEvidence.includes('overwrite: true')) p.push('live evidence overwrites prior evidence');
  has('live evidence attempt-specific name', liveEvidence, 'name: release-live-deployment-${{ github.run_id }}-${{ github.run_attempt }}');

  const ttsStep = step(j.deploy, 'Verify live TTS capability extension');
  has('TTS producer attempt bound', ttsStep, 'PRODUCER_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}');
  has('TTS verifier uses producer attempt', tts, 'expectedRunAttempt: PRODUCER_RUN_ATTEMPT');
  has('TTS deployment-bound', ttsStep, "steps.deploy_pages.outcome == 'success'");
  has('TTS live-bound', ttsStep, "steps.live_release.outcome == 'success'");
  const ttsEvidence = step(j.deploy, 'Upload live TTS capability evidence');
  has('TTS evidence terminal-bound', ttsEvidence, "steps.tts_live.outcome == 'success' || steps.tts_live.outcome == 'failure'");
  if (ttsEvidence.includes('overwrite: true')) p.push('TTS evidence overwrites prior evidence');
  has('TTS evidence attempt-specific name', ttsEvidence, 'name: tts-live-deployment-${{ github.run_id }}-${{ github.run_attempt }}');

  if (!before(j.deploy, 'release-tools/verify-release-candidate.mjs', 'Upload exact candidate as Pages artifact')) p.push('Pages packaging precedes candidate verification');
  if (!before(j.deploy, 'Deploy exact candidate to GitHub Pages', 'Verify generic live release contract')) p.push('live verifier precedes Pages deploy');
  if (!before(j.deploy, 'Verify generic live release contract', 'Verify live TTS capability extension')) p.push('TTS precedes generic live verifier');
  if (/actions\/checkout@|\bnpm ci\b|strangler:build|cache-bust\.js|pagefind:build/.test(j.deploy)) p.push('privileged deploy rebuilds source');
  if (count(workflow, /\bnpm ci\b/g) !== 1) p.push('release npm ci count drift');
  if (count(workflow, /npm run strangler:build:production-like/g) !== 1) p.push('release production build count drift');
  if (count(workflow, /actions\/checkout@/g) !== 1) p.push('release checkout count drift');
  if (count(workflow, /actions\/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c/g) !== 1) p.push('download-artifact pin/count drift');
  if (count(workflow, /actions\/upload-artifact@043fb46d1a93c77aae656e7c1c64a875d1fc6a0a/g) !== 6) p.push('upload-artifact pin/count drift');
  for (const pin of Object.values(PINS)) if (!workflow.includes(pin)) p.push(`release action pin drift: ${pin.split('@')[0]}`);
  if (/uses:\s*actions\/(?:checkout|setup-node|upload-artifact|download-artifact|upload-pages-artifact|deploy-pages)@v\d+/i.test(workflow)) p.push('mutable release action tag');

  has('diagnostics manual', diagnostics, 'workflow_dispatch:');
  has('diagnostics build-free label', diagnostics, 'Validate source metadata without building dist');
  if (/\bnpm ci\b|strangler:build|pagefind:build|dist-publication-audit/.test(diagnostics)) p.push('diagnostics duplicates release build');
  if (/pages:\s*write|id-token:\s*write|actions\/deploy-pages|actions\/upload-pages-artifact/.test(diagnostics)) p.push('diagnostics owns Pages capability');
  matches('toolchain exact', toolchain, /"schemaVersion":\s*1[\s\S]*"node":\s*"22\.23\.4"[\s\S]*"npm":\s*"10\.9\.9"/);

  has('tree rejects symlinks', library, 'assert.equal(stat.isSymbolicLink(), false');
  has('pointer and manifest workflow identity match', library, 'assert.deepEqual(manifest.workflow, pointer.workflow,');
  has('canonical tree digest', library, 'sha256-canonical-pages-tree-v1');
  matches('manifest two-SHA schema', library, /schemaVersion:\s*4[\s\S]*releaseSha,[\s\S]*controlPlaneSha/);
  has('candidate addressed by release SHA', library, '`${releaseSha}:${runIdentity}`');
  matches('writer uses two-SHA boundary', writer, /assertReleaseControlPlaneBoundary\(\{[\s\S]*releaseSha,[\s\S]*controlPlaneSha/);
  has('writer checks ancestry', writer, "['merge-base', '--is-ancestor', releaseSha, controlPlaneSha]");
  has('writer emits release output', writer, 'release_sha=${report.releaseSha}');
  has('writer emits control output', writer, 'control_plane_sha=${report.controlPlaneSha}');
  matches('verifier checks both identities', verifier, /verifyReleaseCandidate\(\{[\s\S]{0,260}expectedReleaseSha,[\s\S]{0,120}expectedControlPlaneSha,/);

  matches('live follows current pointer', live, /\/deployments\/current\.json[\s\S]*pointer\.immutablePath/);
  matches('live checks two identities', live, /releaseSha[\s\S]*controlPlaneSha[\s\S]*expectedReleaseSha[\s\S]*expectedControlPlaneSha/);
  has('live local Home bytes', live, "localHomeBuffer = fs.readFileSync(localHomePath);");
  has('live Home byte equality', live, "assert.equal(homeResponse.buffer.length, localHomeBuffer.length, 'home-index: live byte count mismatch');");
  has('live Home digest equality', live, "assert.equal(homeDigest, localHomeDigest, 'home-index: live SHA-256 mismatch');");
  has('live Home semantic check', live, "assertHomeContract(homeResponse.buffer, 'live home');");
  has('live stylesheet digest equality', live, "'home-refutations-stylesheet: live SHA-256 mismatch'");
  matches('live preserves preflight evidence', live, /phase:\s*'preflight'[\s\S]*catch \(error\) \{\s*failPreflight\(error\);/);
  matches('TTS checks two identities', tts, /RELEASE_SHA[\s\S]*CONTROL_PLANE_SHA[\s\S]*expectedReleaseSha[\s\S]*expectedControlPlaneSha/);
  matches('TTS preserves preflight evidence', tts, /phase:\s*'preflight'[\s\S]*catch \(error\) \{\s*failPreflight\(error\);/);
  has('legacy TTS live witness called', tts, 'await verifyLegacyTtsLiveBytes({ dist: DIST, fetchBuffer, attempt })');
  has('legacy TTS live witness retained', tts, '    legacyLiveEvidence,');
  has('TTS workflow owns contract', ttsWorkflow, 'scripts/release-pipeline-contract-test.mjs');
  has('TTS workflow executes contract', ttsWorkflow, 'node scripts/release-pipeline-contract-test.mjs');

  // Protect the actual legacy runtime and route sources, not only the Vosk owner.
  // Source-contract also reads candidate scope and IndexNow mapping.
  const ttsTrigger = ttsWorkflow.split('\njobs:')[0];
  const prTrigger = ttsTrigger.split('\n  pull_request:\n')[1]?.split('\n  push:\n')[0] || '';
  const pushTrigger = ttsTrigger.split('\n  push:\n')[1]?.split(/\n\S/)[0] || '';
  const ttsRequiredPaths = ["js/site.js","js/site-utils.js","src/components/nagornaya/**","src/pages/nagornaya/**","nagornaya/**","src/components/ui/floating-cluster/PlayEmber.astro","src/runtime/reader-tts.css","src/runtime/reader-tts-click-guard.js","src/runtime/reader-tts-lifecycle.js",".github/workflows/deploy-candidate-contract.yml","scripts/genealogy-release-scope.sh","scripts/build-indexnow-urls.js"];
  for (const file of ttsRequiredPaths) {
    const line = '      - "' + file + '"';
    has('TTS PR trigger covers ' + file, prTrigger, line);
    has('TTS main-push trigger covers ' + file, pushTrigger, line);
  }
  const ttsBrowser = candidateJob(ttsWorkflow, 'browser-contract');
  const ttsSource = candidateJob(ttsWorkflow, 'source-contract');
  has('TTS browser evidence retains recovery ownership log', step(ttsBrowser, 'Upload interaction evidence'), 'reports/tts-recovery-ownership.log');
  has('TTS browser evidence retains multitab JSON', step(ttsBrowser, 'Upload interaction evidence'), 'reports/tts-reader-multitab-lock.json');
  if (step(ttsSource, 'Upload source contract diagnostics').includes('reports/tts-recovery-ownership.log')) p.push('TTS recovery evidence assigned to wrong job');


  // Both former trigger sets belong to the single deterministic build owner.
  for (const file of ["data/release-toolchain.json","js/site.js","js/site-utils.js","src/components/nagornaya/**","src/pages/nagornaya/**","nagornaya/**","src/components/ui/floating-cluster/PlayEmber.astro","src/runtime/reader-tts.css","src/runtime/reader-tts-click-guard.js","src/runtime/reader-tts-lifecycle.js",".github/workflows/deploy-candidate-contract.yml","scripts/genealogy-release-scope.sh","scripts/build-indexnow-urls.js","js/vosk-tts-engine.js","js/vosk-tts-worker.js","js/vosk-tts-core.js","js/vosk-stress-lookup.js","js/vosk-custom-terms.json","js/vosk-stress-marker.bin","js/floating-cluster-controller.js","css/tts-download-notice.css","src/components/reader-platform/ReaderActionsRuntime.astro","src/runtime/reader-tts.js","src/runtime/reader-tts-defaults.js","src/runtime/reader-tts-media-session.js","scripts/cache-bust-assets.js","scripts/cache-bust.js","scripts/lib/cache-bust-workflow-policy.js","scripts/check-workflows.js","scripts/dist-publication-audit.js","src/lib/asset-version.js","scripts/release-candidate-lib.mjs","scripts/release-pipeline-contract-test.mjs","scripts/deployment-provenance-contract-test.mjs","scripts/write-deployment-provenance.mjs","scripts/verify-release-candidate.mjs","scripts/live-release-contract.mjs","scripts/tts-live-deployment-contract.mjs","scripts/record-deployment-witness.cjs","scripts/record-deployment-witness-contract-test.cjs","scripts/deployment-witness-ledger-source-contract-test.cjs","scripts/tts-download-consent-contract-test.js","scripts/tts-engine-status-contract-test.js","scripts/tts-stress-dictionary-contract.js","scripts/tts-reader-runtime-browser-test.js","scripts/tts-reader-multitab-lock-browser-test.js","scripts/tts-recovery-ownership-browser-test.js","scripts/tts-route-crawl-browser-test.js","scripts/tts-mobile-notice-geometry-browser-test.js","scripts/workflow-linkage-regression-test.js",".github/workflows/deploy.yml",".github/workflows/indexnow.yml",".github/workflows/deployment-witness-ledger.yml",".github/workflows/tts-download-consent.yml",".github/workflows/tts-reader-polish.yml","src/pages/baptisty-rossii/index.astro","scripts/gill-v16-mobile-play-smoke.js","scripts/tts-ort-worker-path-contract.js","scripts/tts-reader-real-model-browser-test.js"]) {
    const line = '      - "' + file + '"';
    has('consolidated TTS PR trigger ' + file, prTrigger, line);
    has('consolidated TTS push trigger ' + file, pushTrigger, line);
  }
  const realModel = candidateJob(ttsPolishWorkflow, 'real-model');
  has('independent real Vosk contract', realModel, 'node scripts/tts-reader-real-model-browser-test.js');
  has('independent Vosk report', realModel, 'reports/tts-reader-real-model.json');
  if (/\n\s+needs:|\n\s+if:.*(?:success\(\)|needs\.)/.test(realModel)) p.push('real Vosk unnecessarily depends on another job');
  if (count(ttsWorkflow + ttsPolishWorkflow, /npm run strangler:build:production-like/g) !== 1) p.push('TTS production-like build must have exactly one owner');
  for (const command of [
    'node scripts/tts-reader-runtime-browser-test.js', 'node scripts/tts-reader-multitab-lock-browser-test.js',
    'node scripts/tts-recovery-ownership-browser-test.js', 'node scripts/tts-route-crawl-browser-test.js',
    'node scripts/tts-mobile-notice-geometry-browser-test.js', 'node scripts/tts-ort-worker-path-contract.js',
    'npm run gill:mobile-play:smoke',
  ]) {
    if ((ttsWorkflow + ttsPolishWorkflow).split(command).length !== 2 ||
        !ttsBrowser.includes(command)) p.push('TTS browser command lost or duplicated: ' + command);
  }
  if ((ttsWorkflow + ttsPolishWorkflow).split('node scripts/tts-stress-dictionary-contract.js').length !== 2 ||
      !ttsSource.includes('node scripts/tts-stress-dictionary-contract.js')) p.push('TTS stress dictionary must retain one owner');
  has('TTS retained legacy interception guard', ttsBrowser, 'Obsolete Vosk interception layer is still referenced');
  has('TTS retained document client ownership guard', ttsBrowser, 'Heavyweight Vosk ownership leaked');
  has('TTS retained strict route result assertion', ttsBrowser, 'assert.equal(failures.length, 0');
  has('TTS route inventory required', ttsBrowser, 'assert.ok(Array.isArray(report.routes) && report.routes.length > 0');
  has('TTS route inventory unique', ttsBrowser, 'assert.equal(expected.size, report.routes.length');
  has('TTS complete viewport matrix', ttsBrowser, 'assert.equal(rows.length, expected.size');
  has('TTS route belongs to inventory', ttsBrowser, 'assert.ok(row && expected.has(row.route)');
  has('TTS viewport identity', ttsBrowser, 'assert.equal(row.viewport, viewport');
  has('TTS route result unique', ttsBrowser, 'assert.ok(!seen.has(row.route)');
  has('TTS route matrix validation invoked', ttsBrowser, 'const count = validateRouteReport(report, discoverCandidateRoutes());');
  has('TTS report bound to dist inventory', ttsBrowser, 'assert.deepEqual([...expected].sort(), [...expectedRoutes].sort()');
  has('TTS install step identity', step(ttsBrowser, 'Install dependencies'), 'id: install');
  has('TTS build step identity', step(ttsBrowser, 'Build production-like routes'), 'id: build');
  for (const name of ['Check syntax and architecture', 'Run deterministic reader runtime', 'Run multitab lock fixture', 'Run recovery ownership fixture', 'Build production-like routes']) {
    has('TTS independent install-bound step ' + name, step(ttsBrowser, name), "if: ${{ !cancelled() && steps.install.outcome == 'success' }}");
  }
  for (const name of ['Run canonical Gill mobile PlayEmber smoke', 'Crawl every production-like TTS route', 'Run mobile notice viewport geometry']) {
    has('TTS independent build-bound step ' + name, step(ttsBrowser, name), "if: ${{ !cancelled() && steps.build.outcome == 'success' }}");
  }
  for (const report of ['reports/tts-ort-worker-path.log', 'reports/gill-mobile-play-smoke.log', 'reports/gill-v16-mobile-play-smoke-2026-06-28/**']) {
    has('TTS consolidated evidence ' + report, step(ttsBrowser, 'Upload interaction evidence'), report);
  }
  if (/continue-on-error:\s*true/.test(ttsWorkflow + ttsPolishWorkflow)) p.push('TTS must not waive failed tests');

  const ambiguous = [library, writer, verifier, live, tts].join('\n');
  for (const legacy of [/\bcommitSha\b/, /DEPLOYED_SHA/, /EXPECTED_COMMIT_SHA/]) if (legacy.test(ambiguous)) p.push(`legacy single-SHA alias remains: ${legacy}`);
  return p;
}

const sources = {
  workflow: read('.github/workflows/deploy.yml'),
  candidateWorkflow: read('.github/workflows/deploy-candidate-contract.yml'),
  genealogyScope: read('scripts/genealogy-release-scope.sh'),
  diagnostics: read('.github/workflows/indexnow.yml'),
  toolchain: read('data/release-toolchain.json'),
  library: read('scripts/release-candidate-lib.mjs'),
  writer: read('scripts/write-deployment-provenance.mjs'),
  verifier: read('scripts/verify-release-candidate.mjs'),
  live: read('scripts/live-release-contract.mjs'),
  tts: read('scripts/tts-live-deployment-contract.mjs'),
  ttsWorkflow: read('.github/workflows/tts-download-consent.yml'),
  ttsPolishWorkflow: read('.github/workflows/tts-reader-polish.yml'),
  indexNow: read('scripts/build-indexnow-urls.js'),
};
assert.deepEqual(validate(sources), []);

// The PR/source gate must use the exact same live parser and transition rule as
// the immutable deploy gate; a separate or waivable generation check is invalid.
const sourceAudit = read('scripts/sw-generation-source-audit.mjs');
assert.match(sourceAudit, /export async function auditSource/);
assert.match(sourceAudit, /readLiveWorker\(\{ read \}\)/);
assert.match(sourceAudit, /assertGenerationTransition\(\{ next, previous, unchanged \}\)/);
assert.match(sourceAudit, /const report = await auditSource\(\);/);
const candidateSourceAudit = step(candidateJob(sources.candidateWorkflow, 'production-like-candidate'), 'Verify source service worker generation against live release');
assert.match(candidateSourceAudit, /run: node scripts\/sw-generation-source-audit\.mjs/);
assert.doesNotMatch(candidateSourceAudit, /continue-on-error|\|\|\s*true/);

// Execute the actual preflight implementation, including its certified-tree binding.
const swHash = (b) => 'sha256:' + createHash('sha256').update(b).digest('hex');
const swRecord = (b) => ({ path: '/sw.js', bytes: b.length, sha256: swHash(b) });
const swSource = (v, suffix = '') => Buffer.from("'use strict';\n\nconst CACHE_VERSION = 'gb-v" + v + "-test-20261217';\n" + suffix);
const swOld = swSource(263);
const swForward = swSource(264);
const swPointer = {
  schemaVersion: 3, repository: 'FedorMilovanov/gb-is-my-strength',
  releaseSha: 'a'.repeat(40), controlPlaneSha: 'a'.repeat(40),
  immutablePath: '/deployments/' + 'a'.repeat(40) + '/11-1.json',
  workflow: { name: 'Deploy to GitHub Pages', stage: 'readiness', controlPlaneSha: 'a'.repeat(40), runId: 11, runAttempt: 1, eventName: 'push' },
  artifact: { candidateId: 'a'.repeat(40) + ':11-1', digest: 'sha256:' + 'c'.repeat(64) },
};
const swManifest = { ...swPointer, schemaVersion: 4, artifact: { ...swPointer.artifact, algorithm: 'sha256-canonical-pages-tree-v1', bytes: 100, files: 4 }, criticalAssets: { serviceWorker: swRecord(swOld) } };
const jsonBytes = (x) => Buffer.from(JSON.stringify(x));
const alter = (x, fn) => { const y = structuredClone(x); fn(y); return jsonBytes(y); };
const swFixture = (patch = {}) => {
  let count = 0;
  return async (url) => {
    if (url === '/deployments/current.json') return (++count === 2 ? patch.second : undefined) ?? patch.pointer ?? jsonBytes(swPointer);
    if (url === swPointer.immutablePath) return patch.manifest ?? jsonBytes(swManifest);
    if (url === '/sw.js') return patch.worker ?? swOld;
    throw new Error('unexpected path ' + url);
  };
};
const swCandidate = (b, historic = false, record = swRecord(b)) => ({
  repository: swPointer.repository, releaseSha: 'd'.repeat(40),
  controlPlaneSha: (historic ? 'e' : 'd').repeat(40), criticalAssets: { serviceWorker: record },
});
const swCases = [
  ['identical worker', true, {}, swOld],
  ['forward worker', true, {}, swForward],
  ['identical historical worker', true, {}, swOld, true],
  ['changed historical worker', false, {}, swForward, true],
  ['same generation changed bytes', false, {}, swSource(263, '// change')],
  ['same ordinal renamed', false, {}, Buffer.from(swOld.toString().replace('-test-', '-renamed-'))],
  ['lower ordinal', false, {}, swSource(262)],
  ['huge ordinal', false, {}, swSource('9999999999999999999')],
  ['missing pointer', false, { pointer: Buffer.alloc(0) }, swOld],
  ['malformed pointer', false, { pointer: Buffer.from('<html>') }, swOld],
  ['wrong workflow event', false, { pointer: alter(swPointer, x => x.workflow.eventName = 'schedule') }, swOld],
  ['automatic two-SHA mismatch', false, { pointer: alter(swPointer, x => { x.controlPlaneSha = 'b'.repeat(40); x.workflow.controlPlaneSha = x.controlPlaneSha; }) }, swOld],
  ['wrong pointer schema', false, { pointer: alter(swPointer, x => x.schemaVersion = 2) }, swOld],
  ['wrong repository', false, { pointer: alter(swPointer, x => x.repository = 'other/repo') }, swOld],
  ['invalid SHA', false, { pointer: alter(swPointer, x => x.releaseSha = 'main') }, swOld],
  ['foreign manifest path', false, { pointer: alter(swPointer, x => x.immutablePath = 'https://other.invalid/file') }, swOld],
  ['bad pointer run', false, { pointer: alter(swPointer, x => x.workflow.runId = 0) }, swOld],
  ['bad pointer digest', false, { pointer: alter(swPointer, x => x.artifact.digest = 'bad') }, swOld],
  ['mixed manifest SHA', false, { manifest: alter(swManifest, x => x.releaseSha = 'f'.repeat(40)) }, swOld],
  ['mixed manifest workflow', false, { manifest: alter(swManifest, x => x.workflow.runAttempt = 2) }, swOld],
  ['mixed manifest digest', false, { manifest: alter(swManifest, x => x.artifact.digest = 'sha256:' + 'f'.repeat(64)) }, swOld],
  ['missing live worker record', false, { manifest: alter(swManifest, x => delete x.criticalAssets.serviceWorker) }, swOld],
  ['foreign live worker path', false, { manifest: alter(swManifest, x => x.criticalAssets.serviceWorker.path = '/other.js') }, swOld],
  ['live byte mismatch', false, { worker: Buffer.concat([swOld, Buffer.from('//extra')]) }, swOld],
  ['live hash mismatch', false, { worker: swForward }, swOld],
  ['moving live pointer', false, { second: alter(swPointer, x => x.artifact.digest = 'sha256:' + 'f'.repeat(64)) }, swOld],
  ['missing generation', false, {}, Buffer.from("'use strict';\n")],
  ['comment-only fake generation', false, {}, Buffer.concat([Buffer.from('/*\n'), swForward, Buffer.from('*/')])],
  ['string-only fake generation', false, {}, Buffer.from('const dummy = ' + JSON.stringify(swForward.toString()))],
  ['duplicate generation', false, {}, Buffer.concat([swForward, Buffer.from("{const CACHE_VERSION = 'gb-v265-test-20261217';}")])],
  ['invalid JS', false, {}, swSource(264, '{')],
  ['candidate wrong digest', false, {}, swForward, false, swRecord(swOld)],
  ['candidate wrong path', false, {}, swForward, false, { ...swRecord(swForward), path: '/other.js' }],
];
for (const [name, pass, patch, b, historic, record] of swCases) {
  const operation = inspectTransition({ read: swFixture(patch), candidateBytes: b, candidateManifest: swCandidate(b, historic, record) });
  if (pass) assert.equal((await operation).result, 'PASS', name);
  else await assert.rejects(operation, undefined, name);
}
await assert.rejects(inspectTransition({ read: async () => { throw new Error('HTTP unavailable'); }, candidateBytes: swOld, candidateManifest: swCandidate(swOld) }), /HTTP unavailable/);

// Exercise the actual source consumer with injected live bytes. Importing the
// module above must not perform network I/O; these roots contain only the three
// source files consumed by the audit and prove its baseline/matrix safeguards.
const sourceRoots = [];
const sourceRoot = (candidate, expectedVersion, matrixVersion = expectedVersion) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-source-audit-'));
  sourceRoots.push(root);
  for (const rel of ['migration', 'data']) fs.mkdirSync(path.join(root, rel), { recursive: true });
  fs.writeFileSync(path.join(root, 'sw.js'), candidate);
  fs.writeFileSync(path.join(root, 'migration/sw-cache-version-baseline.json'), JSON.stringify({ currentExpectedCacheVersion: expectedVersion }));
  fs.writeFileSync(path.join(root, 'data/offline-route-matrix.json'), JSON.stringify({ cacheVersion: matrixVersion }));
  return root;
};
try {
  const unchangedRoot = sourceRoot(swOld, 'gb-v263-test-20261217');
  const forwardRoot = sourceRoot(swForward, 'gb-v264-test-20261217');
  assert.equal((await auditSource({ root: unchangedRoot, read: swFixture() })).transition, 'unchanged');
  assert.equal((await auditSource({ root: forwardRoot, read: swFixture() })).transition, 'forward');
  await assert.rejects(
    auditSource({ root: sourceRoot(swSource(263, '// change'), 'gb-v263-test-20261217'), read: swFixture() }),
    /changed worker reuses live generation/,
  );
  await assert.rejects(
    auditSource({ root: sourceRoot(swSource(262), 'gb-v262-test-20261217'), read: swFixture() }),
    /changed worker requires increasing generation ordinal/,
  );
  await assert.rejects(
    auditSource({ root: sourceRoot(swForward, 'gb-v263-test-20261217'), read: swFixture() }),
    /CACHE_VERSION must match currentExpectedCacheVersion/,
  );
  await assert.rejects(
    auditSource({ root: sourceRoot(swForward, 'gb-v264-test-20261217', 'gb-v263-test-20261217'), read: swFixture() }),
    /offline matrix cacheVersion must match CACHE_VERSION/,
  );
  await assert.rejects(
    auditSource({ root: unchangedRoot, read: async () => { throw new Error('fixture read unavailable'); } }),
    /fixture read unavailable/,
  );
  console.log('SW source audit: PASS (unchanged/forward, 4 rejected source states, injected transport failure).');
} finally {
  for (const root of sourceRoots) fs.rmSync(root, { recursive: true, force: true });
}

let requests = [];
const httpRead = createLiveReader(async (url, opts) => {
  requests.push(url.href);
  assert.equal(url.origin, 'https://gospod-bog.ru');
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.cache, 'no-store');
  assert.ok(opts.signal instanceof AbortSignal);
  return { status: 200, url: url.href, body: [Buffer.from('ok')] };
});
assert.equal((await httpRead('/sw.js')).toString(), 'ok');
await httpRead('/sw.js');
assert.notEqual(requests[0], requests[1]);
await assert.rejects(httpRead('https://other.invalid/sw.js'));
for (const [name, factory] of [
  ['non-200', url => ({ status: 503, url: url.href, body: [Buffer.from('x')] })],
  ['redirect', url => ({ status: 200, url: 'https://other.invalid/sw.js', body: [Buffer.from('x')] })],
  ['empty', url => ({ status: 200, url: url.href, body: [] })],
  ['oversize', url => ({ status: 200, url: url.href, body: [Buffer.alloc(2 * 1024 * 1024 + 1)] })],
]) await assert.rejects(createLiveReader(async url => factory(url))('/sw.js'), undefined, name);
await assert.rejects(runPreflight({ dist: 'does-not-exist', env: {}, read: swFixture() }), /expected repository/);
console.log('SW release generation: PASS (' + swCases.length + ' transition fixtures, HTTP controls and missing identity control).');

const swTreeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-sw-preflight-tree-'));
try {
  const dist = path.join(swTreeRoot, 'dist');
  const writeFixture = (rel, bytes) => {
    const target = path.join(swTreeRoot, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  };
  writeFixture('data/release-toolchain.json', sources.toolchain);
  writeFixture('data/route-profiles/test.json', '{}');
  writeFixture('package-lock.json', '{}');
  for (const rel of ['.nojekyll', 'index.html', 'sitemap.xml', 'feed.xml', 'pagefind/pagefind.js', 'js/floating-cluster-controller.js', 'js/vosk-tts-engine.js', 'js/vosk-tts-worker.js', 'css/tts-download-notice.css']) writeFixture('dist/' + rel, 'test');
  writeFixture('dist/sw.js', swForward);
  const sealed = prepareReleaseCandidate({
    root: swTreeRoot, dist, repository: swPointer.repository,
    releaseSha: 'd'.repeat(40), controlPlaneSha: 'd'.repeat(40),
    runId: 20, runAttempt: 2, eventName: 'push',
    actualNodeVersion: 'v22.23.4', actualNpmVersion: '10.9.9',
  });
  const env = {
    EXPECTED_REPOSITORY: swPointer.repository, EXPECTED_RELEASE_SHA: 'd'.repeat(40),
    EXPECTED_CONTROL_PLANE_SHA: 'd'.repeat(40), EXPECTED_RUN_ID: '20', EXPECTED_RUN_ATTEMPT: '2',
    EXPECTED_CANDIDATE_DIGEST: sealed.manifest.artifact.digest,
  };
  assert.equal((await runPreflight({ dist, env, read: swFixture() })).transition, 'forward');
  await assert.rejects(runPreflight({ dist, env: { ...env, EXPECTED_RUN_ATTEMPT: '3' }, read: swFixture() }), /attempt/i);
  await assert.rejects(runPreflight({ dist, env: { ...env, EXPECTED_CANDIDATE_DIGEST: 'sha256:' + '0'.repeat(64) }, read: swFixture() }), /candidate digest mismatch/);
  writeFixture('dist/sw.js', swOld);
  await assert.rejects(runPreflight({ dist, env, read: swFixture() }), /tree digest mismatch/);
  writeFixture('dist/sw.js', swForward);
  writeFixture('dist/feed.xml', 'tampered elsewhere');
  await assert.rejects(runPreflight({ dist, env, read: swFixture() }), /tree digest mismatch/);
  console.log('SW preflight certified tree binding: 5/5 PASS (fixture provenance, producer, digest and tampering).');
} finally { fs.rmSync(swTreeRoot, { recursive: true, force: true }); }



// Execute the actual report consumer from the workflow, without a browser/build.
const crawlStep = step(candidateJob(sources.ttsWorkflow, 'browser-contract'), 'Crawl every production-like TTS route');
const reportGateSource = crawlStep.match(/function validateRouteReport\(report, expectedRoutes\) \{[\s\S]*?\n          \}/)?.[0];
assert.ok(reportGateSource, 'TTS report validator source missing');
// The closing brace is at the heredoc's indentation, not an inner block.
const validateRouteReport = new Function('assert', reportGateSource + '\nreturn validateRouteReport;')(assert);
const ttsFixtureRoutes = ['/fixture/one/', '/fixture/two/'];
const ttsFixture = {
  routes: ttsFixtureRoutes,
  desktop: ttsFixtureRoutes.map(route => ({ route, viewport: 'desktop-1440', status: 'pass' })),
  mobile: ttsFixtureRoutes.map(route => ({ route, viewport: 'mobile-390', status: 'pass' })),
};
assert.equal(validateRouteReport(ttsFixture, ttsFixtureRoutes), 4);
const ttsReportMutations = [
  ['missing mobile', x => { delete x.mobile; }, /missing result array/],
  ['empty mobile', x => { x.mobile = []; }, /incomplete route matrix/],
  ['empty both', x => { x.desktop = []; x.mobile = []; }, /incomplete route matrix/],
  ['duplicate desktop', x => { x.desktop[0] = x.desktop[1]; }, /duplicate route/],
  ['unexpected desktop', x => { x.desktop[0].route = '/unknown/'; }, /unexpected route/],
  ['wrong viewport', x => { x.mobile[0].viewport = 'desktop-1440'; }, /wrong viewport/],
  ['failed row', x => { x.mobile[0].status = 'harness-or-route-error'; }, /harness-or-route-error/],
  ['empty inventory', x => { x.routes = []; }, /inventory is empty/],
  ['duplicate inventory', x => { x.routes[0] = x.routes[1]; }, /duplicate TTS inventory/],
  ['invalid inventory route', x => { x.routes[0] = null; }, /invalid TTS route/],
  ['null row', x => { x.desktop[0] = null; }, /unexpected route/],
  ['extra result', x => { x.mobile.push(x.mobile[0]); }, /incomplete route matrix/],
  ['missing status', x => { delete x.desktop[0].status; }, /"route"/],
  ['coordinated route omission', x => { x.routes.pop(); x.desktop.pop(); x.mobile.pop(); }, /report routes differ from dist inventory/],
  ['coordinated route substitution', x => { x.routes[0] = '/unknown/'; x.desktop[0].route = '/unknown/'; x.mobile[0].route = '/unknown/'; }, /report routes differ from dist inventory/],
];
for (const [name, mutate, reason] of ttsReportMutations) {
  const report = JSON.parse(JSON.stringify(ttsFixture));
  mutate(report);
  assert.throws(() => validateRouteReport(report, ttsFixtureRoutes), reason, name);
}
console.log('TTS route report gate: positive + ' + ttsReportMutations.length + ' negative controls PASS');

// The consumer reads the actual built tree separately from the serialized report.
const { discoverCandidateRoutes } = await import('./tts-route-crawl-browser-test.js');
const ttsDistFixture = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-inventory-'));
try {
  const writeRoute = (route, html) => {
    const file = path.join(ttsDistFixture, route, 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
  };
  writeRoute('nagornaya/istochniki', '<body data-tts-policy="disabled">Bibliography</body>');
  writeRoute('nagornaya/nakhodki', '<body data-tts-policy="required">Findings</body>');
  writeRoute('articles/example', '<button class="gb-ember">Play</button>');
  writeRoute('about', '<body>About</body>');
  const expectedRoutes = ['/articles/example/', '/nagornaya/istochniki/', '/nagornaya/nakhodki/'];
  assert.deepEqual(discoverCandidateRoutes(ttsDistFixture), expectedRoutes);
  const complete = {
    routes: expectedRoutes,
    desktop: expectedRoutes.map(route => ({ route, viewport: 'desktop-1440', status: 'pass' })),
    mobile: expectedRoutes.map(route => ({ route, viewport: 'mobile-390', status: 'pass' })),
  };
  assert.equal(validateRouteReport(complete, discoverCandidateRoutes(ttsDistFixture)), 6);
  const dropped = { routes: complete.routes.slice(0, 1), desktop: complete.desktop.slice(0, 1), mobile: complete.mobile.slice(0, 1) };
  assert.throws(() => validateRouteReport(dropped, discoverCandidateRoutes(ttsDistFixture)), /report routes differ from dist inventory/);
  fs.rmSync(path.join(ttsDistFixture, 'nagornaya', 'nakhodki'), { recursive: true });
  assert.throws(() => discoverCandidateRoutes(ttsDistFixture), /declared TTS reference route missing from dist/);
} finally {
  fs.rmSync(ttsDistFixture, { recursive: true, force: true });
}
console.log('TTS dist inventory: independent read, complete report, coordinated loss and missing required route PASS');



// Exercise the actual pre-publish shell from the workflow. A local Git shim
// makes the remote ref observation deterministic; never contact Pages.
if (process.platform !== 'win32') {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'release-authority-'));
  try {
    const script = step(jobs(sources.workflow).deploy, 'Revalidate authorized main immediately before Pages')
      .split('\n          set -euo pipefail\n')[1];
    assert.ok(script, 'missing publication authorization script');
    const shell = 'set -euo pipefail\n' + script.trimEnd().split('\n').map(line => line.replace(/^          /, '')).join('\n');
    const git = path.join(fixture, 'git');
    fs.writeFileSync(git, '#!/bin/sh\n[ "$1" = ls-remote ] && [ "$2" = --exit-code ] && [ "$3" = --refs ] && [ "$5" = refs/heads/main ] || exit 99\n[ "$FIXTURE_GIT_STATUS" = 0 ] || exit "$FIXTURE_GIT_STATUS"\nprintf "%s" "$FIXTURE_REF"\n', { mode: 0o755 });
    const sha = 'a'.repeat(40), older = 'b'.repeat(40);
    const env = { ...process.env, PATH: fixture + path.delimiter + process.env.PATH,
      RELEASE_SHA: sha, CONTROL_PLANE_SHA: sha, EXPECTED_RELEASE_SHA: sha,
      EXPECTED_CONTROL_PLANE_SHA: sha, GITHUB_SHA: sha, GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'push', GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'owner/repo', FIXTURE_REF: sha + '\trefs/heads/main',
      FIXTURE_GIT_STATUS: '0' };
    const check = (name, overrides, pass) => {
      const result = spawnSync('bash', ['-c', shell], { encoding: 'utf8', env: { ...env, ...overrides }, timeout: 5000 });
      assert.equal(result.error, undefined, name);
      assert.equal(result.status === 0, pass, name + ': ' + result.stderr);
    };
    check('current automatic release', {}, true);
    check('stale automatic release', { FIXTURE_REF: older + '\trefs/heads/main' }, false);
    check('missing main', { FIXTURE_GIT_STATUS: '2' }, false);
    check('remote failure', { FIXTURE_GIT_STATUS: '128' }, false);
    check('ambiguous ref output', { FIXTURE_REF: env.FIXTURE_REF + '\n' + env.FIXTURE_REF }, false);
    check('wrong ref', { GITHUB_REF: 'refs/heads/feature' }, false);
    check('wrong producer release', { EXPECTED_RELEASE_SHA: older }, false);
    check('wrong producer control', { EXPECTED_CONTROL_PLANE_SHA: older }, false);
    check('automatic rollback not permitted', { RELEASE_SHA: older, EXPECTED_RELEASE_SHA: older }, false);
    check('explicit ancestral recovery candidate', { GITHUB_EVENT_NAME: 'workflow_dispatch', RELEASE_SHA: older, EXPECTED_RELEASE_SHA: older }, true);
    check('stale manual recovery control', { GITHUB_EVENT_NAME: 'workflow_dispatch', RELEASE_SHA: older, EXPECTED_RELEASE_SHA: older, FIXTURE_REF: older + '\trefs/heads/main' }, false);
    check('unknown event', { GITHUB_EVENT_NAME: 'schedule' }, false);
    console.log('Pre-publication authority: PASS (12 exact shell controls)');

    // Replay both actual workflow gates in order with real bash and jq.
    // Only the external API and Git ref observations are substituted. The
    // sentinel is a stand-in for the publisher, not a call to GitHub Pages.
    const transportScript = step(jobs(sources.workflow).deploy, 'Bind exact readiness transport metadata')
      .split('\n          set -euo pipefail\n')[1];
    assert.ok(transportScript, 'missing transport authorization script');
    const transport = 'set -euo pipefail\n' + transportScript.trimEnd().split('\n').map(line => line.replace(/^          /, '')).join('\n');
    fs.writeFileSync(path.join(fixture, 'curl'), '#!/bin/sh\n[ "$FIXTURE_CURL_STATUS" = 0 ] || exit "$FIXTURE_CURL_STATUS"\nfor last do :; done\n[ "$last" = "$GITHUB_API_URL/repos/$GITHUB_REPOSITORY/actions/artifacts/$RELEASE_ARTIFACT_ID" ] || exit 99\nprintf "%s" "$FIXTURE_ARTIFACT"\n', { mode: 0o755 });
    const digest = 'sha256:' + 'c'.repeat(64);
    const artifact = { id: 12345, name: 'pages-release-candidate-67890-1',
      digest, expired: false, size_in_bytes: 100, workflow_run: { id: 67890, head_sha: sha } };
    const transportEnv = { ...env, RELEASE_ARTIFACT_ID: '12345', RELEASE_ARTIFACT_DIGEST: digest,
      PRODUCER_ATTEMPT: '1', GITHUB_RUN_ID: '67890', GITHUB_RUN_ATTEMPT: '2',
      GITHUB_API_URL: 'https://api.github.com', GH_TOKEN: 'fixture-only',
      FIXTURE_CURL_STATUS: '0', FIXTURE_ARTIFACT: JSON.stringify(artifact) };
    const metadata = overrides => ({ FIXTURE_ARTIFACT: JSON.stringify({ ...artifact, ...overrides }) });
    const cases = [
      ['producer 1 -> publish 1', { GITHUB_RUN_ATTEMPT: '1' }, true],
      ['producer 1 -> publish 2', {}, true],
      ['bare sha256 digest', { RELEASE_ARTIFACT_DIGEST: digest.slice(7) }, true],
      ['wrong artifact ID', metadata({ id: 12346 }), false],
      ['wrong artifact name', metadata({ name: 'pages-release-candidate-67890-2' }), false],
      ['wrong archive digest', metadata({ digest: 'sha256:' + 'd'.repeat(64) }), false],
      ['expired artifact', metadata({ expired: true }), false],
      ['empty artifact', metadata({ size_in_bytes: 0 }), false],
      ['string byte count', metadata({ size_in_bytes: '0' }), false],
      ['array byte count', metadata({ size_in_bytes: [] }), false],
      ['fractional byte count', metadata({ size_in_bytes: 0.5 }), false],
      ['string artifact ID', metadata({ id: '12345' }), false],
      ['string run ID', metadata({ workflow_run: { id: '67890', head_sha: sha } }), false],
      ['foreign run', metadata({ workflow_run: { id: 67891, head_sha: sha } }), false],
      ['foreign control SHA', metadata({ workflow_run: { id: 67890, head_sha: older } }), false],
      ['missing workflow identity', metadata({ workflow_run: null }), false],
      ['future producer', { PRODUCER_ATTEMPT: '3' }, false],
      ['missing producer', { PRODUCER_ATTEMPT: '' }, false],
      ['malformed archive digest', { RELEASE_ARTIFACT_DIGEST: 'wrong' }, false],
      ['bad API JSON', { FIXTURE_ARTIFACT: 'not JSON' }, false],
      ['API unavailable', { FIXTURE_CURL_STATUS: '22' }, false],
      ['stale main', { FIXTURE_REF: older + '\trefs/heads/main' }, false],
      ['unavailable main', { FIXTURE_GIT_STATUS: '128' }, false],
      ['automatic rollback', { RELEASE_SHA: older, EXPECTED_RELEASE_SHA: older }, false],
      ['authorized rollback', { GITHUB_EVENT_NAME: 'workflow_dispatch', RELEASE_SHA: older, EXPECTED_RELEASE_SHA: older }, true],
    ];
    for (const [name, overrides, pass] of cases) {
      const result = spawnSync('bash', ['-c', transport + '\n' + shell + '\nprintf "PUBLISHER_CALLED\\n"'], {
        encoding: 'utf8', env: { ...transportEnv, ...overrides }, timeout: 5000,
      });
      assert.equal(result.error, undefined, name);
      assert.equal(result.status === 0, pass, name + ': ' + result.stderr);
      assert.equal((result.stdout.match(/PUBLISHER_CALLED/g) || []).length, Number(pass), name + ': publisher count');
    }
    console.log('Transport + pre-publication authority: PASS (' + cases.length + ' controls, publisher sentinel only)');
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}

// Real Git controls for the shared scope predicate; use the existing release
// contract, without another workflow or another browser build.
if (process.platform !== 'win32') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genealogy-release-scope-'));
  const scopePath = path.join(ROOT, 'scripts/genealogy-release-scope.sh');
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 0, args.join(' ') + ': ' + result.stderr);
    return result.stdout.trim();
  };
  const write = (p, value = 'fixture') => {
    const file = path.join(dir, p);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const commit = () => {
    git('add', '-A');
    git('commit', '-qm', 'scope fixture');
    return git('rev-parse', 'HEAD');
  };
  let checked = 0;
  const check = (name, mode, base, head, expected) => {
    const result = spawnSync('bash', [scopePath, mode, base, head], { cwd: dir, encoding: 'utf8', timeout: 10000 });
    assert.equal(result.error, undefined, name);
    assert.equal(result.status, expected, name + ': ' + result.stderr);
    checked++;
  };
  try {
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Scope fixture');
    git('config', 'user.email', 'scope@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    write('misc/keep.txt');
    write('css/owner.css');
    write('src/components/genealogy/tree.astro');
    const base = commit();
    check('empty', '--release', base, base, 0);
    write('misc/keep.txt', 'unrelated');
    const unrelated = commit();
    check('unrelated', '--release', base, unrelated, 0);
    for (const p of [
      '.github/workflows/deploy.yml', '.github/workflows/deploy-candidate-contract.yml',
      'scripts/genealogy-check.mjs', 'scripts/genealogy-folder/deep.js', 'data/genealogy/one.json',
      'src/pages/rodosloviye/index.astro', 'src/components/genealogy/new.astro',
      'src/components/rodosloviye/one.astro', 'src/components/search/one.astro',
      'src/components/article-pilots/_shared/one.astro', 'src/components/ui/floating-cluster/one.astro',
      'src/runtime/one.js', 'src/layouts/one.astro', 'src/styles/one.css', 'css/текст\n.css',
      'js/one.js', 'astro.config.mjs', 'package.json', 'package-lock.json', 'scripts/genealogy-release-scope.sh',
    ]) {
      write(p);
      check(p, '--release', unrelated, commit(), 1);
      git('reset', '--hard', unrelated);
    }
    // Actual imports/preload from the Genealogy route, not incidental path names.
    for (const p of ["src/lib/asset-version.js","src/components/reader-platform/ReaderPreferencesHead.astro","fonts/Lora/lora-cyrillic-400.woff2","scripts/heading-name-hygiene.js","scripts/lib/reader-desktop-dist.js","migration/page-ownership.json","public/css/test.css","tsconfig.json","sw.js","data/scripture-search-index.json","icons/icon-512.png"]) {
      write(p);
      const dependencyChange = commit();
      check('shared dependency release: ' + p, '--release', unrelated, dependencyChange, 1);
      check('shared dependency PR: ' + p, '--pr', unrelated, dependencyChange, 1);
      git('reset', '--hard', unrelated);
    }
    git('mv', 'css/owner.css', 'misc/retired.css');
    check('rename-out', '--release', unrelated, commit(), 1);
    git('reset', '--hard', unrelated);
    git('mv', 'misc/keep.txt', 'css/in.txt');
    check('rename-in', '--release', unrelated, commit(), 1);
    git('reset', '--hard', unrelated);
    fs.unlinkSync(path.join(dir, 'css/owner.css'));
    check('delete', '--release', unrelated, commit(), 1);
    git('reset', '--hard', unrelated);
    fs.unlinkSync(path.join(dir, 'css/owner.css'));
    fs.symlinkSync('../misc/keep.txt', path.join(dir, 'css/owner.css'));
    check('type change', '--release', unrelated, commit(), 1);
    git('reset', '--hard', unrelated);
    for (let i = 0; i < 4000; i++) write('misc/large/' + String(i).padStart(4, '0') + '.txt');
    write('css/early.css');
    check('4001-path diff', '--release', unrelated, commit(), 1);
    git('reset', '--hard', unrelated);
    check('missing base', '--release', 'f'.repeat(40), unrelated, 2);
    check('missing head', '--pr', unrelated, 'f'.repeat(40), 2);
    check('symbolic ref', '--pr', 'main', unrelated, 2);
    check('unknown mode', '--unknown', base, unrelated, 2);
    git('checkout', '-qb', 'feature', base);
    write('misc/feature.txt');
    const feature = commit();
    git('checkout', '-q', 'main');
    write('css/base-only.css');
    const advanced = commit();
    check('PR excludes base-only changes', '--pr', advanced, feature, 0);
    check('nonancestor live', '--release', advanced, feature, 2);
    git('checkout', '-q', 'feature');
    write('css/feature.css');
    check('PR includes feature CSS', '--pr', advanced, commit(), 1);
    assert.equal(checked, 56);
    console.log('Genealogy release scope: PASS (56 native Git controls)');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Execute the actual candidate workflow shells, not a second predicate.
if (process.platform !== 'win32') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'candidate-merge-'));
  const work = path.join(dir, 'repo');
  fs.mkdirSync(work);
  const scope = candidateShell(sources.candidateWorkflow, 'candidate-scope', 'Classify candidate diff');
  const gate = candidateShell(sources.candidateWorkflow, 'candidate-merge-gate', 'Require proven candidate outcome');
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: work, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
    return r.stdout.trim();
  };
  const write = (p, value = 'fixture') => {
    const f = path.join(work, p);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, value);
  };
  const commit = () => { git('add', '-A'); git('commit', '-qm', 'fixture'); return git('rev-parse', 'HEAD'); };
  try {
    git('init', '-qb', 'main');
    git('config', 'user.name', 'Candidate fixture');
    git('config', 'user.email', 'candidate@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    write('README.md'); write('src/app.js'); write('audit/arena-cohort/old.md');
    const base = commit();
    let checked = 0;
    const check = (label, mode, overrides = {}, status = 0) => {
      const out = path.join(dir, 'output');
      fs.writeFileSync(out, '');
      const r = spawnSync('bash', ['-c', scope], {
        cwd: work, encoding: 'utf8', timeout: 20000,
        env: { ...process.env, EXPECTED_SHA: git('rev-parse', 'HEAD'),
          EVENT_NAME: 'pull_request', PR_BASE_SHA: base, GITHUB_OUTPUT: out,
          GITHUB_STEP_SUMMARY: path.join(dir, 'summary'), ...overrides },
      });
      assert.equal(r.error, undefined, label);
      assert.equal(r.status, status, label + ': ' + r.stderr);
      if (status === 0) assert.match(fs.readFileSync(out, 'utf8'), new RegExp('^mode=' + mode + '$', 'm'), label);
      checked++;
    };
    const reset = () => { git('reset', '--hard', base); git('clean', '-fd'); };
    check('empty', 'documentation');
    for (const [file, mode] of [
      ['README.md', 'documentation'], ['AGENTS.md', 'documentation'],
      ['docs/ARENA-TEAM-MODEL.md', 'documentation'], ['audit/arena-cohort/2026/report.md', 'documentation'],
      ['docs/unknown.md', 'full'], ['audit/arena-cohort/report.cjs', 'full'],
      ['research/reader-w57-pilot/assets/readme.md', 'full'], ['public/a.css', 'full'],
      ['src/app.js', 'full'], ['tsconfig.json', 'full'], ['.github/workflows/deploy.yml', 'full'],
      ['audit/arena-cohort/foo.md\n.js', 'full'],
    ]) { write(file, 'changed'); commit(); check(file, mode); reset(); }
    git('mv', 'src/app.js', 'audit/arena-cohort/renamed.md'); commit(); check('rename into docs', 'full'); reset();
    git('mv', 'audit/arena-cohort/old.md', 'src/renamed.js'); commit(); check('rename out of docs', 'full'); reset();
    fs.unlinkSync(path.join(work, 'README.md')); commit(); check('doc deletion', 'documentation'); reset();
    fs.unlinkSync(path.join(work, 'src/app.js')); commit(); check('source deletion', 'full'); reset();
    fs.symlinkSync('README.md', path.join(work, 'audit/arena-cohort/link.md')); commit(); check('symlink add', 'full'); reset();
    fs.chmodSync(path.join(work, 'README.md'), 0o755); commit(); check('executable mode change', 'full'); reset();
    for (let i = 0; i < 4000; i++) write('audit/arena-cohort/large/' + String(i).padStart(4, '0') + '.md');
    write('src/app.js', 'changed'); commit(); check('4001 paths including source', 'full'); reset();
    check('manual', 'full', { EVENT_NAME: 'workflow_dispatch' });
    check('missing base', 'full', { PR_BASE_SHA: 'f'.repeat(40) });
    check('wrong HEAD rejected', '', { EXPECTED_SHA: 'f'.repeat(40) }, 1);
    git('checkout', '-qb', 'feature', base); write('README.md', 'feature'); commit();
    git('checkout', '-q', 'main'); write('src/app.js', 'advanced'); const advanced = commit();
    git('checkout', '-q', 'feature'); check('nonancestor base', 'full', { PR_BASE_SHA: advanced });
    assert.equal(checked, 24);
    let outcomes = 0, accepted = 0;
    const states = ['success', 'failure', 'cancelled', 'skipped', ''];
    for (const s of states) for (const m of ['full', 'documentation', 'unknown', '']) for (const b of states) {
      const expect = s === 'success' && ((m === 'full' && b === 'success') || (m === 'documentation' && b === 'skipped'));
      const r = spawnSync('bash', ['-c', gate], { encoding: 'utf8', timeout: 5000,
        env: { ...process.env, SCOPE_RESULT: s, SCOPE_MODE: m, BUILD_RESULT: b } });
      assert.equal(r.error, undefined);
      assert.equal(r.status === 0, expect, [s, m, b].join(':'));
      outcomes++; if (expect) accepted++;
    }
    assert.equal(outcomes, 100); assert.equal(accepted, 2);
    console.log('Candidate Merge Gate: PASS (24 native Git scope cases; 100 verdict combinations, 2 accepted)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const mutations = [
  ['Pages second upload drops hidden files', { ...sources, workflow: mutateStep(sources.workflow, 'Upload exact candidate as Pages artifact', 'include-hidden-files: true', 'include-hidden-files: false') }],
  ['Pages archive byte comparison bypassed', { ...sources, workflow: mutateStep(sources.workflow, 'Verify Pages archive matches certified tree', 'diff -qr --no-dereference dist "$unpacked"', 'true') }],
  ['Pages archive verifies wrong directory', { ...sources, workflow: mutateStep(sources.workflow, 'Verify Pages archive matches certified tree', 'RELEASE_CANDIDATE_DIST="$unpacked"', 'RELEASE_CANDIDATE_DIST=dist') }],
  ['Pages archive proof waived', { ...sources, workflow: mutateStep(sources.workflow, 'Verify Pages archive matches certified tree', 'shell: bash', 'continue-on-error: true\n        shell: bash') }],
  ['candidate hidden inventory skipped', { ...sources, candidateWorkflow: sources.candidateWorkflow.replace("assertPublicPagesTree('dist')", "true") }],
  ['candidate roundtrip bypassed', { ...sources, candidateWorkflow: sources.candidateWorkflow.replace('assert.deepEqual(actual, expected);', 'void actual;') }],
  ...[
    ['TTS duplicate build', 'npm run strangler:build:production-like', 'npm run strangler:build:production-like\n          npm run strangler:build:production-like'],
    ['TTS lost ORT contract', 'node scripts/tts-ort-worker-path-contract.js 2>&1 | tee', 'echo omitted | tee'],
    ['TTS lost Gill smoke', 'npm run gill:mobile-play:smoke', 'echo omitted'],
    ['TTS lost geometry', 'node scripts/tts-mobile-notice-geometry-browser-test.js 2>&1 | tee', 'echo omitted | tee'],
    ['TTS fixture failures suppress later fixtures', "if: ${{ !cancelled() && steps.install.outcome == 'success' }}", 'if: ${{ success() }}'],
    ['TTS crawl failure suppresses geometry', "if: ${{ !cancelled() && steps.build.outcome == 'success' }}", 'if: ${{ success() }}'],
    ['TTS route failures waived', 'assert.equal(failures.length, 0', 'assert.equal(0, 0'],
    ['TTS inventory absent', 'assert.ok(Array.isArray(report.routes) && report.routes.length > 0', 'assert.ok(true'],
    ['TTS inventory duplicate accepted', 'assert.equal(expected.size, report.routes.length', 'assert.equal(0, 0'],
    ['TTS viewport incomplete accepted', 'assert.equal(rows.length, expected.size', 'assert.equal(0, 0'],
    ['TTS unlisted route accepted', 'assert.ok(row && expected.has(row.route)', 'assert.ok(true'],
    ['TTS incorrect viewport accepted', 'assert.equal(row.viewport, viewport', 'assert.equal(0, 0'],
    ['TTS duplicate result accepted', 'assert.ok(!seen.has(row.route)', 'assert.ok(true'],
    ['TTS report gate not called', 'const count = validateRouteReport(report, discoverCandidateRoutes());', 'const count = report.desktop.length;'],
    ['TTS report inventory self-authorized', 'assert.deepEqual([...expected].sort(), [...expectedRoutes].sort()', 'assert.deepEqual([], []'],
    ['TTS missing Gill evidence', '            reports/gill-mobile-play-smoke.log\n', ''],
    ['TTS omits former Polish-only trigger', '      - "scripts/tts-ort-worker-path-contract.js"\n', ''],
    ['TTS duplicate dictionary', 'node scripts/tts-stress-dictionary-contract.js 2>&1 | tee', 'node scripts/tts-stress-dictionary-contract.js && node scripts/tts-stress-dictionary-contract.js 2>&1 | tee'],
  ].map(([label, from, to]) => [label, { ...sources, ttsWorkflow: sources.ttsWorkflow.replace(from, to) }]),
  ['TTS lost independent real model', { ...sources, ttsPolishWorkflow: sources.ttsPolishWorkflow.replace('node scripts/tts-reader-real-model-browser-test.js', 'echo omitted') }],
  ...["js/site.js","js/site-utils.js","src/components/nagornaya/**","src/pages/nagornaya/**","nagornaya/**","src/components/ui/floating-cluster/PlayEmber.astro","src/runtime/reader-tts.css","src/runtime/reader-tts-click-guard.js","src/runtime/reader-tts-lifecycle.js",".github/workflows/deploy-candidate-contract.yml","scripts/genealogy-release-scope.sh","scripts/build-indexnow-urls.js"].flatMap(file => {
    const token = '      - "' + file + '"\n';
    const first = sources.ttsWorkflow.indexOf(token);
    const last = sources.ttsWorkflow.lastIndexOf(token);
    assert.ok(first >= 0 && last > first, 'TTS fixture must cover both events: ' + file);
    return [
      ['TTS PR trigger omits ' + file, { ...sources, ttsWorkflow: sources.ttsWorkflow.slice(0, first) + sources.ttsWorkflow.slice(first + token.length) }],
      ['TTS push trigger omits ' + file, { ...sources, ttsWorkflow: sources.ttsWorkflow.slice(0, last) + sources.ttsWorkflow.slice(last + token.length) }],
    ];
  }),
  ['TTS browser recovery evidence lost', { ...sources, ttsWorkflow: sources.ttsWorkflow.replace('            reports/tts-recovery-ownership.log\n', '') }],
  ['TTS browser multitab JSON lost', { ...sources, ttsWorkflow: sources.ttsWorkflow.replace('            reports/tts-reader-multitab-lock.json\n', '') }],
  ...[
    ['external candidate path filter', '    branches: [main]\n', '    branches: [main]\n    paths:\n      - "src/**"\n'],
    ['scope skips uncertainty', 'mode=full\n          reason=manual-or-uncertain', 'mode=documentation\n          reason=manual-or-uncertain'],
    ['scope loses ancestry', 'git merge-base --is-ancestor "$PR_BASE_SHA" "$EXPECTED_SHA"', 'true'],
    ['scope enables rename detection', 'git diff --raw --no-abbrev -z --no-renames', 'git diff --raw --no-abbrev -z --find-renames'],
    ['scope accepts unknown paths', '*) mode=full; reason=non-documentation-change; break ;;', '*) ;;'],
    ['build ignores applicability', "if: ${{ needs.candidate-scope.outputs.mode == 'full' }}", 'if: true'],
    ['gate skips failed dependency', 'if: ${{ always() }}', 'if: ${{ success() }}'],
    ['gate drops build dependency', 'needs: [candidate-scope, production-like-candidate]', 'needs: candidate-scope'],
    ['gate accepts skipped full build', 'success:full:success)', 'success:full:skipped)'],
    ['gate accepts missing documentation proof', 'success:documentation:skipped)', 'failure:documentation:skipped)'],
    ['gate permits unexpected outcome', 'exit 1 ;;', 'exit 0 ;;'],
  ].map(([label, from, to]) => [label, { ...sources, candidateWorkflow: sources.candidateWorkflow.replace(from, to) }]),
  ...["src/lib/asset-version.js","src/components/reader-platform/ReaderPreferencesHead.astro","fonts/","scripts/","migration/","public/","tsconfig.json","sw.js","data/scripture-search-index.json","icons/"].map(dependency => [
    'genealogy scope omits shared dependency ' + dependency,
    { ...sources, genealogyScope: sources.genealogyScope.replace("':(top)" + dependency + "'", "':(top)unrelated-placeholder'") },
  ]),
  ['genealogy release skip on uncertainty', { ...sources, workflow: sources.workflow.replace('run=true\n          reason=unrecognized-event', 'run=false\n          reason=unrecognized-event') }],
  ['genealogy PR predicate bypass', { ...sources, candidateWorkflow: sources.candidateWorkflow.replace('bash scripts/genealogy-release-scope.sh --pr', 'echo --pr') }],
  ['genealogy rename detection enabled', { ...sources, genealogyScope: sources.genealogyScope.replace('--no-renames', '--find-renames') }],
  ['genealogy PR merge-base lost', { ...sources, genealogyScope: sources.genealogyScope.replace('git merge-base --all', 'git rev-parse') }],

  ['Pages deploy bypasses failed SW gate', { ...sources, workflow: mutateStep(sources.workflow, 'Deploy exact candidate to GitHub Pages', '        id: deploy_pages', '        if: always()\n        id: deploy_pages') }],
  ['Pages authorization waivable', { ...sources, workflow: mutateStep(sources.workflow, 'Revalidate authorized main immediately before Pages', '        shell: bash', '        continue-on-error: true\n        shell: bash') }],
  ['SW gate invocation removed', { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', 'run: node release-tools/sw-release-generation-preflight.mjs', 'run: echo bypass') }],
  ["SW gate shell failure masked", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "run: node release-tools/sw-release-generation-preflight.mjs", "run: node release-tools/sw-release-generation-preflight.mjs || true") }],
  ["SW gate backgrounded", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "run: node release-tools/sw-release-generation-preflight.mjs", "run: node release-tools/sw-release-generation-preflight.mjs &") }],
  ["SW gate exit status overwritten", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "run: node release-tools/sw-release-generation-preflight.mjs", "run: node release-tools/sw-release-generation-preflight.mjs; exit 0") }],
  ["SW gate invocation only in comment", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "run: node release-tools/sw-release-generation-preflight.mjs", "run: echo skipped # run: node release-tools/sw-release-generation-preflight.mjs") }],
  ["SW gate duplicate run key", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "run: node release-tools/sw-release-generation-preflight.mjs", "run: node release-tools/sw-release-generation-preflight.mjs\n        run: echo skipped") }],
  ["SW gate custom shell override", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "        shell: bash", "        shell: bash -c 'exit 0' {0}") }],
  ["SW gate explicit shell removed", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "        shell: bash\n", "") }],
  ["SW gate duplicate shell key", { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "        shell: bash", "        shell: bash\n        shell: echo {0}") }],
  ['SW gate inherits custom job shell', { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', '        shell: bash\n', '').replace('\n  deploy:\n', '\n  deploy:\n    defaults:\n      run:\n        shell: echo {0}\n') }],
  ['SW gate waivable', { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', '        env:', '        continue-on-error: true\n        env:') }],
  ['SW gate before archive', { ...sources, workflow: sources.workflow.replace('Verify live service worker generation transition', '__SW__').replace('Verify Pages archive matches certified tree', 'Verify live service worker generation transition').replace('__SW__', 'Verify Pages archive matches certified tree') }],
  ['SW gate producer rebound', { ...sources, workflow: mutateStep(sources.workflow, 'Verify live service worker generation transition', "EXPECTED_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}", "EXPECTED_RUN_ATTEMPT: ${{ github.run_attempt }}") }],
  ['SW gate staged tool omitted', { ...sources, workflow: sources.workflow.replace(/^\s+sw-release-generation-preflight\.mjs \\$/m, '') }],
  ['push ownership removed', { ...sources, workflow: sources.workflow.replace('  push:\n', '  push-disabled:\n') }],
  ['running release cancellation reintroduced', { ...sources, workflow: sources.workflow.replace('cancel-in-progress: false', 'cancel-in-progress: true') }],
  ['IndexNow regresses to adjacent commit', { ...sources, workflow: sources.workflow.replace('git diff --name-only "$LIVE_SHA" "$AFTER_SHA"', 'git diff --name-only HEAD~1 HEAD') }],
  ['IndexNow loses production policy filter', { ...sources, indexNow: sources.indexNow.replace("policy?.routes?.[route]?.indexPolicy === 'index'", 'true') }],
  ['IndexNow loses previous release reference', { ...sources, workflow: sources.workflow.replace(' --previous-ref "$LIVE_SHA"', '') }],
  ['IndexNow loses deleted-route submission', { ...sources, indexNow: sources.indexNow.replace('if (!publicSet.has(url)) urls.add(url);', '') }],
  ['ancestry removed', { ...sources, workflow: sources.workflow.replace('git merge-base --is-ancestor "$RELEASE_SHA" "$CONTROL_PLANE_SHA"', 'true') }],
  ['second build', { ...sources, workflow: sources.workflow.replace('name: Promote exact readiness candidate', 'run: npm run strangler:build:production-like\n\n    name: Promote exact readiness candidate') }],
  ['candidate download by name', { ...sources, workflow: mutateStep(sources.workflow, 'Download exact readiness candidate by artifact ID', 'artifact-ids: ${{ needs.readiness.outputs.transport_artifact_id }}', 'name: ${{ env.RELEASE_ARTIFACT_NAME }}') }],
  ['deploy rerun attempt rebound', { ...sources, workflow: mutateStep(sources.workflow, 'Verify downloaded candidate identity', 'EXPECTED_RUN_ATTEMPT: ${{ needs.readiness.outputs.producer_attempt }}', 'EXPECTED_RUN_ATTEMPT: ${{ github.run_attempt }}') }],
  ['transport accepts malformed size', { ...sources, workflow: sources.workflow.replace('(.size_in_bytes | type == "number" and . > 0 and floor == .)', '.size_in_bytes > 0') }],
  ['producer attempt output rebound', { ...sources, workflow: sources.workflow.replace('producer_attempt: ${{ steps.provenance.outputs.producer_attempt }}', 'producer_attempt: ${{ github.run_attempt }}') }],
  ['transport digest waiver', { ...sources, workflow: sources.workflow.replace('digest-mismatch: error', 'digest-mismatch: warn') }],
  ['transport producer name lost', { ...sources, workflow: sources.workflow.replace('pages-release-candidate-$GITHUB_RUN_ID-$PRODUCER_ATTEMPT', 'pages-release-candidate-latest') }],
  ['live producer rebound to deployment', { ...sources, live: sources.live.replace('expectedRunAttempt: producerAttempt', 'expectedRunAttempt: runAttempt') }],
  ['TTS producer rebound to deployment', { ...sources, tts: sources.tts.replace('expectedRunAttempt: PRODUCER_RUN_ATTEMPT', 'expectedRunAttempt: WORKFLOW_RUN_ATTEMPT') }],
  ['Pages artifact no attempt', { ...sources, workflow: sources.workflow.replace('PAGES_ARTIFACT_NAME: github-pages-${{ github.run_id }}-${{ github.run_attempt }}', 'PAGES_ARTIFACT_NAME: github-pages') }],
  ['Pages deploy detached', { ...sources, workflow: mutateStep(sources.workflow, 'Deploy exact candidate to GitHub Pages', 'artifact_name: ${{ env.PAGES_ARTIFACT_NAME }}', 'artifact_name: github-pages') }],
  ['Cloudflare dependency reintroduced', { ...sources, workflow: sources.workflow.replace('      - name: Verify generic live release contract', "      - name: Purge Cloudflare release cache\n        env:\n          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}\n        run: node release-tools/cloudflare-release-purge.mjs\n\n      - name: Verify generic live release contract") }],
  ['live moved before deploy', { ...sources, workflow: sources.workflow.replace('Deploy exact candidate to GitHub Pages', '__DEPLOY__').replace('Verify generic live release contract', 'Deploy exact candidate to GitHub Pages').replace('__DEPLOY__', 'Verify generic live release contract') }],
  ['live evidence attempt flattened', { ...sources, workflow: mutateStep(sources.workflow, 'Upload generic live release evidence', 'name: release-live-deployment-${{ github.run_id }}-${{ github.run_attempt }}', 'name: release-live-deployment-${{ github.run_id }}') }],
  ['TTS live boundary removed', { ...sources, workflow: mutateStep(sources.workflow, 'Verify live TTS capability extension', " && steps.live_release.outcome == 'success'", '') }],
  ['TTS evidence attempt flattened', { ...sources, workflow: mutateStep(sources.workflow, 'Upload live TTS capability evidence', 'name: tts-live-deployment-${{ github.run_id }}-${{ github.run_attempt }}', 'name: tts-live-deployment-${{ github.run_id }}') }],
  ['genealogy evidence detached', { ...sources, workflow: mutateStep(sources.workflow, 'Upload genealogy release evidence', "steps.genealogy-scope.outputs.run == 'true'", "steps.genealogy-scope.outputs.run == 'false'") }],
  ['genealogy full matrix evidence removed', { ...sources, workflow: mutateStep(sources.workflow, 'Upload genealogy release evidence', 'reports/genealogy-browser-contract-full/', 'reports/genealogy-browser-contract-missing/') }],
  ['release/control aliased', { ...sources, workflow: sources.workflow.replace('EXPECTED_CONTROL_PLANE_SHA: ${{ needs.readiness.outputs.control_plane_sha }}', 'EXPECTED_CONTROL_PLANE_SHA: ${{ needs.readiness.outputs.release_sha }}') }],
  ['mutable deploy action', { ...sources, workflow: sources.workflow.replace(PINS.deployPages, 'actions/deploy-pages@v5') }],
  ['candidate addressed by control plane', { ...sources, library: sources.library.replace('`${releaseSha}:${runIdentity}`', '`${controlPlaneSha}:${runIdentity}`') }],
  ['writer output aliased', { ...sources, writer: sources.writer.replace('control_plane_sha=${report.controlPlaneSha}', 'control_plane_sha=${report.releaseSha}') }],
  ['verifier ignores control', { ...sources, verifier: sources.verifier.replace(/\n\s*expectedControlPlaneSha,\n/, '\n') }],
  ['live Home bytes unchecked', { ...sources, live: sources.live.replace("assert.equal(homeResponse.buffer.length, localHomeBuffer.length, 'home-index: live byte count mismatch');", '') }],
  ['live Home digest unchecked', { ...sources, live: sources.live.replace("assert.equal(homeDigest, localHomeDigest, 'home-index: live SHA-256 mismatch');", '') }],
  ['legacy TTS live witness omitted', { ...sources, tts: sources.tts.replace('await verifyLegacyTtsLiveBytes({ dist: DIST, fetchBuffer, attempt })', '{}') }],
  ['legacy TTS live evidence omitted', { ...sources, tts: sources.tts.replace('    legacyLiveEvidence,', '') }],
  ['TTS control ignored', { ...sources, tts: sources.tts.replace('expectedControlPlaneSha: CONTROL_PLANE_SHA,', '') }],
  ['diagnostics rebuilds', { ...sources, diagnostics: `${sources.diagnostics}\n# npm ci\n# npm run strangler:build:production-like\n` }],
];
for (const [name, fixture] of mutations) assert.ok(validate(fixture).length > 0, `${name}: mutation must be rejected`);
console.log(`Release pipeline contract v3: PASS (${mutations.length} adversarial build-once/two-SHA/recovery/direct-Pages mutations rejected).`);
