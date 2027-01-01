// What the results section, the campaign page and the phone app share: the shapes the database answers with, and small
// pure helpers. No server code here.
import { isoDay } from '@almash/kit/time';

export interface LandingPage {
  slug: string; status: 'draft' | 'review' | 'live' | 'off'; ended: boolean; checked: boolean; waiting: boolean; staff_note: string | null; business: string; headline: string; offer: string; points: string[];
  offer_code: string | null; hours: string | null; phone: string | null; address: string | null; colour: string; notify_email: string | null; ends_on: string | null; logo: string | null; photo: string | null; consent: string | null; updated_at: string;
}
export type PublicPage = Omit<LandingPage, 'notify_email' | 'staff_note' | 'checked' | 'updated_at'>;
export interface EndedPage { ended: true; business: string; colour: string; phone: string | null }
export interface DayCount { day: string; scans: number; enquiries: number }
export interface Enquiry { id: string; name: string; email: string | null; phone: string | null; message: string | null; at: string }
export interface Numbers {
  scans: number; visitors: number; views: number; calls: number; directions: number; enquiries: number; paid_cents: number; cost_per_scan_cents: number | null; cost_per_enquiry_cents: number | null;
  delivered_at: string | null; jobs: number | null; job_value_cents: number | null; earned_cents: number | null; days: DayCount[]; devices: Record<string, number>;
}
export interface Results {
  number: string; status: string; code: string; target: 'url' | 'page'; url: string | null; landing_on: boolean; landing_asked: boolean; contact: { business: string | null; phone: string | null; email: string | null }; page: LandingPage | null; results: Numbers; enquiries: Enquiry[];
  /** the address inside the QR code; null while our web address is being set up */ scan_url: string | null;
  log?: Array<{ at: string; from: string | null; to: string | null; by: string }>;
}
export interface StaffResultRow { id: string; number: string; status: string; doors: number; business_name: string | null; area: string | null; industry: string | null; run_date: string | null; linked: boolean; page: string | null; scans: number; visitors: number; enquiries: number; calls: number }
export interface BestRow { name: string; slots: number; scans: number; enquiries: number; per_1000: number }
export interface StaffResults { min: number; rows: StaffResultRow[]; checks: Array<{ id: string; number: string; business: string }>; areas: BestRow[]; industries: BestRow[] }

export const SCAN_CODE = /^[a-z0-9]{7}$/;
export const PAGE_SLUG = /^[a-z0-9][a-z0-9-]{1,69}$/;
export const TOKEN = /^[0-9a-f]{64}$/;

export type Device = 'phone' | 'tablet' | 'computer' | 'other';
/** The rough kind of device, from the browser's own words. Nothing finer is kept. */
export function deviceOf(ua: string | null | undefined): Device {
  const u = ua ?? '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(u) || (/Android/i.test(u) && !/Mobile/i.test(u))) return 'tablet';
  if (/iPhone|iPod|Android|Windows Phone|Mobile/i.test(u)) return 'phone';
  return /Windows NT|Macintosh|X11|CrOS/i.test(u) ? 'computer' : 'other';
}
/** What a person types as their web address: "mybusiness.ca" becomes https. An address that says http stays as typed, so the check can explain. */
export function webAddress(raw: string): string {
  const v = raw.trim();
  return !v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
}
/** A number as people write it: (905) 555-0142. A number of another country stays as it was typed. */
export const phoneShown = (phone: string): string => phone.trim().replace(/^(?:\+?1)?[\s.-]*\(?(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})$/, '($1) $2-$3');
export const telHref = (phone: string): string => `tel:${phone.replace(/(?!^)\+|[^0-9+]/g, '')}`;
export const mapsHref = (address: string): string => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** One row per day with no holes, so a quiet day shows as quiet. At most `max` days, the latest ones. */
export function fillDays(days: DayCount[], today: string, max = 30): DayCount[] {
  if (!days.length) return [];
  const by = new Map(days.map((d) => [d.day, d])), out: DayCount[] = [];
  const first = [...by.keys()].sort()[0]!;
  for (let t = Date.parse(`${today}T12:00:00Z`), i = 0; i < max; i++, t -= 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (day < first && i >= 7) break;
    out.unshift(by.get(day) ?? { day, scans: 0, enquiries: 0 });
  }
  return out;
}
/** A round top for an axis: 1, 2, 4, 5, 10, 20, 40, 50 ... */
export function niceTop(v: number): number {
  if (v <= 4) return Math.max(1, Math.ceil(v)) === 3 ? 4 : Math.max(1, Math.ceil(v));
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 4, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}
export const torontoDay = (d = new Date()): string => isoDay(d);
/** Return on what was paid: 2.5 means two and a half dollars back for each dollar. */
export const returnTimes = (n: Pick<Numbers, 'earned_cents' | 'paid_cents'>): number | null => (n.earned_cents !== null && n.paid_cents > 0 ? Math.round((n.earned_cents / n.paid_cents) * 10) / 10 : null);
