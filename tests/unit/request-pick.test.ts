import { describe, expect, it } from 'vitest'
import * as app from '../../apps/adrunners-native/src/screens/results/model'
import { DELIVERY, PICKED_MESSAGE, pickedNote, pickKind, pickRun, requestKinds } from '@/features/request/pick'
import { campaignEstimate } from '@/features/request/quick'
import { rateCard } from '@/lib/pricing'
import type { SiteArea, SiteData } from '@/lib/site-types'

const run = (id: string, run_date: string, open_slots: number, taken: string[] = []) => ({ id, run_date, capacity: 8, open_slots, taken })
const area = (slug: string, name: string, dist_mult: number, runs: ReturnType<typeof run>[]) => ({ slug, name, dist_mult, runs }) as unknown as SiteArea
const areas = [area('a', 'Alpha', 1.2, [run('a1', '2027-02-01', 8)]), area('b', 'Beta', 1, [run('full', '2027-02-02', 0), run('b2', '2027-04-15', 5), run('b1', '2027-03-15', 1, ['dental'])]), area('c', 'Gamma', 1, [run('c1', '2027-03-20', 2, ['dental'])])]
const make = (list: SiteArea[]) => ({ settings: { bundle_discount_pct: 10, qty_min: 500, dist_base_cents_per_door: 10 }, areas: list, industries: [{ id: 'dental', name: 'Dental' }], slot_types: [{ id: 'door_hanger', name: 'Door hanger' }, { id: 'flyer', name: 'Flyer' }], rates: [
  { kind: 'print_base', key: '4x9', value: 0.08 }, { kind: 'color_mult', key: 'Full Colour', value: 1 }, { kind: 'sides_mult', key: 'Double Sided', value: 1.2 }, { kind: 'paper_add', key: 'Standard', value: 0 }, { kind: 'qty_break', key: '1000', value: 1 }, { kind: 'freq_mult', key: 'One-Time', value: 1 }] }) as unknown as SiteData
const site = make(areas), card = rateCard(site)

describe('pick a kind, we pick the run (REQ-148)', () => {
  it('takes the cheapest area, then the soonest date, never a full run or one where the industry is taken', () => {
    expect(pickRun(areas, card)?.run.id).toBe('b1'); expect(pickRun(areas, card, 'dental')?.run.id).toBe('b2'); expect(pickRun(areas, card, 'other')?.run.id).toBe('b1')
    expect(pickRun([areas[0]!], card)?.run.id).toBe('a1'); expect(pickRun([], card)).toBeNull()
  })
  it('the app picks the same run and says the same words', () => {
    for (const industry of ['', 'dental', 'other']) expect(app.pickRun(areas, card.area_mult, industry)?.run.id).toBe(pickRun(areas, card, industry)?.run.id)
    expect(app.pickedNote('Beta', 'May 1')).toBe(pickedNote('Beta', 'May 1')); expect(app.PICKED_MESSAGE).toBe(PICKED_MESSAGE)
  })
  it('the price on a kind is the price of the form it opens', () => {
    const kinds = requestKinds(site); expect(kinds.map((k) => k.code)).toEqual(['door_hanger', 'flyer', DELIVERY])
    for (const k of kinds) { const p = pickKind(site, k.code)!; expect(k.from_cents).toBe(campaignEstimate(card, p.area.name, card.qty_min, p.need).total * 100); expect(k.open).toBe(true) }
    expect(pickKind(site, DELIVERY)).toMatchObject({ need: 'delivery', slot: 'door_hanger' }); expect(kinds[2]!.from_cents).toBe(5000)   // 500 doors at 10 cents
  })
  it('an unknown kind picks nothing, and with no open run every kind says so', () => {
    expect(pickKind(site, 'billboard')).toBeNull()
    const none = make([areas[1]!].map((a) => ({ ...a, runs: a.runs.slice(0, 1) })))
    expect(pickKind(none, 'flyer')).toBeNull(); expect(requestKinds(none).map((k) => [k.open, k.from_cents])).toEqual([[false, null], [false, null], [false, null]])
  })
})
