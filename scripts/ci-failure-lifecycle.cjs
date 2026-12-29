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
  if (typeof github.paginate === 'function') {
    const rows = await github.paginate(method, parameters);
    if (!Array.isArray(rows)) throw new Error('Unrecognized paginated response');
    return rows;
  }
  const response = await method(parameters);
  const data = response && response.data;
  const rows = Array.isArray(data) ? data : data?.jobs ?? data?.artifacts;
  if (!Array.isArray(rows)) throw new Error('Unrecognized API response');
  if (data?.total_count > rows.length) throw new Error('Incomplete unpaginated evidence');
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

  const failedJobs = jobs
    .filter((job) => {
      // The attempt-scoped Jobs API is evidence only when every identity field
      // agrees with the triggering workflow run. Missing identity is not proof
      // that a job belongs to this SHA/attempt; fail closed instead of guessing.
      if (!job || !Number.isSafeInteger(job.id) || job.id <= 0 ||
          job.run_id !== workflowRun.id ||
          job.run_attempt !== workflowRun.run_attempt ||
          job.head_sha !== workflowRun.head_sha) {
        errors.push('Jobs API: conflicting or invalid exact job identity');
        return false;
      }
      return true;
    })
    .filter((job) => {
      const hasFailedStep = Array.isArray(job.steps)
        && job.steps.some((step) => FAILED_STEP_CONCLUSIONS.has(step && step.conclusion));
      // A successful (or otherwise non-failing) job cannot also contain a
      // failed step. Keep the contradiction visible as an evidence error rather
      // than emitting a misleading "Failed job ... [success]" diagnostic.
      if (hasFailedStep && !FAILED_STEP_CONCLUSIONS.has(job.conclusion)) {
        errors.push(`Jobs API: job ${job.id} conclusion ${safeText(job.conclusion)} contradicts failed step evidence`);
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

  const visibleArtifacts = artifacts
    .filter((artifact) => {
      if (!artifact || artifact.expired) return false;
      if (!Number.isSafeInteger(artifact.id) || artifact.id <= 0 ||
          (artifact.workflow_run?.id != null && artifact.workflow_run.id !== workflowRun.id) ||
          (artifact.workflow_run?.head_sha != null && artifact.workflow_run.head_sha !== workflowRun.head_sha)) {
        errors.push('Artifacts API: conflicting or invalid artifact identity');
        return false;
      }
      return true;
    })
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
      core.warning(`Failed job: ${job.name} [${job.conclusion}] ${job.htmlUrl}`);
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
