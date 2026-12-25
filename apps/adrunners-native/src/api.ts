// The AdRunners API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React Native
// import, so it runs under node --test. The token is passed in; storage is session.ts's job. The transport is the kit's
// (@almash/kit/native-app/api-core); each area adds its own typed calls in src/screens/<area>/api.ts on top of `get` and `post`.
import { createClient, seg, type Answer, type ApiError } from '@almash/kit/native-app/api-core';

export const API_VERSION = 1;
export type { Answer, ApiError };

export interface Me { id: string; name: string | null; email: string; business_name: string | null; quotes_open: number; artwork_missing: number; bookings: number }
export interface Booking { number: string; status: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; artwork_status: string; own_prints: boolean; proof_status: string;
  quote_cents: number | null; tax_cents: number | null; total_cents: number | null; paid: boolean; balance_cents: number; quote_open: boolean; files: number; campaign: string | null; created_at: string; url: string }
export interface Update { code: string; title: string; number: string | null; at: string }
export interface ChoiceView { profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number };
  topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: Array<'email' | 'push' | 'text'>; on: Record<string, boolean> }> }
export interface TermsPending { audience: string; version: number; summary: string; url: string; published: string }
export interface Check { code: string; level: 'blocking' | 'warning'; title: string; text: string; field?: string; label?: string; value?: string }
export interface Rewards { on: boolean; birthday_cents: number; credits: Array<{ code: string; label: string; cents: number; ends_at: string | null; used: boolean }>; birthday: { month: number; day: number } | null }
export interface Meta { version: number; min_build: number; site: string; help: string; privacy: string; terms: string; delete_account: string }

type Fetch = Parameters<typeof createClient>[4];

export function createApi(base: string, build: number, getToken: () => Promise<string | null>, f?: Fetch, buildHeader = 'x-adrunners-build') {
  const { get, post } = createClient(base, build, buildHeader, getToken, f);
  return {
    get, post,
    meta: () => get<Meta>('/meta'),
    signIn: (email: string, password: string, platform: 'ios' | 'android', device: string) => post<{ token: string; expires_in_days: number }>('/auth/sign-in', { email, password, platform, device }),
    signOut: () => post<Record<string, never>>('/auth/sign-out', {}),
    signOutEverywhere: () => post<Record<string, never>>('/account/sign-out-everywhere', {}),
    me: () => get<Me>('/me'),
    bookings: () => get<{ rows: Booking[] }>('/bookings'),
    booking: (number: string) => get<Booking>(`/bookings/${seg(number)}`),
    updates: () => get<{ rows: Update[] }>('/updates'),
    pushRegister: (token: string, platform: 'ios' | 'android', device: string) => post<Record<string, never>>('/push', { token, platform, device }),
    pushTest: () => post<Record<string, never>>('/push/test', {}),
    pushRemove: (token: string | null) => post<Record<string, never>>('/push/remove', { token }),
    choices: () => get<ChoiceView>('/choices'),
    saveChoices: (b: Record<string, boolean | string>) => post<Record<string, never>>('/choices', b),
    terms: () => get<{ pending: TermsPending | null }>('/terms'),
    acceptTerms: (version: number) => post<Record<string, never>>('/terms/accept', { version }),
    checks: () => get<{ rows: Check[] }>('/checks'),
    fixCheck: (code: string, value: string, what: 'fix' | 'later' = 'fix') => post<Record<string, never>>('/checks/fix', { code, value, what }),
    rewards: () => get<Rewards>('/rewards')
  };
}
export type Api = ReturnType<typeof createApi>;

/** The kit screen asks for "/v" + the page path, so the home page is "/v/": the server redirects that to "/v". Ask for "/v" at once. */
export const viewUrl = (url: string): string => url.replace(/^\/v\/(?=$|\?)/, '/v');
/** The api the page screen reads with: the same client, with `viewUrl` applied to every read. */
export const withViewUrl = <A extends { get: (p: string) => unknown }>(a: A): A => ({ ...a, get: (p: string) => a.get(viewUrl(p)) });

/** Money in cents as the site shows it (CAD). */
export const money = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
/** A date such as 2026-12-15 as the site writes it, in Toronto, whatever the phone's own zone. */
export const longDate = (iso: string | null) => (iso ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(iso) ? 'UTC' : 'America/Toronto' }) : '');
