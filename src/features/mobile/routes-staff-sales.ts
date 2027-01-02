import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the staff sales area (/api/m/v1): live chat, the shared phone line, the guide and the
// academy. Handlers: src/server/mobile/staff-sales.ts. Everything else the sales pages do goes through /staff/read and
// /staff/do (routes-staff.ts). Pure code (tests/unit/mobile-staff-sales.test.ts): the route list and the body readers.
export const STAFF_SALES_ROUTES: readonly MobileRoute[] = [
  { method: 'POST', path: '/staff/chat', auth: 'staff', perMinute: 240, what: 'Live chat inbox: list, read, reply, take, hand back, note, close (the kit chat staff actions)' },
  { method: 'POST', path: '/staff/inbox', auth: 'staff', perMinute: 240, what: 'The inbox: the list, one conversation, a history, who to link to, and answering by chat, email or text (kit inbox)' },
  { method: 'POST', path: '/staff/call', auth: 'staff', perMinute: 10, what: 'Place a call on the shared line from a lead or a request; answers the hub phone address' },
  { method: 'GET', path: '/staff/calls', auth: 'staff', perMinute: 60, what: 'Calls ringing now or just ended, with what is known about the number and the greeting' },
  { method: 'GET', path: '/staff/live-map', auth: 'staff', perMinute: 60, what: 'The Live map of the Visitors page (Admin and Sales): ?now=1 for who is on the site at this moment, ?since= after something new' },
  { method: 'GET', path: '/staff/gate', auth: 'staff', perMinute: 30, what: 'Whether the academy gate holds this person to the academy and the guide' },
  { method: 'GET', path: '/staff/guide', auth: 'staff', perMinute: 30, what: 'The guides for this role' },
  { method: 'GET', path: '/staff/academy', auth: 'staff', perMinute: 60, what: 'The academy: paths and sections with this person\'s progress' },
  { method: 'GET', path: '/staff/academy/:slug', auth: 'staff', perMinute: 60, what: 'One academy section: lessons and quiz' },
  { method: 'POST', path: '/staff/academy/quiz', auth: 'staff', perMinute: 20, what: 'Send quiz answers for a section' },
  { method: 'POST', path: '/staff/academy/seen', auth: 'staff', perMinute: 60, what: 'Mark a lesson as read' },
  { method: 'GET', path: '/staff/academy-setup', auth: 'staff', perMinute: 30, what: 'Academy setup (Admin): settings, progress, lessons and questions' },
  { method: 'POST', path: '/staff/academy-setup', auth: 'staff', perMinute: 30, what: 'Save one academy setup change (Admin)' }
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CHAT_ACTIONS = ['inbox', 'counts', 'thread', 'reply', 'take', 'release', 'note', 'typing', 'close', 'reopen'] as const;
const CHAT_FILTERS = ['open', 'waiting', 'mine', 'closed'];
const obj = (b: unknown): Record<string, unknown> | null => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : null);

/** The chat body the kit's staffAction reads: a known action, a uuid, a text of at most 2000 characters. Anything else is null. */
export function readChatBody(b: unknown): Record<string, unknown> | null {
  const o = obj(b);
  if (!o || typeof o.action !== 'string' || !(CHAT_ACTIONS as readonly string[]).includes(o.action)) return null;
  const out: Record<string, unknown> = { action: o.action };
  if (o.id !== undefined && o.id !== null) { if (typeof o.id !== 'string' || !UUID.test(o.id)) return null; out.id = o.id; }
  if (o.body !== undefined && o.body !== null) { if (typeof o.body !== 'string') return null; out.body = o.body.slice(0, 2000); }
  if (o.status !== undefined && o.status !== null) { if (typeof o.status !== 'string' || !CHAT_FILTERS.includes(o.status)) return null; out.status = o.status; }
  if (o.after !== undefined && o.after !== null) { if (typeof o.after !== 'number' || !Number.isFinite(o.after)) return null; out.after = o.after; }
  if (o.limit !== undefined && o.limit !== null) { if (typeof o.limit !== 'number' || !Number.isFinite(o.limit)) return null; out.limit = Math.min(100, Math.max(1, Math.floor(o.limit))); }
  if (['reply', 'note', 'take', 'release', 'close', 'reopen', 'typing', 'thread'].includes(o.action) && !out.id) return null;
  if ((o.action === 'reply' || o.action === 'note') && !(typeof out.body === 'string' && out.body.trim())) return null;
  return out;
}

/** The inbox body: what the site's page sends. The kit keeps only the fields it knows and the database decides the rest. */
export function readInboxBody(b: unknown): Record<string, unknown> | null {
  const o = obj(b);
  return o && (o.action === 'read' || o.action === 'do' || o.action === 'email') ? o : null;
}

/** The call body: a lead or a slot request and its uuid. */
export function readCallBody(b: unknown): { kind: 'lead' | 'booking' | 'call'; id: string } | null {
  const o = obj(b);
  return o && (o.kind === 'lead' || o.kind === 'booking' || o.kind === 'call') && typeof o.id === 'string' && UUID.test(o.id) ? { kind: o.kind, id: o.id } : null;
}

/** A flat body of plain values as the form fields the kit's parsers read (`parseQuiz`, `parseAdminChange`): at most 40 keys. */
export function readFormBody(b: unknown, maxText = 8000): Record<string, string> | null {
  const o = obj(b);
  if (!o) return null;
  const e = Object.entries(o);
  if (e.length > 40) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of e) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(k)) return null;
    if (typeof v === 'string') out[k] = v.slice(0, maxText);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = String(v);
    else if (typeof v === 'boolean') { if (v) out[k] = 'on'; }
    else return null;
  }
  return out;
}

/** The quiz body: a section slug and one answer number per question, as the form's q0, q1, ... fields. */
export function readQuizBody(b: unknown): Record<string, string> | null {
  const o = obj(b);
  if (!o || typeof o.slug !== 'string' || !Array.isArray(o.answers) || o.answers.length > 200) return null;
  const f: Record<string, string> = { slug: o.slug.slice(0, 80), total: String(o.answers.length) };
  for (let i = 0; i < o.answers.length; i++) { const a = o.answers[i]; if (typeof a !== 'number' || !Number.isInteger(a) || a < 0 || a > 99) return null; f[`q${i}`] = String(a); }
  return f;
}
