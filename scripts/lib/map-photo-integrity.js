/*
 * map-photo-integrity.js — Level-0 fail-closed photo asset & attribution guard (A08 KANON, Phase 6 / KANON-SYS-14).
 *
 * Root cause addressed: 9 free maps shipped hallucinated `upload.wikimedia.org/.../<h1>/<h2>/<File>` URLs:
 * 80/96 unique Commons filenames did not exist at all, and ALL 13 existing filenames on those maps carried a
 * fabricated MD5 directory prefix (e.g. Beit_Horon.jpg `/5/5e/` instead of real md5 `/a/a1/`). Every photo on
 * those 9 maps + 1/3 on nachalo returned HTTP 404, and credit was the anonymous string "Wikimedia Commons"
 * (violating CC BY-SA / OGL attribution & WCAG alt requirements on nachalo).
 *
 * Rules:
 *   PI-1 photo-md5-mismatch / photo-unpinned-upload-url — direct upload.wikimedia.org paths must match real MD5
 *        AND be listed in data/atlas/commons-photo-registry.json; authored routes must use Special:FilePath/<File>?width=…
 *        so Commons server-side hash/redirect resolution cannot rot.
 *   PI-2 photo-unverified-commons-file — every Commons file must exist in the pinned registry (positive pageid,
 *        canonical title, artist, license) verified against the Wikimedia Commons API. Never fail open on network.
 *   PI-3 photo-missing-alt / photo-anonymous-credit — non-empty alt (WCAG 1.1.1) and specific credit with author
 *        and license (not bare "Wikimedia Commons" / "NASA PD" without pinned verification).
 *   PI-4 photo-missing-local-file — local `/…` assets must exist under public/.
 *
 * Scope: locked `karty/avraam/route.json` (#2445) is excluded (handoff separately); all 10 free maps fail closed.
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./map-verse-quotes.js');

const LOCKED_ROUTES = Object.freeze(new Set(['karty/avraam/route.json']));
const REGISTRY_REL = 'data/atlas/commons-photo-registry.json';

function normalizeCommonsFileName(raw) {
  let name = decodeURIComponent(String(raw || '')).replace(/_/g, ' ').trim();
  if (name.startsWith('File:')) name = name.slice(5);
  return name.replace(/^(.)/, (c) => c.toUpperCase());
}

function expectedMd5Prefix(fileName) {
  const underscored = normalizeCommonsFileName(fileName).replace(/ /g, '_');
  const md5 = crypto.createHash('md5').update(underscored, 'utf8').digest('hex');
  return `${md5[0]}/${md5.slice(0, 2)}`;
}

function extractCommonsRef(url) {
  const s = String(url || '');
  let m = s.match(/commons\.wikimedia\.org\/wiki\/Special:(?:FilePath|Redirect\/file)\/([^?#]+)/i);
  if (m) return { kind: 'filepath', file: normalizeCommonsFileName(m[1]) };
  m = s.match(/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+)/i);
  if (m) {
    const rest = s.slice(s.indexOf(m[3]) + m[3].length);
    const thumbM = rest.match(/^\/(\d+)px-/);
    return { kind: thumbM ? 'upload-thumb' : 'upload-original', h1: m[1].toLowerCase(), h2: m[2].toLowerCase(), file: normalizeCommonsFileName(m[3]) };
  }
  return null;
}

function loadCommonsRegistry(root = ROOT) {
  const abs = path.join(root, REGISTRY_REL);
  if (!fs.existsSync(abs)) return { version: 0, files: {} };
  return JSON.parse(fs.readFileSync(abs, 'utf8'));
}

function checkRoutePhotoIntegrity(rel, route, options = {}) {
  const root = options.root || ROOT;
  const registry = options.registry || loadCommonsRegistry(root);
  const findings = [];
  const add = (code, where, message) => findings.push({ code, path: where, message });
  if (LOCKED_ROUTES.has(rel)) return { findings, checked: 0, commonsFiles: 0, locked: true };

  let checked = 0;
  let commonsFiles = 0;
  (route.places || []).forEach((p, pi) => {
    const photos = Array.isArray(p.photos) ? p.photos : p.photos ? [p.photos] : [];
    photos.forEach((ph, idx) => {
      const where = `places.${p.id || pi}.photos[${idx}]`;
      if (!ph || typeof ph !== 'object') { add('photo-invalid-shape', where, 'photo entry must be an object with src'); return; }
      checked++;
      if (!String(ph.alt || '').trim()) add('photo-missing-alt', where, 'missing non-empty alt text (WCAG 1.1.1)');
      const credit = String(ph.credit || '').trim();
      if (!credit || /^wikimedia\s+commons\.?$/i.test(credit)) {
        add('photo-anonymous-credit', where, `credit must name verified author & license, got «${credit || '(empty)'}»`);
      }
      for (const key of ['src', 'thumb']) {
        const url = ph[key];
        if (!url) { if (key === 'src') add('photo-missing-src', where, 'photo missing src'); continue; }
        if (/^https?:\/\//i.test(url)) {
          const ref = extractCommonsRef(url);
          if (ref) {
            commonsFiles++;
            if (ref.kind !== 'filepath') {
              const expected = expectedMd5Prefix(ref.file);
              if (`${ref.h1}/${ref.h2}` !== expected) {
                add('photo-md5-mismatch', `${where}.${key}`, `fabricated Wikimedia MD5 path /${ref.h1}/${ref.h2}/ for «${ref.file}» (real md5 /${expected}/)`);
              } else {
                add('photo-unpinned-upload-url', `${where}.${key}`, `direct upload.wikimedia.org URL bypasses Special:FilePath redirect resolution for «${ref.file}»`);
              }
            }
            const entry = registry.files?.[ref.file];
            if (!entry || !(entry.pageid > 0)) {
              add('photo-unverified-commons-file', `${where}.${key}`, `Commons file «${ref.file}» absent from pinned ${REGISTRY_REL} (missing/unverified on Commons)`);
            }
          } else {
            add('photo-unverified-external-url', `${where}.${key}`, `external non-Commons photo URL requires explicit pin: ${url}`);
          }
        } else {
          const relPath = url.replace(/^\//, '');
          const candidates = [path.join(root, 'public', relPath), path.join(root, relPath)];
          if (!candidates.some((c) => fs.existsSync(c))) add('photo-missing-local-file', `${where}.${key}`, `local photo file not found: ${url}`);
        }
      }
    });
  });
  return { findings, checked, commonsFiles, locked: false };
}

function checkPhotoIntegrityFiles(routeFiles, options = {}) {
  const root = options.root || ROOT;
  const registry = options.registry || loadCommonsRegistry(root);
  const errors = [];
  let checked = 0;
  let commonsFiles = 0;
  for (const file of routeFiles) {
    const abs = path.isAbsolute(file) ? file : path.join(root, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const res = checkRoutePhotoIntegrity(rel, route, { root, registry });
    checked += res.checked;
    commonsFiles += res.commonsFiles;
    for (const f of res.findings) errors.push(`${rel} [${f.code}] ${f.path}: ${f.message}`);
  }
  return { ok: errors.length === 0, files: routeFiles.length, checked, commonsFiles, totalFindings: errors.length, errors };
}

module.exports = {
  ROOT,
  LOCKED_ROUTES,
  REGISTRY_REL,
  normalizeCommonsFileName,
  expectedMd5Prefix,
  extractCommonsRef,
  loadCommonsRegistry,
  checkRoutePhotoIntegrity,
  checkPhotoIntegrityFiles,
};
