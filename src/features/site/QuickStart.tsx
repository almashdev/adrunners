'use client'

import { useState } from 'react'
import { MapPin, Store } from 'lucide-react'
import { emitTrack } from '@almash/kit/track/emit'
import { runDate } from '@/features/request/run-date'
import { campaignEstimate, nextRun } from '@/features/request/quick'
import { useSite } from './SiteContext'
import { QUICK as Q, quickLine } from './home-copy'
import { Arrow, btn, DateTile } from './Parts'

const field = 'h-12 w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-black/15 bg-white pl-10 pr-3 text-base font-semibold text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30'

// Area and industry in, the next open run and a price out, then on to the request form with both filled. It is a plain GET
// form, so it also works before (or without) the script.
export function QuickStart() {
  const { site, card } = useSite()
  const [slug, setSlug] = useState(site.areas[0]?.slug ?? '')
  const [industry, setIndustry] = useState('')
  const area = site.areas.find((a) => a.slug === slug)
  const run = nextRun(area, industry)
  const skipped = !!industry && !!run && run.id !== nextRun(area)?.id
  const qty = Math.min(card.qty_max, Math.max(card.qty_min, Q.qty))
  const price = campaignEstimate(card, area?.name ?? '', qty)
  return (
    <form action="/request" method="get" data-noabar="" data-testid="quick-start" onSubmit={() => emitTrack({ k: 'run_pick', d: { area: slug, from: 'hero' } })} className="w-full rounded-2xl bg-white p-4 text-black shadow-2xl shadow-black/40 sm:p-5">
      <p className="sr-only">{Q.title}</p>
      <div className="grid gap-3 min-[360px]:grid-cols-2">
        <label className="block min-w-0"><span className="mb-1.5 block text-[0.8125rem] font-semibold text-mid">{Q.area}</span>
          <span className="relative block"><MapPin className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-brand-dark" aria-hidden="true" />
            <select name="area" value={slug} onChange={(e) => setSlug(e.target.value)} className={field}>{site.areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select></span></label>
        <label className="block min-w-0"><span className="mb-1.5 block text-[0.8125rem] font-semibold text-mid">{Q.industry}</span>
          <span className="relative block"><Store className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-brand-dark" aria-hidden="true" />
            <select name="industry" value={industry} onChange={(e) => setIndustry(e.target.value)} className={field}><option value="">{Q.any}</option>{site.industries.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></span></label>
      </div>
      {run && <input type="hidden" name="run" value={run.id} />}
      <div className="mt-3 flex items-center gap-3 rounded-xl bg-cream p-3" aria-live="polite">
        {run ? <DateTile iso={run.run_date} /> : null}
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-bold text-black">{run ? `${skipped ? 'First available run' : 'Next run'}: ${runDate(run.run_date)}` : `No open date in ${area?.name ?? 'this area'} yet`}</p>
          <p className="text-mid">{run ? `${run.open_slots} of ${run.capacity} slots open` : 'Ask and we suggest one'}</p>
        </div>
        <p className="shrink-0 text-right"><span className="block text-xs text-mid">About</span><span key={price.total} className="stat-value font-display text-2xl font-extrabold leading-none text-black">${price.total.toLocaleString('en-CA')}</span></p>
      </div>
      <button type="submit" className={`${btn} mt-3 w-full`}>{Q.cta}<Arrow /></button>
      <p className="mt-2.5 text-center text-xs text-mid">{quickLine(qty)}. {Q.note}</p>
    </form>
  )
}
