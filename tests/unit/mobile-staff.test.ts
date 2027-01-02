import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchRoute, MOBILE_ROUTES } from '@/features/mobile/contract';
import { appFlowCookieName, readAppFlowCookie, readDoorBody, readStaffSignIn, STAFF_EXTRA_WRITES, STAFF_READS, STAFF_ROUTES, staffSsoReturn } from '@/features/mobile/routes-staff';
import { NAV, navFor, roleBlocked } from '@/features/staff/nav';
import { SLUG } from '@/lib/env';

const eq = (a: string, b: string) => a === b;

describe('native staff API (REQ-094)', () => {
  it('every staff route but sign-in needs a staff token and has a limit', () => {
    for (const r of STAFF_ROUTES) { expect(r.perMinute).toBeGreaterThan(0); expect(r.auth).toBe(r.path === '/staff/sign-in' ? 'public' : 'staff'); }
    expect(matchRoute('POST', '/staff/do')?.route.auth).toBe('staff');
    expect(MOBILE_ROUTES.filter((r) => r.path.startsWith('/staff/')).length).toBeGreaterThanOrEqual(STAFF_ROUTES.length);
  });
  it('the read allowlist leaves out the export and phone numbers, and every name is a real door name', () => {
    expect(STAFF_READS.export).toBeUndefined();
    expect(STAFF_READS.call_target).toBeUndefined();
    expect(STAFF_READS.settings).toBe('admin_read');
    const all = ['0002_door', '0215_promo_calendar', '0012_door_r1', '0015_advertiser_accounts_artwork', '0016_phone_texts', '0017_seo_admin', '0018_staff_tools', '0020_places', '0021_r44_port', '0026_quotes_pay_proofs', '0029_campaigns_terms_changes',
      '0032_ledger', '0035_r48b_every_brand', '0047_unanswered_desk', '0048_reviews', '0049_incidents', '0055_referral_partners', '0056_distributor_payouts', '0057_reconciliation', '0060_whats_new_seen', '0063_payouts_airwallex', '0093_lead_heat_jump', '0094_run_planning', '0095_print_partner', '0086_routes', '0091_results', '0092_waitlist', '0096_staff_desk', '0097_closed_link_and_hand_refunds', '0098_tips', '0088_staff_pages', '0111_documents_to_sign', '0150_suppliers', '0184_etransfer_match', '0189_gaps_jan1', '0194_staff_tools', '0197_calls_and_calendar', '0198_invoices_gift_cards', '0201_recruit_outreach', '0204_answer_batch', '0083_kit_050', '0209_distributor_statements', '0210_payout_run', '0211_expenses', '0212_finance_overview', '0222_program_terms', '0223_files_keep_until']
      .map((f) => readFileSync(`db/migrations/${f}.sql`, 'utf8')).join('\n');
    for (const [n, call] of Object.entries(STAFF_READS)) expect(all.includes(`'${call}:${n}'`), `${call}:${n}`).toBe(true);
    // one answer to several people is many of two real writes: lead_email and text_send (src/server/staff-email.ts)
    for (const n of STAFF_EXTRA_WRITES.filter((x) => x !== 'answer_batch')) expect(all.includes(`_do:${n}'`), n).toBe(true);
  });
  it('a door body is a short name and a flat object of plain values, capped', () => {
    expect(readDoorBody({ name: 'leads', p: { status: 'new', n: 2, on: true, x: null } })).toEqual({ name: 'leads', p: { status: 'new', n: 2, on: true, x: null } });
    expect(readDoorBody({ name: 'leads' })).toEqual({ name: 'leads', p: {} });
    expect(readDoorBody({ name: 'Leads' })).toBeNull();
    expect(readDoorBody({ name: 'x'.repeat(41) })).toBeNull();
    expect(readDoorBody({ name: 'leads', p: { a: { b: 1 } } })).toBeNull();
    expect(readDoorBody({ name: 'leads', p: { a: [1] } })).toBeNull();
    expect(readDoorBody({ name: 'leads', p: { 'a-b': 1 } })).toBeNull();
    expect(readDoorBody({ name: 'leads', p: { a: Infinity } })).toBeNull();
    expect(readDoorBody({ name: 'leads', p: Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`k${i}`, 1])) })).toBeNull();
    expect((readDoorBody({ name: 'note', p: { t: 'x'.repeat(5000) } })!.p.t as string).length).toBe(4000);
  });
  it('the sign-in body needs a 43 character code and an RFC 7636 verifier', () => {
    const code = 'a'.repeat(43), verifier = 'b'.repeat(43);
    expect(readStaffSignIn({ code, verifier, platform: 'android', device: 'Pixel <9>' })).toEqual({ code, verifier, platform: 'android', device: 'Pixel 9' });
    expect(readStaffSignIn({ code: 'short', verifier })).toBeNull();
    expect(readStaffSignIn({ code, verifier: 'b'.repeat(42) })).toBeNull();
    expect(readStaffSignIn({ code, verifier: 'b'.repeat(129) })).toBeNull();
  });
  it('the app marker cookie is tied to the flow state and the return address is the app scheme', () => {
    const ch = 'c'.repeat(43);
    expect(readAppFlowCookie(`st.${ch}`, 'st', eq)).toBe(ch);
    expect(readAppFlowCookie(`st.${ch}`, 'other', eq)).toBeNull();
    expect(readAppFlowCookie(`st.short`, 'st', eq)).toBeNull();
    expect(readAppFlowCookie(`st.${ch}.x`, 'st', eq)).toBeNull();
    expect(readAppFlowCookie(undefined, 'st', eq)).toBeNull();
    expect(appFlowCookieName(SLUG)).toBe('__Host-adrunners_sso_app');
    const brand = JSON.parse(readFileSync('apps/adrunners-native/brand.json', 'utf8')) as { scheme: string };
    expect(brand.scheme).toBe(SLUG);
    expect(staffSsoReturn('https://adrunners.example.test/', { code: 'abc' })).toBe('https://adrunners.example.test/app/staff-callback?code=abc');
    expect(staffSsoReturn('https://adrunners.example.test', { error: 'role' })).toBe('https://adrunners.example.test/app/staff-callback?error=role');
  });
  it('the staff menu is one list for the site and the app', () => {
    expect(navFor('admin').length).toBe(NAV.filter((n) => !n.roles || n.roles.includes('admin')).length);
    expect(navFor('sales').some((n) => n.admin)).toBe(false);
    expect(navFor('sales').map((n) => n.href)).toContain('/staff/social');
    expect(navFor('ops').map((n) => n.href)).not.toContain('/staff/accounting');
    expect(STAFF_READS.print_photo).toBeUndefined();
    expect(navFor('finance').map((n) => n.href)).toContain('/staff/evidence');
    expect(roleBlocked('sales', '/staff/settings')).toBe(true);
    expect(roleBlocked('sales', '/staff/settings/x')).toBe(true);
    expect(roleBlocked('admin', '/staff/settings')).toBe(false);
    expect(roleBlocked('sales', '/staff/leads')).toBe(false);
    for (const r of ['ops', 'finance']) { expect(roleBlocked(r, '/staff/visitors')).toBe(true); expect(navFor(r).map((n) => n.href)).not.toContain('/staff/visitors'); }
    expect(roleBlocked('sales', '/staff/visitors')).toBe(false);
    expect(readFileSync('src/app/staff/layout.tsx', 'utf8')).toContain("from '@/features/staff/nav'");
  });
});

describe('staff names are own keys only', () => {
  it('a name like constructor is not a read', () => {
    expect(readDoorBody({ name: 'constructor' })?.name).toBe('constructor');
    expect(Object.hasOwn(STAFF_READS, 'constructor')).toBe(false);
  });
});
