// The places of the SEO grid (REQ-071): every country, region, city and neighbourhood of the shared Almash world place set
// (@almash/kit/world-places, GeoNames CC BY 4.0 and OpenStreetMap ODbL for Canadian neighbourhoods). Read once from the
// vendored data files and held in memory; a page for a place is built when it is asked for and nothing is stored per page.
// No database is read here, so a crawler is never answered with a 503 because of a slow query.
import path from 'node:path';
import { loadWorldPlaces, type WorldPlace } from '@almash/kit/world-places';

export type Place = WorldPlace & { regionName: string; countryName: string; parent: string | null;
  /** set when another place of the province has the same name: the nearest larger place, so each page says which one it is about */
  near?: string };
export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>;
  nearby(p: Place, n?: number): Array<{ place: Place; km: number }>;
  children(p: Place, n?: number): Place[];
  /** the nearest neighbourhoods that have no page of their own (no census data): their names and distances still go on the page (REQ-026, folded in) */
  around(p: Place, n?: number): Array<{ name: string; km: number }>;
}

export const dir = () => path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'world-places');
let cache: PlaceIndex | null = null;
const OSM = 9_000_000_000;
/** The credit line a page owes for the place data it shows. */
export const creditFor = (p: Place): string => (p.geonameId >= OSM ? 'Place data: OpenStreetMap contributors (ODbL).' : 'Place data: GeoNames (CC BY 4.0).');

export function placeIndex(): PlaceIndex {
  if (cache) return cache;
  const set = loadWorldPlaces(dir());
  // REQ-025 cap (owner Dec 6: "there's no point in having more than 1 billion pages per business", then "do it strategically"): flyers and door hangers are
  // delivered in Canada, so the places are Canada, its provinces, its cities and the neighbourhoods that have a position and a population (3,621).
  // Foreign places and neighbourhoods with no data are dropped.
  const rows = set.all().filter((r) => r.country === 'CA' && (r.feature !== 'neighbourhood' || set.hasFacts(r.slug)));
  const unserved = set.all().filter((r) => r.country === 'CA' && r.feature === 'neighbourhood' && !set.hasFacts(r.slug) && r.lat !== null && r.lng !== null);
  const countryName = new Map<string, string>(); const countrySlug = new Map<string, string>(); const regionName = new Map<string, string>(); const regionSlug = new Map<string, string>();
  for (const r of rows) {
    if (r.feature === 'country') { countryName.set(r.country, r.name); countrySlug.set(r.country, r.slug); }
    else if (r.feature === 'region') { regionName.set(`${r.country}|${r.admin1}`, r.name); regionSlug.set(`${r.country}|${r.admin1}`, r.slug); }
  }
  const all: Place[] = rows.map((r) => ({
    ...r, countryName: countryName.get(r.country) ?? r.country, regionName: regionName.get(`${r.country}|${r.admin1}`) ?? '',
    parent: r.feature === 'country' ? null : r.feature === 'region' ? countrySlug.get(r.country) ?? null : regionSlug.get(`${r.country}|${r.admin1}`) ?? null
  }));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  const cell = (lat: number, lng: number) => `${Math.floor(lat * 2)},${Math.floor(lng * 2)}`;
  const grid = new Map<string, Place[]>(); const byParent = new Map<string, Place[]>();
  for (const p of all) {
    if ((p.feature === 'city' || p.feature === 'neighbourhood') && p.lat !== null && p.lng !== null) { const k = cell(p.lat, p.lng); (grid.get(k) ?? grid.set(k, []).get(k)!).push(p); }
    if (p.parent) (byParent.get(p.parent) ?? byParent.set(p.parent, []).get(p.parent)!).push(p);
  }
  const extra = new Map<string, WorldPlace[]>(); for (const q of unserved) { const k = cell(q.lat!, q.lng!); (extra.get(k) ?? extra.set(k, []).get(k)!).push(q); }
  const rad = Math.PI / 180;
  const km = (a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }) => { const h = Math.sin(((b.lat! - a.lat!) * rad) / 2) ** 2 + Math.cos(a.lat! * rad) * Math.cos(b.lat! * rad) * Math.sin(((b.lng! - a.lng!) * rad) / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const index: PlaceIndex = {
    all, bySlug,
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ place: Place; km: number }> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p && q.slug !== p.slug) found.push({ place: q, km: km(p, q) });
      return found.sort((a, b) => a.km - b.km || (a.place.slug < b.place.slug ? -1 : 1)).slice(0, n);
    },
    children(p, n = 12) { return (byParent.get(p.slug) ?? []).slice(0, n); },
    around(p, n = 12) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ name: string; km: number }> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of extra.get(`${cy + dy},${cx + dx}`) ?? []) found.push({ name: q.name, km: km(p, q) });
      return found.sort((a, b) => a.km - b.km || (a.name < b.name ? -1 : 1)).slice(0, n);
    }
  };
  // Alberta has two places called Fairview: each is told apart by the larger place it is near.
  const named = new Map<string, Place[]>();
  for (const p of all) if (p.lat !== null && p.lng !== null) { const k = `${p.regionName}|${p.name}`; (named.get(k) ?? named.set(k, []).get(k)!).push(p); }
  const said = new Set<string>(); // one name tells one place apart
  for (const same of named.values()) if (same.length > 1) for (const p of same) {
    const by = (min: number) => all.filter((q) => q.lat !== null && q.feature === 'city' && q.name !== p.name && (q.population ?? 0) > min && !said.has(q.name)).sort((x, y) => km(p, x) - km(p, y))[0];
    const big = by(Math.max(p.population ?? 0, 5000)); p.near = (big && km(p, big) <= 80 ? big : by(0))?.name; if (p.near) said.add(p.near);
  }
  return (cache = index);
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.feature === 'country' ? p.name : p.feature === 'region' ? `${p.name}, ${p.countryName}` : `${p.name}${p.near ? ` near ${p.near}` : ''}, ${p.regionName || p.countryName}`);
