import { estimate, type Estimate, type EstimateConfig, type RateCard } from '@/lib/pricing'
import type { SiteArea, SiteRun } from '@/lib/site-types'

// What the hero's quick start and the request summary work out from an area, an industry and a quantity. Pure.
/** The first run with an open slot where the industry is still available. */
export const nextRun = (area: SiteArea | undefined, industry = ''): SiteRun | undefined =>
  area?.runs.find((r) => r.open_slots > 0 && !(industry && industry !== 'other' && r.taken.includes(industry)))

const has = (o: Record<string, number>, want: string) => (want in o ? want : Object.keys(o)[0] ?? '')
/** What the advertiser asks for: we print and deliver, or we deliver pieces they already have. */
export type Need = 'both' | 'delivery'
/** Full colour, both sides, standard paper, one drop: the campaign the site quotes when nothing else is chosen. The request sends the same
 *  configuration the price beside it came from: the print desk and the quote read "Distribution" as "brings their own pieces" (0094). */
export const campaignConfig = (card: RateCard, areaName: string, qty: number, need: Need = 'both', size = '4x9'): EstimateConfig => {
  const delivery = { distQuantity: qty, areas: areaName ? [areaName] : [], frequency: has(card.freq_mult, 'One-Time') }
  return need === 'delivery' ? { tab: 'Distribution', ...delivery } : { tab: 'Bundle Both', size: has(card.print_base, size), color: has(card.color_mult, 'Full Colour'), sides: has(card.sides_mult, 'Double Sided'), paper: has(card.paper_add, 'Standard'), printQuantity: qty, ...delivery }
}
export const campaignEstimate = (card: RateCard, areaName: string, qty: number, need: Need = 'both'): Estimate => estimate(card, campaignConfig(card, areaName, qty, need))
/** The address the quick start opens: everything chosen so far travels in it. */
export function requestHref(o: { area?: string; run?: string; industry?: string; qty?: number; slot?: string }): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v) q.set(k, String(v))
  const s = q.toString()
  return s ? `/request?${s}` : '/request'
}
