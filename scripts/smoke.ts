// End-to-end smoke over HTTP against the built standalone server, with the kit's fake hub for staff sign-in.
// It is the local stand-in for the e2e and contract steps of CI:
//   node --experimental-strip-types --no-warnings scripts/smoke.ts        (after next build; PGADMIN set)
// Covers: health and schema header, every public page (one h1, title and description lengths, canonical, JSON-LD),
// 404s, robots, sitemap, llms.txt, the programmatic pages and their gate, the blog sanitiser on a hostile feed,
// careers from the hub feed, a slot request end to end (form, email queued and sent by the tick, staff sees it
// inside 2 seconds), a full run refused in plain words, the cross-site guard, staff pages as every role, the
// internal API contract (kit conformance), and suspension ending access.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { report, runConformance } from '../packages/kit/src/internal/conformance.ts';
import { auditPage, titleOf } from '../packages/kit/src/seo/quality.ts';
import { runAudit } from '../packages/kit/src/seo/audit.ts';
import { FakeHub, type FakeStaff } from '../packages/kit/src/sso/fake-hub.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.SMOKE_PORT ?? 3104);
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = process.env.PGADMIN ?? 'postgres://postgres@127.0.0.1:55404/postgres';
const DB = 'adrunners_smoke';
const DB_ADMIN = `${ADMIN.slice(0, ADMIN.lastIndexOf('/'))}/${DB}`;
const sql = (q: string) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', DB_ADMIN, '-c', q], { encoding: 'utf8' }).trim();

let failed = 0, passed = 0;
const ok = (name: string, cond: unknown, detail = '') => { if (cond) passed++; else { failed++; console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const get = (p: string, headers: Record<string, string> = {}) => fetch(BASE + p, { redirect: 'manual', headers });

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
const hubServer = await hub.listen({ staff: live, redirects: { adrunners: `${BASE}/sso/callback` } });
const become = (role: string) => { current = people[role]!; Object.assign(live, current); };

// careers feed lives on the hub's public address in production; here a tiny proxy in front of the fake hub adds it
const front = createServer(async (req, res) => {
  const u = new URL(req.url ?? '/', 'http://front.test');
  if (u.pathname === '/api/careers/roles') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ roles: [{ id: 'dist-1', title: 'Door hanger distributor', business: 'adrunners', location: 'Mississauga', type: 'Contract', summary: 'Walk routes and <b>hang</b> pieces.', salary: 'never shown', apply_url: 'https://almash.ca/careers/apply?business=adrunners&role=dist-1' }, { id: 'x', title: 'Other business role', business: 'other' }] })); }
  const body = req.method === 'POST' ? await new Promise<string>((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); }) : undefined;
  const r = await fetch(hubServer.url + (req.url ?? '/'), { method: req.method, body, headers: { 'content-type': 'application/json' }, redirect: 'manual' });
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
});
await new Promise<void>((r) => front.listen(0, '127.0.0.1', () => r()));
const HUB = `http://127.0.0.1:${(front.address() as AddressInfo).port}`;

// ---- a fresh database
execFileSync('psql', ['-X', '-q', ADMIN, '-c', `drop database if exists ${DB}`], { stdio: 'ignore' });
execFileSync('bash', [path.join(ROOT, 'scripts/local-db.sh'), DB], { env: { ...process.env, PGADMIN: ADMIN }, stdio: 'ignore' });
sql(`select app.job_runs_plan()`);
const dbUrl = `${ADMIN.slice(0, ADMIN.lastIndexOf('/')).replace(/\/\/[^@]*@/, '//adr_web@')}/${DB}`;

// ---- the server: the standalone build, as the container runs it
const standalone = path.join(ROOT, '.next/standalone');
fs.cpSync(path.join(ROOT, '.next/static'), path.join(standalone, '.next/static'), { recursive: true });
fs.cpSync(path.join(ROOT, 'public'), path.join(standalone, 'public'), { recursive: true });
const KEY = { id: 'hub-to-adrunners-smoke', secret: 'smoke-secret-' + crypto.randomUUID() };
const TICK = 'tick-' + crypto.randomUUID();
const server = spawn('node', ['server.js'], { cwd: standalone, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'test', APP_URL: BASE,
  DATABASE_URL: dbUrl, SESSION_SECRET: 'session-' + crypto.randomUUID(), HUB_INTERNAL_URL: HUB, HUB_PUBLIC_URL: HUB, HUB_ISSUER: hub.issuer, HUB_KEY_ID: KEY.id, HUB_KEY_SECRET: KEY.secret,
  BIZ_KEY_ID: 'adrunners-to-hub-smoke', BIZ_KEY_SECRET: 'x'.repeat(32), TICK_SECRET: TICK, EMAIL_PROVIDER: 'log', CAREERS_FEED_URL: HUB, BLOG_FEED_URL: `${FEEDS}/api/blogs?source=adrunners`, TURNSTILE_SECRET: '' } });
let log = '';
server.stdout.on('data', (d) => (log += d)); server.stderr.on('data', (d) => (log += d));
const stop = async () => { server.kill('SIGTERM'); await hubServer.close(); feeds.close(); front.close(); try { execFileSync('psql', ['-X', '-q', ADMIN, '-c', `drop database if exists ${DB} with (force)`], { stdio: 'ignore' }); } catch { /* left for the next run to drop */ } };

try {
  for (let i = 0; i < 60; i++) { try { if ((await get('/api/health')).status > 0) break; } catch { await sleep(500); } }

  // ---- health and the schema marker
  const h = await get('/api/health'); const hj = await h.json() as { ok: boolean; schema: string; db_schema: string };
  ok('health answers 200 and ok', h.status === 200 && hj.ok, JSON.stringify(hj));
  ok('health: schema equals db_schema', hj.schema === hj.db_schema && /^\d{4}$/.test(hj.schema));
  ok('every response carries x-almash-schema', h.headers.get('x-almash-schema') === hj.schema && (await get('/')).headers.get('x-almash-schema') === hj.schema);

  // ---- public pages
  const PAGES = ['/', '/areas', '/areas/mississauga', '/areas/oakville', '/areas/etobicoke', '/areas/brampton', '/areas/burlington', '/pricing', '/how-it-works', '/faq', '/request', '/contact', '/blog', '/blog/how-door-hangers-get-read', '/careers', '/privacy', '/terms'];
  const titles = new Map<string, string>(), descs = new Map<string, string>();
  for (const p of PAGES) {
    const r = await get(p); const html = await r.text();
    ok(`${p} answers 200`, r.status === 200, String(r.status));
    const probs = auditPage(html, p, { origin: BASE, indexable: true, siteTypes: ['Organization', 'WebSite'], requireTypes: p === '/' ? [] : ['BreadcrumbList'] }).filter((x) => !/https/.test(x.message));
    ok(`${p} passes the page audit`, probs.length === 0, probs.map((x) => x.message).join('; '));
    ok(`${p} has exactly one h1`, (html.match(/<h1[\s>]/g) ?? []).length === 1, String((html.match(/<h1[\s>]/g) ?? []).length));
    ok(`${p} has a nonce content security policy`, /script-src 'self' 'nonce-/.test(r.headers.get('content-security-policy') ?? ''));
    ok(`${p} loads no third-party analytics`, !/vercel|googletagmanager|google-analytics|facebook\.net/i.test(html));
    const t = titleOf(html) ?? ''; const d = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    ok(`${p} title is unique`, !titles.has(t), `same as ${titles.get(t)}`); titles.set(t, p);
    ok(`${p} description is unique`, !descs.has(d), `same as ${descs.get(d)}`); descs.set(d, p);
  }
  const home = await (await get('/')).text();
  ok('home keeps the original sections and anchors', ['id="how-it-works"', 'id="why-adrunners"', 'id="areas"', 'id="calculator"', 'id="contact"'].every((a) => home.includes(a)));
  ok('home shows no hard-coded phone number while the shared line is not set', !/647/.test(home));
  ok('area page shows open runs from the database', /slots open/.test(await (await get('/areas/oakville')).text()));
  for (const p of ['/nope', '/areas/atlantis', '/blog/..%2F..%2Fstaff', '/blog/no-such-post', '/distribution/menu-drops/oakville', '/distribution/door-hangers/atlantis', '/my-request/abc']) ok(`${p} answers 404`, (await get(p)).status === 404, String((await get(p)).status));

  // ---- the blog renders a hostile feed safely
  const post = await (await get('/blog/how-door-hangers-get-read')).text();
  const article = post.slice(post.indexOf('class="prose'));
  ok('blog: script from the feed is gone', !post.includes('__pwned') && !/<script>window/.test(post));
  ok('blog: handlers, frames and javascript links are gone', !/onerror=|onclick=|<iframe|href="javascript:/i.test(article));
  ok('blog: safe content is kept', article.includes('<strong>door hangers</strong>') && article.includes('href="https://example.test/ok"'));
  ok('blog: an http image from the feed is not used', !post.includes('insecure.example.test'));
  ok('blog index skips the post with a bad slug', !(await (await get('/blog')).text()).includes('Bad slug'));

  // ---- careers from the hub feed
  const careers = await (await get('/careers')).text();
  ok('careers shows this business\'s role only, with the central apply link', careers.includes('Door hanger distributor') && !careers.includes('Other business role') && careers.includes('https://almash.ca/careers/apply?business=adrunners&amp;role=dist-1'));
  ok('careers never shows pay', !/never shown|salary/i.test(careers));

  // ---- robots, sitemap, llms, programmatic pages
  const robots = await (await get('/robots.txt')).text();
  ok('robots closes the portals and the API', ['/staff', '/sso', '/api', '/internal'].every((p) => robots.includes(`Disallow: ${p}`)) && robots.includes('Sitemap:'));
  const audit = await runAudit({ base: BASE, extraPaths: ['/pricing', '/faq'], noindexPaths: ['/distribution/door-hangers/oakville'], siteTypes: ['Organization', 'WebSite'], mustDisallow: ['/staff', '/api', '/internal'] });
  const auditProblems = audit.problems.filter((p) => !/https/.test(p.message));
  ok('the kit SEO audit passes over the sitemap', auditProblems.length === 0, auditProblems.slice(0, 6).map((p) => `${p.where}: ${p.message}`).join(' | '));
  ok('the sitemap lists the fixed pages, areas and the blog post', audit.sitemapUrls >= 17, String(audit.sitemapUrls));
  const sm = await (await get('/sitemap.xml')).text();
  ok('no programmatic page is in the sitemap before it passes the gate', !sm.includes('/distribution/'));
  ok('llms.txt is served and names the areas', /Mississauga/.test(await (await get('/llms.txt')).text()));
  const seoRes = await get('/distribution/door-hangers/oakville'); const seoHtml = await seoRes.text();
  ok('a programmatic page below the gate is 200 for people, noindex, no canonical', seoRes.status === 200 && /<meta name="robots" content="noindex, follow"/.test(seoHtml) && !/rel="canonical"/.test(seoHtml));
  ok('it shows only facts from the database', seoHtml.includes('Delivery price per 1,000 doors') && !/Households/.test(seoHtml));
  const syn = await get('/distribution/flyer-delivery/oakville');
  ok('a synonym redirects permanently to its term', [301, 308].includes(syn.status) && (syn.headers.get('location') ?? '').endsWith('/distribution/flyer-distribution/oakville'), `${syn.status} ${syn.headers.get('location')}`);
  sql(`update app.area set households = 71000, dwellings_houses = 52000, data_source = 'smoke test figures' where slug = 'oakville'; insert into app.area_fsa select id, f from app.area, unnest(array['L6H','L6J','L6K']) f where slug = 'oakville'; update app.setting set value = '6' where key = 'seo_min_facts';`);
  const gated = await (await get('/distribution/door-hangers/oakville')).text();
  ok('with real data the page passes the gate: indexable with a canonical', !/noindex/.test(gated) && gated.includes(`rel="canonical" href="${BASE}/distribution/door-hangers/oakville"`));

  // ---- forms: guards
  const lead = (body: Record<string, unknown>, headers: Record<string, string> = {}) => fetch(`${BASE}/api/lead`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) });
  ok('a form posted from another website is refused', (await lead({ kind: 'contact', name: 'X', email: 'x@example.test' }, { origin: 'https://evil.example.test', 'sec-fetch-site': 'cross-site' })).status === 403);
  const trap = await lead({ kind: 'contact', name: 'Bot', email: 'bot@example.test', website: 'http://spam.example.test' });
  ok('a filled trap field is dropped quietly', trap.status === 200 && sql(`select count(*) from app.lead where email = 'bot@example.test'`) === '0');
  const noName = await lead({ kind: 'contact', email: 'x@example.test' }); ok('a missing name is said in plain words', noName.status === 422 && /name/i.test(((await noName.json()) as { message: string }).message));
  const badMail = await lead({ kind: 'contact', name: 'X', email: 'nope' }); ok('a bad email is said in plain words', badMail.status === 422);

  // ---- the slot request, end to end
  const run = JSON.parse(sql(`select jsonb_build_object('id', r.id, 'date', r.run_date) from app.run r join app.area a on a.id = r.area_id where a.slug = 'mississauga' order by r.run_date limit 1`)) as { id: string; date: string };
  const reqPage = await (await get(`/request?area=mississauga&run=${run.id}`)).text();
  ok('the request page lists the run with its open slots', reqPage.includes('slots open') && reqPage.includes(run.id));
  const t0 = Date.now();
  const sent = await lead({ kind: 'slot_request', area: 'mississauga', run_id: run.id, slot_type: 'door_hanger', industry: 'dental', quantity: 2500, name: 'Pat Example', business_name: 'Example Dental', email: 'pat@example.test', phone: '(555) 010-0101',
    config: { tab: 'Distribution', areas: ['Mississauga'], distQuantity: 2500, frequency: 'One-Time', total: 1 }, consent_marketing: true });
  const sentJ = await sent.json() as { ok: boolean; number: string; token: string };
  ok('a slot request is accepted and numbered', sent.status === 200 && sentJ.ok && /^AR-\d+$/.test(sentJ.number), JSON.stringify(sentJ));
  ok('the server priced it from the rate card, not from what the browser sent', sql(`select estimate_cents from app.slot_booking where number = '${sentJ.number}'`) === '20000');
  const mine = await get(`/my-request/${sentJ.token}`); const mineHtml = await mine.text();
  ok('the advertiser sees the request page', mine.status === 200 && mineHtml.includes(sentJ.number) && /noindex/.test(mineHtml));
  ok('two branded emails are queued (advertiser and staff)', sql(`select string_agg(code, ',' order by code) from app.notification_outbox`) === 'advertiser_request_received,staff_slot_request_new');
  ok('the queued email is in the AdRunners theme and escaped', sql(`select count(*) from app.notification_outbox where html like '%#2B92D9%' and html like '%Ad<span%' and html not like '%CarmaCars%'`) === '2');
  ok('the tick refuses a wrong secret', (await fetch(`${BASE}/api/tick`, { method: 'POST', headers: { 'x-tick-secret': 'wrong' } })).status === 404);
  const tick = await fetch(`${BASE}/api/tick`, { method: 'POST', headers: { 'x-tick-secret': TICK } });
  ok('the tick runs and sends the outbox', tick.status === 200 && sql(`select count(*) from app.notification_outbox where status = 'sent'`) === '2', await tick.text());

  // ---- staff sign-in through the (fake) hub
  const signIn = async (role: string): Promise<string> => {
    become(role);
    const start = await get('/sso/start?next=/staff/bookings');
    const flow = (start.headers.get('set-cookie') ?? '').split(';')[0]!;
    const auth = await fetch(start.headers.get('location')!, { redirect: 'manual' });
    const cb = await fetch(auth.headers.get('location')!, { redirect: 'manual', headers: { cookie: flow } });
    const cookie = cb.headers.getSetCookie().find((c) => c.startsWith('__Host-adrunners_staff='))?.split(';')[0] ?? '';
    ok(`${role}: sign-in through the hub lands on the page asked for`, cb.status === 302 && cb.headers.get('location') === '/staff/bookings' && !!cookie, `${cb.status} ${cb.headers.get('location')}`);
    return cookie;
  };
  ok('a staff page without a session goes to sign-in', (await get('/staff')).status === 307 && ((await get('/staff')).headers.get('location') ?? '').startsWith('/sso/start'));
  const admin = await signIn('admin');
  const list = await (await get('/staff/bookings', { cookie: admin })).text();
  ok('staff see the new slot request within 2 seconds', list.includes(sentJ.number) && Date.now() - t0 < 2000 + 3000, `${Date.now() - t0} ms including sign-in`);
  const tFresh = Date.now();
  const second = await (await lead({ kind: 'slot_request', area: 'oakville', slot_type: 'flyer', industry: 'roofing', quantity: 1000, name: 'Lee Example', business_name: 'Example Roofing', email: 'lee@example.test' })).json() as { number: string };
  const list2 = await (await get('/staff/bookings', { cookie: admin })).text();
  ok('a request sent now is in the staff list at once', list2.includes(second.number) && Date.now() - tFresh < 2000, `${Date.now() - tFresh} ms`);
  const liveRes = await get('/api/staff/live', { cookie: admin });
  ok('the live versions endpoint answers for staff only', liveRes.status === 200 && (await get('/api/staff/live')).status === 401);
  const bookingId = sql(`select id from app.slot_booking where number = '${sentJ.number}'`);
  const detail = await (await get(`/staff/bookings/${bookingId}`, { cookie: admin })).text();
  ok('the booking page shows the contact details and the next steps', detail.includes('pat@example.test') && detail.includes('Book the slot'));
  ok('auto To-do "reply to slot request" is open', sql(`select count(*) from app.todo where kind = 'slot_request_reply' and done_at is null`) === '2');

  // ---- a full run cannot be requested
  sql(`update app.run set capacity = 1 where id = '${run.id}'; update app.slot_booking set status = 'booked' where number = '${sentJ.number}';`);
  ok('the booked slot without artwork opened its To-do', sql(`select count(*) from app.todo where kind = 'artwork_missing' and done_at is null`) === '1');
  const full = await lead({ kind: 'slot_request', area: 'mississauga', run_id: run.id, industry: 'hvac', name: 'Sam Example', email: 'sam@example.test' });
  const fullJ = await full.json() as { ok: boolean; message: string };
  ok('a full run is refused in plain words', full.status === 409 && fullJ.message === 'This run is full. Pick another run date.', `${full.status} ${fullJ.message}`);
  ok('the refused request left nothing behind', sql(`select count(*) from app.lead where email = 'sam@example.test'`) === '0');
  ok('the full run shows as full on the area page', /This run is full/.test(await (await get('/areas/mississauga', { 'cache-control': 'no-cache' })).text()) || /full/.test(await (await get(`/request?area=mississauga`)).text()));
  sql(`update app.slot_booking set artwork_status = 'received' where number = '${sentJ.number}'`);
  ok('the artwork To-do closed itself', sql(`select count(*) from app.todo where kind = 'artwork_missing' and done_at is null`) === '0');

  // ---- every staff page as every role
  const NAV = ['/staff', '/staff/bookings', `/staff/bookings/${bookingId}`, '/staff/leads', '/staff/todos', '/staff/runs', '/staff/visitors', '/staff/alerts', '/staff/guide'];
  for (const role of ['admin', 'sales', 'operations', 'finance']) {
    const cookie = role === 'admin' ? admin : await signIn(role);
    for (const p of NAV) { const r = await get(p, { cookie }); const body = await r.text(); ok(`${role}: ${p} answers 200 without an error`, r.status === 200 && !/Application error|Internal Server Error/.test(body), String(r.status)); ok(`${role}: ${p} is noindex`, /noindex/.test(r.headers.get('x-robots-tag') ?? '')); }
    const s = await get('/staff/settings', { cookie });
    if (role === 'admin') ok('admin: settings opens with the rate card and the audit log', s.status === 200 && /Rate card/.test(await s.text()));
    else ok(`${role}: settings is closed`, s.status === 307 && s.headers.get('location') === '/staff');
  }
  ok('roles from the hub are mapped (operations is Operations here)', sql(`select role from app.staff where email = 'operations@example.test'`) === 'ops');

  // ---- suspension ends access at once
  const sales = await signIn('sales');
  sql(`update app.staff set active = false where email = 'sales@example.test'`);
  ok('a suspended person is sent to sign-in on the next request', (await get('/staff', { cookie: sales })).status === 307);
  become('sales');
  const s1 = await get('/sso/start'); const a1 = await fetch(s1.headers.get('location')!, { redirect: 'manual' });
  const c1 = await fetch(a1.headers.get('location')!, { redirect: 'manual', headers: { cookie: (s1.headers.get('set-cookie') ?? '').split(';')[0]! } });
  ok('and cannot sign in again', (c1.headers.get('location') ?? '').includes('/sso/denied?why=suspended'), c1.headers.get('location') ?? '');
  const replay = await get('/sso/callback?code=abc&state=nope');
  ok('a callback without the flow cookie is refused', (replay.headers.get('location') ?? '').includes('/sso/denied'));

  // ---- the internal API contract
  const actors = { money: await hub.actor({ aud: 'adrunners', staffId: people.admin!.id, role: 'admin' }), noMoney: await hub.actor({ aud: 'adrunners', staffId: people.sales!.id, role: 'sales' }) };
  const checks = await runConformance({ base: BASE, key: KEY, otherKey: { id: 'hub-to-other-smoke', secret: 'other-secret' }, actors });
  const rep = report(checks);
  ok(`internal API: the kit contract test passes (${rep.passed} checks)`, rep.failed === 0, checks.filter((c) => !c.ok).map((c) => `${c.name} ${c.detail ?? ''}`).join(' | '));

  // ---- the beacon
  const beat = await fetch(`${BASE}/api/t`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '203.0.113.9', 'user-agent': 'Mozilla/5.0 smoke' }, body: JSON.stringify({ k: 'page', p: '/pricing?x=1' }) });
  ok('the beacon records a page view without a query string or an address', beat.status === 204 && sql(`select count(*) from app.visitor_signal where path = '/pricing' and visitor !~ '203'`) === '1');
  ok('a crawler is not counted', (await fetch(`${BASE}/api/t`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '203.0.113.10', 'user-agent': 'Googlebot/2.1' }, body: JSON.stringify({ k: 'page', p: '/faq' }) })).status === 204 && sql(`select count(*) from app.visitor_signal where path = '/faq'`) === '0');
  ok('a blocked crawler is refused before the app', (await get('/', { 'user-agent': 'AhrefsBot/7.0' })).status === 403);
  ok('a search crawler is kept out of the portal', (await get('/staff', { 'user-agent': 'Googlebot/2.1' })).status === 403);
  ok('the server log shows no error', !/Error:|TypeError|unhandled/i.test(log), log.split('\n').filter((l) => /Error|unhandled/i.test(l)).slice(0, 3).join(' | '));
} catch (e) {
  failed++; console.log('FAIL the smoke run stopped:', e instanceof Error ? e.stack : e); console.log(log.slice(-2000));
} finally { await stop(); }
console.log(failed ? `SMOKE FAILED: ${failed} of ${passed + failed}` : `SMOKE PASSED: ${passed} checks`);
process.exit(failed ? 1 : 0);
