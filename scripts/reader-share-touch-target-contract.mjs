#!/usr/bin/env node
// Selection share popup — touch target certification.
//
// Guards the coarse-pointer fix for #selection-share-popup .ss-btn. The base
// rule is `#selection-share-popup .ss-btn` (1,1,0); a coarse-pointer rule must
// therefore also be ID-scoped or it is dead code. Before the fix the popup
// stayed 36x36 on real touch devices while matchMedia('(pointer:coarse)') was
// true.
//
// ── Why this file distinguishes three outcomes ──────────────────────────────
//
// The first version of this contract could pass without ever testing the thing
// it exists to test: if the popup refused to open on the touch profile, the
// scenario was reported as SKIP and the overall verdict stayed PASS as long as
// some other scenario measured something. That is the worst possible failure
// mode for a touch-target contract — the touch half goes dark exactly when the
// popup is broken, and the gate stays green.
//
// So a scenario is now certified or it is not, and "not certified" is never
// quietly equal to "passed":
//
//   MANDATORY   every route x every requested viewport x every launched engine.
//               A mandatory scenario that produces no measurement is a FAILURE,
//               with the reason attached (no selectable text / popup not
//               mounted / popup mounted but not shown / driver error).
//   ALLOWED     routes listed in GB_SHARE_OPTIONAL_ROUTES, and engines that
//               cannot launch in this environment. Both are reported by name and
//               reason. Allowed skips never hide a mandatory gap: if no engine
//               certifies the mandatory set, the run is INCOMPLETE.
//   INCOMPLETE  nothing was certified (no engine could run). Separate exit code
//               so CI can tell "the popup is wrong" from "this box cannot drive
//               a browser".
//
// Exit codes: 0 PASS (optionally degraded), 1 FAIL, 2 INCOMPLETE.
//
// Usage:
//   node scripts/reader-share-touch-target-contract.mjs
//   GB_SHARE_BASE=http://127.0.0.1:8911 GB_SHARE_BROWSERS=webkit \
//     GB_SHARE_ROUTES=/rodosloviye/ node scripts/reader-share-touch-target-contract.mjs
//   GB_SHARE_OPTIONAL_ROUTES=/journal/ node scripts/...   # documented allowance
//
// Requires a built site (build:production-like) served over HTTP, and Playwright
// with at least one engine installed.
//
// IMPORTANT: this contract fails on a main that does not yet carry the fix, and
// that is the point. Land the CSS change (audit/patches/ss-btn-coarse-44.patch)
// and this file together, in that order; wiring it into a workflow before the
// fix lands will produce a red gate on every PR.

import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { resolveBase } from './lib/dist-static-server.mjs';

const { base: BASE, mode: BASE_MODE } = await resolveBase(['GB_SHARE_BASE', 'ATLAS_BASE', 'AUDIT_BASE']);
const BROWSERS = { chromium, webkit };

const NAMES = String(process.env.GB_SHARE_BROWSERS || 'chromium,webkit')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

const splitList = (value, fallback) =>
  String(value == null ? fallback : value)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

// A route with running text we can select without opening any menu.
const ROUTES = splitList(process.env.GB_SHARE_ROUTES, '/rodosloviye/');
// ── Why the default route is /rodosloviye/ and not an article ───────────────
//
// Measured 2026-12-28 (WebKit, 390 px, real drag over article prose):
//   /rodosloviye/                          selection -> #selection-share-popup, 4 .ss-btn
//   /articles/dzhon-gill-chast-2-uchenyi/  selection -> .gb-hl-selbar ("Цитата / Заметка"),
//                                          window.GBHighlights.libraryVersion = 2,
//                                          #selection-share-popup is never created
//
// Article pages load the highlighter, which owns selection on those routes; the
// share popup belongs to static prose pages. An article is therefore not a share
// scenario at all — the earlier default list was wrong, and this contract reported
// the mismatch as "popup not mounted" on every run. Extend the list with
// GB_SHARE_ROUTES for pages that do show the popup, and treat an article route as
// a highlighter scenario, not a share one.

// Routes where the popup legitimately cannot appear (no selectable prose).
// Empty by default: an allowance has to be argued for, not inherited.
const OPTIONAL_ROUTES = new Set(splitList(process.env.GB_SHARE_OPTIONAL_ROUTES, ''));

// Two different thresholds, and the contract must not blur them:
//   24 px — WCAG 2.2 AA 2.5.8, the accessibility floor nobody may go under;
//   44 px — this repository's own coarse-pointer standard for chrome controls.
// A control at 30 px meets the law and fails the house rule; a control at 20 px
// fails both. Reporting one number for both hides which conversation you are in.
const AA_MIN = 24;
const COARSE_MIN = Number(process.env.GB_SHARE_COARSE_MIN || 44); // GB touch floor for chrome controls
const FINE_SIZE = Number(process.env.GB_SHARE_FINE_SIZE || 36); // approved desktop geometry
const MIN_BUTTONS = Number(process.env.GB_SHARE_MIN_BUTTONS || 4); // copy + share targets

const VIEWPORTS = [
  { label: 'mobile-touch', width: 390, height: 844, touch: true },
  { label: 'desktop-fine', width: 1440, height: 900, touch: false },
];

const EXIT_PASS = 0;
const EXIT_FAIL = 1;
const EXIT_INCOMPLETE = 2;

console.log(`[share-touch] target ${BASE} (${BASE_MODE})`);

const failures = [];
const allowedSkips = [];
const degraded = [];
const certified = [];
const scenarios = []; // one row per mandatory scenario, certified or not

let assertions = 0;
function check(ok, message) {
  assertions += 1;
  if (!ok) failures.push(message);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${message}`);
}

// A bounded, escalating attempt to open the popup. A single 900 ms wait used to
// decide "unreachable"; a slow first paint then read as a contract failure and a
// genuinely broken popup read as a skip. Three attempts separate the two.
async function openPopup(page) {
  let diagnosis = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const probe = await page.evaluate(() => {
      const paragraphs = [...document.querySelectorAll('article p, main p')].filter(
        (p) => (p.textContent || '').trim().length > 40 && p.getClientRects().length,
      );
      if (paragraphs.length === 0) return { selected: false, reason: 'no selectable text' };
      const first = paragraphs[0];
      const last = paragraphs[Math.min(paragraphs.length - 1, 2)];
      const range = document.createRange();
      range.setStart(first.firstChild || first, 0);
      range.setEnd(last.firstChild || last, (last.textContent || '').length);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 180, clientY: 300 }));
      window.scrollBy(0, 1);
      window.scrollBy(0, -1);
      return { selected: true, reason: null };
    });

    await page.waitForTimeout(500 + attempt * 500);

    const state = await page.evaluate(() => {
      const popup = document.getElementById('selection-share-popup');
      if (!popup) return { mounted: false, visible: false, buttons: 0 };
      const rect = popup.getBoundingClientRect();
      const style = getComputedStyle(popup);
      return {
        mounted: true,
        visible: rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden',
        buttons: popup.querySelectorAll('.ss-btn').length,
      };
    });

    if (!probe.selected) {
      diagnosis = { state: 'unreachable', reason: probe.reason };
      continue; // no prose here: retrying cannot help, but the loop keeps one exit
    }
    if (state.visible && state.buttons > 0) return { opened: true, attempts: attempt, buttons: state.buttons };
    diagnosis = state.mounted
      ? { state: 'unreachable', reason: 'popup mounted but not shown' }
      : { state: 'unreachable', reason: 'popup not mounted' };
  }
  return { opened: false, ...diagnosis };
}

for (const name of NAMES) {
  const engine = BROWSERS[name];
  assert.ok(engine, `unknown browser ${name}`);
  let browser;
  try {
    const envExecutable = process.env[`GB_${name.toUpperCase()}_EXECUTABLE`];
    const launchOptions = { headless: true, args: name === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] };
    if (envExecutable) {
      launchOptions.executablePath = envExecutable;
      launchOptions.env = { ...process.env };
    }
    browser = await engine.launch(launchOptions);
  } catch (error) {
    const reason = String(error).split('\n')[0].slice(0, 90);
    allowedSkips.push({ kind: 'engine-unavailable', engine: name, reason });
    console.log(`SKIP ${name}: cannot launch here (${reason})`);
    continue;
  }

  let engineCertified = 0;
  try {
    for (const route of ROUTES) {
      for (const vp of VIEWPORTS) {
        const tag = `${name} ${vp.label} ${route}`;
        const mandatory = !OPTIONAL_ROUTES.has(route);
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: vp.touch,
          isMobile: vp.touch,
          locale: 'ru-RU',
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error).slice(0, 120)));
        try {
          const response = await page.goto(BASE + route, { waitUntil: 'load', timeout: 45000 });
          check(!!response && response.ok(), `${tag}: route served`);
          await page.waitForTimeout(700);

          const opened = await openPopup(page);
          if (!opened.opened) {
            const detail = `${tag}: popup did not open (${opened.reason || 'unknown'}${opened.attempts ? `, ${opened.attempts} attempts` : ', 3 attempts'})`;
            scenarios.push({ tag, mandatory, certified: false, reason: opened.reason });
            if (mandatory) {
              check(false, `${detail} — mandatory scenario not certified`);
            } else {
              allowedSkips.push({ kind: 'optional-route', tag, reason: opened.reason });
              console.log(`  SKIP ${detail} — route declared optional`);
            }
            continue;
          }

          const measured = await page.evaluate(() => {
            const popup = document.getElementById('selection-share-popup');
            const button = popup ? popup.querySelector('.ss-btn') : null;
            if (!button) return null;
            const rect = button.getBoundingClientRect();
            return {
              width: Math.round(rect.width * 10) / 10,
              height: Math.round(rect.height * 10) / 10,
              coarse: matchMedia('(pointer:coarse)').matches,
              buttons: popup.querySelectorAll('.ss-btn').length,
              actionsWidth: Math.round((popup.querySelector('.ss-actions') || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width),
              overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            };
          });
          if (!measured) {
            // Opened, then the button vanished: that is a failure, never a skip.
            scenarios.push({ tag, mandatory, certified: false, reason: 'popup opened without buttons' });
            check(false, `${tag}: popup opened but carried no .ss-btn — mandatory scenario not certified`);
            continue;
          }

          engineCertified += 1;
          scenarios.push({ tag, mandatory, certified: true });
          certified.push({ tag, ...measured });

          check(measured.coarse === vp.touch, `${tag}: pointer:coarse matches the touch profile (${measured.coarse})`);
          if (vp.touch) {
            const meetsAA = measured.width >= AA_MIN && measured.height >= AA_MIN;
            const meetsHouse = measured.width >= COARSE_MIN && measured.height >= COARSE_MIN;
            check(
              meetsAA,
              `${tag}: touch target ${measured.width}x${measured.height} >= ${AA_MIN}x${AA_MIN} (WCAG 2.2 AA 2.5.8 floor)`,
            );
            check(
              meetsHouse,
              `${tag}: touch target ${measured.width}x${measured.height} >= ${COARSE_MIN}x${COARSE_MIN} (repository coarse-pointer standard)` +
                (meetsAA && !meetsHouse ? ' — passes the law, fails the house rule' : ''),
            );
            check(measured.buttons >= MIN_BUTTONS, `${tag}: popup exposes ${measured.buttons} share controls (>= ${MIN_BUTTONS})`);
          } else {
            check(
              measured.width === FINE_SIZE && measured.height === FINE_SIZE,
              `${tag}: desktop geometry unchanged at ${measured.width}x${measured.height} (expected ${FINE_SIZE})`,
            );
            check(
              measured.width < COARSE_MIN,
              `${tag}: desktop geometry stays below the coarse floor (${measured.width} < ${COARSE_MIN})`,
            );
          }
          check(!measured.overflowX, `${tag}: no horizontal overflow with ${measured.buttons} buttons`);
          check(errors.length === 0, `${tag}: no page errors${errors.length ? ` (${errors.join(' | ')})` : ''}`);
        } catch (error) {
          scenarios.push({ tag, mandatory, certified: false, reason: 'driver error' });
          check(false, `${tag}: driver error — ${String(error).split('\n')[0].slice(0, 140)}`);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  if (engineCertified === 0) {
    degraded.push(`${name}: launched but certified no mandatory scenario`);
  }
}

const mandatoryScenarios = scenarios.filter((s) => s.mandatory);
const uncertified = mandatoryScenarios.filter((s) => !s.certified);

console.log('\n──────────────────────────────────────────────');
console.log(`scenarios: ${scenarios.length} (mandatory ${mandatoryScenarios.length}, certified ${mandatoryScenarios.length - uncertified.length})`);
if (allowedSkips.length) {
  for (const skip of allowedSkips) console.log(`allowed skip: ${skip.kind} ${skip.engine || skip.tag || ''} — ${skip.reason}`);
}
if (degraded.length) for (const note of degraded) console.log(`degraded: ${note}`);

// Order matters. A refused launch certifies nothing and produces no failures —
// that is INCOMPLETE. A popup that never opens produces failures too, and that
// is a FAIL of the product, never "this box cannot drive a browser".
if (failures.length > 0) {
  console.error(`\n[share-touch-target] FAIL — ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  if (uncertified.length) {
    console.error(`  ${uncertified.length} mandatory scenario(s) were never measured:`);
    for (const s of uncertified) console.error(`  - ${s.tag} (${s.reason})`);
  }
  process.exitCode = EXIT_FAIL;
} else if (uncertified.length > 0) {
  // Belt and braces: a scenario that was never measured can never produce a
  // failure, so the gap has to be reported here rather than inferred.
  console.error(`\n[share-touch-target] FAIL — ${uncertified.length} mandatory scenario(s) not certified`);
  for (const s of uncertified) console.error(`  - ${s.tag} (${s.reason})`);
  process.exitCode = EXIT_FAIL;
} else if (certified.length === 0) {
  console.error('\n[share-touch-target] INCOMPLETE — no engine could run, so nothing was certified (set GB_WEBKIT_EXECUTABLE or install an engine)');
  process.exitCode = EXIT_INCOMPLETE;
} else {
  const suffix = allowedSkips.length ? ` (${allowedSkips.length} allowed skip(s))` : '';
  console.log(`\n[share-touch-target] PASS — ${mandatoryScenarios.length}/${mandatoryScenarios.length} mandatory scenario(s) certified${suffix}`);
  process.exitCode = EXIT_PASS;
}
