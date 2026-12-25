import type { MobileRoute } from './contract.ts';

// The widget and the Lock Screen and Dynamic Island card (REQ-120). Handlers: src/server/mobile/glance.ts. The app posts the
// phone it runs on and gets the person's view back; it tells when a card runs, was swiped away or is over; and a phone nobody
// is signed in on is forgotten. A distributor's private link is in the body, as on every partner route.
const r = (path: string, auth: MobileRoute['auth'], perMinute: number, what: string): MobileRoute => ({ method: 'POST', path, auth, perMinute, what });
export const GLANCE_ROUTES: readonly MobileRoute[] = [
  r('/glance', 'member', 30, 'Advertiser: this phone, and what its widget and card show'),
  r('/glance/card', 'member', 30, 'Advertiser: a card runs on this phone, or is over'),
  r('/partner/glance', 'public', 30, 'Distributor: this phone, and what its widget and card show'),
  r('/partner/glance/card', 'public', 30, 'Distributor: a card runs on this phone, or is over'),
  r('/staff/glance', 'staff', 30, 'Staff: this phone, and what its widget shows'),
  r('/glance/forget', 'public', 20, 'Nobody is signed in on this phone: forget it (it carries its own secret alert address)')
];

const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
const text = (v: unknown, n: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= n && !/\s/.test(v) ? v : null);
const hex = (v: unknown) => { const s = text(v, 600); return s && /^[0-9a-f]{20,600}$/i.test(s) ? s : null; };
/** The phone's Firebase address, 20 to 4,096 letters. */
const phoneOf = (v: unknown) => { const s = text(v, 4096); return s && s.length >= 20 ? s : null; };
export interface GlancePhoneBody { token: string | null; platform: 'ios' | 'android'; app: string | null; start: string | null; draws: boolean }
/** What the app may say about its phone. No token: the view is still answered, nothing is kept. */
export function readGlancePhone(b: unknown): GlancePhoneBody {
  const o = obj(b);
  return { token: phoneOf(o.phone), platform: o.platform === 'android' ? 'android' : 'ios', app: /^\d{1,4}(\.\d{1,4}){1,2}$/.test(String(o.app)) ? String(o.app) : null, start: hex(o.start), draws: o.draws !== false };
}
export type GlanceCardBody = { token: string } & ({ over: 'swiped' | 'done' } | { key: string; activity: string; live: string | null });
export function readGlanceCard(b: unknown): GlanceCardBody | null {
  const o = obj(b), token = phoneOf(o.phone);
  if (!token) return null;
  if (o.over === 'swiped' || o.over === 'done') return { token, over: o.over };
  const key = text(o.key, 100), activity = text(o.activity, 80);
  return key && /^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$/.test(key) && activity ? { token, key, activity, live: hex(o.live) } : null;
}
