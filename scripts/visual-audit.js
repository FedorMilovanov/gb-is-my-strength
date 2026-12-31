#!/usr/bin/env node
/**
 * Visual QA Agent — REAL bug finder using headless Chromium.
 * Every reported bug is backed by a screenshot in shots/.
 */
'use strict';

const fs = require('fs');
const path = require('path');

process.env.PLAYWRIGHT_BROWSERS_PATH =
  process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.HOME || process.cwd(), '.cache', 'ms-playwright');

const { chromium } = require('playwright');
const { collectRuntimeFindings } = require('./lib/visual-audit-console-classification.cjs');

const SHOTS = path.join(__dirname, '..', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const URLS = [
  '/',
  '/about/',
  '/articles/',
  '/biografii/',
  '/hard-texts/',
  '/pastor-series/',
  '/articles/20-antisovetov-pastoru/',
  '/articles/dzhon-gill-istoricheskiy-kontekst/',
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/dzhon-gill-chast-2-uchenyi/',
  '/articles/dzhon-gill-chast-3-nasledie/',
  '/articles/dzhon-gill-chast-4-ekzeget/',
  '/articles/dzhon-gill-spravochnik/',
  '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/',
  '/articles/kod-da-vinchi/',
  '/articles/krajne-li-isporcheno-serdce/',
  '/articles/rimlyanam-7-veruyushchiy-ili-neveruyushchiy/',
  '/nagornaya/',
  '/nagornaya/seriya/',
  '/nagornaya/istochniki/',
  '/nagornaya/nakhodki/',
  '/nagornaya/chast-1/',
  '/nagornaya/chast-2/',
  '/nagornaya/chast-3/',
  '/nagornaya/chast-4/',
  '/nagornaya/chast-5/',
  '/404.html',
];
const BASE = (process.env.AUDIT_BASE || 'http://127.0.0.1:8080').replace(/\/$/, '');
const ENVIRONMENT_CONTEXT = {
  runner: process.env.GITHUB_ACTIONS === 'true' ? 'github-actions' : 'local-or-other',
  ci: process.env.CI === 'true',
  baseUrl: BASE,
  browser: 'chromium',
};

const VIEWPORTS = [
  { name: 'mobile',  width: 375,  height: 812 },
  { name: 'desktop', width: 1440, height: 900 },
];

const bugs = [];
const stats = { pages: 0, screenshots: 0, consoleErrors: 0, networkErrors: 0, requestFailures: 0 };

function sanitize(s) {
  return s.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '') || 'root';
}

async function auditPage(browser, urlPath, vp) {
  const url = BASE + urlPath;
  const tag = `${sanitize(urlPath)}__${vp.name}`;
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    bypassCSP: true,
    userAgent:
      'Mozilla/5.0 (compatible; VisualAuditBot/1.0; +https://arena.ai/)',
  });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const networkErrors = [];
  const failedRequests = [];
  let documentStatus = null;

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const location = msg.location();
      consoleErrors.push({
        message: msg.text(),
        sourceUrl: location.url || '',
        line: location.lineNumber || 0,
        column: location.columnNumber || 0,
      });
    }
  });
  page.on('pageerror', (err) => consoleErrors.push({
    message: 'PAGE_ERROR: ' + err.message,
    sourceUrl: '',
    line: 0,
    column: 0,
  }));
  page.on('requestfailed', (request) => {
    failedRequests.push({
      url: request.url(),
      resourceType: request.resourceType(),
      errorText: request.failure()?.errorText || 'unknown',
    });
  });
  page.on('response', (resp) => {
    const s = resp.status();
    if (s >= 400 && s !== 304) {
      const u = resp.url();
      networkErrors.push(`${s} ${u}`);
    }
  });

  try {
    const resp = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    documentStatus = resp?.status() ?? null;
    if (!resp || !resp.ok()) {
      bugs.push({
        severity: 'HIGH',
        page: urlPath,
        viewport: vp.name,
        kind: 'page-status',
        detail: `Response ${resp ? resp.status() : 'null'} for ${url}`,
      });
    }
    // wait for fonts/lazy content
    await page.waitForTimeout(2000);

    // ── CHECKS ───────────────────────────────────────────
    const findings = await page.evaluate(() => {
      const out = {
        hOverflow: null,
        brokenImgs: [],
        badText: [],
        ambientPhrases: 0,
        fcControlsH: null,
        bioCoverMissing: false,
        invisibleText: [],
        emptyHeadings: [],
        ariaIssues: [],
        bigImgs: [],
        offscreenLinks: [],
      };

      // horizontal overflow
      const docW = document.documentElement.scrollWidth;
      const winW = window.innerWidth;
      if (docW - winW > 2) {
        // find the offending elements
        const offenders = [];
        document.querySelectorAll('body *').forEach((el) => {
          if (offenders.length >= 5) return;
          const r = el.getBoundingClientRect();
          if (r.right > winW + 2 && r.width < winW + 200 && r.width > 10) {
            const cs = getComputedStyle(el);
            if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return;
            offenders.push({
              tag: el.tagName.toLowerCase(),
              id: el.id || '',
              cls: (el.className && el.className.toString && el.className.toString().slice(0, 80)) || '',
              right: Math.round(r.right),
              width: Math.round(r.width),
            });
          }
        });
        out.hOverflow = { docW, winW, offenders };
      }

      // broken images (loaded === false or naturalWidth === 0 once complete)
      document.querySelectorAll('img').forEach((img) => {
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) {
          out.brokenImgs.push({
            src: img.currentSrc || img.src,
            alt: img.alt || '',
          });
        }
        // catastrophically oversized
        if (img.naturalWidth > 3000 && img.getBoundingClientRect().width < 800) {
          out.bigImgs.push({
            src: (img.currentSrc || img.src).slice(0, 120),
            natural: img.naturalWidth,
            rendered: Math.round(img.getBoundingClientRect().width),
          });
        }
      });

      // bad text "undefined" / "NaN" / "[object Object]" in visible text
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const t = n.nodeValue;
        if (!t || t.trim().length < 3) continue;
        if (/\b(undefined|NaN|\[object Object\])\b/.test(t)) {
          const p = n.parentElement;
          if (!p) continue;
          const cs = getComputedStyle(p);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          out.badText.push({
            tag: p.tagName.toLowerCase(),
            sample: t.trim().slice(0, 120),
          });
          if (out.badText.length >= 5) break;
        }
      }

      // invisible text: same color as background, opacity 0, etc.
      function rgbToArr(s) {
        const m = s.match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        return m[1].split(',').map((x) => parseFloat(x));
      }
      const SEEN = new WeakSet();
      document.querySelectorAll('h1,h2,h3,h4,p,a,li,span,button').forEach((el) => {
        if (out.invisibleText.length >= 5) return;
        if (SEEN.has(el)) return;
        SEEN.add(el);
        const txt = (el.innerText || '').trim();
        if (!txt || txt.length < 4) return;
        if (el.closest('[aria-hidden="true"]')) return;
        if (el.classList.contains('article-topnav-title') && !el.closest('.article-topnav.title-visible')) return;
        const r = el.getBoundingClientRect();
        if (r.width < 5 || r.height < 5) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        if (parseFloat(cs.opacity) === 0) {
          const cls = (el.className || '').toString();
          if (/\b(h-)?reveal\b/.test(cls) && (r.top > window.innerHeight || r.bottom < 0)) return;
          out.invisibleText.push({ tag: el.tagName.toLowerCase(), cls: cls.slice(0,60), why: 'opacity:0', txt: txt.slice(0,60) });
          return;
        }
        const c = rgbToArr(cs.color);
        // walk up to find effective bg; skip image/gradient-backed heroes because
        // this lightweight audit cannot model background images or pseudo overlays.
        let bg = null;
        let hasPaintedBackdrop = false;
        let cur = el;
        while (cur && cur !== document.documentElement) {
          const curStyle = getComputedStyle(cur);
          if (curStyle.backgroundImage && curStyle.backgroundImage !== 'none') {
            hasPaintedBackdrop = true;
            break;
          }
          const b = rgbToArr(curStyle.backgroundColor);
          if (b && (b[3] === undefined || b[3] > 0.5)) { bg = b; break; }
          cur = cur.parentElement;
        }
        if (hasPaintedBackdrop || !c || !bg) return;
        const dr = Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]);
        if (dr < 30) {
          out.invisibleText.push({ tag: el.tagName.toLowerCase(), cls: (el.className||'').toString().slice(0,60), why: 'low-contrast', color: cs.color, bg: 'rgb('+bg.slice(0,3).join(',')+')', txt: txt.slice(0,60) });
        }
      });

      // empty headings
      document.querySelectorAll('h1,h2,h3').forEach((h) => {
        if (out.emptyHeadings.length >= 5) return;
        if (!(h.innerText || '').trim()) {
          const cs = getComputedStyle(h);
          if (cs.display === 'none') return;
          out.emptyHeadings.push({ tag: h.tagName.toLowerCase(), id: h.id || '' });
        }
      });

      // aria issues: links with no accessible name
      document.querySelectorAll('a').forEach((a) => {
        if (out.ariaIssues.length >= 5) return;
        const cs = getComputedStyle(a);
        const r = a.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
        if (r.width < 2 || r.height < 2) return;
        const name = (a.innerText || a.getAttribute('aria-label') || a.getAttribute('title') || '').trim();
        if (!name) {
          const hasImg = a.querySelector('img[alt]');
          const hasSvg = a.querySelector('svg');
          if (!hasImg && !hasSvg) {
            out.ariaIssues.push({ href: (a.getAttribute('href')||'').slice(0,80), why: 'visible link has no accessible name' });
          }
        }
      });


      // ── REGRESSION GUARDS ─────────────────────────────
      // 1. Ambient phrases (home page only)
      // The current homepage renders the native ambient layer as
      // .h-ambient-word; retain .h-phrase for legacy layouts during migration.
      const phrases = document.querySelectorAll('.h-ambient-word, .h-phrase');
      out.ambientPhrases = phrases.length;

      // 2. FC controls height (must be compact pill, < 100px)
      const fc = document.getElementById('gbFloatingControls');
      if (fc) out.fcControlsH = Math.round(fc.getBoundingClientRect().height);

      // 3. bio-cover on gill chast-1 (only check if on that page)
      if (location.pathname.includes('dzhon-gill-chast-1')) {
        out.bioCoverMissing = !document.querySelector('.bio-cover, .gbs2-current-cover, .gbs2-mobile-head img, .gbs-rail-card[aria-current="page"], .gbs-rail-card.is-current');
      }

      return out;
    });

    // record findings
    if (findings.hOverflow) {
      bugs.push({
        severity: 'HIGH',
        page: urlPath,
        viewport: vp.name,
        kind: 'horizontal-overflow',
        detail: `docW=${findings.hOverflow.docW} > winW=${findings.hOverflow.winW}; offenders=${JSON.stringify(findings.hOverflow.offenders)}`,
      });
    }
    findings.brokenImgs.forEach((b) =>
      bugs.push({ severity: 'HIGH', page: urlPath, viewport: vp.name, kind: 'broken-image', detail: `src=${b.src} alt="${b.alt}"` })
    );
    findings.badText.forEach((b) =>
      bugs.push({ severity: 'HIGH', page: urlPath, viewport: vp.name, kind: 'bad-text', detail: `${b.tag}: ${b.sample}` })
    );
    // Regression guard bugs
    if (urlPath === '/' && findings.ambientPhrases === 0) {
      bugs.push({ severity: 'CRITICAL', page: urlPath, viewport: vp.name, kind: 'ambient-phrases-missing',
        detail: 'Home page ambient phrases (names of God) count = 0 — guard failed!' });
    }
    if (findings.fcControlsH !== null) {
      if (vp.width < 900 && findings.fcControlsH > 110) {
        bugs.push({ severity: 'HIGH', page: urlPath, viewport: vp.name, kind: 'fc-controls-too-tall',
          detail: `Mobile floating controls height=${findings.fcControlsH}px, expected ≤ 110px (compact horizontal pill)` });
      } else if (vp.width >= 900 && findings.fcControlsH > 250) {
        bugs.push({ severity: 'HIGH', page: urlPath, viewport: vp.name, kind: 'fc-controls-too-tall',
          detail: `Desktop floating controls height=${findings.fcControlsH}px, expected ≤ 250px (compact vertical cluster)` });
      }
    }
    if (findings.bioCoverMissing) {
      bugs.push({ severity: 'HIGH', page: urlPath, viewport: vp.name, kind: 'bio-cover-missing',
        detail: 'bio-cover 16:9 block missing from Gill chast-1 article' });
    }
    findings.invisibleText.forEach((b) =>
      bugs.push({ severity: 'MEDIUM', page: urlPath, viewport: vp.name, kind: 'invisible-text', detail: JSON.stringify(b) })
    );
    findings.emptyHeadings.forEach((b) =>
      bugs.push({ severity: 'LOW', page: urlPath, viewport: vp.name, kind: 'empty-heading', detail: JSON.stringify(b) })
    );
    findings.ariaIssues.forEach((b) =>
      bugs.push({ severity: 'MEDIUM', page: urlPath, viewport: vp.name, kind: 'link-no-name', detail: JSON.stringify(b) })
    );
    findings.bigImgs.forEach((b) =>
      bugs.push({ severity: 'LOW', page: urlPath, viewport: vp.name, kind: 'oversized-image', detail: JSON.stringify(b) })
    );
    // screenshots: top, middle, bottom
    // Use CDP clipped screenshots instead of page.screenshot({ fullPage:false }).
    // Headless Chromium can return a blank viewport on long mobile documents after
    // programmatic scroll; clipping the document at the actual scrollY is reliable.
    const cdp = await ctx.newCDPSession(page);
    const positions = [0, 0.5, 1];
    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i];
      await page.evaluate((p) => {
        document.documentElement.style.scrollBehavior = 'auto';
        document.body.style.scrollBehavior = 'auto';
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const target = Math.max(0, max * p);
        window.scrollTo({ left: 0, top: target, behavior: 'instant' });
      }, pos);
      await page.waitForFunction((p) => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const target = Math.max(0, max * p);
        return Math.abs(window.scrollY - target) < 4;
      }, pos, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(250);
      const y = await page.evaluate(() => window.scrollY);
      const file = path.join(SHOTS, `${tag}__${i === 0 ? 'top' : i === 1 ? 'mid' : 'bot'}.png`);
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { x: 0, y, width: vp.width, height: vp.height, scale: 1 }
      });
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      stats.screenshots++;
    }
  } catch (e) {
    console.error('AUDIT PAGE ERROR:', e);
    bugs.push({
      severity: 'HIGH',
      page: urlPath,
      viewport: vp.name,
      kind: 'crash',
      detail: e.message.slice(0, 300),
    });
  } finally {
    // Record events even when navigation throws/times out; otherwise the failed
    // document request and page exceptions disappear behind the catch-path crash.
    const runtimeFindings = collectRuntimeFindings({
      consoleErrors,
      failedRequests,
      networkErrors,
      page: urlPath,
      viewport: vp.name,
      documentStatus,
      environmentContext: ENVIRONMENT_CONTEXT,
    });
    stats.consoleErrors += consoleErrors.length;
    stats.requestFailures += failedRequests.length;
    stats.networkErrors += networkErrors.length;
    bugs.push(...runtimeFindings);
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
    stats.pages++;
  }
}

(async () => {
  console.log(`Launching browser for ${URLS.length} pages × ${VIEWPORTS.length} viewports`);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(BASE + '/', { signal: controller.signal });
    clearTimeout(timer);
    if (!resp || !resp.ok) {
      console.error(`❌ Visual audit base is not serving OK: ${BASE}/ → ${resp && resp.status}`);
      process.exit(1);
    }
  } catch (e) {
    console.error(`❌ Visual audit server is not reachable at ${BASE}. Start a static server first (for example: python3 -m http.server 8080 --bind 127.0.0.1 -d dist).`);
    console.error(`   ${e && e.message ? e.message : e}`);
    process.exit(1);
  }
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });

  for (const u of URLS) {
    for (const vp of VIEWPORTS) {
      process.stdout.write(`  ${vp.name.padEnd(7)} ${u} ... `);
      const t0 = Date.now();
      await auditPage(browser, u, vp);
      console.log(`${Date.now() - t0}ms`);
    }
  }

  await browser.close();

  // Frequency is not evidence of a false positive. Preserve every finding;
  // repeated reports are grouped for diagnosis, never silently removed.
  const bugGroups = new Map();
  for (const bug of bugs) {
    const classification = bug.classification || null;
    const resourceIdentity = bug.evidence?.resourceIdentity || null;
    const key = `${bug.kind}\u0000${classification || ''}\u0000${JSON.stringify(resourceIdentity)}\u0000${bug.detail}`;
    const group = bugGroups.get(key) || {
      kind: bug.kind,
      severity: bug.severity,
      classification,
      resourceIdentity,
      detail: bug.detail,
      occurrences: 0,
      pages: new Set(),
      viewports: new Set(),
    };
    group.occurrences += 1;
    group.pages.add(bug.page);
    group.viewports.add(bug.viewport);
    bugGroups.set(key, group);
  }
  const groupedFindings = [...bugGroups.values()].map((group) => ({
    ...group,
    pages: [...group.pages].sort(),
    viewports: [...group.viewports].sort(),
  })).sort((a, b) => a.kind.localeCompare(b.kind) || a.detail.localeCompare(b.detail));
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    environmentContext: ENVIRONMENT_CONTEXT,
    stats,
    // Preserve legacy counters while adding clearer names. No finding is filtered.
    totals: {
      rawBugs: bugs.length,
      filteredBugs: bugs.length,
      suppressedKinds: {},
      findings: bugs.length,
      distinctFindings: groupedFindings.length,
    },
    groupedFindings,
    bugs: bugs.sort((a, b) => {
      const sev = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      return sev[a.severity] - sev[b.severity] || a.page.localeCompare(b.page);
    }),
  };

  fs.writeFileSync(
    path.join(__dirname, '..', 'visual-audit-report.json'),
    JSON.stringify(report, null, 2)
  );
  console.log('\n========================================');
  console.log('VISUAL AUDIT COMPLETE');
  console.log('========================================');
  console.log('Base URL:         ', BASE);
  console.log('Pages audited:    ', stats.pages);
  console.log('Screenshots:      ', stats.screenshots);
  console.log('Console errors:   ', stats.consoleErrors);
  console.log('Network errors:   ', stats.networkErrors);
  console.log('Findings:         ', bugs.length);
  console.log('Distinct findings:', groupedFindings.length);
  console.log('Suppressed kinds: ', '{} (frequency-based suppression removed)');
  console.log('Report:           visual-audit-report.json');
  console.log('Screenshots dir:  shots/');
  const blocking = bugs.filter((b) => b.severity === 'CRITICAL' || b.severity === 'HIGH');
  if (blocking.length) {
    console.error(`❌ Visual audit found ${blocking.length} blocking HIGH/CRITICAL bug(s).`);
    process.exitCode = 1;
  }
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
