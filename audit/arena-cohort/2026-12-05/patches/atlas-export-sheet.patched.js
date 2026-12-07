#!/usr/bin/env node
/**
 * atlas-export-sheet.js — production export pipeline листа Атласа.
 *
 * Собирает лист из текущих route.json и канонической географии через
 * тот же загрузчик, что atlas-build-sheet.js. Передаёт свежий HTML
 * напрямую в браузер; сохранённое preview не является источником экспорта.
 * Извлекает только #sheet-svg, переносит авторский CSS внутрь SVG,
 * проверяет оформление в отдельном SVG-документе и пишет:
 *   images/atlas-export/<slug>.svg          — editable/web SVG (viewBox 0)
 *   images/atlas-export/<slug>-preview.png  — 1536×960 (16:10)
 *   images/atlas-export/<slug>-hires.png    — 6144×3840 (16:10, ×4)
 *
 * Гейтит сам себя: падает, если в сериализованном SVG обнаружены классы
 * читалки (.spine/.dive-btn/.home-btn/.g9/.dossier/.place-card), дубли id,
 * NaN/Infinity в атрибутах или zoom-классы (z2/z3/z4/zoomed) — экспорт
 * обязан быть в базовом (незумленном) состоянии листа.
 *
 * Запуск: node scripts/atlas-export-sheet.js [slug ...]  (по умолчанию — все)
 * Требует поднятый http://localhost:8090 для относительных ресурсов (шрифты)
 * и playwright-core. HTML-ответ перехватывается локально в браузере.
 * браузер — из образа (GB_PLAYWRIGHT_CHROMIUM) либо из установки Playwright.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { renderCurrentSheet } = require('./lib/atlas-sheet-inputs');

const ROOT = path.resolve(__dirname, '..');
const OUTDIR = path.join(ROOT, 'images', 'atlas-export');
const BASE_URL = process.env.AUDIT_BASE || 'http://127.0.0.1:8090';
// Same browser resolution as the other browser contracts: the packaged Chromium
// if the image pins one (GB_PLAYWRIGHT_CHROMIUM), else Playwright's own install.
const PINNED_CHROMIUM = process.env.GB_PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium';

// One published generation per slug: the SVG and both rasters are rendered into a
// staging directory and only then promoted together. A late raster failure must not
// replace the previous coherent trio, and a failed promotion restores it byte for byte.
const ARTIFACT_NAMES = slug => [`${slug}.svg`, `${slug}-preview.png`, `${slug}-hires.png`];

function pngDimensions(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function assertStagedArtifacts(stageDir, slug) {
  const svg = path.join(stageDir, `${slug}.svg`);
  if (!fs.existsSync(svg) || fs.statSync(svg).size === 0) throw new Error('staged SVG is missing or empty');
  for (const [file, width, height] of [
    [path.join(stageDir, `${slug}-preview.png`), 1536, 960],
    [path.join(stageDir, `${slug}-hires.png`), 6144, 3840]
  ]) {
    if (!fs.existsSync(file)) throw new Error(`staged raster is missing: ${path.basename(file)}`);
    const size = pngDimensions(file);
    if (!size || size.width !== width || size.height !== height) {
      throw new Error(`staged raster has unexpected dimensions: ${path.basename(file)}`);
    }
  }
}

// The promotion is journalled so that a process killed in the middle of it cannot leave a
// mixed generation behind: the journal names the previous backups and the stage directory,
// and the next run either finishes the promotion (all three targets are already in place)
// or rolls the whole trio back to the previous generation before it stages anything new.
function promoteArtifacts(slug, stageDir) {
  const marker = `.bak-${process.pid}`;
  const journalFile = path.join(OUTDIR, `.promote-${slug}.json`);
  const targets = ARTIFACT_NAMES(slug).map((name) => {
    const existed = fs.existsSync(path.join(OUTDIR, name));
    return { name, existed, backup: existed ? `${name}${marker}` : null };
  });
  fs.writeFileSync(journalFile, `${JSON.stringify({ slug, pid: process.pid, stageDir, targets })}\n`);
  const moved = [];
  try {
    for (const { name, backup } of targets) {
      const target = path.join(OUTDIR, name);
      if (backup) fs.renameSync(target, path.join(OUTDIR, backup));
      moved.push({ target, backup: backup ? path.join(OUTDIR, backup) : null });
    }
    for (const name of ARTIFACT_NAMES(slug)) {
      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));
    }
  } catch (error) {
    for (const { target, backup } of moved.reverse()) {
      fs.rmSync(target, { force: true });
      if (backup && fs.existsSync(backup)) fs.renameSync(backup, target);
    }
    fs.rmSync(journalFile, { force: true });
    throw error;
  }
  for (const { backup } of moved) if (backup) fs.rmSync(backup, { force: true });
  fs.rmSync(journalFile, { force: true });
}

// A hard interruption (SIGKILL) between the backup renames and the promotions cannot be
// caught by the rollback below: the published trio would be left with a missing file and
// its previous version only under `.bak-<pid>`. The next run repairs that state from the
// newest backup (and drops staging left by the killed run) before it stages anything new.
// Handled exceptions still roll back immediately; this only closes the crash window.
function recoverInterruptedPromotions(slug) {
  const restored = [];
  const backupsOf = (name) => fs.readdirSync(OUTDIR)
    .filter((entry) => entry.startsWith(`${name}.bak-`) && /\.bak-\d+$/.test(entry));
  const newestBackup = (name) => backupsOf(name)
    .map((entry) => ({ entry, mtime: fs.statSync(path.join(OUTDIR, entry)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
    .map(({ entry }) => entry)[0] || null;
  const dropStaging = () => {
    for (const entry of fs.readdirSync(OUTDIR)) {
      if (entry.startsWith(`.stage-${slug}-`)) {
        fs.rmSync(path.join(OUTDIR, entry), { recursive: true, force: true });
        restored.push(entry);
      }
    }
  };
  const stagedDirs = () => fs.readdirSync(OUTDIR).filter((entry) => entry.startsWith(`.stage-${slug}-`));
  const journalFile = path.join(OUTDIR, `.promote-${slug}.json`);
  if (fs.existsSync(journalFile)) {
    let journal = null;
    let parseError = '';
    try { journal = JSON.parse(fs.readFileSync(journalFile, 'utf8')); } catch (error) { parseError = error.message; }
    // The journal is only trusted when it is exactly the record this exporter writes: the
    // canonical three artifact names in canonical order, a backup name derived from the pid
    // for every artifact that existed, and a staging directory inside OUTDIR for this slug.
    // An empty or partial `targets` array passes a bare `.every()` and must not be accepted.
    const canonicalNames = ARTIFACT_NAMES(slug);
    const canonicalOrder = (list) => Array.isArray(list) && list.length === canonicalNames.length &&
      list.every((t, index) => t && typeof t === 'object' && t.name === canonicalNames[index]);
    const backupMatchesPid = (t) => (t.existed
      ? t.backup === `${t.name}.bak-${journal.pid}`
      : t.backup === null);
    const stageDir = journal && typeof journal.stageDir === 'string' ? journal.stageDir : '';
    const stageInside = stageDir !== '' &&
      path.dirname(path.resolve(stageDir)) === path.resolve(OUTDIR) &&
      path.basename(stageDir).startsWith(`.stage-${slug}-`);
    const wellFormed = journal && typeof journal === 'object' && journal.slug === slug &&
      Number.isInteger(journal.pid) && canonicalOrder(journal.targets) &&
      journal.targets.every((t) => typeof t.existed === 'boolean' && backupMatchesPid(t)) &&
      stageInside;
    if (!wellFormed) {
      // Fail closed: a corrupt journal means we cannot tell a half-promoted trio from a
      // coherent one, so nothing is deleted and the operator has to look at the directory.
      throw new Error(`transaction journal ${path.basename(journalFile)} is not a valid transaction record (${parseError || 'unexpected shape'}); `
        + `refusing to guess about the published trio, backups and staging are preserved in ${OUTDIR}. `
        + 'Restore the previous generation by hand, then remove the journal and rerun.');
    }
    const stagedLeft = stageDir && fs.existsSync(stageDir)
      ? ARTIFACT_NAMES(slug).filter((name) => fs.existsSync(path.join(stageDir, name)))
      : [];
    const allPublic = ARTIFACT_NAMES(slug).every((name) => fs.existsSync(path.join(OUTDIR, name)));
    const promotionStarted = stagedLeft.length < ARTIFACT_NAMES(slug).length;
    if (allPublic && stagedLeft.length === 0) {
      // Every rename went through; only the dead backups and staging are left behind.
      for (const t of journal.targets) {
        if (!t.backup) continue;
        const backup = path.join(OUTDIR, t.backup);
        if (fs.existsSync(backup)) {
          fs.rmSync(backup, { force: true });
          restored.push(t.backup);
        }
      }
    } else if (!promotionStarted) {
      // Nothing left the staging directory yet: the backup loop itself was interrupted, so
      // some journaled backups were never created. Restore only what is missing and touch
      // nothing else; the public files still hold the previous generation.
      for (const t of journal.targets) {
        const target = path.join(OUTDIR, t.name);
        if (fs.existsSync(target)) continue;
        const backup = t.backup ? path.join(OUTDIR, t.backup) : null;
        if (backup && fs.existsSync(backup)) {
          fs.renameSync(backup, target);
          restored.push(t.name);
        }
      }
    } else {
      // Promotions had started, so the backup set must be complete. Rolling back without a
      // promised backup would delete the public file and keep nothing — fail closed instead.
      const lostBackups = journal.targets
        .filter((t) => t.backup && !fs.existsSync(path.join(OUTDIR, t.backup)))
        .map((t) => t.backup);
      if (lostBackups.length) {
        throw new Error(`transaction journal ${path.basename(journalFile)} names backups that are gone (${lostBackups.join(', ')}); `
          + `refusing to touch the trio, staging and the remaining backups in ${OUTDIR} are preserved.`);
      }
      // Interrupted in the middle of the promotion: put the previous generation back as a
      // whole, so the public paths never keep a mixture of two generations.
      for (const t of journal.targets) {
        const target = path.join(OUTDIR, t.name);
        const backup = t.backup ? path.join(OUTDIR, t.backup) : null;
        if (backup && fs.existsSync(backup)) {
          fs.rmSync(target, { force: true });
          fs.renameSync(backup, target);
          restored.push(t.name);
        } else if (!t.existed) {
          fs.rmSync(target, { force: true });
        }
      }
    }
    dropStaging();
    fs.rmSync(journalFile, { force: true });
    restored.push(path.basename(journalFile));
    return restored;
  }

  // No journal: a pre-journal handoff (or a hand-cleaned directory) can still be killed in
  // the middle of a promotion. Backups and staged files are then the only evidence, and
  // they are treated as one transaction group. In that older code every existing target is
  // backed up before the first staged file is moved, so a staged artifact that is already
  // gone proves the promotions had started and the backups cover the previous generation.
  const stagedNames = ARTIFACT_NAMES(slug).filter((name) => stagedDirs()
    .some((dir) => fs.existsSync(path.join(OUTDIR, dir, name))));
  const hadStaging = stagedDirs().length > 0;
  const promotedNames = ARTIFACT_NAMES(slug).filter((name) => !stagedNames.includes(name));
  const anyBackup = ARTIFACT_NAMES(slug).some((name) => backupsOf(name).length > 0);
  const allPublic = ARTIFACT_NAMES(slug).every((name) => fs.existsSync(path.join(OUTDIR, name)));
  if (allPublic && !hadStaging) {
    // Coherent trio on the public paths: drop dead backups, nothing else to do.
    for (const name of ARTIFACT_NAMES(slug)) {
      for (const entry of backupsOf(name)) {
        fs.rmSync(path.join(OUTDIR, entry), { force: true });
        restored.push(entry);
      }
    }
    return restored;
  }
  if (stagedNames.length > 0 && promotedNames.length > 0) {
    // Promotions had started, so roll the whole trio back to the previous generation.
    for (const name of ARTIFACT_NAMES(slug)) {
      const target = path.join(OUTDIR, name);
      const backup = newestBackup(name);
      if (backup) {
        fs.rmSync(target, { force: true });
        fs.renameSync(path.join(OUTDIR, backup), target);
        restored.push(name);
      } else if (!stagedNames.includes(name)) {
        // Nothing existed before this promotion, so the public file is a half-promoted new one.
        fs.rmSync(target, { force: true });
        restored.push(`${name} (partial)`);
      }
    }
    dropStaging();
    return restored;
  }
  if (anyBackup) {
    // The backup loop was interrupted (or nothing was promoted yet): restore only what is missing.
    for (const name of ARTIFACT_NAMES(slug)) {
      const target = path.join(OUTDIR, name);
      if (fs.existsSync(target)) continue;
      const backup = newestBackup(name);
      if (backup) {
        fs.renameSync(path.join(OUTDIR, backup), target);
        restored.push(name);
      }
    }
  }
  dropStaging();
  return restored;
}

const UI_CLASSES = ['.spine', '.dive-btn', '.home-btn', '.g9', '.dossier', '.place-card', '.stage-strip'];
const FORBIDDEN_CLASSES = ['zoomed', 'z2', 'z3', 'z4'];

// Intercept only the requested document. Both raster sizes consume the same
// generated HTML; old files on the HTTP server cannot supply sheet geometry.
async function openCurrentSheet(page, url, html) {
  await page.route(url, route => route.fulfill({
    status: 200, contentType: 'text/html; charset=utf-8', body: html
  }));
  const response = await page.goto(url, { waitUntil: 'networkidle' });
  if (!response || !response.ok()) throw new Error('Current sheet document failed to load');
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

const args = process.argv.slice(2);
const slugs = args.length ? args :
  fs.readdirSync(path.join(ROOT, 'karty')).filter((d) => !d.startsWith('_') && fs.existsSync(path.join(ROOT, 'karty', d, 'route.json'))).sort();

(async () => {
  const { chromium } = require('playwright-core');
  fs.mkdirSync(OUTDIR, { recursive: true });
  const br = await chromium.launch(fs.existsSync(PINNED_CHROMIUM)
    ? { executablePath: PINNED_CHROMIUM, args: ['--no-sandbox'] }
    : { args: ['--no-sandbox'] });
  let failed = 0;

  for (const slug of slugs) {
    let pg, pgHi, pgSvg, stage = null;
    try {
      const restored = recoverInterruptedPromotions(slug);
      if (restored.length) console.error(`[export] ${slug}: recovered after an interrupted promotion: ${restored.join(', ')}`);
      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));
      const { html, space } = renderCurrentSheet(slug, { root: ROOT });
      const url = `${BASE_URL.replace(/\/$/, '')}/audit/atlas-preview/sheet-${slug}.html`;
      pg = await br.newPage({ viewport: { width: 1536, height: 960 }, deviceScaleFactor: 1, javaScriptEnabled: false });
      await openCurrentSheet(pg, url, html);

      const check = await pg.evaluate(({ uiSelectors, forbiddenClasses, scaleStatus, kmPerUnit }) => {
        const svg = document.getElementById('sheet-svg');
        if (!svg) return { ok: false, issues: ['#sheet-svg не найден'] };
        const issues = [];
        if (svg.getAttribute('data-scale-status') !== scaleStatus) issues.push('Статус масштаба не совпадает с реестром');
        const actualScale = svg.getAttribute('data-km-per-unit');
        if (kmPerUnit === null ? actualScale !== null : actualScale !== String(kmPerUnit)) {
          issues.push('Коэффициент масштаба не совпадает с реестром');
        }
        const cls = (svg.getAttribute('class') || '').split(/\s+/);
        forbiddenClasses.forEach((c) => { if (cls.includes(c)) issues.push(`незумленный экспорт содержит класс "${c}"`); });
        uiSelectors.forEach((sel) => { if (svg.querySelector(sel)) issues.push(`UI-элемент читалки ${sel} внутри #sheet-svg`); });
        const ids = {};
        svg.querySelectorAll('[id]').forEach((el) => { ids[el.id] = (ids[el.id] || 0) + 1; });
        Object.entries(ids).filter(([, n]) => n > 1).forEach(([id, n]) => issues.push(`дубль id "${id}" ×${n}`));
        const bad = [...svg.querySelectorAll('*')].filter((el) =>
          ['d', 'x', 'y', 'cx', 'cy', 'r', 'transform', 'viewBox'].some((a) => /NaN|Infinity/.test(el.getAttribute(a) || '')));
        if (bad.length) issues.push(`NaN/Infinity в атрибутах: ${bad.length} элементов`);
        // A standalone SVG must carry the same authored paint rules.
        const styles = document.querySelectorAll('head style[data-atlas-sheet-style]');
        if (styles.length !== 1 || !styles[0].textContent.trim()) {
          issues.push('Отсутствует каноническая таблица стилей листа');
          return { ok: false, issues };
        }
        const paintSelectors = ['.geo > .route', '.cart-title', '.frame', '.legend .pl-city', '.region-fill', '.uncertainty-corridor > path'];
        const paint = Object.fromEntries(paintSelectors.flatMap(selector => {
          const node = svg.querySelector(selector);
          if (!node) return [];
          const css = getComputedStyle(node);
          return [[selector, [css.fill, css.stroke, css.opacity, css.fontFamily]]];
        }));
        const clone = svg.cloneNode(true);
        const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
        style.setAttribute('data-atlas-sheet-style', '');
        style.textContent = styles[0].textContent;
        clone.insertBefore(style, clone.firstChild);
        const vb = (svg.getAttribute('data-vb') || svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
        return { ok: issues.length === 0, issues, vb, paint, outerHTML: new XMLSerializer().serializeToString(clone) };
      }, { uiSelectors: UI_CLASSES, forbiddenClasses: FORBIDDEN_CLASSES, scaleStatus: space.scaleStatus, kmPerUnit: space.kmPerUnit });

      if (!check.ok) {
        console.error(`[export] ${slug} FAILED:`);
        check.issues.forEach((i) => console.error(`   - ${i}`));
        failed++;
        continue;
      }

      // editable/web SVG — как сериализовано (viewBox уже базовый, т.к. страница
      // только что загружена и ни один zoom-класс не тронут — см. проверку выше)
      const svgDoc = `<?xml version="1.0" encoding="UTF-8"?>\n${check.outerHTML}\n`;
      // Reopen the actual XML bytes as an independent SVG, with no HTML
      // stylesheet or scripts. Font families are preserved, but glyph shapes
      // depend on locally installed fonts; do not redistribute font binaries.
      pgSvg = await br.newPage({ viewport: { width: 1536, height: 960 }, deviceScaleFactor: 1, javaScriptEnabled: false });
      const svgUrl = url.replace(/\.html$/, '.svg');
      await pgSvg.route(svgUrl, route => route.fulfill({
        status: 200, contentType: 'image/svg+xml; charset=utf-8', body: svgDoc
      }));
      const svgResponse = await pgSvg.goto(svgUrl, { waitUntil: 'load' });
      if (!svgResponse || !svgResponse.ok()) throw new Error('Standalone SVG failed to load');
      const standalone = await pgSvg.evaluate(paint => {
        const root = document.documentElement;
        if (root.namespaceURI !== 'http://www.w3.org/2000/svg' || root.id !== 'sheet-svg' ||
            root.querySelectorAll('style[data-atlas-sheet-style]').length !== 1) {
          return ['SVG XML or stylesheet contract invalid'];
        }
        const failures = [];
        for (const [selector, expected] of Object.entries(paint)) {
          const node = root.querySelector(selector);
          if (!node) { failures.push(selector + ': missing'); continue; }
          const css = getComputedStyle(node);
          const actual = [css.fill, css.stroke, css.opacity, css.fontFamily];
          if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push(selector + ': paint drift');
        }
        return failures;
      }, check.paint);
      if (standalone.length) throw new Error('Standalone SVG: ' + standalone.join('; '));
      await pgSvg.close();
      pgSvg = null;
      fs.writeFileSync(path.join(stage, `${slug}.svg`), svgDoc);

      // Лист сам по себе 3:2 (1800×1200), а требуемый формат экспорта — 16:10.
      // Растягивать SVG нельзя (исказит карту) — вписываем "meet" в канвас
      // целевых пропорций (letterbox тем же пергаментным фоном листа).
      const renderCanvas = async (page, w, h, outPath) => {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate(({ width, height }) => {
          const svg = document.getElementById('sheet-svg');
          const bg = getComputedStyle(document.querySelector('svg.sheet') || svg).backgroundColor;
          document.body.innerHTML = '';
          document.body.style.margin = '0';
          document.documentElement.style.background = '#f5edd8';
          document.body.style.background = '#f5edd8';
          const wrap = document.createElement('div');
          wrap.style.cssText = `width:${width}px;height:${height}px;display:flex;align-items:center;justify-content:center;background:#f5edd8`;
          svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
          svg.style.width = '100%';
          svg.style.height = '100%';
          svg.style.display = 'block';
          wrap.appendChild(svg);
          document.body.appendChild(wrap);
        }, { width: w, height: h });
        await page.waitForTimeout(150);
        await page.screenshot({ path: outPath });
      };

      const previewPath = path.join(stage, `${slug}-preview.png`);
      await renderCanvas(pg, 1536, 960, previewPath);

      pgHi = await br.newPage({ viewport: { width: 6144, height: 3840 }, javaScriptEnabled: false });
      await openCurrentSheet(pgHi, url, html);
      const hiresPath = path.join(stage, `${slug}-hires.png`);
      await renderCanvas(pgHi, 6144, 3840, hiresPath);

      assertStagedArtifacts(stage, slug);
      promoteArtifacts(slug, stage);

      const prevSize = fs.statSync(path.join(OUTDIR, `${slug}-preview.png`)).size;
      const hiSize = fs.statSync(path.join(OUTDIR, `${slug}-hires.png`)).size;
      console.log(`[export] ${slug}: ${slug}.svg (${(svgDoc.length / 1024).toFixed(0)}КБ), preview.png (${(prevSize / 1024).toFixed(0)}КБ), hires.png (${(hiSize / 1024 / 1024).toFixed(1)}МБ)`);
    } catch (e) {
      console.error(`[export] ${slug} FAILED: ${e.message}`);
      failed++;
    } finally {
      if (pgSvg) await pgSvg.close();
      if (pgHi) await pgHi.close();
      if (pg) await pg.close();
      if (stage) fs.rmSync(stage, { recursive: true, force: true });
    }
  }

  await br.close();
  if (failed) {
    console.error(`\n❌ EXPORT: ${failed} карт(ы) с ошибками`);
    process.exit(1);
  }
  console.log(`\n✅ EXPORT: ${slugs.length} карт(ы) экспортированы в ${path.relative(ROOT, OUTDIR)}/`);
})();
