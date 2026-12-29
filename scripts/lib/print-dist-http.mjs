import { createServer } from 'node:http';
import { readFile, stat, realpath } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, resolve, relative, isAbsolute, sep } from 'node:path';

const MIME = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.json':'application/json', '.woff2':'font/woff2' };

export async function servePrintDist({ ROOT, DIST }) {
  const NOTE_REGISTRY_PATH = join(DIST, "data", "note-registry.json");
  const root = await realpath(DIST);
  const witness = { requests: 0, missing: [], negativeControl: false, positiveControl: false };
  const contained = file => {
    const rel = relative(root, file);
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel))
      throw Error('Print Paper path escapes dist');
    return file;
  };
  const server = createServer(async (req, res) => {
    witness.requests++;
    try {
      const pathname = decodeURIComponent(req.url.split('?')[0]);
      let file = contained(resolve(root, '.' + pathname));
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      file = contained(await realpath(file));
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      witness.missing.push(req.url);
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    // Source-only negative control: a missing deployed file cannot silently
    // become a successful HTTP response by reading from the checkout.
    const sourceOnly = '/scripts/print-pagination-contract.mjs';
    if (!existsSync(join(ROOT, sourceOnly)) || existsSync(join(DIST, sourceOnly)))
      throw Error('Print Paper source-only control is not isolated');
    const absent = await fetch(base + sourceOnly);
    await absent.arrayBuffer();
    witness.negativeControl = absent.status === 404;
    const present = await fetch(base + '/data/note-registry.json');
    witness.positiveControl = present.ok &&
      Buffer.from(await present.arrayBuffer()).equals(await readFile(NOTE_REGISTRY_PATH));
    if (!witness.negativeControl || !witness.positiveControl)
      throw Error('Print Paper dist HTTP authority control failed');
    witness.requests = 0;
    witness.missing = [];
    return { server, base, witness };
  } catch (error) {
    await new Promise(resolve => server.close(resolve));
    throw error;
  }
}
