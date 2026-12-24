import type { MobileRoute } from './contract.ts';

// The phone app's staff page routes (REQ-115, /api/m/v1). Handlers: src/server/mobile/pages.ts. A sales person's own page is the
// token's; the Admin list goes through /staff/read and /staff/do (routes-staff.ts).
export const PAGES_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/page/:handle', auth: 'public', perMinute: 60, what: 'A sales person\'s live page' },
  { method: 'POST', path: '/page/:handle', auth: 'public', perMinute: 5, what: 'Write to a sales person from their page' },
  { method: 'GET', path: '/staff/my-page', auth: 'staff', perMinute: 60, what: 'My page: the editor, what it may show, and the plans' },
  { method: 'POST', path: '/staff/my-page', auth: 'staff', perMinute: 20, what: 'Save, publish or hide my page, set its own domain, or change my plan' },
  { method: 'GET', path: '/staff/my-page/photo', auth: 'staff', perMinute: 60, what: 'My photo, before the page is live too' },
  { method: 'POST', path: '/staff/my-page/photo', auth: 'staff', perMinute: 10, what: 'Add or take off my photo' }
];

export interface PageSave { name: string; handle: string; headline: string; bio: string; items: string[] }
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
/** The page as the app sends it: the fields of the site's form with the same longest texts. */
export const readPageSave = (o: Record<string, unknown>): PageSave => ({
  name: text(o.name, 200), handle: text(o.handle, 60), headline: text(o.headline, 400), bio: text(o.bio, 4000),
  items: (Array.isArray(o.items) ? o.items : []).filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(0, 300)
});
