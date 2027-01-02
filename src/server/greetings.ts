import 'server-only';
import { greetingWords, runGreetings, type GreetingRow } from '@almash/kit/greetings/model';
import { buildEmail } from '@/emails/catalogue';
import { emailSite, ownAddress, setting, type SiteData } from '@/lib/site-types';
import { prefsLink } from './capture';
import { rpc } from './db';
import type { DoorStaff } from './staff';
import { door } from './staff';
import { unsubscribeUrl } from './links';
import { siteData } from './site';

// The tick job of the holiday greetings (0138, kit greetings): who gets one, once, and with which code is the database's rule.
// Nothing opens without our own web address and mailing address, and greetings stop at half of the day's email limit.
export async function sendGreetings(): Promise<{ queued: number; failed: number; hold?: true }> {
  const site = await siteData(), own = ownAddress(site), room = await rpc<number | null>('greeting_room');
  if (room === null || !own || !emailSite(site).mailAddress) return { queued: 0, failed: 0, hold: true };
  const events = await sendEvents(site, own, room);
  const out = await runGreetings({
    open: () => rpc('greeting_open'),
    next: async (n) => (room > 0 ? rpc<GreetingRow[]>('greeting_next', { p_limit: Math.min(n, room) }) : []),
    queue: async (row, w) => {
      // a distributor gets the words of the day only (0227): no shop button, and no advertiser email choices
      const url = row.solemn || row.partner ? undefined : `${own}/request${w.code ? `?promo=${encodeURIComponent(w.code.code)}` : ''}`;
      const mail = buildEmail('advertiser_holiday_greeting', { hello: w.hello, greeting: w.subject, message: w.message, ...w.code, url, partner: row.partner ? 'yes' : undefined },
        { ...emailSite(site, row.partner ? undefined : await prefsLink('advertiser_holiday_greeting', row.email, own)), unsubscribeUrl: unsubscribeUrl(own, row.email) });
      return rpc<boolean>('greeting_queue', { p_run: row.run_id, p_email: row.email, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_unsubscribe: unsubscribeUrl(own, row.email, '/api/unsubscribe') });
    }
  });
  return { queued: out.queued + events.queued, failed: out.failed + events.failed };
}

// ---- sales and events planned in the calendar (0215). The database hands out only what an Admin approved, on its day.
export interface EventWords { name?: string | null; subject: string; message: string; code: string | null; percent_bp: number | null; max_off_cents: number | null; ends_on: string }
function eventVars(e: EventWords, own: string): Record<string, string | undefined> {
  const w = greetingWords({ name: e.name ?? null, greeting: e.subject, message: e.message, solemn: false, points: 0, offer: { code: e.code ?? undefined, bps: e.percent_bp ?? undefined, max_cents: e.max_off_cents ?? undefined, ends_on: e.ends_on } });
  return { hello: w.hello, subject: e.subject, message: w.message, ...(w.code ?? {}), url: `${own}/request${w.code ? `?promo=${encodeURIComponent(w.code.code)}` : ''}` };
}
async function sendEvents(site: SiteData, own: string, room: number): Promise<{ queued: number; failed: number }> {
  const rows = await rpc<Array<EventWords & { event: string; email: string }>>('promo_event_next', { p_limit: Math.max(1, Math.min(25, room)) });
  let queued = 0, failed = 0;
  for (const r of room > 0 ? rows : []) {
    try {
      const mail = buildEmail('advertiser_promo_event', eventVars(r, own), { ...emailSite(site, await prefsLink('advertiser_promo_event', r.email, own)), unsubscribeUrl: unsubscribeUrl(own, r.email) });
      if (await rpc<boolean>('promo_event_queue', { p_event: r.event, p_email: r.email, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_unsubscribe: unsubscribeUrl(own, r.email, '/api/unsubscribe') })) queued += 1;
    } catch (e) { failed += 1; console.error(`event ${r.event} failed: ${e instanceof Error ? e.name : 'error'}`); }
  }
  return { queued, failed };
}

export interface CalendarGreeting { code: string; name: string; subject: string; message: string; solemn: boolean; send_on: string; text: string }
export interface CalendarEvent { id: string; kind: 'sale' | 'event'; name: string; subject: string; message: string; send_on: string; percent_bp: number | null; max_off_cents: number | null; valid_days: number; status: 'waiting' | 'approved' | 'sent' | 'cancelled' | 'missed'; version: number; code: string | null; by: string | null; mine: boolean; approved_by: string | null; queued: number; chosen: number; text: string }
export interface PromoCalendar { today: string; hold: 'address' | 'mail_address' | null; cap_bp: number; people: number; run_news: { on: boolean; people: number }; greetings_on: boolean; greetings: CalendarGreeting[]; events: CalendarEvent[] }
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** The calendar with the words of each email as it goes out now, for the page and the app. Nothing is sent. */
export async function promoCalendar(staff: DoorStaff): Promise<PromoCalendar> {
  const [d, site] = await Promise.all([door<PromoCalendar & { gift: { percent_bp: number; max_off_cents: number; valid_days: number } }>(staff, 'staff_read', 'promo_calendar'), siteData()]);
  const origin = ownAddress(site) ?? setting(site, 'site_origin'), { gift, ...rest } = d;
  const words = (code: 'advertiser_holiday_greeting' | 'advertiser_promo_event', v: Record<string, string | undefined>) => buildEmail(code, v, { ...emailSite(site), unsubscribeUrl: `${origin}/unsubscribe` }).text;
  return { ...rest,
    greetings: d.greetings.map((g) => {
      const v = eventVars({ subject: g.subject, message: g.message, code: g.solemn || !gift.percent_bp ? null : 'THEIR-CODE', percent_bp: gift.percent_bp, max_off_cents: gift.max_off_cents, ends_on: addDays(g.send_on, gift.valid_days) }, origin);
      return { ...g, text: words('advertiser_holiday_greeting', { ...v, greeting: g.subject, url: g.solemn ? undefined : v.url }) };
    }),
    events: d.events.map((e) => ({ ...e, text: words('advertiser_promo_event', eventVars({ ...e, name: null, code: e.percent_bp ? e.code ?? 'THEIR-CODE' : null, ends_on: addDays(e.send_on, e.valid_days) }, origin)) })) };
}
