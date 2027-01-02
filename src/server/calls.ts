import 'server-only';
import { addressKey } from '@almash/kit/security';
import { stop } from '@almash/kit/time';
import { CALL_TOKEN, type CallPage } from '@/features/calls/model';
import { env } from '@/lib/env';
import { callTime } from '@/lib/clock';
import { Refusal, rpc } from './db';
import { sendMail } from './mail';

// A call booked from a private link (0194): the page, the calendar file, the website's form and the app share this. The database
// holds the rules (app.call_book: the weekly hours, one call at a time); staff make the call from the shared line.
export interface CallSaid { ok: boolean; message: string }
const WAIT = 'That is a lot of tries in a short time. Wait a little and try again.', RETRY = 'That did not save. Try again in a moment.';

export const callPage = (token: string): Promise<CallPage | null> => (CALL_TOKEN.test(token) ? rpc<CallPage | null>('call_page', { p_token: token }) : Promise.resolve(null));

async function may(ip: string): Promise<boolean> {
  const key = await addressKey(ip, env.visitorSalt);
  return !key || (await rpc<boolean>('rate_check', { p_key: `call:${key}`, p_max: 20, p_window: '1 hour' }).catch(() => false));
}
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export async function bookCall(token: string, b: { at?: unknown; phone?: unknown; about?: unknown }, ip: string): Promise<CallSaid> {
  if (!CALL_TOKEN.test(token)) return { ok: false, message: 'This link does not work. Ask us for a new one.' };
  if (!text(b.at, 40)) return { ok: false, message: 'Pick a time first.' };
  if (!(await may(ip))) return { ok: false, message: WAIT };
  try {
    const r = await rpc<{ starts_at: string; mail?: unknown }>('call_book', { p_token: token, p: { at: text(b.at, 40), phone: text(b.phone, 32), about: text(b.about, 500) } });
    await sendMail(r.mail);
    return { ok: true, message: stop(`Done. We call you on ${callTime(r.starts_at)}`) };
  } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : RETRY }; }
}
export async function cancelCall(token: string, ip: string): Promise<CallSaid> {
  if (!CALL_TOKEN.test(token)) return { ok: false, message: 'This link does not work. Ask us for a new one.' };
  if (!(await may(ip))) return { ok: false, message: WAIT };
  try { const r = await rpc<{ mail?: unknown }>('call_cancel', { p_token: token }); await sendMail(r.mail); return { ok: true, message: 'Your call is cancelled. Pick another time whenever you like.' }; }
  catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : RETRY }; }
}
