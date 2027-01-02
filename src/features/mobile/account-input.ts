// REQ-094 account area: the native app's request bodies, read and capped before anything else touches them (checklist 2).
// Pure code (no server or database import) so it runs in the unit tests. The words are the website's own.
import { amountText } from '@almash/kit/native-app/typing';
import { foldIdentity, passwordTooLong, signupEmailProblem } from '../../lib/identity.ts';
import { B64U43 } from './routes-staff.ts';

type Obj = Record<string, unknown>;
const obj = (b: unknown): Obj => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Obj) : {});
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const EMAIL = /^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$/;
/** A request link (64 hex) as every request, review and notification page reads it. */
export const REQUEST_TOKEN = /^[0-9a-f]{64}$/;
/** A pay link: URL-safe, 20 to 64 characters (kit payments isLinkToken). */
export const PAY_TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
export const TOO_LONG = 'Choose a password of 72 characters or fewer (fewer when it uses accents or symbols).';

export type Read<T> = { ok: true; v: T } | { ok: false; message: string };

export function readSignUp(b: unknown): Read<{ name: string; email: string; trap: boolean }> {
  const o = obj(b);
  const email = foldIdentity(text(o.email, 254)), name = text(o.name, 120);
  const missing = [!name && 'your name', !EMAIL.test(email) && 'a valid email address'].filter(Boolean);
  if (missing.length) return { ok: false, message: `Still needed: ${missing.join(', ')}.` };
  const lookalike = signupEmailProblem(email);
  if (lookalike) return { ok: false, message: lookalike };
  return { ok: true, v: { name, email, trap: !!text(o.website, 200) } };
}

/** An email address and the honeypot, for the sign-in link and the password reset. */
export function readEmail(b: unknown): Read<{ email: string; trap: boolean }> {
  const o = obj(b);
  const email = foldIdentity(text(o.email, 254));
  return EMAIL.test(email) ? { ok: true, v: { email, trap: !!text(o.website, 200) } } : { ok: false, message: 'Add a valid email address.' };
}

export const LINK_KINDS = ['signup', 'magiclink', 'recovery'] as const;
/** The phone's name and system, as the sign-in route reads them. */
export const readDevice = (o: Obj): { platform: 'ios' | 'android'; device: string } => ({ platform: o.platform === 'android' ? 'android' : 'ios',
  device: typeof o.device === 'string' ? o.device.replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) || 'Phone' : 'Phone' });
export function readConfirm(b: unknown): { t: string; k: (typeof LINK_KINDS)[number]; platform: 'ios' | 'android'; device: string } | null {
  const o = obj(b);
  const t = typeof o.t === 'string' ? o.t : '', k = o.k;
  return /^[A-Za-z0-9_-]{16,200}$/.test(t) && LINK_KINDS.includes(k as never) ? { t, k: k as (typeof LINK_KINDS)[number], ...readDevice(o) } : null;
}

/** The Almash login's return: the hub's one-time code and the app's PKCE verifier, 43 characters each. */
export function readAlmash(b: unknown): { code: string; verifier: string; platform: 'ios' | 'android'; device: string } | null {
  const o = obj(b), { code, verifier } = o;
  return typeof code === 'string' && B64U43.test(code) && typeof verifier === 'string' && B64U43.test(verifier) ? { code, verifier, ...readDevice(o) } : null;
}

export function readNewPassword(b: unknown): Read<{ password: string; reset: string; platform: 'ios' | 'android'; device: string }> {
  const o = obj(b);
  const password = typeof o.password === 'string' ? o.password.slice(0, 200) : '';
  const reset = typeof o.reset === 'string' && /^[A-Za-z0-9._-]{16,4000}$/.test(o.reset) ? o.reset : '';
  if (password.length < 10) return { ok: false, message: 'Choose a password of at least 10 characters.' };
  if (passwordTooLong(password)) return { ok: false, message: TOO_LONG };
  return { ok: true, v: { password, reset, ...readDevice(o) } };
}

export const readProfile = (b: unknown) => { const o = obj(b); return { name: text(o.name, 120), business_name: text(o.business_name, 160), phone: text(o.phone, 32) }; };
export const readDelete = (b: unknown): string => text(obj(b).confirm, 20);

export interface PayStart { signer: string; consent: boolean; saved: boolean; keepCard: boolean }
export function readPayStart(b: unknown): Read<PayStart> {
  const o = obj(b);
  const signer = text(o.signer, 120).replace(/\s+/g, ' ');
  if (signer.length < 2) return { ok: false, message: 'Type your full name to sign the advertising terms.' };
  if (o.consent !== true) return { ok: false, message: 'Tick the box to sign the advertising terms electronically.' };
  return { ok: true, v: { signer, consent: true, saved: o.saved === true, keepCard: o.keep_card === true } };
}
export const readPromo = (b: unknown): { code: string; remove: boolean } => { const o = obj(b); return { code: text(o.code, 30), remove: o.remove === true }; };
export const CHANGE_KINDS = ['move_run', 'extra_run', 'cancel', 'other', 'new_quote'] as const;
export function readChange(b: unknown): { kind: string; run_id: string | null; note: string } | null {
  const o = obj(b);
  if (!CHANGE_KINDS.includes(o.kind as never)) return null;
  const run = text(o.run_id, 36);
  return { kind: o.kind as string, run_id: /^[0-9a-f-]{36}$/.test(run) ? run : null, note: text(o.note, 1000) };
}
export const readProof = (b: unknown): { approve: boolean; note: string } => { const o = obj(b); return { approve: o.approve === true, note: text(o.note, 1000) }; };
export const readReview = (b: unknown): { rating: string; body: string } | null => { const o = obj(b); const r = String(o.rating ?? ''); return /^[1-5]$/.test(r) ? { rating: r, body: text(o.body, 2000) } : null; };
export const readUnsub = (b: unknown): { e: string; s: string } | null => { const o = obj(b); const e = text(o.e, 400), s = text(o.s, 100); return /^[A-Za-z0-9_-]{4,400}$/.test(e) && /^[A-Za-z0-9_-]{8,64}$/.test(s) ? { e, s } : null; };
export const readEstimate = (b: unknown): unknown => obj(b).config;
/** The postal code and birthday of the account page, as the website's form posts them (20 characters each, the database checks the rest). */
export const readExtras = (b: unknown): Record<string, string> => {
  const o = obj(b), out: Record<string, string> = {};
  for (const k of ['postal_code', 'birth_month', 'birth_day']) out[k] = typeof o[k] === 'string' || typeof o[k] === 'number' ? String(o[k]).trim().slice(0, 20) : '';
  return out;
};

/** A tip: one of the offered amounts ("1500:5000", hundredths of a percent and cents) or a typed amount in dollars. */
export function readTip(b: Record<string, unknown>): { amountCents: number; percentBp: number | null } | null {
  const pick = typeof b.pick === 'string' ? /^([0-9]{1,5}):([0-9]{1,9})$/.exec(b.pick) : null;
  if (pick) return { amountCents: Number(pick[2]), percentBp: Number(pick[1]) };
  const typed = typeof b.amount === 'string' ? amountText(b.amount) : '';
  return /^[0-9]{1,7}(\.[0-9]{1,2})?$/.test(typed) && Number(typed) > 0 ? { amountCents: Math.round(Number(typed) * 100), percentBp: null } : null;
}
/** "I sent an e-Transfer": the amount typed in dollars and the bank's own reference, when they have it. */
export function readTransfer(b: Record<string, unknown>): { amount: string; bankReference: string } | null {
  const amount = typeof b.amount === 'string' ? amountText(b.amount) : '';
  return /^[0-9]{1,7}(\.[0-9]{1,2})?$/.test(amount) && Number(amount) > 0 ? { amount, bankReference: text(b.bank_reference, 40) } : null;
}

/** The form that buys a gift card (0198). The database checks each value and says what is missing. */
export function readGift(b: Record<string, unknown>): { p: Record<string, string>; trap: boolean } {
  return { trap: !!text(b.website, 200), p: { amount: typeof b.amount === 'string' ? amountText(b.amount).slice(0, 12) : '', buyer_name: text(b.buyer_name, 120), buyer_email: foldIdentity(text(b.buyer_email, 200)), to_name: text(b.to_name, 120), to_email: foldIdentity(text(b.to_email, 200)), message: text(b.message, 600), send_on: text(b.send_on, 10) } };
}
export const readGiftCode = (b: Record<string, unknown>): string => text(b.code, 40);

/** What the site and the app say after an answer to our question, or to a new run date we proposed. */
export const INFO_THANKS = 'Thank you. Our team has your answer and goes on with your request.';
export const offerThanks = (accept: boolean): string => (accept ? 'Thank you. Your slot moved to the new run date. We sent you an email about it.' : 'Thank you. Your slot stays on its run date.');
