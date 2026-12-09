// Static server that mimics frontend/nginx.conf, for repeatable performance numbers.
// `vite preview` sends no compression and no Cache-Control, so it is not used for measurements.
//   - serves the .br sibling when the client accepts br, else the .gz sibling, else the raw file
//     (what brotli_static / gzip_static / gunzip do in the image)
//   - Cache-Control per location: /index.html no-cache, /assets/ 1 year immutable,
//     /generated/ 1 h + stale-while-revalidate, everything else none (nginx sends only validators)
//   - SPA fallback to index.html for unknown paths outside /assets/ and /generated/ (404 there)
// Usage: node scripts/perf/serve.mjs [distDir] [port]     or import { startServer }.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
   '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
   '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
   '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
   '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.jpg': 'image/jpeg', '.webp': 'image/webp',
};
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Robots-Tag': 'noindex, nofollow' };

async function isFile(file) {
   try { return (await stat(file)).isFile() ? await stat(file) : null; } catch { return null; }
}

function cacheControl(urlPath) {
   if (urlPath === '/index.html') return 'no-cache';
   if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
   if (urlPath.startsWith('/generated/')) return 'public, max-age=3600, stale-while-revalidate=604800';
   return null;
}

export function startServer(distDir, port = 0) {
   const root = path.resolve(distDir);
   const server = http.createServer(async (req, res) => {
      try {
         let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
         if (urlPath.includes('\0')) throw new Error('bad path');
         let file = path.join(root, path.normalize(urlPath));
         if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
         let info = await isFile(file);
         if (!info && urlPath.endsWith('/')) { urlPath += 'index.html'; file = path.join(root, urlPath); info = await isFile(file); }
         if (!info) {
            if (urlPath.startsWith('/assets/') || urlPath.startsWith('/generated/')) { res.writeHead(404, SECURITY).end('not found'); return; }
            urlPath = '/index.html'; file = path.join(root, 'index.html'); info = await isFile(file);
            if (!info) { res.writeHead(404).end(); return; }
         }
         const accept = String(req.headers['accept-encoding'] ?? '');
         const headers = { ...SECURITY, 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Last-Modified': info.mtime.toUTCString(), ETag: `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`, Vary: 'Accept-Encoding' };
         const cc = cacheControl(urlPath);
         if (cc) headers['Cache-Control'] = cc;
         let send = file, size = info.size;
         for (const [ enc, ext ] of [ [ 'br', '.br' ], [ 'gzip', '.gz' ] ]) {
            if (new RegExp(`\\b${enc}\\b`).test(accept)) {
               const sibling = await isFile(file + ext);
               if (sibling) { send = file + ext; size = sibling.size; headers['Content-Encoding'] = enc; break; }
            }
         }
         headers['Content-Length'] = size;
         res.writeHead(200, headers);
         if (req.method === 'HEAD') { res.end(); return; }
         createReadStream(send).pipe(res);
      } catch {
         res.writeHead(500).end();
      }
   });
   return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({ server, port: server.address().port, close: () => new Promise(r => server.close(r)) })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
   const { port } = await startServer(process.argv[2] ?? 'dist', Number(process.argv[3] ?? 4173));
   console.log(`serving ${path.resolve(process.argv[2] ?? 'dist')} on http://127.0.0.1:${port}`);
}
