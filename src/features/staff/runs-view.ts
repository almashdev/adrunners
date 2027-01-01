import { readyState, type ReadyLine } from '@almash/kit/ready/model'

// The run calendar and the run page's next step. Pure: the site and the native app (server reads) use the same words.
export interface RunPrint { id: string; number: string; status: string; due_on: string; ready_on: string | null; supplier: string; late: boolean }
export interface PlanRun { id: string; area_id: string; area: string; run_date: string; status: string; capacity: number; booked: number; asked: number; ready: number; print: RunPrint | null; late?: boolean }
export interface Plan { from: string; areas: Array<{ id: string; name: string; active: boolean }>; runs: PlanRun[] }

export type Fill = 'empty' | 'filling' | 'full' | 'printing' | 'out' | 'done' | 'skipped'
export const FILL_WORD: Record<Fill, string> = { empty: 'Nothing booked', filling: 'Filling', full: 'Full', printing: 'Printing', out: 'Out for delivery', done: 'Done', skipped: 'Skipped' }
export const fillOf = (r: Pick<PlanRun, 'status' | 'capacity' | 'booked'>): Fill =>
  r.status === 'planned' ? (r.booked <= 0 ? 'empty' : r.booked >= r.capacity ? 'full' : 'filling') : (r.status as Fill)
export const openProofs = (r: Pick<PlanRun, 'status' | 'booked' | 'ready'>): number => (r.status === 'planned' ? Math.max(0, r.booked - r.ready) : 0)

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = (ym: string): string => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`
export function addMonths(ym: string, n: number): string {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
export const monthsFrom = (ym: string, n = 6): string[] => Array.from({ length: n }, (_, i) => addMonths(ym, i))

export const RUN_FILTERS = [['', 'All runs'], ['open', 'With open slots'], ['full', 'Full'], ['proofs', 'Proofs to finish'], ['print', 'At the printer'], ['late', 'Late']] as const
export type RunFilter = (typeof RUN_FILTERS)[number][0]
export function filterRuns(runs: PlanRun[], f: { area?: string; show?: string }): PlanRun[] {
  return runs.filter((r) => (!f.area || r.area_id === f.area) && (f.show === 'open' ? r.status === 'planned' && r.booked < r.capacity : f.show === 'full' ? r.status === 'planned' && r.booked >= r.capacity
    : f.show === 'late' ? !!r.late : f.show === 'proofs' ? openProofs(r) > 0 : f.show === 'print' ? !!r.print && ['sent', 'accepted', 'printed', 'shipped'].includes(r.print.status) : true))
}

export interface RunFacts { id: string; status: string; capacity: number; open_slots: number; unready: string[]; print: RunPrint | null; ready?: ReadyLine[] | null; photos?: { missing: number }; bookings?: Array<{ status: string }> }
export type RunTab = 'slots' | 'print' | 'routes' | 'plan' | 'history'
/** What stands on the readiness card: a line whose page this role cannot open says who does it. */
export const readyFor = (lines: ReadyLine[], role: string): ReadyLine[] => lines.map((l) => (role !== 'admin' && role !== 'ops' && (l.key === 'prints' || l.key === 'routes') ? { ...l, who: 'Operations' } : l))
export const PHOTO_ASK = (n: number): string => `${n} delivery ${n === 1 ? 'photo is' : 'photos are'} missing`
export interface RunNext { title: string; detail: string; label?: string; tab?: RunTab; to?: string; url?: string }
/** The one next step of a run. */
export function runNext(r: RunFacts): RunNext {
  const p = r.print, order = p ? `/staff/print/${p.id}` : undefined
  if (r.status === 'skipped') return { title: 'This run is skipped', detail: 'Nobody can book it. Put it back when you want it again.', label: 'Put it back', to: 'planned' }
  if ((r.status === 'done' || r.status === 'out') && r.photos?.missing) return { title: PHOTO_ASK(r.photos.missing), detail: 'Ask the distributor for them, then add them here. The advertisers see the ones you pick.', label: 'Add the photos', tab: 'routes' }
  if (r.status === 'done') return { title: 'This run is done', detail: 'Nothing is left to do.' }
  if (r.status === 'out') return { title: 'Out for delivery', detail: 'Mark it as done when every door is counted.', label: 'Mark as done', to: 'done' }
  if (r.status === 'planned') {
    if (r.open_slots >= r.capacity) return { title: 'Nothing is booked yet', detail: 'Offer it to a business in an industry that is still open.', label: 'See open industries', tab: 'slots' }
    // a place that is only asked for holds a slot, and there is nothing to print for it yet
    if (r.bookings?.length && r.bookings.every((b) => b.status === 'requested' || b.status === 'quoted')) return { title: 'Nothing is booked yet', detail: `${r.bookings.length === 1 ? '1 business' : `${r.bookings.length} businesses`} asked for a slot. Answer the request first.`, label: 'See the slots', tab: 'slots' }
    if (r.unready.length) return { title: r.unready.length === 1 ? '1 proof to finish' : `${r.unready.length} proofs to finish`, detail: `Not approved yet: ${r.unready.join(', ')}.`, label: 'See the slots', tab: 'slots' }
    return p ? { title: 'Send the print order', detail: `${p.number} is a draft.`, label: 'Open the order', url: order } : { title: 'Order the prints', detail: 'Every proof is approved.', label: 'Make a print order', tab: 'print' }
  }
  if (p && p.status === 'accepted') return { title: 'Check the printer\'s answer', detail: `${p.supplier} answered ${p.number}.`, label: 'Open the order', url: order }
  if (p && p.status !== 'received') return { title: p.late ? 'The prints are late' : 'At the printer', detail: `${p.number} with ${p.supplier}.`, label: 'Open the order', url: order }
  if (r.ready && !readyState(r.ready, 'this run').good) return { title: 'Not ready to go out', detail: 'The list below says what is missing.' }
  return { title: 'Send it out', detail: 'The prints are here. Mark it when the runners leave.', label: 'Out for delivery', to: 'out' }
}

export const PRINT_WORD: Record<string, string> = { draft: 'Draft', sent: 'Waiting for the printer', accepted: 'Accepted', printed: 'Printed', shipped: 'On its way', received: 'Received', cancelled: 'Cancelled' }
