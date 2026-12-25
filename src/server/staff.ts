import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { signRequest } from '@almash/kit/internal';
import { clearSharedReads } from '@almash/kit/db';
import { applyCheck, cookieName, HubKeys, moneyAllowed, open, seal, setCookieHeader, standing, type CheckReply, type MoneyDecision, type StaffSession } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';
import { rpc } from './db';

// Staff sessions (kit sso). Staff sign in at the Almash hub with two steps; this app holds a signed cookie for 12
// hours, asks the hub every 5 minutes whether the person is still active, and checks its own revoked list and the
// staff row on every request, so suspending a person ends access at once.

export const ROLES = ['admin', 'sales', 'ops', 'finance'] as const;
export type Role = (typeof ROLES)[number];
/** Hub role names to this business's roles. An unknown role is no access, never a default. */
export const HUB_ROLE_MAP: Record<string, Role> = { admin: 'admin', sales: 'sales', ops: 'ops', operations: 'ops', finance: 'finance' };
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', sales: 'Sales', ops: 'Operations', finance: 'Finance' };

let keys: HubKeys | null = null;
export const hubKeys = (): HubKeys => (keys ??= new HubKeys(env.hubInternalUrl));

/** A signed server-to-server call to the hub on its internal address. Null when the hub cannot be reached. */
export async function hubPost(path: string, body: unknown): Promise<unknown | null> {
  const r = await hubAsk(path, body);
  return r && r.status >= 200 && r.status < 300 ? r.body : null;
}
/** The same call with the hub's status, for callers that must tell a refusal from no answer. Null: no answer. */
export async function hubAsk(path: string, body: unknown): Promise<{ status: number; body: unknown } | null> {
  const text = JSON.stringify(body);
  const { id, secret } = env.bizKey;
  if (!id || !secret || !env.hubInternalUrl) return null;
  try {
    const r = await fetch(env.hubInternalUrl.replace(/\/$/, '') + path, { method: 'POST', body: text, signal: AbortSignal.timeout(4000), cache: 'no-store',
      headers: { 'content-type': 'application/json', ...signRequest({ keyId: id, secret, method: 'POST', pathAndQuery: path, body: text }) } });
    return { status: r.status, body: await r.json().catch(() => null) };
  } catch { return null; }
}

/** The hub's word on a session (every 5 minutes of use), with its role in this business's words; null when the hub did not answer. */
export async function hubCheck(s: Pick<StaffSession, 'sid' | 'staff_id'>): Promise<CheckReply | null> {
  const r = (await hubPost('/internal/v1/sso/check', { sid: s.sid, staff_id: s.staff_id })) as (CheckReply & { data?: CheckReply }) | null;
  const reply = r?.data ?? r;   // the hub answers in its { data } envelope
  return reply && (reply.role ? { ...reply, role: HUB_ROLE_MAP[reply.role] ?? reply.role } : reply);
}

/** `money`: may this session approve, send or record money now (kit moneyAllowed: the second step within 15 minutes, the hub reachable). */
export interface Staff { id: string; role: Role; session: StaffSession; money: MoneyDecision }
export type SessionState = { staff: Staff; refreshed: string | null } | { staff: null; refreshed: null };

/** Reads and checks the session. `refreshed` is a new cookie value when the hub check moved the session on. */
export async function readSession(cookieValue: string | undefined): Promise<SessionState> {
  const none: SessionState = { staff: null, refreshed: null };
  if (!env.sessionSecret) return none;
  let s = await open(cookieValue, env.sessionSecret);
  if (!s || !(ROLES as readonly string[]).includes(s.role)) return none;
  if (await rpc<boolean>('session_revoked', { p_sid: s.sid, p_staff: s.staff_id, p_checked: s.checked_at })) return none;
  let st = standing(s, false);
  let refreshed: string | null = null;
  if (st.state === 'check') {
    const reply = await hubCheck(s);
    if (reply) {
      const next = applyCheck(s, reply);
      if (!next) { await rpc('session_revoke', { p_sid: s.sid, p_reason: 'hub check' }); return none; }
      s = next; refreshed = await seal(s, env.sessionSecret);
    } else {
      st = standing(s, false, undefined, false);
      if (st.state === 'ended') return none;
    }
  } else if (st.state === 'ended') return none;
  return { staff: { id: s.staff_id, role: s.role as Role, session: s, money: moneyAllowed(s, st) }, refreshed };
}

export const currentStaff = cache(async (): Promise<Staff | null> => (await readSession((await cookies()).get(cookieName(SLUG))?.value)).staff);

export async function requireStaff(next = '/staff'): Promise<Staff> {
  const staff = await currentStaff();
  if (!staff) redirect(`/sso/start?next=${encodeURIComponent(next)}`);
  return staff;
}

/** What the door needs: the staff id and the session's assurance level (a site session or a native app token). */
export type DoorStaff = { id: string; session: { aal: string } };
export type DoorCall = 'admin_read' | 'admin_do' | 'staff_read' | 'staff_do' | 'ops_read' | 'ops_do';
/** The one way to staff data: app.door decides from the staff row and the session's assurance level. */
export const door = async <T = unknown>(staff: DoorStaff, call: DoorCall, name: string, p: Record<string, unknown> = {}): Promise<T> => {
  const r = await rpc<T>('door', { p_staff: staff.id, p_aal: staff.session.aal, p_call: call, p_name: name, p });
  if (call.endsWith('_do')) clearSharedReads();   // what a save changed is read again by the next visitor
  return r;
};

export const sessionCookie = (value: string) => setCookieHeader(SLUG, value);
