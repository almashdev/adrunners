'use client'

import { useState } from 'react'
import { campaignEstimate } from '@/features/request/quick'
import { useSite } from './SiteContext'
import { breakEven, COMPARE, QUICK } from './home-copy'

// Arithmetic on the visitor's own number, no promise of a result: what the campaign costs, over what a customer is worth.
export function BreakEven() {
  const { site, card } = useSite()
  const E = COMPARE.even
  const [v, setV] = useState(String(E.start))
  const area = site.areas[0]?.name ?? '', qty = Math.min(card.qty_max, Math.max(card.qty_min, QUICK.qty))
  const total = campaignEstimate(card, area, qty).total
  const r = breakEven(total, Number(v), qty)
  return (
    <div className="rv mt-5 grid gap-6 rounded-2xl border border-black/10 bg-white p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-center" data-testid="break-even">
      <div><h3 className="font-display text-xl font-extrabold text-black">{E.title}</h3><p className="mt-1 text-mid">{E.lead}</p>
        <label className="mt-4 block text-sm font-semibold text-black" htmlFor="be-worth">{E.label}</label>
        <span className="mt-1.5 flex h-12 max-w-[14rem] items-center rounded-xl border border-black/20 bg-white pl-4 font-display text-xl font-bold focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/30">$<input id="be-worth" inputMode="numeric" maxLength={6} value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} className="h-full w-full min-w-0 bg-transparent pl-1 pr-3 text-xl outline-none" /></span></div>
      <p className="text-pretty font-display text-xl font-bold leading-snug text-black sm:text-2xl" aria-live="polite">{r
        ? <><span className="text-brand-dark">{r.customers} new customer{r.customers === 1 ? '' : 's'}</span> cover{r.customers === 1 ? 's' : ''} a campaign of {qty.toLocaleString('en-CA')} door hangers in {area} at about ${total.toLocaleString('en-CA')}. <span className="mt-2 block text-base font-medium text-mid">That is 1 in every {r.oneIn.toLocaleString('en-CA')} doors. We cannot promise how many will call; the sum is yours to check.</span></>
        : 'Type an amount above zero to see the sum.'}</p>
    </div>
  )
}
