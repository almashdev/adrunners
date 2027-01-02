import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildEmail, CATALOGUE, NOTICE_TITLE, URGENT_TEXT, type EmailCode } from '@/emails/catalogue';
import { imageSize, tooSmall } from '@/lib/image-size';
import { dollarsCents } from '@/lib/money';
import { noticeVars } from '@/server/notices';
import { whitePng } from '../fixtures/png';

const R2 = ['advertiser_quote_ready', 'advertiser_quote_reminder', 'advertiser_quote_expired', 'advertiser_booking_confirmed', 'advertiser_payment_failed', 'advertiser_refund_issued',
  'advertiser_booking_cancelled_by_us', 'advertiser_proof_ready', 'advertiser_artwork_reminder', 'advertiser_run_started', 'advertiser_run_done',
  'staff_quote_paid', 'staff_payment_failed', 'staff_approval_needed', 'staff_proof_answered'] as const;

describe('R2 notices', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('every R2 moment has its email, and every advertiser one a title in the advertiser pages', () => {
    for (const c of R2) expect(Object.keys(CATALOGUE)).toContain(c);
    for (const c of R2.filter((x) => x.startsWith('advertiser_'))) expect(NOTICE_TITLE[c as EmailCode], c).toBeTruthy();
  });
  it('the reminder for the artwork names no date when the run may still change', () => {
    const v = { ...CATALOGUE.advertiser_artwork_reminder.sample, run_date: undefined, artwork_due: undefined };
    const words = URGENT_TEXT.advertiser_artwork_reminder!(v) + JSON.stringify(CATALOGUE.advertiser_artwork_reminder.build(v));
    expect(words).toContain('Please upload it soon: https://');
    expect(words).not.toMatch(/undefined|today|December/);
  });
  it('only urgent moments have a text, each short, plain and naming no business', () => {
    expect(Object.keys(URGENT_TEXT).sort()).toEqual(['advertiser_artwork_reminder', 'advertiser_balance_overdue', 'advertiser_etransfer_not_found', 'advertiser_payment_failed']);
    for (const [code, make] of Object.entries(URGENT_TEXT)) {
      const t = make!(CATALOGUE[code as EmailCode].sample);
      expect(t.length, code).toBeLessThan(320);
      expect(t).not.toMatch(/AdRunners|undefined|[\u2013\u2014]/);
    }
  });
  it('the tick turns database facts into the words of the templates', () => {
    vi.useFakeTimers({ now: new Date('2026-11-20T15:00:00Z') });
    const v = noticeVars({ code: 'advertiser_quote_ready', audience: 'advertiser', vars: { name: 'Quinn Quote', number: 'AR-10007', token: 'a'.repeat(64), quote_cents: 40000, tax_cents: 5200, total_cents: 45200,
      run_date: '2026-12-15', quote_expires_at: '2026-11-29T15:00:00Z', quote_note: 'Includes printing.', proof_note: 'not this' } }, 'https://adrunners.ca');
    expect(v).toMatchObject({ quote: '$400.00', tax: '$52.00', total: '$452.00', run_date: 'December 15, 2026', expires: 'November 29, 2026', note: 'Includes printing.', url: `https://adrunners.ca/my-request/${'a'.repeat(64)}` });
    const m = buildEmail('advertiser_quote_ready', v, { origin: 'https://adrunners.ca', supportEmail: 'sales@adrunners.ca' });
    expect(m.text).toContain('$452.00');
    expect(noticeVars({ code: 'staff_quote_paid', audience: 'staff', vars: { booking_id: 'b1', paid_cents: 45200 } }, 'https://adrunners.ca')).toMatchObject({ paid: '$452.00', url: 'https://adrunners.ca/staff/bookings/b1' });
    expect(noticeVars({ code: 'advertiser_booking_cancelled_by_us', audience: 'advertiser', vars: { paid: true } }, 'https://adrunners.ca').paid).toBe('yes');
  });
  it('money shows dollars and cents', () => { expect(dollarsCents(123450)).toBe('$1,234.50'); expect(dollarsCents(null)).toBe(''); });
});

describe('artwork print size', () => {
  it('reads the size of a PNG from its bytes', () => { expect(imageSize(whitePng(40, 90))).toEqual({ width: 40, height: 90 }); });
  it('reads the size of a JPEG from its frame header', () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x0c, 0xe4, 0x04, 0xfb, 0x03, 0, 0, 0, 0, 0, 0]);
    expect(imageSize(jpeg)).toEqual({ width: 1275, height: 3300 });
  });
  it('a PDF has no pixel size and is never refused for it', () => { expect(imageSize(new TextEncoder().encode('%PDF-1.7'))).toBeNull(); expect(tooSmall(null, 1275, 3300)).toBeNull(); });
  it('a small image is refused with the exact size needed, either way up', () => {
    expect(tooSmall({ width: 800, height: 600 }, 1275, 3300)).toBe('This image is 800 by 600 pixels. Print needs at least 1275 by 3300 pixels (either way up). Upload a larger file or a PDF.');
    expect(tooSmall({ width: 3300, height: 1275 }, 1275, 3300)).toBeNull();
  });
});
