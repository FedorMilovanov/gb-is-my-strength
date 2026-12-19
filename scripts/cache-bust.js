#!/usr/bin/env node
/**
 * Asset revision drift checker / explicit source rewriter.
 *
 * Default mode is READ-ONLY CHECK. It computes content hashes and reports every
 * stale source reference without writing. Any drift exits non-zero.
 *
 * Explicit write mode is retained only as a migration bridge:
 *   node scripts/cache-bust.js --write
 *
 * Route profiles are the current legacy/reference authority. HTML declared
 * legacyStatus=reference-only is immutable snapshot evidence and is therefore
 * intentionally excluded from both drift checking and source rewriting. Active,
 * authoritative and unprofiled HTML remain conservatively covered.
 *
 * The long-term target is a generated asset manifest (#56/#64), not permanent
 * source rewriting. Historical implementation is archived under
 * scripts/legacy-generators/.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  classifyLegacyAuthority,
  validateLegacyAuthorityProfile,
} = require('./lib/legacy-source-authority');
const { loadRouteRecords } = require('./lib/route-source-contract');
const {
  collectProductSourceSurfaces,
  auditGovernedResourceVersions,
  synchronizeGovernedResourceVersions,
  assertSourceSurfaceMutationContract,
} = require('./lib/product-source-surfaces');

const ROOT = path.resolve(__dirname, '..');
const WRITE = process.argv.includes('--write');
const CHECK = !WRITE;
const { ASSETS } = require('./cache-bust-assets');

function md5short(relPath, inMemoryText = null) {
  const abs = path.join(ROOT, relPath);
  let bytes;
  if (typeof inMemoryText === 'string') bytes = Buffer.from(inMemoryText, 'utf8');
  else {
    if (!fs.existsSync(abs)) return null;
    bytes = fs.readFileSync(abs);
  }
  // Version URLs must fingerprint the same bytes on Windows and Linux. Git
  // enforces LF for text assets through .gitattributes, but an editor can
  // reintroduce CRLF into a Windows working tree before the next commit.
  // Refuse to mint a digest for bytes Git will silently normalize on commit.
  if (/\.(?:css|html|js|json|xml|svg|md|yml|yaml|txt)$/i.test(relPath)
      && bytes.includes(Buffer.from([13, 10]))) {
    throw new Error(`Governed text asset uses CRLF instead of Git-canonical LF: ${relPath}. Normalize line endings before updating asset revisions.`);
  }
  return crypto.createHash('md5').update(bytes).digest('hex').slice(0, 8);
}

function repoRel(abs) {
  return path.relative(ROOT, abs).replace(/\\/g, '/');
}

function resolveRepoHtml(value) {
  const rel = String(value || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!rel || !rel.endsWith('.html')) return null;
  const abs = path.resolve(ROOT, rel);
  if (abs === ROOT || !abs.startsWith(`${ROOT}${path.sep}`)) return null;
  return { rel, abs };
}

function productionAuthorityEntries(records) {
  return records
    .filter((record) => record.owner?.owner === 'astro' && record.owner?.status === 'production-dist')
    .map((record) => ({
      name: record.route,
      route: record.route,
      label: record.profileFile || record.route,
      profile: record.profile,
    }));
}

function deriveReferenceOnlyHtmlPaths(entries, options = {}) {
  const protectedPaths = new Set();
  const claimedBy = new Map();
  const pathExists = typeof options.pathExists === 'function'
    ? options.pathExists
    : (rel) => {
        const target = resolveRepoHtml(rel);
        return Boolean(target && fs.existsSync(target.abs));
      };

  for (const entry of entries) {
    const name = entry.name || 'route-profile';
    const route = entry.route || '';
    const profile = entry.profile;
    const profileLabel = entry.label || name;

    // Production route profiles must validate retained storage through the
    // central logical-reference resolver. Synthetic fixtures without route
    // identity may still inject a logical pathExists contract.
    const validationOptions = route
      ? { route, resolveReferenceForRoute: options.resolveReferenceForRoute }
      : { pathExists };
    const issues = validateLegacyAuthorityProfile(profile, validationOptions);
    if (issues.length) {
      throw new Error(`cache-bust legacy authority invalid for ${profileLabel}: ${issues.join(' | ')}`);
    }

    const authority = classifyLegacyAuthority(profile);
    if (authority.status === 'absent') continue;

    // This remains the logical root-corpus identity, not the physical storage
    // location. Quarantine files live outside collectHTML() and must never
    // become a second cache-bust rewrite corpus.
    const target = resolveRepoHtml(profile.legacyPath);
    if (!target) {
      throw new Error(`cache-bust legacyPath must be repository HTML for ${profileLabel}: ${profile.legacyPath || '(missing)'}`);
    }

    // Uniqueness is global across every explicit non-absent claimant. A
    // reference-only profile must never be able to hide an active canonical or
    // runtime-required HTML source from revision checking.
    const previous = claimedBy.get(target.abs);
    if (previous && previous !== name) {
      throw new Error(`cache-bust duplicate legacyPath ${target.rel}: ${previous}, ${name}`);
    }
    claimedBy.set(target.abs, name);

    if (authority.status === 'reference-only') {
      if (target.abs === path.join(ROOT, '404.html')) {
        throw new Error('cache-bust 404.html must remain an active utility surface, not reference-only');
      }
      protectedPaths.add(target.abs);
    }
  }

  return protectedPaths;
}

function deriveBuiltAppHtmlPaths(records, options = {}) {
  const protectedPaths = new Set();
  const pathExists = typeof options.pathExists === 'function'
    ? options.pathExists
    : (rel) => {
        const target = resolveRepoHtml(rel);
        return Boolean(target && fs.existsSync(target.abs));
      };

  for (const record of records) {
    if (record?.owner?.owner !== 'built-app') continue;
    const route = record.route || '(unknown built app)';
    if (record.owner.status !== 'copy-as-built-asset') {
      throw new Error(`cache-bust built-app owner must use copy-as-built-asset status: ${route}`);
    }
    const target = resolveRepoHtml(record.profile?.legacyPath);
    if (!target || !pathExists(target.rel)) {
      throw new Error(`cache-bust built-app entry HTML missing for ${route}: ${record.profile?.legacyPath || '(missing)'}`);
    }
    protectedPaths.add(target.abs);
  }

  return protectedPaths;
}

function collectProtectedHtmlPaths() {
  const { records } = loadRouteRecords();
  const protectedPaths = deriveReferenceOnlyHtmlPaths(productionAuthorityEntries(records));

  // Built apps are independent shipped artifacts, not Astro migration shadows.
  // Their explicit route owner is the mutation authority: cache-bust may
  // version callers of the app, but must never rewrite the built artifact.
  for (const file of deriveBuiltAppHtmlPaths(records)) protectedPaths.add(file);

  return protectedPaths;
}

function collectHTML(dir, acc = []) {
  const SKIP_DIRS = new Set([
    'node_modules', 'dist', 'out', 'build', 'coverage', 'reports', 'audit',
    '_build-tools', 'src', 'scripts', 'docs', 'migration'
  ]);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectHTML(full, acc);
    else if (entry.name.endsWith('.html')) acc.push(full);
  }
  return acc;
}

function collectAstro(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectAstro(full, acc);
    else if (entry.name.endsWith('.astro')) acc.push(full);
  }
  return acc;
}

function rewriteAstro(source, hashes) {
  let updated = source;
  for (const [asset, hash] of Object.entries(hashes)) {
    if (!hash) continue;
    const escapedAsset = asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const versionedRe = new RegExp(`((?:\\.\\.\\/)*|/?)${escapedAsset}\\?v=[^\\s"'&}>]+`, 'g');
    updated = updated.replace(versionedRe, (_match, prefix) => `${prefix}${asset}?v=${hash}`);

    // Only static HTML-like href/src attributes are upgraded from an
    // unversioned reference. Calls such as assetUrl('js/site.js') are code,
    // not source URLs, and must remain untouched.
    const directAttrRe = new RegExp(`(\\b(?:href|src)\\s*=\\s*["'])((?:\\.\\.\\/)*|/?)${escapedAsset}(["'])`, 'g');
    updated = updated.replace(
      directAttrRe,
      (_match, open, prefix, close) => `${open}${prefix}${asset}?v=${hash}${close}`
    );
  }
  return updated;
}

function rewriteHTML(source, hashes) {
  let updated = source;
  for (const [asset, hash] of Object.entries(hashes)) {
    if (!hash) continue;
    const escapedAsset = asset.replace(/\./g, '\\.').replace(/\//g, '\\/');
    const re = new RegExp(`((?:\\.\\.\\/)*${escapedAsset})(?:\\?v=[^\\s"&]+)?`, 'g');
    updated = updated.replace(re, `$1?v=${hash}`);
  }
  return updated;
}

function expectedAssetVersionHelper(source, hashes) {
  const body = Object.keys(hashes)
    .filter((asset) => hashes[asset])
    .sort()
    .map((asset) => `  '${asset}': '${hashes[asset]}',`)
    .join('\n');
  return source.replace(
    /export const ASSET_VERSIONS = \{[\s\S]*?\n\};/,
    `export const ASSET_VERSIONS = {\n${body}\n};`
  );
}

function assertRewriteAstroContract() {
  const fixture = [
    '<link rel="stylesheet" href="/css/site.css">',
    '<script src="../../js/site.js"></script>',
    "<script>assetUrl('js/site.js')</script>",
  ].join('\n');
  const expected = [
    '<link rel="stylesheet" href="/css/site.css?v=11111111">',
    '<script src="../../js/site.js?v=22222222"></script>',
    "<script>assetUrl('js/site.js')</script>",
  ].join('\n');
  const actual = rewriteAstro(fixture, {
    'css/site.css': '11111111',
    'js/site.js': '22222222',
  });
  if (actual !== expected) {
    throw new Error(`Astro asset rewrite contract failed\nEXPECTED:\n${expected}\nACTUAL:\n${actual}`);
  }
}

function assertAuthorityMutationContract() {
  const syntacticHtmlExists = (rel) => Boolean(resolveRepoHtml(rel));
  const derive = (entries, options = {}) => deriveReferenceOnlyHtmlPaths(entries, {
    pathExists: syntacticHtmlExists,
    ...options,
  });
  const expectFailure = (label, entries, pattern, options = {}) => {
    let failure = null;
    try {
      derive(entries, options);
    } catch (error) {
      failure = error;
    }
    if (!failure) throw new Error(`cache-bust mutation survived: ${label}`);
    if (pattern && !pattern.test(String(failure.message))) {
      throw new Error(`cache-bust mutation failed for wrong reason (${label}): ${failure.message}`);
    }
  };

  expectFailure(
    'missing legacyStatus',
    [{ name: 'missing.json', profile: { legacyPath: 'index.html' } }],
    /missing explicit legacyStatus/
  );
  expectFailure(
    'unknown legacyStatus',
    [{ name: 'unknown.json', profile: { legacyStatus: 'mystery', legacyPath: 'index.html' } }],
    /unknown legacyStatus/
  );
  expectFailure(
    'path traversal',
    [{ name: 'traversal.json', profile: { legacyStatus: 'reference-only', legacyPath: '../outside.html' } }],
    /declared legacyPath not found/
  );
  expectFailure(
    'non-HTML legacyPath',
    [{ name: 'non-html.json', profile: { legacyStatus: 'reference-only', legacyPath: 'legacy/data.json' } }],
    /declared legacyPath not found/
  );
  expectFailure(
    'active-vs-reference duplicate claim',
    [
      { name: 'active.json', profile: { legacyStatus: 'runtime-required', legacyPath: 'legacy/shared/index.html' } },
      { name: 'reference.json', profile: { legacyStatus: 'reference-only', legacyPath: 'legacy/shared/index.html' } },
    ],
    /duplicate legacyPath/
  );
  expectFailure(
    '404 reference-only claim',
    [{ name: '404.json', profile: { legacyStatus: 'reference-only', legacyPath: '404.html' } }],
    /404\.html must remain an active utility surface/
  );

  const valid = derive([
    { name: 'home-reference.json', profile: { legacyStatus: 'reference-only', legacyPath: '/index.html' } },
    { name: 'active.json', profile: { legacyStatus: 'runtime-required', legacyPath: 'legacy/active/index.html' } },
    { name: 'absent.json', profile: { legacyStatus: 'absent' } },
  ]);
  if (!valid.has(path.join(ROOT, 'index.html'))) {
    throw new Error('cache-bust contract: leading-slash reference path was not normalized/protected');
  }
  if (valid.has(path.join(ROOT, 'legacy/active/index.html'))) {
    throw new Error('cache-bust contract: runtime-required HTML must remain in mutable revision coverage');
  }

  const builtAppProtected = deriveBuiltAppHtmlPaths([
    {
      route: '/app/',
      owner: { owner: 'built-app', status: 'copy-as-built-asset' },
      profile: { legacyPath: 'app/index.html' },
    },
  ], {
    pathExists: (rel) => rel === 'app/index.html',
  });
  if (!builtAppProtected.has(path.join(ROOT, 'app/index.html'))) {
    throw new Error('cache-bust contract: explicit built-app entry was not protected');
  }
  let builtAppFailure = null;
  try {
    deriveBuiltAppHtmlPaths([
      {
        route: '/app/',
        owner: { owner: 'built-app', status: 'production-dist' },
        profile: { legacyPath: 'app/index.html' },
      },
    ], { pathExists: () => true });
  } catch (error) {
    builtAppFailure = error;
  }
  if (!builtAppFailure || !/copy-as-built-asset/.test(String(builtAppFailure.message))) {
    throw new Error('cache-bust contract: invalid built-app ownership status did not fail closed');
  }

  const filtered = productionAuthorityEntries([
    {
      route: '/dev/astro-test/',
      owner: { owner: 'astro', status: 'build-only' },
      profileFile: 'data/route-profiles/dev-astro-test.json',
      profile: { currentStatus: 'build-only', legacyPath: null },
    },
    {
      route: '/production/',
      owner: { owner: 'astro', status: 'production-dist' },
      profileFile: 'data/route-profiles/production.json',
      profile: { legacyStatus: 'reference-only', legacyPath: '/index.html' },
    },
  ]);
  if (filtered.length !== 1 || filtered[0].name !== '/production/') {
    throw new Error('cache-bust contract: build-only profile entered production authority corpus');
  }
  const filteredProtected = derive(filtered, {
    resolveReferenceForRoute: (route) => ({
      route,
      logicalPath: 'index.html',
      repositoryPath: 'migration/legacy-reference/index.html',
      absolutePath: path.join(ROOT, 'migration/legacy-reference/index.html'),
      exists: true,
    }),
  });
  if (!filteredProtected.has(path.join(ROOT, 'index.html'))) {
    throw new Error('cache-bust contract: valid production reference was lost after registry filtering');
  }

  const quarantineOnly = productionAuthorityEntries([{
    route: '/quarantine-only/',
    owner: { owner: 'astro', status: 'production-dist' },
    profileFile: 'data/route-profiles/quarantine-only.json',
    profile: { legacyStatus: 'reference-only', legacyPath: '/legacy/quarantined/index.html' },
  }]);
  const quarantineProtected = derive(quarantineOnly, {
    resolveReferenceForRoute: (route) => ({
      route,
      logicalPath: 'legacy/quarantined/index.html',
      repositoryPath: 'migration/legacy-reference/legacy/quarantined/index.html',
      absolutePath: path.join(ROOT, 'migration/legacy-reference/legacy/quarantined/index.html'),
      exists: true,
    }),
  });
  if (!quarantineProtected.has(path.join(ROOT, 'legacy/quarantined/index.html'))) {
    throw new Error('cache-bust contract: quarantine-only reference lost logical root-corpus identity');
  }

  expectFailure(
    'active+quarantine storage ambiguity',
    quarantineOnly,
    /ambiguity/,
    {
      resolveReferenceForRoute: () => {
        throw new Error('legacy reference storage ambiguity: active and quarantine copies both exist');
      },
    }
  );

  expectFailure(
    'production registry profile missing legacyStatus',
    productionAuthorityEntries([{
      route: '/production-missing/',
      owner: { owner: 'astro', status: 'production-dist' },
      profileFile: 'data/route-profiles/production-missing.json',
      profile: { legacyPath: 'index.html' },
    }]),
    /missing explicit legacyStatus/
  );

  console.log('  ✔ cache-bust authority mutation contract: 12/12 checks');
}

function assertProtectedHtmlBoundaryContract(protectedHtml, htmlFiles) {
  if (!protectedHtml.size) {
    throw new Error('cache-bust authority contract expected at least one protected HTML artifact');
  }

  const collected = new Set(htmlFiles.map((file) => path.resolve(file)));
  const protectedInCorpus = [...protectedHtml].filter((file) => collected.has(file));

  // A fully migrated reference set may have zero active-root snapshots in the
  // mutable corpus. Any logical reference that is still present there must stay
  // immutable, while quarantine storage remains outside collectHTML().
  for (const file of protectedInCorpus) {
    if (!fs.existsSync(file)) throw new Error(`cache-bust protected snapshot missing: ${repoRel(file)}`);
  }

  const utility404 = path.join(ROOT, '404.html');
  if (protectedHtml.has(utility404)) {
    throw new Error('cache-bust authority contract must not classify 404.html as protected');
  }
}

function inspectFile(file, transform, hashes, changes) {
  const source = fs.readFileSync(file, 'utf8');
  const expected = transform(source, hashes);
  if (expected === source) return;
  changes.push(path.relative(ROOT, file).replace(/\\/g, '/'));
  if (WRITE) fs.writeFileSync(file, expected, 'utf8');
}

function describeCorpusFailure(result) {
  if (result.unclassified.length) {
    return result.unclassified
      .map((item) => `${item.relative} (${item.extension || 'no extension'})`)
      .join('\n  - ');
  }
  return result.stale
    .map((item) => `${item.relative}: ${item.asset}?v=${item.actual} (expected ${item.expected})`)
    .join('\n  - ');
}

function assertCodeOwnedResourceRevisionCorpus(hashes, changes = []) {
  assertSourceSurfaceMutationContract();
  const surfaces = collectProductSourceSurfaces(ROOT);

  // Read-only mode remains strictly fail-closed: it reports drift and exits
  // non-zero without mutating runtime code.
  if (CHECK) {
    const result = auditGovernedResourceVersions(
      ROOT,
      ASSETS,
      hashes,
      surfaces,
      { skipExtensions: ['.html', '.astro'] },
    );

    if (result.unclassified.length) {
      throw new Error(
        'cache-bust source corpus omitted resource-producing source classes:\n  - '
        + result.unclassified
          .map((item) => `${item.relative} (${item.extension || 'no extension'})`)
          .join('\n  - ')
      );
    }
    if (result.stale.length) {
      throw new Error(
        'stale code-owned governed asset revision literal(s):\n  - '
        + result.stale
          .map((item) => `${item.relative}: ${item.asset}?v=${item.actual} (expected ${item.expected})`)
          .join('\n  - ')
      );
    }

    console.log(`  ✔ code-owned revision literals: ${result.checkedVersionedLiterals}`);
    return result;
  }

  // Explicit write mode must be able to complete the canonical regeneration:
  // rewrite code/data revision literals to a fixed point in memory (governed
  // assets embed each other's revisions), then expose the converged files and
  // final hashes for the normal write pass below. Non-convergence fails closed
  // with zero writes.
  const result = synchronizeGovernedResourceVersions(ROOT, ASSETS, hashes, surfaces, {
    skipExtensions: ['.html', '.astro'],
    rehash: (pending) => {
      const next = {};
      for (const asset of ASSETS) {
        const abs = path.join(ROOT, asset);
        next[asset] = md5short(asset, pending.has(abs) ? pending.get(abs) : null);
      }
      return next;
    },
  });

  if (!result.converged || result.unclassified.length) {
    const detail = describeCorpusFailure(result);
    throw new Error(
      `cache-bust code-owned revision synchronization did not converge (phase=${result.phase}):`
      + (detail ? `\n  - ${detail}` : '')
    );
  }

  for (const asset of ASSETS) {
    if (result.hashes[asset]) hashes[asset] = result.hashes[asset];
  }
  for (const item of result.files) {
    if (!fs.existsSync(item.file)) {
      throw new Error(`cache-bust code-owned write target missing: ${item.relative}`);
    }
    fs.writeFileSync(item.file, item.text, 'utf8');
    changes.push(item.relative);
  }
  console.log(
    `  ✔ code-owned revision literals synchronized: ${result.rewrittenLiterals} literal(s) in ${result.files.length} file(s), ${result.passes} pass(es)`
  );
  return result;
}

function main() {
  console.log(`\n⚡ asset revision ${WRITE ? 'WRITE' : 'READ-ONLY CHECK'}\n`);
  assertRewriteAstroContract();
  assertAuthorityMutationContract();

  const protectedHtml = collectProtectedHtmlPaths();
  const htmlFiles = collectHTML(ROOT);
  assertProtectedHtmlBoundaryContract(protectedHtml, htmlFiles);

  const hashes = {};
  const missingAssets = [];
  for (const asset of ASSETS) {
    const hash = md5short(asset);
    hashes[asset] = hash;
    if (hash) console.log(`  ✔ ${asset.padEnd(30)} → ?v=${hash}`);
    else {
      missingAssets.push(asset);
      console.log(`  ❌ ${asset}: asset missing`);
    }
  }

  const changes = [];

  // Existing HTML/Astro ownership remains with rewriteHTML/rewriteAstro below.
  // This additive census covers the code/data source classes that the old
  // checker never inspected and fails closed rather than mutating runtime code
  // in read-only mode. Explicit --write converges those literals through the
  // same governed registry before the HTML/Astro pass.
  assertCodeOwnedResourceRevisionCorpus(hashes, changes);

  const helper = path.join(ROOT, 'src/lib/asset-version.js');
  if (fs.existsSync(helper)) inspectFile(helper, expectedAssetVersionHelper, hashes, changes);

  let protectedCount = 0;
  for (const file of htmlFiles) {
    if (protectedHtml.has(path.resolve(file))) {
      protectedCount += 1;
      continue;
    }
    inspectFile(file, rewriteHTML, hashes, changes);
  }
  for (const file of collectAstro(path.join(ROOT, 'src'))) inspectFile(file, rewriteAstro, hashes, changes);

  console.log(`  ↪ preserved protected HTML artifacts: ${protectedCount}`);
  console.log('\n' + '─'.repeat(60));
  if (missingAssets.length) {
    console.error(`❌ Missing declared assets: ${missingAssets.join(', ')}`);
  }
  if (!changes.length && !missingAssets.length) {
    console.log('✅ Asset revisions are synchronized; repository was not modified.\n');
    return;
  }

  if (changes.length) {
    console.log(`${WRITE ? '✎ Updated' : '❌ Stale'} files: ${changes.length}`);
    changes.slice(0, 100).forEach((file) => console.log(`  - ${file}`));
    if (changes.length > 100) console.log(`  …and ${changes.length - 100} more`);
  }

  if (WRITE && !missingAssets.length) {
    console.log('✅ Explicit asset revision write completed. Review and commit the diff.\n');
    return;
  }

  console.error('Run explicitly to regenerate: node scripts/cache-bust.js --write');
  process.exit(1);
}

main();