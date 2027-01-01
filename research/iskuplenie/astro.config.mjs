import { defineConfig } from 'astro/config';
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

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
        for (const name of ['css', 'js', 'fonts', 'icons', 'data/glossary.json', 'data/glossary-policy.json']) {
          const target = resolve(out, name);
          mkdirSync(resolve(target,'..'), { recursive: true });
          cpSync(name, target, { recursive: true, force: false });
        }
      }
    }
  }]
});
