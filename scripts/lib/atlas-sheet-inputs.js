'use strict';

/** Load a sheet from current canonical inputs, never a saved preview.
 * The coordinate registry owns the slug; meta.id must agree where present.
 * Sheet-only drafts intentionally have no meta.id under the hub contract.
 */
const fs = require('node:fs');
const path = require('node:path');
const { coordinateSpaces } = require('./atlas-coordinate-spaces');
const { buildSheetHtml } = require('./sheet-engine');
const { authorityFileForMap, resolveEffectiveRoute } = require('./atlas-effective-route');
const { isAtlasSheetDraft } = require('../../src/lib/karty-hub-inventory.cjs');

const ROOT = path.resolve(__dirname, '../..');

function loadSheetInputs(slug, root = ROOT) {
  // Resolve first: an unregistered slug must never become a filesystem path.
  const space = coordinateSpaces.forMap(slug);
  const routeDir = path.join(root, 'karty', slug);
  const raw = JSON.parse(fs.readFileSync(path.join(routeDir, 'route.json'), 'utf8'));
  const authorityFile = authorityFileForMap(slug);
  const discovered = fs.readdirSync(routeDir).filter(name => name.endsWith('-authority.json'));
  if (discovered.some(name => name !== authorityFile)) {
    throw new Error(`Unsupported atlas authority sidecar: ${slug}`);
  }
  const authority = authorityFile
    ? JSON.parse(fs.readFileSync(path.join(routeDir, authorityFile), 'utf8'))
    : null;
  const { route, uncertainty } = resolveEffectiveRoute(slug, raw, authority);
  if (!route.meta || (route.meta.id !== slug && !isAtlasSheetDraft(route))) {
    throw new Error(`Atlas route identity mismatch: ${slug}`);
  }
  const baseSvg = fs.readFileSync(path.join(root, space.baseGeo), 'utf8');
  return { slug, route, space, baseSvg, uncertainty };
}

function renderCurrentSheet(slug, { root = ROOT, spine = [] } = {}) {
  const { route, space, baseSvg, uncertainty } = loadSheetInputs(slug, root);
  const html = buildSheetHtml(route, {
    family: space.family, baseSvg, slug, sheetNo: route.meta.sheet_no, spine, uncertainty
  });
  return { route, space, html, uncertainty };
}

module.exports = { loadSheetInputs, renderCurrentSheet };
