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
    paginate: async (method, parameters, map) => {
      const response = await method(parameters);
      return map ? map(response) : response.data;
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
  exact.state.jobsByRun.set(104, [failedJob('correct', rerun, { id: 9001 })[0]]);
  exact.state.artifactsByRun.set(104, [
    { id: 1, name: 'run-level artifact', expired: false },
    { id: 2, name: 'expired', expired: true },
  ]);
  const rerunResult = await runDiagnostics({ ...exact, workflowRun: rerun });
  assert.deepEqual(exact.state.jobsParameters, [{ run_id: 104, attempt_number: 2 }]);
  assert.equal(rerunResult.evidence.failedJobs.length, 1);
  assert.equal(rerunResult.evidence.failedJobs[0].failedSteps[0].name, 'correct');
  assert.deepEqual(rerunResult.evidence.artifacts.map((item) => item.id), [1]);
  assert.equal(rerunResult.evidence.artifacts[0].attemptProvenance, 'unverified');
  assert.deepEqual(rerunResult.evidence.errors, []);
  assert.equal(exact.state.issueWrites, 0);

  // One malformed job invalidates the whole attempt-scoped response. A valid
  // sibling must not be promoted as though the response were complete.
  const mixedIdentity = createHarness();
  const mixedIdentityRun = makeRun({ id: 115 });
  mixedIdentity.state.jobsByRun.set(115, [
    failedJob('valid sibling', mixedIdentityRun, { id: 9301 })[0],
    failedJob('wrong attempt', mixedIdentityRun, { id: 9302, run_attempt: 1 })[0],
    failedJob('wrong run', mixedIdentityRun, { id: 9303, run_id: 999 })[0],
    failedJob('wrong SHA', mixedIdentityRun, { id: 9304, head_sha: 'b'.repeat(40) })[0],
    failedJob('invalid ID', mixedIdentityRun, { id: 0 })[0],
  ]);
  const mixedIdentityResult = await runDiagnostics({ ...mixedIdentity, workflowRun: mixedIdentityRun });
  assert.equal(mixedIdentityResult.evidence.failedJobs.length, 0);
  assert.ok(mixedIdentityResult.evidence.errors.some((line) => /exact job identity/.test(line)));
  assert.equal(mixedIdentity.state.issueWrites, 0);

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
  // The contradictory response also invalidates any valid sibling job.
  const contradictory = createHarness();
  const contradictoryRun = makeRun({ id: 106 });
  contradictory.state.jobsByRun.set(106, [
    failedJob('valid sibling', contradictoryRun, { id: 9201 })[0],
    failedJob('contradictory', contradictoryRun, { id: 9202, conclusion: 'success' })[0],
  ]);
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

  // Duplicate identities and incomplete page sets are ambiguous evidence, not
  // permission to emit a partial root-cause diagnosis.
  const duplicates = createHarness();
  const duplicateRun = makeRun({ id: 108 });
  duplicates.state.jobsByRun.set(108, [
    failedJob('duplicate', duplicateRun)[0],
    failedJob('duplicate', duplicateRun)[0],
  ]);
  const duplicateResult = await runDiagnostics({ ...duplicates, workflowRun: duplicateRun });
  assert.equal(duplicateResult.evidence.failedJobs.length, 0);
  assert.ok(duplicateResult.evidence.errors.some((line) => /duplicate job IDs/.test(line)));

  const duplicateArtifacts = createHarness();
  const duplicateArtifactRun = makeRun({ id: 109 });
  duplicateArtifacts.state.artifactsByRun.set(109, [
    { id: 1, name: 'duplicate', expired: false },
    { id: 1, name: 'duplicate', expired: false },
  ]);
  const duplicateArtifactResult = await runDiagnostics({ ...duplicateArtifacts, workflowRun: duplicateArtifactRun });
  assert.equal(duplicateArtifactResult.evidence.artifacts.length, 0);
  assert.ok(duplicateArtifactResult.evidence.errors.some((line) => /duplicate artifact IDs/.test(line)));

  // Missing artifact IDs and incomplete or contradictory run metadata are
  // rejected as a set; valid siblings cannot make a partial artifact list exact.
  const invalidArtifacts = createHarness();
  const invalidArtifactRun = makeRun({ id: 116 });
  invalidArtifacts.state.artifactsByRun.set(116, [
    { id: 1, name: 'valid sibling', expired: false },
    { id: 2, name: 'missing run SHA', expired: false, workflow_run: { id: 116 } },
    { id: 3, name: 'wrong SHA', expired: false, workflow_run: { id: 116, head_sha: 'b'.repeat(40) } },
    { id: 4, name: 'wrong run', expired: false, workflow_run: { id: 999, head_sha: invalidArtifactRun.head_sha } },
    { name: 'missing ID', expired: false },
  ]);
  const invalidArtifactResult = await runDiagnostics({ ...invalidArtifacts, workflowRun: invalidArtifactRun });
  assert.equal(invalidArtifactResult.evidence.artifacts.length, 0);
  assert.equal(invalidArtifactResult.evidence.errors.filter((line) => /artifact identity/.test(line)).length, 4);

  // An empty artifact response is valid and is reported as no artifacts.
  const emptyArtifacts = createHarness();
  const emptyArtifactRun = makeRun({ id: 117 });
  emptyArtifacts.state.jobsByRun.set(117, failedJob('empty artifacts', emptyArtifactRun));
  emptyArtifacts.state.artifactsByRun.set(117, []);
  const emptyArtifactResult = await runDiagnostics({ ...emptyArtifacts, workflowRun: emptyArtifactRun });
  assert.equal(emptyArtifactResult.evidence.failedJobs.length, 1);
  assert.deepEqual(emptyArtifactResult.evidence.artifacts, []);
  assert.deepEqual(emptyArtifactResult.evidence.errors, []);
  assert.ok(emptyArtifacts.state.infos.some((line) => /No unexpired diagnostic artifacts/.test(line)));

  // Octokit resolves route.endpoint before making a request. Its map callback
  // receives normalized arrays with total_count attached to each page.
  function pagedHarness(jobs, artifacts) {
    const harness = createHarness();
    const actions = harness.github.rest.actions;
    function endpoint(pages) {
      const route = async ({ page }) => {
        const [total_count, rows] = pages[page];
        return { data: Object.assign([...rows], { total_count }) };
      };
      route.endpoint = (parameters) => {
        assert.equal(parameters.per_page, 100);
        return { pages: pages.length };
      };
      return route;
    }
    actions.listJobsForWorkflowRunAttempt = endpoint(jobs);
    actions.listWorkflowRunArtifacts = endpoint(artifacts);
    harness.github.paginate = async (route, parameters, map) => {
      const { pages } = route.endpoint(parameters);
      const rows = [];
      for (let page = 0; page < pages; page++) {
        const response = await route({ page });
        rows.push(...(map ? map(response) : response.data));
      }
      return rows;
    };
    return harness;
  }

  const multiRun = makeRun({ id: 114, run_attempt: 2 });
  const first = failedJob('page one', multiRun, { id: 9201 });
  const second = failedJob('page two', multiRun, { id: 9202 });
  const firstArtifact = [{ id: 1, name: 'one', expired: false }];
  const secondArtifact = [{ id: 2, name: 'two', expired: false }];
  const multiPage = pagedHarness([[2, first], [2, second]], [[2, firstArtifact], [2, secondArtifact]]);
  const complete = await runDiagnostics({ ...multiPage, workflowRun: multiRun });
  assert.deepEqual(complete.evidence.errors, []);
  assert.deepEqual(complete.evidence.failedJobs.map((job) => job.id), [9201, 9202]);
  assert.deepEqual(complete.evidence.artifacts.map((item) => item.id), [1, 2]);
  assert.equal(multiPage.state.issueWrites, 0);

  const truncated = pagedHarness([[2, first]], [[2, firstArtifact]]);
  const partialResult = await runDiagnostics({ ...truncated, workflowRun: multiRun });
  assert.deepEqual(partialResult.evidence.failedJobs, []);
  assert.deepEqual(partialResult.evidence.artifacts, []);
  assert.deepEqual(partialResult.evidence.errors, [
    'Jobs API: Incomplete paginated evidence',
    'Artifacts API: Incomplete paginated evidence',
  ]);

  const changed = pagedHarness([[3, first], [2, second]], [[1, firstArtifact]]);
  const conflict = await runDiagnostics({ ...changed, workflowRun: multiRun });
  assert.deepEqual(conflict.evidence.failedJobs, []);
  assert.deepEqual(conflict.evidence.errors, ['Jobs API: Conflicting paginated total_count']);
  assert.equal(conflict.evidence.artifacts.length, 1);

  const malformed = pagedHarness([[1, first]], [['1', firstArtifact]]);
  const invalidTotal = await runDiagnostics({ ...malformed, workflowRun: multiRun });
  assert.equal(invalidTotal.evidence.failedJobs.length, 1);
  assert.deepEqual(invalidTotal.evidence.artifacts, []);
  assert.deepEqual(invalidTotal.evidence.errors, ['Artifacts API: Invalid total_count']);
  assert.ok(!malformed.state.infos.some((line) => /No unexpired diagnostic artifacts/.test(line)));

  // A cancellation after a real step failure remains useful mixed evidence;
  // it is not relabelled as a successful job or discarded as contradictory.
  const mixed = createHarness();
  const mixedRun = makeRun({ id: 111 });
  mixed.state.jobsByRun.set(111, failedJob('cancelled after failure', mixedRun, { conclusion: 'cancelled' }));
  const mixedResult = await runDiagnostics({ ...mixed, workflowRun: mixedRun });
  assert.equal(mixedResult.evidence.failedJobs.length, 1);
  assert.equal(mixedResult.evidence.failedJobs[0].conclusion, 'cancelled');
  assert.equal(mixedResult.evidence.failedJobs[0].failedSteps.length, 1);
  assert.ok(!mixedResult.evidence.errors.some((line) => /contradicts/.test(line)));
  assert.ok(mixed.state.warnings.some((line) => /Job with failed step/.test(line)));

  // continue-on-error has outcome=failure but final conclusion=success. That
  // valid state is not a failed step and must not create a false diagnostic.
  const continued = createHarness();
  const continuedRun = makeRun({ id: 112 });
  const continuedJob = failedJob('continued', continuedRun, { conclusion: 'success' })[0];
  continuedJob.steps[1].outcome = 'failure';
  continuedJob.steps[1].conclusion = 'success';
  continued.state.jobsByRun.set(112, [continuedJob]);
  const continuedResult = await runDiagnostics({ ...continued, workflowRun: continuedRun });
  assert.equal(continuedResult.evidence.failedJobs.length, 0);
  assert.deepEqual(continuedResult.evidence.errors, []);

  // Job-level continue-on-error lets the workflow pass while the job itself
  // remains failed. A successful workflow run is ignored before evidence calls.
  const jobContinued = createHarness();
  const jobContinuedRun = makeRun({ id: 119, conclusion: 'success' });
  jobContinued.state.jobsByRun.set(119, failedJob('job-level continued', jobContinuedRun));
  const jobContinuedResult = await runDiagnostics({ ...jobContinued, workflowRun: jobContinuedRun });
  assert.equal(jobContinuedResult.action, 'ignored-non-failure');
  assert.equal(jobContinued.state.jobsCalls + jobContinued.state.artifactCalls, 0);

  for (const [index, conclusion] of ['cancelled', 'skipped', 'neutral'].entries()) {
    const nonFailure = createHarness();
    const nonFailureRun = makeRun({ id: 113 + index });
    const nonFailureJob = failedJob('non-failure', nonFailureRun, { conclusion })[0];
    nonFailureJob.steps = nonFailureJob.steps.map((step) => ({ ...step, conclusion }));
    nonFailure.state.jobsByRun.set(nonFailureRun.id, [nonFailureJob]);
    const nonFailureResult = await runDiagnostics({ ...nonFailure, workflowRun: nonFailureRun });
    assert.equal(nonFailureResult.evidence.failedJobs.length, 0);
    assert.deepEqual(nonFailureResult.evidence.errors, []);
  }

  // Issue API is a forbidden regression: the harness would throw if touched.
  assert.equal(state.issueWrites + degraded.state.issueWrites, 0);

  console.log('✅ Silent CI diagnostics contract passed: exact failure evidence, zero issue/comment writes');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
