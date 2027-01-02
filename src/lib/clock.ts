import { clockTo, dayClockTo, isoDay } from '@almash/kit/time'

// Dates and times written the same way by the server and by every browser (Toronto time, Intl's numbers, our words),
// so a page never fails to hydrate on a date (ported from the reference platform's Release 46). No Intl words: their spacing and
// abbreviations change with the ICU version.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** "Nov 8, 3:05 p.m." in Toronto time. */
export const dayClock = (iso: string) => dayClockTo(iso)
/** A calendar date ("2026-11-15") as "Nov 15, 2026", or "November 15, 2026" with long. A time is read as its day in Toronto: 9 p.m. is still that day. */
export function calendarDay(iso: string, long = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.length > 10 ? isoDay(iso) : iso)
  if (!m) return ''
  return `${(long ? MONTH : MON)[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`
}
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** "Monday, January 4" from a calendar date or a moment, in Toronto. */
export function weekDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.length > 10 ? isoDay(iso) : iso)
  return m ? `${DAY[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()]}, ${MONTH[Number(m[2]) - 1]} ${Number(m[3])}` : ''
}
/** "Monday, January 4 at 10:15 a.m.", Toronto time. */
export const callTime = (iso: string) => `${weekDay(iso)} at ${clockTo(iso)}`
