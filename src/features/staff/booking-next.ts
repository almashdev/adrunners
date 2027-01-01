import { estimate, type EstimateConfig, type RateCard } from '@/lib/pricing'

// Where a slot booking stands, the one thing to do next, and the price the rate card gives. Pure: the booking page and the
// native app (read 'booking', src/server/mobile/staff.ts) show the same answer.
export type BookingTab = 'overview' | 'money' | 'artwork' | 'run' | 'history'
export const BOOKING_TABS: ReadonlyArray<{ id: BookingTab; label: string }> = [{ id: 'overview', label: 'Overview' }, { id: 'money', label: 'Quote and payment' }, { id: 'artwork', label: 'Artwork and proof' }, { id: 'run', label: 'Run' }, { id: 'history', label: 'History' }]

export interface BookingFacts { id: string; status: string; created_at: string; run_id: string | null; run_date: string | null; run_status?: string | null; artwork_due?: string | null; artwork_status: string; area: string | null; industry_id: string | null
  quantity: number | null; estimate_cents: number | null; config: Record<string, unknown>; next: string[]; history: Array<{ at: string; to: string }>
  money: { word?: string | null; paid_at?: string | null; quote_cents: number | null; quote_expires_at: string | null; paid_cents: number; balance_cents: number; proof_status: string; changes: Array<{ status: string; what: string; kind?: string }> } }
/** `tab` opens that part of the page, `to` moves the booking on, `url` goes to another page; none of them means wait. */
export interface NextAction { title: string; detail: string; label?: string; tab?: BookingTab; to?: string; url?: string }

const STEPS = [['requested', 'Requested'], ['quoted', 'Quoted'], ['booked', 'Booked'], ['artwork_ok', 'Artwork approved'], ['printed', 'Printed'], ['delivered', 'Delivered']] as const
export interface Step { id: string; label: string; state: 'done' | 'now' | 'next'; at: string | null }
/** The six steps from request to delivery, with the day each one was reached. A cancelled booking stops at the last step it reached. */
export function bookingSteps(b: Pick<BookingFacts, 'status' | 'created_at' | 'history'>): Step[] {
  const reached = (id: string) => (id === 'requested' ? b.created_at : [...b.history].filter((h) => h.to === id).sort((x, y) => y.at.localeCompare(x.at))[0]?.at ?? null)
  const last = b.status === 'cancelled' ? Math.max(0, ...STEPS.map(([id], i) => (reached(id) ? i : 0))) : STEPS.findIndex(([id]) => id === b.status)
  return STEPS.map(([id, label], i) => ({ id, label, state: i < last || (i === last && (b.status === 'delivered' || b.status === 'cancelled')) ? 'done' as const : i === last ? 'now' as const : 'next' as const, at: i <= last ? reached(id) : null }))
}

export function bookingNext(b: BookingFacts, now = new Date()): NextAction {
  const m = b.money
  const ask = m.changes.find((c) => c.status === 'waiting')
  if (b.status === 'cancelled') return { title: 'This request is cancelled', detail: 'Nothing is left to do.' }
  if (ask?.kind === 'new_quote') return { title: 'Send a fresh quote', detail: 'They asked for one because the old quote can no longer be paid. Check the run date first.', label: 'Open the quote', tab: 'money' }
  if (ask) return { title: 'Answer the change they asked for', detail: ask.what, label: 'Open the change', tab: 'run' }
  if (b.status === 'requested') {
    if (!b.run_id) return { title: 'Pick the run', detail: 'A quote needs a run date and an industry.', label: 'Pick the run', tab: 'run' }
    return { title: 'Send the quote', detail: 'The price is filled in for you. Check it and send it.', label: 'Open the quote', tab: 'money' }
  }
  if (b.status === 'quoted') {
    const over = m.quote_expires_at && new Date(m.quote_expires_at) < now
    if (over) return { title: 'The quote expired', detail: 'Send a new one, or call them first.', label: 'Send a new quote', tab: 'money' }
    return m.paid_cents > 0 ? { title: 'Collect the rest', detail: 'A part is paid. The slot books itself when the rest is in.', label: 'See the payment', tab: 'money' }
      : { title: 'Waiting for them to pay', detail: 'The slot books itself when the payment arrives. A call often helps.', label: 'See the quote', tab: 'money' }
  }
  const own = b.config.tab === 'Distribution' // they bring printed pieces: no artwork and no proof
  // its payment was taken back: the place stays theirs until a person decides (0184)
  if (m.paid_at && m.word === 'Waiting for payment' && ['booked', 'artwork_ok', 'printed'].includes(b.status)) return { title: 'Keep or cancel the slot', detail: 'Its payment was taken back. Collect it, or cancel the slot so somebody else can have the place.', label: 'See the payment', tab: 'money' }
  if (b.status === 'booked' && own) return { title: 'Take in their pieces', detail: 'They bring printed pieces. Count them when they arrive, then press the button.', label: 'Their pieces are here', to: 'artwork_ok' }
  if (b.status === 'booked') {
    if (b.artwork_status === 'missing') return { title: 'Get the artwork', detail: 'Upload the file, or note where it is.', label: 'Add the artwork', tab: 'artwork' }
    if (m.proof_status === 'none') return { title: 'Send the proof', detail: 'They check it and approve it online.', label: 'Open the proof', tab: 'artwork' }
    if (m.proof_status === 'changes') return { title: 'Fix the proof', detail: 'They asked for changes. Upload the new file and send it again.', label: 'Open the proof', tab: 'artwork' }
    if (m.proof_status === 'sent') return { title: 'Waiting for them to approve the proof', detail: 'We remind them before the artwork date.', label: 'See the proof', tab: 'artwork' }
    return { title: 'Approve the artwork', detail: 'The proof is approved. Pass it on to print.', label: 'Approve artwork', to: 'artwork_ok' }
  }
  const run = b.run_id ? `/staff/runs/${b.run_id}` : undefined
  if (b.status === 'artwork_ok' && own) return { title: 'Ready for the run', detail: 'Their pieces are here. Mark the slot as printed when it is packed for the run.', label: 'Open the run', url: run }
  if (b.status === 'artwork_ok') return { title: 'Ready to print', detail: 'It goes to the printer with its run.', label: 'Open the run', url: run }
  if (b.status === 'printed') return b.run_status === 'out' || b.run_status === 'done' ? { title: 'Mark it as delivered', detail: 'The run is out. Close the slot when its doors are done.', label: 'Mark as delivered', to: 'delivered' }
    : { title: 'Printed, waiting for its run', detail: 'It goes out on the run date.', label: 'Open the run', url: run }
  if (m.paid_at && m.word) return { title: 'Collect what is left to pay', detail: 'The slot is delivered and money is still open. We remind them each week.', label: 'See the payment', tab: 'money' }
  return { title: 'Delivered', detail: 'Nothing is left to do. A review request went out with the delivery email.' }
}

/** What a quote still needs, in the order to put it right. Empty: it can go. The first one stops the quote, the others make it better. */
export function quoteMissing(b: Pick<BookingFacts, 'run_id' | 'industry_id' | 'quantity'> & { email: string | null; no_room?: 'full' | 'taken' | null; info_ask?: string | null; info_answer?: string | null }): string[] {
  return [
    !b.run_id && 'No run date yet. Pick one under Run.',
    b.no_room === 'full' && 'The run is full. Pick another date under Run.',
    b.no_room === 'taken' && 'Their industry is taken on this run. Pick another date under Run.',
    !b.industry_id && 'No industry yet. Set it under Run, so no competitor shares the run.',
    !b.quantity && 'No number of doors on the request. Say it in the note.',
    !b.email && 'No email address. Call them: the quote cannot reach them by email.',
    !!b.info_ask && !b.info_answer && 'You asked them a question and they did not answer yet.'
  ].filter((x): x is string => !!x);
}

export interface Suggested { cents: number; basis: string }
/** The rate card's price for this booking, before HST, from what they asked for and the booking's own quantity. Null when it has no quantity. */
export function suggestedPrice(card: RateCard, b: Pick<BookingFacts, 'config' | 'quantity' | 'area'>): Suggested | null {
  const c = b.config as Partial<EstimateConfig>
  const q = Number(b.quantity) || Number(c.distQuantity) || Number(c.printQuantity) || 0
  if (q <= 0) return null
  const tab = c.tab === 'Printing' || c.tab === 'Bundle Both' ? c.tab : 'Distribution'
  const areas = Array.isArray(c.areas) && c.areas.length ? c.areas : b.area ? [b.area] : []
  const e = estimate(card, { ...c, tab, areas, printQuantity: Number(c.printQuantity) || q, distQuantity: Number(b.quantity) || Number(c.distQuantity) || q })
  if (!(e.total > 0)) return null
  const n = q.toLocaleString('en-CA')
  return { cents: e.total * 100, basis: tab === 'Printing' ? `${n} printed` : `${n} doors${areas.length ? ` in ${areas.join(', ')}` : ''}, ${tab === 'Bundle Both' ? 'print and delivery' : 'delivery only'}` }
}
