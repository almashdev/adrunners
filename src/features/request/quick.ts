import { estimate, type Estimate, type RateCard } from '@/lib/pricing'
import type { SiteArea, SiteRun } from '@/lib/site-types'

// What the hero's quick start and the request summary work out from an area, an industry and a quantity. Pure.
/** The first run with an open slot where the industry is still free. */
export const nextRun = (area: SiteArea | undefined, industry = ''): SiteRun | undefined =>
  area?.runs.find((r) => r.open_slots > 0 && !(industry && industry !== 'other' && r.taken.includes(industry)))

const has = (o: Record<string, number>, want: string) => (want in o ? want : Object.keys(o)[0] ?? '')
/** Full colour, both sides, standard paper, one drop: the campaign the site quotes when nothing else is chosen. */
export function campaignEstimate(card: RateCard, areaName: string, qty: number, size = '4x9'): Estimate {
  return estimate(card, { tab: 'Bundle Both', size: has(card.print_base, size), color: has(card.color_mult, 'Full Colour'), sides: has(card.sides_mult, 'Double Sided'), paper: has(card.paper_add, 'Standard'),
    printQuantity: qty, distQuantity: qty, areas: areaName ? [areaName] : [], frequency: has(card.freq_mult, 'One-Time') })
}
/** The address the quick start opens: everything chosen so far travels in it. */
export function requestHref(o: { area?: string; run?: string; industry?: string; qty?: number; slot?: string }): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v) q.set(k, String(v))
  const s = q.toString()
  return s ? `/request?${s}` : '/request'
}
