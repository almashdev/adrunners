import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MoneyDecision, StaffSession } from '@almash/kit/sso';
import { cookieName, newSession, seal } from '@almash/kit/sso';
import { FakeHub } from '@almash/kit/src/sso/fake-hub.ts';

// Money needs a second sign-in step from the last 15 minutes (almash REQ-097): the same rule for the site's forms, the app's
// API and refunds, and the way through the hub and back.
const rpc = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('@/server/db', () => ({ rpc, rpcRows: rpc, Refusal: class Refusal extends Error {}, DbFailure: class extends Error {} }));
vi.mock('@/server/site', () => ({ siteData: async () => ({ settings: { site_origin: 'https://adrunners.example.test' } }) }));

import { ACTIONS, MONEY_ACTIONS, runAct, runBankPaste, runRefund, STEP_UP_MESSAGE } from '@/server/staff-act';
import { hubCheck, readSession } from '@/server/staff';
import { resolveStaffToken } from '@/server/mobile/staff-auth';
import { staffModule } from '@/server/mobile/staff';

const NOW = Math.floor(Date.now() / 1000), ID = '11111111-2222-4333-8444-555555555555';
const old: MoneyDecision = { allowed: false, reason: 'step_up' }, fresh: MoneyDecision = { allowed: true };
const who = (money: MoneyDecision) => ({ id: ID, session: { aal: 'aal2' }, money });
const form = (o: Record<string, string>) => ({ has: (k: string) => k in o, get: (k: string) => o[k] ?? null });
/** The door names the database was asked for. */
const doors = () => rpc.mock.calls.filter((c) => c[0] === 'door').map((c) => (c[1] as { p_name: string }).p_name);

beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue(null); });

describe('a money action', () => {
  it('is refused with a way on when the second step is old, and the database is not asked', async () => {
    for (const name of [...MONEY_ACTIONS].filter((n) => Object.hasOwn(ACTIONS, n))) expect(await runAct(who(old), name, form({ id: ID })), name).toEqual({ ok: false, message: STEP_UP_MESSAGE, stepUp: true });
    for (const a of ['refund_ask', 'refund_decide', 'refund_retry']) expect(await runRefund(who(old), form({ _action: a, id: ID })), a).toMatchObject({ ok: false, stepUp: true });
    expect(await runBankPaste(who(old), '2026-12-01, E-TRANSFER, 10.00')).toMatchObject({ ok: false, stepUp: true });
    expect(await runAct(who(old), 'bank_line_act', form({ id: ID, what: 'match', pick: `etransfer:${ID}` }))).toMatchObject({ stepUp: true });
    for (const key of ['etransfer_email', 'refund_finance_limit_cents']) expect(await runAct(who(old), 'setting_set', form({ key, value: '1', _kind: 'string' })), key).toMatchObject({ stepUp: true });
    expect(doors()).toEqual([]);
  });
  it('passes with a recent one', async () => {
    expect(await runAct(who(fresh), 'payment_manual', form({ id: ID, amount: '10', method: 'cash', note: '' }))).toMatchObject({ ok: true });
    rpc.mockResolvedValue({ ready: false });
    expect(await runRefund(who(fresh), form({ _action: 'refund_ask', id: ID, amount: '10', reason: 'x' }))).toMatchObject({ ok: true });
    expect(doors()).toEqual(['payment_manual', 'refund_ask']);
  });
  it('is closed without a way on for the demo and while the hub is silent', async () => {
    for (const reason of ['demo', 'hub_unavailable'] as const) {
      const r = await runAct(who({ allowed: false, reason }), 'distributor_payout_approve', form({ id: ID }));
      expect(r.ok).toBe(false); expect(r.stepUp).toBeUndefined(); expect(r.message).not.toBe(STEP_UP_MESSAGE);
    }
  });
  it('every name on the list is a real action', () => {
    for (const n of MONEY_ACTIONS) expect(Object.hasOwn(ACTIONS, n) || ['refund_ask', 'refund_decide', 'refund_retry'].includes(n), n).toBe(true);
  });
  it('other work goes on with an old second step', async () => {
    expect(await runAct(who(old), 'booking_note', form({ id: ID, note: 'Called' }))).toMatchObject({ ok: true });
  });
  it('saving a distributor asks for it only when where or how much they are paid changes', async () => {
    const now = { name: 'Sam', payout_method: 'etransfer', payout_email: 'sam@example.test', rate_per_1000_cents: 7000 };
    rpc.mockImplementation(async (_f: string, a: { p_name?: string }) => (a.p_name === 'distributor' ? { distributor: now } : null));
    const same = { id: ID, name: 'Sam T', payout_method: 'etransfer', payout_email: 'Sam@example.test', rate: '70.00' };
    expect(await runAct(who(old), 'distributor_save', form(same))).toMatchObject({ ok: true });
    for (const change of [{ payout_email: 'other@example.test' }, { payout_email: '' }, { rate: '90' }, { payout_method: 'cheque' }]) expect(await runAct(who(old), 'distributor_save', form({ ...same, ...change })), JSON.stringify(change)).toMatchObject({ stepUp: true });
    expect(await runAct(who(fresh), 'distributor_save', form({ ...same, rate: '90' }))).toMatchObject({ ok: true });
  });
});

describe('the app', () => {
  const call = (money: MoneyDecision) => staffModule({ route: { method: 'POST', path: '/staff/do' }, staff: { id: ID, role: 'admin', aal: 2, money }, token: 't',
    req: new Request('https://adrunners.example.test/api/m/v1/staff/do', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'payment_manual', p: { id: ID, amount: '10', method: 'cash' } }) }),
    ok: (d: unknown) => ({ ok: true, d }), fail: (error: string, code: string, status: number) => ({ error, code, status }) } as never);
  it('gets the same words with a code of their own', async () => {
    expect(await call(old)).toEqual({ error: STEP_UP_MESSAGE, code: 'step_up', status: 403 });
    expect(await call(fresh)).toMatchObject({ ok: true });
  });
  it('a token knows how old its second step is', async () => {
    const row = (sfa: number) => ({ staff_id: ID, sid: 's', role: 'finance', session_role: 'finance', functions: [], aal: 'aal2', sfa, mv: 1, checked_at: NOW, exp: NOW + 3600 });
    rpc.mockResolvedValue(row(NOW - 60)); expect((await resolveStaffToken('t'))?.money).toEqual(fresh);
    rpc.mockResolvedValue(row(NOW - 3600)); expect((await resolveStaffToken('t'))?.money).toEqual(old);
  });
});

describe('the hub', () => {
  let hub: FakeHub, server: Awaited<ReturnType<FakeHub['listen']>>;
  const opts = { staff: { id: ID, email: 'fin@example.test', name: 'Fin Test', role: 'finance' }, redirects: { adrunners: 'https://adrunners.example.test/sso/callback' }, reuseSecondFactor: false };
  beforeAll(async () => {
    hub = await FakeHub.create('k1'); server = await hub.listen(opts as never);
    for (const [k, v] of Object.entries({ HUB_INTERNAL_URL: server.url, HUB_PUBLIC_URL: server.url, HUB_ISSUER: hub.issuer, BIZ_KEY_ID: 'adrunners-to-hub', BIZ_KEY_SECRET: 'x'.repeat(32), SESSION_SECRET: 'session-secret-for-the-test-only-000' })) vi.stubEnv(k, v);
  });
  afterAll(async () => { vi.unstubAllEnvs(); await server.close(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  async function roundTrip(query: string) {
    const { GET: start } = await import('@/app/sso/start/route');
    const { GET: callback } = await import('@/app/sso/callback/route');
    const go = await start(new Request(`https://adrunners.example.test/sso/start?${query}`));
    const cookie = go.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const at = await fetch(go.headers.get('location')!, { redirect: 'manual' });
    return { asked: new URL(go.headers.get('location')!), back: await callback(new Request(at.headers.get('location')!, { headers: { cookie } })) };
  }
  it('is asked for the second step again and the person comes back to the same page with it', async () => {
    rpc.mockResolvedValue(true);
    const { asked, back } = await roundTrip(`fresh=1&next=${encodeURIComponent('/staff/bookings/1?tab=money')}`);
    expect(asked.searchParams.get('fresh')).toBe('1');
    expect(back.headers.get('location')).toBe('/staff/bookings/1?tab=money');
    const cookie = back.headers.getSetCookie().find((c) => c.startsWith(`${cookieName('adrunners')}=`))!;
    rpc.mockResolvedValue(false);
    expect((await readSession(cookie.split(';')[0]!.slice(cookie.indexOf('=') + 1))).staff?.money).toEqual(fresh);
  });
  it('a hub that reuses the old second step is refused in plain words', async () => {
    opts.reuseSecondFactor = true; rpc.mockResolvedValue(true);
    try { expect((await roundTrip('fresh=1&next=/staff')).back.headers.get('location')).toBe('/sso/denied?why=fresh'); } finally { opts.reuseSecondFactor = false; }
  });
  it('a plain sign-in does not ask for more', async () => {
    rpc.mockResolvedValue(true);
    const { asked, back } = await roundTrip('next=/staff');
    expect(asked.searchParams.get('fresh')).toBeNull();
    expect(back.headers.get('location')).toBe('/staff');
  });
  it('its check is read inside the { data } envelope, so a session is not ended at the first check', async () => {
    const s: StaffSession = { ...newSession({ sid: 's', sub: ID, role: 'finance', functions: [], aal: 'aal2', sfa: NOW - 3600, mv: 1 }), checked_at: NOW - 600 };
    vi.stubGlobal('fetch', async () => Response.json({ data: { active: true, role: 'operations', functions: [], mv: 2, sfa: NOW - 3600 } }));
    expect(await hubCheck(s)).toMatchObject({ active: true, role: 'ops' });
    rpc.mockResolvedValue(false);
    expect((await readSession(await seal(s, process.env.SESSION_SECRET!))).staff).toMatchObject({ role: 'ops', money: old });
    vi.stubGlobal('fetch', async () => { throw new Error('down'); });
    expect((await readSession(await seal(s, process.env.SESSION_SECRET!))).staff?.money).toEqual({ allowed: false, reason: 'hub_unavailable' });
  });
});
