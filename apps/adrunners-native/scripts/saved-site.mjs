// The public pages the Simulator check looks at (.github/workflows/app-shots.yml), saved from a test site: the app must show
// real pages while the brand has no live site, and never call one. Run in the app folder:
//   node scripts/saved-site.mjs record <base>   save the answers again after a page changed (base: a test site, http://...)
//   node scripts/saved-site.mjs prepare         point this checkout of the app at the saved site (on the build Mac only)
//   node scripts/saved-site.mjs serve           answer on that address
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const file = (n) => new URL(`../${n}`, import.meta.url);
const PORT = 4602, SAVED = file('scripts/saved-site.json'), BRAND = file('brand.json');
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const [what, base] = process.argv.slice(2);

if (what === 'record' && /^http/.test(base ?? '')) {
  const paths = [...readFileSync(file('../../.github/workflows/app-shots.yml'), 'utf8').matchAll(/"path":"([^"]*)"/g)].map((m) => m[1]);
  const asks = new Set(['/meta', '/auth/options', '/request/options', ...paths.filter((p) => !/^(request|sign-)/.test(p)).map((p) => `/v${p ? `/${p}` : ''}`)]);
  const out = {};
  for (const a of asks) {
    const r = await fetch(`${base}/api/m/v1${a}`);
    if (!r.ok) throw new Error(`${a} answered ${r.status}`);
    out[a] = await r.json();
  }
  writeFileSync(SAVED, `{\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  console.log(`${asks.size} answers saved`);
} else if (what === 'prepare') {
  writeFileSync(BRAND, JSON.stringify({ ...read(BRAND), site: `http://localhost:${PORT}` }, null, 2));
} else if (what === 'serve') {
  const saved = read(SAVED);
  createServer((q, a) => {
    const path = new URL(q.url, 'http://localhost').pathname.replace(/^\/api\/m\/v1/, '');
    const body = q.method === 'GET' ? saved[path] : undefined;
    if (!body) console.log(`not saved: ${q.method} ${path}`);
    a.writeHead(body ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(body ?? { ok: false, code: 'not_found', error: 'That page was not found.' }));
  }).listen(PORT);
} else { console.error('record <base>, prepare or serve'); process.exit(2); }
