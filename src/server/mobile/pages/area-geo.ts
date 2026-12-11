import { placeIndex, creditFor, type Place } from '@/lib/seo-grid/places';
import type { Block } from '@/features/mobile/blocks';

// REQ-094: the live area map in the app. A delivery area is a Canadian city of the shared place set (GeoNames and OpenStreetMap, the
// same data the SEO pages use), so its position and the neighbourhoods around it come from there, never typed in by hand.
type MapBlock = Extract<Block, { kind: 'map' }>;
const ok = (p: Place | undefined): p is Place => !!p && p.lat !== null && p.lng !== null;

/** The city of a delivery area by name: an Ontario city first, then any Canadian one; null when the set has none. */
export function areaCity(name: string): Place | null {
  const hits = placeIndex().all.filter((p) => p.feature === 'city' && ok(p) && p.name.toLowerCase() === name.trim().toLowerCase());
  return hits.find((p) => p.regionName === 'Ontario') ?? hits[0] ?? null;
}

/** One area: its city pin and the nearest neighbourhoods (at most 24), centred on the city. */
export function areaMap(name: string, linkFor: (p: Place) => string | undefined): MapBlock | null {
  const city = areaCity(name);
  if (!city) return null;
  const near = placeIndex().nearby(city, 24).filter((n) => ok(n.place) && n.km <= 25);
  const far = Math.max(4, ...near.map((n) => n.km));
  return {
    kind: 'map', title: `${name} on the map`, center: { lat: city.lat!, lng: city.lng! }, zoomKm: Math.ceil(far * 2.2),
    markers: [{ lat: city.lat!, lng: city.lng!, title: city.name, main: true }, ...near.map((n) => ({ lat: n.place.lat!, lng: n.place.lng!, title: n.place.name, detail: `${Math.round(n.km * 10) / 10} km away`, href: linkFor(n.place) }))],
    credit: creditFor(city)
  };
}

/** Every delivery area as one pin, centred on the middle of them. */
export function areasMap(areas: Array<{ name: string; slug: string }>): MapBlock | null {
  const pins = areas.map((a) => ({ a, c: areaCity(a.name) })).filter((x): x is { a: { name: string; slug: string }; c: Place } => !!x.c);
  if (!pins.length) return null;
  const lat = pins.reduce((n, x) => n + x.c.lat!, 0) / pins.length, lng = pins.reduce((n, x) => n + x.c.lng!, 0) / pins.length;
  const spread = Math.max(...pins.map((x) => Math.hypot((x.c.lat! - lat) * 111, (x.c.lng! - lng) * 80)));
  return { kind: 'map', title: 'Where we deliver', center: { lat, lng }, zoomKm: Math.max(20, Math.ceil(spread * 2.4)),
    markers: pins.map((x) => ({ lat: x.c.lat!, lng: x.c.lng!, title: x.a.name, href: `/areas/${x.a.slug}`, main: true })), credit: creditFor(pins[0]!.c) };
}
