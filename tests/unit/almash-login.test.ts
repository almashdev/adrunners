import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { customerSignInNotice } from '@almash/kit/customer-login';
import { ALMASH_WORDS } from '../../apps/adrunners-native/src/screens/account/almash-words';
import { EXPORTS, isExport, mayExport, type ExportKind } from '@/features/staff/ExportLink';
import { privacyDoc, RUN_BY, termsDoc } from '@/features/site/legal-copy';
import { FakeAuth } from '@/integrations/auth/fake';
import { goTrue } from '@/integrations/auth/gotrue';

describe('an address first proven by a sign-in', () => {
  it('fake: a password set before the proof is gone, and one set after it stays', async () => {
    const a = new FakeAuth();
    await a.signUp('pat@example.test', 'Not Pat');
    a.people.get('pat@example.test')!.hash = createHash('sha256').update('fake:set-by-someone-else').digest('hex');
    const link = await a.magicLink('pat@example.test');
    const s = await a.verify(link.value.tokenHash, link.value.kind);
    expect(s).toMatchObject({ ok: true, value: { firstProof: true } });
    expect((await a.password('pat@example.test', 'set-by-someone-else')).ok).toBe(false);
    if (s.ok) await a.setPassword(s.value.accessToken, 'my-own-new-password');
    const again = await a.magicLink('pat@example.test');
    const s2 = await a.verify(again.value.tokenHash, again.value.kind);
    expect(s2.ok && s2.value.firstProof).toBeUndefined();
    expect((await a.password('pat@example.test', 'my-own-new-password')).ok).toBe(true);
  });

  const now = Date.parse('2026-12-24T12:00:00Z');
  /** An auth service that confirmed the address `ago` ms before it answers. */
  const service = (ago: number, passwordStatus: number[] = [200]) => {
    const seen: string[] = [];
    const f = (async (url: string, init: RequestInit) => {
      const put = init.method === 'PUT';
      const type = /generate_link/.test(url) ? 'link' : put ? 'password' : 'session';
      seen.push(put ? `password ${(JSON.parse(String(init.body)) as { password: string }).password.length > 40 ? 'random' : 'known'}` : type);
      const body = type === 'link' ? { hashed_token: 'h', verification_type: 'signup' } : { access_token: 'at', user: { id: 'u1', email: 'pat@example.test', email_confirmed_at: new Date(now - ago).toISOString() } };
      return new Response(JSON.stringify(body), { status: put ? passwordStatus.shift() ?? 500 : 200, headers: { date: new Date(now).toUTCString() } });
    }) as unknown as typeof fetch;
    return { a: goTrue({ url: 'http://auth.internal:9999', publicUrl: 'https://api.example.test/auth/v1', serviceKey: 'k', google: true }, f), seen };
  };
  it('auth service: a link that confirms the address replaces the password first', async () => {
    const { a, seen } = service(300);
    expect(await a.verify('t', 'magiclink')).toMatchObject({ ok: true, value: { firstProof: true } });
    expect(seen).toEqual(['session', 'password random']);
  });
  it('auth service: an address confirmed long ago keeps its password', async () => {
    const { a, seen } = service(86_400_000);
    const s = await a.verify('t', 'magiclink');
    expect(s.ok && s.value.firstProof).toBeUndefined();
    expect(seen).toEqual(['session']);
  });
  it('auth service: Google confirms in the browser some minutes before', async () => {
    expect(await service(4 * 60_000).a.exchange('code', 'verifier')).toMatchObject({ ok: true, value: { firstProof: true } });
    const old = await service(30 * 60_000).a.exchange('code', 'verifier');
    expect(old.ok && old.value.firstProof).toBeUndefined();
  });
  it('auth service: nobody is signed in while the old password still stands', async () => {
    expect(await service(300, [500, 500]).a.verify('t', 'magiclink')).toMatchObject({ ok: false, reason: 'down' });
    expect(await service(300, [500, 200]).a.verify('t', 'magiclink')).toMatchObject({ ok: true });
  });
  it('auth service: the sign-up link replaces the password too (a stranger may have signed up first), and an account made by the link is a sign-up', async () => {
    const { a, seen } = service(300);
    expect((await a.verify('t', 'signup'))).toMatchObject({ ok: true, value: { firstProof: true } });
    expect(seen).toEqual(['session', 'password random']);
    expect(await a.magicLink('new@example.test')).toEqual({ ok: true, value: { tokenHash: 'h', kind: 'signup' } });
  });
});

describe('the same words on the site and in the app', () => {
  it('Almash login refusals', () => { for (const [k, v] of Object.entries(ALMASH_WORDS)) expect(customerSignInNotice(k), k).toBe(v); });
  it('privacy names who reads the chat, the alert token and the app\'s error reports', () => {
    const t = JSON.stringify(privacyDoc('hello@example.test'))
    for (const words of ['Cloudflare and Anthropic', 'address of your phone', 'sends us the error message']) expect(t).toContain(words)
  })
  it('terms and privacy both say who runs AdRunners', () => {
    expect(RUN_BY).toBe('AdRunners is run by Almash Corp, Toronto, Ontario, Canada.');
    for (const d of [privacyDoc('hello@example.test'), termsDoc('hello@example.test', 'An estimate.')]) expect(JSON.stringify(d)).toContain(RUN_BY);
  });
});

describe('download buttons', () => {
  it('show only for a role that may export', () => {
    expect(isExport('leads')).toBe(true);
    expect(isExport('constructor')).toBe(false);
    expect(mayExport('leads', 'sales')).toBe(true);
    expect(mayExport('payments', 'sales')).toBe(false);
    expect(mayExport('advertisers', 'ops')).toBe(false);
    expect(Object.keys(EXPORTS).filter((k) => mayExport(k as ExportKind, 'admin'))).toHaveLength(5);
  });
});
