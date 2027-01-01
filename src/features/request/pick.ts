import type { Kind } from '@almash/kit/by-category'
import { rateCard, type RateCard } from '@/lib/pricing'
import type { SiteArea, SiteData, SiteRun } from '@/lib/site-types'
import { isFree } from '@/features/waitlist/rules'
import { campaignEstimate, type Need } from './quick'

// Book by kind (REQ-148): the advertiser picks what goes out, we pick where and when. Pure; the app keeps the same pickRun (screens/results/model.ts).
/** The kind beside the slot types: the advertiser brings printed pieces. */
export const DELIVERY = 'delivery'
export interface Pick { slot: string; need: Need; area: SiteArea; run: SiteRun }

/** The open run that costs least, the soonest date first. Printing costs the same everywhere, so the area rate decides. */
export function pickRun(areas: readonly SiteArea[], card: { area_mult: RateCard['area_mult'] }, industry = ''): { area: SiteArea; run: SiteRun } | null {
  const open = areas.flatMap((area) => area.runs.filter((run) => isFree(run, industry)).map((run) => ({ area, run, rate: card.area_mult[area.name] ?? 1 })))
  const [best] = open.sort((a, b) => a.rate - b.rate || a.run.run_date.localeCompare(b.run.run_date) || a.area.name.localeCompare(b.area.name))
  return best ? { area: best.area, run: best.run } : null
}

/** What the form opens with for a kind, or null: no such kind, or no open run. */
export function pickKind(site: SiteData, code: string, industry = ''): Pick | null {
  const slot = code === DELIVERY ? site.slot_types[0] : site.slot_types.find((t) => t.id === code), best = pickRun(site.areas, rateCard(site), industry)
  return slot && best ? { slot: slot.id, need: code === DELIVERY ? 'delivery' : 'both', ...best } : null
}

/** The kinds with their price for the smallest run we deliver: the same sum the form shows when it opens. */
export function requestKinds(site: SiteData): Kind[] {
  const card = rateCard(site), best = pickRun(site.areas, card), per = `for ${card.qty_min.toLocaleString('en-CA')} doors`
  const kind = (code: string, label: string, line: string, need: Need): Kind => ({ code, label, line, per, open: !!best, href: `/request?pick=${encodeURIComponent(code)}`,
    from_cents: best ? Math.round(campaignEstimate(card, best.area.name, card.qty_min, need).total * 100) : null })
  return site.slot_types.length === 0 ? [] : [...site.slot_types.map((t) => kind(t.id, t.name, 'Printed and delivered', 'both')), kind(DELIVERY, 'Delivery only', 'You bring the printed pieces', 'delivery')]
}

export const KINDS_TITLE = 'Pick a kind, we pick the run'
export const KINDS_LEAD = 'You get the lowest price with a place still open, on the soonest date.'
export const KINDS_WORDS = { ask: 'We confirm the price first', none: 'No open run right now' }
export const pickedNote = (area: string, date: string) => `We picked ${area}, ${date}: the lowest price with a place still open. If it fills first, we offer you the next date at the same price. Change anything you like.`
/** What the team reads on the request: they may move it without asking again. */
export const PICKED_MESSAGE = 'We picked the run: the next date at the same price is fine.'
