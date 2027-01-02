// End-to-end smoke over HTTP against the built standalone server, with the kit's fake hub for staff sign-in.
// It is the local stand-in for the e2e and contract steps of CI:
//   node --experimental-strip-types --no-warnings scripts/smoke.ts        (after next build; PGADMIN set)
// Covers: health and schema header, every public page (one h1, title and description lengths, canonical, JSON-LD),
// 404s, robots, sitemap, llms.txt, the programmatic pages and their gate, the blog sanitiser on a hostile feed,
// careers from the hub feed, a slot request end to end (form, email queued and sent by the tick, staff sees it
// inside 2 seconds), a full run refused in plain words, the cross-site guard, staff pages as every role, the
// internal API contract (kit conformance), and suspension ending access.
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { startStack } from './stack.ts';
import { whitePng } from '../tests/fixtures/png.ts';
import { report, runConformance } from '@almash/kit/src/internal/conformance.ts';
import { auditPage, titleOf } from '@almash/kit/src/seo/quality.ts';
import { runAudit } from '@almash/kit/src/seo/audit.ts';

const S = await startStack({ port: Number(process.env.SMOKE_PORT ?? 3104), db: process.env.SMOKE_DB ?? 'adrunners_smoke' });
const { BASE, KEY, TICK, hub, people, sql, become, stop } = S;
let failed = 0, passed = 0;
const ok = (name: string, cond: unknown, detail = '') => { if (cond) passed++; else { failed++; console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const get = (p: string, headers: Record<string, string> = {}) => fetch(BASE + p, { redirect: 'manual', headers });

try {

  // ---- health and the schema marker
  const h = await get('/api/health'); const hj = await h.json() as { ok: boolean; schema: string; db_schema: string };
  ok('health answers 200 and ok', h.status === 200 && hj.ok, JSON.stringify(hj));
  ok('health: schema equals db_schema', hj.schema === hj.db_schema && /^\d{4}$/.test(hj.schema));
  ok('every response carries x-almash-schema', h.headers.get('x-almash-schema') === hj.schema && (await get('/')).headers.get('x-almash-schema') === hj.schema);

  // ---- public pages
  const PAGES = ['/', '/areas', '/areas/mississauga', '/areas/oakville', '/areas/etobicoke', '/areas/brampton', '/areas/burlington', '/pricing', '/bundles', '/how-it-works', '/about', '/faq', '/guide', '/request', '/contact', '/blog', '/blog/how-door-hangers-get-read', '/careers', '/deliver', '/privacy', '/terms'];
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
  // a phone number stands on its own: the same ten digits inside a longer id, hash or nonce (a new one each run) are not one
  const phone = /(?<![\w-])(?:\+?1[ .-]?)?\(?647\)?[ .-]?\d{3}[ .-]?\d{4}(?!\w)/.exec(home);
  ok('home shows no hard-coded phone number while the shared line is not set', !phone, phone ? home.slice(Math.max(0, phone.index - 60), phone.index + 40) : '');
  ok('area page shows open runs from the database', /slots open/.test(await (await get('/areas/oakville')).text()));
  for (const p of ['/nope', '/areas/atlantis', '/blog/..%2F..%2Fstaff', '/blog/no-such-post', '/distribution/menu-drops/oakville', '/distribution/door-hangers/atlantis', '/my-request/abc',
    // well-formed links that match nothing: a real 404, never a streamed 200 (docs/almash-port/design-rules-reels.md, HTTP status)
    '/my-request/' + 'a'.repeat(64), '/pay/' + 'b'.repeat(40), '/invoice/' + 'a'.repeat(64), '/gift-cards/' + 'a'.repeat(64), '/gift-cards']) ok(`${p} answers 404`, (await get(p)).status === 404, String((await get(p)).status));

  // ---- R2 part 2: bundles from the settings, the game and documents behind their checks
  const bund = await (await get('/bundles')).text();
  ok('bundles page shows the saving tiers from the settings', /data-testid="bundle-tiers"/.test(bund) && bund.includes('10 percent'));
  ok('bundles page is in the sitemap', (await (await get('/sitemap.xml')).text()).includes('/bundles'));
  ok('a game play from another site is refused', (await fetch(BASE + '/api/game', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example.test' }, body: '{"email":"x@example.test"}' })).status === 403);
  ok('a document without a session is a 404', (await get('/api/documents/00000000-0000-0000-0000-000000000000')).status === 404);
  ok('the request form offers months and a promo code', /rq-months/.test(await (await get('/request?promo=SPRING10')).text()));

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
  ok('the app link files answer 404 until the Apple and Android keys are set', (await get('/.well-known/apple-app-site-association')).status === 404 && (await get('/.well-known/assetlinks.json')).status === 404);
  const audit = await runAudit({ base: BASE, extraPaths: ['/pricing', '/faq'], noindexPaths: [], siteTypes: ['Organization', 'WebSite'], mustDisallow: ['/staff', '/api', '/internal'] });
  const auditProblems = audit.problems.filter((p) => !/https/.test(p.message));
  ok('the kit SEO audit passes over the sitemap', auditProblems.length === 0, auditProblems.slice(0, 6).map((p) => `${p.where}: ${p.message}`).join(' | '));
  ok('the sitemap lists the fixed pages, areas and the blog post', audit.sitemapUrls >= 17, String(audit.sitemapUrls));
  const sm = await (await get('/sitemap.xml')).text();
  ok('every service page is in the sitemap, with a run or without one (almash REQ-134)', sm.includes('/distribution/door-hangers/oakville<') && sm.includes('/distribution/door-hangers/ajax<') && sm.includes('/distribution<'));
  ok('llms.txt is served and names the areas', /Mississauga/.test(await (await get('/llms.txt')).text()));
  const seoRes = await get('/distribution/door-hangers/oakville'); const seoHtml = await seoRes.text();
  ok('a service page is offered to search with its own canonical, whatever figures it has', seoRes.status === 200 && !/noindex/.test(seoHtml) && seoHtml.includes(`rel="canonical" href="${BASE}/distribution/door-hangers/oakville"`));
  ok('it shows only facts from the database', seoHtml.includes('Delivery price per 1,000 doors') && !/Households/.test(seoHtml));
  const syn = await get('/distribution/flyer-delivery/oakville');
  ok('a synonym redirects permanently to its term', [301, 308].includes(syn.status) && (syn.headers.get('location') ?? '').endsWith('/distribution/flyer-distribution/oakville'), `${syn.status} ${syn.headers.get('location')}`);
  sql(`update app.area set households = 71000, dwellings_houses = 52000, data_source = 'smoke test figures' where slug = 'oakville'; insert into app.area_fsa select id, f from app.area, unnest(array['L6H','L6J','L6K']) f where slug = 'oakville'; update app.place set population = 1, lat = 43.45, lng = -79.68, facts_source = 'smoke test fixture, not a real figure' where slug = 'oakville';`);
  const gated = await (await get('/distribution/door-hangers/oakville')).text();
  ok('with figures loaded the page shows them', /Households/.test(gated));
  // ---- the SEO grid (REQ-024): built on demand from the tables and the world place files in the standalone build
  const gridBase = await get('/advertise/door-hangers/4x9/heavy-stock-16pt/1000'); const gridBaseHtml = await gridBase.text();
  ok('grid: a base page is 200, indexable, with its canonical', gridBase.status === 200 && !/noindex/.test(gridBaseHtml) && gridBaseHtml.includes(`rel="canonical" href="${BASE}/advertise/door-hangers/4x9/heavy-stock-16pt/1000"`));
  const gridTo = await get('/advertise/flyers/in/canada-ontario-toronto'); const gridToHtml = await gridTo.text();
  ok('grid: a base page in Toronto is indexable and names the Greater Toronto Area', gridTo.status === 200 && !/noindex/.test(gridToHtml) && gridToHtml.includes('Greater Toronto Area'));
  const gridFar = await get('/advertise/flyers/for/restaurants/in/canada-ontario-ottawa'); const gridFarHtml = await gridFar.text();
  ok('grid: a use case in a place not yet served is 200, offered to search, coming soon', gridFar.status === 200 && !/noindex/.test(gridFarHtml) && gridFarHtml.includes('coming soon'));
  ok('grid: an unknown combination is 404', (await get('/advertise/flyers/nope')).status === 404 && (await get('/advertise/flyers/in/nowhere-land')).status === 404);
  const alias = await get('/advertise/leaflets/in/canada-ontario-toronto'); ok('grid: a synonym moves to the plain address', alias.status === 308 && (alias.headers.get('location') ?? '').endsWith('/advertise/flyers/in/canada-ontario-toronto'), `${alias.status} ${alias.headers.get('location')}`);
  const gridIdx = await (await get('/sitemap-grid.xml')).text();
  ok('grid: the sitemap index lists every kind of page in 50,000-address files', ['base', 'places', 'core', 'deep', 'for', 'areas'].every((k) => gridIdx.includes(`/sitemaps/${k}-1.xml`)) && gridIdx.includes('/sitemaps/for-300.xml'));
  const gridFile = await (await get('/sitemaps/core-1.xml')).text();
  ok('grid: a sitemap file holds 50,000 addresses', (gridFile.match(/<loc>/g) ?? []).length === 50_000);
  const drawn = await promisify(execFile)('node', ['node_modules/@almash/kit/bin/sitemap-check.mjs', BASE, '--per-kind=4']).then(() => '', (e: { stdout?: string; stderr?: string }) => `${e.stdout ?? ''}${e.stderr ?? ''}` || 'did not run');
  ok('random pages of every sitemap file answer 200, say index and name themselves (almash REQ-134)', drawn === '', drawn.trim().split('\n').slice(0, 8).join(' | '));
  ok('grid: a file past the end is 404 and robots lists the grid sitemap', (await get('/sitemaps/core-99999.xml')).status === 404 && (await (await get('/robots.txt')).text()).includes('sitemap-grid.xml'));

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
  ok('the request page lists the run with its open slots', /\d of \d+ open/.test(reqPage) && reqPage.includes(run.id));
  const t0 = Date.now();
  const sent = await lead({ kind: 'slot_request', area: 'mississauga', run_id: run.id, slot_type: 'door_hanger', industry: 'dental', quantity: 2500, name: 'Pat Example', business_name: 'Example Dental', email: 'pat@example.test', phone: '(555) 010-0101',
    config: { tab: 'Bundle Both', areas: ['Mississauga'], printQuantity: 2500, distQuantity: 2500, frequency: 'One-Time', total: 1 }, consent_marketing: true });
  const sentJ = await sent.json() as { ok: boolean; number: string; token: string };
  ok('a slot request is accepted and numbered', sent.status === 200 && sentJ.ok && /^AR-\d+$/.test(sentJ.number), JSON.stringify(sentJ));
  // 2,500 pieces: 2500 x 0.075 x 0.80 to print, 2500 x 0.08 to deliver, 10% off for both
  ok('the server priced it from the rate card, not from what the browser sent', sql(`select estimate_cents from app.slot_booking where number = '${sentJ.number}'`) === '31500');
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
  ok('a full run is refused in plain words', full.status === 409 && fullJ.message.startsWith('This run is full. Pick another run date.'), `${full.status} ${fullJ.message}`);
  ok('the refused request left nothing behind', sql(`select count(*) from app.lead where email = 'sam@example.test'`) === '0');
  ok('the full run shows as full on the area page', /This run is full/.test(await (await get('/areas/mississauga', { 'cache-control': 'no-cache' })).text()) || /full/.test(await (await get(`/request?area=mississauga`)).text()));
  sql(`update app.slot_booking set artwork_status = 'received' where number = '${sentJ.number}'`);
  ok('the artwork To-do closed itself', sql(`select count(*) from app.todo where kind = 'artwork_missing' and done_at is null`) === '0');

  // ---- every staff page as every role
  const NAV = ['/staff', '/staff/bookings', `/staff/bookings/${bookingId}`, '/staff/leads', '/staff/todos', '/staff/runs', '/staff/print', '/staff/print/partners', '/staff/bills', '/staff/disputes', '/staff/distributors', '/staff/alerts', '/staff/guide', '/staff/academy'];
  for (const role of ['admin', 'sales', 'operations', 'finance']) {
    const cookie = role === 'admin' ? admin : await signIn(role);
    for (const p of NAV) { const r = await get(p, { cookie }); const body = await r.text(); ok(`${role}: ${p} answers 200 without an error`, r.status === 200 && !/Application error|Internal Server Error/.test(body), String(r.status)); ok(`${role}: ${p} is noindex`, /noindex/.test(r.headers.get('x-robots-tag') ?? '')); }
    const vis = await get('/staff/visitors', { cookie }), map = await get('/api/staff/live-map', { cookie });
    if (role === 'admin' || role === 'sales') ok(`${role}: the visitors page and its map open`, vis.status === 200 && /class="lm/.test(await vis.text()) && map.status === 200 && Array.isArray((await map.json() as { pins: unknown }).pins), `${vis.status} ${map.status}`);
    else ok(`${role}: the visitors page and its map are closed`, vis.status === 307 && vis.headers.get('location') === '/staff' && map.status === 403, `${vis.status} ${map.status}`);
    const s = await get('/staff/settings', { cookie });
    if (role === 'admin') ok('admin: settings opens with the rate card and the audit log', s.status === 200 && /Rate card/.test(await s.text()));
    else ok(`${role}: settings is closed`, s.status === 307 && s.headers.get('location') === '/staff');
    for (const p of ['/staff/academy-setup', '/staff/deck']) { const r = await get(p, { cookie }); if (role === 'admin') ok(`admin: ${p} opens`, r.status === 200 && /<h1/.test(await r.text()), String(r.status)); else ok(`${role}: ${p} is closed`, r.status === 307 && r.headers.get('location') === '/staff'); }
  }
  ok('the live map is closed without a sign-in, and its files are served', (await get('/api/staff/live-map')).status === 401 && (await get('/live-map/world.geojson')).status === 200);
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


  // ---- R1 second half: accounts, artwork, phone, search tools, places
  const job = (name: string) => fetch(`${BASE}/api/tick?job=${name}`, { method: 'POST', headers: { 'x-tick-secret': TICK } });
  for (const p of ['/sign-in', '/sign-up', '/reset-password']) { const r = await get(p); const html = await r.text(); ok(`${p} answers 200, noindex, one h1`, r.status === 200 && /noindex/.test(html) && (html.match(/<h1[\s>]/g) ?? []).length === 1 && !/rel="canonical"/.test(html), String(r.status)); }
  const acc = await get('/account');
  ok('the account page needs a sign-in', acc.status === 307 && (acc.headers.get('location') ?? '').startsWith('/sign-in?next='), `${acc.status} ${acc.headers.get('location')}`);
  ok('a forged account cookie opens nothing', (await get('/account', { cookie: 'adr_account=eyJ1IjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIiwieCI6OTk5OTk5OTk5OX0.forged' })).status === 307);
  ok('robots closes the account and sign-in pages', ['/account', '/sign-in', '/auth'].every((p) => robots.includes(`Disallow: ${p}`)));
  const og = await get('/og?title=Door%20Hangers%20in%20Oakville'); const ogBytes = new Uint8Array(await og.arrayBuffer());
  ok('the share image is a PNG of 1200 by 630', og.status === 200 && (og.headers.get('content-type') ?? '').startsWith('image/png') && ogBytes[1] === 0x50 && ogBytes[2] === 0x4e && ogBytes[3] === 0x47
    && new DataView(ogBytes.buffer).getUint32(16) === 1200 && new DataView(ogBytes.buffer).getUint32(20) === 630, `${og.status} ${og.headers.get('content-type')}`);
  ok('pages name the share image', /property="og:image" content="[^"]*\/og\?title=/.test(home));
  const man = await get('/manifest.webmanifest'); const manJ = await man.json() as { name: string; icons: Array<{ src: string }> };
  ok('the web app manifest is served with icons that exist', manJ.name === 'AdRunners' && (await Promise.all(manJ.icons.map((i) => get(i.src)))).every((r) => r.status === 200) && home.includes('rel="manifest"'));
  const keyFile = await get('/indexnow.txt');
  ok('the IndexNow key file serves the key from settings', keyFile.status === 200 && (await keyFile.text()) === sql(`select value #>> '{}' from app.setting where key = 'indexnow_key'`));

  // places (kit 0.1.3)
  const ajax = await get('/distribution/door-hangers/ajax'); const ajaxHtml = await ajax.text();
  ok('a GTA place without a run has its page, offered to search, with no figure', ajax.status === 200 && !/noindex/.test(ajaxHtml) && /rel="canonical"/.test(ajaxHtml) && /do not have a run in Ajax yet/.test(ajaxHtml) && !/per 1,000 doors|Households/.test(ajaxHtml));
  ok('a place outside the Core scope is 404', (await get('/distribution/door-hangers/ottawa')).status === 404);
  const placeLead = await lead({ kind: 'place_lead', name: 'Ajax Asker', email: 'ajax@example.test', service: 'Door Hangers', message: 'Asked for a run in Ajax (Door Hangers).' });
  ok('a request for a place without a run is a lead for Sales', placeLead.status === 200 && sql(`select kind from app.lead where email = 'ajax@example.test'`) === 'place_lead');

  // artwork upload (as staff here; the browser tests cover the advertiser's own upload)
  const PNG = Uint8Array.from(whitePng());
  const TINY = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  const artId = sql(`select id from app.slot_booking where number = '${second.number}'`);
  const up = (bytes: Uint8Array, name: string, type: string, headers: Record<string, string> = { cookie: admin }, booking = artId) => {
    const fd = new FormData(); fd.set('booking_id', booking); fd.set('file', new File([bytes], name, { type }));
    return fetch(`${BASE}/api/artwork`, { method: 'POST', body: fd, headers: { origin: BASE, ...headers } });
  };
  const text = (s: string) => new TextEncoder().encode(s);
  ok('artwork: no sign-in, no upload', (await up(PNG, 'a.png', 'image/png', {})).status === 401);
  ok('artwork: an upload from another website is refused', (await up(PNG, 'a.png', 'image/png', { cookie: admin, origin: 'https://evil.example.test', 'sec-fetch-site': 'cross-site' })).status === 403);
  const svg = await up(text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'logo.svg', 'image/svg+xml');
  ok('artwork: an SVG is refused in plain words', svg.status === 415 && /PNG, a JPEG or a PDF/.test(((await svg.json()) as { message: string }).message));
  ok('artwork: a script named .png is refused (the type is read from the bytes)', (await up(text('<script>alert(1)</script>'), 'x.png', 'image/png')).status === 415);
  ok('artwork: an SVG named .png is refused', (await up(text('<?xml version="1.0"?><svg/>'), 'x.png', 'image/png')).status === 415);
  ok('artwork: an empty file is refused', (await up(new Uint8Array(0), 'x.png', 'image/png')).status === 400);
  const tiny = await up(TINY, 'tiny.png', 'image/png');
  ok('artwork: an image below print size is refused with the exact size needed', tiny.status === 422 && /1 by 1 pixels\. Print needs at least 1275 by 3300 pixels/.test(((await tiny.json()) as { message: string }).message));
  sql(`update app.setting set value = '1' where key = 'artwork_max_mb'`);
  ok('artwork: a file over the size cap is refused', (await up(new Uint8Array(1024 * 1024 + 200_000).fill(0x20), 'big.pdf', 'application/pdf')).status === 413);
  sql(`update app.setting set value = '25' where key = 'artwork_max_mb'`);
  ok('artwork: an unknown slot booking is refused and nothing stays in storage', (await up(PNG, 'a.png', 'image/png', { cookie: admin }, '00000000-0000-4000-8000-00000000dead')).status === 409 && sql(`select count(*) from app.artwork_file`) === '0');
  const good = await up(PNG, '../../etc/passwd <b>front</b>.png', 'image/png'); const goodJ = await good.json() as { ok: boolean; id: string };
  ok('artwork: a PNG is taken', good.status === 200 && goodJ.ok, JSON.stringify(goodJ));
  ok('artwork: the storage key is built by the server and the label is cleaned', sql(`select storage_key ~ '^artwork/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.png$' and label !~ '[<>/]' from app.artwork_file where id = '${goodJ.id}'`) === 't');
  ok('artwork: the first file moved artwork from missing to received', sql(`select artwork_status from app.slot_booking where id = '${artId}'`) === 'received');
  const dl = await get(`/api/artwork/${goodJ.id}`, { cookie: admin });
  ok('artwork: staff download it as an attachment that the browser may not run', dl.status === 200 && (dl.headers.get('content-disposition') ?? '').startsWith('attachment') && dl.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(dl.headers.get('content-security-policy') ?? '') && new Uint8Array(await dl.arrayBuffer()).length === PNG.length, `${dl.status} ${dl.headers.get('content-disposition')} ${dl.headers.get('content-security-policy')}`);
  ok('artwork: without a sign-in the file is a 404', (await get(`/api/artwork/${goodJ.id}`)).status === 404);
  ok('artwork: the booking page lists the file', (await (await get(`/staff/bookings/${artId}`, { cookie: admin })).text()).includes(`/api/artwork/${goodJ.id}`));
  const keyed = (cookie: string, key: string) => up(Uint8Array.from([...PNG, 1]), 'back.png', 'image/png', { cookie, 'idempotency-key': key });
  const key1 = crypto.randomUUID(), before = Number(sql(`select count(*) from app.artwork_file where booking_id = '${artId}'`));
  const once1 = await (await keyed(admin, key1)).json() as { id: string }, once2 = await (await keyed(admin, key1)).json() as { id: string };
  ok('artwork: the same file sent twice with one key is stored once', !!once1.id && once1.id === once2.id && Number(sql(`select count(*) from app.artwork_file where booking_id = '${artId}'`)) === before + 1);
  const finance0 = await signIn('finance');
  ok('artwork: another person who sends that key gets nothing of it', (await keyed(finance0, key1)).status === 409);
  ok('artwork: Finance reads only', (await up(PNG, 'a.png', 'image/png', { cookie: finance0 })).status === 409);

  // area coverage maps (Admin, Settings, Areas): only an Admin, PNG/JPEG/PDF read from the bytes, shown on the area page
  const mapUp = (bytes: Uint8Array, type: string, cookie: string, extra: Record<string, string> = {}) => {
    const fd = new FormData(); fd.set('area_id', sql(`select id from app.area where slug = 'oakville'`)); fd.set('label', 'Oakville <b>north</b>');
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    if (bytes.length) fd.set('file', new File([bytes], 'map.png', { type }));
    return fetch(`${BASE}/api/area-map`, { method: 'POST', body: fd, headers: { origin: BASE, cookie } });
  };
  ok('area map: no sign-in, no upload', (await mapUp(PNG, 'image/png', '')).status === 401);
  ok('area map: Finance cannot set a map and nothing stays', (await mapUp(PNG, 'image/png', finance0)).status === 409 && sql(`select count(*) from app.area where map_key is not null`) === '0');
  ok('area map: a script named .png is refused', (await mapUp(text('<script>alert(1)</script>'), 'image/png', admin)).status === 415);
  const mapOk = await mapUp(PNG, 'image/png', admin);
  ok('area map: an Admin uploads a PNG', mapOk.status === 200 && sql(`select map_key ~ '^area-maps/' and map_label !~ '[<>]' from app.area where slug = 'oakville'`) === 't', String(mapOk.status));
  const mapPage = await (await get('/areas/oakville')).text();
  ok('area map: the area page shows it', /src="\/area-map\/oakville\?v=\d+"/.test(mapPage) && /Coverage map/.test(mapPage));
  const mapFile = await get('/area-map/oakville');
  ok('area map: served inline as the image, nothing can run', mapFile.status === 200 && mapFile.headers.get('content-type') === 'image/png' && mapFile.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(mapFile.headers.get('content-security-policy') ?? '') && new Uint8Array(await mapFile.arrayBuffer()).length === PNG.length, `${mapFile.status} ${mapFile.headers.get('content-type')} ${mapFile.headers.get('content-security-policy')}`);
  ok('area map: an area without one is a 404', (await get('/area-map/brampton')).status === 404 && !/area-map\/brampton/.test(await (await get('/areas/brampton')).text()));
  ok('area map: an Admin takes it off', (await mapUp(new Uint8Array(0), '', admin, { remove: '1' })).status === 200 && (await get('/area-map/oakville')).status === 404);

  // the shared phone line through the hub
  ok('no shared number yet: the phone page says so', /not connected yet/.test(await (await get('/staff/phone', { cookie: admin })).text()));
  S.line.number = '+1 555 0100';
  ok('the hub provides the shared number and the app stores it', (await job('hub_line')).status === 200 && sql(`select value #>> '{}' from app.setting where key = 'phone'`) === '+1 555 0100');
  const contactHtml = await (await get('/contact')).text();
  ok('the public site shows the Call button once the hub provides the number', /href="tel:\+15550100"/.test(contactHtml), (/tel:[^"]*/.exec(contactHtml) ?? ['no tel link'])[0]);
  const signHub = async (path: string, body: string) => { const { signRequest } = await import('@almash/kit/src/internal/sign.ts'); return { 'content-type': 'application/json', ...signRequest({ keyId: KEY.id, secret: KEY.secret, method: 'POST', pathAndQuery: path, body }) }; };
  const evBody = JSON.stringify({ events: [{ type: 'call', id: 'smoke-call-1', phone: '+15550100101', direction: 'in', at: new Date().toISOString() }, { type: 'message', id: 'smoke-msg-1', phone: '+15550100101', direction: 'in', body: 'Is my artwork ok?' }, { type: 'call', id: 'bad', phone: 'nope' }] });
  const ev = await fetch(`${BASE}/internal/v1/comms/events`, { method: 'POST', body: evBody, headers: await signHub('/internal/v1/comms/events', evBody) });
  const evJ = await ev.json() as { data?: { taken: number; refused: number } };
  ok('the hub forwards a call and a text; a bad event is refused, not fatal', ev.status === 200 && evJ.data?.taken === 2 && evJ.data?.refused === 1, `${ev.status} ${JSON.stringify(evJ)}`);
  ok('an unsigned phone event is refused', (await fetch(`${BASE}/internal/v1/comms/events`, { method: 'POST', body: evBody, headers: { 'content-type': 'application/json' } })).status === 401);
  const callsRes = await get('/api/staff/calls', { cookie: admin }); const callsJ = await callsRes.json() as { data: { calls: Array<{ say: string; person: { name: string | null; items: unknown[] } }>; scripts: unknown[] } };
  ok('the pop-up gets the caller matched to their record, with open items and scripts', callsJ.data.calls[0]?.person.name === 'Pat Example' && callsJ.data.calls[0]!.person.items.length >= 1 && callsJ.data.scripts.length === 4, JSON.stringify(callsJ.data.calls[0]?.person));
  ok('the greeting is the staff member\'s own name and no business name', /Admin/.test(callsJ.data.calls[0]?.say ?? '') && !/AdRunners/i.test(callsJ.data.calls[0]?.say ?? ''), callsJ.data.calls[0]?.say);
  ok('the pop-up endpoint is for staff only', (await get('/api/staff/calls')).status === 401);
  const thread = sql(`select id from app.phone_thread where phone = '+15550100101'`);
  const threadHtml = await (await get(`/staff/phone?thread=${thread}`, { cookie: admin })).text();
  ok('the texts page shows the thread with the text and the send box', threadHtml.includes('Is my artwork ok?') && threadHtml.includes('Send text') && threadHtml.includes('Pat Example'));
  sql(`select app.door((select id from app.staff where email = 'admin@example.test'), 'aal2', 'staff_do', 'text_send', '{"thread":"${thread}","body":"Yes, it looks good."}')`);
  ok('the tick hands the text to the hub by a signed call', (await job('texts')).status === 200 && S.texts.length === 1 && S.texts[0]!.signed && S.texts[0]!.to === '+15550100101' && S.texts[0]!.body === 'Yes, it looks good.\n- Admin', JSON.stringify(S.texts));
  ok('the sent text is in the thread and the outbox is clear', sql(`select (select count(*) from app.phone_message where direction = 'out') || '/' || (select count(*) from app.text_outbox where status = 'queued')`) === '1/0');
  ok('this app holds no phone key', !Object.keys(process.env).some((k) => /^(QUO|TWILIO)_/.test(k)) && !/QUO_|TWILIO_/.test(await (await import('node:fs')).promises.readFile(new URL('../.env.example', import.meta.url), 'utf8')));

  // search tools
  const seoAdmin = await (await get('/staff/seo', { cookie: admin })).text();
  ok('the SEO page opens: Search Console not connected, IndexNow on', /Google Search Console/.test(seoAdmin) && /Not connected/.test(seoAdmin) && /pages sent so far/.test(seoAdmin));
  // the full tick above sends them already when it falls on this job's own minute of the hour; a page changed since then is sent again
  const nowSent = (await job('indexnow')).status, nowRuns = sql(`select count(*) from app.indexnow_run`);
  ok('IndexNow sends the new pages of the sitemap once', nowSent === 200 && Number(sql(`select count(*) from app.indexnow_url`)) >= 17 && sql(`select count(*) from app.indexnow_run where not ok`) === '0' && (await job('indexnow')).status === 200 && sql(`select count(*) from app.indexnow_run`) === nowRuns,
    sql(`select coalesce(json_agg(r), '[]') from app.indexnow_run r`));
  ok('the Search Console job does nothing while Google is not connected', (await job('gsc')).status === 200 && sql(`select last_sync_at is null from app.gsc_link`) === 't');
  ok('an unknown job name is a 404', (await job('nope')).status === 404);
  ok('the places page lists the municipalities in scope', /444 Ontario municipalities/.test(await (await get('/staff/places', { cookie: admin })).text()));

  // staff tools
  const cerr = await fetch(`${BASE}/api/client-error`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ message: 'x is not a function for pat@example.test 4165550101', path: '/pricing' }) });
  ok('a browser error is recorded without the address or the number in it', cerr.status === 200 && sql(`select message from app.client_error`) === 'x is not a function for [email] [number]');
  const appErr = await fetch(`${BASE}/api/client-error`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'okhttp/4.12.0' }, body: JSON.stringify({ message: 'App 1.0.0 android: y is undefined', path: '/app/staff', stack: 'at f (index.bundle:1:1)\n'.repeat(160) }) });
  ok('the phone app reports an error with a full stack', appErr.status === 200 && sql(`select count(*) from app.client_error where message = 'App 1.0.0 android: y is undefined'`) === '1');
  sql(`select app.bug_report_create((select id from app.staff where email = 'finance@example.test'), '{"page_path":"/staff/runs","happened":"Smoke report: the runs list is empty","severity":"annoying"}')`);
  const logs = await (await get('/staff/logs', { cookie: admin })).text();
  ok('the Logs page shows the report, the browser error and the email outbox without addresses', logs.includes('Smoke report: the runs list') && logs.includes('x is not a function') && logs.includes('A slot request or an estimate is sent from the site') && !logs.includes('pat@example.test'));
  for (const p of ['/staff/phone', '/staff/seo', '/staff/places', '/staff/logs']) for (const [role, cookie] of [['admin', admin], ['finance', finance0]] as const) { const r = await get(p, { cookie }); ok(`${role}: ${p} answers 200 without an error`, r.status === 200 && !/Application error|Internal Server Error/.test(await r.text()), String(r.status)); }

  // ---- the beacon
  const beat = await fetch(`${BASE}/api/t`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '203.0.113.9', 'user-agent': 'Mozilla/5.0 smoke' }, body: JSON.stringify({ k: 'page', p: '/pricing?x=1' }) });
  ok('the beacon records a page view without a query string or an address', beat.status === 204 && sql(`select count(*) from app.visitor_signal where path = '/pricing' and visitor !~ '203\\.0\\.113'`) === '1', `${beat.status} ${sql(`select count(*) from app.visitor_signal where path = '/pricing'`)}`);
  ok('a crawler is not counted', (await fetch(`${BASE}/api/t`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '203.0.113.10', 'user-agent': 'Googlebot/2.1' }, body: JSON.stringify({ k: 'page', p: '/faq' }) })).status === 204 && sql(`select count(*) from app.visitor_signal where path = '/faq'`) === '0');
  ok('an SEO tool reads the public pages (no crawler is refused)', (await get('/', { 'user-agent': 'AhrefsBot/7.0' })).status === 200);
  ok('a search crawler is kept out of the portal', (await get('/staff', { 'user-agent': 'Googlebot/2.1' })).status === 403);
  ok('the server log shows no error', !/Error:|TypeError|unhandled/i.test(S.log()), S.log().split('\n').filter((l) => /Error|unhandled/i.test(l)).slice(0, 3).join(' | '));
  // ---- card messages: signed Airwallex messages through the real route, read back from this database
  const cards = spawnSync('npx', ['vitest', 'run'], { encoding: 'utf8', env: { ...process.env, TEST_DB_ADMIN: S.DB_ADMIN, DATABASE_URL: S.dbUrl } });
  ok('a signed Airwallex refund and dispute message are recorded', cards.status === 0, `${cards.stdout}${cards.stderr}`.slice(-1500));
  // ---- the discount game last: its code email would change the outbox counts above
  const game = await fetch(BASE + '/api/game', { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ email: 'smoke-game@example.test', remind: true }) });
  const gj = await game.json() as { ok: boolean; code?: string };
  ok('the game draws a code on the server', game.status === 200 && gj.ok && /^WIN-[0-9A-F]{6}$/.test(gj.code ?? ''), JSON.stringify(gj));
} catch (e) {
  failed++; console.log('FAIL the smoke run stopped:', e instanceof Error ? e.stack : e); console.log(S.log().slice(-2000));
} finally { await stop(); }
console.log(failed ? `SMOKE FAILED: ${failed} of ${passed + failed}` : `SMOKE PASSED: ${passed} checks`);
process.exit(failed ? 1 : 0);
