// Calendar arithmetic on plain dates ("2026-12-24"), no time zone involved. Pure (dates.test.ts).
import { clockTo, isoDay } from '@almash/kit/time';
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');
export const iso = (y: number, m: number, d: number) => `${y}-${two(m)}-${two(d)}`;
export function readDate(v: string | null | undefined): { y: number; m: number; d: number } | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec((v ?? '').trim());
  if (!x) return null;
  const y = Number(x[1]), m = Number(x[2]), d = Number(x[3]);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m) ? { y, m, d } : null;
}
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const addMonth = (y: number, m: number, by: number) => { const t = y * 12 + (m - 1) + by; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
/** Weeks of a month, Sunday first; days of other months are null. */
export function weeks(y: number, m: number): Array<Array<number | null>> {
  const cells: Array<number | null> = [...Array<null>(new Date(Date.UTC(y, m - 1, 1)).getUTCDay()).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
/** "Dec 24, 2026", or what was given when it is not a date. */
export const shortDate = (v: string | null | undefined): string => { const x = readDate(v); return x ? `${MONTHS[x.m - 1]!.slice(0, 3)} ${x.d}, ${x.y}` : v ?? ''; };
/** Today in Toronto, where the business runs. */
export const today = (now = new Date()): string => isoDay(now);

// What a phone calls "en-CA" depends on its make (12/25/2026 on some), so no date here is written or read with the phone's own words.
/** The calendar day of a date or a moment, in Toronto: 11 p.m. is still that day. */
const dayIn = (v: string | null | undefined) => readDate(v && v.length > 10 ? isoDay(v) : v);
/** "December 15, 2026" from a date or a moment, or nothing. */
export const longDate = (v: string | null | undefined): string => { const x = dayIn(v); return x ? `${MONTHS[x.m - 1]} ${x.d}, ${x.y}` : ''; };
/** "December 15", or "Dec 15" */
export const monthDay = (v: string | null | undefined, short = false): string => { const x = dayIn(v); return x ? `${short ? MONTHS[x.m - 1]!.slice(0, 3) : MONTHS[x.m - 1]} ${x.d}` : ''; };
/** "December 15 at 3:05 p.m." */
export const dayTime = (v: string): string => { const d = monthDay(v); return d ? `${d} at ${clockTo(v)}` : ''; };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "Monday, January 4" from a date or a moment, in Toronto. */
export const weekDay = (v: string): string => { const x = dayIn(v); return x ? `${DAYS[new Date(Date.UTC(x.y, x.m - 1, x.d)).getUTCDay()]}, ${MONTHS[x.m - 1]} ${x.d}` : ''; };
/** "Monday, January 4 at 10:15 a.m." */
export const callTime = (v: string): string => `${weekDay(v)} at ${clockTo(v)}`;
