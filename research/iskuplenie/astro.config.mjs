import { defineConfig } from 'astro/config';
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import readerContract from '../../scripts/lib/reader-desktop-contract.js';
import readerProjector from '../../scripts/lib/reader-desktop-dist.js';

// A different srcDir keeps every preview page out of src/pages and the public build.
export default defineConfig({
  vite: { json: { stringify: true }, build: { minify:false } },
  srcDir: './research/iskuplenie',
  outDir: './research/iskuplenie/dist',
  publicDir: './research/iskuplenie/art',
  site: 'http://localhost:4321',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'auto' },
  integrations: [{
    name: 'local-series-assets',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const out = fileURLToPath(dir);
        // Use the site's verified desktop assets and the same projection as
        // astro-reader-desktop. Only the private build supplies its own routes.
        const { styles, scripts } = readerContract.buildDesktopReaderContract();
        const routes = Array.from({length:18}, (_, i) =>
          '/iskuplenie/' + String(i+1).padStart(2,'0') + '/');
        readerProjector.projectDesktopDist({
          distDir:out, sourceDir:resolve('research/reader-w57-pilot/assets'),
          contract:{ routes, styles, scripts },
        });
        for (const name of ['css', 'js', 'fonts', 'icons', 'data/glossary.json', 'data/glossary-policy.json']) {
          const target = resolve(out, name);
          mkdirSync(resolve(target,'..'), { recursive: true });
          cpSync(name, target, { recursive: true, force: false });
        }
      }
    }
  }]
});
