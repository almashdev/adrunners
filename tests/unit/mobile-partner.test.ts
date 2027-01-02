import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOBILE_ROUTES, matchRoute } from '@/features/mobile/contract';
import { PARTNER_ROUTES } from '@/features/mobile/routes-partner';
import { readBank, readDocumentId, readInvestorEmail, readInvestorLink, readPartnerToken } from '@/features/mobile/partner-input';
import { distributorView, investorDocuments, investorHome, investorUpdates, referralView } from '@/features/mobile/partner-views';
import { DISTRIBUTOR_COPY, DISTRIBUTOR_TILES, REFERRAL_COPY, REFERRAL_TILES } from '@/features/partner/copy';

const T64 = 'a'.repeat(64);
const T43 = 'B'.repeat(43);
const lib = { kinds: [{ key: 'plan', label: 'Business plan', items: [{ id: 'i1', title: 'Plan', kind: 'plan', version: 2, file_kind: 'pdf' as const, updated_at: '2026-11-24T10:00:00Z', updated_on: '2026-11-24', link_url: null, size_bytes: 1048576 }] }, { key: 'empty', label: 'Empty', items: [] }] };
const me = { id: 'x', name: 'Ada Test', email: 'ada@example.test', unread: 1, notices: [{ item: 'i1', version: 2, title: 'Plan', at: '2026-11-24T10:00:00Z', read: false }] };
const feed = [{ id: 'r1', title: 'A thing', date: '2026-11-20', points: ['One point'] }, { id: 'r2', title: 'Soon', date: null, points: ['Later'] }];

describe('partner area routes', () => {
  it('every route is listed with a limit and matches', () => {
    for (const r of PARTNER_ROUTES) { expect(r.perMinute).toBeGreaterThan(0); expect(matchRoute(r.method, r.path.replace(':id', '00000000-0000-4000-8000-000000000001').replace(':month', '2026-12-01'))?.route).toBe(r); expect(MOBILE_ROUTES).toContain(r); }
  });
  it('the sign-in link route is the tightest', () => { expect(PARTNER_ROUTES.find((r) => r.path === '/investor/link')!.perMinute).toBeLessThanOrEqual(5); });
});
describe('partner input', () => {
  it('reads an email, a pasted link and a bare token', () => {
    expect(readInvestorEmail({ email: ' a@example.test ' })).toBe('a@example.test');
    expect(readInvestorEmail({ email: 'nope' })).toBeNull();
    expect(readInvestorLink({ link: `https://example.test/investor/in/${T43}` })).toBe(T43);
    expect(readInvestorLink({ link: T43 })).toBe(T43);
    expect(readInvestorLink({ link: `https://example.test/investor/in/${T43}x` })).toBeNull();
    expect(readInvestorLink({ link: 'short' })).toBeNull();
  });
  it('reads a partner link from either page or the bare token, never a short or non-hex one', () => {
    expect(readPartnerToken({ token: `https://example.test/my-partner/${T64}` })).toBe(T64);
    expect(readPartnerToken({ token: `https://example.test/my-statement/${T64}?bank=saved` })).toBe(T64);
    expect(readPartnerToken({ token: `https://example.test/print-job/${T64}` })).toBe(T64);
    expect(readPartnerToken({ token: `https://example.test/my-routes/${T64}` })).toBe(T64);
    expect(readPartnerToken({ token: T64 })).toBe(T64);
    expect(readPartnerToken({ token: 'g'.repeat(64) })).toBeNull();
    expect(readPartnerToken({ token: T64 + 'a' })).toBeNull();
  });
  it('reads a document id and a bank form', () => {
    expect(readDocumentId({ item: '123e4567-e89b-12d3-a456-426614174000' })).not.toBeNull();
    expect(readDocumentId({ item: 'x' })).toBeNull();
    expect(readBank({ holder: 'Ada', institution_no: '0049999', transit_no: '12345', account_no: '1234567' })).toEqual({ holder: 'Ada', institution_no: '004', transit_no: '12345', account_no: '1234567' });
    expect(readBank({ holder: 'Ada' })).toBeNull();
  });
});
describe('partner views return the website data', () => {
  it('investor home, documents and updates', () => {
    const h = investorHome('AdRunners', me, lib, feed);
    expect(h.title).toBe('Hello Ada');
    expect(h.sections).toHaveLength(1);
    expect(h.sections[0]!.items[0]).toMatchObject({ id: 'i1', file: 'pdf', detail: 'Version 2, updated November 24, 2026, 1.0 MB' });
    expect(investorDocuments(lib).sections).toHaveLength(1);
    const u = investorUpdates('AdRunners', me, feed);
    expect(u.notices[0]).toMatchObject({ title: 'Plan, version 2', when: 'November 24, 2026', read: false });
    expect(u.feed[1]!.when).toBe('built, going live soon');
  });
  it('referral page', () => {
    const v = referralView({ business_name: 'Test Plumbing', status: 'paused', code: 'TEST01', rate_text: '10 percent', waiting_cents: 1250, approved_cents: 0, paid_cents: 500000,
      rows: [{ who: 'Acme', month: 'Nov 2026', status: 'approved', amount_cents: 1250 }, { who: 'Beta', month: 'Nov 2026', status: 'requested', amount_cents: null }], payouts: [{ paid_on: '2026-11-15', amount_cents: 500000, method: 'etransfer' }] }, 'https://adrunners.ca');
    expect(v.lead).toBe('Your code is TEST01. Your fee: 10 percent. Your link is paused: new referrals are not tied to you until we resume it.');
    expect(v.tiles.map((t) => t.value)).toEqual(['$12.50', '$0.00', '$5,000.00']);
    expect(v.shareText).toContain('adrunners.ca/r/TEST01');
    expect(v.link).toBe('https://adrunners.ca/r/TEST01');
    // no web address of our own yet: no link, and the code still works on the form
    const held = referralView({ business_name: 'Test Plumbing', status: 'active', code: 'TEST01', rate_text: '', waiting_cents: 0, approved_cents: 0, paid_cents: 0, rows: [], payouts: [] }, null);
    expect(held.link).toBeNull();
    expect(held.shareText).toBe('Our web address is being set up. Links and codes come back when it is ready. Until then, ask the business to type TEST01 as the referral code on the slot request form.');
    expect(v.rows.map((r) => [r.state, r.fee])).toEqual([['Approved', '$12.50'], ['Request sent', '']]);
    expect(v.payouts).toEqual(['Nov 15, 2026: $5,000.00 by e-Transfer']);
  });
  it('distributor statement and bank line', () => {
    const d = { name: 'Sam Test', rate_per_1000_cents: 7000, waiting_cents: 0, owed_cents: 14000, paid_cents: 0, drops: [{ drop_on: '2026-11-10', doors: 2000, rate_per_1000_cents: 7000, amount_cents: 14000, status: 'confirmed', run_date: null, area: 'Mississauga' }],
      payouts: [{ paid_on: '2026-11-20', amount_cents: 14000, method: 'bank', first_drop_on: '2026-11-10', last_drop_on: '2026-11-10' }] };
    const v = distributorView(d, { holder: 'Sam Test', last4: '4567', verified: false });
    expect(v.title).toBe('Statement for Sam Test');
    expect(v.lead).toBe('Your rate: $70.00 per 1,000 doors. Each drop keeps the rate it was recorded at.');
    expect(v.drops[0]).toEqual({ date: 'Nov 10, 2026', area: 'Mississauga', doors: '2,000', rate: '$70.00', amount: '$140.00', state: 'Confirmed, to be paid' });
    expect(v.payouts[0]).toBe('Nov 20, 2026: $140.00 by Bank transfer, for drops from Nov 10, 2026 to Nov 10, 2026');
    expect(v.bankOnFile).toBe('On file: Sam Test, account ending 4567. We will call you to confirm it.');
    expect(distributorView(d, null).bankOnFile).toBeNull();
  });
});
describe('the website pages use the same words', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('referral page', () => {
    const src = read('src/app/(site)/my-partner/[token]/page.tsx');
    expect(src).toContain('@/features/partner/copy');
    for (const w of REFERRAL_COPY.head) expect(src).toContain(`>${w}<`);
    expect(REFERRAL_TILES).toHaveLength(3);
  });
  it('distributor statement', () => {
    const src = read('src/app/(site)/my-statement/[token]/page.tsx');
    expect(src).toContain('@/features/partner/copy');
    for (const w of DISTRIBUTOR_COPY.head) expect(src).toContain(`>${w}<`);
    expect(DISTRIBUTOR_TILES).toHaveLength(3);
  });
});
