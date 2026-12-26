import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { buildEmail, CATALOGUE } from '@/emails/catalogue';
import { deliveryRole } from '@/features/routes/role';
import { dueWords, groups, payCents, payLine, photosNeeded, readPlace, readStep, routeReady, shown, type MyRoute, type StaffRoute } from '@/features/routes/model';
import { scatter } from '@/features/routes/scatter';
import { readPartnerToken, readPush } from '@/features/mobile/partner-input';
import { routesView } from '@/features/mobile/partner-views';
import { mailVars } from '@/server/mail';
import { noticeVars } from '@/server/notices';
import { deliveryPdf } from '@/server/pdf';
import { redraw, small } from '@/server/routes';

vi.mock('server-only', () => ({}));
const T = 'a'.repeat(64), ID = '11111111-2222-4333-8444-555555555555';
const route = (o: Partial<MyRoute>): MyRoute => ({ id: ID, name: 'North side', hood: 'L5B', area: 'Mississauga', instructions: null, streets: null, map: null, doors_planned: 600, doors_done: null, due_from: '2026-12-24', due_to: '2026-12-26', status: 'offered', back_reason: null, started_at: null, finished_at: null, photos: [], problems: [], ...o });
const page = { name: 'Sam Test', today: '2026-12-24', rate_per_1000_cents: 7000, photos_min: 5, photos_doors_each: 100, photos_max: 200, photo_max_mb: 8 };

describe('route rules', () => {
  it('asks for the same photos as the database (db/tests/83_routes.sql)', () => {
    expect([90, 590, 99999, 0].map((n) => photosNeeded(n, page))).toEqual([5, 6, 200, 5]);
  });
  it('pays a drop to the cent', () => {
    expect(payCents(1234, 7250)).toBe(8947);
    expect(payLine(1000, 7000)).toBe('1,000 doors at $70.00 per 1,000 is $70.00.');
  });
  it('sorts the page: under way first, then today, coming, checked', () => {
    const g = groups({ today: page.today, routes: [route({ id: 'c', due_from: '2026-12-25' }), route({ id: 'f', status: 'finished' }), route({ id: 't' }), route({ id: 's', status: 'sent_back' })] });
    expect(g.map((x) => [x.key, x.routes[0]!.id])).toEqual([['now', 's'], ['today', 't'], ['coming', 'c'], ['check', 'f']]);
    expect(dueWords('2026-12-24', '2026-12-24')).toBe('Dec 24, 2026');
  });
  it('filters the staff list', () => {
    const r = (o: Partial<StaffRoute>) => ({ status: 'accepted', due_from: '2026-12-24', due_to: '2026-12-24', late: false, ...o }) as StaffRoute;
    expect(shown(r({}), 'today', page.today)).toBe(true);
    expect(shown(r({ status: 'finished' }), 'today', page.today)).toBe(false);
    expect(shown(r({ status: 'finished' }), 'review', page.today)).toBe(true);
    expect(shown(r({ late: true }), 'late', page.today)).toBe(true);
    expect(shown(r({ status: 'approved' }), 'open', page.today)).toBe(false);
  });
});

describe('before a route starts', () => {
  it('is Good to go on its day with the flyers here, and says what is missing otherwise', () => {
    const open = (o: Partial<MyRoute>) => routeReady(route(o), page.today).filter((l) => !l.done).map((l) => l.key);
    expect(open({ due_from: page.today, flyers: true })).toEqual([]);
    expect(open({ due_from: '2026-12-25', flyers: false })).toEqual(['day', 'flyers']);
    const v = routesView({ ...page, routes: [route({ status: 'accepted', due_from: page.today, flyers: false })] });
    expect(v.lines[ID]!.ready!.map((l) => l.done)).toEqual([true, false]);
  });
});

describe('what a phone may send', () => {
  it('keeps a real place and drops anything else', () => {
    expect(readPlace({ lat: 43.59, lng: '-79.64', accuracy: 12.4 })).toEqual({ lat: '43.590000', lng: '-79.640000', accuracy: '12' });
    for (const bad of [{ lat: 91, lng: 0 }, { lat: '1e1', lng: '2' }, { lat: NaN, lng: 1 }, { lat: "1'; drop", lng: '1' }, { lat: 1 }, {}]) expect(readPlace(bad)).toEqual({});
  });
  it('reads a step, and refuses a made-up one', () => {
    expect(readStep({ what: 'finish', id: ID, doors: 590, rules: true, note: 'x'.repeat(5000), status: 'approved' })).toEqual({ what: 'finish', id: ID, doors: '590', rules: 'true', note: 'x'.repeat(1000) });
    for (const bad of [null, {}, { what: 'confirm', id: ID }, { what: 'accept', id: '1' }, { what: 'photo_remove', id: ID }, { what: 'problem', id: ID, item: '../x' }]) expect(readStep(bad)).toBeNull();
  });
  it('reads the link out of a route address, and a phone registration', () => {
    expect(readPartnerToken({ token: `https://example.test/my-routes/${T}` })).toBe(T);
    expect(readPush({ push: 'x'.repeat(40), platform: 'android', device: 'Sam <b>' })).toEqual({ push: 'x'.repeat(40), platform: 'android', device: 'Sam b' });
    expect(readPush({ push: 'short' })).toBeNull();
  });
});

describe('photos', () => {
  it('leaves nothing of the original file in the picture: no place, no phone name, turned the right way up', async () => {
    const src = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#4477aa' } }).withExif({ IFD0: { Make: 'SecretPhone', Orientation: '6' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '43/1 35/1 3500/100', GPSLongitudeRef: 'W', GPSLongitude: '79/1 38/1 2800/100' } }).jpeg().toBuffer();
    expect(src.includes('SecretPhone')).toBe(true);
    const out = (await redraw(new Uint8Array(src)))!;
    const big = Buffer.from(out.big), m = await sharp(big).metadata();
    expect(big.includes('SecretPhone')).toBe(false);
    expect(big.includes('Exif')).toBe(false);
    expect([m.exif, m.xmp, m.iptc]).toEqual([undefined, undefined, undefined]);
    expect(Math.max(m.width!, m.height!)).toBe(1600);
    expect((await sharp(Buffer.from(out.tiny)).metadata()).width).toBe(320);
  });
  it('refuses bytes that are not a picture', async () => {
    expect(await redraw(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))).toBeNull();
    expect(await redraw(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>').slice(0, 10))).toBeNull();
  });
  it('names the small copy from the key', () => { expect(small('routes/2026/12/x.jpg')).toBe('routes/2026/12/x-s.jpg'); });
});

describe('delivery proof', () => {
  it('draws staff dots inside the square with north up', () => {
    const p = scatter([[43.6, -79.6], [43.61, -79.6], [43.6, -79.59]]);
    expect(p.flat().every((n) => n >= 0 && n <= 100)).toBe(true);
    expect(p[1]![1]).toBeLessThan(p[0]![1]);
    expect(p[2]![0]).toBeGreaterThan(p[0]![0]);
    expect(scatter([])).toEqual([]);
  });
  it('makes a PDF report with photos over more than one page', async () => {
    const jpg = new Uint8Array(await sharp({ create: { width: 300, height: 400, channels: 3, background: '#cccccc' } }).jpeg().toBuffer());
    const pdf = await deliveryPdf({ number: 'AR-10001', area: 'Mississauga', doors: 1200, other_doors: 200, first_on: '2026-12-20', last_on: '2026-12-22', photo_count: 14, hoods: [{ hood: 'L5B', doors: 1000, first_on: '2026-12-20', last_on: '2026-12-20' }], photos: [], points: [[5, 5], [50, 50], [95, 95]] },
      Array.from({ length: 7 }, () => ({ bytes: jpg, line: 'L5B, 2026-12-20' })), { origin: 'https://example.test', support_email: 'help@example.test' });
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-');
    const { PDFDocument } = await import('pdf-lib');
    expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(1);
  });
});

describe('emails', () => {
  const facts = { token: T, name: 'Sam Test', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: 600, due_from: '2026-12-24', due_to: '2026-12-26' };
  it('route emails open the routes page; the statement email still opens the statement', () => {
    const v = mailVars({ code: 'distributor_route_offered', vars: facts }, 'https://example.test');
    expect(v).toMatchObject({ url: `https://example.test/my-routes/${T}`, due: 'December 24, 2026 to December 26, 2026', doors: '600' });
    expect(mailVars({ code: 'distributor_statement_link', vars: facts }, 'https://example.test').url).toContain('/my-statement/');
    for (const code of ['distributor_route_offered', 'distributor_route_changed', 'distributor_route_tomorrow'] as const) expect(buildEmail(code, v, { origin: 'https://example.test', supportEmail: 'help@example.test' }).html).toContain('North side');
    expect(buildEmail('distributor_route_back', { ...v, reason: 'Too dark' }, { origin: 'https://example.test', supportEmail: 'help@example.test' }).html).toContain('Too dark');
  });
  it('the delivered email links to the delivery proof', () => {
    const v = noticeVars({ code: 'advertiser_run_done', audience: 'advertiser', vars: { token: T, number: 'AR-1', area: 'Oakville' } }, 'https://example.test');
    expect(v.proof_url).toBe(`https://example.test/my-request/${T}#delivery`);
    expect(buildEmail('advertiser_run_done', { ...v, url: 'https://example.test/request' }, { origin: 'https://example.test', supportEmail: 'help@example.test' }).html).toContain('#delivery');
    expect(CATALOGUE.advertiser_run_done.trigger).toContain('delivery proof');
  });
});

describe('the app and the site say the same', () => {
  it('the native view carries the page, its groups and its words', () => {
    const v = routesView({ ...page, routes: [route({})] });
    expect(v.groups).toEqual([{ key: 'today', title: 'Today', ids: [ID] }]);
    expect(v.lines[ID]!.sub).toBe('L5B, Mississauga. 600 doors. Dec 24, 2026 to Dec 26, 2026');
    expect(v.words.rules.length).toBeGreaterThan(2);
  });
  it('the delivery role is picked from the central feed', () => {
    expect(deliveryRole([{ title: 'Designer' }, { title: 'Door hanger distributor' }])?.title).toBe('Door hanger distributor');
    expect(deliveryRole([{ title: 'Designer' }])).toBeNull();
    expect(deliveryRole(null)).toBeNull();
  });
  it('photo files are served sandboxed: the page policy never replaces theirs', () => {
    const src = readFileSync('src/proxy.ts', 'utf8');
    const re = new RegExp(/const ROUTE_FILE = \/(.+)\/;/.exec(src)![1]!);
    for (const p of [`/my-routes/${T}/file/photo/${ID}`, `/my-request/${T}/delivery/${ID}`, `/api/route-file/map/${ID}`]) expect(re.test(p)).toBe(true);
    for (const p of [`/my-routes/${T}`, `/my-request/${T}`, '/deliver']) expect(re.test(p)).toBe(false);
  });
});
