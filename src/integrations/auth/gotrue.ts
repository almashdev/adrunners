import { foldIdentity } from '@/lib/identity';
import { fail, WORDS, type AuthAdapter, type AuthResult, type AuthSession, type LinkKind } from './types';

// The real adapter: the business's own auth service (the GoTrue API of the slim self-hosted Supabase set), reached
// from the server only. One-time tokens are made with the service key and sent in AdRunners' own emails; the auth
// service sends no email itself. No token and no password is ever logged.
export interface GoTrueConfig { url: string; /** the address a browser can open, for the Google link only */ publicUrl: string; serviceKey: string; google: boolean }
interface UserJson { id?: string; email?: string; email_confirmed_at?: string | null; confirmed_at?: string | null; user_metadata?: { name?: string; full_name?: string } }
interface Body { access_token?: string; user?: UserJson; hashed_token?: string; verification_type?: string; properties?: { hashed_token?: string; verification_type?: string }; error_code?: string; code?: number | string; msg?: string; error?: string; error_description?: string }

/** A password nobody knows, within the 72 bytes the auth service takes. */
const randomPassword = () => `Aa1-${crypto.randomUUID()}${crypto.randomUUID()}`.slice(0, 72);
// How long before the answer the address was confirmed, for it to have been confirmed by this very sign-in. A link is confirmed
// inside the call itself (at most 8 s); Google confirms in the browser, before the code is traded (our step cookie lives 10 minutes).
const LINK_MS = 15_000, GOOGLE_MS = 10 * 60_000;

export function goTrue(c: GoTrueConfig, f: typeof fetch = fetch): AuthAdapter {
  const base = c.url.replace(/\/$/, '');
  const call = async (path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<{ status: number; at: number; body: Body } | null> => {
    try {
      const r = await f(base + path, { method: init.method ?? 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000),
        headers: { 'content-type': 'application/json', apikey: c.serviceKey, authorization: `Bearer ${init.token ?? c.serviceKey}` }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
      return { status: r.status, at: Date.parse(r.headers.get('date') ?? '') || Date.now(), body: ((await r.json().catch(() => ({}))) ?? {}) as Body };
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
  // The address was unconfirmed until this sign-in when its confirmation is as old as the answer (both times are the auth service's
  // own clock). Its password was then set by someone who had not proven the address: it is replaced before anyone is signed in.
  const proven = async (r: { at: number; body: Body }, within: number): Promise<AuthResult<AuthSession>> => {
    const s = session(r.body);
    if (!s.ok || r.at - Date.parse(r.body.user!.email_confirmed_at!) > within) return s;
    for (let i = 0; i < 2; i++) if ((await setPassword(s.value.accessToken, randomPassword())).ok) return { ok: true, value: { ...s.value, firstProof: true } };
    return fail('down', WORDS.down);
  };
  const setPassword = async (accessToken: string, password: string): Promise<AuthResult<true>> => {
    const r = await call('/user', { method: 'PUT', token: accessToken, body: { password } });
    if (!r) return fail('down', WORDS.down);
    if (r.status < 300) return { ok: true, value: true };
    return /weak|same_password/.test(code(r.body)) || r.status === 422 ? fail('weak', WORDS.weak) : r.status === 401 || r.status === 403 ? fail('expired', WORDS.expired) : fail('down', WORDS.down);
  };
  const link = async (type: LinkKind, email: string, extra: Record<string, unknown> = {}) => {
    const r = await call('/admin/generate_link', { body: { type, email, ...extra } });
    if (!r) return { fail: fail('down', WORDS.down) };
    const hash = r.body.hashed_token ?? r.body.properties?.hashed_token;
    return r.status < 300 && hash ? { hash, made: (r.body.verification_type ?? r.body.properties?.verification_type) === 'signup' } : { status: r.status, code: code(r.body) };
  };
  return {
    async deleteUser(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
      const r = await call(`/admin/users/${id}`, { method: 'DELETE' });
      return !!r && (r.status < 300 || r.status === 404);
    },
    async signUp(email, name) {
      // no password from the form: the service keeps the first one it was given, so a stranger who signed up first would keep theirs
      const r = await link('signup', email, { password: randomPassword(), data: { name } });
      if (r.fail) return r.fail;
      if (r.hash) return { ok: true, value: { tokenHash: r.hash } };
      if (/exists|registered/.test(r.code ?? '') || r.status === 422) return fail('exists', WORDS.exists);
      return fail('down', WORDS.down);
    },
    async magicLink(email) {
      let r = await link('magiclink', email), kind: LinkKind = 'magiclink';
      // no account yet: make one with a password nobody knows; the person signs in by link, or sets a password later
      if (!r.fail && !r.hash && (r.status === 404 || /not_found/.test(r.code ?? ''))) { kind = 'signup'; r = await link('signup', email, { password: randomPassword() }); }
      // the auth service may have made the account itself: its token is then a sign-up token, and works as nothing else
      if (r.made) kind = 'signup';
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
      return r.status >= 300 ? fail('expired', WORDS.expired) : proven(r, LINK_MS);
    },
    async password(email, password) {
      const r = await call('/token?grant_type=password', { body: { email, password } });
      if (!r) return fail('down', WORDS.down);
      return r.status < 300 ? session(r.body) : r.status >= 500 ? fail('down', WORDS.down) : fail('invalid', WORDS.invalid);
    },
    setPassword,
    googleUrl(redirectTo, challenge) {
      if (!c.google) return null;
      return `${c.publicUrl}/authorize?${new URLSearchParams({ provider: 'google', redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: 's256' })}`;
    },
    async exchange(authCode, verifier) {
      const r = await call('/token?grant_type=pkce', { body: { auth_code: authCode, code_verifier: verifier } });
      if (!r) return fail('down', WORDS.down);
      return r.status < 300 ? proven(r, GOOGLE_MS) : fail('expired', WORDS.expired);
    }
  };
}
