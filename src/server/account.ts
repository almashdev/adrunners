import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { AuthSession } from '@/integrations/auth';
import { buildEmail, type EmailCode } from '@/emails/catalogue';
import { env } from '@/lib/env';
import type { Owed } from '@/features/pay/owed-rows';
import type { Told } from '@/features/pay/transfer-words';
import { emailSite, setting } from '@/lib/site-types';
import { rpc } from './db';
import { constantTimeEqual } from './request';
import { siteData } from './site';

// Advertiser accounts. The auth service proves who the person is; this app then keeps its own signed cookie for 30
// days (HttpOnly, SameSite=Lax) holding only the account id, and reads the account from the database on every
// request, so closing an account ends access at once. No token of the auth service is kept in the browser.

export const ACCOUNT_COOKIE = 'adr_account';
const DAYS = 30;
const sign = (payload: string) => createHmac('sha256', env.sessionSecret).update(`account|${payload}`).digest('base64url');
const secure = () => (env.raw('APP_URL') || '').startsWith('https://');

export function sealAccount(authId: string, session: number, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ u: authId, n: session, x: Math.floor(now / 1000) + DAYS * 86400 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
/** Reads the signed cookie. `accountFrom` below also checks that its session has not been ended. */
export function openAccount(value: string | undefined, now = Date.now()): { id: string; session: number } | null {
  if (!value || !env.sessionSecret) return null;
  const [payload, mac] = value.split('.');
  if (!payload || !mac || !constantTimeEqual(sign(payload), mac)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { u?: unknown; x?: unknown; n?: unknown };
    return typeof p.u === 'string' && /^[0-9a-f-]{36}$/i.test(p.u) && typeof p.x === 'number' && p.x * 1000 > now ? { id: p.u, session: typeof p.n === 'number' ? p.n : 0 } : null;
  } catch { return null; }
}
/** The signed-in advertiser's id: a good cookie whose session was not ended (a new password, "Sign out everywhere", a closed account). */
export async function accountFrom(value: string | undefined): Promise<string | null> {
  const c = openAccount(value);
  return c && (await rpc<number | null>('account_session', { p_auth: c.id })) === c.session ? c.id : null;
}

export interface RewardStatus { runs: number; bp: number; next_runs: number | null; next_bp: number | null }
export interface AccountFile { id: string; label: string | null; content_type: string; bytes: number; created_at: string }
export interface AccountBooking { id: string; number: string; status: string; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null
  estimate_cents: number | null; artwork_status: string; own_prints: boolean; token: string; files: AccountFile[]
  quote_cents: number | null; tax_cents: number | null; quote_expires_at: string | null; paid_at: string | null; proof_status: string; campaign: string | null; balance_cents: number; money: string | null }
/** An invoice and a gift card (0196), as the account page, the private page and the staff page read them. */
export interface Invoice { number: string; token: string; status: 'draft' | 'open' | 'paid' | 'void'; bill_to: string; contact_name: string | null; email: string | null; address: string | null; note: string | null; subtotal_cents: number; tax_cents: number; tax_rate_bp: number; total_cents: number; paid_cents: number; owed_cents: number
  due_on: string | null; late: boolean; created_at: string; sent_at: string | null; reminded_at: string | null; paid_at: string | null; voided_at: string | null; void_reason: string | null; etransfer: Told | null; lines: Array<{ label: string; quantity: number; unit_cents: number; cents: number }> }
export interface Gift { number: string; status: 'waiting' | 'active' | 'closed'; held: boolean; amount_cents: number; balance_cents: number; owed_cents: number; buyer_name: string; to_name: string | null; message: string | null; send_on: string | null; created_at: string; activated_at: string | null; closed_at: string | null; etransfer: Told | null }
export interface AccountGift extends Gift { mine: boolean; token: string | null; code: string | null }
export interface GiftPage extends Gift { token: string; to_email: string | null; code: string | null; moves: Array<{ at: string; kind: 'load' | 'use' | 'back' | 'out'; cents: number; left_cents: number }> }
export interface Account { authId: string; id: string; email: string; name: string | null; business_name: string | null; phone: string | null; bookings: AccountBooking[]; notices: Array<{ code: string; at: string; number: string | null }>
  saved_card: { brand: string | null; last4: string | null } | null; documents: Array<{ id: string; kind: string; subject: string; created_at: string }>; promos: Array<{ code: string; label: string; ends_at: string | null }>
  rewards: RewardStatus | null; owed: Owed[]; invoices: Array<Omit<Invoice, 'lines' | 'reminded_at'>>; gift_cards: AccountGift[] }

export const currentAccount = cache(async (): Promise<Account | null> => {
  const authId = await accountFrom((await cookies()).get(ACCOUNT_COOKIE)?.value);
  if (!authId) return null;
  const data = await rpc<Omit<Account, 'authId'> | null>('account_data', { p_auth: authId });
  return data ? { ...data, authId } : null;
});

export async function requireAccount(next = '/account'): Promise<Account> {
  const a = await currentAccount();
  if (!a) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return a;
}

export async function queueAccountEmail(code: EmailCode, to: string, vars: Record<string, string | undefined>, dedupe: string): Promise<void> {
  const site = await siteData();
  const mail = buildEmail(code, vars, emailSite(site));
  await rpc('email_queue', { p_to: to, p_code: code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: dedupe });
}

async function setAccountCookie(authId: string): Promise<void> {
  const session = (await rpc<number | null>('account_session', { p_auth: authId })) ?? 0;
  (await cookies()).set(ACCOUNT_COOKIE, sealAccount(authId, session), { httpOnly: true, sameSite: 'lax', secure: secure(), path: '/', maxAge: DAYS * 86400 });
}
/** Ends every sign-in of this person, on the website and in the app; `keep` gives this browser a new one. */
export async function endAllSessions(authId: string, keep: boolean): Promise<void> {
  await rpc('mobile_sessions_end_all', { p_auth: authId });
  if (keep) await setAccountCookie(authId); else await endAccountSession();
}

/** A security email goes to every address that proved it opens this account (two after accounts were joined) and names them. Never to one that was only typed. */
export async function securityNotice(authId: string, vars: Record<string, string | undefined>, dedupe: string): Promise<void> {
  const to = (await rpc<string[] | null>('account_proven', { p_auth: authId })) ?? [];
  for (const [i, address] of to.entries()) await queueAccountEmail('account_security_notice', address, { ...vars, sign_ins: to.length > 1 ? to.join(' and ') : undefined }, i ? `${dedupe}:${i + 1}` : dedupe);
}

/** Tells the advertiser of a sign-in from a device the account never used (0189). The first device of an account says nothing. It never stops a sign-in. */
export async function noteDevice(authId: string, device: string, platform: 'ios' | 'android' | null = null): Promise<void> {
  try {
    const d = await rpc<{ id: string; device: string; at: string } | null>('account_device_seen', { p_auth: authId, p_device: device.slice(0, 400), p_platform: platform });
    if (!d) return;
    await securityNotice(authId, { what: `A new sign-in with ${d.device}`, url: `${setting(await siteData(), 'site_origin')}/account#details`,
      when: new Date(d.at).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }) }, `device:${d.id}:${createHash('sha256').update(d.device).digest('hex').slice(0, 16)}:${d.at.slice(0, 16)}`);
  } catch (e) { console.error(`device note failed: ${e instanceof Error ? e.name : 'error'}`); }
}

/** After the auth service proved the person: link or make the account, set the cookie. Throws a Refusal when the account is closed. */
export async function startAccountSession(s: AuthSession): Promise<{ isNew: boolean }> {
  const a = await rpc<{ id: string; new: boolean; name: string | null; auth: string }>('advertiser_link', { p_auth: s.user.id, p_email: s.user.email, p_name: s.user.name ?? null });
  // after two accounts were joined, the second sign-in opens the one that was kept
  if (s.firstProof) await rpc('mobile_sessions_end_all', { p_auth: a.auth });
  await setAccountCookie(a.auth);
  if (a.new) {
    const site = await siteData();
    await queueAccountEmail('advertiser_account_created', s.user.email, { name: a.name ?? s.user.name ?? '', url: `${setting(site, 'site_origin')}/account` }, `acct:${a.id}`);
  }
  await noteDevice(a.auth, (await headers()).get('user-agent') ?? '');
  return { isNew: a.new };
}

export async function endAccountSession(): Promise<void> { (await cookies()).delete(ACCOUNT_COOKIE); }

// A short-lived cookie that carries one value between two steps of a flow (the new-password step, the Google step).
const stepName = (k: string) => `adr_step_${k}`;
export async function setStep(kind: 'pw' | 'pkce', value: string, minutes = 15): Promise<void> {
  const payload = Buffer.from(JSON.stringify({ v: value, x: Date.now() + minutes * 60_000 })).toString('base64url');
  (await cookies()).set(stepName(kind), `${payload}.${sign(`${kind}|${payload}`)}`, { httpOnly: true, sameSite: 'lax', secure: secure(), path: '/', maxAge: minutes * 60 });
}
export async function takeStep(kind: 'pw' | 'pkce', keep = false): Promise<string | null> {
  const jar = await cookies();
  const [payload, mac] = (jar.get(stepName(kind))?.value ?? '').split('.');
  if (!keep) jar.delete(stepName(kind));
  if (!payload || !mac || !constantTimeEqual(sign(`${kind}|${payload}`), mac)) return null;
  try { const p = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { v: string; x: number }; return p.x > Date.now() ? p.v : null; } catch { return null; }
}
