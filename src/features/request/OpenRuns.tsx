import Link from 'next/link'
import type { SiteArea } from '@/lib/site-types'
import { TradeIcon } from '@/features/site/icons'
import { Arrow, DateTile, SlotMeter } from '@/features/site/Parts'
import { requestHref } from './quick'
import { runDate } from './run-date'

export { runDate }

/** The coming runs of one area with the slots left on each. A full run has a waitlist. `trades` names the taken industries. */
export function OpenRuns({ area, trades = [] }: { area: SiteArea; trades?: Array<{ id: string; name: string }> }) {
  if (!area.runs.length) return <p className="mt-5 text-mid">No run dates are set for {area.name} yet. <Link href={`/request?area=${area.slug}`} className="font-semibold text-brand-dark underline underline-offset-2">Ask us for the next date</Link>.</p>
  return (
    <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="open-runs">
      {area.runs.map((r) => { const open = r.open_slots > 0; const taken = r.taken.flatMap((t) => { const x = trades.find((y) => y.id === t); return x ? [x] : [] }); return (
        <li key={r.id} className={`flex flex-col rounded-2xl border border-black/10 p-5 ${open ? 'lift relative bg-white' : 'bg-black/[0.03]'}`}>
          <div className="flex items-center gap-4"><DateTile iso={r.run_date} /><div className="min-w-0"><p className="font-display text-lg font-bold text-black">{runDate(r.run_date)}</p><p className="text-sm text-mid">{open ? `${r.open_slots} of ${r.capacity} slots open` : 'This run is full'}</p></div></div>
          <div className="mt-4"><SlotMeter open={r.open_slots} capacity={r.capacity} /></div>
          {taken.length > 0 && <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mid"><span>Taken:</span>{taken.map((t) => <span key={t.id} className="inline-flex items-center gap-1 text-black/75"><TradeIcon id={t.id} className="h-4 w-4" />{t.name}</span>)}</p>}
          {open
            ? <Link href={requestHref({ area: area.slug, run: r.id })} className="group mt-auto inline-flex min-h-[44px] items-center gap-2 pt-2 font-semibold text-brand-dark"><span className="underline underline-offset-4">Request a slot<span className="sr-only"> on {runDate(r.run_date)}</span></span><Arrow /></Link>
            : <Link href={requestHref({ area: area.slug, run: r.id })} className="group mt-auto inline-flex min-h-[44px] items-center gap-2 pt-2 font-semibold text-brand-dark"><span className="underline underline-offset-4">Join the waitlist<span className="sr-only"> for {runDate(r.run_date)}</span></span><Arrow /></Link>}
        </li>) })}
    </ul>
  )
}
