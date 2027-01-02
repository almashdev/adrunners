import 'server-only';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { setting } from '@/lib/site-types';
import { queue, longDate } from './capture';
import { Refusal, rpc } from './db';
import { clientIp } from './request';
import { siteData, siteDataChanged } from './site';

// The waitlist of a full run or a taken industry (0092). The database keeps the line and the holds; this sends the emails.
export interface Place { status: 'waiting' | 'offered' | 'claimed' | 'missed' | 'left' | 'closed'; hold_until: string | null; area: string; area_name: string; run_id: string; run_date: string; industry: string; industry_name: string; name: string; business: string | null; email: string; phone: string | null }
export interface Offer { id: string; token: string; email: string; name: string; area: string; run_date: string; industry: string; hold_until: string }

export const placeView = (token: string): Promise<Place | null> => (/^[0-9a-f]{64}$/.test(token) ? rpc<Place | null>('waitlist_view', { p_token: token }) : Promise.resolve(null));

export async function joinWaitlist(req: Request, b: Record<string, unknown>): Promise<{ ok: boolean; message: string; status?: number }> {
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (!key || (await rpc<boolean>('rate_check', { p_key: `waitlist:${key}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) === false) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.', status: 429 };
  const s = (k: string, max: number) => (typeof b[k] === 'string' ? (b[k] as string).slice(0, max) : undefined), run = s('run_id', 36);
  if (!run || !/^[0-9a-f-]{36}$/.test(run)) return { ok: false, message: 'Pick a run date first.', status: 422 };
  try {
    const r = await rpc<{ position: number }>('waitlist_join', { p: { run_id: run, industry: s('industry', 40), name: s('name', 120), business_name: s('business_name', 160), email: s('email', 254), phone: s('phone', 32) } });
    return { ok: true, message: `${r.position === 1 ? 'You are first in line.' : `You are number ${r.position} in line.`} If the place opens we email you a link that holds it for you.` };
  } catch (e) { return e instanceof Refusal ? { ok: false, message: e.message, status: 409 } : { ok: false, message: 'That did not save. Try again in a moment.', status: 503 }; }
}

export async function leaveWaitlist(token: string): Promise<{ ok: boolean; message: string }> {
  try { await rpc('waitlist_leave', { p_token: token }); siteDataChanged(); return { ok: true, message: 'Done. The place goes to the next business in line.' }; }
  catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
}

/** Every minute: places that open go to the next in line, one email each. Marked as sent only once the email is in the outbox. */
export async function waitlistTick(): Promise<{ offered: number }> {
  const due = await rpc<Offer[]>('waitlist_tick');
  if (!due.length) return { offered: 0 };
  const site = await siteData(), origin = setting(site, 'site_origin');
  let failed = 0;
  for (const o of due) {
    const until = new Date(o.hold_until).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    try {
      await queue('advertiser_waitlist_open', o.email, { name: o.name, area: o.area, run_date: longDate(o.run_date), industry: o.industry, expires: until, url: `${origin}/waitlist/${o.token}` }, site, `waitlist:${o.id}`);
      await rpc('waitlist_mailed', { p_id: o.id });
    } catch (e) { failed += 1; console.error(`waitlist ${o.id} failed: ${e instanceof Error ? e.name : 'error'}`); }
  }
  siteDataChanged();
  if (failed) throw new Error(`${failed} of ${due.length} waitlist emails were not queued`);
  return { offered: due.length };
}

interface Again { area: string | null; slot_type: string; industry: string | null; quantity: number | null; landing_page: boolean; own_prints: boolean; name: string | null; business: string | null; email: string | null; phone: string | null; run_id: string | null }
export interface RequestStart { hold: { run_id: string; industry: string; token: string; until: string } | null; area: string; run: string; initial: Partial<Record<'slot' | 'industry' | 'quantity' | 'name' | 'business' | 'email' | 'phone' | 'need', string>> & { landing?: boolean } }
/** What the request form starts with: a held place from the waitlist email, or the details of an earlier request ("Book the next run"). */
export async function requestStart(hold: string | null | undefined, again: string | null | undefined): Promise<RequestStart> {
  const ok = (v: string | null | undefined): v is string => /^[0-9a-f]{64}$/.test(v ?? ''), has = (v: string | null | undefined) => v ?? '';
  const [place, a] = await Promise.all([ok(hold) ? placeView(hold).catch(() => null) : null, ok(again) ? rpc<Again | null>('request_again', { p_token: again }).catch(() => null) : null]);
  const held = place?.status === 'offered' ? place : null, who = held ?? a;
  return { hold: held ? { run_id: held.run_id, industry: held.industry, token: hold!, until: held.hold_until! } : null, area: held?.area ?? has(a?.area), run: held?.run_id ?? has(a?.run_id),
    initial: { ...(a ? { slot: a.slot_type, quantity: String(a.quantity ?? 2500), landing: a.landing_page, need: a.own_prints ? 'delivery' : 'both' } : {}), ...(who ? { industry: has(who.industry), name: has(who.name), business: has(who.business), email: has(who.email), phone: has(who.phone) } : {}) } };
}
