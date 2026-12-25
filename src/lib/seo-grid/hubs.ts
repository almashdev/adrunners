import { cap } from './engine.ts';
import { ADRUNNERS } from './defs.ts';
import { placeIndex } from './places.ts';

type Group = { title: string; links: Array<{ href: string; label: string }> };
/** The links of each hub page, from the same tables as the pages. */
export const hubGroups = (root: string): Group[] => {
  if (root === 'in') { const idx = placeIndex(); return [{ title: 'Canada', links: idx.all.filter((p) => p.country === 'CA' && p.feature === 'region').map((p) => ({ href: `/in/${p.slug}`, label: `${ADRUNNERS.name} in ${p.name}` })) }, { title: 'Countries', links: idx.all.filter((p) => p.feature === 'country').map((p) => ({ href: `/in/${p.slug}`, label: `${ADRUNNERS.name} in ${p.name}` })) }]; }
  if (root === 'for') return [{ title: 'Use cases', links: ADRUNNERS.useCases.map((u) => ({ href: `/for/${u.slug}`, label: `${ADRUNNERS.name} for ${u.audience}` })) }];
  if (root === 'compare') return ADRUNNERS.compare.map((g) => ({ title: g.name, links: g.items.flatMap((a) => g.items.filter((b) => a.slug < b.slug).map((b) => ({ href: `/compare/${g.slug}/${a.slug}-vs-${b.slug}`, label: `${a.name} vs ${b.name}` }))) }));
  const f = ADRUNNERS.families.find((x) => x.slug === root)!;
  return f.dims.slice(0, 2).map((d, i) => ({ title: i === 0 ? d.label : `${f.dims[0]!.label} and ${d.label.toLowerCase()}`, links: (i === 0 ? d.items.map((it) => ({ href: `/${root}/${it.slug}`, label: cap(f.phrase([it])) })) : f.dims[0]!.items.flatMap((a) => d.items.filter((b) => b.slug.indexOf('any') !== 0).slice(0, 6).map((b) => ({ href: `/${root}/${a.slug}/${b.slug}`, label: cap(f.phrase([a, b])) })))) }));
};
export const HUBS: Record<string, { h1: string; intro: string; name: string }> = {
  advertise: { h1: 'Door hangers and flyers by size, paper and quantity', name: 'Ads', intro: 'Pick a product, then a size, a paper and a quantity. Each page explains the choice and shows it for any place in Canada, with the places AdRunners delivers to marked clearly.' },
  campaign: { h1: 'Print and delivery campaigns by industry', name: 'Campaigns', intro: 'Pick your industry, then a format, a service, a campaign size and a layout. Each page says what AdRunners prints, what it delivers and what you do, for any place in Canada.' },
  schedule: { h1: 'Delivery schedules for door hangers and flyers', name: 'Schedules', intro: 'One drop, four drops a month or eight: what each schedule means for door hangers and flyers, and where AdRunners delivers.' },
  services: { h1: 'Printing, delivery, or both', name: 'Services', intro: 'Door hanger and flyer printing on its own, delivery of pieces you already have, or both in one order. Pick a service, then a product and a place.' },
  compare: { h1: 'Ad channel comparisons', name: 'Compare', intro: 'Flyers, door hangers, direct mail and digital ads side by side, the ways to deliver them, and places compared with their neighbours.' },
  for: { h1: 'AdRunners by advertiser', name: 'Use cases', intro: 'Restaurants, real estate, movers, gyms, contractors, clinics, events and campaigns: what to put on the card and when to deliver.' },
  in: { h1: 'AdRunners by place', name: 'Places', intro: 'AdRunners delivers across the Greater Toronto Area today. Every Canadian city and neighbourhood has a page, and places we do not serve yet are marked coming soon.' }
};
