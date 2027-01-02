import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the partner area (/api/m/v1). Handlers: src/server/mobile/partner.ts.
// Investors, referral partners and distributors have no advertiser account: each signs in with a link from an email. Every route
// here is `public` to the core handler (per-address limit) and reads its own secret: the investor session token in the
// bearer header, or the 64-character partner link in the body, or in a header for photos (never in the address, so it stays out of logs).
export const PARTNER_ROUTES: readonly MobileRoute[] = [
  { method: 'POST', path: '/investor/link', auth: 'public', perMinute: 5, what: 'Email an investor a one-time sign-in link' },
  { method: 'POST', path: '/investor/session', auth: 'public', perMinute: 10, what: 'Trade the emailed link for an investor session token' },
  { method: 'POST', path: '/investor/sign-out', auth: 'public', perMinute: 30, what: 'End this investor session' },
  { method: 'GET', path: '/investor/home', auth: 'public', perMinute: 60, what: 'Investor dashboard: latest documents and release notes' },
  { method: 'GET', path: '/investor/documents', auth: 'public', perMinute: 60, what: 'Every investor document, by section' },
  { method: 'GET', path: '/investor/updates', auth: 'public', perMinute: 60, what: 'Document notices and release notes; marks notices read' },
  { method: 'POST', path: '/investor/open', auth: 'public', perMinute: 30, what: 'A 5 minute private address for one document' },
  { method: 'POST', path: '/partner/who', auth: 'public', perMinute: 20, what: 'Is this link a referral partner page, a distributor statement or a print order' },
  { method: 'POST', path: '/partner/print', auth: 'public', perMinute: 60, what: 'The printer\'s page of one print order' },
  { method: 'POST', path: '/partner/print/act', auth: 'public', perMinute: 20, what: 'The printer sends a price, a date, printed or shipped (a form, with an optional photo)' },
  { method: 'POST', path: '/partner/referral', auth: 'public', perMinute: 60, what: 'Referral partner page' },
  { method: 'POST', path: '/partner/distributor', auth: 'public', perMinute: 60, what: 'Distributor statement and bank account on file' },
  { method: 'GET', path: '/partner/distributor/statement/:month/file', auth: 'public', perMinute: 20, what: 'One monthly statement (PDF); the link is in the x-partner-link header' },
  { method: 'POST', path: '/partner/distributor/bank', auth: 'public', perMinute: 10, what: 'Distributor saves a bank account for payouts' },
  { method: 'POST', path: '/partner/distributor/document', auth: 'public', perMinute: 10, what: 'A distributor sends one document (?kind=&ends_on=; the link is in the x-partner-link header, read before the body)' },
  { method: 'GET', path: '/partner/distributor/document/:id/file', auth: 'public', perMinute: 60, what: 'One document this distributor sent' },
  { method: 'POST', path: '/partner/routes', auth: 'public', perMinute: 60, what: 'Distributor routes: today, coming and being checked' },
  { method: 'POST', path: '/partner/routes/do', auth: 'public', perMinute: 60, what: 'One step on a route: accept, decline, start, a problem, a photo taken off, finish' },
  { method: 'POST', path: '/partner/routes/terms', auth: 'public', perMinute: 10, what: 'The address of the program terms this distributor still has to sign' },
  { method: 'POST', path: '/partner/routes/photo', auth: 'public', perMinute: 60, what: 'One route photo (?route=&id=; the link is in the x-partner-link header, read before the body)' },
  { method: 'GET', path: '/partner/routes/photo/:id/file', auth: 'public', perMinute: 240, what: 'One photo of my route (?s=1 the small copy)' },
  { method: 'GET', path: '/partner/routes/:id/map', auth: 'public', perMinute: 30, what: 'The map of my route' },
  { method: 'POST', path: '/partner/push', auth: 'public', perMinute: 10, what: 'Phone alerts for a distributor: register this phone' }
] as const;
