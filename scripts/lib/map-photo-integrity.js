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
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  // The host must be exact: a substring match accepted https://evil.example/commons.wikimedia.org/...
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || parsed.hash) return null;
  const host = parsed.hostname.toLowerCase();
  if (host === 'commons.wikimedia.org') {
    const match = /^\/wiki\/Special:FilePath\/([^/]+)$/.exec(parsed.pathname);
    if (!match || !/^\d{2,4}$/.test(parsed.searchParams.get('width') || '') ||
        [...parsed.searchParams.keys()].length !== 1) return null;
    try {
      const file = normalizeCommonsFileName(match[1]);
      if (!file || file.includes('/') || file.includes('\\') || /[\u0000-\u001f]/.test(file)) return null;
      return { kind: 'filepath', file, width: Number(parsed.searchParams.get('width')) };
    } catch { return null; }
  }
  if (host === 'upload.wikimedia.org') {
    const match = /^\/wikipedia\/commons\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/]+)(?:\/(\d+)px-[^/]+)?$/i.exec(parsed.pathname);
    if (!match || parsed.search) return null;
    try {
      const file = normalizeCommonsFileName(match[3]);
      if (!file || file.includes('/') || file.includes('\\')) return null;
      return { kind: match[4] ? 'upload-thumb' : 'upload-original', h1: match[1].toLowerCase(), h2: match[2].toLowerCase(), file };
    } catch { return null; }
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
      // Caption fields are plain text: the interactive modal writes label and
      // credit into .me-photo-modal__caption with innerHTML (map-engine.js),
      // and the print sheet embeds them into a <script> JSON payload. Raw '<'
      // there becomes live markup (jsdom repro executed an inline onerror from
      // a photo label), so fail closed at the data boundary.
      for (const key of ['label', 'credit']) {
        const raw = String(ph[key] ?? '');
        if (raw.includes('<')) add('photo-caption-raw-html', `${where}.${key}`, `photo ${key} must be plain text, raw '<' is forbidden (innerHTML sink)`);
      }
      const credit = String(ph.credit || '').trim();
      if (!credit || /^wikimedia\s+commons\.?$/i.test(credit)) {
        add('photo-anonymous-credit', where, `credit must name verified author & license, got «${credit || '(empty)'}»`);
      }
      const refs = {};
      const localFiles = new Set();
      for (const key of ['src', 'thumb']) {
        const url = ph[key];
        if (!url) { if (key === 'src') add('photo-missing-src', where, 'photo missing src'); continue; }
        if (/^https?:\/\//i.test(url)) {
          const ref = extractCommonsRef(url);
          if (ref) {
            refs[key] = ref;
            commonsFiles++;
            if (ref.kind !== 'filepath') {
              const expected = expectedMd5Prefix(ref.file);
              if (`${ref.h1}/${ref.h2}` !== expected) {
                add('photo-md5-mismatch', `${where}.${key}`, `fabricated Wikimedia MD5 path /${ref.h1}/${ref.h2}/ for «${ref.file}» (real md5 /${expected}/)`);
              } else {
                add('photo-unpinned-upload-url', `${where}.${key}`, `direct upload.wikimedia.org URL bypasses Special:FilePath redirect resolution for «${ref.file}»`);
              }
            } else if (ref.width !== (key === 'src' ? 1280 : 320)) {
              add('photo-invalid-width', `${where}.${key}`, `${key} must request ${key === 'src' ? 1280 : 320}px, got ${ref.width}px`);
            }
            const entry = registry.files?.[ref.file];
            if (!entry || !Number.isSafeInteger(entry.pageid) || entry.pageid < 1 ||
                typeof entry.artist !== 'string' || !entry.artist.trim() ||
                typeof entry.license !== 'string' || !entry.license.trim()) {
              add('photo-unverified-commons-file', `${where}.${key}`, `Commons file «${ref.file}» absent or incomplete in pinned ${REGISTRY_REL}`);
            } else if (key === 'src' && credit !== `${entry.artist} · ${entry.license} · Wikimedia Commons`) {
              add('photo-credit-registry-mismatch', where, `credit for «${ref.file}» differs from pinned artist/license in ${REGISTRY_REL}`);
            }
          } else {
            add('photo-unverified-external-url', `${where}.${key}`, `external non-canonical Commons URL: ${url}`);
          }
        } else {
          // Only public/ is copied unchanged into the production build. A source file at
          // repository root may exist locally but will not be a served photo URL.
          const local = String(url);
          const relPath = local.slice(1);
          const publicRoot = path.join(root, 'public');
          const asset = path.resolve(publicRoot, relPath);
          let deployable = false;
          if (local.startsWith('/') && !local.startsWith('//') &&
              relPath && !relPath.split('/').some((part) => part === '..' || part === '.') &&
              asset.startsWith(publicRoot + path.sep)) {
            try {
              const realPublic = fs.realpathSync(publicRoot);
              const realAsset = fs.realpathSync(asset);
              deployable = realAsset.startsWith(realPublic + path.sep) && fs.statSync(realAsset).isFile();
            } catch { /* missing or inaccessible file: fail closed */ }
          }
          if (!deployable) {
            add('photo-missing-local-file', `${where}.${key}`, `local photo must be a file under public/: ${url}`);
          } else {
            localFiles.add(key);
          }
        }
      }
      if (refs.src && refs.thumb && refs.src.file !== refs.thumb.file) {
        add('photo-src-thumb-mismatch', where, `src «${refs.src.file}» and thumb «${refs.thumb.file}» refer to different files`);
      } else if ((refs.src && localFiles.has('thumb')) || (refs.thumb && localFiles.has('src'))) {
        // A local asset has no pinned Commons identity. Until a provenance
        // relation exists, an offline guard cannot prove that a mixed pair
        // depicts the same image; do not silently accept an unrelated thumb.
        add('photo-src-thumb-mismatch', where, 'mixed Commons/local src and thumb have no verified same-image provenance');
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
