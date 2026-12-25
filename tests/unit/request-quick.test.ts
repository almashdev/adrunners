import { describe, expect, it } from 'vitest'
import { campaignConfig, campaignEstimate, nextRun, requestHref } from '@/features/request/quick'
import { campaignConfig as appConfig } from '../../apps/adrunners-native/src/screens/account/util'
import { breakEven } from '@/features/site/home-copy'
import { estimate, rateCard } from '@/lib/pricing'
import type { SiteArea, SiteData } from '@/lib/site-types'

const run = (id: string, open_slots: number, taken: string[] = []) => ({ id, run_date: '2027-01-10', capacity: 8, open_slots, taken })
const area = { slug: 'oakville', name: 'Oakville', dist_mult: 1.2, runs: [run('full', 0), run('a', 3, ['dental']), run('b', 8)] } as unknown as SiteArea
const site = { settings: { bundle_discount_pct: 10 }, areas: [area], slot_types: [], industries: [], rates: [
  { kind: 'print_base', key: '4x9', value: 0.08 }, { kind: 'color_mult', key: 'Full Colour', value: 1 }, { kind: 'sides_mult', key: 'Double Sided', value: 1.2 }, { kind: 'paper_add', key: 'Standard', value: 0 },
  { kind: 'qty_break', key: '1000', value: 1 }, { kind: 'dist_base', key: 'base', value: 0.1 }, { kind: 'freq_mult', key: 'One-Time', value: 1 }] } as unknown as SiteData

describe('the quick start', () => {
  it('skips a full run and a run where the industry is taken', () => {
    expect(nextRun(area)?.id).toBe('a'); expect(nextRun(area, 'dental')?.id).toBe('b'); expect(nextRun(area, 'other')?.id).toBe('a'); expect(nextRun(undefined)).toBeUndefined()
  })
  it('carries the choices to the request form and drops the empty ones', () => {
    expect(requestHref({ area: 'oakville', run: 'b', industry: 'dental', qty: 2500 })).toBe('/request?area=oakville&run=b&industry=dental&qty=2500')
    expect(requestHref({ area: '', run: undefined })).toBe('/request')
  })
  it('says who prints: the print desk skips a "Distribution" slot, so only delivery only may send it (0094)', () => {
    const card = rateCard(site)
    expect(campaignConfig(card, 'Oakville', 2500)).toMatchObject({ tab: 'Bundle Both', size: '4x9', printQuantity: 2500, distQuantity: 2500 })
    const own = campaignConfig(card, 'Oakville', 2500, 'delivery'); expect(own).toEqual({ tab: 'Distribution', distQuantity: 2500, areas: ['Oakville'], frequency: 'One-Time' })
    const e = campaignEstimate(card, 'Oakville', 2500, 'delivery'); expect(e.printPrice).toBe(0); expect(e.total).toBe(e.distPrice)
    // the app builds the same configuration
    for (const need of ['both', 'delivery'] as const) expect(appConfig(card, 'Oakville', 2500, need)).toEqual(campaignConfig(card, 'Oakville', 2500, need))
  })
  it('quotes the same sum as the calculator: print and delivery less the bundle discount', () => {
    const card = rateCard(site), e = campaignEstimate(card, 'Oakville', 2500)
    expect(e.total).toBe(e.printPrice + e.distPrice - e.bundleDiscount); expect(e.total).toBeGreaterThan(0)
    expect(e).toEqual(estimate(card, { tab: 'Bundle Both', size: '4x9', color: 'Full Colour', sides: 'Double Sided', paper: 'Standard', printQuantity: 2500, distQuantity: 2500, areas: ['Oakville'], frequency: 'One-Time' }))
  })
})
describe('break-even', () => {
  it('counts whole customers and the doors behind each', () => {
    expect(breakEven(600, 250, 2500)).toEqual({ customers: 3, oneIn: 833 }); expect(breakEven(600, 5000, 2500)).toEqual({ customers: 1, oneIn: 2500 })
    expect(breakEven(600, 0, 2500)).toBeNull(); expect(breakEven(0, 250, 2500)).toBeNull()
  })
})
