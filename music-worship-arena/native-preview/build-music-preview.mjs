// Run in the disposable checkout after stage.py. The regular site build is untouched.
import { build } from 'astro';
import { cpSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import desktop from './scripts/lib/reader-desktop-contract.js';
import projector from './scripts/lib/reader-desktop-dist.js';

const ownership = JSON.parse(readFileSync('migration/page-ownership.json', 'utf8'));
const routes = Object.keys(ownership.routes).filter(route => route.startsWith('/music-native-preview/'));
if (routes.length !== 3 || routes.some(route => ownership.routes[route].status !== 'build-only')) {
  throw new Error('Expected three staged build-only music articles');
}
const { styles, scripts } = desktop.buildDesktopReaderContract();
const srcDir = mkdtempSync(resolve('music-src-'));
const distDir = resolve('dist-music-preview');
try {
  cpSync('src/pages/music-native-preview', resolve(srcDir, 'pages/music-native-preview'), { recursive: true });
  await build({ configFile: './astro.music-preview.config.mjs', srcDir, outDir: distDir });
  console.log(projector.projectDesktopDist({
    distDir, sourceDir: resolve('research/reader-w57-pilot/assets'),
    contract: { routes, styles, scripts },
  }));
} finally {
  rmSync(srcDir, { recursive: true, force: true });
}
