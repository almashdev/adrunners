import { dollarsCents } from '@/lib/money'

// The staff desk (read 'desk'): what to do next, the coming runs and the numbers. Pure: the site and the app share the words.
export interface DeskItem { kind: string; title: string; detail: string | null; url: string; at: string | null; due: string | null; late: boolean; more: number }
export interface DeskRun { id: string; area: string; run_date: string; status: string; capacity: number; booked: number; this_week: boolean; unready: number }
export interface DeskNumber { key: string; label: string; unit: 'cents' | 'count'; url: string; now: number; before: number }
/** Late or unpaid work (0140): `n` is the length of the list in LATE. Only what is above zero is sent. */
export interface DeskLate { key: string; n: number; cents: number | null }
export const LATE: Record<string, [string, string]> = { runs: ['Runs late', '/staff/runs?show=late'], routes: ['Routes late', '/staff/routes?show=late'], print: ['Print orders late', '/staff/print?show=late'],
  owing: ['Slots not paid', '/staff/reconciliation#owing'], bills: ['Bills overdue', '/staff/bills?show=late'] }
export interface Desk { late: DeskLate[]; next: DeskItem[]; more: number; runs: DeskRun[]; numbers: DeskNumber[] }

/** How long something has waited: "12 minutes", "5 hours", "3 days". */
export function age(at: string | null, now = Date.now()): string | null {
  if (!at) return null
  const m = Math.max(0, Math.floor((now - Date.parse(at)) / 60000))
  if (!Number.isFinite(m)) return null
  const say = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  return m < 60 ? say(Math.max(m, 1), 'minute') : m < 48 * 60 ? say(Math.floor(m / 60), 'hour') : say(Math.floor(m / 1440), 'day')
}
/** The page that lists every item of a kind, for "and 4 more". */
export const KIND_PAGE: Record<string, [string, string]> = { refund: ['Approvals', '/staff/approvals'], dispute: ['Card disputes', '/staff/disputes'], request: ['Slot requests', '/staff/bookings?status=requested'], change: ['Approvals', '/staff/approvals'], lead: ['Leads', '/staff/leads'],
  message: ['Unanswered', '/staff/unanswered'], quote: ['Slot requests', '/staff/bookings?status=quoted'], artwork: ['Booked slots', '/staff/bookings?status=booked'], proof: ['Booked slots', '/staff/bookings?status=booked'], print_late: ['Print orders', '/staff/print'], print_cost: ['Print orders', '/staff/print'],
  print: ['Runs', '/staff/runs'], drop: ['Distributors', '/staff/distributors'], incident: ['Incidents', '/staff/incidents'], bill: ['Bills to pay', '/staff/bills'], payout: ['To do', '/staff/todos'], pay_drops: ['Distributors', '/staff/distributors'], referral: ['Referral partners', '/staff/referral-partners'], alert: ['Alerts', '/staff/alerts'] }

export const numberText = (n: Pick<DeskNumber, 'unit'>, v: number): string => (n.unit === 'cents' ? dollarsCents(v) : v.toLocaleString('en-CA'))
/** The last 30 days beside the 30 before: "Up from 4", "Down from 9", "Same as before". No percent on small numbers. */
export function compare(n: DeskNumber): { text: string; dir: 'up' | 'down' | 'same' } {
  if (n.now === n.before) return { text: 'Same as the 30 days before', dir: 'same' }
  return { text: `${n.now > n.before ? 'Up' : 'Down'} from ${numberText(n, n.before)}`, dir: n.now > n.before ? 'up' : 'down' }
}

/** The word for a lead's heat (app.lead_heat, 0093): a fresh slot request with a phone number is hot. */
export const heatWord = (score: number): 'Hot' | 'Warm' | 'Cool' => (score >= 60 ? 'Hot' : score >= 35 ? 'Warm' : 'Cool')
