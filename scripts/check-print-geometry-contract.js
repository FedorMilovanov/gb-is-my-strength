#!/usr/bin/env node
'use strict';

/** Static ownership guard for the physical print-fragmentation fallback. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const GEOMETRY_PATH = 'src/runtime/print-pagination-geometry.js';
const COMPOSITION_PATH = 'src/components/reader-platform/ReaderActionsRuntime.astro';
const geometry = fs.readFileSync(path.join(ROOT, GEOMETRY_PATH), 'utf8');
const composition = fs.readFileSync(path.join(ROOT, COMPOSITION_PATH), 'utf8');
const failures = [];

function requireContract(name, condition) {
  if (condition) console.log(`✅ Print geometry · ${name}`);
  else {
    failures.push(name);
    console.error(`❌ Print geometry · ${name}`);
  }
}

const geometryImport = "import '../../runtime/print-pagination-geometry.js';";
const actionsImport = "import '../../runtime/reader-actions.js';";
requireContract('geometry is composed before reader actions',
  composition.indexOf(geometryImport) >= 0
  && composition.indexOf(actionsImport) > composition.indexOf(geometryImport));
requireContract('semantic classifier remains the upstream owner',
  geometry.includes('window.GBPrintPagination')
  && geometry.includes("api.version !== 1")
  && geometry.includes('originalPrepare'));
requireContract('physical fallback is print-media only',
  geometry.includes("matchMedia?.('print').matches")
  && geometry.includes("window.addEventListener('beforeprint'")
  && geometry.includes("window.addEventListener('afterprint'"));
requireContract('fallback consumes the canonical atomic contract',
  geometry.includes('[data-print-flow="atomic"]')
  && geometry.includes('data-print-keep-next')
  && geometry.includes('.gb-print-closing-group'));
requireContract('short atomics use browser-owned monolithic fragmentation',
  geometry.includes("setProperty('display', 'inline-block', 'important')")
  && geometry.includes("strategy: 'short-atomic-inline-block'")
  && geometry.includes('MAX_ATOMIC_PX'));
requireContract('manual page arithmetic and forced breaks stay absent',
  !geometry.includes('break-before')
  && !geometry.includes('page-break-before')
  && !geometry.includes('pageOffset')
  && !geometry.includes('alignToNextPage')
  && !geometry.includes('modulo('));
requireContract('implementation is route and article agnostic',
  !/novoe-serdce|quote-box|dzhon-gill|heart-book|kod-da-vinchi|hermenevtika/i.test(geometry));
requireContract('reset restores every inline property and marker',
  geometry.includes('const PROPERTIES =')
  && geometry.includes('restoreProperty')
  && geometry.includes('clearGeometry')
  && geometry.includes("removeAttribute('data-gb-print-monolith')"));
requireContract('repeated prepare and beforeprint are idempotent',
  geometry.includes('preparedForPrint && lastReport')
  && geometry.includes('preparedForPrint = true')
  && geometry.includes('lastReport = null'));
const semantic = fs.readFileSync(path.join(ROOT, 'js/reader-preferences-head.js'), 'utf8');
// The invariant is: inside one native print, geometry may be stabilised at most
// once (in the first print-media transition) and never re-classified afterwards,
// because Blink can deliver a later change after it has fixed its page count.
// A bare early-return is not the only correct shape, so the check follows the
// state machine instead of one literal line.
// The semantic owner uses the plain early-return shape: beforeprint owns the
// native run, so any matchMedia('print') change inside it is ignored outright.
// Measured in Blink: re-entering prepare() there truncated the tail
// (antisovetov -728 words, gill-2 lost SOLI DEO GLORIA, kod lost its closing ©).
requireContract('native print media changes cannot mutate pagination after beforeprint',
  geometry.includes('function prepareNativeRun()')
  && geometry.includes("window.addEventListener('beforeprint'")
  && geometry.includes('prepareNativeRun();')
  && geometry.includes('if (nativePrintInProgress) {')
  && geometry.includes('refreshPaperMetadata();')
  && !geometry.includes('if (nativePrintInProgress && !geometryPrepared)')
  && !geometry.includes('originalPrepare()\n  }\n\n  // Re-measure')
  && semantic.includes('if (nativePrintInProgress) return;')
  && semantic.includes('nativePrintInProgress = true;')
  && semantic.includes('nativePrintInProgress = false;')
  && semantic.includes("window.addEventListener('beforeprint'")
  && semantic.includes('prepare(event)'));
const readerPaper = fs.readFileSync(path.join(ROOT, 'css/reader-preferences.css'), 'utf8');
const linkedCardSelectors = ['.context-links > a[href]', '.context-links > .gill-linked-card', '.series-card'];
requireContract('related-card families share the measured semantic print owner',
  linkedCardSelectors.every(selector => semantic.includes("'" + selector + "'"))
  && semantic.includes('rect.height <= atomicLimit || node.hasAttribute'));
const linkedCardPrintRule = /@media\s+print\s*\{\s*\.context-links\s*>\s*a\[href\]\s*,\s*\.context-links\s*>\s*\.gill-linked-card\s*,\s*\.series-card\s*\{\s*break-inside:\s*avoid-page\s*;\s*\}\s*\}/;
requireContract('related-card pagination is also protected without JavaScript',
  linkedCardPrintRule.test(readerPaper)
  && !linkedCardPrintRule.test(readerPaper.replace(linkedCardPrintRule, '')));

requireContract('later closing tails participate in terminal-flow detection',
  semantic.includes("article,[data-pagefind-body],' + TAIL_SELECTOR")
  && semantic.includes('hasMeaningfulFollowingContent(tail, scope)'));

const pdfContract = fs.readFileSync(path.join(ROOT, 'scripts/print-pagination-contract.mjs'), 'utf8');
requireContract('native PDF completeness is checked against same-build print preflight',
  pdfContract.includes('report.nativeCompleteness')
  && pdfContract.includes('const native = await render(false), reference = await render(true)')
  && pdfContract.includes('ratio >= 0.99'));

const baseLayout = fs.readFileSync(path.join(ROOT, 'src/layouts/BaseLayout.astro'), 'utf8');
const skipPrintRule = /@media\s+print\s*\{\s*\.astro-skip-link\s*\{\s*display\s*:\s*none\s*;\s*\}\s*\}/m;
requireContract('BaseLayout keeps a focusable screen skip link',
  baseLayout.includes('class="astro-skip-link" data-map-skip-link href="#main-content"')
  && baseLayout.includes('.astro-skip-link:focus-visible')
  && baseLayout.includes('id="main-content"'));
requireContract('BaseLayout excludes the repeated screen skip link only in print',
  skipPrintRule.test(baseLayout));
requireContract('a removed BaseLayout print exclusion is rejected',
  skipPrintRule.test(baseLayout)
  && !skipPrintRule.test(baseLayout.replace(skipPrintRule,
    '@media print { .astro-skip-link { display: block; } }')));

const syntax = spawnSync(process.execPath, ['--check', path.join(ROOT, GEOMETRY_PATH)], { encoding: 'utf8' });
requireContract('geometry module parses as JavaScript', syntax.status === 0);
if (syntax.status !== 0) console.error((syntax.stderr || syntax.stdout || '').trim());

if (failures.length) {
  console.error(`\n❌ print geometry contract — ${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\n✅ print geometry contract — ownership, lifecycle and reversibility intact');
