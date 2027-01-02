// The links between the delivery areas (areas table) and the search grid, once, for the website and the app (REQ-070).
import { ADRUNNERS } from './defs.ts';
import { areaSlugInGrid, bylawUrl } from './board.ts';
import type { GridPage } from './engine.ts';
import { placeBySlug } from './places.ts';
import type { SiteArea } from '../site-types.ts';

type Link = { href: string; label: string };

/** From a delivery area to its place page and the city's own by-law page. */
export function areaLinks(areaName: string): Link[] {
  const out: Link[] = [], slug = areaSlugInGrid(areaName), url = bylawUrl(areaName);
  if (placeBySlug(slug)) out.push({ href: `/in/${slug}`, label: `${ADRUNNERS.name} in ${areaName}` });
  if (url) out.push({ href: url, label: `City by-law page for ${areaName}` });
  return out;
}

/** A grid page about a place with its own runs also links that area and its delivery pages. */
export function withRunLinks(page: GridPage, areas: Array<Pick<SiteArea, 'slug' | 'name'>>): GridPage {
  const slug = /\/in\/([^/]+)$/.exec(page.path)?.[1], place = slug ? placeBySlug(slug) : null;
  const area = place && place.admin1 === '08' ? areas.find((a) => a.name === place.name) : undefined;
  if (!area) return page;
  return { ...page, links: [{ title: `Runs in ${area.name}`, links: [
    { href: `/areas/${area.slug}`, label: `Open runs in ${area.name}` },
    { href: `/distribution/door-hangers/${area.slug}`, label: `Door hanger delivery in ${area.name}` },
    { href: `/distribution/flyer-distribution/${area.slug}`, label: `Flyer delivery in ${area.name}` },
    { href: '/pricing', label: 'Delivery and printing prices' }
  ] }, ...page.links] };
}
