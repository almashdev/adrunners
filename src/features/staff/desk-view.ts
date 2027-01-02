import { dollarsCents } from '@/lib/money'

// The staff desk (read 'desk'): what to do next, the coming runs and the numbers. Pure: the site and the app share the words.
export interface DeskItem { kind: string; title: string; detail: string | null; url: string; at: string | null; due: string | null; late: boolean; more: number }
export interface DeskRun { id: string; area: string; run_date: string; status: string; capacity: number; booked: number; this_week: boolean; unready: number }
export interface DeskNumber { key: string; label: string; unit: 'cents' | 'count'; url: string; now: number; before: number }
/** Late or unpaid work (0140): `n` is the length of the list in LATE. Only what is above zero is sent. */
export interface DeskLate { key: string; n: number; cents: number | null }
export const LATE: Record<string, [string, string]> = { runs: ['Runs late', '/staff/runs?show=late'], routes: ['Routes late', '/staff/routes?show=late'], print: ['Print orders late', '/staff/print?show=late'],
  owing: ['Slots not paid', '/staff/reconciliation#owing'], bills: ['Bills overdue', '/staff/bills?show=late'] }
/** What starts, ends and is under way on a day (0217). `days` is null for Sales and Finance. */
export interface DayItem { id: string; url: string; title: string; line: string; who: string | null; status: string }
export interface DayPlan { day: string; starts: DayItem[]; ends: DayItem[]; going: DayItem[] }
export const daySections = (d: DayPlan): Array<{ title: string; items: DayItem[] }> => [{ title: 'Starts', items: d.starts }, { title: 'Ends', items: d.ends }, { title: 'Under way', items: d.going }].filter((x) => x.items.length > 0)
export interface Desk { days?: DayPlan[] | null; late: DeskLate[]; next: DeskItem[]; more: number; runs: DeskRun[]; numbers: DeskNumber[] }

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

/** The dark head of Overview (almash REQ-159): the queues each role works from. `n` is the number beside the same page in the
 *  menu (read 'nav_counts'), so the head and the menu always agree. `urgent` turns red above zero. */
export interface DeskQueue { key: string; label: string; href: string; n: number; note: string; urgent?: boolean }
const QUEUE: Record<string, Omit<DeskQueue, 'key' | 'n'>> = {
  todos: { label: 'To do', href: '/staff/todos', note: 'Tasks open' }, bookings: { label: 'Slot requests', href: '/staff/bookings', note: 'To answer' }, leads: { label: 'Leads', href: '/staff/leads', note: 'To call' },
  approvals: { label: 'Approvals', href: '/staff/approvals', note: 'To decide' }, unanswered: { label: 'Unanswered', href: '/staff/unanswered', note: 'To reply to', urgent: true }, bills: { label: 'Bills to pay', href: '/staff/bills', note: 'To pay' },
  chat: { label: 'Live chat', href: '/staff/chat', note: 'Chats open' }, inbox: { label: 'Inbox', href: '/staff/inbox', note: 'To read' }, print: { label: 'Print orders', href: '/staff/print', note: 'To move on' },
  distributors: { label: 'Distributors', href: '/staff/distributors', note: 'To check' }, incidents: { label: 'Incidents', href: '/staff/incidents', note: 'Open', urgent: true }, disputes: { label: 'Card disputes', href: '/staff/disputes', note: 'To answer', urgent: true }, alerts: { label: 'Alerts', href: '/staff/alerts', note: 'New' } }
const ROLE_QUEUES: Record<string, string[]> = { admin: ['todos', 'bookings', 'leads', 'approvals', 'unanswered', 'bills'], sales: ['leads', 'bookings', 'unanswered', 'chat', 'inbox', 'approvals'],
  ops: ['print', 'distributors', 'incidents', 'approvals', 'unanswered', 'todos'], finance: ['todos', 'disputes', 'alerts'] }
/** The pages a role opens most, as the buttons of the head; the first is the main one. */
const ROLE_ACTIONS: Record<string, Array<[string, string]>> = { admin: [['Inbox', '/staff/inbox'], ['Runs', '/staff/runs'], ['Results', '/staff/results']], sales: [['Inbox', '/staff/inbox'], ['Runs', '/staff/runs'], ['Visitors', '/staff/visitors']],
  ops: [['Runs', '/staff/runs'], ['Routes', '/staff/routes'], ['Print orders', '/staff/print']], finance: [['Reconciliation', '/staff/reconciliation'], ['Accounting', '/staff/accounting'], ['Bills to pay', '/staff/bills']] }
export const deskQueues = (role: string, counts: Record<string, number>): DeskQueue[] => (ROLE_QUEUES[role] ?? []).map((key) => ({ key, ...QUEUE[key]!, n: counts[QUEUE[key]!.href] ?? 0 }))
export const deskActions = (role: string): Array<{ label: string; href: string }> => (ROLE_ACTIONS[role] ?? []).map(([label, href]) => ({ label, href }))
/** The line under the head: how much waits, and how much of it is late. */
export function deskLead(d: Pick<Desk, 'next' | 'late'>): string {
  const n = d.next.reduce((t, x) => t + 1 + x.more, 0), late = d.next.filter((x) => x.late).length, owed = d.late.reduce((t, x) => t + x.n, 0)
  return n > 0 ? `${n} ${n === 1 ? 'thing needs' : 'things need'} a person${late ? `, ${late} late` : ''}. Most urgent first.`
    : owed > 0 ? `${owed} late or not paid. The rest is up to date.` : 'Nothing is waiting for you.'
}
