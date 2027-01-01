#!/usr/bin/env node
/**
 * Final production-like dist normalizer.
 *
 * Runs after Astro and legacy-copy, synchronizes asset hashes, materializes the
 * Atlas browser runtime, hardens CSP, projects editorial metadata and sitemap
 * images, and executes the canonical build-time relation projector.
 * Every phase is deterministic and fail-closed.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { projectSitemapImages } = require('./lib/sitemap-image-projection');
const { findRetiredCodeResidue } = require('./lib/emitted-retired-code-guard.cjs');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ASSETS_MODULE = path.join(ROOT, 'scripts', 'cache-bust-assets.js');
const PROJECTOR = path.join(ROOT, 'scripts', 'project-relations-to-dist.mjs');
const EDITORIAL_PROJECTOR = path.join(ROOT, 'scripts', 'editorial-metadata-registry.js');
const READER_LINEAR_PROJECTOR = path.join(ROOT, 'scripts', 'project-reader-linear-text-to-dist.mjs');
const DRY_RUN = process.argv.includes('--dry-run');

function requirePath(file, message) {
  if (!fs.existsSync(file)) throw new Error(message || `Missing required path: ${file}`);
}
requirePath(DIST, 'dist/ does not exist. Run the Astro build first.');
requirePath(ASSETS_MODULE, 'scripts/cache-bust-assets.js not found.');
requirePath(PROJECTOR, 'scripts/project-relations-to-dist.mjs not found.');
requirePath(EDITORIAL_PROJECTOR, 'scripts/editorial-metadata-registry.js not found.');
requirePath(READER_LINEAR_PROJECTOR, 'scripts/project-reader-linear-text-to-dist.mjs not found.');

const ASSETS = require(ASSETS_MODULE).ASSETS;
if (!Array.isArray(ASSETS) || !ASSETS.length) throw new Error('ASSETS registry is empty');

const md5 = (file) => {
  const absolute = path.join(ROOT, file);
  if (!fs.existsSync(absolute)) return null;
  return crypto.createHash('md5').update(fs.readFileSync(absolute)).digest('hex').slice(0, 8);
};
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const currentHashes = Object.fromEntries(ASSETS.map((asset) => [asset, md5(asset)]));
const RUNTIME_ASSETS = Object.freeze([
  { source: 'src/runtime/atlas-runtime.js', publicPath: 'js/atlas-runtime.js', role: 'atlas-js' },
]);
const runtimeByRole = new Map();
for (const asset of RUNTIME_ASSETS) {
  const hash = md5(asset.source);
  if (!hash) throw new Error(`Governed runtime source is missing: ${asset.source}`);
  runtimeByRole.set(asset.role, { ...asset, hash });
}

function materializeRuntimeAssets() {
  for (const asset of runtimeByRole.values()) {
    const source = path.join(ROOT, asset.source);
    const target = path.join(DIST, asset.publicPath);
    if (!DRY_RUN) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
      if (sha256(source) !== sha256(target)) throw new Error(`Runtime materialization drift: ${asset.source} -> ${asset.publicPath}`);
    }
  }
}

function walk(dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, output);
    else if (file.endsWith('.html')) output.push(file);
  }
  return output;
}

function walkEmittedCode(dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walkEmittedCode(file, output);
    else if (/\.(?:js|html?)$/i.test(entry.name)) output.push(file);
  }
  return output;
}

function runtimeUrl(asset) {
  return `/${asset.publicPath}?v=${asset.hash}`;
}

function normalizeRuntimeReference(html, asset) {
  const re = new RegExp(`/${escapeRe(asset.publicPath)}(?:\\?v=[a-f0-9]{8})?`, 'g');
  return html.replace(re, runtimeUrl(asset));
}

materializeRuntimeAssets();
const atlasJs = runtimeByRole.get('atlas-js');
const htmlFiles = walk(DIST);
let filesTouched = 0;
let replacements = 0;
const atlasFailures = [];

for (const file of htmlFiles) {
  const source = fs.readFileSync(file, 'utf8');
  let updated = source;
  let fileReplacements = 0;
  for (const asset of ASSETS) {
    const current = currentHashes[asset];
    if (!current) continue;
    const re = new RegExp(`((?:\\.\\./)*|/?)${escapeRe(asset)}\\?v=[a-f0-9]{8}`, 'g');
    updated = updated.replace(re, (_match, prefix) => {
      fileReplacements += 1;
      return `${prefix}${asset}?v=${current}`;
    });
  }
  updated = normalizeRuntimeReference(updated, atlasJs);
  const relative = path.relative(DIST, file).replace(/\\/g, '/');
  if (relative === 'map/index.html' && !updated.includes(runtimeUrl(atlasJs))) atlasFailures.push(relative);
  if (updated !== source) {
    filesTouched += 1;
    replacements += fileReplacements;
    if (!DRY_RUN) fs.writeFileSync(file, updated, 'utf8');
  }
}
if (atlasFailures.length) throw new Error(`Atlas runtime normalization failed in ${atlasFailures.join(', ')}`);
if (!DRY_RUN && !fs.existsSync(path.join(DIST, atlasJs.publicPath))) throw new Error(`dist is missing governed runtime asset: ${atlasJs.publicPath}`);

// One final-artifact boundary covers Astro, legacy copies, article pilots and
// independent shells alike. Consent code is first in the head so all later
// deferred/page lifecycle producers observe the fail-closed ym facade.
const consentJs = { publicPath: 'js/site-consent.js', hash: currentHashes['js/site-consent.js'] };
if (!consentJs.hash) throw new Error('Consent runtime must be present in the governed ASSETS registry: js/site-consent.js');
let consentFiles = 0;
const consentFailures = [];
const trackerScript = /<script\b[^>]*>(?:(?!<\/script\s*>)[\s\S])*?(?:mc\.yandex\.(?:ru|com)\/metrika\/tag\.js|ym\s*\(\s*108353327\s*,\s*["']init["'])(?:(?!<\/script\s*>)[\s\S])*?<\/script\s*>/gi;
const trackerPixel = /<noscript\b[^>]*>(?:(?!<\/?noscript\b)[\s\S])*?<img\b(?=[^>]*\bsrc=["']https:\/\/mc\.yandex\.(?:ru|com)\/watch\/108353327(?:[?#][^"']*)?["'])[^>]*>(?:(?!<\/?noscript\b)[\s\S])*?<\/noscript\s*>/gi;
// The standalone 3D app has an intentionally restrictive self-only CSP. It
// has no analytics provider after legacy cleanup, so do not inject an
// opt-in control that its policy cannot honor. Its embedding parent retains
// the normal site-wide consent experience.
// The Avraam dossier is a full-viewport interactive stage (body
// has-app-search-map > main.map-document): an in-flow consent card or a
// decided-visitor reservation displaces the stage geometry and the dossier
// witness rejects it (undersized controls, topbar intercepting the layers
// toggle). Tracker stripping still applies, so the page stays fail-closed
// analytics-off without a flow-breaking opt-in control.
const consentRuntimeExemptHtml = new Set([
  'konfessii/russkij-baptizm/_app/index.html',
  'karty/avraam/index.html',
]);
for (const file of htmlFiles) {
  const source = fs.readFileSync(file, 'utf8');
  // Search-engine verification tokens are intentional standalone text files,
  // not page shells, and must remain byte-for-byte untouched.
  if (!/<html\b/i.test(source) || !/<head\b/i.test(source)) continue;
  const relative = path.relative(DIST, file).replace(/\\/g, '/');
  let html = source.replace(trackerScript, '').replace(trackerPixel, '');
  html = html.replace(/<link\b(?=[^>]*rel=["']preconnect["'])(?=[^>]*href=["']https:\/\/mc\.yandex\.(?:ru|com)["'])[^>]*>/gi, '');
  const exempt = consentRuntimeExemptHtml.has(relative);
  const tag = `<script defer src="${runtimeUrl(consentJs)}" data-gb-consent-runtime></script>`;
  // Pre-paint consent-flow reservation. An already-decided visitor gets the
  // in-flow privacy chip only when the deferred runtime renders, long after
  // first paint; its insertion would otherwise push the whole painted page
  // down (layout shift). This tiny head tag reads the stored decision before
  // any body content exists and reserves the chip's exact flow block
  // (72px margin + 44px button + 12px margin = 128px) on the content root, so
  // the chip later fills the gap without moving a single painted box. The
  // runtime
  // releases the reservation in the same task the chip enters the flow.
  // Atlas and app shells render the chip as an overlay instead of in flow,
  // and standalone CSP pages are exempt from consent entirely.
  const shellPage = /class="[^"]*\batlas-app\b/.test(html) || /\bid=["']appframe["']/.test(html);
  // gb-consent-flow is permanent for the whole document: it keeps the chip's
  // top margin contained inside the body box so the body itself never moves
  // when the reservation is released. gb-consent-decided is released by the
  // runtime in the same task the chip enters the flow.
  const reserveTag = exempt || shellPage ? '' : '<script>try{if(localStorage.getItem(\'gb.analytics-consent.v1\')){document.documentElement.classList.add(\'gb-consent-flow\');document.documentElement.classList.add(\'gb-consent-decided\');setTimeout(function(){document.documentElement.classList.remove(\'gb-consent-decided\')},5000)}}catch(e){}</script>\n<style>html.gb-consent-flow body{display:flow-root}html.gb-consent-decided body > main,html.gb-consent-decided body > article,html.gb-consent-decided body > :has(main, article){margin-top:128px}</style>';
  if (exempt) html = html.replace(/<script\b[^>]*data-gb-consent-runtime[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  else if (!/data-gb-consent-runtime/.test(html)) html = html.replace(/<head\b[^>]*>/i, (head) => `${head}\n${reserveTag ? reserveTag + '\n' : ''}${tag}`);
  if (/(?:mc\.yandex\.(?:ru|com)\/(?:metrika\/tag\.js|watch\/)|108353327|108779157)/i.test(html)) consentFailures.push(relative + ' (legacy tracker residue)');
  if (exempt ? /data-gb-consent-runtime/.test(html) : !/data-gb-consent-runtime/.test(html)) consentFailures.push(relative + (exempt ? ' (runtime must remain excluded by standalone CSP policy)' : ' (runtime missing)'));
  if (html !== source) {
    consentFiles += 1;
    if (!DRY_RUN) fs.writeFileSync(file, html, 'utf8');
  }
}
if (consentFailures.length) throw new Error(`Site consent projection failed: ${consentFailures.join(', ')}`);

// Guard only the emitted executable/page boundary. Source, tests, reports and
// documentation may mention retired identifiers as evidence; they are not
// shipped code. The consent-gated current counter 108779157 is intentionally
// not part of the retired-identifier deny list.
const retiredCodeFailures = findRetiredCodeResidue(walkEmittedCode(DIST).map((file) => ({
  path: path.relative(DIST, file).replace(/\\/g, '/'),
  content: fs.readFileSync(file, 'utf8'),
})));
if (retiredCodeFailures.length) throw new Error(`Retired emitted code residue: ${retiredCodeFailures.join(', ')}`);

const WASM_EVAL_SOURCE = "'wasm-unsafe-eval'";
const DEFAULT_DIST_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://mc.yandex.ru https://*.yandex.ru https://mc.yandex.com https://*.yandex.com https://cdn.jsdelivr.net; img-src 'self' https://gospod-bog.ru https://mc.yandex.ru https://*.yandex.ru https://mc.yandex.com https://*.yandex.com https://commons.wikimedia.org https://upload.wikimedia.org https://thumb.wikimedia.org https://cdn.loc.gov https://tile.loc.gov https://www.ritmeyer.com https://*.nasa.gov https://bibleplaces.photoshelter.com data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' https://mc.yandex.ru https://*.yandex.ru https://mc.yandex.com https://*.yandex.com wss://mc.yandex.ru wss://*.yandex.ru wss://mc.yandex.com wss://*.yandex.com https://huggingface.co https://*.aws.cdn.hf.co https://cdn.jsdelivr.net; frame-src 'self' https://mc.yandex.ru https://*.yandex.ru https://mc.yandex.com https://*.yandex.com; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self';";

function cspMetaTag(html) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  return tags.find((tag) => /http-equiv\s*=\s*["']Content-Security-Policy["']/i.test(tag)) || '';
}
function transformCspContent(tag, transform) {
  return tag ? tag.replace(/content\s*=\s*(["])([\s\S]*?)\1/i, (_match, quote, content) => `content=${quote}${transform(content)}${quote}`) : tag;
}
function addWasmUnsafeEval(tag) {
  return transformCspContent(tag, (content) => content.replace(/((?:^|;)\s*script-src\s+)([^;]*)/i, (directive, prefix, sources) => {
    const tokens = sources.trim().split(/\s+/).filter(Boolean);
    return tokens.includes(WASM_EVAL_SOURCE) ? directive : `${prefix}${tokens.concat(WASM_EVAL_SOURCE).join(' ')}`;
  }));
}
function addFormAction(tag) {
  if (!tag || /(?:^|;)\s*form-action\b/i.test(tag)) return tag;
  return transformCspContent(tag, (content) => `${content.trim().replace(/;+\s*$/, '')}; form-action 'self';`);
}
function cspHasScriptSource(tag, source) {
  const content = String(tag).match(/content\s*=\s*(["])([\s\S]*?)\1/i);
  const directive = content && content[2].match(/(?:^|;)\s*script-src\s+([^;]*)/i);
  return Boolean(directive && directive[1].trim().split(/\s+/).includes(source));
}
// Only this edition may open the two reviewed, user-activated video frames.
// Retain the site policy for all other origins, resources and documents.
const lawsonRoute = path.join(DIST, 'articles', 'steven-lawson-samoobman-i-publichnyy-golos', 'index.html');
const sermonPlayers = require('../src/data/journal/sermonPlayers.json');
const streams = Object.values(sermonPlayers).map(r => r.stream);
const frames = Object.values(sermonPlayers).map(r => r.player);
for (const [source, {player, stream, cues}] of Object.entries(sermonPlayers)) {
  const match = /^https:\/\/www\.sermonaudio\.com\/sermons\/(\d+)$/.exec(source);
  if (!match || stream !== 'https://cloud.sermonaudio.com/media/video/abr/' + match[1] + '.m3u8' ||
      player !== 'https://www.sermonaudio.com/embed/classic/player/v/' + match[1])
    throw new Error('Unexpected external player: ' + player);
  let previous = 0;
  if (!Array.isArray(cues) || !cues.length) throw new Error('Missing RU subtitles');
  for (const [begin, end, text] of cues) {
    if (!Number.isFinite(begin) || !Number.isFinite(end) || begin < previous || end <= begin ||
        typeof text !== 'string' || !text.trim() || text.split('\n').length > 2 || text.length / (end - begin) > 18)
      throw new Error('Invalid subtitle at ' + begin);
    previous = end;
  }
}
function hardenCsp(html, file) {
  const unchanged = { html, changed: false, injected: false, formFixed: false, wasmFixed: false };
  if (!/<html\b/i.test(html) || !/<head\b/i.test(html)) return unchanged;
  const current = cspMetaTag(html);
  if (current) {
    const withWasm = addWasmUnsafeEval(current);
    const next = addFormAction(withWasm);
    return next === current ? unchanged : { html: html.replace(current, next), changed: true, injected: false, formFixed: next !== withWasm, wasmFixed: withWasm !== current };
  }
  const policy = file === lawsonRoute
    ? DEFAULT_DIST_CSP.replace("frame-src 'self'", "frame-src 'self' " + frames.join(' '))
      .replace(/(media-src|connect-src) 'self'/g, "$1 'self' " + streams.join(' ') + " https://mall-video-cloud.sermonaudio.com")
    : DEFAULT_DIST_CSP;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  return /<meta\s+charset=/i.test(html)
    ? { html: html.replace(/(<meta\s+charset=[^>]*>)/i, `$1\n${meta}`), changed: true, injected: true, formFixed: false, wasmFixed: false }
    : { html: html.replace(/(<head\b[^>]*>)/i, `$1\n${meta}`), changed: true, injected: true, formFixed: false, wasmFixed: false };
}

let cspFilesTouched = 0;
let cspInjected = 0;
let cspFormFixed = 0;
let cspWasmFixed = 0;
let cspWasmVerified = 0;
const cspFailures = [];
for (const file of htmlFiles) {
  const source = fs.readFileSync(file, 'utf8');
  const result = hardenCsp(source, file);
  if (result.changed) {
    cspFilesTouched += 1;
    if (result.injected) cspInjected += 1;
    if (result.formFixed) cspFormFixed += 1;
    if (result.wasmFixed) cspWasmFixed += 1;
    if (!DRY_RUN) fs.writeFileSync(file, result.html, 'utf8');
  }
  if (!/<html\b/i.test(result.html) || !/<head\b/i.test(result.html)) continue;
  if (!cspHasScriptSource(cspMetaTag(result.html), WASM_EVAL_SOURCE)) cspFailures.push(path.relative(DIST, file));
  else cspWasmVerified += 1;
}
if (cspFailures.length) throw new Error(`CSP hardening failed in ${cspFailures.join(', ')}`);

const projector = spawnSync(process.execPath, [PROJECTOR, ...(DRY_RUN ? ['--dry-run'] : [])], { cwd: ROOT, stdio: 'inherit', encoding: 'utf8' });
if (projector.error) throw projector.error;
if (projector.status !== 0) throw new Error(`Relation projector failed with exit code ${projector.status}`);

const editorialProjector = spawnSync(
  process.execPath,
  [EDITORIAL_PROJECTOR, '--project-dist', ...(DRY_RUN ? ['--dry-run'] : [])],
  { cwd: ROOT, stdio: 'inherit', encoding: 'utf8' }
);
if (editorialProjector.error) throw editorialProjector.error;
if (editorialProjector.status !== 0) throw new Error(`Editorial metadata projector failed with exit code ${editorialProjector.status}`);

const readerLinearProjector = spawnSync(
  process.execPath,
  [READER_LINEAR_PROJECTOR, '--root', 'dist', ...(DRY_RUN ? ['--dry-run'] : [])],
  { cwd: ROOT, stdio: 'inherit', encoding: 'utf8' }
);
if (readerLinearProjector.error) throw readerLinearProjector.error;
if (readerLinearProjector.status !== 0) throw new Error(`Reader linear-text projector failed with exit code ${readerLinearProjector.status}`);

const sitemapImages = projectSitemapImages({ root: DIST, htmlFiles, dryRun: DRY_RUN });

console.log(`\n⚡ astro-cache-bust-postbuild.js${DRY_RUN ? ' [DRY RUN]' : ''}\n`);
console.log(`  HTML files scanned:       ${htmlFiles.length}`);
console.log(`  Files touched:            ${filesTouched}`);
console.log(`  Hash replacements:        ${replacements}`);
console.log(`  Governed runtime assets:  ${RUNTIME_ASSETS.length}`);
console.log(`  Consent-gated HTML pages transformed: ${consentFiles}`);
console.log(`  CSP files touched:        ${cspFilesTouched} (injected: ${cspInjected}, form-action fixed: ${cspFormFixed}, wasm fixed: ${cspWasmFixed})`);
console.log(`  CSP WASM verified:        ${cspWasmVerified}`);
console.log(`  Sitemap images:           ${sitemapImages.inserted} inserted, ${sitemapImages.replaced} synchronized, ${sitemapImages.unchanged} unchanged`);
console.log(DRY_RUN ? '\n  (dry-run: nothing written)' : '\n✅ dist asset, CSP, Atlas, relation, editorial metadata, reader semantic projection and sitemap image drift → 0');
