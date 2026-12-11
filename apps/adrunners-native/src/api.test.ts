import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, longDate, money, viewUrl, withViewUrl } from './api.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: string };
const fake = (status: number, payload: unknown, seen: Seen[]) => async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, ...init }); return { status, json: async () => payload }; };

test('a signed-in call carries the bearer token and the build, never a cookie', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://adrunners.ca/api/m/v1', 3, async () => 'T'.repeat(43), fake(200, { ok: true, data: { quotes_open: 1 } }, seen));
  const r = await api.me();
  assert.deepEqual(r, { ok: true, data: { quotes_open: 1 } });
  assert.equal(seen[0]!.url, 'https://adrunners.ca/api/m/v1/me');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'T'.repeat(43)}`);
  assert.equal(seen[0]!.headers['x-adrunners-build'], '3');
  assert.equal(seen[0]!.headers.cookie, undefined);
});

test('a slot booking number is encoded in the path', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://adrunners.ca/api/m/v1', 1, async () => null, fake(200, { ok: true, data: {} }, seen));
  await api.booking('AR-10001/../me');
  assert.equal(seen[0]!.url, 'https://adrunners.ca/api/m/v1/bookings/AR-10001%2F..%2Fme');
  assert.equal(seen[0]!.headers.authorization, undefined);
});

test('sign-in posts the credentials as JSON', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://adrunners.ca/api/m/v1', 1, async () => null, fake(200, { ok: true, data: { token: 'x', expires_in_days: 90 } }, seen));
  await api.signIn('a@example.test', 'pw', 'ios', 'Phone');
  assert.equal(seen[0]!.method, 'POST');
  assert.deepEqual(JSON.parse(seen[0]!.body!), { email: 'a@example.test', password: 'pw', platform: 'ios', device: 'Phone' });
  assert.equal(seen[0]!.headers['content-type'], 'application/json');
});

test('a network failure and an unreadable answer are said in plain words', async () => {
  const down = createApi('https://adrunners.ca/api/m/v1', 1, async () => null, async () => { throw new Error('offline'); });
  const r = await down.me();
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.code, 'offline');
  const junk = createApi('https://adrunners.ca/api/m/v1', 1, async () => null, async () => ({ status: 502, json: async () => '<html>' }));
  const j = await junk.me();
  assert.equal(!j.ok && j.code, 'refused');
});

test('money and dates read as the site writes them', () => {
  assert.equal(money(45200), '$452.00');
  assert.equal(longDate('2026-12-15'), 'December 15, 2026');
  assert.equal(longDate(null), '');
});

test('an error answer keeps its view document, so the screen can draw the server 404 page', async () => {
  const doc = { title: '', blocks: [{ t: 'hero', title: 'That page was not found' }] };
  const api = createApi('https://adrunners.ca/api/m/v1', 1, async () => null, fake(404, { ok: false, code: 'not_found', error: 'That page was not found.', doc }, []));
  assert.deepEqual(await api.get('/v/nothing'), { ok: false, code: 'not_found', error: 'That page was not found.', doc });
});

test('the home page is asked for as /v, never /v/ (no redirect), and other pages are untouched', async () => {
  assert.equal(viewUrl('/v/'), '/v');
  assert.equal(viewUrl('/v/?in=1'), '/v?in=1');
  assert.equal(viewUrl('/v/pricing'), '/v/pricing');
  const seen: Seen[] = [];
  const api = withViewUrl(createApi('https://adrunners.ca/api/m/v1', 1, async () => null, fake(200, { ok: true, data: {} }, seen)));
  await api.get('/v/');
  assert.equal(seen[0]!.url, 'https://adrunners.ca/api/m/v1/v');
});
