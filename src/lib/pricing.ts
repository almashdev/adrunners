import { upsell } from '@almash/kit/upsell';
import type { SiteData } from './site-types';

// The estimate maths of the original site, unchanged. The numbers come from the rate card rows (app.rate, app.area,
// app.setting), so staff change a price without a deploy. One implementation: the calculator and the server both use it.
export interface RateCard {
  print_base: Record<string, number>; color_mult: Record<string, number>; sides_mult: Record<string, number>; paper_add: Record<string, number>;
  /** quantity at or above the threshold uses the multiplier */ qty_breaks: Array<[number, number]>;
  freq_mult: Record<string, number>; area_mult: Record<string, number>;
  /** dollars per door */ dist_base: number; /** 0.1 is ten percent */ bundle_discount: number;
  qty_min: number; qty_max: number; qty_step: number;
}

export function rateCard(site: SiteData): RateCard {
  const of = (kind: string) => Object.fromEntries(site.rates.filter((r) => r.kind === kind).map((r) => [r.key, Number(r.value)]));
  const n = (k: string, d: number) => { const v = Number(site.settings[k]); return Number.isFinite(v) ? v : d; };
  return {
    print_base: of('print_base'), color_mult: of('color_mult'), sides_mult: of('sides_mult'), paper_add: of('paper_add'), freq_mult: of('freq_mult'),
    qty_breaks: site.rates.filter((r) => r.kind === 'qty_break').map((r) => [Number(r.key), Number(r.value)] as [number, number]).filter(([q]) => q <= n('qty_max', 25000)).sort((a, b) => a[0] - b[0]),
    area_mult: Object.fromEntries(site.areas.map((a) => [a.name, Number(a.dist_mult)])),
    dist_base: n('dist_base_cents_per_door', 8) / 100, bundle_discount: n('bundle_discount_pct', 10) / 100,
    qty_min: n('qty_min', 500), qty_max: n('qty_max', 25000), qty_step: n('qty_step', 500)
  };
}

export function calcPrintPrice(c: RateCard, qty: number, size: string, color: string, sides: string, paper: string): number {
  const base = c.print_base[size] ?? 0.075;
  const cm = c.color_mult[color] ?? 1, sm = c.sides_mult[sides] ?? 1, pm = c.paper_add[paper] ?? 0;
  const qtyMult = c.qty_breaks.reduce((acc, [threshold, mult]) => (qty >= threshold ? mult : acc), 1);
  return Math.round(qty * (base + pm) * cm * sm * qtyMult);
}

export function calcDistPrice(c: RateCard, qty: number, areas: string[], frequency: string): number {
  const areaMult = areas.length > 0 ? areas.reduce((s, a) => s + (c.area_mult[a] ?? 1), 0) / areas.length : 1;
  return Math.round(qty * c.dist_base * areaMult * (c.freq_mult[frequency] ?? 1));
}

export type EstimateTab = 'Printing' | 'Distribution' | 'Bundle Both';
export interface EstimateConfig {
  tab: EstimateTab; size?: string; color?: string; sides?: string; paper?: string; printQuantity?: number;
  areas?: string[]; distQuantity?: number; frequency?: string;
}
export interface Estimate { printPrice: number; distPrice: number; bundleDiscount: number; total: number }

/** The whole estimate in dollars, from a configuration. The server runs this again on what the browser sent. */
export function estimate(c: RateCard, cfg: EstimateConfig): Estimate {
  const showPrint = cfg.tab === 'Printing' || cfg.tab === 'Bundle Both', showDist = cfg.tab === 'Distribution' || cfg.tab === 'Bundle Both';
  const clampQ = (q: unknown) => Math.min(c.qty_max, Math.max(c.qty_min, Math.round(Number(q) || c.qty_min)));
  const printPrice = showPrint ? calcPrintPrice(c, clampQ(cfg.printQuantity), cfg.size ?? '', cfg.color ?? '', cfg.sides ?? '', cfg.paper ?? '') : 0;
  const distPrice = showDist ? calcDistPrice(c, clampQ(cfg.distQuantity), cfg.areas ?? [], cfg.frequency ?? '') : 0;
  const subtotal = printPrice + distPrice;
  const bundleDiscount = cfg.tab === 'Bundle Both' ? Math.round(subtotal * c.bundle_discount) : 0;
  return { printPrice, distPrice, bundleDiscount, total: subtotal - bundleDiscount };
}

export interface Nudge { text: string; button: string; addQty: number }
const num = (n: number) => n.toLocaleString('en-CA');
const cents = (d: number) => `${(d * 100).toFixed(1).replace(/\.0$/, '')} cents`;
/**
 * REQ-103 (kit upsell): "Add 500 more and the 5,000 volume price applies". From the rate card's own quantity breaks and the same
 * calcPrintPrice, so the nudge is never worked out apart from the estimate. Printing only (distribution has no breaks).
 */
export function printNudge(c: RateCard, cfg: EstimateConfig): Nudge | null {
  if (cfg.tab !== 'Printing' && cfg.tab !== 'Bundle Both') return null;
  const q = Math.min(c.qty_max, Math.max(c.qty_min, Math.round(Number(cfg.printQuantity) || c.qty_min)));
  const price = (n: number) => calcPrintPrice(c, n, cfg.size ?? '', cfg.color ?? '', cfg.sides ?? '', cfg.paper ?? '');
  const now = price(q);
  // a break may make the whole order cheaper than now: the decision never sees a price below today's, the words say it
  const steps = c.qty_breaks.filter(([t]) => t > q && t <= c.qty_max).map(([t]) => ({ at: t, priceCents: Math.max(price(t), now) * 100, name: `${num(t)} volume price`, maxAdd: Math.max(c.qty_step, Math.round(t * 0.2)) }));
  const u = upsell({ units: q, totalCents: now * 100, steps });
  if (!u) return null;
  const extra = price(u.toUnits) - now;
  // on the Bundle tab the total also holds distribution and the bundle discount: the words speak of the printing only
  const of = cfg.tab === 'Bundle Both' ? 'for the printing' : 'in total';
  const more = extra > 0 ? `for $${num(extra)} more ${of}` : extra < 0 ? `and ${cfg.tab === 'Bundle Both' ? 'the printing' : 'the total'} is $${num(-extra)} lower` : 'at no extra cost';
  return { text: `Add ${num(u.addUnits)} more and the ${u.step} applies, ${more}. Each costs about ${cents(price(u.toUnits) / u.toUnits)} instead of ${cents(now / q)}.`, button: `Add ${num(u.addUnits)}`, addQty: u.addUnits };
}

/** Delivery alone, one time, per 1,000 doors in an area: the figure the area lists and the price tables show, from the live rate card. */
export const perThousand = (site: Parameters<typeof rateCard>[0]) => {
  const c = rateCard(site), once = Object.keys(c.freq_mult)[0] ?? '';
  // to the cent, as the place pages say it (app.seo_page price_per_1000): calcDistPrice rounds a whole order to dollars
  return (area: string): string => `$${(1000 * c.dist_base * (c.area_mult[area] ?? 1) * (c.freq_mult[once] ?? 1)).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
