'use server';

import { createHash, randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { addressKey, safeNext, verifyTurnstile } from '@almash/kit/security';
import { clientIp, foldIdentity, passwordTooLong, signupEmailProblem } from '@/lib/identity';
import { auth, WORDS } from '@/integrations/auth';
import { env } from '@/lib/env';
import { setting } from '@/lib/site-types';
import { currentAccount, endAccountSession, endAllSessions, queueAccountEmail, setStep, startAccountSession, takeStep } from '../account';
import { Refusal, rpc } from '../db';
import { siteData } from '../site';

// Every advertiser sign-in step is a server action: a rate limit per address and per email, the bot check on sign-up,
// then the auth adapter. Answers never say whether an address has an account.

export interface FormState { ok: boolean; message: string; fields?: Record<string, string> }
const EMAIL = /^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$/;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const SENT = 'If that address can sign in, a link is on its way. Check your email.';
const RESET_SENT = 'If that address has an account, a link to choose a new password is on its way.';

async function limited(scope: string, email: string, max = 8): Promise<boolean> {
  const h = await headers();
  const ip = clientIp(h);
  const key = await addressKey(ip, env.visitorSalt);
  const checks = [key ? `auth:${scope}:${key}` : null, email ? `auth:${scope}:e:${createHash('sha256').update(email).digest('hex').slice(0, 24)}` : null].filter((k): k is string => !!k);
  for (const k of checks) if ((await rpc<boolean>('rate_check', { p_key: k, p_max: max, p_window: '15 minutes' }).catch(() => false)) === false) return true;
  return false;
}
const BUSY = 'That is a lot of tries in a short time. Wait a few minutes and try again.';
const NOT_PERSON = 'We could not confirm you are a person. Tick the check again and send once more.';
/** The bot check on every public sign-in form (password, link, sign-up, reset). Open outside production without a secret. */
async function person(f: FormData): Promise<boolean> {
  const ip = clientIp(await headers());
  return verifyTurnstile({ secret: env.turnstileSecret, token: text(f, 'cf-turnstile-response', 2048) || undefined, ip: ip === 'unknown' ? null : ip, allowMissingSecret: !env.isProduction });
}
const TOO_LONG = 'Choose a password of 72 characters or fewer (fewer when it uses accents or symbols).';
const origin = async () => setting(await siteData(), 'site_origin');
const methodOn = async (key: string) => (await siteData()).settings[key] !== false;

export async function signIn(_p: FormState, f: FormData): Promise<FormState> {
  const email = foldIdentity(text(f, 'email', 254)), password = String(f.get('password') ?? '').slice(0, 200), next = safeNext(text(f, 'next', 300), '/account');
  const fields = { email };
  if (!EMAIL.test(email) || !password) return { ok: false, message: 'Add your email address and your password.', fields };
  const a = await auth();
  if (!a || !(await methodOn('signin_password'))) return { ok: false, message: WORDS.down, fields };
  if (text(f, 'website', 200)) return { ok: false, message: WORDS.invalid, fields };
  if (!(await person(f))) return { ok: false, message: NOT_PERSON, fields };
  if (await limited('in', email)) return { ok: false, message: BUSY, fields };
  const r = await a.password(email, password);
  if (!r.ok) return { ok: false, message: r.message, fields };
  try { await startAccountSession(r.value); } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : WORDS.down, fields }; }
  redirect(next);
}

export async function signUp(_p: FormState, f: FormData): Promise<FormState> {
  const email = foldIdentity(text(f, 'email', 254)), name = text(f, 'name', 120), password = String(f.get('password') ?? '').slice(0, 200);
  const fields = { email, name };
  const missing = [!name && 'your name', !EMAIL.test(email) && 'a valid email address', password.length < 10 && 'a password of at least 10 characters'].filter(Boolean);
  if (missing.length) return { ok: false, message: `Still needed: ${missing.join(', ')}.`, fields };
  if (passwordTooLong(password)) return { ok: false, message: TOO_LONG, fields };
  // look-alike letters from other scripts cannot register a second address that reads the same as someone else's
  const lookalike = signupEmailProblem(email);
  if (lookalike) return { ok: false, message: lookalike, fields };
  if (text(f, 'website', 200)) return { ok: true, message: 'Check your email for the link that confirms your address.' };
  const a = await auth();
  if (!a || !(await methodOn('signin_password'))) return { ok: false, message: WORDS.down, fields };
  if (!(await person(f))) return { ok: false, message: NOT_PERSON, fields };
  if (await limited('up', email, 5)) return { ok: false, message: BUSY, fields };
  const r = await a.signUp(email, password, name);
  if (!r.ok && r.reason !== 'exists') return { ok: false, message: r.message, fields };
  // one confirmation email per sign-up; an address that already has an account gets a sign-in link instead, and the page says the same
  const base = await origin();
  if (r.ok) await queueAccountEmail('account_confirm_email', email, { name, url: `${base}/auth/confirm?t=${r.value.tokenHash}&k=signup`, minutes: '60' }, `confirm:${r.value.tokenHash.slice(0, 24)}`);
  else { const m = await a.magicLink(email); if (m.ok) await queueAccountEmail('account_sign_in_link', email, { url: `${base}/auth/confirm?t=${m.value.tokenHash}&k=${m.value.kind}`, minutes: '60' }, `magic:${m.value.tokenHash.slice(0, 24)}`); }
  return { ok: true, message: 'Check your email for the link that confirms your address.' };
}

export async function emailLink(_p: FormState, f: FormData): Promise<FormState> {
  const email = foldIdentity(text(f, 'email', 254));
  if (!EMAIL.test(email)) return { ok: false, message: 'Add a valid email address.', fields: { email } };
  const a = await auth();
  if (!a || !(await methodOn('signin_email_link'))) return { ok: false, message: WORDS.down, fields: { email } };
  if (text(f, 'website', 200)) return { ok: true, message: SENT };
  if (!(await person(f))) return { ok: false, message: NOT_PERSON, fields: { email } };
  if (await limited('link', email, 5)) return { ok: false, message: BUSY, fields: { email } };
  const r = await a.magicLink(email);
  if (!r.ok && r.reason === 'down') return { ok: false, message: r.message, fields: { email } };
  if (r.ok) await queueAccountEmail('account_sign_in_link', email, { url: `${await origin()}/auth/confirm?t=${r.value.tokenHash}&k=${r.value.kind}&next=${encodeURIComponent(safeNext(text(f, 'next', 300), '/account'))}`, minutes: '60' }, `magic:${r.value.tokenHash.slice(0, 24)}`);
  return { ok: true, message: SENT };
}

export async function resetPassword(_p: FormState, f: FormData): Promise<FormState> {
  const email = foldIdentity(text(f, 'email', 254));
  if (!EMAIL.test(email)) return { ok: false, message: 'Add a valid email address.', fields: { email } };
  const a = await auth();
  if (!a) return { ok: false, message: WORDS.down, fields: { email } };
  if (text(f, 'website', 200)) return { ok: true, message: RESET_SENT };
  if (!(await person(f))) return { ok: false, message: NOT_PERSON, fields: { email } };
  if (await limited('reset', email, 5)) return { ok: false, message: BUSY, fields: { email } };
  const r = await a.recovery(email);
  if (!r.ok) return { ok: false, message: r.message, fields: { email } };
  if (r.value) await queueAccountEmail('account_password_reset', email, { url: `${await origin()}/auth/confirm?t=${r.value.tokenHash}&k=recovery`, minutes: '60' }, `reset:${r.value.tokenHash.slice(0, 24)}`);
  return { ok: true, message: RESET_SENT };
}

export async function newPassword(_p: FormState, f: FormData): Promise<FormState> {
  const password = String(f.get('password') ?? '').slice(0, 200);
  if (password.length < 10) return { ok: false, message: WORDS.weak };
  if (passwordTooLong(password)) return { ok: false, message: TOO_LONG };
  const a = await auth(), account = await currentAccount(), token = await takeStep('pw', true);
  if (!a || !account || !token) return { ok: false, message: WORDS.expired };
  const r = await a.setPassword(token, password);
  if (!r.ok) return { ok: false, message: r.message };
  await takeStep('pw');
  // a new password ends every other sign-in of this person: browsers and phones; this browser goes on
  await endAllSessions(account.authId, true);
  await queueAccountEmail('account_security_notice', account.email, { what: 'Your password was changed',
    when: new Date().toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }) }, `pw:${account.id}:${Math.floor(Date.now() / 60_000)}`);
  redirect('/account?saved=password');
}

export async function googleStart(f: FormData): Promise<void> {
  const a = await auth();
  const verifier = randomBytes(32).toString('base64url');
  const next = safeNext(text(f, 'next', 300), '/account');
  const url = a && (await methodOn('signin_google')) ? a.googleUrl(`${await origin()}/auth/callback?next=${encodeURIComponent(next)}`, createHash('sha256').update(verifier).digest('base64url')) : null;
  if (!url) redirect('/sign-in?why=google');
  await setStep('pkce', verifier, 10);
  redirect(url);
}

export async function signOut(): Promise<void> { await endAccountSession(); redirect('/sign-in?out=1'); }

/** Signs this person out of every browser and phone, this one too. */
export async function signOutEverywhere(): Promise<void> {
  const a = await currentAccount();
  if (a) await endAllSessions(a.authId, false);
  redirect('/sign-in?out=1');
}

export async function saveProfile(_p: FormState, f: FormData): Promise<FormState> {
  const account = await currentAccount();
  if (!account) return { ok: false, message: 'Your session ended. Sign in again.' };
  try {
    await rpc('account_update', { p_auth: account.authId, p: { name: text(f, 'name', 120), business_name: text(f, 'business_name', 160), phone: text(f, 'phone', 32) } });
    revalidatePath('/account');
    return { ok: true, message: 'Saved.' };
  } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
}

/** Forget the saved card (the next payment asks for a card again). */
export async function forgetCard(): Promise<void> {
  const a = await currentAccount();
  if (!a) redirect('/sign-in?next=/account');
  await rpc('card_forget', { p_auth: a.authId });
  revalidatePath('/account');
}

/** Delete my account: refused in plain words while a paid run is not delivered; otherwise the details are erased, the
 *  person is removed from the auth service, a goodbye email goes out and the session ends. */
export async function deleteAccount(_p: FormState, f: FormData): Promise<FormState> {
  const a = await currentAccount();
  if (!a) return { ok: false, message: 'Your session ended. Sign in again.' };
  if (await limited('delete', a.email, 5)) return { ok: false, message: BUSY };
  let gone: { email: string | null; name: string | null };
  try { gone = await rpc<{ email: string | null; name: string | null }>('account_delete', { p_auth: a.authId, p: { confirm: text(f, 'confirm', 20) } }); }
  catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not work. Try again in a moment.' }; }
  await (await auth())?.deleteUser(a.authId).catch(() => false);
  if (gone.email) await queueAccountEmail('account_deleted', gone.email, { name: gone.name ?? '' }, `deleted:${a.id}`).catch(() => undefined);
  await endAccountSession();
  redirect('/?account=deleted');
}
