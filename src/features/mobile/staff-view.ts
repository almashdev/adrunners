import { bookingNext, bookingSteps, quoteMissing, suggestedPrice, type BookingFacts, type BookingTab } from '@/features/staff/booking-next'
import { age, compare, heatWord, KIND_PAGE, numberText, type Desk } from '@/features/staff/desk-view'
import { orderNext, orderSteps, type PrintOrder } from '@/features/staff/print-view'
import { FILL_WORD, fillOf, openProofs, runNext, type Plan, type RunFacts, type RunTab } from '@/features/staff/runs-view'
import { lineSpec } from '@/features/print/copy'
import { calendarDay } from '@/lib/clock'
import type { RateCard } from '@/lib/pricing'

// What the app's staff screens need beside the door's own answer: the next step, the progress line and the words the site
// pages work out while they draw. Pure. Every field the door sends stays, so an app build from before this keeps working.
type Any = Record<string, unknown>
const obj = (d: unknown): d is Any => !!d && typeof d === 'object' && !Array.isArray(d)

/** A lead's row on the site is an anchor in the list; the app opens a lead by its id. */
export const appUrl = (url: string): string => url.replace(/^\/staff\/leads#lead-/, '/staff/leads?id=')

export function deskView(d: Desk, now = Date.now()) {
  return {
    ...d,
    next: d.next.map((x) => {
      const waited = age(x.at, now), page = KIND_PAGE[x.kind]
      return { ...x, url: appUrl(x.url), note: [x.due ? `${x.late ? 'Was due' : 'By'} ${calendarDay(x.due)}` : waited ? `Waiting ${waited}` : null, x.detail].filter(Boolean).join('. '),
        more_label: x.more > 0 && page ? `${x.more} more like this in ${page[0]}` : null, more_url: x.more > 0 && page ? page[1] : null }
    }),
    numbers: d.numbers.map((n) => ({ ...n, text: numberText(n, n.now), compare: compare(n).text }))
  }
}

/** Adds what a screen needs to one read. `card` is read only when a price is worked out. */
export async function staffView(name: string, d: unknown, card: () => Promise<RateCard>): Promise<unknown> {
  if (name === 'leads' && Array.isArray(d)) return d.map((l: Any) => ({ ...l, heat_word: heatWord(Number(l.heat) || 0) }))
  if (!obj(d)) return d
  switch (name) {
    case 'desk': return deskView(d as unknown as Desk)
    case 'booking': {
      const b = d as unknown as BookingFacts
      return { ...d, next_step: bookingNext(b) satisfies { tab?: BookingTab }, steps: bookingSteps(b), quote_missing: ['requested', 'quoted'].includes(b.status) ? quoteMissing(d as never) : null, suggested: ['requested', 'quoted'].includes(b.status) ? suggestedPrice(await card(), b) : null }
    }
    case 'runs_plan': {
      const p = d as unknown as Plan
      return { ...p, runs: p.runs.map((r) => ({ ...r, fill: fillOf(r), fill_word: FILL_WORD[fillOf(r)], open_proofs: openProofs(r) })) }
    }
    case 'run': return { ...d, next_step: runNext(d as unknown as RunFacts) satisfies { tab?: RunTab } }
    case 'print_order': {
      const o = d as unknown as PrintOrder
      return { ...o, next_step: orderNext(o), steps: orderSteps(o), lines: o.lines.map((l) => ({ ...l, spec: lineSpec(l) })) }
    }
    default: return d
  }
}
