import { describe, expect, it } from 'vitest';
import { buildEmail, CATALOGUE, GO_ALONE, type EmailCode } from '@/emails/catalogue';
import { BRAND, esc, renderEmail, safeUrl } from '@/emails/theme';
import { emailSite, writeTo } from '@/lib/site-types';
import { investorUpdates } from '@/content/investor-updates';
import { greetingWords } from '@almash/kit/greetings/model';
import { investorFeed } from '@almash/kit/investor';
import { joinDue } from '@almash/kit/email';
import { privateName } from '@almash/kit/seo';

const site = { origin: 'https://adrunners.ca', supportEmail: 'sales@adrunners.ca' };
const codes = Object.keys(CATALOGUE) as EmailCode[];

describe('emails: every template in the AdRunners theme', () => {
  it('has the R1 moments and their staff and advertiser copies', () => {
    for (const c of ['account_password_reset', 'account_sign_in_link', 'account_security_notice', 'advertiser_account_created', 'advertiser_continue_request', 'advertiser_request_received', 'staff_slot_request_new', 'staff_request_waiting']) expect(codes).toContain(c);
  });
  it.each(codes)('%s renders branded, complete and clean', (code) => {
    const m = buildEmail(code, CATALOGUE[code].sample, site);
    expect(m.subject.length).toBeGreaterThan(5);
    expect(m.subject.length).toBeLessThan(80);
    expect(m.html).toContain(BRAND.blue);
    expect(m.html).toContain('Ad<span');
    expect(m.html).toContain('adrunners.ca');
    expect(m.text).toContain('AdRunners');
    for (const other of ['CarmaCars', 'Almash', 'Zillions', 'CleanGuys', 'renter', 'vehicle', 'rental']) { expect(m.html, other).not.toContain(other); expect(m.text, other).not.toContain(other); }
    expect(m.html + m.text + m.subject).not.toMatch(/[\u2013\u2014]/);
    expect(privateName(m.html + m.text + m.subject)).toBeNull(); // no owner name in any email (REQ-007)
    expect(m.html + m.text + m.subject).not.toMatch(/undefined|\[object/);
    expect(m.html).not.toMatch(/Unsubscribe/);
  });
  it.each(codes)('%s has one main button at most, says why it was sent, and reads in dark mode', (code) => {
    const m = buildEmail(code, CATALOGUE[code].sample, { ...site, prefsUrl: 'https://adrunners.ca/notifications/x' });
    expect(m.html.split('font:700 16px/20px').length - 1).toBeLessThanOrEqual(1);
    expect(m.text).toMatch(/You get this /);
    expect(m.html).toContain('prefers-color-scheme:dark');
    if (CATALOGUE[code].category === 'staff') expect(m.html).toContain('/staff/notifications');
  });
  it('our mailing address stands at the foot for everyone outside the team, and the line is left out while it is empty (REQ-130)', () => {
    const at = '1 Sample Street, Toronto, ON';
    for (const c of codes) {
      const m = buildEmail(c, CATALOGUE[c].sample, { ...site, mailAddress: at });
      const staff = CATALOGUE[c].category === 'staff';
      expect(m.html.includes(`AdRunners, ${at}`), c).toBe(!staff); expect(m.text.includes(`AdRunners, ${at}`), c).toBe(!staff);
    }
    const data = (v: string) => emailSite({ settings: { site_origin: 'https://adrunners.ca', mail_address: v } } as never);
    expect(data('').mailAddress).toBeUndefined(); expect(data(at).mailAddress).toBe(at);
  });
  it('says the truth about money after a cancellation', () => {
    const c = (paid?: string, refund?: string) => buildEmail('advertiser_cancellation_confirmed', { number: 'AR-1', paid, refund, url: 'https://adrunners.ca/request' }, site).text;
    expect(c()).toContain('Nothing was charged'); expect(c('$452.00', '$0.00')).not.toContain('Nothing was charged'); expect(c('$452.00', '$226.00')).toContain('$226.00');
    const u = (paid?: string) => buildEmail('advertiser_booking_cancelled_by_us', { number: 'AR-1', paid }, site).text;
    expect(u('$200.00')).toContain('$200.00 comes back'); expect(u('no')).toContain('Nothing was charged'); expect(u('yes')).toContain('Your payment comes back');
  });
  it('the delivered email offers a tip only when one can be left', () => {
    const d = CATALOGUE.advertiser_run_done.sample;
    expect(buildEmail('advertiser_run_done', d, site).text).toContain('Leave a tip');
    expect(buildEmail('advertiser_run_done', { ...d, tip_url: undefined }, site).text).not.toContain('tip');
  });
  it('staff emails carry no contact details of the advertiser', () => {
    const m = buildEmail('staff_slot_request_new', CATALOGUE.staff_slot_request_new.sample, site);
    expect(m.html).not.toMatch(/example\.test|\+1/);
  });
  it('escapes everything a visitor typed', () => {
    const m = buildEmail('advertiser_request_received', { ...CATALOGUE.advertiser_request_received.sample, name: '<script>alert(1)</script>', area: '"><img src=x onerror=alert(1)>', url: 'javascript:alert(1)' }, site);
    expect(m.html).not.toContain('<script>');
    expect(m.html).not.toContain('<img');
    expect(m.html).not.toContain('javascript:');
    expect(m.html).toContain('&lt;script&gt;');
    expect(esc(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    expect(safeUrl('https://adrunners.ca/a?b=1&c=2')).toBe('https://adrunners.ca/a?b=1&amp;c=2');
    expect(safeUrl('data:text/html,x')).toBe('#');
  });
  it('a marketing email carries the unsubscribe link, a transactional one does not', () => {
    expect(renderEmail({ preheader: 'p', heading: 'h', blocks: [{ p: 'x' }], site, unsubscribeUrl: 'https://adrunners.ca/unsubscribe?e=a&s=b' }).html).toContain('Unsubscribe');
    expect(renderEmail({ preheader: 'p', heading: 'h', blocks: [{ p: 'x' }], site }).text).not.toContain('Unsubscribe');
    // through the catalogue: the link reaches marketing only; a day of remembrance has the words and nothing to buy (REQ-132)
    const at = { ...site, mailAddress: '1 Sample Street, Toronto, ON', unsubscribeUrl: 'https://adrunners.ca/unsubscribe?e=a&s=b' };
    const m = buildEmail('advertiser_holiday_greeting', CATALOGUE.advertiser_holiday_greeting.sample, at);
    for (const words of ['Unsubscribe', '1 Sample Street', 'THANKSGIVINGGIFT27', '5% off, up to $50']) { expect(m.html).toContain(words); expect(m.text).toContain(words); }
    expect(buildEmail('advertiser_quote_ready', CATALOGUE.advertiser_quote_ready.sample, at).html).not.toContain('Unsubscribe');
    const w = greetingWords({ name: 'Sam Sample', greeting: 'Lest we forget', message: 'today we remember.', solemn: true, points: 0, offer: {} });
    const solemn = buildEmail('advertiser_holiday_greeting', { hello: w.hello, greeting: w.subject, message: w.message, ...w.code }, at);
    expect(solemn.text).toContain('Today we remember.'); expect(solemn.text).not.toMatch(/code|request|Book a slot/i);
  });

  it('greets a distributor with the words only, in their own footer', () => {
    const at = { ...site, mailAddress: '1 Sample Street, Toronto, ON', unsubscribeUrl: 'https://adrunners.ca/unsubscribe?e=a&s=b' };
    const m = buildEmail('advertiser_holiday_greeting', { hello: 'Hi Dee,', greeting: 'Happy Thanksgiving', message: 'We wish you a good long weekend.', partner: 'yes' }, at);
    expect(m.category).toBe('marketing');
    expect(m.text).toContain('because you deliver for AdRunners');
    expect(m.text).toContain('Unsubscribe');
    expect(m.text).not.toMatch(/offers|Book a slot|Use my code|Email choices/);
  });
});

describe('no address of ours yet (0125)', () => {
  it.each(codes)('%s still says where to write', (code) => {
    const m = buildEmail(code, CATALOGUE[code].sample, { ...site, supportEmail: '' });
    for (const words of [m.html, m.text]) {
      expect(words).not.toMatch(/write to\s*([.,<]|$)|mailto:["']|undefined/i);
      expect(words).not.toContain('@adrunners.ca');
    }
  });
  it('a sentence points to the contact page, or to the address once there is one', () => {
    expect(writeTo('')).toEqual({ href: '/contact', text: 'us on the contact page' });
    expect(writeTo('sales@example.test')).toEqual({ href: 'mailto:sales@example.test', text: 'sales@example.test' });
  });
});

describe('the investor portal', () => {
  it('lists every release note written for a reader, none of the builders own', () => {
    const feed = investorFeed(investorUpdates, { brands: [] });
    expect(feed.length).toBe(investorUpdates.length);
    expect(feed.length).toBeGreaterThanOrEqual(5);
    expect(feed.every((f) => f.date && !/\d{4}:/.test(f.title))).toBe(true);
    expect(feed.at(-1)).toMatchObject({ id: 'r49-complete', date: '2026-12-25', title: 'The complete AdRunners, website and app' });
    expect(investorUpdates.some((u) => /^r([1-9]|[1-3]\d|4[0-8])b?-/.test(u.id))).toBe(false);
  });
});

describe('emails that are due together arrive as one (REQ-136)', () => {
  const due = (code: EmailCode) => ({ to: 'sam@example.test', attempts: 0, ...buildEmail(code, CATALOGUE[code].sample, site) });
  it('one header, one footer and both parts; sign-in, receipts and a printer job go alone', () => {
    const sent = joinDue((['advertiser_request_received', 'advertiser_quote_ready', 'account_sign_in_link', 'advertiser_payment_received', ...GO_ALONE] as EmailCode[]).map(due));
    expect(sent.map((x) => x.of.length)).toEqual([2, 1, 1, ...GO_ALONE.map(() => 1)]);
    expect(sent[0]!.row.html.split('Ad<span')).toHaveLength(2);
    expect(sent[0]!.row.html.split('</h1>')).toHaveLength(3);
  });
});

describe('emails and leads, wave 1: words that are true for every reader (REQ-150)', () => {
  const text = (c: EmailCode) => buildEmail(c, CATALOGUE[c].sample, site).text;
  it('distributor terms stand in the email and link no advertiser page', () => {
    expect(text('distributor_terms_updated')).toContain('kept for 12 months');
    expect(text('distributor_terms_updated')).not.toMatch(/\/terms|Read the terms/);
  });
  it('a run has more than door hangers, and no email says what was charged before we know', () => {
    expect(text('advertiser_run_soon')).toContain('your ads go out soon');
    expect(text('advertiser_quote_unfinished')).not.toMatch(/nothing was charged/i);
  });
});
