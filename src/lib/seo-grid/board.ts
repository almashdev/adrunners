// The data cards of a grid page (REQ-081/082, owner list section C of the SEO data plan). Two kinds, both real:
//  1. the shared place blocks of @almash/kit/place-data for the page's place (census, weather, daylight, places around);
//     a block with no dataset for the place is hidden, never filled with a guess;
//  2. AdRunners' own blocks, taken from the same tables that write the page text (formats, services, papers, schedules,
//     the industry guide). Prices are never written here: the estimate on /request is the one price.
import path from 'node:path';
import { dataset, makeCtx, placeBoard, rowOf, type PlaceRef, type Source } from '@almash/kit/place-data';
import type { VizSection } from '@almash/kit/seo-viz';
import { FORMATS, SERVICES, CAMPAIGN } from './campaign.ts';
import { FREQUENCIES, PAPERS, SIZES } from './defs.ts';
import { placeBySlug, placeIndex, type Place } from './places.ts';
import { calcPrintPrice, rateCard } from '../pricing.ts';
import { bpText, bundleFacts, shareText } from '../../features/site/pages-copy.ts';
import type { SiteData } from '../site-types.ts';

/** Shared blocks section C of the plan uses (A1 to A15 that exist today, A26, A28, A51). The kit hides each one that has no data. */
export const SHARED = ['people', 'age', 'dwellings', 'tenure', 'built', 'income', 'languages', 'commute', 'climate', 'daylight', 'nearby'] as const;
const DATA_DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'place-data');
const ref = (p: Place): PlaceRef => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.feature, parent: p.parent });

const factsOf = (items: Array<{ facts: Array<[string, string]> }>, key: string): string[] => items.map((i) => i.facts.find(([k]) => k === key)?.[1] ?? '');
const ownBlocks = (industry: { name: string; blurb: string; tips: string[] } | null): VizSection[] => {
  const out: VizSection[] = [];
  if (industry) out.push({ id: 'industry', heading: `${industry.name}: what works`, icon: 'sparkle', paras: [industry.blurb, ...industry.tips] });
  out.push({ id: 'services', heading: 'Print only, distribution only, or both', icon: 'box', paras: ['Choose what AdRunners does for you. Each service says who prints and who places the pieces.'],
    table: { head: ['Service', 'AdRunners does', 'You do'], rows: SERVICES.map((s) => [s.name, s.facts.find(([k]) => k === 'AdRunners does')?.[1] ?? '', s.facts.find(([k]) => k === 'You do')?.[1] ?? '']) } });
  out.push({ id: 'formats', heading: 'Door hanger or flyer', icon: 'tag', paras: ['How each format reaches a household.'],
    table: { head: ['Format', 'Placed', 'Seen by'], rows: FORMATS.map((f, i) => [f.name, factsOf(FORMATS, 'Placed')[i]!, factsOf(FORMATS, 'Seen by')[i]!]) } });
  out.push({ id: 'papers', heading: 'Paper and sizes', icon: 'palette', paras: ['The paper stocks and card sizes on the rate card.'],
    table: { head: ['Choice', 'Detail'], rows: [...PAPERS.filter((p) => p.blurb).map((p) => [p.name, p.blurb]), ...SIZES.filter((s) => s.blurb).map((s) => [s.name, s.blurb])] } });
  out.push({ id: 'schedule', heading: 'One drop or a repeating schedule', icon: 'calendar', paras: ['How often households see the piece.'],
    timeline: FREQUENCIES.map((f) => ({ when: f.facts[0]![1] === '1' ? '1 drop' : f.facts[0]![1].replace(/^(\d+)/, '$1 drops'), title: f.name, sub: f.tips[0] })) });
  out.push({ id: 'tracking', heading: 'Track what the campaign brings in', icon: 'chart', paras: ['Print one way to tell which households responded.'],
    table: { head: ['Idea', 'How it works'], rows: [['QR code', 'Send the household to one page with a short link, and count the visits.'], ['Promo code', 'Print a code that only this campaign carries, and count the redemptions.'], ['Offer name', 'Ask callers to name the offer on the piece.']] } });
  return out;
};


// ---- prices, from the rate card the staff edit (read from site data at render time, never written in code)
const money = (v: number): string => { const t = v.toFixed(3); return `$${t.endsWith('0') ? v.toFixed(2) : t}`; };
const sizeName = (k: string): string => `${k.replace('x', ' x ')} in`;
function priceBlocks(site: SiteData | null): { sections: VizSection[]; sources: Source[] } {
  const none = { sections: [] as VizSection[], sources: [] as Source[] };
  if (!site || !site.rates.length) return none;
  const c = rateCard(site); const sizes = Object.entries(c.print_base); if (!sizes.length) return none;
  const sections: VizSection[] = [];
  const paper = Object.entries(c.paper_add).filter(([, v]) => v > 0).map(([k, v]) => [k, `adds ${money(v)} per piece`]);
  const breaks = c.qty_breaks.filter(([, m]) => m < 1).map(([q, m]) => [`${q.toLocaleString('en-CA')} pieces or more`, `${shareText(1 - m)} lower print rate per piece`]);
  const dbl = Object.entries(c.sides_mult).filter(([, m]) => m > 1).map(([k, m]) => [k, `print rate times ${m}`]);
  const half = c.print_base['5.5x8.5']; const example = half !== undefined && c.qty_min <= 1000 && c.qty_max >= 1000 ? calcPrintPrice(c, 1000, '5.5x8.5', 'Full Colour', 'Single Sided', 'Standard') : null;
  sections.push({ id: 'prices-print', heading: 'Print prices per piece', icon: 'tag', paras: ['The print rate of each size, from the rate card. The estimate on the request page adds paper, sides and quantity for your order.'],
    stats: example ? [{ value: `$${example.toLocaleString('en-CA')}`, label: '1,000 half-page pieces, one side, full colour, standard paper', key: true }] : undefined,
    table: { head: ['Choice', 'Rate'], rows: [...sizes.map(([k, v]) => [sizeName(k), `${money(v)} per piece`]), ...paper, ...dbl, ...breaks] } });
  const sched = Object.entries(c.freq_mult).map(([k, m]) => [k, m === 1 ? 'the base delivery price' : `${m} times the base delivery price`]);
  sections.push({ id: 'prices-delivery', heading: 'Delivery prices', icon: 'truck', paras: ['Delivery is priced per door, and the schedule and the area change the total. Booking print and delivery together takes the bundle discount.'],
    stats: [{ value: money(c.dist_base), unit: 'per door', label: 'Base delivery price', key: true }, ...(c.bundle_discount > 0 ? [{ value: shareText(c.bundle_discount), label: 'Bundle discount on print and delivery' }] : [])],
    table: sched.length ? { head: ['Schedule', 'Price'], rows: sched } : undefined });
  return { sections, sources: [] };
}

// ---- multi-slot savings, from the setting an Admin changes (the same tiers /bundles shows)
function bundleBlock(site: SiteData | null): { sections: VizSection[]; sources: Source[] } {
  const f = site ? bundleFacts(site.settings) : null, tiers = f?.tiers ?? [];
  if (!f || !tiers.length) return { sections: [], sources: [] };
  return { sections: [{ id: 'prices-bundles', heading: 'Book several runs, pay less on each', icon: 'tag', paras: [`Slots booked together in one campaign cost less each, before HST. All savings on a slot together stop at ${bpText(f.cap)}.`],
    table: { head: ['Slots in the campaign', 'Saving on each slot'], rows: tiers.map(([n, bp]) => [`${n} or more`, bpText(bp)]) } }], sources: [] };
}

// ---- holidays: the statutory days are worked out by rule for the year; the cultural calendar is a dataset
const nthMon = (y: number, m: number, n: number) => { const d = new Date(Date.UTC(y, m, 1)); return 1 + ((8 - d.getUTCDay()) % 7) + (n - 1) * 7; };
const easter = (y: number): Date => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(Date.UTC(y, mo - 1, da)); };
const VICTORIA = (y: number) => { const d = new Date(Date.UTC(y, 4, 24)); return 24 - ((d.getUTCDay() + 6) % 7); };
const fmtDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'long', day: 'numeric' });
const HOLIDAYS_SOURCE: Source = { name: 'Government of Canada, Public holidays in Canada; Ontario Employment Standards Act public holidays', url: 'https://www.canada.ca/en/canadian-heritage/services/commemorations-holidays/federal-holidays.html', licence: 'Open Government Licence Canada', vintage: 'worked out for the year by the published rules' };
function holidayBlocks(place: Place | null, now: Date, ontario: boolean): { sections: VizSection[]; sources: Source[] } {
  if (!place || place.country !== 'CA') return { sections: [], sources: [] };
  const today = new Date(now.toISOString().slice(0, 10)).getTime();
  const daysOf = (y: number): Array<[Date, string]> => {
    const u = (m: number, d: number) => new Date(Date.UTC(y, m, d)); const gf = easter(y); gf.setUTCDate(gf.getUTCDate() - 2);
    return [[u(0, 1), "New Year's Day"], [gf, 'Good Friday'], [u(6, 1), 'Canada Day'], [u(8, nthMon(y, 8, 1)), 'Labour Day'], [u(9, nthMon(y, 9, 2)), 'Thanksgiving'], [u(11, 25), 'Christmas Day'],
      ...(ontario ? [[u(1, nthMon(y, 1, 3)), 'Family Day'], [u(4, VICTORIA(y)), 'Victoria Day'], [u(11, 26), 'Boxing Day']] as Array<[Date, string]> : [])];
  };
  // the coming twelve months, so a page read in December plans the next year
  const y = now.getUTCFullYear(); const days = [...daysOf(y), ...daysOf(y + 1)].filter(([d]) => d.getTime() >= today && d.getTime() < today + 365 * 86_400_000);
  days.sort((a, b) => a[0].getTime() - b[0].getTime());
  const timeline = days.map(([d, name]) => ({ when: fmtDay(d), title: name, sub: String(d.getUTCFullYear()) }));
  return { sections: [{ id: 'holidays', heading: 'Coming holidays', icon: 'calendar', paras: [`Public holidays${ontario ? ' in Ontario' : ' across Canada'}. Plan the drop for the days before a long weekend, and avoid a day when households are away.`], timeline }], sources: [HOLIDAYS_SOURCE] };
}
function culturalBlock(now: Date): { sections: VizSection[]; sources: Source[] } {
  const d = dataset('cultural-calendar', DATA_DIR); const ev = (d?.rows.canada?.events ?? null) as Array<{ date: string; name: string; community?: string }> | null;
  if (!d || !Array.isArray(ev)) return { sections: [], sources: [] };
  const to = new Date(now.getTime() + 365 * 86_400_000).toISOString().slice(0, 10); const from = now.toISOString().slice(0, 10);
  const up = ev.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 16); if (!up.length) return { sections: [], sources: [] };
  return { sections: [{ id: 'cultural-calendar', heading: 'Cultural calendar', icon: 'globe', paras: ['Dates that many households mark in the coming year. Theme a campaign to the ones that fit your neighbours.'], timeline: up.map((e) => ({ when: fmtDay(new Date(`${e.date}T00:00:00Z`)), title: e.name, sub: e.community })) }], sources: [d.source] };
}
// ---- bylaws: a cited page of the city, never a summary from memory (dataset bylaws, row per place)
/** Districts the dataset has no row for, which a city's own by-laws cover. */
const CITY_OF: Record<string, string> = { Etobicoke: 'canada-ontario-toronto' };
const bylawRow = (place: Place) => rowOf(makeCtx({ ...ref(place), parent: CITY_OF[place.name] ?? place.parent }, undefined, DATA_DIR), 'bylaws');

function bylawBlock(place: Place | null): { sections: VizSection[]; sources: Source[] } {
  if (!place) return { sections: [], sources: [] };
  const r = bylawRow(place); if (!r) return { sections: [], sources: [] };
  if (typeof r.row.url !== 'string') return { sections: [], sources: [] };
  return { sections: [{ id: 'bylaws', heading: 'Local rules for flyers and door hangers', icon: 'shield', paras: [`${r.fallback ? `${place.name} is part of a larger city. ` : ''}Check the city's own by-law page for any rule on flyers, door hangers or signs before you print.`], links: [{ href: r.row.url, label: 'Official by-law page' }] }], sources: [r.source] };
}
// ---- mailbox mix: derived from the census share of home types, shown as an estimate
function mailboxBlock(place: Place | null): { sections: VizSection[]; sources: Source[] } {
  if (!place) return { sections: [], sources: [] };
  const r = rowOf(makeCtx(ref(place), undefined, DATA_DIR), 'census'); const sh = r?.row.dwellingShare as Record<string, unknown> | undefined; if (!r || !sh) return { sections: [], sources: [] };
  let lobby = 0, ground = 0; for (const [k, v] of Object.entries(sh)) { const x = typeof v === 'number' ? v : 0; if (/apartment|high|low-rise|condo|building/i.test(k)) lobby += x; else ground += x; }
  if (lobby + ground <= 0) return { sections: [], sources: [] };
  const total = lobby + ground; const g = Math.round((ground / total) * 100), l = 100 - g;
  return { sections: [{ id: 'mailboxes', heading: 'How pieces reach the homes here', icon: 'home', paras: [`An estimate from the home types in ${place.name}${r.fallback ? ' (figure for the wider area)' : ''}: houses and townhouses are delivered at the door, and apartment buildings through the lobby or the mail area. Canada Post does not publish mailbox types, so this is derived.`],
    chart: { caption: 'Estimated delivery mix', bars: [{ label: 'At the door or slot', value: g, text: `${g}%` }, { label: 'Lobby or mail area', value: l, text: `${l}%` }], max: 100 } }], sources: [r.source] };
}

/** The city's own by-law page for a delivery area, where the shared dataset cites one (a part of a city uses the city's). */
export function bylawUrl(areaName: string): string | null {
  const place = placeBySlug(areaSlugInGrid(areaName)); if (!place) return null;
  const url = bylawRow(place)?.row.url;
  return typeof url === 'string' ? url : null;
}
export const areaSlugInGrid = (areaName: string): string => `canada-ontario-${areaName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

/** The cards each kind of page is about (almash REQ-112). Every card on every page made two pages read 9 words in 10 the same. */
const CARDS: Record<string, readonly string[]> = {
  campaign: ['industry', 'prices-print', 'prices-delivery'], advertise: ['papers', 'formats', 'prices-print'], schedule: ['schedule', 'prices-delivery', 'prices-bundles', 'holidays'],
  services: ['services', 'prices-print', 'prices-delivery'], compare: ['formats', 'papers'], for: ['tracking', 'schedule'], in: ['services', 'holidays', 'cultural-calendar', 'bylaws', 'mailboxes']
};
/** What a page in a place says of the place: the homes a drop reaches. Everything else we hold about it stands once, on /in/<place>. */
const IN_PLACE = ['dwellings', 'nearby', 'mailboxes', 'bylaws'];
/** The cards for a page address (/campaign/..., /advertise/..., /in/...). A hub (one segment) has none. */
export function boardForPath(pagePath: string, site: SiteData | null = null, now: Date = new Date()): { sections: VizSection[]; sources: Source[] } | null {
  const segs = pagePath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean); if (segs.length < 2) return null;
  const inAt = segs.lastIndexOf('in'); const place = inAt >= 0 && inAt === segs.length - 2 ? placeBySlug(segs[inAt + 1]!) : null;
  const industry = segs[0] === 'campaign' ? CAMPAIGN.dims[0]!.items.find((i) => i.slug === segs[1]) ?? null : null;
  const shared = place ? placeBoard(makeCtx(ref(place), placeIndex().nearby(place, 8).map((n) => ref(n.place)), DATA_DIR), segs[0] === 'in' ? SHARED : IN_PLACE.filter((x) => (SHARED as readonly string[]).includes(x))) : { sections: [], sources: [] };
  const own = segs[0] === 'compare' && segs[1] === 'areas' ? [] : ownBlocks(industry);
  const extra = segs[0] === 'compare' && segs[1] === 'areas' ? [] : [priceBlocks(site), bundleBlock(site), holidayBlocks(place, now, place?.admin1 === '08'), culturalBlock(now), bylawBlock(place), mailboxBlock(place)];
  const hub = segs[0] === 'in', keep = new Set([...(CARDS[segs[0]!] ?? []), ...(hub ? SHARED : IN_PLACE)]);
  const sections = [...shared.sections, ...extra.flatMap((x) => x.sections), ...own].filter((x) => keep.has(x.id));
  const sources = [...new Map([...shared.sources, ...extra.filter((x) => x.sections.some((y) => keep.has(y.id))).flatMap((x) => x.sources)].map((x) => [x.name, x])).values()];
  return sections.length ? { sections, sources } : null;
}
