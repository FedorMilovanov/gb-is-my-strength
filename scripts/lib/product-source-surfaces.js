'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

// This is a source-kind contract, not a route allowlist. Product code is
// discovered from the repository tree; only root tooling/evidence/build outputs
// are excluded. A product-owned nested directory must never disappear merely
// because it happens to be named "docs", "audit", "build", etc.
const EXCLUDED_DIR_NAMES = new Set([
  '.git', '.github', '.astro', 'node_modules', 'dist', 'out', 'build', 'coverage',
  'reports', 'audit', 'scripts', 'docs', 'migration', 'tools', 'pagefind',
]);

const CONTROL_EXTENSIONS = new Set([
  '.html', '.astro', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mdx',
]);

const RESOURCE_EXTENSIONS = new Set([
  ...CONTROL_EXTENSIONS,
  '.json', '.css',
]);

const DOCUMENTATION_EXTENSIONS = new Set(['.md', '.txt', '.rst', '.adoc']);
const CONTROL_SIGNAL_RE = /<button\b|(?:document\s*\.\s*)?createElement\s*\(\s*['"`]button['"`]\s*\)/i;
const STREAM_PROBE_CHUNK_BYTES = 64 * 1024;

function repoRel(root, file) {
  return path.relative(root, file).replace(/\\/g, '/');
}

function shouldExcludeRelative(relative) {
  const [rootSegment] = String(relative || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean);
  return Boolean(rootSegment && EXCLUDED_DIR_NAMES.has(rootSegment));
}

function isInsideRoot(root, candidate) {
  const normalizedRoot = path.resolve(root);
  const normalizedCandidate = path.resolve(candidate);
  return normalizedCandidate === normalizedRoot
    || normalizedCandidate.startsWith(`${normalizedRoot}${path.sep}`);
}

function validateInternalSymlink(root, link, relative) {
  let resolved;
  try { resolved = fs.realpathSync(link); }
  catch (error) {
    throw new Error(`source-surface symlink is broken (${relative}): ${error.message}`);
  }
  if (!isInsideRoot(root, resolved)) {
    throw new Error(`source-surface symlink escapes repository root: ${relative} -> ${resolved}`);
  }
  const targetRelative = repoRel(root, resolved);
  if (shouldExcludeRelative(targetRelative)) {
    throw new Error(`source-surface symlink aliases excluded root: ${relative} -> ${targetRelative}`);
  }
  return targetRelative;
}

function walkRepository(root, dir = root, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const relative = repoRel(root, full);
    if (entry.isDirectory()) {
      if (!shouldExcludeRelative(relative)) walkRepository(root, full, output);
      continue;
    }
    if (shouldExcludeRelative(relative)) continue;
    if (entry.isSymbolicLink()) {
      // Internal tracked aliases are valid repository structure, but following
      // them here would double-count the canonical target and can create cycles.
      // Validate containment/authority and let the real target be visited once
      // through its canonical repository path.
      validateInternalSymlink(root, full, relative);
      continue;
    }
    if (!entry.isFile()) {
      throw new Error(`source-surface corpus requires regular files: ${relative}`);
    }
    output.push(full);
  }
  return output;
}

function sourceKind(file) {
  return path.extname(file).toLowerCase();
}

function isDocumentationOnly(root, file) {
  const extension = sourceKind(file);
  if (!DOCUMENTATION_EXTENSIONS.has(extension)) return false;
  const relative = repoRel(root, file);
  // src/**/*.md is a potential published-content class and must not be
  // dismissed as documentation without an explicit source-kind decision.
  return !relative.startsWith('src/');
}

function collectProductSourceSurfaces(root) {
  const files = walkRepository(root);
  return {
    controlFiles: files.filter((file) => CONTROL_EXTENSIONS.has(sourceKind(file))).sort(),
    resourceFiles: files.filter((file) => RESOURCE_EXTENSIONS.has(sourceKind(file))).sort(),
    allFiles: files.sort(),
  };
}

function readDeclaredTextSource(file, relative = file) {
  let stat;
  try { stat = fs.statSync(file); }
  catch (error) {
    throw new Error(`declared source unreadable (${relative}): ${error.message}`);
  }
  if (!stat.isFile()) throw new Error(`declared source is not a regular file: ${relative}`);

  let value;
  try { value = fs.readFileSync(file, 'utf8'); }
  catch (error) {
    throw new Error(`declared source cannot be decoded (${relative}): ${error.message}`);
  }
  if (value.includes('\u0000')) {
    throw new Error(`declared source contains NUL/binary data: ${relative}`);
  }
  return value;
}

function createChunkPatternProbe(pattern, overlap = 512) {
  const flags = pattern.flags.replace(/g/g, '');
  const stablePattern = new RegExp(pattern.source, flags);
  let carry = '';
  return (chunk) => {
    const text = carry + String(chunk || '');
    stablePattern.lastIndex = 0;
    const matched = stablePattern.test(text);
    carry = text.slice(-Math.max(1, overlap));
    return matched;
  };
}

function streamFileHasPattern(file, pattern, options = {}) {
  const relative = options.relative || file;
  const overlap = options.overlap || 512;
  let stat;
  try { stat = fs.statSync(file); }
  catch (error) {
    throw new Error(`unclassified source probe unreadable (${relative}): ${error.message}`);
  }
  if (!stat.isFile()) throw new Error(`unclassified source probe is not a regular file: ${relative}`);

  let fd;
  try { fd = fs.openSync(file, 'r'); }
  catch (error) {
    throw new Error(`unclassified source probe cannot open (${relative}): ${error.message}`);
  }

  const buffer = Buffer.allocUnsafe(STREAM_PROBE_CHUNK_BYTES);
  const probe = createChunkPatternProbe(pattern, overlap);
  try {
    while (true) {
      const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (!bytesRead) return false;
      // All producer sentinels are ASCII. latin1 keeps byte identity across
      // arbitrary UTF-8/binary chunks without allocating the whole file.
      const chunk = buffer.subarray(0, bytesRead).toString('latin1');
      if (probe(chunk)) return true;
      // A NUL proves this is binary for our text-source purposes. Stop after
      // checking the same chunk so a signal immediately before NUL is not lost.
      if (chunk.includes('\u0000')) return false;
    }
  } catch (error) {
    throw new Error(`unclassified source probe failed (${relative}): ${error.message}`);
  } finally {
    try { fs.closeSync(fd); } catch { /* best-effort close after deterministic result */ }
  }
}

function countControlSignals(source) {
  const text = String(source || '');
  const staticButtons = (text.match(/<button\b/gi) || []).length;
  const dynamicButtonFactories = (text.match(/(?:document\s*\.\s*)?createElement\s*\(\s*['"`]button['"`]\s*\)/gi) || []).length;
  return {
    staticButtons,
    dynamicButtonFactories,
    total: staticButtons + dynamicButtonFactories,
  };
}

function auditControlSurfaceCorpus(root, surfaces = collectProductSourceSurfaces(root)) {
  const included = new Set(surfaces.controlFiles.map((file) => path.resolve(file)));
  const producerFiles = [];
  const unclassified = [];
  let staticButtons = 0;
  let dynamicButtonFactories = 0;
  let jsFamilyControls = 0;

  for (const file of surfaces.allFiles) {
    const resolved = path.resolve(file);
    const isIncluded = included.has(resolved);
    const relative = repoRel(root, file);
    const extension = sourceKind(file);

    if (!isIncluded) {
      // JSON/CSS are already explicitly classified as resource-only source
      // kinds. A literal "<button" inside data or CSS text is not evidence of
      // an omitted DOM producer class. Only genuinely unknown source kinds are
      // probed for producer sentinels here.
      if (RESOURCE_EXTENSIONS.has(extension)) continue;
      if (isDocumentationOnly(root, file)) continue;
      if (streamFileHasPattern(file, CONTROL_SIGNAL_RE, { relative })) {
        unclassified.push({ file, relative, extension, signal: 'button-producer' });
      }
      continue;
    }

    const source = readDeclaredTextSource(file, relative);
    if (!CONTROL_SIGNAL_RE.test(source)) continue;
    const counts = countControlSignals(source);
    const record = { file, relative, extension, ...counts };
    producerFiles.push(record);
    staticButtons += counts.staticButtons;
    dynamicButtonFactories += counts.dynamicButtonFactories;
    if (['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx'].includes(extension)) {
      jsFamilyControls += counts.total;
    }
  }

  return {
    producerFiles,
    unclassified,
    staticButtons,
    dynamicButtonFactories,
    jsFamilyControls,
    totalControls: staticButtons + dynamicButtonFactories,
  };
}

function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function versionLiteralPattern(asset, captureValue = false) {
  const token = "[^\\s\"'`&}>),;]+";
  return new RegExp(
    `${escapeRe(asset)}\\?v=${captureValue ? `(${token})` : token}`,
    'gi',
  );
}

function governedVersionProducerPattern(assets) {
  const values = [...new Set(assets.filter(Boolean))];
  if (!values.length) return /$a/;
  return new RegExp(`(?:${values.map(escapeRe).join('|')})\\?v=`, 'i');
}

function scanGovernedVersionLiterals(source, assets, expectedHashes) {
  const findings = [];
  const text = String(source || '');
  for (const asset of assets) {
    const expected = expectedHashes[asset];
    if (!expected) continue;
    const pattern = versionLiteralPattern(asset, true);
    for (const match of text.matchAll(pattern)) {
      const actual = String(match[1]).toLowerCase();
      if (actual !== String(expected).toLowerCase()) {
        findings.push({ asset, expected, actual, index: match.index });
      }
    }
  }
  return findings;
}

function rewriteGovernedVersionLiterals(source, assets, expectedHashes) {
  let text = String(source || '');
  let rewritten = 0;
  for (const asset of assets) {
    const expected = expectedHashes[asset];
    if (!expected) continue;
    const pattern = versionLiteralPattern(asset, true);
    text = text.replace(pattern, (match, actual) => {
      if (String(actual).toLowerCase() === String(expected).toLowerCase()) return match;
      rewritten += 1;
      return `${match.slice(0, match.length - (String(actual).length + 3))}?v=${expected}`;
    });
  }
  return { text, rewritten };
}

function defaultAssetHashBytes(bytes) {
  return crypto.createHash('md5').update(bytes).digest('hex').slice(0, 8);
}

// Synchronize governed `?v=` literals in code/data sources to a fixed point
// without touching the working tree. A governed asset that embeds another
// asset's revision changes its own digest when rewritten, so the caller's hash
// authority must be recomputed after every in-memory pass. Non-convergent
// graphs (cycles or oscillation) fail closed with zero writes.
function synchronizeGovernedResourceVersions(
  root,
  assets,
  initialHashes,
  surfaces = collectProductSourceSurfaces(root),
  options = {},
) {
  const skipExtensions = new Set(options.skipExtensions || []);
  const maxPasses = Math.max(1, Number(options.maxPasses) || 64);
  const rehash = typeof options.rehash === 'function'
    ? options.rehash
    : (pending) => {
        const next = {};
        for (const asset of assets) {
          const abs = path.resolve(root, asset);
          if (pending.has(abs)) {
            next[asset] = defaultAssetHashBytes(Buffer.from(pending.get(abs), 'utf8'));
            continue;
          }
          try {
            next[asset] = defaultAssetHashBytes(fs.readFileSync(abs));
          } catch {
            next[asset] = null;
          }
        }
        return next;
      };
  const pending = new Map();
  let hashes = { ...initialHashes };
  const seenStates = new Set();
  let rewrittenLiterals = 0;
  let checkedVersionedLiterals = 0;
  let lastResult = { stale: [], unclassified: [], checkedVersionedLiterals: 0 };
  let passes = 0;

  for (let pass = 1; pass <= maxPasses; pass += 1) {
    passes = pass;
    const result = auditGovernedResourceVersions(
      root,
      assets,
      hashes,
      surfaces,
      {
        skipExtensions: [...skipExtensions],
        readSource: (file, relative) => (pending.has(file)
          ? pending.get(file)
          : readDeclaredTextSource(file, relative)),
      },
    );
    lastResult = result;
    checkedVersionedLiterals = result.checkedVersionedLiterals;
    if (result.unclassified.length) {
      return {
        converged: false, phase: 'unclassified', passes,
        stale: result.stale, unclassified: result.unclassified,
        checkedVersionedLiterals, rewrittenLiterals, hashes, files: [],
      };
    }
    if (!result.stale.length) {
      return {
        converged: true, phase: 'converged', passes,
        stale: [], unclassified: [],
        checkedVersionedLiterals, rewrittenLiterals, hashes,
        files: [...pending.entries()].map(([file, text]) => ({
          file, relative: repoRel(root, file), text,
        })),
      };
    }
    const state = JSON.stringify(assets.map((asset) => [asset, hashes[asset] || null]));
    if (seenStates.has(state)) {
      return {
        converged: false, phase: 'cycle', passes,
        stale: result.stale, unclassified: [],
        checkedVersionedLiterals, rewrittenLiterals, hashes, files: [],
      };
    }
    seenStates.add(state);

    const staleFiles = new Map();
    for (const finding of result.stale) staleFiles.set(finding.file, finding);
    let passRewrites = 0;
    for (const file of staleFiles.keys()) {
      const relative = repoRel(root, file);
      const source = pending.has(file) ? pending.get(file) : readDeclaredTextSource(file, relative);
      const { text, rewritten } = rewriteGovernedVersionLiterals(source, assets, hashes);
      if (!rewritten || text === source) continue;
      pending.set(file, text);
      rewrittenLiterals += rewritten;
      passRewrites += rewritten;
    }
    if (!passRewrites) {
      return {
        converged: false, phase: 'stalled', passes,
        stale: result.stale, unclassified: [],
        checkedVersionedLiterals, rewrittenLiterals, hashes, files: [],
      };
    }
    const nextHashes = rehash(pending);
    if (!nextHashes || assets.some((asset) => !/^[a-f0-9]{8}$/.test(String(nextHashes[asset] || '')))) {
      return {
        converged: false, phase: 'unrehashable', passes,
        stale: result.stale, unclassified: [],
        checkedVersionedLiterals, rewrittenLiterals, hashes, files: [],
      };
    }
    hashes = nextHashes;
  }

  return {
    converged: false, phase: 'unstable', passes,
    stale: lastResult.stale, unclassified: [],
    checkedVersionedLiterals, rewrittenLiterals, hashes, files: [],
  };
}

function countGovernedVersionLiterals(source, assets) {
  const text = String(source || '');
  let count = 0;
  for (const asset of assets) count += (text.match(versionLiteralPattern(asset)) || []).length;
  return count;
}

function auditGovernedResourceVersions(
  root,
  assets,
  expectedHashes,
  surfaces = collectProductSourceSurfaces(root),
  options = {},
) {
  const included = new Set(surfaces.resourceFiles.map((file) => path.resolve(file)));
  const skipExtensions = new Set(options.skipExtensions || []);
  const readSource = typeof options.readSource === 'function'
    ? options.readSource
    : readDeclaredTextSource;
  const stale = [];
  const unclassified = [];
  let checkedVersionedLiterals = 0;
  const unknownPattern = governedVersionProducerPattern(assets);
  const unknownOverlap = Math.max(64, ...assets.map((asset) => String(asset).length + 32));

  for (const file of surfaces.allFiles) {
    const extension = sourceKind(file);
    if (skipExtensions.has(extension)) continue;
    const resolved = path.resolve(file);
    const isIncluded = included.has(resolved);
    const relative = repoRel(root, file);

    if (!isIncluded) {
      if (isDocumentationOnly(root, file)) continue;
      if (streamFileHasPattern(file, unknownPattern, { relative, overlap: unknownOverlap })) {
        unclassified.push({ file, relative, extension, signal: 'governed-version-producer' });
      }
      continue;
    }

    const source = readSource(file, relative);
    const literalCount = countGovernedVersionLiterals(source, assets);
    if (!literalCount) continue;
    checkedVersionedLiterals += literalCount;
    for (const finding of scanGovernedVersionLiterals(source, assets, expectedHashes)) {
      stale.push({ ...finding, file, relative, extension });
    }
  }

  return { stale, unclassified, checkedVersionedLiterals };
}

function assertSourceSurfaceMutationContract() {
  const requiredControlKinds = ['.html', '.astro', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mdx'];
  const missingKinds = requiredControlKinds.filter((ext) => !CONTROL_EXTENSIONS.has(ext));
  if (missingKinds.length) throw new Error(`source-surface contract omitted control source kinds: ${missingKinds.join(', ')}`);

  for (const rel of ['scripts/tool.js', 'docs/audit.md', '.github/workflows/check.yml']) {
    if (!shouldExcludeRelative(rel)) throw new Error(`source-surface root tooling boundary leaked: ${rel}`);
  }
  for (const rel of ['src/docs/runtime.js', 'src/components/audit/Button.astro', 'src/build/widget.ts']) {
    if (shouldExcludeRelative(rel)) throw new Error(`source-surface nested Product directory was hidden: ${rel}`);
  }

  if (!isInsideRoot('/repo', '/repo/public/images/example.webp')) {
    throw new Error('source-surface internal symlink containment contract rejected an in-repo target');
  }
  if (isInsideRoot('/repo', '/outside/example.webp')) {
    throw new Error('source-surface symlink containment contract accepted an external target');
  }

  for (const extension of ['.json', '.css']) {
    if (!RESOURCE_EXTENSIONS.has(extension) || CONTROL_EXTENSIONS.has(extension)) {
      throw new Error(`source-surface resource-only classification regressed for ${extension}`);
    }
  }
  if (RESOURCE_EXTENSIONS.has('.svelte') || CONTROL_EXTENSIONS.has('.svelte')) {
    throw new Error('source-surface unknown producer class was silently preclassified');
  }

  const controls = [
    '<button type="button">A</button>',
    'const a = `<button type="button">B</button>`;',
    "const b = document.createElement('button');",
    'const c = createElement("button");',
    'const d = document.createElement(`button`);',
  ].join('\n');
  const counts = countControlSignals(controls);
  if (counts.staticButtons !== 2 || counts.dynamicButtonFactories !== 3 || counts.total !== 5) {
    throw new Error(`source-surface control mutation survived: ${JSON.stringify(counts)}`);
  }

  const splitControl = createChunkPatternProbe(CONTROL_SIGNAL_RE, 128);
  if (splitControl('document.createEle')) {
    throw new Error('source-surface chunk probe produced an early control false positive');
  }
  if (!splitControl("ment('button')")) {
    throw new Error('source-surface chunk boundary hid an omitted control source class');
  }

  const assets = ['js/search.js'];
  const hashes = { 'js/search.js': '1234abcd' };
  const stale = scanGovernedVersionLiterals("script.src='/js/search.js?v=deadbeef'", assets, hashes);
  if (stale.length !== 1 || stale[0].actual !== 'deadbeef') {
    throw new Error('source-surface stale JS resource mutation survived');
  }
  const malformed = scanGovernedVersionLiterals("script.src='/js/search.js?v=oops'", assets, hashes);
  if (malformed.length !== 1 || malformed[0].actual !== 'oops') {
    throw new Error('source-surface malformed revision mutation survived');
  }
  const exact = scanGovernedVersionLiterals("script.src='/js/search.js?v=1234abcd'", assets, hashes);
  if (exact.length) throw new Error('source-surface exact JS resource literal was rejected');

  const splitResource = createChunkPatternProbe(governedVersionProducerPattern(assets), 128);
  if (splitResource('prefix /js/sea')) {
    throw new Error('source-surface chunk probe produced an early resource false positive');
  }
  if (!splitResource('rch.js?v=deadbeef')) {
    throw new Error('source-surface chunk boundary hid an omitted resource source class');
  }

  const helperInput = "assetUrl('js/search.js')";
  if (scanGovernedVersionLiterals(helperInput, assets, hashes).length) {
    throw new Error('source-surface scanner confused canonical helper input with a versioned public URL');
  }

  if (!isDocumentationOnly('/repo', '/repo/AGENTS-REFERENCE.md')) {
    throw new Error('source-surface contract failed to distinguish root documentation');
  }
  if (isDocumentationOnly('/repo', '/repo/src/content/example.md')) {
    throw new Error('source-surface contract silently exempted src Markdown publishing source');
  }

  const originalRead = fs.readFileSync;
  const originalStat = fs.statSync;
  try {
    fs.statSync = () => ({ isFile: () => true, size: 64 });
    fs.readFileSync = (file) => {
      if (file.includes('binary')) return 'prefix\u0000suffix';
      if (file.endsWith('.astro')) return '<script src="/js/search.js?v=deadbeef"></script>';
      return "script.src='/js/search.js?v=deadbeef'; document.createElement('button')";
    };

    const syntheticSurfaces = {
      resourceFiles: ['/repo/page.astro', '/repo/js/runtime.js'],
      allFiles: ['/repo/page.astro', '/repo/js/runtime.js'],
    };
    const additive = auditGovernedResourceVersions(
      '/repo', assets, hashes, syntheticSurfaces, { skipExtensions: ['.html', '.astro'] },
    );
    if (additive.stale.length !== 1 || additive.stale[0].extension !== '.js') {
      throw new Error('source-surface additive resource ownership mutation survived');
    }

    let binaryFailure = null;
    try {
      auditControlSurfaceCorpus('/repo', {
        controlFiles: ['/repo/js/binary-runtime.js'],
        allFiles: ['/repo/js/binary-runtime.js'],
      });
    } catch (error) {
      binaryFailure = error;
    }
    if (!binaryFailure || !/contains NUL\/binary data/.test(String(binaryFailure.message))) {
      throw new Error('source-surface binary declared source mutation survived');
    }
  } finally {
    fs.readFileSync = originalRead;
    fs.statSync = originalStat;
  }

  // Canonical writer contract: code-owned governed revisions must be
  // synchronizable to a fixed point without touching the working tree, and a
  // non-convergent graph must fail closed with zero writes.
  const rewriteStale = rewriteGovernedVersionLiterals(
    "script.src='/js/search.js?v=deadbeef' + '/js/search.js?v=1234abcd'",
    assets,
    hashes,
  );
  if (rewriteStale.rewritten !== 1
      || rewriteStale.text !== "script.src='/js/search.js?v=1234abcd' + '/js/search.js?v=1234abcd'") {
    throw new Error(`source-surface revision rewrite mutation survived: ${rewriteStale.text}`);
  }
  const rewriteMalformed = rewriteGovernedVersionLiterals("script.src='/js/search.js?v=oops'", assets, hashes);
  if (rewriteMalformed.rewritten !== 1 || rewriteMalformed.text !== "script.src='/js/search.js?v=1234abcd'") {
    throw new Error(`source-surface malformed revision rewrite mutation survived: ${rewriteMalformed.text}`);
  }
  const rewriteExact = rewriteGovernedVersionLiterals("script.src='/js/search.js?v=1234abcd'", assets, hashes);
  if (rewriteExact.rewritten !== 0 || rewriteExact.text !== "script.src='/js/search.js?v=1234abcd'") {
    throw new Error('source-surface exact revision was rewritten');
  }

  const syncRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'source-surface-sync-'));
  try {
    const syncAssets = ['js/a.js', 'js/b.js'];
    const writeFixture = (rel, text) => {
      const file = path.join(syncRoot, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text, 'utf8');
      return file;
    };
    const hashFile = (rel) => defaultAssetHashBytes(fs.readFileSync(path.join(syncRoot, rel)));

    // A governed asset embeds the revision of another governed asset: one
    // in-memory pass breaks the literal, the rehash pass publishes A's new
    // digest so the registry and every literal agree.
    const aText = "import('/js/b.js?v=deadbeef');\n";
    const bText = "export const b = 1;\n";
    writeFixture('js/a.js', aText);
    writeFixture('js/b.js', bText);
    const surfaces = collectProductSourceSurfaces(syncRoot);
    const initial = { 'js/a.js': hashFile('js/a.js'), 'js/b.js': hashFile('js/b.js') };
    const synced = synchronizeGovernedResourceVersions(syncRoot, syncAssets, initial, surfaces, { skipExtensions: [] });
    if (!synced.converged || synced.phase !== 'converged') {
      throw new Error(`source-surface synchronization did not converge: ${synced.phase}`);
    }
    if (synced.hashes['js/b.js'] !== initial['js/b.js']) {
      throw new Error('source-surface synchronization mutated an unchanged governed asset hash');
    }
    if (synced.hashes['js/a.js'] === initial['js/a.js']) {
      throw new Error('source-surface synchronization did not recompute the rewritten asset hash');
    }
    if (synced.files.length !== 1 || synced.files[0].relative !== 'js/a.js'
        || synced.files[0].text !== `import('/js/b.js?v=${initial['js/b.js']}');\n`) {
      throw new Error(`source-surface synchronization produced wrong output: ${JSON.stringify(synced.files)}`);
    }
    if (fs.readFileSync(path.join(syncRoot, 'js/a.js'), 'utf8') !== aText) {
      throw new Error('source-surface synchronization mutated the working tree before commit');
    }
    const syncedText = new Map(synced.files.map((item) => [path.resolve(item.file), item.text]));
    const afterSync = auditGovernedResourceVersions(syncRoot, syncAssets, synced.hashes, surfaces, {
      skipExtensions: [],
      readSource: (file, relative) => (syncedText.has(path.resolve(file))
        ? syncedText.get(path.resolve(file))
        : readDeclaredTextSource(file, relative)),
    });
    if (afterSync.stale.length) {
      throw new Error(`source-surface synchronized bytes still report stale literals: ${JSON.stringify(afterSync.stale)}`);
    }

    // Mutual embedded revisions cannot settle; the writer must reject the
    // cycle with zero proposed writes rather than oscillating forever.
    writeFixture('js/x.js', "import('/js/y.js?v=deadbeef');\n");
    writeFixture('js/y.js', "import('/js/x.js?v=deadbeef');\n");
    const cycleAssets = ['js/x.js', 'js/y.js'];
    const cycleSurfaces = collectProductSourceSurfaces(syncRoot);
    const cycleInitial = { 'js/x.js': hashFile('js/x.js'), 'js/y.js': hashFile('js/y.js') };
    const cycle = synchronizeGovernedResourceVersions(syncRoot, cycleAssets, cycleInitial, cycleSurfaces, { skipExtensions: [] });
    if (cycle.converged || cycle.files.length) {
      throw new Error(`source-surface non-convergent graph was accepted: ${JSON.stringify(cycle)}`);
    }
    if (!['cycle', 'unstable', 'stalled'].includes(cycle.phase)) {
      throw new Error(`source-surface non-convergent graph ended in unexpected phase: ${cycle.phase}`);
    }

    // An omitted producer class must fail closed before any rewrite is offered.
    writeFixture('js/widget.svelte', '<script>const s = "/js/a.js?v=deadbeef";</script>\n');
    const unclassifiedSync = synchronizeGovernedResourceVersions(
      syncRoot, syncAssets, synced.hashes, collectProductSourceSurfaces(syncRoot), { skipExtensions: [] },
    );
    if (unclassifiedSync.converged || unclassifiedSync.phase !== 'unclassified' || unclassifiedSync.files.length) {
      throw new Error('source-surface unclassified producer was silently synchronized');
    }
  } finally {
    fs.rmSync(syncRoot, { recursive: true, force: true });
  }
}

module.exports = {
  EXCLUDED_DIR_NAMES,
  CONTROL_EXTENSIONS,
  RESOURCE_EXTENSIONS,
  DOCUMENTATION_EXTENSIONS,
  CONTROL_SIGNAL_RE,
  STREAM_PROBE_CHUNK_BYTES,
  shouldExcludeRelative,
  isInsideRoot,
  validateInternalSymlink,
  isDocumentationOnly,
  collectProductSourceSurfaces,
  readDeclaredTextSource,
  createChunkPatternProbe,
  streamFileHasPattern,
  countControlSignals,
  auditControlSurfaceCorpus,
  scanGovernedVersionLiterals,
  rewriteGovernedVersionLiterals,
  synchronizeGovernedResourceVersions,
  countGovernedVersionLiterals,
  auditGovernedResourceVersions,
  assertSourceSurfaceMutationContract,
};