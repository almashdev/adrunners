import { describe, expect, it } from 'vitest';
import { checkMeta } from '@almash/kit/seo';
import { buildEmail, CATALOGUE, NOTICE_TITLE, URGENT_TEXT, type EmailCode } from '@/emails/catalogue';
import { FAQ } from '@/lib/faq';
import { noticeUrl, noticeVars } from '@/server/notices';
import { metadata as bundles } from '@/app/(site)/bundles/page';

const site = { origin: 'https://adrunners.ca', supportEmail: 'sales@adrunners.ca' };
const R2B = ['advertiser_payment_received', 'advertiser_balance_overdue', 'advertiser_terms_signed', 'advertiser_change_request_received', 'advertiser_change_request_approved',
  'advertiser_change_request_declined', 'advertiser_extension_approved', 'advertiser_cancellation_confirmed', 'advertiser_game_code', 'advertiser_game_code_reminder', 'advertiser_promo_last_day',
  'account_deleted', 'staff_change_request_received', 'staff_cancellation_received', 'staff_digest_morning', 'staff_digest_weekly', 'staff_digest_eod_admin'];

describe('R2 part 2: notices, pages and words', () => {
  it('every moment of part 2 has its email, and every advertiser one shows in their pages', () => {
    for (const c of R2B) expect(Object.keys(CATALOGUE), c).toContain(c);
    for (const c of R2B.filter((x) => x.startsWith('advertiser_'))) expect(NOTICE_TITLE[c as EmailCode], c).toBeTruthy();
  });
  it('a balance owed is urgent (a text too); a code reminder is not', () => {
    expect(URGENT_TEXT.advertiser_balance_overdue).toBeTruthy();
    expect(URGENT_TEXT.advertiser_game_code_reminder).toBeUndefined();
    expect(URGENT_TEXT.advertiser_balance_overdue!(CATALOGUE.advertiser_balance_overdue.sample).length).toBeLessThan(320);
  });
  it('the digest lists each line as a row', () => {
    const m = buildEmail('staff_digest_morning', { name: 'Sol Sales', role: 'Sales', lines: 'Quotes waiting for payment|5\nRequests with no quote yet|2', url: 'https://adrunners.ca/staff' }, site);
    expect(m.subject).toContain('2 things waiting');
    expect(m.text).toContain('Quotes waiting for payment: 5');
  });
  it('a cancellation with nothing paid says nothing was charged', () => {
    expect(buildEmail('advertiser_cancellation_confirmed', { name: 'Sam', number: 'AR-1', refund: '$0.00', url: 'https://adrunners.ca/request' }, site).text).toContain('Nothing was charged');
  });
  it('notices carry the words the templates need and lead to the right page', () => {
    const v = noticeVars({ code: 'advertiser_payment_received', audience: 'advertiser', vars: { paid_cents: 20000, balance_cents: 25200, method: 'etransfer', token: 't', number: 'AR-1' } }, 'https://adrunners.ca');
    expect(v).toMatchObject({ paid: '$200.00', balance: '$252.00', method: 'e-Transfer', url: 'https://adrunners.ca/my-request/t' });
    const g = noticeVars({ code: 'advertiser_game_code', audience: 'advertiser', vars: { code: 'WIN-ABC123', prize: '10% off your first run', ends_at: '2026-12-01T05:00:00Z' } }, 'https://adrunners.ca');
    expect(g.ends).toBe('December 1, 2026');
    expect(noticeUrl('advertiser_game_code', g, 'https://adrunners.ca')).toBe('https://adrunners.ca/request?promo=WIN-ABC123');
    expect(noticeUrl('advertiser_terms_signed', g, 'https://adrunners.ca')).toBe('https://adrunners.ca/account#documents');
    expect(noticeUrl('advertiser_quote_ready', g, 'https://adrunners.ca')).toBeUndefined();
  });
  it('the bundles page has a search title and description of the right length', () => {
    expect(checkMeta({ title: String(bundles.title), description: String(bundles.description) })).toEqual([]);
  });
  it('FAQ answers are unique and plain', () => {
    expect(new Set(FAQ.map((f) => f.question)).size).toBe(FAQ.length);
    for (const f of FAQ) expect(f.answer).not.toMatch(/[\u2013\u2014]/);
  });
});
