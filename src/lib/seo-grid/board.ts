// The data cards of a grid page (REQ-081/082, owner list section C of the SEO data plan). Two kinds, both real:
//  1. the shared place blocks of @almash/kit/place-data for the page's place (census, weather, daylight, places around);
//     a block with no dataset for the place is hidden, never filled with a guess;
//  2. AdRunners' own blocks, taken from the same tables that write the page text (formats, services, papers, schedules,
//     the industry guide). Prices are never written here: the estimate on /request is the one price.
import path from 'node:path';
import { makeCtx, placeBoard, type PlaceRef, type Source } from '@almash/kit/place-data';
import type { VizSection } from '@almash/kit/seo-viz';
import { FORMATS, SERVICES, CAMPAIGN } from './campaign.ts';
import { FREQUENCIES, PAPERS, SIZES } from './defs.ts';
import { placeBySlug, placeIndex, type Place } from './places.ts';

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
  out.push({ id: 'formats', heading: 'Door hanger, door jamb, flyer or direct mail', icon: 'tag', paras: ['How each format reaches a household.'],
    table: { head: ['Format', 'Placed', 'Seen by'], rows: FORMATS.map((f, i) => [f.name, factsOf(FORMATS, 'Placed')[i]!, factsOf(FORMATS, 'Seen by')[i]!]) } });
  out.push({ id: 'papers', heading: 'Paper and sizes', icon: 'palette', paras: ['The paper stocks and card sizes on the rate card.'],
    table: { head: ['Choice', 'Detail'], rows: [...PAPERS.filter((p) => p.blurb).map((p) => [p.name, p.blurb]), ...SIZES.filter((s) => s.blurb).map((s) => [s.name, s.blurb])] } });
  out.push({ id: 'schedule', heading: 'One drop or a repeating schedule', icon: 'calendar', paras: ['How often households see the piece.'],
    timeline: FREQUENCIES.map((f) => ({ when: f.facts[0]![1] === '1' ? '1 drop' : `${f.facts[0]![1]} drops`, title: f.name, sub: f.tips[0] })) });
  out.push({ id: 'tracking', heading: 'Track what the campaign brings in', icon: 'chart', paras: ['Print one way to tell which households responded.'],
    table: { head: ['Idea', 'How it works'], rows: [['QR code', 'Send the household to one page with a short link, and count the visits.'], ['Promo code', 'Print a code that only this campaign carries, and count the redemptions.'], ['Offer name', 'Ask callers to name the offer on the piece.']] } });
  return out;
};

/** The cards for a page address (/campaign/..., /advertise/..., /in/...). A hub (one segment) has none. */
export function boardForPath(pagePath: string): { sections: VizSection[]; sources: Source[] } | null {
  const segs = pagePath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean); if (segs.length < 2) return null;
  const inAt = segs.lastIndexOf('in'); const place = inAt >= 1 && inAt === segs.length - 2 ? placeBySlug(segs[inAt + 1]!) : null;
  const industry = segs[0] === 'campaign' ? CAMPAIGN.dims[0]!.items.find((i) => i.slug === segs[1]) ?? null : null;
  const shared = place ? placeBoard(makeCtx(ref(place), placeIndex().nearby(place, 8).map((n) => ref(n.place)), DATA_DIR), SHARED) : { sections: [], sources: [] };
  const own = segs[0] === 'compare' && segs[1] === 'areas' ? [] : ownBlocks(industry);
  const sections = [...shared.sections, ...own]; return sections.length ? { sections, sources: shared.sources } : null;
}
