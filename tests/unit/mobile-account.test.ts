import { describe, expect, it } from 'vitest';
import { matchRoute } from '@/features/mobile/contract';
import { ACCOUNT_ROUTES } from '@/features/mobile/routes-account';
import { readAlmash, readChange, readConfirm, readEmail, readNewPassword, readPayStart, readPromo, readReview, readSignUp, readUnsub } from '@/features/mobile/account-input';

describe('native account routes (REQ-094)', () => {
  it('has every account route with a limit and an auth kind', () => {
    for (const [m, p, auth] of [['POST', '/auth/sign-up', 'public'], ['POST', '/auth/almash', 'public'], ['GET', '/account', 'member'], ['POST', '/artwork', 'member'], ['GET', '/my-request/' + 'a'.repeat(64), 'public'], ['POST', '/pay/abcdefghijklmnopqrstu/settle', 'public'], ['POST', '/unsubscribe', 'public']] as const) {
      const hit = matchRoute(m, p);
      expect(hit?.route.auth, `${m} ${p}`).toBe(auth);
    }
    expect(ACCOUNT_ROUTES.filter((r) => r.auth === 'public' && r.method === 'POST').every((r) => r.perMinute <= 20 || r.path === '/request/estimate')).toBe(true);
    expect(matchRoute('GET', '/artwork/../me/file')).toBeNull();
  });
  it('reads the sign-up like the website does', () => {
    expect(readSignUp({ name: 'Ada', email: ' ADA@Example.test ', password: 'longenough1' })).toMatchObject({ ok: true, v: { email: 'ada@example.test' } });
    const bad = readSignUp({ name: '', email: 'x', password: 'short' });
    expect(!bad.ok && bad.message).toBe('Still needed: your name, a valid email address, a password of at least 10 characters.');
    expect(readSignUp({ name: 'A', email: 'a@example.test', password: 'x'.repeat(80) }).ok).toBe(false);
    expect(readSignUp({ name: 'A', email: 'a@example.test', password: 'longenough1', website: 'bot' })).toMatchObject({ ok: true, v: { trap: true } });
  });
  it('reads emails, link tokens and passwords', () => {
    expect(readEmail({ email: 'nope' }).ok).toBe(false);
    expect(readConfirm({ t: 'abcdefghijklmnop', k: 'recovery', platform: 'android' })?.platform).toBe('android');
    expect(readConfirm({ t: 'abcdefghijklmnop', k: 'admin' })).toBeNull();
    expect(readConfirm({ t: 'a b', k: 'signup' })).toBeNull();
    expect(readNewPassword({ password: 'short' }).ok).toBe(false);
    expect(readAlmash({ code: 'c'.repeat(43), verifier: 'v'.repeat(43), platform: 'ios' })).toMatchObject({ code: 'c'.repeat(43), platform: 'ios' });
    expect(readAlmash({ code: 'short', verifier: 'v'.repeat(43) })).toBeNull();
    expect(readAlmash({ code: 'c'.repeat(43) })).toBeNull();
  });
  it('requires a signed name and consent before paying', () => {
    expect(readPayStart({ signer: 'A', consent: true }).ok).toBe(false);
    expect(readPayStart({ signer: 'Ada Test', consent: false }).ok).toBe(false);
    expect(readPayStart({ signer: ' Ada   Test ', consent: true, saved: true })).toMatchObject({ ok: true, v: { signer: 'Ada Test', saved: true, keepCard: false } });
  });
  it('caps and checks the small bodies', () => {
    expect(readPromo({ code: 'x'.repeat(99) }).code).toHaveLength(30);
    expect(readChange({ kind: 'delete_all' })).toBeNull();
    expect(readChange({ kind: 'cancel', run_id: 'nope' })?.run_id).toBeNull();
    expect(readReview({ rating: '6' })).toBeNull();
    expect(readReview({ rating: 5, body: 'Great' })).toEqual({ rating: '5', body: 'Great' });
    expect(readUnsub({ e: 'abc', s: 'short' })).toBeNull();
  });
});
