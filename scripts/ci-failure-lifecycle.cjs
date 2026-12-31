'use strict';

const FAILURE_CONCLUSIONS = new Set([
  'failure',
  'timed_out',
  'action_required',
  'startup_failure',
]);

const FAILED_STEP_CONCLUSIONS = new Set(FAILURE_CONCLUSIONS);

function asPositiveInteger(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function safeText(value, fallback = 'unknown') {
  const text = value === null || value === undefined ? '' : String(value).trim();
  return text || fallback;
}

function formatBytes(value) {
  const bytes = asPositiveInteger(value);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

async function paginate(github, method, parameters) {
  // Octokit's paginate helper returns only rows. Observe the wrapped REST
  // response as well so a partial page set cannot be mistaken for complete
  // evidence when total_count is available (as it is for Actions endpoints).
  let expectedTotal = null;
  const observe = async (params) => {
    const response = await method(params);
    const data = response && response.data;
    if (data && !Array.isArray(data) && Number.isSafeInteger(data.total_count)) {
      if (expectedTotal !== null && expectedTotal !== data.total_count) {
        throw new Error('Conflicting paginated total_count');
      }
      expectedTotal = data.total_count;
    }
    return response;
  };

  if (typeof github.paginate === 'function') {
    const rows = await github.paginate(observe, parameters);
    if (!Array.isArray(rows)) throw new Error('Unrecognized paginated response');
    if (expectedTotal !== null && rows.length !== expectedTotal) {
      throw new Error('Incomplete paginated evidence');
    }
    return rows;
  }
  const response = await observe(parameters);
  const data = response && response.data;
  const rows = Array.isArray(data) ? data : data?.jobs ?? data?.artifacts;
  if (!Array.isArray(rows)) throw new Error('Unrecognized API response');
  if (expectedTotal !== null && rows.length !== expectedTotal) {
    throw new Error('Incomplete unpaginated evidence');
  }
  return rows;
}

function repositoryName(context) {
  return `${context.repo.owner}/${context.repo.repo}`;
}

async function collectEvidence({ github, context, workflowRun }) {
  const owner = context.repo.owner;
  const repo = context.repo.repo;
  const errors = [];
  let jobs = [];
  let artifacts = [];

  try {
    jobs = await paginate(github, github.rest.actions.listJobsForWorkflowRunAttempt, {
      owner,
      repo,
      run_id: workflowRun.id,
      attempt_number: workflowRun.run_attempt,
      per_page: 100,
    });
  } catch (error) {
    errors.push(`Jobs API: ${safeText(error && error.message, 'request failed')}`);
  }

  try {
    artifacts = await paginate(github, github.rest.actions.listWorkflowRunArtifacts, {
      owner,
      repo,
      run_id: workflowRun.id,
      per_page: 100,
    });
  } catch (error) {
    errors.push(`Artifacts API: ${safeText(error && error.message, 'request failed')}`);
  }

  const seenJobIds = new Set();
  const duplicateJobIds = new Set();
  for (const job of jobs) {
    if (!job || !Number.isSafeInteger(job.id) || job.id <= 0) continue;
    if (seenJobIds.has(job.id)) duplicateJobIds.add(job.id);
    seenJobIds.add(job.id);
  }
  if (duplicateJobIds.size) {
    errors.push(`Jobs API: duplicate job IDs ${[...duplicateJobIds].sort((a, b) => a - b).join(', ')}`);
  }

  // The attempt-scoped Jobs API is evidence only when every identity field
  // agrees with the triggering workflow run. Missing identity is not proof
  // that a job belongs to this SHA/attempt. If any entry is ambiguous, reject
  // the whole jobs response rather than emitting a partial root-cause diagnosis.
  let invalidJobIdentity = false;
  jobs = jobs.filter((job) => {
    if (!job || !Number.isSafeInteger(job.id) || job.id <= 0 ||
        job.run_id !== workflowRun.id ||
        job.run_attempt !== workflowRun.run_attempt ||
        job.head_sha !== workflowRun.head_sha) {
      errors.push('Jobs API: conflicting or invalid exact job identity');
      invalidJobIdentity = true;
      return false;
    }
    return true;
  });
  if (invalidJobIdentity || duplicateJobIds.size) jobs = [];

  let contradictoryJob = false;
  let failedJobs = jobs
    .filter((job) => {
      // GitHub Actions outcome is before continue-on-error; conclusion is the
      // final step result. outcome=failure/conclusion=success is valid and must
      // not be turned into a false failed-step diagnostic.
      const hasFailedStep = Array.isArray(job.steps)
        && job.steps.some((step) => FAILED_STEP_CONCLUSIONS.has(step && step.conclusion));
      // success/skipped/neutral cannot coherently contain a failed step.
      // Cancellation is different: a run can be cancelled after a step has
      // already failed, so retain that step as mixed evidence instead of
      // discarding the only root-cause signal as a contradiction.
      const contradictsFailedStep = hasFailedStep && ['success', 'skipped', 'neutral'].includes(job.conclusion);
      if (contradictsFailedStep) {
        errors.push(`Jobs API: job ${job.id} conclusion ${safeText(job.conclusion)} contradicts failed step evidence`);
        contradictoryJob = true;
        return false;
      }
      return FAILED_STEP_CONCLUSIONS.has(job.conclusion) || hasFailedStep;
    })
    .map((job) => ({
      id: asPositiveInteger(job && job.id),
      name: safeText(job && job.name, 'unnamed job'),
      conclusion: safeText(job && job.conclusion, 'unknown'),
      htmlUrl: safeText(job && job.html_url, safeText(workflowRun && workflowRun.html_url, '#')),
      failedSteps: (Array.isArray(job && job.steps) ? job.steps : [])
        .filter((step) => FAILED_STEP_CONCLUSIONS.has(step && step.conclusion))
        .map((step) => ({
          number: asPositiveInteger(step && step.number),
          name: safeText(step && step.name, 'unnamed step'),
          conclusion: safeText(step && step.conclusion, 'unknown'),
        })),
    }));
  if (contradictoryJob) failedJobs = [];

  const seenArtifactIds = new Set();
  const duplicateArtifactIds = new Set();
  for (const artifact of artifacts) {
    if (!artifact || !Number.isSafeInteger(artifact.id) || artifact.id <= 0) continue;
    if (seenArtifactIds.has(artifact.id)) duplicateArtifactIds.add(artifact.id);
    seenArtifactIds.add(artifact.id);
  }
  if (duplicateArtifactIds.size) {
    errors.push(`Artifacts API: duplicate artifact IDs ${[...duplicateArtifactIds].sort((a, b) => a - b).join(', ')}`);
  }

  // workflow_run is nullable in the artifact API. If it is supplied, both its
  // run ID and SHA must be present and exact; otherwise provenance remains
  // explicitly run-level and attempt-unverified. Never emit a partial artifact
  // list when an entry is malformed or belongs to another run/SHA.
  let invalidArtifactIdentity = false;
  const identifiedArtifacts = [];
  for (const artifact of artifacts) {
    const artifactRun = artifact && artifact.workflow_run;
    const invalidArtifactRun = artifactRun != null && (
      typeof artifactRun !== 'object' || Array.isArray(artifactRun) ||
      !Number.isSafeInteger(artifactRun.id) || artifactRun.id <= 0 ||
      typeof artifactRun.head_sha !== 'string' ||
      !/^[a-f0-9]{40}$/.test(artifactRun.head_sha) ||
      artifactRun.id !== workflowRun.id ||
      artifactRun.head_sha !== workflowRun.head_sha
    );
    if (!artifact || !Number.isSafeInteger(artifact.id) || artifact.id <= 0 || invalidArtifactRun) {
      errors.push('Artifacts API: conflicting or invalid artifact identity');
      invalidArtifactIdentity = true;
      continue;
    }
    if (!artifact.expired) identifiedArtifacts.push(artifact);
  }
  if (invalidArtifactIdentity || duplicateArtifactIds.size) artifacts = [];
  else artifacts = identifiedArtifacts;

  const visibleArtifacts = artifacts
    .map((artifact) => ({
      id: asPositiveInteger(artifact.id),
      name: safeText(artifact.name, 'unnamed artifact'),
      sizeInBytes: asPositiveInteger(artifact.size_in_bytes),
      createdAt: artifact.created_at || null,
      attemptProvenance: 'unverified',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { failedJobs, artifacts: visibleArtifacts, errors };
}

function emitEvidence({ core, workflowRun, evidence }) {
  const runId = asPositiveInteger(workflowRun && workflowRun.id);
  const attempt = workflowRun.run_attempt;
  const heading = [
    `CI diagnostic: ${safeText(workflowRun && workflowRun.name)}`,
    `conclusion=${safeText(workflowRun && workflowRun.conclusion)}`,
    `run=${runId}`,
    `attempt=${attempt}`,
    `branch=${safeText(workflowRun && workflowRun.head_branch)}`,
    `sha=${safeText(workflowRun && workflowRun.head_sha)}`,
  ].join(' | ');
  core.warning(heading);

  if (!evidence.failedJobs.length && evidence.errors.length) {
    core.warning('Failure evidence incomplete; root cause remains unknown.');
  } else if (!evidence.failedJobs.length) {
    core.warning('Workflow failed, but the Jobs API returned no failed job/step; inspect the exact run before assigning root cause.');
  } else {
    for (const job of evidence.failedJobs) {
      const label = FAILED_STEP_CONCLUSIONS.has(job.conclusion) ? 'Failed job' : 'Job with failed step';
      core.warning(`${label}: ${job.name} [${job.conclusion}] ${job.htmlUrl}`);
      for (const step of job.failedSteps) {
        core.warning(`Failed step ${step.number || '?'}: ${step.name} [${step.conclusion}]`);
      }
    }
  }

  if (evidence.artifacts.length) {
    for (const artifact of evidence.artifacts) {
      core.info(`Run-level artifact (attempt unverified): ${artifact.name} — ID ${artifact.id}, ${formatBytes(artifact.sizeInBytes)}, created ${safeText(artifact.createdAt)}`);
    }
  } else {
    core.info('No unexpired diagnostic artifacts were returned for this run.');
  }

  for (const error of evidence.errors) {
    core.warning(`Evidence collection warning: ${error}`);
  }
}

async function runDiagnostics({ github, context, core, workflowRun }) {
  const sourceRepository = workflowRun && workflowRun.head_repository && workflowRun.head_repository.full_name
    ? String(workflowRun.head_repository.full_name)
    : repositoryName(context);

  // workflow_run has privileged repository context. Never use it to process a
  // fork head with write-capable behavior. This observer is read-only anyway,
  // but retaining the same-repository boundary keeps the security contract explicit.
  if (sourceRepository !== repositoryName(context)) {
    core.info(`Ignoring external repository head: ${sourceRepository}`);
    return { action: 'ignored-external-repository' };
  }

  if (!FAILURE_CONCLUSIONS.has(workflowRun && workflowRun.conclusion)) {
    core.info(`No failure diagnostic required for ${safeText(workflowRun && workflowRun.conclusion)} run.`);
    return { action: 'ignored-non-failure' };
  }

  if (!Number.isSafeInteger(workflowRun.id) || workflowRun.id <= 0 ||
      !Number.isSafeInteger(workflowRun.run_attempt) || workflowRun.run_attempt <= 0 ||
      !/^[a-f0-9]{40}$/.test(workflowRun.head_sha || '') ||
      !workflowRun.head_repository?.full_name) {
    core.warning('Missing or invalid workflow identity; no evidence collected.');
    return { action: 'invalid-run-identity' };
  }

  const evidence = await collectEvidence({ github, context, workflowRun });
  emitEvidence({ core, workflowRun, evidence });

  return {
    action: 'recorded-read-only',
    run: {
      id: asPositiveInteger(workflowRun && workflowRun.id),
      attempt: workflowRun.run_attempt,
      workflow: safeText(workflowRun && workflowRun.name),
      conclusion: safeText(workflowRun && workflowRun.conclusion),
      branch: safeText(workflowRun && workflowRun.head_branch),
      sha: safeText(workflowRun && workflowRun.head_sha),
    },
    evidence,
  };
}

module.exports = runDiagnostics;
