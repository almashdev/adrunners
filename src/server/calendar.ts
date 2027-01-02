import 'server-only';
import { buildIcs, icsFold, torontoTime } from '@almash/kit/calendar';
import { setting, type SiteData } from '@/lib/site-types';
import { rpc } from './db';

// The one place that makes a calendar file: a booked call, a confirmed run day and a route day. The email of the moment carries
// it, so there is no second email. The database keeps what each calendar shows (app.calendar_next, 0203), so a change updates the
// same entry and a cancellation takes it away. The kit writes the file (@almash/kit/calendar); it has no whole-day events and always
// asks for an answer, so those lines are changed here until it does.

export interface CalendarEvent {
  /** call:<id>, run:<booking id> or route:<route id>: the same thing keeps the same key. */ key: string;
  /** A moment (ISO), or a day ("2027-03-01") for a whole-day entry. The end day is part of it. */ starts: string; ends: string;
  title: string; about?: string; off?: boolean;
  /** Only when they were invited before: this email is not an invite of its own. */ update_only?: boolean;
}
export interface MailFile { filename: string; content: string; content_type: string }
interface Next { off: boolean; sequence: number; starts: string; ends: string; title: string }
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const midnight = (day: string, plus = 0): Date => {
  const m = DAY.exec(day)!, d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + plus));
  return torontoTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0);
};

/** The .ics text. With `to` it is an invite (or its cancellation) to that address; without, a file to add by hand. */
export function calendarText(e: Next & { key: string; about?: string; url: string }, from: { name: string; email: string; host: string }, to?: string): string {
  const day = DAY.test(e.starts);
  const ics = buildIcs({
    method: to ? (e.off ? 'CANCEL' : 'REQUEST') : 'PUBLISH', uid: `${e.key.replace(':', '-')}@${from.host}`, sequence: e.sequence,
    start: day ? midnight(e.starts) : new Date(e.starts), end: day ? midnight(e.ends, 1) : new Date(e.ends),
    summary: e.title, description: [e.about, e.url].filter(Boolean).join(' '), organizer: { name: from.name, email: from.email }, attendee: to ? { email: to } : undefined, prodId: '-//AdRunners//Calendar//EN'
  }).replace(/\r\n /g, '').replace('RSVP=TRUE', 'RSVP=FALSE');
  const lines = day ? ics.replace(/^(DTSTART|DTEND);TZID=[^:]+:(\d{8})T\d{6}/gm, '$1;VALUE=DATE:$2').replace('TRANSP:OPAQUE', 'TRANSP:TRANSPARENT').replace(/BEGIN:VALARM[\s\S]*?END:VALARM\r\n/, '') : ics;
  return lines.split('\r\n').map(icsFold).join('\r\n');
}
const sender = (site: SiteData) => ({ name: 'AdRunners', email: setting(site, 'support_email'), host: new URL(setting(site, 'site_origin')).hostname });

/** The file one email carries, or null when the calendar is right already. `by` is the email's own key: asked again, the answer is the
 *  same. An email never waits for its calendar file: when it cannot be made, the email goes without it. */
export async function calendarFile(e: CalendarEvent | null | undefined, to: string, by: string, url: string, site: SiteData): Promise<MailFile[] | null> {
  if (!e || !setting(site, 'support_email')) return null;
  try {
    const next = await rpc<Next | null>('calendar_next', { p: { ...e, email: to, by } });
    if (!next) return null;
    return [{ filename: 'invite.ics', content: Buffer.from(calendarText({ ...next, key: e.key, about: e.about, url }, sender(site), to)).toString('base64'), content_type: `text/calendar; method=${next.off ? 'CANCEL' : 'REQUEST'}; charset=UTF-8` }];
  } catch (x) { console.error(`calendar file failed: ${x instanceof Error ? x.name : 'error'}`); return null; }
}

/** "Add to calendar" on a page: the same entry as the invite, as a file to open. */
export function calendarDownload(e: CalendarEvent, url: string, site: SiteData): Response {
  const from = sender(site);
  return new Response(calendarText({ ...e, off: false, sequence: 0, url }, { ...from, email: from.email || `calendar@${from.host}` }), { headers: {
    'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="adrunners.ics"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
