import Link from 'next/link'
import { runDate } from '@/features/request/OpenRuns'
import type { SiteArea, SiteData } from '@/lib/site-types'
import { isFull } from './rules'

/** When every run of an area is full: the nearest areas that still have room. Nothing otherwise. */
export function NearAreas({ site, area }: { site: SiteData; area: SiteArea }) {
  if (!area.runs.length || area.runs.some((r) => !isFull(r))) return null
  const free = area.near.flatMap((s) => { const a = site.areas.find((x) => x.slug === s), r = a?.runs.find((x) => !isFull(x)); return a && r ? [{ a, r }] : [] }).slice(0, 3)
  if (!free.length) return null
  return (
    <div className="mt-6" data-testid="near-areas"><p className="font-semibold text-black">Room right now close by</p>
      <ul className="mt-2 flex flex-wrap gap-2">{free.map(({ a, r }) => <li key={a.slug}><Link href={`/request?area=${a.slug}&run=${r.id}`} className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-white px-4 font-semibold text-brand-dark">{a.name}, {runDate(r.run_date)}</Link></li>)}</ul></div>
  )
}
