#!/usr/bin/env node
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.DIST_ROOT || path.join(ROOT, 'dist');
const AUDIT = path.join(__dirname, 'interactive-audit.js');
const READER_SHARE_COPY_OUTCOME_GUARD = path.join(__dirname, 'reader-share-copy-outcome-contract.cjs');
const READER_SHARE_BROWSER_OUTCOME_GUARD = path.join(__dirname, 'reader-share-browser-outcome-contract.cjs');
const READER_PRINT_PREFLIGHT_GUARD = path.join(__dirname, 'reader-print-preflight-contract.cjs');
const READER_MOBILE_PRINT_LOCK_GUARD = path.join(__dirname, 'reader-mobile-print-lock-browser-contract.cjs');
const HERMENEVTIKA_REGRESSION_GUARD = path.join(__dirname, 'hermenevtika-regression-guard.mjs');
const SCRIPTURE_TOOLTIP_PROJECTION_GUARD = path.join(__dirname, 'scripture-tooltip-projection-browser-test.mjs');
const LOT_PUBLICATION_BROWSER_GUARD = path.join(__dirname, 'lot-publication-browser-contract.mjs');
const STANDALONE_READER_LAYOUT_GUARD = path.join(__dirname, 'standalone-reader-layout-guard.mjs');
const HOME_RESUME_BROWSER_GUARD = path.join(__dirname, 'homepage-resume-browser-contract.mjs');
const SERIES_QUIZ_SOURCE_HANDOFF_GUARD = path.join(__dirname, 'series-quiz-source-handoff-browser-contract.mjs');
const PAGEFIND_SEARCH_HANDOFF_GUARD = path.join(__dirname, 'w121-search-contract.mjs');
const CHROME_LABEL_FOCUS_GUARD = path.join(__dirname, 'chrome-label-focus-traversal-contract.mjs');
const HOME_AMBIENT_CLS_GUARD = path.join(__dirname, 'home-ambient-cls-contract.mjs');
const NAGORNAYA_JUSTIFICATION_GUARD = path.join(__dirname, 'nagornaya-justification-contract.mjs');
const HOME_DESIGN_AUDIT = path.join(__dirname, 'home-design-audit-pro.mjs');
const HOME_DESIGN_REPORT = path.join(ROOT, 'reports', 'home-design-audit-pro');
const INTERACTIVE_REPORT = path.join(ROOT, 'reports', 'interactive-audit');
const NATIVE_QUIZ_PARITY_URL = '/articles/kod-da-vinchi/';

function contentType(filePath) {
  return {
    '.avif': 'image/avif',
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.wasm': 'application/wasm',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.xml': 'application/xml; charset=utf-8',
  }[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function resolveRequestFile(requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl || '/', 'http://127.0.0.1').pathname);
  } catch (_) {
    return null;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const filePath = path.resolve(DIST, pathname.replace(/^\/+/, ''));
  const distPrefix = `${path.resolve(DIST)}${path.sep}`;
  if (filePath !== path.resolve(DIST) && !filePath.startsWith(distPrefix)) return null;
  return filePath;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      const filePath = resolveRequestFile(request.url);
      if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        response.statusCode = 404;
        response.end('404');
        return;
      }
      response.setHeader('Content-Type', contentType(filePath));
      response.setHeader('Cache-Control', 'no-store');
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      fs.createReadStream(filePath)
        .on('error', (error) => {
          if (!response.headersSent) response.statusCode = 500;
          response.end(error.message);
        })
        .pipe(response);
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function runNodeScript(script, args = [], extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    // Keep the tail of the child's output so a red run can name the guard and
    // quote the failing expectation as a PR annotation — the workflow log is
    // not always reachable, and "exit code 1" alone is not diagnosable.
    const tail = [];
    const absorb = (chunk, stream) => {
      const text = chunk.toString();
      stream.write(text);
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        tail.push(line.trim());
        if (tail.length > 60) tail.shift();
      }
    };
    child.stdout.on('data', (chunk) => absorb(chunk, process.stdout));
    child.stderr.on('data', (chunk) => absorb(chunk, process.stderr));
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      const failed = Boolean(signal) || (code != null && code !== 0);
      if (failed) {
        console.error(`::error::${path.basename(script)} failed (${signal ? `signal ${signal}` : `exit ${code}`})`);
        const quote = tail.slice(-8).join(' ⏎ ').slice(0, 1200).replace(/[\r\n]+/g, ' ');
        if (quote) console.error(`::error::${path.basename(script)} last output: ${quote}`);
      }
      if (signal) {
        console.error(`${path.basename(script)} terminated by signal ${signal}`);
        resolve(1);
        return;
      }
      resolve(code == null ? 1 : code);
    });
  });
}

function runAudit(baseUrl) {
  return runNodeScript(AUDIT, process.argv.slice(2), { AUDIT_BASE: baseUrl });
}

function runHomepageResumeBrowserGuard(baseUrl) {
  if (!fs.existsSync(HOME_RESUME_BROWSER_GUARD)) {
    throw new Error(`Homepage resume browser guard is missing at ${HOME_RESUME_BROWSER_GUARD}`);
  }
  return runNodeScript(HOME_RESUME_BROWSER_GUARD, [], {
    AUDIT_BASE: baseUrl,
    SOURCE_SHA: process.env.SOURCE_SHA || process.env.GITHUB_SHA || '',
  });
}

function runHermenevtikaRegressionGuard(baseUrl) {
  if (!fs.existsSync(HERMENEVTIKA_REGRESSION_GUARD)) {
    throw new Error(`Hermenevtika regression guard is missing at ${HERMENEVTIKA_REGRESSION_GUARD}`);
  }
  return runNodeScript(HERMENEVTIKA_REGRESSION_GUARD, [], { AUDIT_BASE: baseUrl });
}

function runScriptureTooltipProjectionGuard(baseUrl) {
  if (!fs.existsSync(SCRIPTURE_TOOLTIP_PROJECTION_GUARD)) {
    throw new Error(`Scripture tooltip projection guard is missing at ${SCRIPTURE_TOOLTIP_PROJECTION_GUARD}`);
  }
  return runNodeScript(SCRIPTURE_TOOLTIP_PROJECTION_GUARD, [], { BASE: baseUrl });
}

function runLotPublicationBrowserGuard(baseUrl) {
  if (!fs.existsSync(LOT_PUBLICATION_BROWSER_GUARD)) {
    throw new Error(`Lot publication browser guard is missing at ${LOT_PUBLICATION_BROWSER_GUARD}`);
  }
  return runNodeScript(LOT_PUBLICATION_BROWSER_GUARD, [], { AUDIT_BASE: baseUrl });
}

function runSeriesQuizSourceHandoffGuard(baseUrl) {
  if (!fs.existsSync(SERIES_QUIZ_SOURCE_HANDOFF_GUARD)) {
    throw new Error(`Series quiz source handoff guard is missing at ${SERIES_QUIZ_SOURCE_HANDOFF_GUARD}`);
  }
  return runNodeScript(SERIES_QUIZ_SOURCE_HANDOFF_GUARD, [], { AUDIT_BASE: baseUrl });
}

function runPagefindSearchHandoffGuard(baseUrl) {
  if (!fs.existsSync(PAGEFIND_SEARCH_HANDOFF_GUARD)) {
    throw new Error(`Pagefind search handoff guard is missing at ${PAGEFIND_SEARCH_HANDOFF_GUARD}`);
  }
  // W121 tests native mobile and canonical ARGON desktop from the same
  // static build. Preserve the separate audit endpoints and real desktop gate.
  const pilotBase = String(process.env.AUDIT_W57_BASE || '').trim().replace(/\/$/, '');
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(pilotBase)) {
    console.error('W121 requires AUDIT_W57_BASE=http://127.0.0.1:<canonical static Reader audit port>');
    return Promise.resolve(1);
  }
  console.log(`W121 native mobile: ${baseUrl}; canonical ARGON desktop: ${pilotBase}`);
  return runNodeScript(PAGEFIND_SEARCH_HANDOFF_GUARD, [], {
    AUDIT_BASE: baseUrl,
    AUDIT_W57_BASE: pilotBase
  });
}

function runChromeLabelFocusGuard(baseUrl) {
  if (!fs.existsSync(CHROME_LABEL_FOCUS_GUARD)) {
    throw new Error(`Chrome-label focus traversal guard is missing at ${CHROME_LABEL_FOCUS_GUARD}`);
  }
  return runNodeScript(CHROME_LABEL_FOCUS_GUARD, [], { AUDIT_BASE: baseUrl });
}

function runHomeAmbientClsGuard(baseUrl) {
  if (!fs.existsSync(HOME_AMBIENT_CLS_GUARD)) {
    throw new Error(`Home ambient CLS guard is missing at ${HOME_AMBIENT_CLS_GUARD}`);
  }
  return runNodeScript(HOME_AMBIENT_CLS_GUARD, [], { AUDIT_BASE: baseUrl });
}

function runNagornayaJustificationGuard(baseUrl) {
  if (!fs.existsSync(NAGORNAYA_JUSTIFICATION_GUARD)) {
    throw new Error(`Nagornaya justification guard is missing at ${NAGORNAYA_JUSTIFICATION_GUARD}`);
  }
  return runNodeScript(NAGORNAYA_JUSTIFICATION_GUARD, [], { AUDIT_BASE: baseUrl });
}

function runStandaloneReaderLayoutGuard(baseUrl) {
  if (!fs.existsSync(STANDALONE_READER_LAYOUT_GUARD)) {
    throw new Error(`Standalone reader layout guard is missing at ${STANDALONE_READER_LAYOUT_GUARD}`);
  }
  return runNodeScript(STANDALONE_READER_LAYOUT_GUARD, [], { AUDIT_BASE: baseUrl });
}

async function runNativeQuizParityGuard(baseUrl) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 });
    const response = await page.goto(`${baseUrl}${NATIVE_QUIZ_PARITY_URL}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    if (!response || !response.ok()) {
      throw new Error(`native quiz witness route failed: ${response ? response.status() : 'no response'}`);
    }

    await page.locator('#quizLaunch').waitFor({ state: 'visible', timeout: 10000 });
    const contract = await page.evaluate(() => {
      const quiz = window.SITE_CONFIG?.quiz;
      const questions = Array.isArray(quiz?.questions) ? quiz.questions : [];
      const scores = Array.isArray(quiz?.scores) ? quiz.scores : [];
      return {
        correct: questions.map((question) => Number(question.correct)),
        expectedTitle: String(scores[0]?.title || ''),
        expectedBadge: String(scores[0]?.badge || ''),
        expectedShort: String(questions[0]?.explanation?.short || ''),
        expectedFull: String(questions[0]?.explanation?.full || ''),
      };
    });

    if (!contract.correct.length || !contract.correct.every(Number.isInteger)) {
      throw new Error('native quiz witness requires a current question pool with explicit correct indexes');
    }
    if (!contract.expectedTitle || !contract.expectedBadge || !contract.expectedShort || !contract.expectedFull) {
      throw new Error('native quiz witness requires current min-tier, badge and structured explanation authority');
    }

    await page.locator('#quizLaunch').click();
    for (let index = 0; index < contract.correct.length; index += 1) {
      const option = page.locator('.quiz-option').nth(contract.correct[index]);
      await option.click({ timeout: 5000 });
      await page.locator('.quiz-feedback').waitFor({ state: 'visible', timeout: 5000 });

      if (index === 0) {
        const explanation = await page.evaluate(() => ({
          short: (document.querySelector('.quiz-explanation--short.quiz-explanation-short')?.textContent || '').trim(),
          full: (document.querySelector('.quiz-explanation--full.quiz-explanation-full')?.textContent || '').trim(),
        }));
        if (explanation.short !== contract.expectedShort || explanation.full !== contract.expectedFull) {
          throw new Error(`native quiz explanation/presentation parity drift: ${JSON.stringify(explanation)}`);
        }
      }

      await page.locator('.quiz-next').click({ timeout: 5000 });
      if (index + 1 < contract.correct.length) {
        await page.locator('.quiz-option').first().waitFor({ state: 'visible', timeout: 5000 });
      }
    }

    await page.waitForFunction(
      ({ expectedTitle, expectedBadge }) => {
        const title = (document.querySelector('#quizQuestion')?.textContent || '').trim();
        const badge = (document.querySelector('.quiz-result-badge.quiz-score-badge')?.textContent || '').trim();
        return title === expectedTitle && badge === expectedBadge;
      },
      { expectedTitle: contract.expectedTitle, expectedBadge: contract.expectedBadge },
      { timeout: 5000 },
    );

    console.log(`✅ native article quiz browser parity passed (${NATIVE_QUIZ_PARITY_URL})`);
    await page.close();
    return 0;
  } catch (error) {
    console.error(`❌ native article quiz browser parity failed: ${error.message}`);
    return 1;
  } finally {
    await browser.close();
  }
}

async function runInteractiveContracts(baseUrl) {
  // Guard the real reader action runtime before running the slower browser
  // matrix: copy fallback must not claim success or leak temporary DOM nodes.
  const shareCode = await runNodeScript(READER_SHARE_COPY_OUTCOME_GUARD);
  if (shareCode !== 0) return shareCode;
  const shareBrowserCode = await runNodeScript(READER_SHARE_BROWSER_OUTCOME_GUARD, [], { AUDIT_BASE: baseUrl });
  if (shareBrowserCode !== 0) return shareBrowserCode;
  const printPreflightCode = await runNodeScript(READER_PRINT_PREFLIGHT_GUARD);
  if (printPreflightCode !== 0) return printPreflightCode;
  const printBrowserCode = await runNodeScript(READER_MOBILE_PRINT_LOCK_GUARD, [], { AUDIT_BASE: baseUrl });
  if (printBrowserCode !== 0) return printBrowserCode;
  // Run the dedicated Pagefind handoff proof before the broad legacy audit so
  // unrelated site-contract failures cannot suppress W123 browser evidence.
  const pagefindHandoffCode = await runPagefindSearchHandoffGuard(baseUrl);
  if (pagefindHandoffCode !== 0) return pagefindHandoffCode;
  const auditCode = await runAudit(baseUrl);
  if (auditCode !== 0) return auditCode;
  const resumeCode = await runHomepageResumeBrowserGuard(baseUrl);
  if (resumeCode !== 0) return resumeCode;
  const quizCode = await runNativeQuizParityGuard(baseUrl);
  if (quizCode !== 0) return quizCode;
  const sourceHandoffCode = await runSeriesQuizSourceHandoffGuard(baseUrl);
  if (sourceHandoffCode !== 0) return sourceHandoffCode;
  const tooltipCode = await runHermenevtikaRegressionGuard(baseUrl);
  if (tooltipCode !== 0) return tooltipCode;
  const scriptureCode = await runScriptureTooltipProjectionGuard(baseUrl);
  if (scriptureCode !== 0) return scriptureCode;
  const lotPublicationCode = await runLotPublicationBrowserGuard(baseUrl);
  if (lotPublicationCode !== 0) return lotPublicationCode;
  const chromeLabelCode = await runChromeLabelFocusGuard(baseUrl);
  if (chromeLabelCode !== 0) return chromeLabelCode;
  const ambientClsCode = await runHomeAmbientClsGuard(baseUrl);
  if (ambientClsCode !== 0) return ambientClsCode;
  const justificationCode = await runNagornayaJustificationGuard(baseUrl);
  if (justificationCode !== 0) return justificationCode;
  return runStandaloneReaderLayoutGuard(baseUrl);
}

async function runHomeDesignAudits() {
  if (!fs.existsSync(HOME_DESIGN_AUDIT)) {
    throw new Error(`Home Design Audit Pro is missing at ${HOME_DESIGN_AUDIT}`);
  }

  const artifactTarget = path.join(INTERACTIVE_REPORT, 'home-design-audit-pro');
  fs.rmSync(HOME_DESIGN_REPORT, { recursive: true, force: true });
  fs.rmSync(artifactTarget, { recursive: true, force: true });
  let status = 0;
  for (const browser of ['chromium', 'webkit']) {
    console.log(`Home Design Audit Pro: ${browser}`);
    status = await runNodeScript(HOME_DESIGN_AUDIT, [], { HOME_DESIGN_BROWSER: browser });
    if (status !== 0) break;
  }

  // Preserve actual diagnostics on red as well as green, without accepting
  // a missing successful report or changing the browser exit status.
  if (!fs.existsSync(HOME_DESIGN_REPORT)) {
    if (status !== 0) return status;
    throw new Error('Home Design Audit Pro completed without its report directory');
  }
  fs.mkdirSync(INTERACTIVE_REPORT, { recursive: true });
  fs.cpSync(HOME_DESIGN_REPORT, artifactTarget, { recursive: true });
  return status;
}

async function closeServer(server) {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
}

(async () => {
  const explicitBase = String(process.env.AUDIT_BASE || '').trim().replace(/\/$/, '');
  if (explicitBase) {
    const auditCode = await runInteractiveContracts(explicitBase);
    process.exitCode = auditCode === 0 ? await runHomeDesignAudits() : auditCode;
    return;
  }
  if (!fs.existsSync(DIST) || !fs.statSync(DIST).isDirectory()) {
    throw new Error(`dist not found at ${DIST} — run npm run strangler:build:production-like first`);
  }

  const server = await startServer();
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  console.log(`Interactive audit local dist server: ${baseUrl}`);
  let auditCode = 1;
  try {
    auditCode = await runInteractiveContracts(baseUrl);
  } finally {
    await closeServer(server);
  }
  process.exitCode = auditCode === 0 ? await runHomeDesignAudits() : auditCode;
})().catch((error) => {
  console.error('FATAL', error);
  process.exitCode = 1;
});
