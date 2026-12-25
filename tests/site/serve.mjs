// Serves a built copy of the site for the tests: node tests/site/serve.mjs <folder> <port> [base]
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const [dir, port, base = '/'] = process.argv.slice(2);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.avif': 'image/avif', '.webp': 'image/webp', '.json': 'application/json', '.mp3': 'audio/mpeg' };
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.startsWith(base) ? join(dir, normalize('/' + path.slice(base.length))) : '';
  if (file && existsSync(file) && statSync(file).isDirectory()) file = path.endsWith('/') ? join(file, 'index.html') : '';
  const ok = file && existsSync(file);
  if (!ok) file = join(dir, '404.html');
  res.writeHead(ok ? 200 : 404, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(Number(port), '127.0.0.1');
