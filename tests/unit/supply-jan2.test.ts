import { PDFDocument } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { daySections } from '@/features/staff/desk-view';
import { photoFacts, photoTime } from '@/features/routes/photo-facts';
import { forecastWords, myNext, pickedWords, routeOfPhoto } from '@/features/routes/model';

vi.mock('server-only', () => ({}));

/** A JPEG that holds only an EXIF block with the time, its zone and a place. */
function jpeg(): ArrayBuffer {
  const b = Buffer.alloc(400); let end = 0;
  const T = 12; b.writeUInt16BE(0xffd8, 0); b.writeUInt16BE(0xffe1, 2); b.writeUInt16BE(380, 4); b.write('Exif\0\0', 6, 'latin1');
  const w16 = (o: number, v: number) => b.writeUInt16BE(v, T + o), w32 = (o: number, v: number) => b.writeUInt32BE(v, T + o);
  const entry = (o: number, tag: number, type: number, n: number, v: number) => { w16(o, tag); w16(o + 2, type); w32(o + 4, n); w32(o + 8, v); end = o + 12; };
  w16(0, 0x4d4d); w16(2, 42); w32(4, 8);
  w16(8, 2); entry(10, 0x8769, 4, 1, 50); entry(22, 0x8825, 4, 1, 100); w32(end, 0);
  w16(50, 2); entry(52, 0x9003, 2, 20, 200); entry(64, 0x9011, 2, 7, 230); w32(end, 0);
  w16(100, 4); entry(102, 1, 2, 2, 0); b.write('N\0', T + 110, 'latin1'); entry(114, 2, 5, 3, 250); entry(126, 3, 2, 2, 0); b.write('W\0', T + 134, 'latin1'); entry(138, 4, 5, 3, 280); w32(end, 0);
  b.write('2027:01:02 14:03:11\0', T + 200, 'latin1'); b.write('-05:00\0', T + 230, 'latin1');
  for (const [o, d, m, s] of [[250, 43, 30, 0], [280, 79, 30, 0]] as const) [d, 1, m, 1, s, 1].forEach((v, i) => w32(o + i * 4, v));
  return b.buffer.slice(b.byteOffset, b.byteOffset + 400) as ArrayBuffer;
}

describe('photos from the gallery (0218)', () => {
  it('reads when and where a photo was taken, and nothing from a broken file', () => {
    const f = photoFacts(jpeg());
    expect(f.taken_at).toBe('2027-01-02T19:03:11.000Z');
    expect(Number(f.lat)).toBeCloseTo(43.5, 4); expect(Number(f.lng)).toBeCloseTo(-79.5, 4);
    expect(photoFacts(new ArrayBuffer(3))).toEqual({}); expect(photoFacts(jpeg().slice(0, 60))).toEqual({});
    expect(photoTime('2027:13:40 99:00:00')).toBeUndefined();
  });
  it('a photo goes to the route that had begun when it was taken', () => {
    const r = [{ id: 'a', status: 'started', started_at: '2027-01-02T15:00:00Z' }, { id: 'b', status: 'started', started_at: '2027-01-01T15:00:00Z' }];
    expect(routeOfPhoto('2027-01-02T16:00:00Z', 'b', r)).toBe('b'); expect(routeOfPhoto('2027-01-01T16:00:00Z', 'a', r)).toBe('b');
    expect(routeOfPhoto('2026-12-01T00:00:00Z', 'a', r)).toBeNull(); expect(routeOfPhoto(undefined, 'a', r)).toBe('a');
    expect(pickedWords({ here: 1, other: 0, early: 2, bad: 0, over: 0 })).toBe('1 photo added. 2 photos left out: taken before you started.');
  });
});
describe('the next step and what is coming (0221)', () => {
  const base = { today: '2027-01-02', photos_min: 5, photos_doors_each: 100, photos_max: 200, document_need: null, terms_to_sign: false, routes: [] };
  const route = (o: object) => ({ id: 'r', name: 'East side', status: 'accepted', doors_planned: 600, due_from: '2027-01-05', due_to: '2027-01-06', photos: [], ...o });
  const next = (o: object) => myNext({ ...base, ...o } as never);
  it('one step across routes, the most urgent first', () => {
    expect(next({})).toBeNull();
    expect(next({ routes: [route({})] })?.title).toBe('Next: East side');
    expect(next({ routes: [route({ status: 'offered' })], document_need: 'Insurance' })?.title).toBe('Answer the offer: East side');
    expect(next({ routes: [route({})], terms_to_sign: true })?.to).toBe('terms');
    expect(next({ routes: [route({ status: 'started' }), route({ id: 'x', name: 'West', status: 'sent_back', back_reason: 'Blurred.' })], terms_to_sign: true })).toMatchObject({ title: 'Put West right', why: 'Blurred.', route: 'x' });
  });
  it('the forecast says what is theirs and what is only offered', () => {
    expect(forecastWords({ rows: [], yours_cents: 0, offered_cents: 0 } as never)).toBeNull();
    expect(forecastWords({ rows: [{ ...route({ status: 'offered' }), doors: 600, cents: 4200 }], yours_cents: 0, offered_cents: 4200 } as never)).toMatchObject({ rows: [{ pay: '$42.00' }], totals: ['Offers you can still accept: $42.00.'] });
  });
});
it('a day shows only the parts that have something', () => {
  const i = { id: '1', url: '/staff/runs/1', title: 'A', line: '', who: null, status: 'out' };
  expect(daySections({ day: '2027-01-02', starts: [i], ends: [], going: [] } as never).map((s) => s.title)).toEqual(['Starts']);
});
it('the program terms become one PDF with room to sign on its last page (0222)', async () => {
  const { programTermsPdf } = await import('@/server/pdf');
  for (const n of [2, 60]) {
    const r = await programTermsPdf(Array.from({ length: n }, (_, i) => `## Part ${i + 1}\nDeliver to the doors on the map, and take clear photos as you go.`).join('\n'), 3);
    expect((await PDFDocument.load(r.bytes)).getPageCount()).toBe(r.pages); expect(r.pages > 1).toBe(n > 2);
    expect(r.fields.map((f) => f.kind)).toEqual(['signature', 'name', 'date']);
    for (const f of r.fields) { expect(f.page).toBe(r.pages); expect(f.y > 0 && f.y + f.h < 0.97 && f.x + f.w < 1).toBe(true); }
  }
});
