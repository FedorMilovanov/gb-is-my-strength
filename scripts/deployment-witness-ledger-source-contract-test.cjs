'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
const PINS = Object.freeze({
  githubScript: 'actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3 # v9.0.0',
  checkout: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
  download: 'actions/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c # v8.0.1',
});
const LOCK = 'group: deployment-witness-${{ needs.resolve.outputs.run_id }}';

const countLiteral = (source, literal) => source.split(literal).length - 1;
function canonicalRunId(value) {
  const requested = String(value || '').trim();
  assert.match(requested, /^\d+$/);
  const number = Number(requested);
  assert.ok(Number.isSafeInteger(number) && number > 0);
  return String(number);
}
const writerLock = (value) => `deployment-witness-${canonicalRunId(value)}`;
function jobSection(workflow, name, nextName = null) {
  const marker = `\n  ${name}:\n`;
  const start = workflow.indexOf(marker);
  if (start < 0) return '';
  const offset = start + marker.length;
  if (!nextName) return workflow.slice(offset);
  const end = workflow.indexOf(`\n  ${nextName}:\n`, offset);
  return end < 0 ? workflow.slice(offset) : workflow.slice(offset, end);
}
function downgradeNamedArtifact(source, artifactName) {
  const pattern = new RegExp(`(name:\\s*${artifactName}[\\s\\S]{0,260}?if-no-files-found:\\s*)error`);
  return source.replace(pattern, '$1warn');
}

function validate({ deploy, ledger, workflow, recorder }) {
  const problems = [];
  const releaseReadiness = jobSection(deploy, 'readiness', 'deploy');
  const releaseDeploy = jobSection(deploy, 'deploy');
  const resolver = jobSection(ledger, 'resolve', 'record');
  const writer = jobSection(ledger, 'record');
  const checks = [
    ['release top-level read only', deploy, /^permissions:\s*\n\s*contents:\s*read\s*$/m],
    ['release candidate job read only', releaseReadiness, /permissions:\s*\n\s*contents:\s*read/],
    ['release promotion permissions exact', releaseDeploy, /permissions:\s*\n\s*actions:\s*read\s*\n\s*contents:\s*read\s*\n\s*pages:\s*write\s*\n\s*id-token:\s*write/],
    ['generic live artifact fail closed', releaseDeploy, /release-live-deployment-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}[\s\S]{0,260}if-no-files-found:\s*error/],
    ['TTS live artifact fail closed', releaseDeploy, /tts-live-deployment-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}[\s\S]{0,260}if-no-files-found:\s*error/],
    ['generic live precedes TTS', releaseDeploy, /Verify generic live release contract[\s\S]*Verify live TTS capability extension/],
    ['readiness exposes two SHAs', releaseReadiness, /release_sha:\s*\$\{\{ steps\.provenance\.outputs\.release_sha \}\}[\s\S]*control_plane_sha:\s*\$\{\{ steps\.provenance\.outputs\.control_plane_sha \}\}/],
    ['deploy consumes both SHAs', releaseDeploy, /EXPECTED_RELEASE_SHA:\s*\$\{\{ needs\.readiness\.outputs\.release_sha \}\}[\s\S]*EXPECTED_CONTROL_PLANE_SHA:\s*\$\{\{ needs\.readiness\.outputs\.control_plane_sha \}\}/],

    ['ledger automatic entry exact', ledger, /workflow_run:[\s\S]{0,160}workflows:\s*\["Deploy to GitHub Pages"\][\s\S]{0,100}types:\s*\[completed\]/],
    ['ledger manual replay exact', ledger, /workflow_dispatch:[\s\S]{0,180}deploy_run_id:[\s\S]{0,120}required:\s*true/],
    ['ledger top-level read only', ledger, /^permissions:\s*\n\s*contents:\s*read\s*$/m],
    ['resolver read only', resolver, /permissions:\s*\n\s*actions:\s*read\s*\n\s*contents:\s*read/],
    ['resolver exports canonical control identity', resolver, /outputs:[\s\S]*run_id:\s*\$\{\{ steps\.resolve\.outputs\.run_id \}\}[\s\S]*control_plane_sha:\s*\$\{\{ steps\.resolve\.outputs\.control_plane_sha \}\}[\s\S]*recorder_ref:\s*\$\{\{ steps\.resolve\.outputs\.recorder_ref \}\}/],
    ['automatic resolver gates exact run', resolver, /workflow_run\.conclusion == 'success'[\s\S]*workflow_run\.head_branch == 'main'[\s\S]*workflow_run\.head_repository\.full_name == github\.repository/],
    ['manual resolver main only', resolver, /github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'/],
    ['resolver canonicalizes decimal ID', resolver, /deploy_run_id \|\| ''\)\.trim\(\)[\s\S]*assert\.match\(requested, \/\^\\d\+\$\/[\s\S]*Number\.isSafeInteger\(requestedNumber\) && requestedNumber > 0/],
    ['resolver fetches exact run', resolver, /github\.rest\.actions\.getWorkflowRun[\s\S]{0,180}run_id:\s*requestedNumber/],
    ['resolver asserts workflow identity', resolver, /assert\.equal\(workflowRun\.name, 'Deploy to GitHub Pages'/],
    ['resolver asserts success', resolver, /assert\.equal\(workflowRun\.conclusion, 'success'/],
    ['resolver asserts repository', resolver, /requested deploy run belongs to a foreign repository/],
    ['resolver asserts full control SHA', resolver, /requested deploy run lacks an exact control-plane SHA/],
    ['resolver emits API control SHA', resolver, /core\.setOutput\('control_plane_sha', workflowRun\.head_sha\);/],
    ['manual uses trusted current recorder', resolver, /context\.eventName === 'workflow_dispatch' \? context\.sha : workflowRun\.head_sha/],

    ['writer depends on resolver', writer, /needs:\s*resolve/],
    ['writer permissions exact', writer, /permissions:\s*\n\s*actions:\s*read\s*\n\s*contents:\s*read\s*\n\s*issues:\s*write\s*\n\s*pull-requests:\s*write/],
    ['writer canonical lock', writer, /concurrency:\s*\n\s*group:\s*deployment-witness-\$\{\{ needs\.resolve\.outputs\.run_id \}\}[\s\S]{0,100}cancel-in-progress:\s*false/],
    ['writer trusted checkout', writer, /ref:\s*\$\{\{ needs\.resolve\.outputs\.recorder_ref \}\}[\s\S]{0,80}persist-credentials:\s*false/],
    ['writer downloads generic evidence', writer, /artifact-ids:\s*\$\{\{ needs\.resolve\.outputs\.generic_artifact_id \}\}[\s\S]{0,180}deployment-witness\/release/],
    ['writer downloads TTS evidence', writer, /artifact-ids:\s*\$\{\{ needs\.resolve\.outputs\.tts_artifact_id \}\}[\s\S]{0,180}deployment-witness\/tts/],
    ['writer pins exact run twice', writer, /run-id:\s*\$\{\{ needs\.resolve\.outputs\.run_id \}\}[\s\S]*run-id:\s*\$\{\{ needs\.resolve\.outputs\.run_id \}\}/],
    ['writer revalidates deploy attempt', writer, /TARGET_DEPLOY_RUN_ATTEMPT[\s\S]*writer target deploy attempt changed/],
    ['recorder pins resolved generic artifact', recorder, /resolved generic artifact ID changed/],
    ['recorder pins resolved TTS artifact', recorder, /resolved TTS artifact ID changed/],
    ['writer revalidates control-plane SHA', writer, /EXPECTED_DEPLOY_CONTROL_PLANE_SHA[\s\S]*writer target deploy control-plane SHA mismatch/],
    ['writer invokes trusted recorder', writer, /require\('\.\/scripts\/record-deployment-witness\.cjs'\)/],

    ['recorder lists exact-run artifacts', recorder, /actions\.listWorkflowRunArtifacts/],
    ['recorder requires candidate artifact', recorder, /pages-release-candidate-\$\{runId\}-\$\{producerAttempt\}/],
    ['recorder requires generic artifact', recorder, /release-live-deployment-\$\{runId\}-\$\{runAttempt\}/],
    ['recorder requires TTS artifact', recorder, /tts-live-deployment-\$\{runId\}-\$\{runAttempt\}/],
    ['recorder validates expiry and digest', recorder, /artifact\.expired, false[\s\S]*artifact digest is missing or invalid/],
    ['recorder validates artifact control SHA', recorder, /artifact\.workflow_run\.head_sha[\s\S]*artifact control-plane SHA mismatch/],
    ['recorder derives exact release identity', recorder, /const releaseSha = normalize\(generic\.releaseSha\)\.toLowerCase\(\)[\s\S]*assert\.match\(releaseSha, FULL_SHA_RE, 'generic release witness release SHA is missing or invalid'\)/],
    ['recorder validates generic PASS and control identity', recorder, /assert\.equal\(generic\.result, 'PASS'[\s\S]*assert\.equal\(generic\.controlPlaneSha, controlPlaneSha, 'generic release witness control-plane SHA mismatch'\)[\s\S]*assert\.equal\(generic\.workflowRunId, runId/],
    ['recorder binds generic release evidence', recorder, /assert\.equal\(genericEvidence\.releaseSha, releaseSha, 'generic release evidence release SHA mismatch'\)[\s\S]*assert\.equal\(genericEvidence\.controlPlaneSha, controlPlaneSha, 'generic release evidence control-plane SHA mismatch'\)/],
    ['recorder binds candidate transport', recorder, /transport artifact ID mismatch[\s\S]*transport artifact digest mismatch/],
    ['recorder binds generic tree digest', recorder, /generic release candidate digest is missing or invalid[\s\S]*generic release evidence candidate digest mismatch/],
    ['recorder binds TTS to both identities', recorder, /TTS witness release SHA mismatch[\s\S]*TTS witness control-plane SHA mismatch[\s\S]*TTS witness candidate digest mismatch/],
    ['recorder requires modern legacy bytes', recorder, /if \(generic\.producer\) assertLegacyTtsEvidence\(ttsEvidence\.legacyLiveEvidence\)/],
    ['recorder preserves legacy byte evidence', recorder, /legacyLiveEvidence: verified\.ttsEvidence\.legacyLiveEvidence/],
    ['recorder generic envelope exact', recorder, /schemaVersion:\s*3[\s\S]*releaseSha,[\s\S]*controlPlaneSha,[\s\S]*releaseCandidate:[\s\S]*liveWitnessArtifact:[\s\S]*extensions:[\s\S]*tts:/],
    ['recorder marker binds both SHAs and all artifacts', recorder, /deployment-release-witness:\$\{releaseSha\}:\$\{controlPlaneSha\}:\$\{runId\}:\$\{runAttempt\}:\$\{candidateArtifact\.id\}:\$\{genericArtifact\.id\}:\$\{ttsArtifact\.id\}/],
    ['recorder supports generic target', recorder, /deployment-witness-target:release:\$\{releaseSha\}/],
    ['recorder supports legacy TTS target', recorder, /deployment-witness-target:tts:\$\{releaseSha\}/],
    ['recorder exact merge SHA association remains fail closed', recorder, /exactMergedPullsForCommit[\s\S]*normalize\(pull\.merge_commit_sha\)\.toLowerCase\(\) === sha/],
    ['recorder cumulative attribution is push only', recorder, /normalize\(workflowRun\.event\) !== 'push'[\s\S]*releaseSha !== controlPlaneSha[\s\S]*normalize\(previous\.event\) !== 'push'/],
    ['recorder finds previous successful deploy', recorder, /actions\.listWorkflowRuns[\s\S]*run_number[\s\S]*Deploy to GitHub Pages/],
    ['recorder compares bounded deploy interval', recorder, /repos\.compareCommits[\s\S]*base: previousSha[\s\S]*head: releaseSha/],
    ['recorder annotates ancestor inclusion explicitly', recorder, /Included PR merge SHA:[\s\S]*Published interval:[\s\S]*successfully published push interval/],
    ['recorder truthful release wording', recorder, /Release candidate witness accepted[\s\S]*same candidate bytes/],

    ['source workflow owns recorder', workflow, /scripts\/record-deployment-witness\.cjs/],
    ['source workflow owns recorder test', workflow, /scripts\/record-deployment-witness-contract-test\.cjs/],
    ['source workflow owns ledger test', workflow, /scripts\/deployment-witness-ledger-source-contract-test\.cjs/],
    ['source workflow owns ledger YAML', workflow, /\.github\/workflows\/deployment-witness-ledger\.yml/],
    ['source workflow executes recorder test', workflow, /node scripts\/record-deployment-witness-contract-test\.cjs/],
    ['source workflow executes ledger test', workflow, /node scripts\/deployment-witness-ledger-source-contract-test\.cjs/],
    ['source workflow lints ledger YAML', workflow, /run-actionlint\.mjs -no-color \.github\/workflows\/deployment-witness-ledger\.yml/],
  ];
  for (const [label, source, pattern] of checks) if (!pattern.test(source)) problems.push(label);

  if (countLiteral(ledger, LOCK) !== 1) problems.push(`ledger lock count drift (${countLiteral(ledger, LOCK)}/1)`);
  if (countLiteral(ledger, PINS.githubScript) !== 2) problems.push('github-script pin/count drift');
  if (countLiteral(ledger, PINS.checkout) !== 1) problems.push('checkout pin/count drift');
  if (countLiteral(ledger, PINS.download) !== 2) problems.push('download-artifact pin/count drift');
  if (/uses:\s*actions\/(?:github-script|checkout|download-artifact)@v\d+/i.test(ledger)) problems.push('mutable privileged ledger action');
  if (/(?:issues|pull-requests):\s*write/.test(resolver)) problems.push('resolver owns repository write');
  if (/^  (?:issues|pull-requests):\s*write/m.test(ledger)) problems.push('top-level ledger owns repository write');
  if (/^  (?:issues|pull-requests):\s*(?:read|write)/m.test(deploy)) problems.push('release workflow owns repository projection permission');
  if (/actions\/checkout@|\bnpm ci\b|strangler:build/.test(releaseDeploy)) problems.push('privileged Pages job rebuilds or checks out source');
  return problems;
}

const sources = {
  deploy: read('.github/workflows/deploy.yml'),
  ledger: read('.github/workflows/deployment-witness-ledger.yml'),
  workflow: read('.github/workflows/tts-download-consent.yml'),
  recorder: read('scripts/record-deployment-witness.cjs'),
};
assert.deepEqual(validate(sources), []);
assert.equal(writerLock('30169443420'), writerLock(' 30169443420 '));
assert.equal(writerLock('30169443420'), writerLock('030169443420'));
assert.notEqual(writerLock('30169443420'), writerLock('30169443421'));
for (const invalid of ['', '0', '-1', '1e3', String(Number.MAX_SAFE_INTEGER + 1)]) assert.throws(() => writerLock(invalid));

const mutations = [
  ['release gains issue write', { ...sources, deploy: sources.deploy.replace('  contents: read\n', '  contents: read\n  issues: write\n') }],
  ['release deploy rebuilds', { ...sources, deploy: sources.deploy.replace('name: Download exact readiness candidate by artifact ID', 'run: npm run strangler:build:production-like\n\n      - name: Download exact readiness candidate by artifact ID') }],
  ['release/control output aliased', { ...sources, deploy: sources.deploy.replace('control_plane_sha: ${{ steps.provenance.outputs.control_plane_sha }}', 'control_plane_sha: ${{ steps.provenance.outputs.release_sha }}') }],
  ['generic evidence downgraded', { ...sources, deploy: downgradeNamedArtifact(sources.deploy, 'release-live-deployment-\\$\\{\\{ github\\.run_id \\}\\}-\\$\\{\\{ github\\.run_attempt \\}\\}') }],
  ['generic and TTS order reversed', { ...sources, deploy: sources.deploy.replace('Verify generic live release contract', '__GENERIC__').replace('Verify live TTS capability extension', 'Verify generic live release contract').replace('__GENERIC__', 'Verify live TTS capability extension') }],
  ['manual replay removed', { ...sources, ledger: sources.ledger.replace(/\n  workflow_dispatch:[\s\S]*?\n\npermissions:/, '\n\npermissions:') }],
  ['resolver success assertion bypassed', { ...sources, ledger: sources.ledger.replace("assert.equal(workflowRun.conclusion, 'success', 'requested deploy run did not succeed');", "assert.equal('success', 'success');") }],
  ['resolver control output aliased', { ...sources, ledger: sources.ledger.replace("core.setOutput('control_plane_sha', workflowRun.head_sha);", "core.setOutput('control_plane_sha', context.sha);") }],
  ['canonical lock removed', { ...sources, ledger: sources.ledger.replace(/\n    concurrency:[\s\S]*?\n\n    steps:/, '\n\n    steps:') }],
  ['canonical lock detached', { ...sources, ledger: sources.ledger.replace('needs.resolve.outputs.run_id', 'github.run_id') }],
  ['writer attempt revalidation removed', { ...sources, ledger: sources.ledger.replace('writer target deploy attempt changed', 'unrelated message') }],
  ['writer generic artifact pin removed', { ...sources, recorder: sources.recorder.replace('resolved generic artifact ID changed', 'unrelated message') }],
  ['writer TTS artifact pin removed', { ...sources, recorder: sources.recorder.replace('resolved TTS artifact ID changed', 'unrelated message') }],
  ['writer cancellation enabled', { ...sources, ledger: sources.ledger.replace('cancel-in-progress: false', 'cancel-in-progress: true') }],
  ['writer loses PR write', { ...sources, ledger: sources.ledger.replace('pull-requests: write', 'pull-requests: read') }],
  ['generic download removed', { ...sources, ledger: sources.ledger.replace(/\n      - name: Download exact-run generic release evidence[\s\S]*?github-token: \$\{\{ github\.token \}\}\n/, '\n') }],
  ['TTS artifact name flattened', { ...sources, ledger: sources.ledger.replace('artifact-ids: ${{ needs.resolve.outputs.tts_artifact_id }}', 'name: tts-live-deployment-latest') }],
  ['download run unpinned', { ...sources, ledger: sources.ledger.replace('run-id: ${{ needs.resolve.outputs.run_id }}', 'run-id: ${{ github.run_id }}') }],
  ['github-script mutable', { ...sources, ledger: sources.ledger.replaceAll(PINS.githubScript, 'actions/github-script@v7') }],
  ['checkout mutable', { ...sources, ledger: sources.ledger.replace(PINS.checkout, 'actions/checkout@v4') }],
  ['candidate artifact flattened', { ...sources, recorder: sources.recorder.replace('pages-release-candidate-${runId}-${producerAttempt}', 'pages-release-candidate-latest') }],
  ['generic PASS bypassed', { ...sources, recorder: sources.recorder.replace("assert.equal(generic.result, 'PASS'", "assert.equal('PASS', 'PASS'") }],
  ['candidate transport ID unchecked', { ...sources, recorder: sources.recorder.replace('generic witness transport artifact ID mismatch', 'transport unchecked') }],
  ['generic digest unchecked', { ...sources, recorder: sources.recorder.replace('generic release evidence candidate digest mismatch', 'candidate unchecked') }],
  ['release/control mix accepted', { ...sources, recorder: sources.recorder.replace('generic release witness control-plane SHA mismatch', 'generic identity unchecked') }],
  ['TTS candidate unchecked', { ...sources, recorder: sources.recorder.replace('TTS witness candidate digest mismatch', 'TTS candidate unchecked') }],
  ['modern legacy witness bypassed', { ...sources, recorder: sources.recorder.replace('if (generic.producer) assertLegacyTtsEvidence(ttsEvidence.legacyLiveEvidence)', 'void 0') }],
  ['legacy witness lost from envelope', { ...sources, recorder: sources.recorder.replace('legacyLiveEvidence: verified.ttsEvidence.legacyLiveEvidence', 'legacyLiveEvidence: null') }],
  ['envelope downgraded', { ...sources, recorder: sources.recorder.replace("schemaVersion: 3", "schemaVersion: 2") }],
  ['comment marker shortened', { ...sources, recorder: sources.recorder.replace('deployment-release-witness:${releaseSha}:${controlPlaneSha}:${runId}:${runAttempt}:${candidateArtifact.id}:${genericArtifact.id}:${ttsArtifact.id}', 'deployment-release-witness:${releaseSha.slice(0, 7)}') }],
  ['push interval previous-run guard removed', { ...sources, recorder: sources.recorder.replace("normalize(previous.event) !== 'push'", 'false') }],
  ['push interval compare removed', { ...sources, recorder: sources.recorder.replace('github.rest.repos.compareCommits', 'github.rest.repos.getCommit') }],
  ['recorder test skipped', { ...sources, workflow: sources.workflow.replace('node scripts/record-deployment-witness-contract-test.cjs', 'echo recorder skipped') }],
  ['ledger lint skipped', { ...sources, workflow: sources.workflow.replace('node scripts/run-actionlint.mjs -no-color .github/workflows/deployment-witness-ledger.yml', 'echo ledger lint skipped') }],
];
for (const [name, mutated] of mutations) assert.ok(validate(mutated).length > 0, `${name}: mutation must be rejected`);
console.log(`Deployment release ledger source contract: PASS (${mutations.length} named mutations rejected with independent release/control identity).`);