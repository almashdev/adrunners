import type { MobileRoute } from './contract.ts';

// The phone app's scan, campaign page, results, designer and waitlist routes (/api/m/v1). Handlers: src/server/mobile/results.ts.
// The public ones work by the long private link of a request or a waitlist place, as the website pages do, and use the
// same hourly buckets as the website's own routes.
export const RESULTS_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/results/:token', auth: 'public', perMinute: 60, what: 'The QR code, the campaign page and the results of one request' },
  { method: 'POST', path: '/results/:token', auth: 'public', perMinute: 20, what: 'Change the address, the campaign page or the outcome of one request' },
  { method: 'POST', path: '/results/:token/picture', auth: 'public', perMinute: 10, what: 'Add or take off the logo or photo of the campaign page' },
  { method: 'GET', path: '/qr/:code/:format', auth: 'public', perMinute: 30, what: 'A counted QR code as a file (svg, png or pdf)' },
  { method: 'GET', path: '/campaign/:slug', auth: 'public', perMinute: 60, what: 'A live campaign page' },
  { method: 'POST', path: '/campaign/:slug', auth: 'public', perMinute: 20, what: 'Count a view or a tap, or send the contact form of a campaign page' },
  { method: 'GET', path: '/design/options', auth: 'public', perMinute: 30, what: 'The designer: sizes, layouts, faces, start designs and the longest text of each field' },
  { method: 'POST', path: '/design/preview', auth: 'public', perMinute: 60, what: 'A design drawn as pictures, with the print checks' },
  { method: 'POST', path: '/design/pdf', auth: 'public', perMinute: 10, what: 'The print file of a design' },
  { method: 'POST', path: '/design/attach', auth: 'public', perMinute: 5, what: 'Put a design on a request as its artwork' },
  { method: 'GET', path: '/request/start', auth: 'public', perMinute: 30, what: 'What the request form starts with: a held place or an earlier request' },
  { method: 'POST', path: '/waitlist', auth: 'public', perMinute: 6, what: 'Join the waitlist of a full run or a taken industry' },
  { method: 'GET', path: '/waitlist/:token', auth: 'public', perMinute: 30, what: 'One place on the waitlist by its link' },
  { method: 'POST', path: '/waitlist/:token/leave', auth: 'public', perMinute: 10, what: 'Give a place back to the next in line' },
  { method: 'GET', path: '/run-news', auth: 'public', perMinute: 30, what: 'The areas to hear about, and if these emails are open' },
  { method: 'POST', path: '/run-news', auth: 'public', perMinute: 6, what: 'Ask for new run dates by email' },
  { method: 'GET', path: '/run-news/:key', auth: 'public', perMinute: 30, what: 'What one person asked to hear about, by its link' },
  { method: 'POST', path: '/run-news/:key', auth: 'public', perMinute: 10, what: 'Confirm, change or stop those emails' },
  { method: 'GET', path: '/call/:token', auth: 'public', perMinute: 30, what: 'The available times and the booked call of one private link' },
  { method: 'POST', path: '/call/:token', auth: 'public', perMinute: 10, what: 'Book, move or cancel that call' },
  { method: 'POST', path: '/staff/results/:id', auth: 'staff', perMinute: 30, what: 'Staff: change the address or the campaign page of a slot booking (the database checks the role)' },
  { method: 'POST', path: '/staff/results/:id/picture', auth: 'staff', perMinute: 10, what: 'Staff: add or take off the logo or photo of a campaign page' }
] as const;
