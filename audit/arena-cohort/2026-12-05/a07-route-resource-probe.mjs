import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const TYPES = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.webp':'image/webp', '.jpg':'image/jpeg', '.png':'image/png', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.txt':'text/plain', '.xml':'application/xml' };

function resolvePath(value) {
  const url = new URL(value || '/', 'http://127.0.0.1');
  const pathname = decodeURIComponent(url.pathname);
  const relative = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const candidate = path.resolve(DIST, `.${relative}`);
  if (!(candidate === DIST || candidate.startsWith(`${DIST}${path.sep}`))) return { escape: true };
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return { file: candidate, size: fs.statSync(candidate).size };
  const indexCandidate = path.join(candidate, 'index.html');
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) return { file: indexCandidate, size: fs.statSync(indexCandidate).size };
  return { missing: true };
}

const server = http.createServer((req, res) => {
  const r = resolvePath(req.url);
  if (r.escape) { res.statusCode = 500; res.end('escape'); return; }
  if (r.missing) { res.statusCode = 404; res.end('Not found'); return; }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', TYPES[path.extname(r.file)] || 'application/octet-stream');
  fs.createReadStream(r.file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

function resources(html) {
  const out = new Set();
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) out.add(m[1]);
  for (const m of html.matchAll(/<link[^>]+href="([^"]+)"/g)) {
    const tag = m[0];
    if (/rel="(stylesheet|preload|icon|apple-touch-icon|manifest)"/.test(tag)) out.add(m[1]);
  }
  for (const m of html.matchAll(/<img[^>]+src="([^"]+)"/g)) out.add(m[1]);
  for (const m of html.matchAll(/<source[^>]+srcset="([^"]+)"/g)) for (const p of m[1].split(',')) { const u=p.trim().split(/\s+/)[0]; if(u) out.add(u); }
  return [...out].filter(u => !/^(https?:|mailto:|#|data:)/.test(u));
}

const routes = process.argv.slice(2);
for (const route of routes) {
  const file = resolvePath(route).file;
  const html = fs.readFileSync(file, 'utf8');
  const urls = resources(html);
  const results = [];
  await Promise.all(urls.map(async (u) => {
    const started = Date.now();
    const target = new URL(u, `http://127.0.0.1:${port}${route}`).toString();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let status = 0, bytes = 0, err = null;
    try {
      const res = await fetch(target, { signal: ctrl.signal });
      status = res.status;
      const buf = await res.arrayBuffer(); bytes = buf.byteLength;
    } catch (e) { err = String(e.name === 'AbortError' ? 'TIMEOUT>8s' : e.message); }
    clearTimeout(timer);
    results.push({ u, status, bytes, ms: Date.now() - started, err });
  }));
  const bad = results.filter(r => r.err || r.status !== 200);
  results.sort((a,b)=>b.ms-a.ms);
  console.log(`\n=== ${route} — ${urls.length} load-critical resources, ${bad.length} bad ===`);
  for (const r of results.slice(0, 5)) console.log(`  slowest: ${String(r.ms).padStart(5)}ms ${r.status} ${r.bytes}B ${r.u}`);
  for (const r of bad) console.log(`  BAD: ${r.status} ${r.err||''} ${r.u}`);
}
server.close();
