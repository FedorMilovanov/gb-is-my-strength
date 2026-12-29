#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const runDiagnostics = require('./ci-failure-lifecycle.cjs');

function makeRun(overrides = {}) {
  const id = overrides.id ?? 100;
  return {
    id,
    run_attempt: overrides.run_attempt ?? 1,
    name: overrides.name ?? 'Shared Files Guard',
    conclusion: overrides.conclusion ?? 'failure',
    html_url: overrides.html_url ?? `https://github.com/example/repo/actions/runs/${id}`,
    head_sha: overrides.head_sha ?? String(id).padStart(40, 'a').slice(-40),
    head_branch: overrides.head_branch ?? 'agent/example',
    event: overrides.event ?? 'pull_request',
    head_repository: overrides.head_repository ?? { full_name: 'example/repo' },
  };
}

function createHarness() {
  const state = {
    jobsByRun: new Map(),
    jobsParameters: [],
    artifactsByRun: new Map(),
    infos: [],
    warnings: [],
    jobsCalls: 0,
    artifactCalls: 0,
    issueWrites: 0,
  };

  const forbiddenWrite = async () => {
    state.issueWrites += 1;
    throw new Error('Issue/comment writes are forbidden by the silent diagnostics contract');
  };

  const github = {
    paginate: async (method, parameters) => {
      const response = await method(parameters);
      return response.data;
    },
    rest: {
      actions: {
        listJobsForWorkflowRunAttempt: async ({ run_id, attempt_number }) => {
          state.jobsCalls += 1;
          state.jobsParameters.push({ run_id, attempt_number });
          return { data: state.jobsByRun.get(run_id) || [] };
        },
        listWorkflowRunArtifacts: async ({ run_id }) => {
          state.artifactCalls += 1;
          return { data: state.artifactsByRun.get(run_id) || [] };
        },
      },
      issues: {
        create: forbiddenWrite,
        update: forbiddenWrite,
        createComment: forbiddenWrite,
      },
    },
  };

  const context = { repo: { owner: 'example', repo: 'repo' } };
  const core = {
    info: (message) => state.infos.push(String(message)),
    warning: (message) => state.warnings.push(String(message)),
  };

  return { state, github, context, core };
}

function failedJob(stepName, run = makeRun({ id: 100 }), overrides = {}) {
  return [{
    id: 9001,
    run_id: run.id,
    run_attempt: run.run_attempt,
    head_sha: run.head_sha,
    name: 'deterministic-job',
    conclusion: 'failure',
    html_url: `https://github.com/example/repo/actions/runs/${run.id}/job/9001`,
    steps: [
      { number: 1, name: 'checkout', conclusion: 'success' },
      { number: 2, name: stepName, conclusion: 'failure' },
    ],
    ...overrides,
  }];
}

(async () => {
  // Failure records exact job/step evidence without repository writes.
  const harness = createHarness();
  const { state, github, context, core } = harness;
  state.jobsByRun.set(100, failedJob('Actual failing step from Jobs API'));
  state.artifactsByRun.set(100, [{
    id: 77,
    name: 'real-diagnostics',
    size_in_bytes: 2048,
    created_at: '2026-08-19T20:00:00Z',
    expired: false,
  }]);

  const recorded = await runDiagnostics({ github, context, core, workflowRun: makeRun({ id: 100 }) });
  assert.equal(recorded.action, 'recorded-read-only');
  assert.equal(state.jobsCalls, 1);
  assert.equal(state.artifactCalls, 1);
  assert.equal(state.issueWrites, 0);
  assert.ok(state.warnings.some((line) => /Actual failing step from Jobs API/.test(line)));
  assert.ok(state.infos.some((line) => /real-diagnostics/.test(line)));

  // Non-failure runs are ignored and do not even query evidence APIs.
  const callsBeforeSuccess = state.jobsCalls + state.artifactCalls;
  const success = await runDiagnostics({
    github,
    context,
    core,
    workflowRun: makeRun({ id: 101, conclusion: 'success' }),
  });
  assert.equal(success.action, 'ignored-non-failure');
  assert.equal(state.jobsCalls + state.artifactCalls, callsBeforeSuccess);
  assert.equal(state.issueWrites, 0);

  // External repository heads are ignored before evidence collection.
  const callsBeforeExternal = state.jobsCalls + state.artifactCalls;
  const external = await runDiagnostics({
    github,
    context,
    core,
    workflowRun: makeRun({ id: 102, head_repository: { full_name: 'fork/repo' } }),
  });
  assert.equal(external.action, 'ignored-external-repository');
  assert.equal(state.jobsCalls + state.artifactCalls, callsBeforeExternal);
  assert.equal(state.issueWrites, 0);

  // Evidence API failure is non-fatal and remains read-only.
  const degraded = createHarness();
  degraded.github.rest.actions.listJobsForWorkflowRunAttempt = async () => {
    degraded.state.jobsCalls += 1;
    throw new Error('jobs unavailable');
  };
  degraded.github.rest.actions.listWorkflowRunArtifacts = async () => {
    degraded.state.artifactCalls += 1;
    throw new Error('artifacts unavailable');
  };
  const degradedResult = await runDiagnostics({
    github: degraded.github,
    context: degraded.context,
    core: degraded.core,
    workflowRun: makeRun({ id: 103 }),
  });
  assert.equal(degradedResult.action, 'recorded-read-only');
  assert.equal(degraded.state.issueWrites, 0);
  assert.ok(degraded.state.warnings.some((line) => /Jobs API: jobs unavailable/.test(line)));
  assert.ok(degraded.state.warnings.some((line) => /Artifacts API: artifacts unavailable/.test(line)));

  // Attempt identity, degraded evidence and artifact provenance are semantic contracts.
  assert.deepEqual(state.jobsParameters, [{ run_id: 100, attempt_number: 1 }]);
  assert.equal(recorded.evidence.artifacts[0].attemptProvenance, 'unverified');
  assert.ok(degraded.state.warnings.some((line) => /root cause remains unknown/.test(line)));

  const exact = createHarness();
  const rerun = makeRun({ id: 104, run_attempt: 2 });
  exact.state.jobsByRun.set(104, [
    failedJob('correct', rerun)[0],
    failedJob('wrong attempt', rerun, { run_attempt: 1 })[0],
    failedJob('wrong run', rerun, { run_id: 999 })[0],
    failedJob('wrong SHA', rerun, { head_sha: 'b'.repeat(40) })[0],
    failedJob('invalid ID', rerun, { id: 0 })[0],
  ]);
  exact.state.artifactsByRun.set(104, [
    { id: 1, name: 'previous attempt', expired: false },
    { id: 2, name: 'expired', expired: true },
    { id: 3, name: 'wrong run', workflow_run: { id: 999 } },
    { id: 4, name: 'wrong SHA', workflow_run: { head_sha: 'b'.repeat(40) } },
  ]);
  const rerunResult = await runDiagnostics({ ...exact, workflowRun: rerun });
  assert.deepEqual(exact.state.jobsParameters, [{ run_id: 104, attempt_number: 2 }]);
  assert.equal(rerunResult.evidence.failedJobs.length, 1);
  assert.equal(rerunResult.evidence.failedJobs[0].failedSteps[0].name, 'correct');
  assert.deepEqual(rerunResult.evidence.artifacts.map((item) => item.id), [1]);
  assert.equal(rerunResult.evidence.artifacts[0].attemptProvenance, 'unverified');
  assert.equal(rerunResult.evidence.errors.length, 6);
  assert.equal(exact.state.issueWrites, 0);

  // Every exact job identity field is mandatory. A missing field must never
  // be silently promoted to evidence for the triggering SHA/attempt.
  for (const field of ['run_id', 'run_attempt', 'head_sha']) {
    const missing = createHarness();
    const missingRun = makeRun({ id: 105 });
    const job = failedJob('missing identity', missingRun)[0];
    delete job[field];
    missing.state.jobsByRun.set(105, [job]);
    const result = await runDiagnostics({ ...missing, workflowRun: missingRun });
    assert.equal(result.evidence.failedJobs.length, 0, `${field} missing must fail closed`);
    assert.ok(result.evidence.errors.some((line) => /exact job identity/.test(line)), `${field} diagnostic`);
  }

  // A failed step cannot be relabelled as a successful job without an error.
  const contradictory = createHarness();
  const contradictoryRun = makeRun({ id: 106 });
  contradictory.state.jobsByRun.set(106, failedJob('contradictory', contradictoryRun, { conclusion: 'success' }));
  const contradictionResult = await runDiagnostics({ ...contradictory, workflowRun: contradictoryRun });
  assert.equal(contradictionResult.evidence.failedJobs.length, 0);
  assert.ok(contradictionResult.evidence.errors.some((line) => /contradicts failed step evidence/.test(line)));
  assert.ok(contradictory.state.warnings.some((line) => /root cause remains unknown/.test(line)));

  // A transient API error is not sticky: a later exact response recovers.
  const recovery = createHarness();
  const recoveryRun = makeRun({ id: 107 });
  recovery.github.rest.actions.listJobsForWorkflowRunAttempt = async () => {
    throw new Error('transient jobs outage');
  };
  const failedRecovery = await runDiagnostics({ ...recovery, workflowRun: recoveryRun });
  assert.equal(failedRecovery.evidence.failedJobs.length, 0);
  recovery.github.rest.actions.listJobsForWorkflowRunAttempt = async () => ({
    data: failedJob('recovered', recoveryRun),
  });
  const recovered = await runDiagnostics({ ...recovery, workflowRun: recoveryRun });
  assert.equal(recovered.evidence.failedJobs.length, 1);
  assert.equal(recovered.evidence.failedJobs[0].failedSteps[0].name, 'recovered');

  const invalid = createHarness();
  for (const change of [
    { id: 0 }, { run_attempt: undefined }, { run_attempt: 0 },
    { run_attempt: '2' }, { head_sha: 'abc' }, { head_repository: null },
  ]) {
    const result = await runDiagnostics({ ...invalid, workflowRun: { ...rerun, ...change } });
    assert.equal(result.action, 'invalid-run-identity');
  }
  assert.equal(invalid.state.jobsCalls + invalid.state.artifactCalls, 0);

  const wrapped = createHarness();
  delete wrapped.github.paginate;
  wrapped.github.rest.actions.listJobsForWorkflowRunAttempt = async () => ({
    data: { total_count: 1, jobs: failedJob('wrapped', rerun) },
  });
  wrapped.github.rest.actions.listWorkflowRunArtifacts = async () => ({
    data: { total_count: 2, artifacts: [{ id: 1, name: 'incomplete' }] },
  });
  const partial = await runDiagnostics({ ...wrapped, workflowRun: rerun });
  assert.equal(partial.evidence.failedJobs.length, 1);
  assert.equal(partial.evidence.artifacts.length, 0);
  assert.ok(partial.evidence.errors.some((line) => /Incomplete unpaginated evidence/.test(line)));

  // Issue API is a forbidden regression: the harness would throw if touched.
  assert.equal(state.issueWrites + degraded.state.issueWrites, 0);

  console.log('✅ Silent CI diagnostics contract passed: exact failure evidence, zero issue/comment writes');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
