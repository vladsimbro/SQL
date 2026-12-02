import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, relative, resolve, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.data': 'application/octet-stream', '.yaml': 'text/yaml; charset=utf-8', '.sql': 'text/plain; charset=utf-8'
};
const port = Number(process.env.PRAKTIKUM_PORT || 8781);
createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const filename = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    const rel = relative(root, filename);
    if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) || !statSync(filename).isFile()) {
      res.writeHead(404).end('File not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': types[extname(filename)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') res.end(); else createReadStream(filename).pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end('File not found');
  }
}).listen(port, '127.0.0.1', () => console.log('Local http://127.0.0.1:' + port));
