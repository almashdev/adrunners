import { describe, expect, it } from 'vitest';
import { buildEmail, CATALOGUE, NOTICE_TITLE, URGENT_TEXT, type EmailCode } from '@/emails/catalogue';
import { transferWords } from '@/features/pay/transfer-words';
import { statusText } from '@/features/request/RequestSteps';
import { mailDesks } from '@/lib/mail-desks';
import { noticeUrl, noticeVars } from '@/server/notices';

// e-Transfers that find their slot, and a payment put right (0184, REQ-150): what the advertiser reads.
const site = { origin: 'https://adrunners.ca', supportEmail: 'hello@example.test' };
const mail = (code: EmailCode, v: Record<string, string | undefined>) => buildEmail(code, { name: 'Sam Sample', number: 'AR-10001', url: 'https://adrunners.ca/my-request/x#pay', ...v }, site);
const facts = (code: EmailCode, vars: Record<string, unknown>) => { const v = noticeVars({ code, audience: 'advertiser', vars: { number: 'AR-10001', token: 'x', name: 'Sam', ...vars } }, 'https://adrunners.ca'); return { ...v, url: noticeUrl(code, v, 'https://adrunners.ca') ?? v.url }; };

describe('an e-Transfer that did not work', () => {
  it('says why and what is still to pay, by email and text, with the page to pay on', () => {
    const v = facts('advertiser_etransfer_not_found', { reason: 'The security answer was wrong.', balance_cents: 25200 });
    const m = buildEmail('advertiser_etransfer_not_found', v, site);
    expect(m.text).toContain('The security answer was wrong.'); expect(m.text).toContain('$252.00'); expect(v.url).toBe('https://adrunners.ca/my-request/x#pay');
    expect(URGENT_TEXT.advertiser_etransfer_not_found!(v)).toContain('$252.00 is still to pay');
  });
  it('the page repeats the reason; without one it says that we did not find it', () => {
    expect(transferWords({ status: 'not_found', amount_cents: 45200, at: '', told: 'The security answer was wrong' })?.message).toContain('did not work: The security answer was wrong. Send it again');
    expect(transferWords({ status: 'not_found', amount_cents: 45200, at: '', told: null })?.message).toContain('did not find it');
  });
});

describe('a payment put right', () => {
  const c = (v: Record<string, unknown>) => { const f = facts('advertiser_payment_corrected', v); return { ...buildEmail('advertiser_payment_corrected', f, site), url: f.url }; };
  it('taken back: what is open, and a pay button only where it can be paid', () => {
    const a = c({ kind: 'take_back', paid_cents: 45200, balance_cents: 45200, can_pay: 'yes' });
    expect(a.text).toContain('$452.00'); expect(a.text).toContain('Pay what is left'); expect(a.url).toMatch(/#pay$/);
    const b = c({ kind: 'take_back', paid_cents: 10000, closed: 'yes' });
    expect(b.text).toContain('is cancelled, so there is nothing to pay'); expect(b.text).not.toContain('Pay what is left'); expect(b.url).not.toMatch(/#pay$/);
  });
  it('another amount, and a move between two slots of one advertiser', () => {
    expect(c({ kind: 'amount', paid_cents: 45200, new_cents: 40000, balance_cents: 5200, can_pay: 'yes' }).text).toContain('The right amount is $400.00');
    const m = c({ kind: 'move', paid_cents: 20000, balance_cents: 45200, can_pay: 'yes', quoted: 'yes', to_number: 'AR-10002', to_balance_cents: 25200 });
    expect(m.subject).toBe('Your payment is now on AR-10002'); expect(m.text).toContain('Left to pay on AR-10002'); expect(m.text).toContain('$252.00');
  });
  it('has a title in the lists', () => { expect(NOTICE_TITLE.advertiser_payment_corrected).toBe('Payment corrected'); });
});

describe('nothing untrue about money', () => {
  it('"Nothing was charged" is not said to somebody whose payment was on it', () => {
    for (const code of ['advertiser_request_declined', 'advertiser_quote_withdrawn', 'advertiser_booking_cancelled_by_us', 'advertiser_cancellation_confirmed'] as const) {
      expect(mail(code, {}).text).toContain('Nothing was charged');
      const m = mail(code, { was_paid: 'yes' }); expect(m.text + m.html).not.toContain('Nothing was charged');
    }
  });
  it('a reminder does not thank for $0.00, and a receipt says how the money came in', () => {
    expect(mail('advertiser_balance_overdue', { paid: '$0.00', balance: '$452.00' }).text).not.toContain('$0.00');
    expect(buildEmail('advertiser_booking_confirmed', facts('advertiser_booking_confirmed', { paid_cents: 25200, method: 'etransfer' }), site).text).toContain('e-Transfer');
    expect(CATALOGUE.advertiser_payment_corrected.category).toBe('transactional');
  });
  it('no status says Paid while money is open', () => {
    expect(statusText({ status: 'booked' })).toBe('Paid and booked on the run.');
    expect(statusText({ status: 'booked', money: 'Waiting for payment' })).toBe('Booked on the run. The payment is still open.');
    expect(statusText({ status: 'printed', own_prints: true, money: 'Part paid' })).toBe('Packed for the run. A part is still to pay.');
    expect(statusText({ status: 'quoted', money: 'Waiting for payment' })).toBe('Quote ready. Pay to book.');
  });
});

it('the mail door also reads the address e-Transfers go to', () => {
  expect(mailDesks(' Pay@Example.test ')).toContain('pay@example.test'); expect(mailDesks('')).toHaveLength(4);
});
