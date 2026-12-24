// Serves the finished build (dist/) the way GitHub Pages does: in the folder
// /courtside/, and strict about capital letters in file names.
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from './browser.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.glb': 'model/gltf-binary' };

// Returns the address of the site.
export async function serveDist() {
  const dist = path.join(ROOT, 'dist');
  const files = new Map();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.isFile()) files.set(`/courtside/${path.relative(dist, file).replaceAll('\\', '/')}`, file);
  }
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = files.get(pathname === '/courtside/' ? '/courtside/index.html' : decodeURIComponent(pathname));
    if (!file) { response.writeHead(404, { 'content-type': 'text/html' }).end('Not found'); return; }
    const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
    const zip = /^text|svg/.test(type);
    const body = zip ? gzipSync(await readFile(file)) : await readFile(file);
    response.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': 'max-age=600', ...(zip && { 'content-encoding': 'gzip' }) });
    response.end(request.method === 'HEAD' ? undefined : body);
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  server.unref();
  return `http://127.0.0.1:${server.address().port}/courtside`;
}
