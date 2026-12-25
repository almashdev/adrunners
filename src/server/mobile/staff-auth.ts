import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { applyCheck, moneyAllowed, standing, type MoneyDecision, type StaffSession } from '@almash/kit/sso';
import { rpc } from '../db';
import { hubCheck, ROLES, type DoorStaff, type Role } from '../staff';

// Staff tokens for the native app (REQ-094, migration 0065). The hub offers browser sign-in only: the app opens the phone's
// own browser at /sso/start?app=1&challenge=<S256>, the callback makes a one-time code (60 s, used once, only its SHA-256
// stored) and sends the browser to adrunners://staff-sso?code=..., and the app trades code and verifier for a token here.
// A token is checked like the site's cookie: the database row (12 hours, not ended, staff row active, hub session not
// revoked), then the hub every 5 minutes; a hub that says "not active" ends it, a hub that is silent for 30 minutes ends it.

const sha = (v: string) => createHash('sha256').update(v).digest('hex');
/** The S256 challenge of a PKCE verifier (RFC 7636): base64url of its SHA-256. */
export const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

interface Row { staff_id: string; sid: string; role: string; session_role: string; functions: string[]; aal: string; sfa: number; mv: number; checked_at: number; exp: number }
export interface StaffToken { id: string; role: Role; aal: number; money: MoneyDecision }

/** The staff behind a staff bearer token, or null. Anything unexpected is null (fail closed). */
export async function resolveStaffToken(token: string): Promise<StaffToken | null> {
  const hash = sha(token);
  const row = await rpc<Row | null>('staff_mobile_auth', { p_hash: hash });
  if (!row || !(ROLES as readonly string[]).includes(row.role) || row.aal !== 'aal2') return null;
  let s: StaffSession = { sid: row.sid, staff_id: row.staff_id, role: row.session_role, functions: row.functions ?? [], aal: row.aal, sfa: Number(row.sfa), mv: Number(row.mv), checked_at: Number(row.checked_at), exp: Number(row.exp) };
  let st = standing(s, false);
  if (st.state === 'ended') return null;
  if (st.state === 'check') {
    const reply = await hubCheck(s);
    if (reply) {
      const next = applyCheck(s, reply);
      if (!next || !(ROLES as readonly string[]).includes(next.role)) {
        await rpc('staff_mobile_end', { p_hash: hash, p_reason: 'hub check' });
        await rpc('session_revoke', { p_sid: s.sid, p_reason: 'hub check' });
        return null;
      }
      await rpc('staff_mobile_checked', { p_hash: hash, p_role: next.role, p_functions: next.functions, p_sfa: next.sfa, p_mv: next.mv });
      s = next;
    } else {
      st = standing(s, false, undefined, false);
      if (st.state === 'ended') return null;
    }
  }
  // the role the door uses is the staff row's (the database is the authority), as on the site
  return { id: row.staff_id, role: row.role as Role, aal: 2, money: moneyAllowed(s, st) };
}

/** What the door needs from a token's staff member. */
export const doorStaff = (s: { id: string; aal: number; money: MoneyDecision }): DoorStaff & { money: MoneyDecision } => ({ id: s.id, session: { aal: s.aal >= 2 ? 'aal2' : 'aal1' }, money: s.money });

/** Trades a one-time code and its PKCE verifier for a new token. Null when the code is unknown, used, older than 60
 *  seconds, the verifier does not match, or the person's access is off. The code is spent either way. */
export async function exchangeStaffCode(code: string, verifier: string, platform: 'ios' | 'android', device: string): Promise<{ token: string; role: string } | null> {
  const token = randomBytes(32).toString('base64url');
  const r = await rpc<{ staff_id: string; role: string } | null>('staff_mobile_exchange', { p_code: sha(code), p_challenge: s256(verifier), p_token: sha(token), p_platform: platform, p_device: device });
  return r ? { token, role: r.role } : null;
}

/** The callback's half: a one-time code for a verified hub sign-in, or null when the database refused it. */
export async function newStaffCode(a: { challenge: string; staffId: string; sid: string; role: string; functions: string[]; aal: string; sfa: number; mv: number }): Promise<string | null> {
  const code = randomBytes(32).toString('base64url');
  const ok = await rpc<boolean>('staff_sso_code_create', { p_hash: sha(code), p_challenge: a.challenge, p_staff: a.staffId, p_sid: a.sid, p_role: a.role, p_functions: a.functions, p_aal: a.aal, p_sfa: a.sfa, p_mv: a.mv });
  return ok === true ? code : null;
}

export const endStaffToken = (token: string, reason: string) => rpc('staff_mobile_end', { p_hash: sha(token), p_reason: reason });
