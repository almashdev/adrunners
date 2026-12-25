import { loadWorldPlaces } from '@almash/kit/world-places';
import { ancestorPaths, removedAnswer, retiredPath, retiredPlaces } from '@almash/kit/src/seo/removed-pages.ts';
import { LAYOUTS } from './campaign.ts';
import { dir, placeIndex } from './places.ts';

// REQ-026 + the removed-page rule (kit removed-pages, platform REQ-101). Three things were cut from the grid:
//  1. places: only Canada, its provinces, its cities and neighbourhoods with census data are served; any other world place goes to its nearest served place (Canada when none).
//  2. the campaign layout level: /campaign/<industry>/<format>/<service>/<scope>/<layout> is now a section of the campaign page, so the layout segment is dropped.
//  3. the door jamb and direct mail formats, which are not on the rate card (REQ-012): their pages go to door hangers and flyers.
// The answer is the first candidate that really resolves (closest first), so a redirect never points at a removed page.
let places: ((slug: string) => string | null) | null = null;
const retiredSlug = (slug: string): string | null => (places ??= retiredPlaces(loadWorldPlaces(dir()).all(), (p) => placeIndex().bySlug.has(p.slug), 'canada'))(slug);
const RETIRED_FORMATS: Record<string, string> = { 'door-jamb': 'door-hangers', 'direct-mail': 'flyers' };
const LAYOUT_SLUGS = new Set(LAYOUTS.map((l) => l.slug));

/** The one permanent target for a cut address, or null when the address was never a page. `isLive` says whether an address resolves. */
export function retiredTarget(path: string, isLive: (path: string) => boolean): string | null {
  const noLayout = path.startsWith('/campaign/') ? path.split('?')[0]!.split('/').filter((s, i) => i === 0 || !LAYOUT_SLUGS.has(s)).map((s, i) => (i === 3 && RETIRED_FORMATS[s]) || s).join('/') : path;
  const moved = retiredPath(noLayout, retiredSlug);
  const candidates = [moved, noLayout !== path ? noLayout : null].filter((c): c is string => !!c);
  if (!candidates.length) return null;
  const a = removedAnswer(path, [...candidates, ...ancestorPaths(candidates[0]!)], isLive);
  return a.status === 301 ? a.to : null;
}
