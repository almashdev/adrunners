import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goTrue } from '@/integrations/auth/gotrue';
import { passwordTooLong } from '@/lib/identity';

// Security audit, November 2026 (docs/security/audit-2026-11.md). Database side: db/tests/25_security_audit.sql.

const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
let claim = 'apply';
let failOn: string | null = null;
vi.mock('@/server/db', () => ({
  Refusal: class extends Error {},
  rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });
    if (fn === failOn) throw new Error('db down');
    return fn === 'payment_event_claim' ? claim : null;
  })
}));
vi.mock('@/integrations/payments', () => ({ payments: () => ({ webhookSecret: 'whsec_test', provider: 'fake', adapter: {} }), payDb: { rpc: async () => null } }));
vi.mock('@almash/kit/payments', () => ({
  readWebhook: (_c: unknown, raw: string, sig: string | null) => (sig === 'good' ? { ok: true, event: JSON.parse(raw) as unknown } : { ok: false }),
  paymentEventCalls: () => [{ fn: 'payment_intent_event', args: { p: {} } }],
  settlePayLink: async () => ({ ok: true })
}));

const event = { id: 'evt_test_1', type: 'payment_intent.succeeded', data: { object: { object: 'payment_intent', id: 'pi_1', metadata: {} } } };
const post = async (sig = 'good') => (await import('@/app/api/webhooks/stripe/route')).POST(new Request('http://x/api/webhooks/stripe', { method: 'POST', body: JSON.stringify(event), headers: { 'stripe-signature': sig } }));

describe('finding 3: the payment webhook claims, applies, then marks done', () => {
  beforeEach(() => { calls.length = 0; claim = 'apply'; failOn = null; });
  it('a bad signature is refused before anything is read', async () => {
    expect((await post('bad')).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it('applies, then marks the event done', async () => {
    expect((await post()).status).toBe(200);
    expect(calls.map((c) => c.fn)).toEqual(['payment_event_claim', 'payment_intent_event', 'payment_event_done']);
  });
  it('a failure part way releases the event and answers 500, so the provider retries', async () => {
    failOn = 'payment_intent_event';
    expect((await post()).status).toBe(500);
    expect(calls.map((c) => c.fn)).toEqual(['payment_event_claim', 'payment_intent_event', 'payment_event_release']);
  });
  it('an event already applied is answered 200 and not applied again', async () => {
    claim = 'done';
    expect((await post()).status).toBe(200);
    expect(calls.map((c) => c.fn)).toEqual(['payment_event_claim']);
  });
  it('a copy that arrives while one applies is answered 409', async () => {
    claim = 'busy';
    expect((await post()).status).toBe(409);
    expect(calls.map((c) => c.fn)).toEqual(['payment_event_claim']);
  });
});

describe('finding 1: a sign-in counts only with a confirmed email', () => {
  const service = (user: Record<string, unknown>) => goTrue({ url: 'http://auth.internal', publicUrl: 'https://api.example.test/auth/v1', serviceKey: 'k', google: true },
    (async () => new Response(JSON.stringify({ access_token: 'at', user }), { status: 200 })) as unknown as typeof fetch);
  it('an address the auth service has not confirmed is refused on every path', async () => {
    const a = service({ id: 'u1', email: 'pat@example.test', email_confirmed_at: null });
    expect(await a.password('pat@example.test', 'x')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await a.exchange('code', 'verifier')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await a.verify('hash', 'magiclink')).toMatchObject({ ok: false, reason: 'invalid' });
  });
  it('a confirmed address signs in, folded the way the site reads addresses', async () => {
    const a = service({ id: 'u1', email: 'ＰＡＴ@Example.test', email_confirmed_at: '2026-11-01T00:00:00Z' });
    expect(await a.password('pat@example.test', 'x')).toMatchObject({ ok: true, value: { user: { email: 'pat@example.test' } } });
  });
});

describe('finding 5: the bot check on every public sign-in form', () => {
  const actions = readFileSync('src/server/actions/account.ts', 'utf8');
  const forms = readFileSync('src/features/account/AuthForms.tsx', 'utf8');
  const body = (name: string) => actions.slice(actions.indexOf(`export async function ${name}(`), actions.indexOf('\nexport ', actions.indexOf(`export async function ${name}(`) + 1));
  it('the server checks a person on password sign-in, sign-up, the sign-in link and the password reset', () => {
    for (const fn of ['signIn', 'signUp', 'emailLink', 'resetPassword']) {
      const b = body(fn);
      expect(b, fn).toContain('await person(f)');
      expect(b.indexOf('await person(f)'), `${fn} checks before the auth service is asked`).toBeLessThan(b.search(/a\.(password|signUp|magicLink|recovery)\(/));
    }
  });
  it('every one of those forms draws the check and sends its answer', () => {
    for (const id of ['sign-in-form', 'link-form', 'sign-up-form', 'reset-form']) {
      const at = forms.indexOf(`data-testid="${id}"`);
      expect(at, id).toBeGreaterThan(0);
      expect(forms.slice(at, forms.indexOf('</form>', at)), id).toContain('<BotFields');
    }
    expect(forms).toContain('name="cf-turnstile-response"');
  });
  it('the check passes the vouched-for address, never a header the caller writes', () => {
    expect(actions).not.toMatch(/x-forwarded-for/i);
    expect(readFileSync('src/server/person.ts', 'utf8')).toMatch(/verifyTurnstile\(\{[^}]*ip: ip === 'unknown' \? null : ip/);
  });
});

describe('finding 9 and checklist 2', () => {
  it('a new password ends every phone session', () => {
    const actions = readFileSync('src/server/actions/account.ts', 'utf8');
    const b = actions.slice(actions.indexOf('export async function newPassword('), actions.indexOf('export async function googleStart('));
    expect(b).toContain('endAllSessions(account.authId, true)');
  });
  it('a new password over 72 bytes is refused, counted in bytes', () => {
    expect(passwordTooLong('a'.repeat(72))).toBe(false);
    expect(passwordTooLong('a'.repeat(73))).toBe(true);
    expect(passwordTooLong('é'.repeat(37))).toBe(true);
    const actions = readFileSync('src/server/actions/account.ts', 'utf8');
    expect(actions.match(/passwordTooLong\(password\)/g)?.length).toBe(1);
  });
});

describe('the kit token check requires iss', () => {
  it('the vendored kit refuses a token with no issuer', () => {
    expect(readFileSync('node_modules/@almash/kit/src/auth/supabase-jwt.ts', 'utf8')).toContain("typeof c.iss !== 'string' || c.iss !==");
  });
});
