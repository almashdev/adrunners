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
// without these pages every later picture says "You are offline", so a fault here is a fault of the run and the pages stay up
process.on('uncaughtException', (e) => { console.log(`::error::the saved pages: ${e.message}`); if (what !== 'serve') process.exit(1); });
const save = (out) => writeFileSync(SAVED, `{\n${Object.keys(out).sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(out[k])}`).join(',\n')}\n}\n`);
const KIT = /#(kit-v[\d.]+)$/.exec(JSON.parse(readFileSync(file('package.json'), 'utf8')).dependencies['@almash/kit'])[1];
const mapFile = async (name) => {
  try { return readFileSync(file(`node_modules/@almash/kit/assets/live-map/${decodeURIComponent(name)}`)); } catch { /* not installed here */ }
  const r = await fetch(`https://raw.githubusercontent.com/almashdev/almash/${KIT}/assets/live-map/${name}`).catch(() => null);
  return r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
};
const listen = (answer) => createServer(async (q, a) => {
  const parts = []; for await (const c of q) parts.push(c);
  const bytes = Buffer.concat(parts), body = bytes.toString();
  const key = q.url.replace(/^\/api\/m\/v1/, '') + (q.method === 'GET' ? '' : ` ${body}`);
  // the live map's outlines and letters come from the site: here from the kit. The Mac that takes the pictures has only this
  // repository, so there they come from the kit's own repository, at the version this app names.
  const drawn = /^\/live-map\/([\w-]+(?:\/[\w%,.-]+)*\.(?:geojson|pbf))$/.exec(q.url.split('?')[0]);
  if (drawn) {
    const found = await mapFile(drawn[1]);
    if (!found) console.log(`${/\.geojson$/.test(drawn[1]) ? '::error::' : ''}no map file: ${drawn[1]}`);
    a.writeHead(found ? 200 : 404).end(found ?? undefined);
    return;
  }
  const r = await answer(key, q, body, bytes);
  if (r === 'gone') { q.socket.destroy(); return; }
  if (!r) console.log(`not saved: ${q.method} ${key.slice(0, 200)}`);
  a.writeHead(r ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(r ?? { ok: false, code: 'not_found', error: 'That page was not found.' }));
}).listen(PORT);
// one artwork file goes up for real while the signed-in pictures are taken (REQ-112): about 1 MB, sent by the app's own background
// transfer. It is made from the app's icon on both sides, so the Mac can tell whether every byte came.
const icon = readFileSync(file('assets/icon.png')), PIECE = icon.subarray(0, icon.length - (icon.length % 3)), TIMES = Math.ceil(1e6 / PIECE.length);
const ARTWORK = 'Artwork from the Simulator.png', CHAT = 'ab0e6810-eff7-4050-afba-e0813ce9e235';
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
  if (portals) {
    // scripts/sim-check.ts does what no hand can do there: it types, opens a chat, loses the signal and sends a file
    change('src/ui.tsx', '<TextInput placeholderTextColor={tint(c.text2, 0.75)}', '<TextInput ref={(x) => { if (!x) return; const all = (globalThis.simInputs ??= new Set()); all.add(x); return () => { all.delete(x); }; }} placeholderTextColor={tint(c.text2, 0.75)}');
    change('src/ui.tsx', '<TextInput value={value} onChangeText={onChange} placeholder={label}', '<TextInput ref={(x) => { globalThis.simSearch = x; }} value={value} onChangeText={onChange} placeholder={label}');
    change('src/pick.tsx', "const [open, setOpen] = useState(false);\n  const [q, setQ]", "const [open, setOpen] = useState(() => { const o = !!globalThis.simPick && few === 1; if (o) { globalThis.simPick = false; globalThis.simClose = () => setOpen(false); } return o; });\n  const [q, setQ]");
    change('src/pick.tsx', '{options.length > 5 ?', '{options.length > 5 || (few === 1 && globalThis.simClose) ?');
    change('src/screens/staff/sales/StaffChat.tsx', 'const [sel, setSel] = useState<string | null>(start)', 'const [sel, setSel] = useState<string | null>(globalThis.simChat ?? start)');
    change('index.ts', "import App from './App';", "import App from './App';\nimport { startSimCheck } from './scripts/sim-check';");
    change('index.ts', 'registerRootComponent(App);', `startSimCheck(${JSON.stringify({ server: `http://localhost:${PORT}`, chat: CHAT, piece: PIECE.toString('base64'), times: TIMES, name: ARTWORK })});\nregisterRootComponent(App);`);
  }
} else if (what === 'serve') {
  const saved = JSON.parse(readFileSync(SAVED, 'utf8'));
  const whole = Buffer.concat(Array(TIMES).fill(PIECE));
  let came = false, off = false;
  listen((key, q, body, bytes) => {
    if (key.startsWith('/sim/')) { off = key === '/sim/off'; if (key === '/sim/no-field') console.log('::error::no field to type in'); if (key === '/sim/covered') console.log('::error::the keyboard covers the field somebody types in'); return { ok: true }; }
    if (off) return 'gone';
    if (key.startsWith('/api/client-error')) { console.log(`::error::the app reported an error: ${body.slice(0, 600)}`); return { ok: true }; }
    if (!portals || q.method !== 'POST' || !key.startsWith('/artwork ')) return saved[key];
    const wrong = !bytes.includes(whole) ? 'not every byte came' : !body.includes(ARTWORK) || !/name="?booking_id"?/.test(body) ? 'its name or its booking is missing' : !q.headers['idempotency-key'] || !q.headers.authorization ? 'its key or its sign-in is missing' : '';
    if (wrong) console.log(`::error::artwork upload: ${wrong} (${bytes.length} bytes)`);
    else if (!came) console.log(`::notice::artwork upload: the whole file arrived, ${whole.length} bytes`);
    came ||= !wrong;
    return wrong ? undefined : { ok: true, data: { id: 'simulator', problems: [] } };
  });
} else { console.error('record <base>, prepare or serve'); process.exit(2); }
