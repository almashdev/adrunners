// The local stack for the smoke run and the browser tests: the built standalone server on a fresh database, with the
// kit's fake hub for staff sign-in, a hostile blog feed, the careers feed, the hub's phone gateway and the fake auth,
// storage and search adapters. One place starts it so both runs test the same thing.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { startAuthService } from './auth-service.ts';
import { FakeHub, type FakeCustomer, type FakeStaff } from '@almash/kit/src/sso/fake-hub.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
export interface Stack {
  BASE: string; ADMIN: string; DB: string; DB_ADMIN: string; dbUrl: string; KEY: { id: string; secret: string }; TICK: string; hub: FakeHub; people: Record<string, FakeStaff>;
  sql(q: string): string; become(role: string): void;
  /** who signs in with Almash as a customer next, or the reason the hub sends them back with */
  customer(email: string, refusal?: 'switched_off' | 'cancelled'): void; log(): string; stop(): Promise<void>;
  /** what the fake phone gateway of the hub was asked to send, and the shared number it gives out ('' = none yet) */
  texts: Array<{ to: string; body: string; signed: boolean }>; line: { number: string };
}

export async function startStack(o: { port: number; db: string }): Promise<Stack> {
const PORT = o.port;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = process.env.PGADMIN ?? 'postgres://postgres@127.0.0.1:55404/postgres';
const DB = o.db;
const DB_ADMIN = `${ADMIN.slice(0, ADMIN.lastIndexOf('/'))}/${DB}`;
const sql = (q: string) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', DB_ADMIN, '-c', q], { encoding: 'utf8' }).trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const texts: Stack['texts'] = [];
const line = { number: '' };
const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adrunners-files-'));

// ---- a hostile blog feed and the careers feed, as the hub would serve them
const POST_HTML = '<h1>Big title</h1><p onclick="alert(1)">Hello <strong>door hangers</strong></p><script>window.__pwned = 1</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">bad link</a><iframe src="https://evil.example.test"></iframe><a href="https://example.test/ok">good link</a>';
const posts = [{ id: '1', title: 'How door hangers get read', slug: 'how-door-hangers-get-read', excerpt: 'A short test post about door hangers.', content_html: POST_HTML, featured_image_url: 'http://insecure.example.test/a.png', og_image: null, meta_description: 'A short test post about door hangers for the smoke test of the blog pages.', published_at: '2026-11-01T12:00:00Z', post_url: '' },
  { id: '2', title: 'Bad slug', slug: '../../staff', excerpt: '', content_html: '', published_at: 'not a date' }];
const feeds = createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://feeds.test');
  res.setHeader('content-type', 'application/json');
  if (u.pathname === '/api/blogs') { const slug = u.searchParams.get('slug'); return res.end(JSON.stringify(slug ? posts.find((p) => p.slug === slug) ?? {} : posts)); }
  res.statusCode = 404; res.end('{}');
});
await new Promise<void>((r) => feeds.listen(0, '127.0.0.1', () => r()));
const FEEDS = `http://127.0.0.1:${(feeds.address() as AddressInfo).port}`;

// ---- the fake hub, one per role (each listens on its own port; the app is restarted per role only for sign-in keys)
const hub = await FakeHub.create('hub-smoke-1');
const staffOf = (role: string, n: number): FakeStaff => ({ id: `00000000-0000-4000-8000-00000000000${n}`, email: `${role}@example.test`, name: `${role[0]!.toUpperCase()}${role.slice(1)} Tester`, role, aal: 'aal2' });
const people: Record<string, FakeStaff> = { admin: staffOf('admin', 1), sales: staffOf('sales', 2), operations: staffOf('operations', 3), finance: staffOf('finance', 4) };
let current: FakeStaff = people.admin!;
// one listener whose signed-in person can be switched: the kit's listen() takes the staff object by reference
const live: FakeStaff = { ...current };
// (and the customer of an Almash login the same way: listen() reads its options at each request)
const hubOptions: Parameters<FakeHub['listen']>[0] = { staff: live, redirects: { adrunners: `${BASE}/sso/callback` }, customerRedirects: { adrunners: `${BASE}/account/almash/callback` } };
const customer = (email: string, refusal?: 'switched_off' | 'cancelled') => { hubOptions.customer = { id: crypto.randomUUID(), email } satisfies FakeCustomer; hubOptions.customerRefusal = refusal; };
const hubServer = await hub.listen(hubOptions);
const become = (role: string) => { current = people[role]!; Object.assign(live, current); };

// careers feed lives on the hub's public address in production; here a tiny proxy in front of the fake hub adds it
const front = createServer(async (req, res) => {
  const u = new URL(req.url ?? '/', 'http://front.test');
  if (u.pathname === '/api/careers/roles') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ roles: [{ id: 'dist-1', title: 'Door hanger distributor', business: 'adrunners', location: 'Mississauga', type: 'Contract', summary: 'Walk routes and <b>hang</b> pieces.', salary: 'never shown', apply_url: 'https://almash.ca/careers/apply?business=adrunners&role=dist-1' }, { id: 'x', title: 'Other business role', business: 'other' }] })); }
  const body = req.method === 'POST' ? await new Promise<string>((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); }) : undefined;
  // the hub's phone gateway (hub spec section 9): the shared number, and texts sent by a signed call
  if (u.pathname === '/internal/v1/comms/line') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ data: { number: line.number } })); }
  if (u.pathname === '/internal/v1/comms/text') {
    const t = JSON.parse(body ?? '{}') as { to: string; body: string };
    texts.push({ to: t.to, body: t.body, signed: Object.keys(req.headers).some((h) => h.startsWith('x-almash-')) });
    res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ data: { id: `hub-text-${texts.length}` } }));
  }
  const r = await fetch(hubServer.url + (req.url ?? '/'), { method: req.method, body, headers: { 'content-type': 'application/json' }, redirect: 'manual' });
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
});
await new Promise<void>((r) => front.listen(0, '127.0.0.1', () => r()));
const HUB = `http://127.0.0.1:${(front.address() as AddressInfo).port}`;

// ---- a fresh database
execFileSync('psql', ['-X', '-q', ADMIN, '-c', `drop database if exists ${DB}`], { stdio: 'ignore' });
execFileSync('bash', [path.join(ROOT, 'scripts/local-db.sh'), DB], { env: { ...process.env, PGADMIN: ADMIN }, stdio: 'ignore' });
sql(`select app.job_runs_plan()`);
// web and mail addresses of our own, so links, codes, mail and approvals work (without them they wait: db/tests/99_own_address.sql, 99_own_mail.sql)
sql(`update app.setting set value = '"sales@adrunners.example.test"' where key in ('support_email', 'staff_alert_email', 'etransfer_email')`);
sql(`update app.setting set value = '"https://adrunners.example.test"' where key = 'site_origin'`);
// the web role signs in with a password made for this run (CI's Postgres asks every network login for one)
const webPassword = crypto.randomUUID().replace(/-/g, '');
sql(`alter role adr_web password '${webPassword}'`);
const dbUrl = `${ADMIN.slice(0, ADMIN.lastIndexOf('/')).replace(/\/\/[^@]*@/, `//adr_web:${webPassword}@`)}/${DB}`;

// ---- the server: the standalone build, as the container runs it
const standalone = path.join(ROOT, '.next/standalone');
fs.cpSync(path.join(ROOT, '.next/static'), path.join(standalone, '.next/static'), { recursive: true });
fs.cpSync(path.join(ROOT, 'public'), path.join(standalone, 'public'), { recursive: true });
const KEY = { id: 'hub-to-adrunners-smoke', secret: 'smoke-secret-' + crypto.randomUUID() };
const TICK = 'tick-' + crypto.randomUUID();
// E2E_LIVE=1: as the live server runs it (infra/Dockerfile) before any outside account exists: no Turnstile key, no card processor, no test adapters
const AUTH_KEY = 'auth-' + crypto.randomUUID();
const authService = process.env.E2E_LIVE === '1' ? await startAuthService(AUTH_KEY) : null;
const mode = authService ? { APP_ENV: 'production', PAYMENTS_PROVIDER: '', AUTH_URL: authService.url, AUTH_SERVICE_KEY: AUTH_KEY } : { APP_ENV: 'test', PAYMENTS_PROVIDER: 'fake' };
const server = spawn('node', ['server.js'], { cwd: standalone, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(PORT), HOSTNAME: '0.0.0.0' /* as in infra/Dockerfile: Next answers a rewrite for another host only when these agree */, NODE_ENV: 'production', ...mode, APP_URL: BASE,
  DATABASE_URL: dbUrl, SESSION_SECRET: 'session-' + crypto.randomUUID(), HUB_INTERNAL_URL: HUB, HUB_PUBLIC_URL: HUB, HUB_ISSUER: hub.issuer, HUB_KEY_ID: KEY.id, HUB_KEY_SECRET: KEY.secret,
  BIZ_KEY_ID: 'adrunners-to-hub-smoke', BIZ_KEY_SECRET: 'x'.repeat(32), TICK_SECRET: TICK, EMAIL_PROVIDER: 'log', AUTH_PROVIDER: 'fake', STORAGE_DIR: storageDir, SEARCH_PROVIDER: 'fake', CAREERS_FEED_URL: HUB, BLOG_FEED_URL: `${FEEDS}/api/blogs?source=adrunners`, TURNSTILE_SECRET: '', FIELD_KEY_1: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64') } });
let log = '';
server.stdout.on('data', (d) => (log += d)); server.stderr.on('data', (d) => (log += d));
const stop = async () => { server.kill('SIGTERM'); fs.rmSync(storageDir, { recursive: true, force: true }); await hubServer.close(); feeds.close(); front.close(); authService?.close(); try { execFileSync('psql', ['-X', '-q', ADMIN, '-c', `drop database if exists ${DB} with (force)`], { stdio: 'ignore' }); } catch { /* left for the next run to drop */ } };

for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/health`)).status > 0) break; } catch { await sleep(500); } }
return { BASE, ADMIN, DB, DB_ADMIN, dbUrl, KEY, TICK, hub, people, sql, become, customer, log: () => log, stop, texts, line };
}
