import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the staff operations pages (/api/m/v1/staff/ops/*). Handlers: src/server/mobile/staff-ops.ts.
// The pages that read through the door (bookings, runs, distributors, ...) use the shared /staff/read and /staff/do routes; the
// routes below are only for what those cannot carry: files, the pages built from kit components and the Admin extras.
// Pure code (tests/unit/mobile-staff-ops.test.ts).
export const STAFF_OPS_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/staff/ops/ledger', auth: 'staff', perMinute: 60, what: 'One accounting view as tables (Finance and Admin; the database checks)' },
  { method: 'GET', path: '/staff/ops/ledger-export', auth: 'staff', perMinute: 20, what: 'One accounting view as a CSV or PDF file' },
  { method: 'GET', path: '/staff/ops/dispute/:did/kit', auth: 'staff', perMinute: 20, what: 'The dispute kit as a PDF' },
  { method: 'GET', path: '/staff/ops/partner/:id/flyer', auth: 'staff', perMinute: 20, what: 'A referral partner\'s QR flyer as a PDF' },
  { method: 'GET', path: '/staff/ops/artwork/:id/file', auth: 'staff', perMinute: 60, what: 'One artwork or proof file of a slot booking' },
  { method: 'GET', path: '/staff/ops/document/:id/file', auth: 'staff', perMinute: 60, what: 'One signed document (the advertising terms)' },
  { method: 'POST', path: '/staff/ops/expense-receipt', auth: 'staff', perMinute: 30, what: 'Add or replace the receipt of an expense (Finance and Admins)' },
  { method: 'GET', path: '/staff/ops/expense/:id/receipt', auth: 'staff', perMinute: 60, what: 'The receipt of an expense (Finance and Admins)' },
  { method: 'GET', path: '/staff/ops/statement/:id/file', auth: 'staff', perMinute: 60, what: 'One monthly statement of a distributor (PDF; Finance and Admins)' },
  { method: 'GET', path: '/staff/ops/distributor-document/:id/file', auth: 'staff', perMinute: 60, what: 'One document of a distributor (Operations and Admins; each opening is logged)' },
  { method: 'GET', path: '/staff/ops/print/:id/photo', auth: 'staff', perMinute: 60, what: 'The printer photo of a delivery' },
  { method: 'GET', path: '/staff/ops/route-photo/:id/file', auth: 'staff', perMinute: 240, what: 'One photo of a route (?s=1 the small copy)' },
  { method: 'GET', path: '/staff/ops/route/:id/map', auth: 'staff', perMinute: 60, what: 'The map of a route' },
  { method: 'GET', path: '/staff/ops/run-photo/:id/file', auth: 'staff', perMinute: 240, what: 'One delivery photo of a run (?s=1 the small copy)' },
  { method: 'POST', path: '/staff/ops/run-photo', auth: 'staff', perMinute: 60, what: 'Add a delivery photo to a run, or take one off (multipart, idempotency-key)' },
  { method: 'POST', path: '/staff/ops/route-map', auth: 'staff', perMinute: 20, what: 'Upload, replace or take off the map of a route' },
  { method: 'POST', path: '/staff/ops/artwork', auth: 'staff', perMinute: 40, what: 'Upload one artwork or proof file for a slot booking (multipart, idempotency-key)' },
  { method: 'POST', path: '/staff/ops/area-map', auth: 'staff', perMinute: 20, what: 'Admin: upload, replace or take off an area coverage map' },
  { method: 'POST', path: '/staff/ops/terms-publish', auth: 'staff', perMinute: 10, what: 'Admin: publish new terms and email everyone' },
  { method: 'POST', path: '/staff/ops/data-check-remind', auth: 'staff', perMinute: 20, what: 'Email an advertiser a reminder of the details to fix' },
  { method: 'GET', path: '/staff/ops/email-rules', auth: 'staff', perMinute: 30, what: 'Admin: how each staff email comes to me' },
  { method: 'POST', path: '/staff/ops/email-rule', auth: 'staff', perMinute: 30, what: 'Admin: set how one staff email comes to me' },
  { method: 'GET', path: '/staff/ops/heal', auth: 'staff', perMinute: 30, what: 'Admin: self-healing status and the fix library' },
  { method: 'POST', path: '/staff/ops/heal-act', auth: 'staff', perMinute: 30, what: 'Admin: resolve an incident, save a fix, switch a fix on or off' },
  { method: 'GET', path: '/staff/ops/agents', auth: 'staff', perMinute: 30, what: 'The agents of the staff roles: an Admin sees all their work, others what they asked (REQ-050)' },
  { method: 'POST', path: '/staff/ops/agents-act', auth: 'staff', perMinute: 30, what: 'Ask or cancel an agent; an Admin switches it, notes and runs it again (the database checks)' },
  { method: 'GET', path: '/staff/ops/reply-channels', auth: 'staff', perMinute: 30, what: 'Admin: each reply channel and the messages waiting too long (REQ-108)' },
  { method: 'GET', path: '/staff/ops/lens', auth: 'staff', perMinute: 30, what: 'Admin: Lens for the last 7 days: views, stuck clicks and where visits came from (REQ-112)' },
  { method: 'GET', path: '/staff/ops/bug-reports', auth: 'staff', perMinute: 60, what: 'Bug reports: an Admin sees every one, others their own (?id= opens one; the database checks)' },
  { method: 'GET', path: '/staff/ops/bug-report/:id/picture', auth: 'staff', perMinute: 60, what: 'One picture of a bug report (?n=)' },
  { method: 'POST', path: '/staff/ops/bug-report', auth: 'staff', perMinute: 30, what: 'Admin: set a bug report status, note and fixed-in (the database checks)' },
  { method: 'POST', path: '/staff/ops/bug-report-new', auth: 'staff', perMinute: 10, what: 'Report a problem from the app (the database checks the words and the 20 a day limit)' },
  { method: 'POST', path: '/staff/ops/bug-report-form', auth: 'staff', perMinute: 40, what: 'A picture ahead of a problem report, or the report whose pictures are there (multipart, idempotency-key)' },
  { method: 'GET', path: '/staff/ops/deck', auth: 'staff', perMinute: 30, what: 'Admin: the investor deck slides and updates' },
  { method: 'GET', path: '/staff/ops/investors', auth: 'staff', perMinute: 30, what: 'Admin: the investor document library and the people let in' },
  { method: 'POST', path: '/staff/ops/investors-act', auth: 'staff', perMinute: 30, what: 'Admin: add or change an investor, send a link, hide or show a document' },
  { method: 'POST', path: '/staff/ops/investors-file', auth: 'staff', perMinute: 10, what: 'Admin: add a document or a new version (a PDF or a link)' },
  { method: 'GET', path: '/staff/ops/investor-version/:id', auth: 'staff', perMinute: 30, what: 'Admin: a short-lived link to one document version' }
];

export const LEDGER_VIEW = /^[a-z]{1,12}$/;
/** The accounting query the app may send: a known view and valid days and account, nothing else passes. */
export function readLedgerQuery(q: URLSearchParams, isView: (v: string) => boolean, isDay: (v: string) => boolean): Record<string, string> | null {
  const view = q.get('view') ?? 'tb';
  if (!LEDGER_VIEW.test(view) || !isView(view)) return null;
  const from = q.get('from') ?? '', to = q.get('to') ?? '', account = q.get('account') ?? '';
  return { view, ...(isDay(from) ? { from } : {}), ...(isDay(to) ? { to } : {}), ...(/^\d{4}$/.test(account) ? { account } : {}) };
}

export type InvestorAct = 'save_investor' | 'send_link' | 'archive';
/** The form the kit's Admin investor functions read, built from a short JSON body. Null when the action is not known. */
export function investorForm(b: unknown): { what: InvestorAct; form: FormData } | null {
  const o = (b && typeof b === 'object' && !Array.isArray(b) ? b : null) as Record<string, unknown> | null;
  const what = o?.what;
  if (!o || (what !== 'save_investor' && what !== 'send_link' && what !== 'archive')) return null;
  const form = new FormData();
  for (const k of ['id', 'name', 'email', 'status', 'note', 'item', 'archived']) {
    const v = o[k];
    if (typeof v === 'string') form.set(k, v.slice(0, 600));
    else if (typeof v === 'boolean') form.set(k, String(v));
  }
  return { what, form };
}

const AGENT_KEYS = ['action', 'role', 'title', 'detail', 'id', 'on', 'note'] as const;
/** The body of /staff/ops/agents-act as the form the site's Agents page sends (kit deskAction reads both). */
export function agentForm(b: unknown): FormData {
  const o = (b && typeof b === 'object' && !Array.isArray(b) ? b : {}) as Record<string, unknown>, form = new FormData();
  for (const k of AGENT_KEYS) if (typeof o[k] === 'string' || typeof o[k] === 'boolean') form.set(k, String(o[k]));
  return form;
}

export type HealAct = 'resolve' | 'save_fix' | 'toggle';
export const HEAL_FN: Readonly<Record<HealAct, 'heal_resolve' | 'heal_save_fix' | 'heal_playbook_toggle'>> = { resolve: 'heal_resolve', save_fix: 'heal_save_fix', toggle: 'heal_playbook_toggle' };
/** The body of /staff/ops/heal-act as the rpc parameters the site's actions send, or null. */
export function healBody(b: unknown): { fn: (typeof HEAL_FN)[HealAct]; done: string; p: Record<string, unknown> } | null {
  const o = (b && typeof b === 'object' && !Array.isArray(b) ? b : null) as Record<string, unknown> | null;
  const what = o?.what;
  if (!o || (what !== 'resolve' && what !== 'save_fix' && what !== 'toggle')) return null;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).slice(0, 1000) : '');
  if (what === 'resolve') return { fn: HEAL_FN.resolve, done: 'Resolved.', p: { incident: s('incident'), note: s('note') } };
  if (what === 'save_fix') return { fn: HEAL_FN.save_fix, done: 'Saved to the fix library and resolved.', p: { incident: s('incident'), action: s('action') } };
  const on = o.enabled === true || o.enabled === 'true';
  return { fn: HEAL_FN.toggle, done: on ? 'Switched on.' : 'Switched off.', p: { id: s('id'), enabled: on } };
}
