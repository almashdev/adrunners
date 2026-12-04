import { describe, expect, it } from 'vitest';
import { buildEmail, CATALOGUE, type EmailCode } from '@/emails/catalogue';
import { BRAND, esc, renderEmail, safeUrl } from '@/emails/theme';
import { privateName } from '@almash/kit/seo';

const site = { origin: 'https://adrunners.ca', supportEmail: 'sales@adrunners.ca' };
const codes = Object.keys(CATALOGUE) as EmailCode[];

describe('emails: every template in the AdRunners theme', () => {
  it('has the eleven R1 moments and their staff and advertiser copies', () => {
    for (const c of ['account_password_reset', 'account_sign_in_link', 'account_security_notice', 'advertiser_account_created', 'advertiser_continue_request', 'staff_site_alert', 'staff_site_recovered', 'staff_job_failed', 'advertiser_request_received', 'staff_slot_request_new', 'staff_request_waiting']) expect(codes).toContain(c);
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
  });
});
