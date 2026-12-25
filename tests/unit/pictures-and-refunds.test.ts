import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanPicture } from '@/server/picture';
import { refundSent } from '@/integrations/payments';
import { noAnswer } from '@/server/staff-act';

describe('a picture is drawn again before it is kept', () => {
  const photo = () => sharp({ create: { width: 60, height: 30, channels: 3, background: '#2255aa' } });
  it('drops the place and camera data, turns it upright and keeps it small', async () => {
    const raw = await photo().withExif({ IFD0: { Make: 'Test camera' }, IFD3: { GPSLatitudeRef: 'N' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect((await sharp(raw).metadata()).exif).toBeDefined();
    const out = await cleanPicture(new Uint8Array(raw), 40), m = await sharp(out!.bytes).metadata();
    expect([out!.ext, m.exif, m.width, m.height]).toEqual(['jpg', undefined, 20, 40]);
  });
  it('keeps a see-through logo a PNG', async () => {
    const png = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.3 } } }).png().toBuffer();
    expect((await cleanPicture(new Uint8Array(png), 40))?.ext).toBe('png');
  });
  it('refuses what is not a picture', async () => { expect(await cleanPicture(new TextEncoder().encode('<svg onload="x">'), 40)).toBeNull(); });
});

describe('a refund the provider did not answer is unsure, a refused one is refused', () => {
  it('tells them apart', () => {
    for (const e of [{ status: 500 }, { status: 503 }, { status: 408 }, { status: 409 }, { status: 429 }, new TypeError('fetch failed'), Object.assign(new Error('x'), { name: 'TimeoutError' })]) expect(noAnswer(e)).toBe(true);
    for (const e of [{ status: 400 }, { status: 422 }, new Error('declined'), null]) expect(noAnswer(e)).toBe(false);
  });
});

describe('a second try of a refund looks for the first one', () => {
  const g = globalThis as unknown as { __adrPayments?: unknown };
  const at = (refunds: (() => Promise<unknown>) | unknown[]) => { g.__adrPayments = { provider: 'airwallex', adapter: { api: { refunds: async () => (typeof refunds === 'function' ? refunds() : { items: refunds, has_more: false }) } } }; };
  afterEach(() => { delete g.__adrPayments; });
  it('found: its answer is recorded, nothing is sent again', async () => {
    at([{ id: 'rfd_1', amount: 50, status: 'SETTLED', metadata: { refund_ask_id: 'ask' } }]);
    expect(await refundSent('int_1', 'ask', 5000)).toMatchObject({ id: 'rfd_1', status: 'succeeded', amountCents: 5000 });
  });
  it('certainly not there, or not known', async () => {
    at([{ id: 'rfd_2', amount: 50, status: 'SETTLED', metadata: { refund_ask_id: 'other' } }]);
    expect(await refundSent('int_1', 'ask', 5000)).toBe('none');
    at([{ id: 'rfd_3', amount: 50, status: 'RECEIVED' }]);
    expect(await refundSent('int_1', 'ask', 5000)).toBe('unknown');
    at(async () => { throw new TypeError('fetch failed'); });
    expect(await refundSent('int_1', 'ask', 5000)).toBe('unknown');
  });
});
