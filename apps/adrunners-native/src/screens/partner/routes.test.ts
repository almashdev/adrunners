import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as site from '../../../../../src/features/routes/model.ts';
import { createPartnerApi } from './api.ts';
import { photoTime as siteTime } from '../../../../../src/features/routes/photo-facts.ts';
import { createQueue, KEEP_MS, PICK_MOST, photosNeeded, photoTime, pickedWords, routeOfPhoto, sentOf, type Sent, type Waiting } from './route-queue.ts';

const A = 'route-a', B = 'route-b', T64 = 'c'.repeat(64);
const pic = (id: string, at: number, route = A): Waiting => ({ id, route, at, kind: 'photo', uri: `file:///${id}.jpg`, fields: { taken_at: 'x' } });
function disk(start: string | null = null) { const d = { text: start, gone: [] as string[], read: async () => d.text, write: async (s: string) => { d.text = s; }, remove: async (u: string) => { d.gone.push(u); } }; return d; }

test('photos go in order, one route page at a time, and the file goes once sent', async () => {
  const d = disk(), q = createQueue(d, () => 100), sent: string[] = [];
  await q.add(pic('2', 20)); await q.add(pic('1', 10)); await q.add(pic('x', 5, B));
  assert.equal(await q.flush([A], async (w) => { sent.push(w.id); return { done: true }; }, () => {}), 'sent');
  assert.deepEqual(sent, ['1', '2']); assert.deepEqual(d.gone, ['file:///1.jpg', 'file:///2.jpg']);
  assert.deepEqual((JSON.parse(d.text!) as Waiting[]).map((w) => w.id), ['x']);
});
test('no signal keeps everything through a restart; a refusal stays on the item and does not block the rest', async () => {
  const d = disk(), q = createQueue(d, () => 100);
  await q.add(pic('1', 10)); await q.add(pic('2', 20));
  assert.equal(await q.flush([A], async () => ({ later: true }), () => {}), 'later');
  const again = createQueue(d, () => 100), tries: string[] = [];
  assert.equal((await again.waiting([A])).length, 2);
  await again.flush([A], async (w): Promise<Sent> => { tries.push(w.id); return w.id === '1' ? { refused: 'Not a photo.' } : { done: true }; }, () => {});
  assert.deepEqual(tries, ['1', '2']);
  assert.deepEqual((await again.waiting([A])).map((w) => [w.id, w.error]), [['1', 'Not a photo.']]);
  assert.equal(await again.flush([A], async () => { throw new Error('not tried again'); }, () => {}), 'sent');
});
test('a photo taken while others send goes in the same pass, and two passes never run at once', async () => {
  const q = createQueue(disk(), () => 100), sent: string[] = [];
  await q.add(pic('1', 10));
  const run = q.flush([A], async (w) => { sent.push(w.id); if (w.id === '1') await q.add(pic('2', 20)); return { done: true }; }, () => {});
  assert.equal(await q.flush([A], async () => ({ done: true }), () => {}), 'busy');
  await run;
  assert.deepEqual(sent, ['1', '2']);
});
test('a week old photo is let go, and a broken list starts empty', async () => {
  const d = disk(JSON.stringify([pic('old', 0), pic('new', KEEP_MS), { id: 1 }, null])), q = createQueue(d, () => KEEP_MS + 5);
  assert.deepEqual((await q.waiting([A])).map((w) => w.id), ['new']); assert.deepEqual(d.gone, ['file:///old.jpg']);
  assert.deepEqual(await createQueue(disk('{broken')).waiting([A]), []);
});
test('what the server says decides: try later or tell the person', () => {
  assert.deepEqual(sentOf(200), { done: true });
  for (const s of [0, 429, 500, 503]) assert.deepEqual(sentOf(s), { later: true });
  assert.deepEqual(sentOf(400, 'Not a photo.'), { refused: 'Not a photo.' }); assert.deepEqual(sentOf(404), { refused: 'This did not send.' });
});
test('the photo rule is the site\'s', () => {
  for (const s of [{ photos_min: 5, photos_doors_each: 100, photos_max: 200 }, { photos_min: 0, photos_doors_each: 0, photos_max: 0 }]) for (const n of [0, 1, 499, 500, 501, 99999]) assert.equal(photosNeeded(n, s), site.photosNeeded(n, s));
});
test('the link goes in the body or a header, never in an address or on the disk', async () => {
  const seen: Array<{ url: string; body?: string }> = [];
  const f = async (url: string, i: { body?: string }) => { seen.push({ url, body: i.body }); return { status: 200, json: async () => ({ ok: true, data: {} }) }; };
  const api = createPartnerApi('https://example.test/api/m/v1', 1, 'x-test-build', async () => null, f);
  await api.routes(T64); await api.routeStep(T64, { what: 'accept', id: A, token: 'other' }); await api.routePush(T64, 'p'.repeat(30), 'ios', 'Phone');
  assert.deepEqual(seen.map((s) => s.url.split('/v1')[1]), ['/partner/routes', '/partner/routes/do', '/partner/push']);
  for (const s of seen) { assert.ok(!s.url.includes(T64)); assert.equal((JSON.parse(s.body!) as { token: string }).token, T64); }
  const src = readFileSync(new URL('./route-native.ts', import.meta.url).pathname, 'utf8');
  assert.ok(!/\$\{token\}|encodeURIComponent\(token\)/.test(src), 'no address is built with the link');
});
test('the store build may use the camera and the place while open, never in the background', () => {
  const at = (p: string) => new URL(`../../../${p}`, import.meta.url).pathname;
  const blocked = (JSON.parse(readFileSync(at('app.json'), 'utf8')) as { expo: { android: { blockedPermissions: string[] } } }).expo.android.blockedPermissions;
  assert.ok(!blocked.includes('android.permission.CAMERA')); assert.ok(blocked.includes('android.permission.ACCESS_BACKGROUND_LOCATION'));
  const cfg = readFileSync(at('app.config.js'), 'utf8');
  assert.match(cfg, /locationAlwaysPermission: false/); assert.match(cfg, /isAndroidBackgroundLocationEnabled: false/);
});
test('photos picked from the gallery: the same time, route, limit and words as the site', () => {
  for (const [at, zone] of [['2027:01:02 14:03:11', '-05:00'], ['2027:01:02 14:03:11', undefined], ['yesterday', '-05:00'], ['2027:13:40 99:00:00', undefined], [undefined, undefined]] as const) assert.equal(photoTime(at, zone), siteTime(at, zone));
  assert.equal(PICK_MOST, site.PICK_MOST);
  const routes = [{ id: A, status: 'started', started_at: '2027-01-02T15:00:00Z' }, { id: B, status: 'started', started_at: '2027-01-01T15:00:00Z' }, { id: 'c', status: 'accepted', started_at: null }];
  for (const at of [undefined, 'x', '2027-01-02T16:00:00Z', '2027-01-02T14:30:00Z', '2027-01-01T16:00:00Z', '2026-12-01T00:00:00Z']) for (const on of [A, B]) assert.equal(routeOfPhoto(at, on, routes), site.routeOfPhoto(at, on, routes));
  for (const n of [{ here: 2, other: 0, early: 0, bad: 0, over: 0 }, { here: 1, other: 1, early: 2, bad: 1, over: 4 }, { here: 0, other: 0, early: 0, bad: 0, over: 0 }]) assert.equal(pickedWords(n), site.pickedWords(n));
});
