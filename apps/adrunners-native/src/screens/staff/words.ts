// Staff words and formats, ported from the site (src/features/staff/ui.tsx STATUS_WORD, dollars, day, when, and
// src/features/staff/sso-words.ts). Pure code; staff.test.ts fails when a copy drifts from the site.
import { dayClockTo, isoDay } from '@almash/kit/time';

export const STATUS_WORD: Record<string, string> = { requested: 'Requested', quoted: 'Quoted', booked: 'Booked', artwork_ok: 'Artwork approved', printed: 'Printed', delivered: 'Delivered', cancelled: 'Cancelled',
  skipped: 'Skipped', draft: 'Draft', sent: 'Waiting for the printer', accepted: 'Accepted', shipped: 'On its way', to_pay: 'To pay', active: 'Active', paused: 'Paused', ended: 'Ended', paid: 'Paid', void: 'Void', planned: 'Planned', printing: 'Printing', out: 'Out for delivery', done: 'Done', open: 'Open', late: 'Overdue', waiting: 'Not paid yet', closed: 'Closed', new: 'New', contacted: 'Contacted', won: 'Won', lost: 'Lost', spam: 'Spam', missing: 'No artwork yet', received: 'Received', approved: 'Approved', taken_down: 'Taken down' };
/** The site's badge tones as the kit's badge kinds: amber is warn, grey is quiet (bad), green is ok, the rest accent. */
const TONE: Record<string, 'warn' | 'quiet' | 'ok'> = { requested: 'warn', new: 'warn', missing: 'warn', to_pay: 'warn', waiting: 'warn', late: 'warn', closed: 'quiet', skipped: 'quiet', void: 'quiet', draft: 'quiet', ended: 'quiet', active: 'ok', paid: 'ok', cancelled: 'quiet', lost: 'quiet', spam: 'quiet', delivered: 'ok', done: 'ok', won: 'ok', approved: 'ok' };
export const statusWord = (s: string) => STATUS_WORD[s] ?? s;
export const statusTone = (s: string): 'warn' | 'quiet' | 'ok' | 'accent' => TONE[s] ?? 'accent';

/** "Nov 8, 3:05 p.m." in Toronto time, as the site writes it. */
export const when = (iso: string | null | undefined) => (iso ? dayClockTo(iso) : '');
/** One full stop where a time that ends in "p.m." meets the end of its sentence. */
export const dots = (s: string) => s.replace(/\.\.(?!\.)/g, '.');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** (905) 555-0142 for a North American number; any other stays as it is written. */
/** A number this person may not read by itself (0204). The Call button works without it. */
export const phoneHidden = (phone: string | null | undefined): boolean => !!phone?.startsWith('Ends in ');
export const phoneShown = (phone: string | null | undefined): string | null => phone?.trim().replace(/^(?:\+?1)?[\s.-]*\(?(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})$/, '($1) $2-$3') ?? null;
/** A calendar date ("2026-11-15") as "Nov 15, 2026". A time is read as its day in Toronto: 9 p.m. is still that day. */
export function day(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((iso?.length ?? 0) > 10 ? isoDay(iso!) : iso ?? '');
  return m ? `${MON[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : '';
}
export const dollars = (cents: number | null | undefined) => (cents === null || cents === undefined ? '' : `$${(cents / 100).toLocaleString('en-CA')}`);

export const SSO_DENIED: Record<string, string> = {
  state: 'The sign-in took too long or was started in another tab. Start again.', hub: 'The sign-in service did not answer. Try again shortly.',
  second_step: 'Staff sign-in needs your second step. Turn it on in the Almash hub, then sign in again.', role: 'Your account has no role at AdRunners. Ask an Admin to add you.',
  fresh: 'The hub did not ask for your second step again, so money stays closed. Start again.',
  suspended: 'Your AdRunners access is switched off. Ask an Admin.', token: 'The sign-in could not be verified. Start again.'
};

/** The site's code for a money action that needs the second step again (almash REQ-097). */
export const isStepUp = (code: string): boolean => code === 'step_up';
export const CONFIRMED = 'Confirmed. Press the button again to go on.';
