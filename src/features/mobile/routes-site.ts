import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the site area (/api/m/v1). Handlers: src/server/mobile/site.ts.
export const SITE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/page', auth: 'public', perMinute: 120, what: 'A website page as native blocks (query: path)' }
];
