import 'server-only';
import { loadWorldPlaces } from '@almash/kit/world-places';
import { dir, placeIndex } from '../seo-grid/places';
import towns from './fsa-towns.json';

// Address help (platform REQ-150): the town of a postal code and the names of towns and neighbourhoods, from files we hold. No outside
// service and no key. Only the first three characters of a postal code are asked for, so nobody's full postal code is in a log.
// fsa-towns.json: the town most codes of an area belong to (six in ten or more), made from the open data of the package
// canada-postal-codes (MIT). A rural area (its second character is 0) has many villages, so it names the province only.
// Street names are left out on purpose: a full list of Canada is millions of rows for two fields that take a street.
export interface Hint { name: string; label: string }
const PROVINCE: Record<string, string> = { NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', PE: 'Prince Edward Island', NB: 'New Brunswick', QC: 'Quebec', ON: 'Ontario', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', NT: 'Northwest Territories', NU: 'Nunavut', YT: 'Yukon' };
const LETTER: Record<string, string> = { A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON', L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC', X: 'NT', Y: 'YT' };
const FSA = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]$/;
const TOWN = new Map(Object.entries(towns).flatMap(([k, v]) => v.split(' ').map((f) => [f, k.split('|')[1]!] as const)));

/** "Mississauga, Ontario" for L5B, "Ontario" for a rural area, null for what is no Canadian postal area. */
export function postalPlace(raw: string): { city: string | null; province: string; label: string } | null {
  const fsa = raw.trim().slice(0, 3).toUpperCase();
  if (!FSA.test(fsa)) return null;
  const province = PROVINCE[/^X0[ABC]$/.test(fsa) ? 'NU' : LETTER[fsa[0]!]!]!, city = TOWN.get(fsa) ?? null;
  return { city, province, label: city ? `${city}, ${province}` : province };
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^st\.? /, 'saint ').replace(/[^a-z0-9]+/g, ' ').trim();
type Row = Hint & { key: string; hood: boolean; rank: number };
let rows: Row[] | null = null;
function all(): Row[] {
  if (rows) return rows;
  const seen = new Set<string>(), out: Row[] = [];
  const add = (name: string, province: string, hood: boolean, people: number) => {
    const key = fold(name), id = `${key}|${province}`;
    if (!key || seen.has(id)) return;
    seen.add(id); out.push({ name, label: `${name}, ${province}`, key, hood, rank: (province === 'Ontario' ? 1e9 : 0) + people });
  };
  for (const p of placeIndex().all) if (p.feature === 'city') add(p.name, p.regionName, false, p.population ?? 0);
  for (const k of Object.keys(towns)) add(k.split('|')[1]!, PROVINCE[k.split('|')[0]!]!, false, 0);
  // every neighbourhood of Canada, also those the search pages leave out
  const province = new Map(placeIndex().all.map((p) => [p.admin1, p.regionName]));
  for (const p of loadWorldPlaces(dir(), ['neighbourhoods']).all()) if (p.country === 'CA') add(p.name, province.get(p.admin1) ?? 'Canada', true, p.population ?? 0);
  return (rows = out.sort((a, b) => b.rank - a.rank));
}
/** Up to six names that begin with what was typed: Ontario first, the larger place first. `hood` adds neighbourhoods and postal areas. */
export function suggestPlaces(typed: string, hood = false): Hint[] {
  const q = fold(typed.slice(0, 60));
  if (q.length < 2) return [];
  const area = hood && q.length === 3 ? postalPlace(q) : null;
  if (area) return [{ name: q.toUpperCase(), label: `${q.toUpperCase()}, ${area.label}` }];
  return all().filter((r) => (hood || !r.hood) && r.key.startsWith(q)).slice(0, 6).map(({ name, label }) => ({ name, label }));
}
/** What the website and the app ask for: ?postal=L5B, ?city=missi or ?hood=port. */
export function addressHelp(q: URLSearchParams): { place: string | null } | { rows: Hint[] } {
  const postal = q.get('postal');
  return postal !== null ? { place: postalPlace(postal)?.label ?? null } : { rows: suggestPlaces(q.get('hood') ?? q.get('city') ?? '', q.has('hood')) };
}
