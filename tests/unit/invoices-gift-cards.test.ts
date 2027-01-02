// 0196 (almash REQ-150): the words, the forms and the steps of an invoice and a gift card. The money rules are in db/tests.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readGift, readGiftCode } from '@/features/mobile/account-input';
import { giftLine } from '@/features/pay/gift-words';
import { footerGroups } from '@/features/site/home-copy';
import { invoicePdf } from '@/server/pdf';

const rpc = vi.fn();
class Refusal extends Error {}
vi.mock('@/server/db', () => ({ rpc, Refusal }));
const { giftLeft, spendGift } = await import('@/server/pay-core');
const { giftAmounts, giftBy, invoiceBy } = await import('@/server/invoice');
const LINK = 'L'.repeat(43), TOKEN = 'a'.repeat(64);
beforeEach(() => { rpc.mockReset(); });

describe('buying a card', () => {
  it('reads the form: typed amounts, lower case addresses, and a cap on each word', () => {
    const g = readGift({ amount: '$1,250.50', buyer_name: ' Bea Buyer ', buyer_email: 'Bea@Example.test', to_name: 'x'.repeat(400), message: 'm'.repeat(900), send_on: '2027-02-01', extra: 'dropped' });
    expect(g.trap).toBe(false);
    expect(g.p).toMatchObject({ amount: '1250.50', buyer_name: 'Bea Buyer', buyer_email: 'bea@example.test', send_on: '2027-02-01' });
    expect(g.p.to_name).toHaveLength(120); expect(g.p.message!.length).toBeLessThanOrEqual(600); expect(g.p).not.toHaveProperty('extra');
    expect(readGift({ amount: 50 }).p.amount).toBe('');
    expect(readGift({ website: 'bot' }).trap).toBe(true);
    expect(readGiftCode({ code: { $ne: '' } })).toBe('');
  });
  it('offers amounts inside the limits only', () => {
    const at = (min: number, max: number) => giftAmounts({ settings: { gift_min_cents: min, gift_max_cents: max } } as never).amounts;
    expect(at(2500, 100000)).toEqual([50, 100, 250]); expect(at(20000, 60000)).toEqual([250, 500]); expect(at(1, 2)).toEqual([]);
  });
  it('nothing names gift cards while they are off', () => {
    const links = (on: boolean) => footerGroups(on).flatMap((g) => g.links.map((l) => l.href));
    expect(links(false)).not.toContain('/gift-cards'); expect(links(true).filter((h) => h === '/gift-cards')).toHaveLength(1);
  });
});

describe('using a card', () => {
  it('a refusal keeps its own words and opens no link', async () => {
    rpc.mockRejectedValue(new Refusal('That gift card code is not right.'));
    const r = await spendGift(LINK, 'XXXX');
    expect(r.ok).toBe(false); expect(r.go).toBeUndefined();
    expect((await giftLeft('XXXX')).ok).toBe(false);
  });
  it('covered in full goes to the request, a part goes to a new link with the rest', async () => {
    rpc.mockImplementation(async (n: string) => (n === 'gift_use' ? { nothing_due: true, token: TOKEN, used_cents: 45200, card_left_cents: 4800 } : null));
    expect(await spendGift(LINK, 'CODE')).toMatchObject({ ok: true, go: `/my-request/${TOKEN}?gift=45200`, card_left_cents: 4800 });
    const sent = rpc.mock.calls.find((c) => c[0] === 'gift_use')![1].p;
    expect(sent.token_sha256).toMatch(/^[0-9a-f]{64}$/); expect(sent.next_sha256).not.toBe(sent.token_sha256); // the link itself never reaches the database
  });
  it('says what is left, a hold and an empty card', async () => {
    const at = async (balance_cents: number, held = false) => { rpc.mockResolvedValueOnce({ balance_cents, held }); return (await giftLeft('CODE')).message; };
    expect(await at(1050)).toBe('This card has $10.50 left.'); expect(await at(1050, true)).toContain('on hold'); expect(await at(0)).toBe('This card is used up.');
  });
  it('one line says how the card stands', () => {
    const g = { status: 'active', held: false, balance_cents: 100, to_name: null, send_on: null };
    expect(giftLine(g)).toBe('Ready to use.'); expect(giftLine({ ...g, status: 'waiting' })).toContain('paid in full'); expect(giftLine({ ...g, balance_cents: 0 })).toContain('used up');
    expect(giftLine({ ...g, to_name: 'Rae', send_on: '2999-01-05' })).toContain('goes to Rae on'); expect(giftLine({ ...g, to_name: 'Rae', send_on: '2020-01-05' })).toContain('sent to Rae');
  });
});

describe('the private pages', () => {
  it('a short or odd token asks the database nothing', async () => {
    for (const t of ['', 'abc', `${TOKEN}'`, TOKEN.toUpperCase()]) { expect(await invoiceBy(t)).toBeNull(); expect(await giftBy(t)).toBeNull(); }
    expect(rpc).not.toHaveBeenCalled();
  });
  it('the invoice is a PDF in each of its states', async () => {
    const i = { number: 'INV-1001', status: 'open', late: false, bill_to: 'Sample Partner Inc.', contact_name: null, email: 'pat@example.test', address: null, note: 'Thank you', due_on: '2027-02-01', sent_at: '2027-01-02T15:00:00Z', paid_at: null, voided_at: null, void_reason: null, reminded_at: null, token: TOKEN, tax_rate_bp: 1300, subtotal_cents: 10000, tax_cents: 1300, total_cents: 11300, paid_cents: 1300, owed_cents: 10000, lines: [{ label: 'Design work', quantity: 2.5, unit_cents: 4000, cents: 10000 }], etransfer: null, hst_number: null } as never;
    for (const status of ['open', 'paid', 'void']) expect(Buffer.from(await invoicePdf({ ...(i as object), status } as never, { name: 'AdRunners', origin: 'https://example.test', support_email: '' })).subarray(0, 4).toString()).toBe('%PDF');
  });
});
