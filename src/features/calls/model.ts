// A call people book themselves (0197): what the private page reads, and the available times by day. Pure.
import { isoDay } from '@almash/kit/time'
export interface CallPage { kind: 'advertiser' | 'distributor'; name: string; number: string | null; open: boolean; phone_end: string; minutes: number; call: { id: string; starts_at: string; ends_at: string; about: string | null } | null; slots: string[] }
export const CALL_TOKEN = /^[0-9a-f]{64}$/
/** The available times under their Toronto day, in order. */
export function byDay(slots: readonly string[]): Array<{ day: string; slots: string[] }> {
  const out: Array<{ day: string; slots: string[] }> = []
  for (const s of slots) { const day = isoDay(s), last = out[out.length - 1]; if (last?.day === day) last.slots.push(s); else out.push({ day, slots: [s] }) }
  return out
}
export interface CallHours { days: Record<string, [string, string]>; off: string[]; minutes: number }
export const WEEK: ReadonlyArray<readonly [string, string]> = [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['7', 'Sunday']]
export interface StaffCall { id: string; kind: 'advertiser' | 'distributor'; name: string | null; phone: string | null; about: string | null; starts_at: string; over: boolean; status: 'booked' | 'cancelled' | 'done' | 'missed'; cancelled_by: 'them' | 'us' | null; number: string | null; url: string }
export interface StaffCalls { hours: CallHours; can_set: boolean; calls: StaffCall[] }
/** What a settled call says. */
export const callOutcome = (c: Pick<StaffCall, 'status' | 'cancelled_by'>): string => (c.status === 'done' ? 'You spoke' : c.status === 'missed' ? 'Nobody answered' : c.cancelled_by === 'us' ? 'Cancelled by us' : 'Cancelled by them')
