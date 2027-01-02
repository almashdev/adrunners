// The made-up business of the films (app-films.yml): the built site on a fresh database, filled through the app's own calls, and a key for each role.
//   npm run build && PGADMIN=... node apps/adrunners-native/scripts/film/seed.mts out [--stay]
// Writes out/{site.sql,plan.json,files/,photo0.jpg to photo4.jpg}. --stay keeps the site up (port 3360) to try the films in a browser (try.mjs). Nobody here is real.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import sharp from 'sharp';
import { startStack } from '../../../../scripts/stack.ts';

const out = process.argv[2] ?? '/tmp/adr-film', tmp = `${out}/tmp`;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); process.env.TMPDIR = tmp;
const S = await startStack({ port: 3360, db: 'adrunners_film' }), { sql } = S;
const sha = (x: string) => createHash('sha256').update(x).digest('hex'), q = (x: string) => `'${x.replace(/'/g, "''")}'`;
type Answer = { ok: boolean; error?: string; data: Record<string, string> };
async function api(path: string, body?: object | FormData, token?: string): Promise<Answer> {
  sql('delete from app.rate_limit_hits');
  const form = body instanceof FormData;
  const r = await fetch(`${S.BASE}/api/m/v1${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-adrunners-build': '1', ...(form ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  const j = (await r.json()) as Answer;
  if (!j.ok) throw new Error(`${path} ${body && !form ? JSON.stringify(body).slice(0, 200) : ''}: ${JSON.stringify(j)}`);
  return j;
}
/** The app's own staff sign-in against the fake hub. */
async function staff(role: string): Promise<string> {
  S.become(role);
  const verifier = randomBytes(32).toString('base64url'), jar: Record<string, string> = {};
  let url = `${S.BASE}/sso/start?app=1&challenge=${createHash('sha256').update(verifier).digest('base64url')}`;
  for (let i = 0; i < 8; i++) {
    const r = await fetch(url, { redirect: 'manual', headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), 'x-forwarded-proto': 'https' } });
    for (const c of r.headers.getSetCookie()) { const m = /^([^=]+)=([^;]*)/.exec(c)!; jar[m[1]!] = m[2]!; }
    const to = new URL(r.headers.get('location') ?? '/nowhere', url);
    if (to.pathname.includes('/app/staff-callback')) return (await api('/staff/sign-in', { code: to.searchParams.get('code'), verifier, platform: 'ios', device: 'Film' })).data.token!;
    url = to.href;
  }
  throw new Error(`no sign-in for ${role}`);
}
const keys: Record<string, string> = {};
for (const role of ['admin', 'sales', 'operations', 'finance']) keys[role] = await staff(role);
const act = (role: string, name: string, p: object) => api('/staff/do', { name, p }, keys[role]);
for (const [role, name] of [['admin', 'Harper Quinn'], ['sales', 'Jules Carter'], ['operations', 'Rowan Blake'], ['finance', 'Emery Stone']]) sql(`update app.staff set name = ${q(name!)} where email = '${role}@example.test'`);

// ---- runs, and businesses that asked for a slot
sql(`insert into app.run (area_id, run_date, capacity) select a.id, (date_trunc('month', app.today()) + (m || ' months')::interval + interval '21 days')::date, 12 from app.area a, generate_series(1, 4) m on conflict do nothing`);
const area = (slug: string) => sql(`select id from app.area where slug = '${slug}'`);
const run = (slug: string, n = 0) => sql(`select id from app.run where area_id = '${area(slug)}' and status = 'planned' and run_date > app.today() + 20 order by run_date offset ${n} limit 1`);
const trade = (name: string) => sql(`select id from app.industry where name ilike '${name}%' limit 1`) || 'other';
const ME = 'morgan@maplebrook.example.test';
const ASKED: Array<[string, string, string, string, string]> = [['Morgan Ellis', ME, 'Maplebrook Dental', 'oakville', 'Dent'], ['Priya Nair', 'priya@greenlane.example.test', 'Greenlane Landscaping', 'oakville', 'Landsc'], ['Sam Okafor', 'sam@northstar.example.test', 'Northstar Roofing', 'mississauga', 'Roof'],
  ['Lee Tran', 'lee@harbourpizza.example.test', 'Harbour Pizza', 'oakville', 'Rest'], ['Dana Reid', 'dana@brightside.example.test', 'Brightside Cleaners', 'brampton', 'Clean'], ['Kit Larsen', 'kit@lakeviewgym.example.test', 'Lakeview Gym', 'burlington', 'Fit']];
for (const [i, [name, email, business, slug, ind]] of ASKED.entries()) await api('/forms/lead', { kind: 'slot_request', name, email, business_name: business, area: slug, phone: `+1 905 555 01${10 + i}`, industry: trade(ind), run_id: run(slug), quantity: 5000 });
await api('/forms/lead', { kind: 'contact', name: 'Jordan Blake', business_name: 'Cedar Physio', email: 'jordan@cedar.example.test', phone: '+1 905 555 0121', service: 'Printing Only', message: 'We open a second clinic in spring and want 5,000 door hangers near it. Can you print and deliver?' });
await api('/forms/lead', { kind: 'contact', name: 'Riley Chen', business_name: 'Sunrise Tutoring', email: 'riley@sunrise.example.test', phone: '', service: 'Not Sure - Need Advice', message: 'What works best for a tutoring centre before exams?' });
sql(`update app.slot_booking set config = '{"tab":"Bundle Both"}' where true`);
const slot = (email: string) => { const [id, token, number] = sql(`select b.id, b.public_token, b.number from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = ${q(email)} order by b.number limit 1`).split('|'); return { id: id!, token: token!, number: number! }; };
const mine = slot(ME);
await act('sales', 'booking_copy', { id: mine.id, area_id: area('mississauga'), run_id: run('mississauga'), slot_type: sql(`select id from app.slot_type where active order by sort limit 1`) });
const second = (() => { const [id, token] = sql(`select b.id, b.public_token from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${ME}' and b.id <> '${mine.id}'`).split('|'); return { id: id!, token: token! }; })();
// a person with a phone number is called before the first quote (0197)
for (const id of sql(`select id from app.lead where kind = 'slot_request' and status = 'new'`).split('\n')) { await act('sales', 'lead_take', { id }); await act('sales', 'lead_outcome', { id, result: 'reached', again: null, lost_why: null }); }
for (const [b, amount] of [[mine, '425'], [second, '425'], [slot('priya@greenlane.example.test'), '780'], [slot('sam@northstar.example.test'), '610'], [slot('lee@harbourpizza.example.test'), '425']] as const) await act('sales', 'booking_quote', { id: b.id, amount, note: 'Includes printing of 5,000 door hangers.' });
for (const b of [mine, second, slot('priya@greenlane.example.test')]) { const left = Number((await api(`/my-request/${b.token}`)).data.balance_cents); await act('finance', 'payment_manual', { id: b.id, amount: (left / 100).toFixed(2), method: 'etransfer', note: 'Received by e-Transfer' }); }

// ---- the advertiser's account, artwork and proof
await api('/auth/sign-up', { name: 'Morgan Ellis', email: ME, password: randomBytes(12).toString('base64url') });
const mail = new URL(/href="([^"]*\/auth\/confirm[^"]*)"/.exec(sql(`select html from app.notification_outbox where to_address = '${ME}' and code = 'account_confirm_email' order by created_at desc limit 1`))![1]!.replace(/&amp;/g, '&'));
const member = (await api('/auth/confirm', { t: mail.searchParams.get('t'), k: mail.searchParams.get('k'), platform: 'ios', device: 'Film' })).data.token!;
const hanger = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1275" height="3300"><rect width="1275" height="3300" fill="#0f766e"/><circle cx="637" cy="420" r="250" fill="#fff"/>
  <g font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="#fff"><text x="637" y="1060" font-size="150">Maplebrook</text><text x="637" y="1230" font-size="150">Dental</text><text x="637" y="1620" font-size="88">New patients</text><text x="637" y="1900" font-size="250">20% off</text><text x="637" y="2030" font-size="62">your first visit this spring</text><text x="637" y="3080" font-size="70">905 555 0110</text></g>
  <rect x="337" y="2240" width="600" height="600" rx="40" fill="#fff"/><path d="M437 2540l140 140 260-280" stroke="#0f766e" stroke-width="60" fill="none"/></svg>`)).png().toBuffer();
for (const b of [mine, second]) { const f = new FormData(); f.set('booking', b.id); f.set('booking_id', b.id); f.set('file', new Blob([new Uint8Array(hanger)], { type: 'image/png' }), 'maplebrook-hanger.png'); await api('/artwork', f, member); await act('sales', 'proof_send', { id: b.id, note: 'Please check the phone number.' }); }
await api(`/my-request/${second.token}/proof`, { approve: true, note: '' });
await act('operations', 'booking_move', { id: second.id, to: 'printed' }); await act('operations', 'booking_move', { id: second.id, to: 'delivered' });
sql(`insert into app.landing_page (booking_id, slug, status, business, headline, offer, points, offer_code, phone, address) values ('${second.id}', 'maplebrook-dental', 'live', 'Maplebrook Dental', 'New patients, 20 percent off', 'A first visit with x-rays and a clean, 20 percent off until spring.', '["Open six days","Evening visits","Free parking"]', 'SMILE20', '905 555 0110', '12 Birch Lane, Mississauga');
  insert into app.result_day (booking_id, day, kind, device, hits, visitors) select '${second.id}', app.today() - g, 'scan', 'phone', (g * 7) % 9 + 1, (g * 5) % 6 + 1 from generate_series(0, 20) g`);

// ---- a distributor with a route to walk, one that waits for Operations, and pay
await act('admin', 'distributor_save', { name: 'Taylor Brooks', email: 'taylor@example.test', phone: '+1 905 555 0160', status: 'active', rate: '85', payout_method: 'etransfer', payout_email: 'taylor@example.test', note: '' });
await act('admin', 'distributor_save', { name: 'Jamie Osei', email: 'jamie@example.test', phone: '', status: 'active', rate: '90', payout_method: 'cheque', payout_email: '', note: 'Has a car' });
const taylor = sql(`select id from app.distributor where name = 'Taylor Brooks'`), route = randomBytes(32).toString('hex');
sql(`insert into app.distributor_key (key_hash, distributor_id, expires_at) values ('${sha(route)}', '${taylor}', now() + interval '90 days')`);
const day = (ago: number, status: string) => sql(`insert into app.run (area_id, run_date, capacity, status) values ('${area('mississauga')}', app.today() - ${ago}, 12, '${status}') returning id`);
const walked = day(0, 'out'), past = day(14, 'done');
sql(`update app.slot_booking set run_id = '${past}' where id = '${second.id}'`);
for (const [i, name] of ['Copperline Plumbing', 'Bluebird Daycare', 'Clearwater Pools', 'Elmwood Realty', 'Ironbridge Fitness'].entries()) sql(`with a as (insert into app.advertiser (business_name, contact_name, email) values ('${name}', 'Front desk', 'desk${i}@example.test') returning id) insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents, paid_at, created_at) select a.id, '${area('mississauga')}', '${walked}', (select id from app.slot_type where active order by sort limit 1), 'printed', 5000, 42500, 5525, now() - interval '20 days', now() - interval '25 days' from a`);
for (const [name, hood, status, doors] of [['Lakeshore loop', 'L5G', 'offered', 300], ['North side', 'L5B', 'started', 900], ['Hurontario blocks', 'L5A', 'approved', 800]] as const) sql(`insert into app.route (run_id, name, hood, instructions, streets, doors_planned, due_from, due_to, distributor_id, status, started_at, finished_at, doors_done) values ('${walked}', '${name}', '${hood}', 'Skip the three condo towers on the corner.', E'Elm Street\\nOak Avenue\\nBirch Lane', ${doors}, app.today(), app.today() + 3, '${taylor}', '${status}', ${status === 'offered' ? 'null, null, null' : `now() - interval '3 hours', ${status === 'approved' ? `now() - interval '1 hour', ${doors}` : 'null, null'}`})`);
sql(`insert into app.route (run_id, name, hood, instructions, streets, doors_planned, due_from, due_to) values ('${walked}', 'Clarkson west', 'L5J', 'Park at the school.', E'Maple Road\\nPine Street', 600, app.today(), app.today() + 5)`);

const door = (wall: string, paint: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="${wall}"/><rect y="1040" width="900" height="160" fill="#8d8d86"/><rect x="250" y="130" width="400" height="910" fill="${paint}" stroke="#f4efe6" stroke-width="26"/><rect x="310" y="200" width="280" height="240" fill="#a9c6d4"/><circle cx="592" cy="640" r="20" fill="#d9b44a"/><g transform="translate(540 625)"><rect width="104" height="270" rx="8" fill="#0f766e"/><circle cx="52" cy="40" r="22" fill="${paint}"/><rect x="18" y="90" width="68" height="16" fill="#fff"/><rect x="18" y="120" width="68" height="16" fill="#fff"/><rect x="27" y="170" width="50" height="50" fill="#fff"/></g></svg>`)).jpeg().toBuffer();
// five doors of other colours than those below: the site refuses a photo that it has already
for (const [i, [wall, paint]] of [['#d8cdbb', '#1d6b8f'], ['#a65f48', '#f0e9dc'], ['#c9d0d3', '#a33b2b'], ['#e4dccb', '#3f6f4a'], ['#9a8f84', '#d9a441']].entries()) fs.writeFileSync(`${out}/photo${i}.jpg`, await door(wall!, paint!));
const north = sql(`select id from app.route where name = 'North side'`), COLOURS = ['#7a2e2e', '#2e4f7a', '#33573c', '#3b3b46', '#8a5a2b', '#274c5e', '#5b3a6b', '#1f5f5b', '#6b6b2f'];
for (const [i, paint] of COLOURS.entries()) {
  const f = new FormData(); f.set('file', new Blob([new Uint8Array(await door(i % 2 ? '#b9a48c' : '#c8c2b4', paint))], { type: 'image/jpeg' }), 'door.jpg');
  for (const [k, v] of Object.entries({ taken_at: new Date().toISOString(), lat: (43.5931 + i * 0.0006).toFixed(6), lng: (-79.6412 + i * 0.0008).toFixed(6), accuracy: '8' })) f.set(k, v);
  sql('delete from app.rate_limit_hits');
  const r = await fetch(`${S.BASE}/api/m/v1/partner/routes/photo?route=${north}&id=${crypto.randomUUID()}`, { method: 'POST', headers: { 'x-adrunners-build': '1', 'x-partner-link': route }, body: f });
  if (!r.ok) throw new Error(`route photo: ${r.status} ${await r.text()}`);
}
await api('/partner/routes/do', { token: route, what: 'finish', id: north, doors: '900', rules: true, note: '' });

// ---- a change that waits for an Admin, and the books up to date
await api(`/my-request/${slot('priya@greenlane.example.test').token}/change`, { kind: 'move_run', run_id: run('oakville', 1), note: 'Our spring crew starts a month later than planned.' });
await fetch(`${S.BASE}/api/tick`, { method: 'POST', headers: { 'x-tick-secret': S.TICK } });

// ---- To dos, and a chat with somebody who waits for an answer
type Chat = { ok: boolean; token: string };
const chat = async (body: object) => (await (await fetch(`${S.BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: S.BASE }, body: JSON.stringify(body) })).json()) as Chat;
const talk = (await chat({ action: 'open', page: '/pricing', name: 'Noa Peretz', email: 'noa@riverbooks.example.test' })).token;
await chat({ action: 'send', token: talk, text: 'We sell books in Port Credit. Can you print on recycled paper?' }); await chat({ action: 'person', token: talk });
for (const [title, days] of [['Call Greenlane about the spring run', 0], ['Order door hanger stock', 2]] as const) await act('sales', 'todo_add', { title, due: sql(`select app.today() + ${days}`) });
sql(`insert into app.staff_release_seen (staff_id, release) select id, 'x' from app.staff on conflict do nothing`);

const people = {
  visitor: { portal: 'site', keys: {} }, advertiser: { portal: 'advertiser', keys: { 'adrunners.token': member } }, distributor: { portal: 'distributor', keys: { 'adrunners.distributor': route } },
  ...Object.fromEntries(['sales', 'operations', 'finance', 'admin'].map((r) => [r, { portal: `staff-${r === 'operations' ? 'ops' : r}`, keys: { 'adrunners.staff.token': keys[r]! } }]))
};
const ids = { proof: mine.token, delivered: second.token, lead: sql(`select id from app.lead where email = 'jordan@cedar.example.test' limit 1`), route: north, open: sql(`select id from app.route where name = 'Clarkson west'`), run: walked, quoted: slot('sam@northstar.example.test').id, asked: slot('dana@brightside.example.test').id, distributor: taylor };
fs.writeFileSync(`${out}/plan.json`, JSON.stringify({ people, ids }));
const files = fs.readdirSync(tmp).find((f) => f.startsWith('adrunners-files-'))!;
fs.cpSync(`${tmp}/${files}`, `${out}/files`, { recursive: true });
fs.writeFileSync(`${out}/site.sql`, execFileSync('pg_dump', ['--inserts', '--rows-per-insert=200', S.DB_ADMIN], { maxBuffer: 1 << 30, encoding: 'utf8' }).replace(/^\\(un)?restrict .*$/gm, ''));
console.log(JSON.stringify(ids));
if (process.argv.includes('--stay')) { console.log(`${S.BASE} is up, ${S.DB_ADMIN}`); process.once('SIGTERM', () => { void S.stop().then(() => process.exit()); }); } else { await S.stop(); process.exit(); }
