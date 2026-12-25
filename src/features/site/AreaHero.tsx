import Link from 'next/link'
import { runDate } from '@/features/request/run-date'
import { campaignEstimate, nextRun, requestHref } from '@/features/request/quick'
import type { RateCard } from '@/lib/pricing'
import type { SiteArea } from '@/lib/site-types'
import { QUICK, quickLine } from './home-copy'
import { Arrow, btn, btnOnDark, DateTile, SlotMeter, wrap } from './Parts'

/** The top of an area page: the area, its next open run with the slots left, and what a campaign there costs. */
export function AreaHero({ area, card }: { area: SiteArea; card: RateCard }) {
  const run = nextRun(area)
  const qty = Math.min(card.qty_max, Math.max(card.qty_min, QUICK.qty))
  return (
    <section className="relative overflow-hidden bg-black pt-16 text-white">
      <div className="hero__grid" aria-hidden="true" />
      <div className={`${wrap} relative grid items-center gap-8 py-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)] lg:py-16`}>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-white/70"><ol className="flex flex-wrap gap-x-2"><li><Link href="/areas" className="inline-flex min-h-[32px] items-center underline-offset-4 hover:underline">Areas</Link></li><li aria-hidden="true" className="inline-flex items-center">/</li><li aria-current="page" className="inline-flex items-center text-white">{area.name}</li></ol></nav>
          <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">{area.headline}</h1>
          <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-white/75">{area.intro}</p>
          <div className="mt-6 flex flex-wrap gap-3"><Link href={requestHref({ area: area.slug, run: run?.id })} className={btn}>Request a slot<Arrow /></Link><a href="#runs" className={btnOnDark}>See every date</a></div>
        </div>
        <div className="rounded-2xl bg-white p-5 text-black shadow-2xl shadow-black/40 sm:p-6" data-testid="area-next">
          <div className="flex items-center gap-4">{run && <DateTile iso={run.run_date} />}<div className="min-w-0"><p className="text-sm text-mid">Next open run</p><p className="font-display text-xl font-extrabold">{run ? runDate(run.run_date) : 'Ask us for the next date'}</p></div></div>
          {run && <><div className="mt-4"><SlotMeter open={run.open_slots} capacity={run.capacity} /></div><p className="mt-2 text-sm text-mid">{run.open_slots} of {run.capacity} slots open, one business per industry</p></>}
          <div className="mt-4 flex items-end justify-between gap-4 border-t border-black/10 pt-4"><p className="text-sm text-mid">{quickLine(qty)}</p><p className="shrink-0 text-right"><span className="block text-xs text-mid">About</span><span className="font-display text-2xl font-extrabold leading-none">${campaignEstimate(card, area.name, qty).total.toLocaleString('en-CA')}</span></p></div>
        </div>
      </div>
    </section>
  )
}
