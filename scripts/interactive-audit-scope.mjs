import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { listRangeFiles, resolveCandidateOwnership } from './shared-diff-authority.mjs';

// The home job runs on every workflow trigger. Keep fixture-only changes local.
export const homeOnly = [
  'scripts/genealogy-runtime-fixture.mjs',
  'scripts/genealogy-geometry-contract.mjs',
  'scripts/genealogy-focus-contract.mjs',
  'scripts/genealogy-gospel-contract.mjs',
  'scripts/lib/metrika-fixture-core.mjs',
  'scripts/lib/home-scroll-top-diagnostic.js',
];

const shared = [
  '.github/workflows/interactive-audit.yml',
  'scripts/interactive-audit-scope.mjs',
  'scripts/shared-diff-authority.mjs',
  'scripts/hermenevtika-mobile-chrome-visual-contract.mjs',
  'scripts/lib/source-identity.mjs',
  'scripts/lib/source-identity.test.mjs',
  'scripts/hermenevtika-regression-guard.mjs',
  'package.json',
  'package-lock.json',
];

export const runtime = [
  ...shared,
  'scripts/interactive-audit.js',
  'scripts/interactive-audit-runner.js',
  'scripts/series-quiz-source-handoff-browser-contract.mjs',
  'scripts/reader-mobile-print-lock-browser-contract.cjs',
  'scripts/w121-search-contract.mjs',
  'scripts/reader-search-handoff-unit-contract.mjs',
  'scripts/home-design-audit-pro.mjs',
  'scripts/lib/browser-runtime-noise.js',
  'scripts/home-browser-contract.mjs',
  'scripts/home-responsive-evidence-contract.mjs',
  'scripts/home-browser-lifecycle-contract.mjs',
  'scripts/genealogy-browser-contract.mjs',
  'scripts/a13-mobile-webkit-a11y-browser-test.mjs',
  'data/a13-mobile-webkit-a11y-scene-matrix.json',
  'data/genealogy/**',
  'research/A13_MOBILE_WEBKIT_A11Y_2026-08-01.md',
  'src/pages/index.astro',
  'src/pages/rodosloviye/**',
  'src/components/home/**',
  'src/components/genealogy/**',
  'src/components/rodosloviye/**',
  'src/components/article-pilots/**',
  'src/components/reader-platform/**',
  'src/components/ui/floating-cluster/**',
  'src/layouts/**',
  'src/runtime/**',
  'src/styles/**',
  'css/**',
  'js/**',
  'scripts/reader-share-copy-outcome-contract.cjs',
  'scripts/reader-share-browser-outcome-contract.cjs',
  'scripts/reader-print-preflight-contract.cjs',
  'scripts/scripture-tooltip-projection-browser-test.mjs',
  'scripts/lot-publication-browser-contract.mjs',
  'scripts/standalone-reader-layout-guard.mjs',
  'scripts/homepage-resume-browser-contract.mjs',
  'scripts/chrome-label-focus-traversal-contract.mjs',
  'scripts/home-ambient-cls-contract.mjs',
  'scripts/nagornaya-justification-contract.mjs',
  'scripts/lib/reader-scripture-owner-browser.mjs',
  'scripts/lib/a04-contract.mjs',
  'scripts/public-scripture-index.js',
  'data/scripture-search-index.json',
  'src/lib/bible-reference-core.mjs',
  'src/lib/public-synodal-reference.mjs',
  'research/reader-w57-pilot/preview.py',
];

export const herm = [
  ...shared,
  'scripts/lib/public-surface-registry.js',
  'src/lib/asset-version.js',
  'src/components/ui/floating-cluster/**',
  'src/components/article-pilots/hermenevtika/**',
  'src/runtime/article-tooltips.js',
  'src/runtime/article-tooltips.css',
  'src/components/article-pilots/kod-da-vinchi/**',
  'css/floating-cluster.css',
  'css/highlights-runtime.css',
  'js/highlights.js',
  'src/components/article-pilots/_shared/MobileChromeShell.astro',
  'src/components/article-pilots/_shared/ReaderMobileActions.astro',
  'src/components/article-pilots/_shared/ReaderMobilePlayGroup.astro',
  'src/components/article-pilots/_shared/ReaderMobileSpeedBadge.astro',
  'src/styles/reader-mobile-canonical.css',
  'src/styles/reader-paper-and-rail.css',
  'src/components/article-pilots/gill-series/GillSeriesMobileBar.astro',
  'src/components/article-pilots/_shared/speedSlot.ts',
  'src/components/article-pilots/_shared/ReaderMobileMenuTrigger.astro',
];

export function matches(paths, file) {
  return paths.some(p => p.endsWith('/**') ? file.startsWith(p.slice(0, -2)) : file === p);
}

export function decide(paths, env, cwd) {
  const { EVENT_NAME, PR_BASE_SHA, PR_HEAD_SHA, BEFORE_SHA, HEAD_SHA } = env;
  if (EVENT_NAME === 'schedule' || EVENT_NAME === 'workflow_dispatch') {
    return { run: true, reason: EVENT_NAME };
  }
  let files;
  if (EVENT_NAME === 'pull_request') {
    files = resolveCandidateOwnership({ liveBaseSha: PR_BASE_SHA, headSha: PR_HEAD_SHA, cwd }).files;
  } else if (EVENT_NAME === 'push') {
    if (!/^[0-9a-f]{40}$/i.test(BEFORE_SHA) || !/^[0-9a-f]{40}$/i.test(HEAD_SHA)) {
      throw new Error('Push requires full before and head SHAs');
    }
    if (/^0+$/.test(BEFORE_SHA)) return { run: true, reason: 'initial-push' };
    files = listRangeFiles(BEFORE_SHA, HEAD_SHA, cwd);
  } else {
    throw new Error('Unsupported interactive audit event');
  }

  const affected = files.filter(file => matches(paths, file)).length;
  return { run: affected > 0, reason: affected ? 'matching-change' : 'unrelated-change', affected, total: files.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const name = process.argv[2];
  if (!['runtime', 'herm'].includes(name)) throw new Error('Expected runtime or herm');
  // A missing commit or failed diff must fail the step before writing any skip.
  const { run, reason, affected, total } = decide(name === 'runtime' ? runtime : herm, process.env, process.cwd());
  const counts = total === undefined ? '' : ' (' + affected + '/' + total + ' changed paths matched)';
  const summary = name + ' audit selection — ' + (run ? 'selected' : 'skipped') + ', ' + reason + counts;
  console.log(summary);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'run=' + run + '\nreason=' + reason + '\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
}
