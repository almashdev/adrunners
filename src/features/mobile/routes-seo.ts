import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the seo area (/api/m/v1). Handlers: src/server/mobile/seo.ts. The pages themselves come from
// GET /page (src/server/mobile/pages/seo.ts); this is only the one form of the area.
export const SEO_ROUTES: readonly MobileRoute[] = [
  { method: 'POST', path: '/seo/place-lead', auth: 'public', perMinute: 6, what: 'Ask for a run in a place AdRunners does not serve yet' }
];

export interface PlaceLeadBody { service: string; place: string; name: string; email: string; business: string; consent: boolean }
const SLUG = /^[a-z][a-z0-9-]{1,59}$/;
/** The place-lead form body, or the words to show. Every length is capped before anything else reads it. */
export function readPlaceLead(b: unknown): { ok: true; v: PlaceLeadBody } | { ok: false; message: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const service = str(o.service, 60), place = str(o.place, 60);
  if (!SLUG.test(service) || !SLUG.test(place)) return { ok: false, message: 'That place was not found.' };
  const name = str(o.name, 120), email = str(o.email, 254);
  const missing = [!name && 'your name', !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) && 'a valid email address'].filter(Boolean);
  if (missing.length) return { ok: false, message: `Still needed: ${missing.join(', ')}.` };
  return { ok: true, v: { service, place, name, email, business: str(o.business, 160), consent: o.consent === true } };
}
