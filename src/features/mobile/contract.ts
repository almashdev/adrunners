// The native app's API, version 1 (/api/m/v1). One list of routes, shared by the route handler, the contract test and the
// app (apps/adrunners-native/src/api.ts mirrors these names). Pure code: no server or database import.
//
// Auth: an opaque bearer token (32 random bytes, base64url) minted at sign-in. Only its SHA-256 lives in the database
// (app.mobile_session), so ending a session or closing the account ends the token at once. There is no JWT, so there is no
// algorithm to confuse (security checklist 8). Cookies are never read on these routes, so a page on another site cannot
// ride an advertiser's browser session into them.
import { foldIdentity } from '../../lib/identity.ts';
import { SITE_ROUTES } from './routes-site.ts';
import { ACCOUNT_ROUTES } from './routes-account.ts';
import { PARTNER_ROUTES } from './routes-partner.ts';
import { STAFF_ROUTES } from './routes-staff.ts';
import { STAFF_SALES_ROUTES } from './routes-staff-sales.ts';
import { SEO_ROUTES } from './routes-seo.ts';
import { STAFF_OPS_ROUTES } from './routes-staff-ops.ts';
import { RESULTS_ROUTES } from './routes-results.ts';
import { PAGES_ROUTES } from './routes-pages.ts';
import { GLANCE_ROUTES } from './routes-glance.ts';
import { VOICE_ROUTES } from './routes-voice.ts';

export const MOBILE_API_VERSION = 1;
/** The oldest app build this server still serves; an older app shows "Update AdRunners" (the store link). */
export const MOBILE_MIN_BUILD = 1;

export type Method = 'GET' | 'POST';
/** public: no token. member: an advertiser token. staff: a staff token (src/server/mobile/staff-auth.ts). */
export interface MobileRoute { method: Method; path: string; auth: 'member' | 'public' | 'staff'; perMinute: number; what: string }

const CORE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/meta', auth: 'public', perMinute: 60, what: 'API version, oldest supported build, support links' },
  { method: 'POST', path: '/auth/sign-in', auth: 'public', perMinute: 10, what: 'Email and password to a token' },
  { method: 'POST', path: '/auth/sign-out', auth: 'member', perMinute: 30, what: 'Ends this token' },
  { method: 'GET', path: '/me', auth: 'member', perMinute: 120, what: 'The advertiser and what needs attention' },
  { method: 'GET', path: '/bookings', auth: 'member', perMinute: 120, what: 'My slot bookings, newest first' },
  { method: 'GET', path: '/bookings/:id', auth: 'member', perMinute: 120, what: 'One slot booking by its number' },
  { method: 'GET', path: '/updates', auth: 'member', perMinute: 120, what: 'Account updates, newest first' },
  { method: 'POST', path: '/push', auth: 'member', perMinute: 20, what: 'Register this phone for alerts' },
  { method: 'POST', path: '/push/test', auth: 'member', perMinute: 5, what: 'Send a test alert to this account\'s phones' },
  { method: 'POST', path: '/push/remove', auth: 'member', perMinute: 20, what: 'Stop alerts on this phone' },
  { method: 'GET', path: '/choices', auth: 'member', perMinute: 60, what: 'Email, alert and text choices' },
  { method: 'POST', path: '/choices', auth: 'member', perMinute: 20, what: 'Save the choices' },
  { method: 'GET', path: '/terms', auth: 'member', perMinute: 60, what: 'Updated terms waiting for one tap, or none' },
  { method: 'POST', path: '/terms/accept', auth: 'member', perMinute: 20, what: 'Agree to the updated terms' },
  { method: 'GET', path: '/checks', auth: 'member', perMinute: 60, what: 'Details to fix on the account' },
  { method: 'POST', path: '/checks/fix', auth: 'member', perMinute: 20, what: 'Fix a detail, or set a warning aside for 30 days' },
  { method: 'GET', path: '/rewards', auth: 'member', perMinute: 60, what: 'Rewards: the birthday credit and its code' }
] as const;

/** REQ-094: one file of routes per area, so areas never edit the same lines. Each handler lives in src/server/mobile/<area>.ts. */
export const MOBILE_ROUTES: readonly MobileRoute[] = [...CORE_ROUTES, ...SITE_ROUTES, ...SEO_ROUTES, ...ACCOUNT_ROUTES, ...PARTNER_ROUTES, ...STAFF_ROUTES, ...STAFF_SALES_ROUTES, ...STAFF_OPS_ROUTES, ...RESULTS_ROUTES, ...PAGES_ROUTES, ...GLANCE_ROUTES, ...VOICE_ROUTES];

/** A slot booking number (AR-10001) or a uuid: letters, digits and dashes, at most 40 characters. One class, one bound: no backtracking. */
const ID = /^[A-Za-z0-9-]{1,40}$/;

/** Any other :name segment: one path piece of letters, digits, dot, underscore and dash (no slash, no dot-dot). */
const PARAM = /^(?!\.\.)[A-Za-z0-9_.-]{1,80}$/;

/** The route for a method and a path under /api/m/v1, the :id it carried and every :param by name. A trailing `*` takes the rest of the path as params.rest (it may be empty). */
export function matchRoute(method: string, path: string): { route: MobileRoute; id: string | null; params: Record<string, string> } | null {
  const segs = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segs.length === 0 || segs.length > 10) return null;
  for (const r of MOBILE_ROUTES) {
    if (r.method !== method.toUpperCase()) continue;
    const want = r.path.split('/').filter(Boolean);
    const star = want[want.length - 1] === '*';
    if (star ? segs.length < want.length - 1 : want.length !== segs.length) continue;
    let id: string | null = null, ok = true;
    const params: Record<string, string> = {};
    for (let i = 0; i < want.length; i++) {
      const w = want[i]!;
      if (w === '*') { params.rest = segs.slice(i).join('/'); break; }
      if (w === ':id') { if (!ID.test(segs[i]!)) { ok = false; break; } id = segs[i]!; params.id = id; }
      else if (w.startsWith(':')) { if (!PARAM.test(segs[i]!)) { ok = false; break; } params[w.slice(1)] = segs[i]!; }
      else if (w !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, id, params };
  }
  return null;
}

/** The token from an Authorization header: exactly 43 base64url characters (32 bytes), else null. */
export function bearerToken(h: string | null | undefined): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec((h ?? '').slice(0, 60));
  return m ? m[1]! : null;
}

export interface SignInBody { email: string; password: string; device: string; platform: 'ios' | 'android' }
/** The sign-in body, or the words to show. Lengths are capped before anything else reads them (checklist 2). */
export function readSignIn(b: unknown): { ok: true; v: SignInBody } | { ok: false; message: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const email = foldIdentity(o.email).slice(0, 254);
  const password = typeof o.password === 'string' ? o.password : '';
  if (!email || !password) return { ok: false, message: 'Enter your email address and password.' };
  if (password.length > 200) return { ok: false, message: 'That email and password do not match. Try again, or reset your password.' };
  const platform = o.platform === 'android' ? 'android' : 'ios';
  const device = typeof o.device === 'string' ? o.device.replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) : '';
  return { ok: true, v: { email, password, device: device || 'Phone', platform } };
}

export interface PushBody { token: string; platform: 'ios' | 'android'; device: string }
export function readPush(b: unknown): PushBody | null {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const token = typeof o.token === 'string' ? o.token.trim() : '';
  if (token.length < 20 || token.length > 4096 || !/^[A-Za-z0-9:_\-.\[\]]+$/.test(token)) return null;
  return { token, platform: o.platform === 'android' ? 'android' : 'ios', device: typeof o.device === 'string' ? o.device.replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) || 'Phone' : 'Phone' };
}

/** The choices a person saved on the phone: topic and channel switches (t_<topic>_<channel>), the pace and the quiet hours. Anything else is dropped. */
export function readChoices(b: unknown): Record<string, string> | null {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    if (/^t_[a-z_]{3,20}_(email|push|text)$/.test(k) && typeof v === 'boolean') { if (v) out[k] = 'on'; }
    else if (k === 'quiet_on' && typeof v === 'boolean') { if (v) out[k] = 'on'; }
    else if (k === 'cadence' && (v === 'instant' || v === 'daily' || v === 'weekly')) out[k] = v;
    else if ((k === 'quiet_from' || k === 'quiet_until') && typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) out[k] = v;
    else return null;
  }
  return out;
}
/** Fixing a detail: its code, the new value (up to 200 characters) and whether it is only set aside. */
export function readFix(b: unknown): { code: string; value: string; what: string } | null {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  if (typeof o.code !== 'string' || !/^advertiser_[a-z_]{3,30}$/.test(o.code)) return null;
  return { code: o.code, value: typeof o.value === 'string' ? o.value.trim().slice(0, 200) : '', what: o.what === 'later' ? 'later' : 'fix' };
}

/** Every answer is JSON with this shape: ok, then data or the words to show. */
export type MobileAnswer<T> = { ok: true; data: T } | { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | /** a money action needs the second step again: the app shows the words and a button to the hub sign-in */ 'step_up'; /** a view document the app draws instead of the plain error (the 404 page) */ doc?: unknown };
