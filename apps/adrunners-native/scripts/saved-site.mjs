// The pages the Simulator check looks at (.github/workflows/app-shots.yml), saved from a test site with made-up people: the app
// shows real pages while the brand has no live site, and never calls one. Run in the app folder; <base> is a test site, http://...
//   node scripts/saved-site.mjs record <base>      save the public pages again after one changed
//   node scripts/saved-portals.mjs record <base>   the signed-in screens: passes the app's reads on to the test site and saves them,
//                                                  until it is stopped. Open every screen once, signed in, with the app on port 4602.
//                                                  Run the secret scan after it: a setting whose name looks like a key comes out.
//   node scripts/saved-(site|portals).mjs prepare  point this checkout of the app at the saved pages (on the build Mac only)
//   node scripts/saved-(site|portals).mjs serve    answer on port 4602
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const file = (n) => new URL(`../${n}`, import.meta.url);
const PORT = 4602, BRAND = file('brand.json'), portals = process.env.SAVED === 'portals';
const SAVED = file(`scripts/saved-${portals ? 'portals' : 'site'}.json`);
const [what, base] = process.argv.slice(2);
const save = (out) => writeFileSync(SAVED, `{\n${Object.keys(out).sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(out[k])}`).join(',\n')}\n}\n`);
const listen = (answer) => createServer(async (q, a) => {
  let body = ''; for await (const c of q) body += c;
  const key = q.url.replace(/^\/api\/m\/v1/, '') + (q.method === 'GET' ? '' : ` ${body}`);
  const r = await answer(key, q, body);
  if (!r) console.log(`not saved: ${q.method} ${key.slice(0, 200)}`);
  a.writeHead(r ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(r ?? { ok: false, code: 'not_found', error: 'That page was not found.' }));
}).listen(PORT);
const change = (path, from, to) => {
  const s = readFileSync(file(path), 'utf8');
  if (!s.includes(from)) throw new Error(`${path} has changed: ${from} was not found`);
  writeFileSync(file(path), s.replace(from, to));
};

if (what === 'record' && /^http/.test(base ?? '') && portals) {
  const out = {};
  listen(async (key, q, body) => {
    const r = await fetch(base + q.url, { method: q.method, headers: { ...q.headers, host: new URL(base).host }, ...(body ? { body } : {}) });
    const j = r.ok && /json/.test(r.headers.get('content-type') ?? '') ? await r.json() : null;
    if (j) { out[key] ??= j; save(out); }
    return j;
  });
} else if (what === 'record' && /^http/.test(base ?? '')) {
  const paths = [...readFileSync(file('../../.github/workflows/app-shots.yml'), 'utf8').matchAll(/"path":"([^"]*)"/g)].map((m) => m[1]);
  const out = {};
  for (const a of new Set(['/meta', '/auth/options', '/request/options', ...paths.filter((p) => !/^(request|sign-)/.test(p)).map((p) => `/v${p ? `/${p}` : ''}`)])) {
    const r = await fetch(`${base}/api/m/v1${a}`);
    if (!r.ok) throw new Error(`${a} answered ${r.status}`);
    out[a] = await r.json();
  }
  save(out);
} else if (what === 'prepare') {
  writeFileSync(BRAND, JSON.stringify({ ...JSON.parse(readFileSync(BRAND, 'utf8')), site: `http://localhost:${PORT}` }, null, 2));
  // its error reports too: a fault in a picture belongs in this run's log, not in the site's error list
  change('index.ts', "siteUrl('/api/client-error')", `'http://localhost:${PORT}/api/client-error'`);
  // signed in as an advertiser and as an Admin from the start: nobody can type on that Mac, and the saved answers ask for no key
  if (portals) for (const f of ['src/session.ts', 'src/screens/staff/session.ts']) change(f, 'let cached: string | null | undefined;', "let cached: string | null | undefined = 'saved';");
} else if (what === 'serve') {
  const saved = JSON.parse(readFileSync(SAVED, 'utf8'));
  listen((key) => saved[key]);
} else { console.error('record <base>, prepare or serve'); process.exit(2); }
