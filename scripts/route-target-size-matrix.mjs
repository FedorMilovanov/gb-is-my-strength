#!/usr/bin/env node
// Route quality matrix — overflow, page errors and WCAG 2.2 AA 2.5.8 target size.
//
// A reasoned slice, not a combinatorial sweep: the routes that carry real
// interactive chrome and content, at the two widths where the layout switches
// (768 tablet portrait, 1024 tablet landscape, touch enabled).
//
// ── What "overflow" means here, and why `ovf === 0` alone was not enough ────
//
// The original gate was `documentElement.scrollWidth - clientWidth === 0`. That
// is the right test for a page that scrolls sideways, and it is not vacuous:
// `html { overflow-x: clip }` does NOT hide content from `scrollWidth`
// (measured: clip 2000 vs 980; visible 2000 vs 980). So the check stays, hard,
// unchanged in strictness.
//
// It is, however, incomplete, and the previous version said so in the weakest
// possible way — a route-specific note excusing /rodosloviye/ by name. Two
// things hid behind that note:
//
//   1. Content can be cut off without the document ever scrolling. With
//      `overflow-x: clip` on the root, an element that runs past the right edge
//      is silently clipped: `scrollWidth == clientWidth`, the gate is green, and
//      part of a control is unreachable. That is a real defect class, and this
//      file now measures it instead of excusing it: every control whose visible
//      area is under 98% is classified — reachable through a scrollable
//      ancestor, inside a pan container, not user-visible, or clipped.
//   2. Elements wider than the viewport are not the same set as elements that
//      run past it. The old counter (rect.width > clientWidth) missed a narrow
//      element that starts near the right edge and ends beyond it.
//
// Clipping that is already known is recorded in a baseline file, not silently
// tolerated: a clip that is NOT in the baseline fails the gate, and a baseline
// entry that no longer clips is reported so the debt cannot rot. That keeps the
// gate strict for regressions while the owner decides the layout question
// (see `audit/clipped-controls-baseline.json` for the live entries).
//
// Target size is classified the way 2.5.8 works — by size, by the inline-text
// exemption, or by the spacing exception (the 24 px circle centred on a target
// must not intersect another target). Reporting "8 small targets" without that
// classification turns healthy pages into fake defects; measured here, all the
// small ones were inline links or 44 px apart.
//
// Usage:
//   node scripts/route-target-size-matrix.mjs
//   MATRIX_BASE=http://127.0.0.1:8911 GB_MATRIX_ENGINE=webkit node scripts/route-target-size-matrix.mjs
//   MATRIX_CLIPPING_BASELINE=audit/clipped-controls-baseline.json node scripts/...
//
// Exits non-zero on a non-2xx route, real horizontal overflow, an unbaselined
// clipped control, a page error, or a target that fails all three 2.5.8 routes
// at once.

import fs from 'node:fs';
import { chromium, webkit } from 'playwright';
import { resolveBase } from './lib/dist-static-server.mjs';

const { base: BASE, mode: BASE_MODE } = await resolveBase(['MATRIX_BASE', 'AUDIT_BASE']);
const ENGINE = process.env.GB_MATRIX_ENGINE || 'webkit';
const ROUTES = String(
  process.env.MATRIX_ROUTES ||
    '/,/articles/dzhon-gill-chast-2-uchenyi/,/rodosloviye/,/map/,/karty/,/izbrannoe/,/nagornaya/,/nagornaya/chast-5/',
)
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean);
const VIEWPORTS = [
  // The 390 px coarse profile was missing, and it is the only one that can catch
  // the class of defect the nagornaya series had (a menu trigger below the touch
  // floor at phone width). 768 and 1024 stay: they cover tablet chrome and the
  // horizontal-overflow regression that motivated this file.
  { width: 390, height: 844, touch: true },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];

// Width profiles, decided by measurement rather than by adding every phone.
// With the same build and engine, document overflow is 0 at 320/360/375/390/412/430
// on /, /map/ and /rodosloviye/, and controls extending past the viewport are
// 375: 2/14/1, 390: 2/14/1, 412: 2/14/1, 430: 2/14/1 — the interval is flat, so one
// representative is enough. 360 differs from 390 only by having FEWER cut controls
// (rodosloviye 0 vs 1), so it hides nothing; 320 differs on / (3 vs 2) and is the
// supported floor, so it is the one width worth paying for. That is why the default
// stays at three viewports and the extra band is opt-in:
//   MATRIX_WIDTH_PROFILE=extended adds 320/360/375/412/430 for a release sweep.
const VIEWPORT_PROFILE = process.env.MATRIX_WIDTH_PROFILE || 'default';
const FULL_WIDTHS = [
  { width: 320, height: 844, touch: true },
  { width: 360, height: 844, touch: true },
  { width: 375, height: 844, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 412, height: 844, touch: true },
  { width: 430, height: 844, touch: true },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];

const BASELINE_PATH = process.env.MATRIX_CLIPPING_BASELINE || 'audit/clipped-controls-baseline.json';
const CLIP_TOLERANCE = Number(process.env.MATRIX_CLIP_TOLERANCE || 2);
const CLIP_MIN_FRACTION = Number(process.env.MATRIX_CLIP_MIN_FRACTION || 0.98);

// Pan containers: regions the product pans by gesture instead of scroll. They are
// an explicit allowlist, not a route name, because the reason content can be
// wider than the viewport is a property of the widget, not of the URL.
const PAN_CONTAINERS = '.react-flow, .react-flow__viewport, [data-pan-container], [data-atlas-canvas]';

function loadBaseline(file) {
  if (!fs.existsSync(file)) return { entries: [], file: null };
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
  for (const entry of entries) {
    if (!entry.route || !Number.isFinite(entry.width) || !entry.selector || !entry.reason) {
      throw new Error(`baseline entry needs route, width, selector and reason: ${JSON.stringify(entry)}`);
    }
    // Two kinds of recorded debt, never mixed: a control that is clipped, and a
    // control that fails 2.5.8 on both of its routes (size and spacing). An
    // entry only excuses the check it names.
    if (entry.kind != null && entry.kind !== 'clip' && entry.kind !== 'aa-size') {
      throw new Error(`baseline entry kind must be "clip" or "aa-size": ${JSON.stringify(entry)}`);
    }
  }
  return { entries, file };
}

const baseline = loadBaseline(BASELINE_PATH);
const baselineKey = (route, width, selector, kind = 'clip') => `${kind}|${route}|${width}|${selector}`;
const baselined = new Map(baseline.entries.map((e) => [baselineKey(e.route, e.width, e.selector, e.kind || 'clip'), e]));
const matchedBaseline = new Set();

if (VIEWPORT_PROFILE === 'extended') {
  console.log('[route-matrix] width profile: extended (320/360/375/390/412/430/768/1024)');
}

const engines = { chromium, webkit };
const engine = engines[ENGINE];
if (!engine) {
  console.error(`[route-matrix] unknown engine ${ENGINE}`);
  process.exit(1);
}

const launchOptions = { headless: true, args: ENGINE === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] };
const explicitExecutable = process.env[`GB_${ENGINE.toUpperCase()}_EXECUTABLE`];
if (explicitExecutable) {
  launchOptions.executablePath = explicitExecutable;
  launchOptions.env = { ...process.env };
}

let browser;
try {
  browser = await engine.launch(launchOptions);
} catch (error) {
  console.error(`[route-matrix] cannot launch ${ENGINE}: ${String(error).split('\n')[0]}`);
  process.exit(1);
}

const rows = [];
const newClips = [];
const newAaFailures = [];
for (const profile of (VIEWPORT_PROFILE === 'extended' ? FULL_WIDTHS : VIEWPORTS)) {
  const { touch = true, ...viewport } = profile;
  const context = await browser.newContext({
    viewport,
    locale: 'ru-RU',
    hasTouch: touch,
    // isMobile makes WebKit honour the meta viewport and the coarse-pointer
    // media queries the phone chrome depends on; without it a 390 px context is
    // just a narrow desktop window and the coarse CSS is never exercised.
    isMobile: touch,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 80)));
  await page.route('**/*', (request) =>
    new URL(request.request().url()).hostname === new URL(BASE).hostname ? request.continue() : request.abort(),
  );
  for (const route of ROUTES) {
    errors.length = 0;
    try {
      const started = Date.now();
      const response = await page.goto(BASE + route, { waitUntil: 'load', timeout: 45000 });
      const loadMs = Date.now() - started;
      await page.waitForTimeout(700);
      const metrics = await page.evaluate(({ tolerance, minFraction, panContainers }) => {
        const doc = document.documentElement;
        // Control set = rendered interactive elements, which is the definition the
        // canonical harness uses. An earlier version of this file also dropped
        // anything under [inert]/[hidden]/[aria-hidden=true] and anything with
        // visibility:hidden or opacity:0, which is why the same pages reported 25/24/24
        // controls here and 36/33 in CI — a different denominator silently made the
        // numbers incomparable. Those elements are now COUNTED AND NAMED separately
        // instead of disappearing: an aria-hidden button is still a button, and if it
        // is reachable by keyboard it is a defect the control set must not swallow.
        const rendered = (element) => !!element.getClientRects().length;
        // inert is checked first because it is the one attribute here with a spec
        // guarantee: an inert subtree cannot take focus at all. Reporting
        // "aria-hidden" for an inert panel would describe the symptom, not the cause.
        const hiddenReason = (element) => {
          const node = element.closest('[inert],[hidden],[aria-hidden="true"]');
          if (!node) return null;
          if (node.hasAttribute('inert')) return 'inert';
          if (node.hasAttribute('hidden')) return 'hidden';
          return 'aria-hidden';
        };
        const reachableHorizontally = (element) => {
          let node = element.parentElement;
          while (node) {
            const style = getComputedStyle(node);
            if (/auto|scroll/.test(style.overflowX)) return 'scrollable-ancestor';
            if (node.matches?.(panContainers)) return 'pan-container';
            node = node.parentElement;
          }
          return null;
        };

        const interactive = [...document.querySelectorAll('button,[role=button],a[href],input,select')].filter(rendered);
        const controls = interactive.filter((element) => !hiddenReason(element));
        const excludedControls = interactive
          .filter((element) => hiddenReason(element))
          .map((element) => {
            const holder = element.closest('[inert],[hidden],[aria-hidden="true"]');
            return {
              reason: hiddenReason(element),
              label: (element.getAttribute('aria-label') || element.textContent || element.tagName).trim().slice(0, 24),
              // `tabIndex >= 0` is not evidence of reachability (50 Tab presses on
              // /, /map/ and /rodosloviye/ never landed inside an aria-hidden
              // subtree). Asking the engine is: focus it and see whether it sticks.
              // That single fact distinguishes "inert, correctly unreachable" from
              // "aria-hidden but still focusable", which is a real 4.1.2 defect.
              focusable: (() => {
                const previous = document.activeElement;
                try {
                  element.focus({ preventScroll: true });
                  const took = document.activeElement === element;
                  element.blur?.();
                  if (previous && previous !== document.body && typeof previous.focus === 'function') {
                    previous.focus({ preventScroll: true });
                  }
                  return took;
                } catch {
                  return false;
                }
              })(),
              holder: holder
                ? `${holder.tagName.toLowerCase()}${holder.id ? `#${holder.id}` : holder.className ? `.${String(holder.className).trim().split(/\s+/)[0]}` : ''}`
                : null,
            };
          });
        const boxes = controls.map((control) => {
          const rect = control.getBoundingClientRect();
          return {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
            w: rect.width,
            h: rect.height,
            inline: !!control.closest('p,li,figcaption') && getComputedStyle(control).display === 'inline',
            label: (control.getAttribute('aria-label') || control.textContent || control.tagName).trim().slice(0, 18),
            selector: control.id ? `#${control.id}` : (control.classList && control.classList[0] ? `.${control.classList[0]}` : control.tagName.toLowerCase()),
            // A failure has to name itself: a bare count sends the next person
            // hunting through the DOM for a defect the gate already found.
            path: (() => {
              const parts = [];
              let node = control;
              for (let depth = 0; node && depth < 4; depth += 1) {
                parts.unshift(node.id ? `#${node.id}` : `${node.tagName.toLowerCase()}${node.classList && node.classList[0] ? `.${node.classList[0]}` : ''}`);
                node = node.parentElement;
              }
              return parts.join(' > ');
            })(),
          };
        });
        const small = boxes.filter((box) => Math.min(box.w, box.h) < 24);
        const aaFailureDetail = [];
        for (const box of small) {
          if (box.inline) continue;
          let nearest = Infinity;
          for (const other of boxes) {
            if (other === box) continue;
            const distance = Math.hypot(other.x - box.x, other.y - box.y);
            if (distance < nearest) nearest = distance;
          }
          if (nearest < 24) {
            aaFailureDetail.push({
              size: `${Math.round(box.w)}x${Math.round(box.h)}`,
              nearest: Math.round(nearest),
              label: box.label,
              path: box.path,
              selector: box.selector,
            });
          }
        }
        const aaFailures = aaFailureDetail.length;

        // Every element that runs past the viewport, classified. Not a gate on
        // its own; it explains what the scroll check cannot see.
        let beyondViewport = 0;
        let beyondReachable = 0;
        let beyondHidden = 0;
        // A control that is visible, intersects the viewport and is still cut
        // off: this is the defect class `ovf === 0` cannot report.
        const clippedControls = [];
        for (const control of controls) {
          const rect = control.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const visibleWidth = Math.min(rect.right, doc.clientWidth) - Math.max(rect.left, 0);
          const visibleHeight = Math.min(rect.bottom, doc.clientHeight) - Math.max(rect.top, 0);
          const outsideHorizontally = rect.right > doc.clientWidth + tolerance || rect.left < -tolerance;
          if (!outsideHorizontally) continue;
          beyondViewport += 1;
          if (visibleWidth <= 0 || visibleHeight <= 0) {
            // Fully off-screen: hidden UI (skip links, drawers), not clipped content.
            beyondHidden += 1;
            continue;
          }
          const reach = reachableHorizontally(control);
          if (reach) {
            beyondReachable += 1;
            continue;
          }
          const fraction = (visibleWidth * visibleHeight) / (rect.width * rect.height);
          if (fraction < minFraction) {
            const identity = control.id
              ? `#${control.id}`
              : `${control.tagName.toLowerCase()}${(typeof control.className === 'string' && control.className.trim()
                ? `.${control.className.trim().split(/\s+/)[0]}`
                : '')}`;
            clippedControls.push({
              selector: identity,
              visibleFraction: Math.round(fraction * 1000) / 1000,
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              label: (control.getAttribute('aria-label') || control.textContent || '').trim().slice(0, 24),
            });
          }
        }

        // `documentElement.scrollWidth` alone is blind on this site: both html and
        // body clip overflow-x, so the root only ever sees body's own box and the
        // difference is structurally 0. Verified with a positive control — a
        // synthetic 2000 px block reports doc=0 but body=1232. `clip` does not hide
        // content from scrollWidth, only from the box the parent measures, so
        // reading body as well restores the real number without unclipping anything.
        // Content cut off inside a clipping container is invisible to both
        // scrollWidth readings: a child of `overflow:hidden` never grows its
        // ancestor's scroll box. This scan names that class. It is a report, not a
        // gate — there is no baseline for it yet, and a report that is honest about
        // being a report is worth more than a gate invented to make it green.
        const nestedCut = [];
        for (const element of document.querySelectorAll('body *')) {
          const cut = element.scrollWidth - element.clientWidth;
          if (cut <= 2) continue;
          const style = getComputedStyle(element);
          if (style.overflowX !== 'hidden' && style.overflowX !== 'clip') continue;
          if (element.matches(panContainers)) continue;
          // Visually-hidden utilities clip on purpose. Counting them buries the two
          // real containers among a dozen sr-only labels, which is how a report
          // stops being read.
          const rect = element.getBoundingClientRect();
          const srOnly = (rect.width <= 1 && rect.height <= 1) ||
            /(^|\s)sr-only(\s|$)/.test(String(element.className || '')) ||
            /inset\(50%\)|rect\(0(px)?,? ?0(px)?,? ?0(px)?,? ?0(px)?\)/.test(style.clipPath + ' ' + style.clip);
          if (srOnly) continue;
          const text = (element.textContent || '').trim().length > 20;
          const control = !!element.querySelector('button,[role=button],a[href],input,select');
          if (!text && !control) continue;
          nestedCut.push({
            selector: element.id
              ? `#${element.id}`
              : `${element.tagName.toLowerCase()}${typeof element.className === 'string' && element.className.trim() ? `.${element.className.trim().split(/\s+/)[0]}` : ''}`,
            cut,
            text,
            control,
            overflowY: style.overflowY,
          });
          if (nestedCut.length >= 60) break;
        }

        const overflowByDoc = doc.scrollWidth - doc.clientWidth;
        const overflowByBody = document.body ? document.body.scrollWidth - document.body.clientWidth : 0;

        return {
          ovf: Math.max(overflowByDoc, overflowByBody),
          ovfDoc: overflowByDoc,
          ovfBody: overflowByBody,
          controls: controls.length,
          small: small.length,
          aaFailures,
          aaFailureDetail,
          beyondViewport,
          beyondReachable,
          beyondHidden,
          clippedControls,
          excludedControls,
          nestedCut,
          h1: (document.querySelector('h1') || {}).textContent?.trim().slice(0, 40) || null,
        };
      }, { tolerance: CLIP_TOLERANCE, minFraction: CLIP_MIN_FRACTION, panContainers: PAN_CONTAINERS });

      for (const clip of metrics.clippedControls) {
        const key = baselineKey(route, viewport.width, clip.selector);
        const known = baselined.get(key);
        if (known) {
          matchedBaseline.add(key);
          clip.baseline = known;
        } else {
          newClips.push({ route, width: viewport.width, ...clip });
        }
      }

      const newAa = [];
      for (const failure of metrics.aaFailureDetail) {
        const key = baselineKey(route, viewport.width, failure.selector, 'aa-size');
        const known = baselined.get(key);
        if (known) {
          matchedBaseline.add(key);
          failure.baseline = known;
        } else {
          newAa.push({ route, width: viewport.width, ...failure });
        }
      }
      metrics.aaFailures = newAa.length;
      newAaFailures.push(...newAa);
      const ok =
        !!response &&
        response.status() === 200 &&
        metrics.ovf === 0 &&
        errors.length === 0 &&
        metrics.aaFailures === 0 &&
        metrics.clippedControls.every((clip) => clip.baseline);
      if (!ok) process.exitCode = 1;
      const clipNote = metrics.clippedControls.length
        ? ` | clipped controls ${metrics.clippedControls.length}${metrics.clippedControls.every((c) => c.baseline) ? ' (all baselined)' : ' (NEW)'}`
        : '';
      const ovfNote = metrics.ovfDoc !== metrics.ovfBody ? ` (doc ${metrics.ovfDoc} / body ${metrics.ovfBody})` : '';
      console.log(
        `${ok ? 'OK  ' : 'FAIL'} ${viewport.width}px ${route} | ${response?.status()} ${loadMs}ms | overflow ${metrics.ovf}${ovfNote} | controls ${metrics.controls} | small ${metrics.small} (AA fail ${metrics.aaFailures}) | errors ${errors.length}${clipNote}`,
        ...(metrics.aaFailureDetail.length
          ? metrics.aaFailureDetail.map((item) => (item.baseline
            ? `       known ${item.size} at ${item.nearest}px from its nearest neighbour: "${item.label}" — ${item.baseline.reason}`
            : `       AA 2.5.8 ${item.size} at ${item.nearest}px from its nearest neighbour: "${item.label}" — ${item.path}`))
          : []),
      );
      for (const clip of metrics.clippedControls) {
        const tag = clip.baseline ? 'known' : 'NEW  ';
        console.log(
          `       ${tag} ${clip.selector} ${Math.round(clip.visibleFraction * 100)}% visible (${clip.left}..${clip.right})${clip.baseline ? ` — ${clip.baseline.reason}` : ''}`,
        );
      }
      // The control set is now the canonical definition; say so when the two
      // definitions disagree, or the denominator silently changes between runs.
      if (metrics.excludedControls.length) {
        const byReason = metrics.excludedControls.reduce((acc, item) => {
          acc[item.reason] = (acc[item.reason] || 0) + 1;
          return acc;
        }, {});
        const focusable = metrics.excludedControls.filter((item) => item.focusable).length;
        const example = metrics.excludedControls.find((item) => item.focusable);
        console.log(
          `       rendered but outside the control set: ${metrics.excludedControls.length}` +
            ` (${Object.entries(byReason).map(([reason, count]) => `${reason} ${count}`).join(', ')}; ` +
            `${focusable ? `${focusable} CAN still take focus — aria-hidden subtree with a focusable control` : 'none of them can take focus'}` +
            `${example ? `, e.g. "${example.label}" in ${example.holder}` : ''})`,
        );
      }
      if (metrics.nestedCut.length) {
        console.log(
          `       clipped content inside containers (report, not a gate): ${metrics.nestedCut.length}` +
            ` — ${metrics.nestedCut.slice(0, 3).map((item) => `${item.selector} cut ${item.cut}px${item.control ? ' (contains controls)' : ''}`).join('; ')}`,
        );
      }
      rows.push({ width: viewport.width, route, status: response?.status(), loadMs, errors: [...errors], ...metrics });
    } catch (error) {
      process.exitCode = 1;
      console.log(`FAIL ${viewport.width}px ${route} | ${String(error).split('\n')[0].slice(0, 100)}`);
      rows.push({ width: viewport.width, route, error: String(error).split('\n')[0].slice(0, 100) });
    }
  }
  await context.close();
}

await browser.close();

const canvasRoutes = rows.filter((row) => row.beyondReachable > 0);
if (canvasRoutes.length) {
  const detail = canvasRoutes.map((row) => `${row.width}px ${row.route} ${row.beyondReachable}`).join(', ');
  console.log(
    `\nNote: content wider than the viewport, verified reachable through a scrollable ancestor or pan container (not document overflow): ${detail}.`,
  );
}

const nestedCutRows = rows.filter((row) => Array.isArray(row.nestedCut) && row.nestedCut.length > 0);
if (nestedCutRows.length) {
  const total = nestedCutRows.reduce((sum, row) => sum + row.nestedCut.length, 0);
  const withControls = nestedCutRows.flatMap((row) => row.nestedCut.filter((item) => item.control)).length;
  console.log(
    `\nClipped content that no document-level scrollWidth can see: ${total} container(s) over ${nestedCutRows.length} row(s)` +
      `${withControls ? `, ${withControls} of them containing interactive controls` : ''}.`,
  );
  if (process.env.MATRIX_GATE_NESTED === '1' && total > 0) {
    console.error('[route-matrix] MATRIX_GATE_NESTED=1 and clipped content exists — failing by request');
    process.exitCode = 1;
  }
}

const staleBaseline = [...matchedBaseline].length
  ? baseline.entries.filter((entry) => !matchedBaseline.has(baselineKey(entry.route, entry.width, entry.selector, entry.kind || 'clip')))
  : baseline.entries;
if (staleBaseline.length) {
  console.log('\nBaseline entries that no longer apply (remove them so the debt cannot rot):');
  for (const entry of staleBaseline) console.log(`  - ${entry.route} @${entry.width} ${entry.selector} (${entry.kind || 'clip'})`);
}

if (newAaFailures.length) {
  console.error(`\n[route-matrix] ${newAaFailures.length} unbaselined 2.5.8 failure(s):`);
  for (const failure of newAaFailures) {
    console.error(`  - ${failure.route} @${failure.width}px ${failure.size} at ${failure.nearest}px from its nearest neighbour "${failure.label}" — ${failure.path}`);
  }
  console.error('  A target under 24x24 CSS px that is also closer than 24 px to a neighbour fails');
  console.error('  both routes of WCAG 2.5.8. Fix the target, or record the debt in ' + BASELINE_PATH + ' with kind "aa-size" and a reason.');
}

if (newClips.length) {
  console.error(`\n[route-matrix] ${newClips.length} unbaselined clipped control(s):`);
  for (const clip of newClips) {
    console.error(`  - ${clip.route} @${clip.width}px ${clip.selector} ${Math.round(clip.visibleFraction * 100)}% visible (${clip.left}..${clip.right}) "${clip.label}"`);
  }
  console.error('  A control that is visible but cut off is unreachable when the root clips overflow:');
  console.error('  fix the layout, or record the debt in ' + BASELINE_PATH + ' with a reason and a date.');
}

if (!process.exitCode) console.log('\n[route-matrix] PASS');
