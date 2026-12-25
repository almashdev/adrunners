// Serves the browser build and passes /api to a running site: node scripts/look/serve.mjs [folder]. SITE is the site's port, PORT this one's.
import http from 'node:http';
import fs from 'node:fs';

const SITE = Number(process.env.SITE ?? 3360), PORT = Number(process.env.PORT ?? SITE + 6), OUT = process.argv[2] ?? '/tmp/adrunners-look';
http.createServer((q, r) => {
  const { pathname: p } = new URL(q.url, 'http://x');
  if (/^\/(api|_next)\//.test(p) || /\.(svg|png|jpe?g|webp|avif)$/.test(p)) {
    const headers = { ...q.headers, host: `127.0.0.1:${SITE}` };
    delete headers.origin;
    const x = http.request({ port: SITE, host: '127.0.0.1', path: q.url, method: q.method, headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
    x.on('error', () => { r.writeHead(502); r.end(); });
    q.pipe(x);
    return;
  }
  const f = ['/app.js', '/b.ttf', '/x.ttf'].includes(p) ? p : '/index.html';
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.ttf') ? 'font/ttf' : 'text/html', 'cache-control': 'no-store' });
  fs.createReadStream(OUT + f).pipe(r);
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}`));
