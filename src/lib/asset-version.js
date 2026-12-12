// Asset version helper — central source of truth for cache-busted assets
// Replaces hardcoded ?v=xxx in 36+ Astro PageHead components (PC-003)
// Run `node scripts/cache-bust.js` to update VERSIONS below after CSS/JS changes

export const ASSET_VERSIONS = {
  'css/command-palette.css': '3b88813f',
  'css/enhancements-runtime.css': 'd195a91d',
  'css/floating-cluster.css': 'c6b46f62',
  'css/highlights-runtime.css': '99e2937d',
  'css/home.css': '4a2fa9a3',
  'css/mobile-hotfix.css': '9cfd6aee',
  'css/nagornaya-mobile-toc.css': '623e0845',
  'css/reader-preferences.css': '731a0689',
  'css/series-manuscript.css': '77915032',
  'css/series-samizdat.css': '6d9658bd',
  'css/site.css': '30fbe0b7',
  'css/sw-toast.css': '2e540077',
  'css/tts-download-notice.css': 'a72ba924',
  'fonts/fonts.css': '14332eea',
  'js/bookmark-engine.js': 'e7d193e0',
  'js/enhancements.js': '72ed09b1',
  'js/floating-cluster-controller.js': '55d5c8e8',
  'js/glossary.js': '96636792',
  'js/highlights.js': '433e21e0',
  'js/nagornaya-bar-extras.js': '0d09c638',
  'js/nagornaya-mobile-toc.js': 'b4714592',
  'js/reader-library-dock.js': '215fecef',
  'js/reader-library-navigation.js': 'a60b5452',
  'js/reader-library-presenter.js': '3df72e8a',
  'js/reader-library-ranges.js': 'd086b4de',
  'js/reader-library-record-transactions.js': 'ecb28bb6',
  'js/reader-library-research-core.js': 'cf9c70ad',
  'js/reader-library-selection.js': 'b301d44f',
  'js/reader-library-storage.js': 'c5ca73c9',
  'js/reader-library-v3.js': '2b3482fd',
  'js/reader-preferences-head.js': 'dd2cf999',
  'js/reader-preferences.js': 'f7880f37',
  'js/reader-state.js': 'b5ffaed9',
  'js/scroll-perf.js': '454d6f7b',
  'js/search.js': '8804703d',
  'js/site-consent.js': '7695448a',
  'js/site-utils.js': '1d1c72c3',
  'js/site.js': 'a5a89e28',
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
