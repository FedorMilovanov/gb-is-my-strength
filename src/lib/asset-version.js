// Asset version helper — central source of truth for cache-busted assets
// Replaces hardcoded ?v=xxx in 36+ Astro PageHead components (PC-003)
// Run `node scripts/cache-bust.js` to update VERSIONS below after CSS/JS changes

export const ASSET_VERSIONS = {
  'css/command-palette.css': 'ad690c3b',
  'css/enhancements-runtime.css': 'd195a91d',
  'css/floating-cluster.css': 'dc88e38e',
  'css/highlights-runtime.css': '57a53df0',
  'css/home.css': '4a2fa9a3',
  'css/mobile-hotfix.css': '7e8cac2e',
  'css/nagornaya-mobile-toc.css': '623e0845',
  'css/reader-preferences.css': '731a0689',
  'css/series-manuscript.css': '77915032',
  'css/series-samizdat.css': '6d9658bd',
  'css/site.css': '433ae7c3',
  'css/sw-toast.css': '2e540077',
  'css/tts-download-notice.css': 'a72ba924',
  'fonts/fonts.css': '14332eea',
  'js/bookmark-engine.js': 'e7d193e0',
  'js/enhancements.js': '72ed09b1',
  'js/floating-cluster-controller.js': '738ca853',
  'js/glossary.js': '96636792',
  'js/highlights.js': 'e4089643',
  'js/nagornaya-bar-extras.js': '0d09c638',
  'js/nagornaya-mobile-toc.js': 'c18bb8f0',
  'js/reader-library-dock.js': '215fecef',
  'js/reader-library-navigation.js': 'a60b5452',
  'js/reader-library-presenter.js': '3df72e8a',
  'js/reader-library-ranges.js': '2319a958',
  'js/reader-library-record-transactions.js': 'ecb28bb6',
  'js/reader-library-research-core.js': '1ab03704',
  'js/reader-library-selection.js': '9473eecd',
  'js/reader-library-storage.js': 'c5ca73c9',
  'js/reader-library-v3.js': '37f4304d',
  'js/reader-preferences-head.js': 'dd2cf999',
  'js/reader-preferences.js': 'f7880f37',
  'js/reader-state.js': 'b5ffaed9',
  'js/scroll-perf.js': '454d6f7b',
  'js/search.js': 'fa1a6938',
  'js/site-consent.js': '04a77ada',
  'js/site-utils.js': '0d89f0ab',
  'js/site.js': '72a0db03',
  'js/sw-register.js': '921dd6a2',
  'js/vosk-custom-terms.json': 'bf5ae0e3',
  'js/vosk-stress-lookup.js': '2c33f2e9',
  'js/vosk-stress-marker.bin': '3ae166fc',
  'js/vosk-tts-core.js': '431034cc',
  'js/vosk-tts-engine.js': '868168e5',
  'js/vosk-tts-worker.js': '4acb3d42',
  'nagornaya/tw.min.css': 'bee34e73',
};

export function assetUrl(path) {
  const clean = String(path).replace(/^\//, '');
  const v = ASSET_VERSIONS[clean];
  return v ? `/${clean}?v=${v}` : `/${clean}`;
}
