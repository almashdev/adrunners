import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildEmail, CATALOGUE, URGENT_TEXT, type EmailCode } from '@/emails/catalogue';
import { owedList, quoteStop, type Owed } from '@/features/pay/owed-rows';
import { bookingNext, type BookingFacts } from '@/features/staff/booking-next';
import { noticeVars } from '@/server/notices';
import { receiptPdf } from '@/server/pdf';

// What the advertiser still owes (REQ-112): the words of the list, why a quote cannot be paid, and the emails of a changed price.
const row: Owed = { key: 'AR-10001', token: 'a'.repeat(64), kind: 'balance', cents: 5650, due_on: '2027-01-05', overdue: false, area: 'Oakville', run_date: '2027-02-10', transfer: null, what: '2,000 more doors', checking: false };
const cards = { cardsOff: false, etransferEmail: '' };
const one = (r: Partial<Owed>, o = cards) => owedList([{ ...row, ...r }], o)[0]!;

describe('Still to pay', () => {
  it('names the slot, says why it is open, and leaves the amount to the database', () => {
    expect(one({})).toMatchObject({ key: 'AR-10001', title: 'Slot AR-10001, Oakville, run of February 10, 2027', note: 'What is left after a change: 2,000 more doors.', cents: 5650, dueOn: '2027-01-05', how: null });
    expect(one({ kind: 'quote' }).note).toContain('Paying it books the slot');
    expect(owedList(undefined, cards)).toEqual([]);
  });
  it('a payment on its way, one being checked, or a run that closed shows words and no button', () => {
    expect(one({ transfer: { status: 'waiting', amount_cents: 5650, at: '' } }).how).toContain('Please do not send it again');
    expect(one({ checking: true }).how).toContain('do not pay again');
  });
  it('with cards off the row says how to pay, also while there is no e-Transfer address', () => {
    expect(one({}, { cardsOff: true, etransferEmail: 'pay@example.test' }).note).toContain('Send $56.50 by Interac e-Transfer to pay@example.test with AR-10001 as the message');
    expect(one({}, { cardsOff: true, etransferEmail: '' }).note).toContain('Press Pay to see how to send it with AR-10001');
  });
  it('an e-Transfer that was not found says so and can be paid again', () => {
    const r = one({ transfer: { status: 'not_found', amount_cents: 5650, at: '' } });
    expect(r.how).toBeNull(); expect(r.note).toContain('did not find it');
  });
});

describe('a quote that cannot be paid', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  const q = { status: 'requested', quote_cents: 40000, paid_at: null, quote_open: false, quote_expires_at: '2026-12-20T12:00:00Z', quote_problem: null, paid_cents: 0, balance_cents: 45200, changes: [] as Array<{ status: string }> };
  it('expired, taken back and a closed run each say what happened, with one tap for a fresh quote', () => {
    expect(quoteStop(q, now)).toMatchObject({ ask: true, text: expect.stringContaining('passed its pay-by date') });
    expect(quoteStop({ ...q, quote_expires_at: '2026-12-30T12:00:00Z' }, now)?.text).toContain('We took this quote back');
    expect(quoteStop({ ...q, status: 'quoted', quote_open: true, quote_problem: 'This run is full. Pick another run date.' }, now)?.text).toContain('This run is full');
  });
  it('asked already: no second button; an open, a paid and a part-paid quote are not stopped', () => {
    expect(quoteStop({ ...q, changes: [{ status: 'waiting' }] }, now)).toMatchObject({ ask: false, text: expect.stringContaining('with our team') });
    expect(quoteStop({ ...q, status: 'quoted', quote_open: true }, now)).toBeNull();
    expect(quoteStop({ ...q, paid_at: '2026-12-20T12:00:00Z' }, now)).toBeNull();
    expect(quoteStop({ ...q, status: 'quoted', paid_cents: 10000, balance_cents: 35200 }, now)).toBeNull();
  });
  it('staff are sent to the quote form for it', () => {
    const b = { id: 'x', status: 'requested', created_at: '', run_id: 'r', run_date: null, artwork_status: 'missing', area: null, industry_id: null, quantity: null, estimate_cents: null, config: {}, next: [], history: [],
      money: { quote_cents: 1, quote_expires_at: null, paid_cents: 0, balance_cents: 1, proof_status: 'none', changes: [{ status: 'waiting', what: 'A fresh quote', kind: 'new_quote' }] } } as BookingFacts;
    expect(bookingNext(b)).toMatchObject({ title: 'Send a fresh quote', tab: 'money' });
  });
});

describe('the emails of a price that changed', () => {
  afterEach(() => { vi.useRealTimers(); });
  const site = { origin: 'https://adrunners.ca', supportEmail: 'hello@example.test' };
  const mail = (code: EmailCode, more: Record<string, string | undefined>) => buildEmail(code, { ...CATALOGUE[code].sample, ...more }, site);
  it('a new version of the quote gives both totals and the staff message', () => {
    const m = mail('advertiser_quote_ready', { old_total: '$400.00', note: 'More doors, as you asked' });
    expect(m.subject).toBe('Your quote for AR-10001 changed to $452.00');
    for (const w of ['$400.00', '$452.00', 'More doors, as you asked']) expect(m.text).toContain(w);
    expect(mail('advertiser_quote_ready', {}).subject).toBe('Your quote for AR-10001 is ready');
  });
  it('a dearer slot names what is left, a cheaper one what comes back', () => {
    const up = mail('advertiser_price_changed', {}), down = mail('advertiser_price_changed', { balance: undefined, credit: '$56.50' });
    for (const w of ['2,000 more doors', '$508.50', '$56.50', 'January 1, 2027']) expect(up.text).toContain(w);
    expect(up.subject).toContain('left to pay'); expect(down.subject).toContain('comes back to you'); expect(down.text).not.toContain('Pay by');
  });
  it('the receipt and the reminder of a booked slot never say that it is not booked', () => {
    const paid = mail('advertiser_payment_received', { balance: undefined, extra: 'yes', method: 'Card' });
    expect(paid.text).toContain('Your slot is paid'); expect(paid.text).not.toMatch(/book|Pay by/);
    expect(mail('advertiser_balance_overdue', { extra: 'yes' }).text).not.toContain('keep your place');
    expect(mail('advertiser_payment_failed', { extra: 'yes', balance: '$56.50' }).text).toContain('$56.50');
    expect(URGENT_TEXT.advertiser_balance_overdue!({ ...CATALOGUE.advertiser_balance_overdue.sample, extra: 'yes' })).not.toContain('keep your place');
  });
  it('no email asks for something by a day that is over', () => {
    vi.useFakeTimers({ now: new Date('2026-12-25T15:00:00Z') });
    const v = noticeVars({ code: 'advertiser_booking_confirmed', audience: 'advertiser', vars: { quote_expires_at: '2026-12-24T15:00:00Z', artwork_due: '2026-12-24', due_on: '2026-12-24', run_date: '2026-12-26' } }, 'https://adrunners.ca');
    expect(v).toMatchObject({ expires: undefined, artwork_due: undefined, due: undefined, run_date: 'December 26, 2026' });
    expect(noticeVars({ code: 'advertiser_price_changed', audience: 'advertiser', vars: { due_on: '2026-12-25' } }, 'https://adrunners.ca').due).toBe('December 25, 2026');
    for (const code of ['advertiser_quote_reminder', 'advertiser_artwork_reminder', 'advertiser_booking_confirmed'] as const) expect(mail(code, { expires: undefined, artwork_due: undefined }).text).not.toMatch(/ by (\.|to|so|the date)/);
  });
});

describe('The invoice', () => {
  const invoice = async (balance_cents: number | null) => {
    const bytes = await receiptPdf({ business: { name: 'AdRunners', origin: 'https://example.test', support_email: 'help@example.test', hst_number: null }, number: 'AR-10001', issued: '2026-12-25T12:00:00Z', status: 'due', to: { business: null, name: 'Olive Owed', email: null },
      area: 'Oakville', run_date: '2027-02-10', slot_type: 'Door hanger', quantity: 1000, base_cents: 40000, bundle_cents: 0, late_cents: 0, promo_cents: 0, reward_cents: 0, quote_cents: 40000, tax_cents: 5200, total_cents: 45200, paid_cents: 10000, balance_cents,
      payments: [{ at: '2026-12-20T12:00:00Z', method: 'cheque', cents: 10000 }], refunded_cents: 0 });
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const page = await (await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise).getPage(1);
    return (await page.getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
  };
  it('names the balance when it is owed, and none when the rest may have come another way', async () => {
    expect(await invoice(35200)).toMatch(/Balance due.*\$352\.00/);
    const text = await invoice(null);
    expect(text).toContain('$100.00'); expect(text).not.toContain('Balance');
  });
});
