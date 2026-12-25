// Calendar arithmetic on plain dates ("2026-12-24"), no time zone involved. Pure (dates.test.ts).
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
export const today = (now = new Date()): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
