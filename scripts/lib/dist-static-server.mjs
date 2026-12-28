// Static server for contract scripts that need a built site over HTTP.
//
// The repository already builds `dist` in CI and every browser contract needs it
// served. Scripts used to require an externally managed server (a hardcoded
// http://127.0.0.1:8911 and a human remembering to start one), which is exactly
// the kind of prerequisite that silently turns a contract into a no-op. This
// helper lets a contract serve the built output itself on an ephemeral port, so
// CI needs one build step and one `node scripts/...` line, and a local run needs
// nothing at all.
//
// Deliberately small: no directory listing, no path traversal, no fallback to the
// source tree. A missing file is a 404, not a checkout read.

import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/**
 * Serve a built directory over HTTP on an ephemeral loopback port.
 *
 * @param {object} [options]
 * @param {string} [options.distDir] directory to serve, default `dist` (env DIST_DIR wins)
 * @returns {Promise<{url: string, distDir: string, close: () => Promise<void>}>}
 */
export async function serveDist(options = {}) {
  const distDir = resolve(options.distDir || process.env.DIST_DIR || 'dist');
  if (!existsSync(distDir)) {
    throw new Error(
      `built output not found at ${distDir} — run \`npm run strangler:build:production-like\` first, or point DIST_DIR at a build`,
    );
  }
  const root = await realpath(distDir);

  const resolveWithin = (candidate) => {
    const rel = relative(root, candidate);
    if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw new Error('request escaped dist root');
    }
    return candidate;
  };

  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(String(request.url || '/').split('?')[0].split('#')[0]);
      let file = resolveWithin(resolve(root, `.${pathname}`));
      let info = await stat(file);
      if (info.isDirectory()) {
        file = resolveWithin(join(file, 'index.html'));
        info = await stat(file);
      }
      if (!info.isFile()) throw new Error('not a file');
      file = resolveWithin(await realpath(file));
      const body = await readFile(file);
      response.writeHead(200, {
        'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('not found');
    }
  });

  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', done);
  });
  const { port } = server.address();
  // Serving must never be the reason a contract process hangs: it stays alive
  // while the contract runs and is closed by close()/process exit.
  server.unref();

  return {
    url: `http://127.0.0.1:${port}`,
    distDir: root,
    close: () => new Promise((done) => server.close(() => done())),
  };
}

/**
 * Contract-friendly wrapper: return the base URL to test against.
 *
 * An explicit base always wins (local runs against a server you already have).
 * Otherwise a built `dist` is served on an ephemeral port and closed when the
 * process exits.
 *
 * @param {string[]} envNames base URL environment variables, most specific first
 * @param {string} [fallback] base URL used when no build is available
 */
export async function resolveBase(envNames, fallback = 'http://127.0.0.1:8911') {
  for (const name of envNames) {
    const value = process.env[name];
    if (value && String(value).trim()) {
      return { base: String(value).replace(/\/$/, ''), mode: 'external', server: null };
    }
  }
  const distDir = process.env.DIST_DIR || 'dist';
  if (existsSync(distDir)) {
    const server = await serveDist({ distDir });
    process.once('exit', () => {
      server.close().catch(() => {});
    });
    return { base: server.url, mode: 'self-served dist', server };
  }
  return {
    base: fallback,
    mode: 'assumed external server',
    server: null,
  };
}
