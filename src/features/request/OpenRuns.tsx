import Link from 'next/link'
import type { SiteArea } from '@/lib/site-types'
import { calendarDay } from '@/lib/clock'

// the same words on the server and in the browser (the reference platform's Release 46)
export const runDate = (iso: string) => calendarDay(iso, true)

/** The coming runs of one area with the slots left on each. A full run cannot be asked for. */
export function OpenRuns({ area, industries = [] }: { area: SiteArea; industries?: Array<{ id: string; name: string }> }) {
  if (!area.runs.length) return <p className="mt-5 text-mid">No run dates are set for {area.name} yet. <Link href={`/request?area=${area.slug}`} className="underline">Ask us for the next date</Link>.</p>
  return (
    <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="open-runs">
      {area.runs.map((r) => (
        <li key={r.id} className="rounded-2xl border border-border bg-cream p-5">
          <p className="font-display text-lg font-bold text-black">{runDate(r.run_date)}</p>
          <p className="mt-1 text-sm text-mid">{r.open_slots > 0 ? `${r.open_slots} of ${r.capacity} slots open` : 'This run is full'}</p>
          {r.open_slots > 0 && r.taken.length > 0 && industries.length > 0 && <p className="mt-1 text-sm text-mid">Taken: {industries.filter((i) => r.taken.includes(i.id)).map((i) => i.name).join(', ')}</p>}
          {r.open_slots > 0
            ? <Link href={`/request?area=${area.slug}&run=${r.id}`} className="mt-3 inline-flex min-h-[44px] items-center font-semibold text-brand-dark underline-offset-2 hover:underline">Request a slot on {runDate(r.run_date)}</Link>
            : <Link href={`/request?area=${area.slug}&run=${r.id}`} className="mt-3 inline-flex min-h-[44px] items-center font-semibold text-brand-dark underline-offset-2 hover:underline">Join the waitlist</Link>}
        </li>
      ))}
    </ul>
  )
}
