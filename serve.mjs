import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const routes = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/demo.mjs', ['demo.mjs', 'text/javascript; charset=utf-8']],
  ['/daw-core.mjs', ['daw-core.mjs', 'text/javascript; charset=utf-8']],
]);
createServer(async (req, res) => {
  const entry = routes.get(req.url?.split('?')[0]);
  if (!entry || !['HEAD', 'GET'].includes(req.method)) { res.writeHead(404).end(); return; }
  const [name, type] = entry;
  const bytes = await readFile(new URL(name, import.meta.url));
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': bytes.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  }).end(req.method === 'HEAD' ? undefined : bytes);
}).listen(8080, '127.0.0.1', () => console.log('JD Studio 285 dev proof: http://127.0.0.1:8080'));
