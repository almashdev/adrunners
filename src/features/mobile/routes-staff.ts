import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the staff area (/api/m/v1). Handlers: src/server/mobile/staff.ts, the token: staff-auth.ts.
// Pure code (tests/unit/mobile-staff.test.ts): the route list, the door allowlist and the body readers.
export const STAFF_ROUTES: readonly MobileRoute[] = [
  { method: 'POST', path: '/staff/sign-in', auth: 'public', perMinute: 10, what: 'Trade the one-time sign-in code and its verifier for a staff token' },
  { method: 'POST', path: '/staff/sign-out', auth: 'staff', perMinute: 30, what: 'End this staff token' },
  { method: 'GET', path: '/staff/me', auth: 'staff', perMinute: 120, what: 'The staff member, the role and the menu for the role' },
  { method: 'GET', path: '/staff/overview', auth: 'staff', perMinute: 60, what: 'Staff home: counts, next runs, To do, alerts and the hub numbers' },
  { method: 'GET', path: '/staff/live', auth: 'staff', perMinute: 60, what: 'Live topic versions, polled while a staff screen is open' },
  { method: 'POST', path: '/staff/seen', auth: 'staff', perMinute: 120, what: 'The page this person opened: their alerts that point at it are read' },
  { method: 'POST', path: '/staff/read', auth: 'staff', perMinute: 120, what: 'One staff read through the door (allowlisted names only)' },
  { method: 'POST', path: '/staff/do', auth: 'staff', perMinute: 30, what: 'One staff write through the same action list as the site' }
];

export type DoorRead = 'admin_read' | 'staff_read' | 'ops_read';
/** Every door read the app may ask for, with its call kind. The database still decides who may (app.door). Left out on
 *  purpose: staff_read:export (a full data export stays on the site, where it is audited as an export) and
 *  staff_read:call_target (it returns a phone number; calls go through the hub phone, never through the app's API). */
export const STAFF_READS: Readonly<Record<string, DoorRead>> = Object.fromEntries([
  ...['settings', 'files_past', 'program_terms', 'staff_pages', 'terms'].map((n) => [n, 'admin_read'] as const),
  ...['routes', 'route', 'outreach'].map((n) => [n, 'ops_read'] as const),
  ...['accounting', 'advertiser', 'advertisers', 'alerts', 'answer_batch', 'approvals', 'artwork', 'bank_receipts', 'booking', 'booking_results', 'bookings', 'call_bookings', 'calls', 'changes', 'data_checks', 'desk', 'dispute_kit', 'disputes',
    'distributor', 'distributor_bank', 'distributors', 'evidence', 'gift_cards', 'incidents', 'industries', 'invoice', 'invoices', 'jump', 'leads', 'logs', 'my_tips', 'nav_counts', 'notify', 'orders', 'overview', 'payout_run', 'statements', 'expenses', 'finance_overview', 'places', 'print_order', 'print_orders', 'promo_calendar', 'promos', 'quote_preview',
    'reconciliation', 'referral_partner', 'referral_partners', 'release_seen', 'reviews', 'results', 'run', 'runs', 'runs_plan', 'seo', 'sign_doc', 'sign_docs', 'social', 'sourcing', 'supplier_bills', 'suppliers', 'terms_pending', 'thread', 'threads', 'tips', 'todos',
    'unanswered', 'versions', 'visitors', 'waitlist', 'whoami'].map((n) => [n, 'staff_read'] as const)
]);

/** Writes that are not in the site's form action list (src/server/staff-act.ts ACTIONS) but that staff pages make. */
export const STAFF_EXTRA_WRITES = ['refund_ask', 'refund_decide', 'refund_retry', 'side_refund_ask', 'bank_lines_add', 'notify_save', 'terms_accept', 'release_seen_mark', 'sign_doc_act', 'lead_email', 'answer_batch'] as const;

export type Prim = string | number | boolean | null;
/** `{ name, p }` for /staff/read and /staff/do: a short snake_case name and a flat object of at most 60 plain values. Strings
 *  are cut at `maxText` characters. Null when anything else arrives (nested objects, arrays, long keys). */
export function readDoorBody(b: unknown, maxText = 4000): { name: string; p: Record<string, Prim> } | null {
  const o = (b && typeof b === 'object' && !Array.isArray(b) ? b : null) as Record<string, unknown> | null;
  if (!o || typeof o.name !== 'string' || !/^[a-z][a-z_]{1,39}$/.test(o.name)) return null;
  const raw = o.p ?? {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 60) return null;
  const p: Record<string, Prim> = {};
  for (const [k, v] of entries) {
    if (!/^[a-z][a-z0-9_]{0,59}$/.test(k)) return null;
    if (v === null || typeof v === 'boolean') p[k] = v;
    else if (typeof v === 'number') { if (!Number.isFinite(v)) return null; p[k] = v; }
    else if (typeof v === 'string') p[k] = v.slice(0, maxText);
    else return null;
  }
  return { name: o.name, p };
}

/** A PKCE value (RFC 7636): the verifier is 43 to 128 unreserved characters, the S256 challenge and the one-time code 43. */
export const VERIFIER = /^[A-Za-z0-9_~.-]{43,128}$/;
export const B64U43 = /^[A-Za-z0-9_-]{43}$/;
export interface StaffSignIn { code: string; verifier: string; platform: 'ios' | 'android'; device: string }
export function readStaffSignIn(b: unknown): StaffSignIn | null {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  if (typeof o.code !== 'string' || !B64U43.test(o.code) || typeof o.verifier !== 'string' || !VERIFIER.test(o.verifier)) return null;
  const device = typeof o.device === 'string' ? o.device.replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) : '';
  return { code: o.code, verifier: o.verifier, platform: o.platform === 'android' ? 'android' : 'ios', device: device || 'Phone' };
}

/** The universal link the browser is sent back to after the hub sign-in: https://<site>/app/staff-callback (an iOS universal link and an
 *  Android App Link, so only this app can claim it; a phone without the app shows a plain page). */
export const staffSsoReturn = (origin: string, q: { code: string } | { error: string }) =>
  `${origin.replace(/\/+$/, '')}/app/staff-callback?${'code' in q ? `code=${encodeURIComponent(q.code)}` : `error=${encodeURIComponent(q.error)}`}`;
/** The short cookie that marks a browser sign-in as started by the app: `<state>.<challenge>`. */
export const appFlowCookieName = (slug: string) => `__Host-${slug.replace(/[^a-z0-9]/gi, '')}_sso_app`;
export function readAppFlowCookie(value: string | undefined, state: string | null, eq: (a: string, b: string) => boolean): string | null {
  if (!value || !state) return null;
  const [s, challenge, extra] = value.split('.');
  return s && challenge && extra === undefined && B64U43.test(challenge) && eq(s, state) ? challenge : null;
}
