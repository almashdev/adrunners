// Pure helpers for the page blocks (tested in logic.test.ts): where a link goes and how the marquee and street are timed.
/** A site link split into its page path and the section id after "#" ("/#areas" -> "/" and "areas"; "#areas" -> "" and "areas"). */
export function splitHref(href: string): { path: string; id: string } {
  const i = href.indexOf('#');
  if (i < 0) return { path: href, id: '' };
  return { path: href.slice(0, i), id: href.slice(i + 1) };
}
/** True when a link points at a section of the page already on screen. */
export const isHere = (href: string, current: string): boolean => {
  const { path, id } = splitHref(href);
  const base = (current.split('#')[0] ?? '').split('?')[0] ?? '';
  return !!id && (path === '' || path === base || (path === '/' && base === ''));
};
/** The street's hanger for door k: where it is on its 9 second loop (0..1), and its keyframes (the site's street-drop). */
export const STREET = {
  loopMs: 9000, stepMs: 700,
  input: [0, 0.06, 0.1, 0.14, 0.8, 0.9, 1],
  dropY: [-60, 0, 0, 0, 0, 10, 10],
  turn: [0, 14, -9, 0, 0, 0, 0],
  fade: [0, 1, 1, 1, 1, 0, 0],
} as const;
/** Marquee: the site scrolls the doubled list in 28 s. */
export const MARQUEE_MS = 28000;
/** Logo draw: letters settle in with a 40 ms stagger, line 300 ms then fill 250 ms (the site's logo-line and logo-fill). */
export const LOGO = { stepMs: 40, lineMs: 300, fillMs: 250 } as const;
export const WORDMARK: ReadonlyArray<readonly [string, 'brand' | 'white']> = [['A', 'brand'], ['d', 'brand'], ['R', 'white'], ['u', 'white'], ['n', 'white'], ['n', 'white'], ['e', 'white'], ['r', 'white'], ['s', 'white']];

/** The map region for a centre and the width in km it should show (a degree of latitude is about 111 km). */
export function mapRegion(center: { lat: number; lng: number }, zoomKm: number) {
  const km = Math.min(Math.max(zoomKm, 2), 4000);
  const latitudeDelta = km / 111;
  const longitudeDelta = km / (111 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
  return { latitude: center.lat, longitude: center.lng, latitudeDelta, longitudeDelta };
}
