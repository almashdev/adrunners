import { foldIdentity } from '@/lib/identity';
import { fail, WORDS, type AuthAdapter, type AuthResult, type AuthSession, type LinkKind } from './types';

// The real adapter: the business's own auth service (the GoTrue API of the slim self-hosted Supabase set), reached
// from the server only. One-time tokens are made with the service key and sent in AdRunners' own emails; the auth
// service sends no email itself. No token and no password is ever logged.
export interface GoTrueConfig { url: string; serviceKey: string; google: boolean }
interface UserJson { id?: string; email?: string; email_confirmed_at?: string | null; confirmed_at?: string | null; user_metadata?: { name?: string; full_name?: string } }
interface Body { access_token?: string; user?: UserJson; hashed_token?: string; properties?: { hashed_token?: string }; error_code?: string; code?: number | string; msg?: string; error?: string; error_description?: string }

export function goTrue(c: GoTrueConfig, f: typeof fetch = fetch): AuthAdapter {
  const base = c.url.replace(/\/$/, '');
  const call = async (path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<{ status: number; body: Body } | null> => {
    try {
      const r = await f(base + path, { method: init.method ?? 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000),
        headers: { 'content-type': 'application/json', apikey: c.serviceKey, authorization: `Bearer ${init.token ?? c.serviceKey}` }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
      return { status: r.status, body: ((await r.json().catch(() => ({}))) ?? {}) as Body };
    } catch { return null; }
  };
  const code = (b: Body) => String(b.error_code ?? b.error ?? b.code ?? '');
  const session = (b: Body): AuthResult<AuthSession> => {
    const u = b.user;
    if (!b.access_token || !u?.id || !u.email) return fail('down', WORDS.down);
    // a session counts only for an address the service has confirmed: an account is linked by its email, so an
    // unproven address (auto-confirm left on, or a provider that does not vouch for it) must never reach one
    if (!u.email_confirmed_at) return fail('invalid', WORDS.unconfirmed);
    return { ok: true, value: { accessToken: b.access_token, user: { id: u.id, email: foldIdentity(u.email), name: u.user_metadata?.name ?? u.user_metadata?.full_name } } };
  };
  const link = async (type: LinkKind, email: string, extra: Record<string, unknown> = {}) => {
    const r = await call('/admin/generate_link', { body: { type, email, ...extra } });
    if (!r) return { fail: fail('down', WORDS.down) };
    const hash = r.body.hashed_token ?? r.body.properties?.hashed_token;
    return r.status < 300 && hash ? { hash } : { status: r.status, code: code(r.body) };
  };
  return {
    async deleteUser(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
      const r = await call(`/admin/users/${id}`, { method: 'DELETE' });
      return !!r && (r.status < 300 || r.status === 404);
    },
    async signUp(email, password, name) {
      const r = await link('signup', email, { password, data: { name } });
      if (r.fail) return r.fail;
      if (r.hash) return { ok: true, value: { tokenHash: r.hash } };
      if (/exists|registered/.test(r.code ?? '') || r.status === 422) return /weak/.test(r.code ?? '') ? fail('weak', WORDS.weak) : fail('exists', WORDS.exists);
      return fail('down', WORDS.down);
    },
    async magicLink(email) {
      let r = await link('magiclink', email), kind: LinkKind = 'magiclink';
      // no account yet: make one with a password nobody knows; the person signs in by link, or sets a password later
      if (!r.fail && !r.hash && (r.status === 404 || /not_found/.test(r.code ?? ''))) { kind = 'signup'; r = await link('signup', email, { password: `${crypto.randomUUID()}${crypto.randomUUID()}` }); }
      if (r.fail) return r.fail;
      return r.hash ? { ok: true, value: { tokenHash: r.hash, kind } } : fail('down', WORDS.down);
    },
    async recovery(email) {
      const r = await link('recovery', email);
      if (r.fail) return r.fail;
      if (r.hash) return { ok: true, value: { tokenHash: r.hash } };
      return r.status === 404 || /not_found/.test(r.code ?? '') ? { ok: true, value: null } : fail('down', WORDS.down);
    },
    async verify(tokenHash, kind) {
      const r = await call('/verify', { body: { type: kind, token_hash: tokenHash } });
      if (!r) return fail('down', WORDS.down);
      return r.status < 300 ? session(r.body) : fail('expired', WORDS.expired);
    },
    async password(email, password) {
      const r = await call('/token?grant_type=password', { body: { email, password } });
      if (!r) return fail('down', WORDS.down);
      return r.status < 300 ? session(r.body) : r.status >= 500 ? fail('down', WORDS.down) : fail('invalid', WORDS.invalid);
    },
    async setPassword(accessToken, password) {
      const r = await call('/user', { method: 'PUT', token: accessToken, body: { password } });
      if (!r) return fail('down', WORDS.down);
      if (r.status < 300) return { ok: true, value: true };
      return /weak|same_password/.test(code(r.body)) || r.status === 422 ? fail('weak', WORDS.weak) : r.status === 401 || r.status === 403 ? fail('expired', WORDS.expired) : fail('down', WORDS.down);
    },
    googleUrl(redirectTo, challenge) {
      if (!c.google) return null;
      return `${base}/authorize?${new URLSearchParams({ provider: 'google', redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: 's256' })}`;
    },
    async exchange(authCode, verifier) {
      const r = await call('/token?grant_type=pkce', { body: { auth_code: authCode, code_verifier: verifier } });
      if (!r) return fail('down', WORDS.down);
      return r.status < 300 ? session(r.body) : fail('expired', WORDS.expired);
    }
  };
}
