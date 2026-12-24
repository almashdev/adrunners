import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the partner area (/api/m/v1). Handlers: src/server/mobile/partner.ts.
// Investors, referral partners and distributors have no advertiser account: each signs in with a link from an email. Every route
// here is `public` to the core handler (per-address limit) and reads its own secret: the investor session token in the
// bearer header, or the 64-character partner link in the body (never in the address, so it stays out of logs).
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
  { method: 'POST', path: '/partner/distributor/bank', auth: 'public', perMinute: 10, what: 'Distributor saves a bank account for payouts' }
] as const;
