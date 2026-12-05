// The AdRunners API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React Native
// import, so it runs under node --test. The token is passed in; storage is session.ts's job.

export const API_VERSION = 1;
export type ApiError = { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'offline' };
export type Answer<T> = { ok: true; data: T } | ApiError;

export interface Me { id: string; name: string | null; email: string; business_name: string | null; quotes_open: number; artwork_missing: number; bookings: number }
export interface Booking { number: string; status: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; artwork_status: string; proof_status: string;
  quote_cents: number | null; tax_cents: number | null; total_cents: number | null; paid: boolean; balance_cents: number; quote_open: boolean; files: number; campaign: string | null; created_at: string; url: string }
export interface Update { code: string; title: string; number: string | null; at: string }
export interface ChoiceView { profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number };
  topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: Array<'email' | 'push' | 'text'>; on: Record<string, boolean> }> }
export interface TermsPending { audience: string; version: number; summary: string; url: string; published: string }
export interface Check { code: string; level: 'blocking' | 'warning'; title: string; text: string; field?: string; label?: string; value?: string }
export interface Rewards { on: boolean; birthday_cents: number; credits: Array<{ code: string; label: string; cents: number; ends_at: string | null; used: boolean }>; birthday: { month: number; day: number } | null }
export interface Meta { version: number; min_build: number; site: string; help: string; privacy: string; terms: string; delete_account: string }

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;

export function createApi(base: string, build: number, getToken: () => Promise<string | null>, f: Fetch = fetch as unknown as Fetch) {
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const token = await getToken();
    const headers: Record<string, string> = { accept: 'application/json', 'x-adrunners-build': String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  const seg = (s: string) => encodeURIComponent(s);
  return {
    meta: () => call<Meta>('GET', '/meta'),
    signIn: (email: string, password: string, platform: 'ios' | 'android', device: string) => call<{ token: string; expires_in_days: number }>('POST', '/auth/sign-in', { email, password, platform, device }),
    signOut: () => call<Record<string, never>>('POST', '/auth/sign-out', {}),
    me: () => call<Me>('GET', '/me'),
    bookings: () => call<{ rows: Booking[] }>('GET', '/bookings'),
    booking: (number: string) => call<Booking>('GET', `/bookings/${seg(number)}`),
    updates: () => call<{ rows: Update[] }>('GET', '/updates'),
    pushRegister: (token: string, platform: 'ios' | 'android', device: string) => call<Record<string, never>>('POST', '/push', { token, platform, device }),
    pushTest: () => call<Record<string, never>>('POST', '/push/test', {}),
    pushRemove: (token: string | null) => call<Record<string, never>>('POST', '/push/remove', { token }),
    choices: () => call<ChoiceView>('GET', '/choices'),
    saveChoices: (body: Record<string, boolean | string>) => call<Record<string, never>>('POST', '/choices', body),
    terms: () => call<{ pending: TermsPending | null }>('GET', '/terms'),
    acceptTerms: (version: number) => call<Record<string, never>>('POST', '/terms/accept', { version }),
    checks: () => call<{ rows: Check[] }>('GET', '/checks'),
    fixCheck: (code: string, value: string, what: 'fix' | 'later' = 'fix') => call<Record<string, never>>('POST', '/checks/fix', { code, value, what }),
    rewards: () => call<Rewards>('GET', '/rewards')
  };
}
export type Api = ReturnType<typeof createApi>;

/** Money in cents as the site shows it (CAD). */
export const money = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
/** A date such as 2026-12-15 as the site writes it, in Toronto, whatever the phone's own zone. */
export const longDate = (iso: string | null) => (iso ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(iso) ? 'UTC' : 'America/Toronto' }) : '');
