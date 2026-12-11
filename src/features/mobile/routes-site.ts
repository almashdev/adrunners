import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the site area (/api/m/v1). Handlers: src/server/mobile/site.ts.
export const SITE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/v/*', auth: 'public', perMinute: 120, what: 'A website page as a kit view document (path after /v, query in=1 for the signed-in menu)' }
];
