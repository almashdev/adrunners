import { describe, expect, it } from 'vitest';
import { calcDistPrice, calcPrintPrice, estimate, rateCard } from '@/lib/pricing';
import type { SiteData } from '@/lib/site-types';

// The rate card as seeded by db/migrations/0008 (the numbers of the original site).
const site: SiteData = {
  settings: { dist_base_cents_per_door: 8, bundle_discount_pct: 10, qty_min: 500, qty_max: 25000, qty_step: 500 },
  areas: [['Mississauga', 1], ['Oakville', 1.05], ['Etobicoke', 1], ['Brampton', 0.97], ['Burlington', 1.08]].map(([name, m]) => ({ slug: String(name).toLowerCase(), name: String(name), icon: null, headline: '', intro: '', meta_title: '', meta_description: '', dist_mult: Number(m), households: null, updated_at: '', runs: [], near: [], map: null })),
  slot_types: [], industries: [],
  rates: [['print_base', '4x7', 0.06], ['print_base', '4x9', 0.075], ['print_base', '4x11', 0.09], ['print_base', '5.5x8.5', 0.11], ['color_mult', 'Full Colour', 1], ['color_mult', 'One Side Colour', 0.82], ['color_mult', 'Black & White', 0.6],
    ['sides_mult', 'Single Sided', 1], ['sides_mult', 'Double Sided', 1.55], ['paper_add', 'Standard', 0], ['paper_add', 'Heavy Stock (16pt)', 0.008], ['paper_add', 'Premium (18pt)', 0.014],
    ['qty_break', '500', 1], ['qty_break', '1000', 0.88], ['qty_break', '2500', 0.8], ['qty_break', '5000', 0.74], ['qty_break', '10000', 0.68], ['qty_break', '25000', 0.62],
    ['freq_mult', 'One-Time', 1], ['freq_mult', 'Monthly (4 drops)', 3.6], ['freq_mult', 'Bi-Weekly (8 drops)', 6.8]].map(([kind, key, value]) => ({ kind: String(kind), key: String(key), value: Number(value) }))
};
const card = rateCard(site);

// The original site's formulas, kept here as the reference the port must match for every combination.
const BASE: Record<string, number> = { '4x7': 0.06, '4x9': 0.075, '4x11': 0.09, '5.5x8.5': 0.11 }, COLOR: Record<string, number> = { 'Full Colour': 1, 'One Side Colour': 0.82, 'Black & White': 0.6 };
const SIDES: Record<string, number> = { 'Single Sided': 1, 'Double Sided': 1.55 }, PAPER: Record<string, number> = { Standard: 0, 'Heavy Stock (16pt)': 0.008, 'Premium (18pt)': 0.014 };
const BREAKS: Array<[number, number]> = [[500, 1], [1000, 0.88], [2500, 0.8], [5000, 0.74], [10000, 0.68], [25000, 0.62]];
const AREA: Record<string, number> = { Mississauga: 1, Oakville: 1.05, Etobicoke: 1, Brampton: 0.97, Burlington: 1.08 }, FREQ: Record<string, number> = { 'One-Time': 1, 'Monthly (4 drops)': 3.6, 'Bi-Weekly (8 drops)': 6.8 };
const oldPrint = (q: number, s: string, c: string, d: string, p: string) => Math.round(q * (BASE[s]! + PAPER[p]!) * COLOR[c]! * SIDES[d]! * BREAKS.reduce((a, [t, m]) => (q >= t ? m : a), 1));
const oldDist = (q: number, a: string[], f: string) => Math.round(q * 0.08 * (a.length ? a.reduce((s, x) => s + AREA[x]!, 0) / a.length : 1) * FREQ[f]!);

describe('pricing', () => {
  it('prints the same price as the original site for every option and quantity', () => {
    for (const s of Object.keys(BASE)) for (const c of Object.keys(COLOR)) for (const d of Object.keys(SIDES)) for (const p of Object.keys(PAPER)) for (const q of [500, 999, 1000, 2500, 4500, 5000, 10000, 24500, 25000]) {
      expect(calcPrintPrice(card, q, s, c, d, p), `${q} ${s} ${c} ${d} ${p}`).toBe(oldPrint(q, s, c, d, p));
    }
  });
  it('distributes at the same price as the original site', () => {
    for (const f of Object.keys(FREQ)) for (const a of [[], ['Mississauga'], ['Oakville', 'Brampton'], Object.keys(AREA)]) for (const q of [500, 2500, 25000]) expect(calcDistPrice(card, q, a, f)).toBe(oldDist(q, a, f));
  });
  it('gives the default calculator estimate with the 10% bundle discount', () => {
    const e = estimate(card, { tab: 'Bundle Both', size: '4x9', color: 'Full Colour', sides: 'Double Sided', paper: 'Standard', printQuantity: 2500, areas: ['Mississauga'], distQuantity: 2500, frequency: 'One-Time' });
    const sub = oldPrint(2500, '4x9', 'Full Colour', 'Double Sided', 'Standard') + oldDist(2500, ['Mississauga'], 'One-Time');
    expect(e).toEqual({ printPrice: oldPrint(2500, '4x9', 'Full Colour', 'Double Sided', 'Standard'), distPrice: 200, bundleDiscount: Math.round(sub * 0.1), total: sub - Math.round(sub * 0.1) });
  });
  it('prices only what the tab shows and holds the quantity inside the range', () => {
    expect(estimate(card, { tab: 'Printing', size: '4x9', color: 'Full Colour', sides: 'Single Sided', paper: 'Standard', printQuantity: 1000 }).distPrice).toBe(0);
    expect(estimate(card, { tab: 'Distribution', areas: ['Oakville'], distQuantity: 9_999_999, frequency: 'One-Time' }).distPrice).toBe(oldDist(25000, ['Oakville'], 'One-Time'));
    expect(estimate(card, { tab: 'Distribution', areas: ['Oakville'], distQuantity: -5, frequency: 'One-Time' }).bundleDiscount).toBe(0);
  });
});
