import type { MobileRoute } from './contract.ts';

// REQ-094 native app routes for the account area (/api/m/v1). Handlers: src/server/mobile/account.ts.
// Public routes have no bot widget: each has a tight limit per address, the honeypot field and, for the forms, the same
// per-address bucket as the website's form route (see the module's header for the choice).
export const ACCOUNT_ROUTES: readonly MobileRoute[] = [
  // sign-in steps
  { method: 'GET', path: '/auth/options', auth: 'public', perMinute: 60, what: 'Which sign-in methods are open' },
  { method: 'POST', path: '/auth/sign-up', auth: 'public', perMinute: 5, what: 'Make an account: a confirmation link goes to the email address' },
  { method: 'POST', path: '/auth/email-link', auth: 'public', perMinute: 5, what: 'Send a one-time sign-in link' },
  { method: 'POST', path: '/auth/reset', auth: 'public', perMinute: 5, what: 'Send a link to choose a new password' },
  { method: 'POST', path: '/auth/confirm', auth: 'public', perMinute: 10, what: 'Trade a one-time link token for a phone session' },
  { method: 'POST', path: '/auth/almash', auth: 'public', perMinute: 10, what: 'Trade the Almash login\'s one-time code and its verifier for a phone session' },
  // my account
  { method: 'GET', path: '/account', auth: 'member', perMinute: 120, what: 'Everything on the account page' },
  { method: 'POST', path: '/account/profile', auth: 'member', perMinute: 20, what: 'Save name, business and phone' },
  { method: 'POST', path: '/account/card/forget', auth: 'member', perMinute: 10, what: 'Remove the saved card' },
  { method: 'POST', path: '/account/delete', auth: 'member', perMinute: 5, what: 'Delete my account' },
  { method: 'POST', path: '/account/password', auth: 'member', perMinute: 5, what: 'Choose a new password (after the reset link)' },
  { method: 'POST', path: '/account/sign-out-everywhere', auth: 'member', perMinute: 5, what: 'End every sign-in of this person, on the website and on every phone' },
  { method: 'POST', path: '/account/extras', auth: 'member', perMinute: 20, what: 'Save the business postal code and the birthday (month and day)' },
  { method: 'GET', path: '/account/export', auth: 'member', perMinute: 5, what: 'Download everything we hold about me (JSON)' },
  { method: 'POST', path: '/artwork', auth: 'member', perMinute: 40, what: 'Upload one artwork file for one of my slot bookings (multipart, idempotency-key)' },
  { method: 'GET', path: '/artwork/:id/file', auth: 'member', perMinute: 60, what: 'Download one artwork or proof file' },
  { method: 'GET', path: '/documents/:id/file', auth: 'member', perMinute: 60, what: 'Download a signed document' },
  { method: 'GET', path: '/receipt/:number/file', auth: 'member', perMinute: 30, what: 'Download a receipt or invoice (PDF)' },
  // the slot request and the public forms
  { method: 'GET', path: '/address', auth: 'public', perMinute: 120, what: 'The town of a postal area (first three characters), and town or neighbourhood names while typing' },
  { method: 'GET', path: '/request/options', auth: 'public', perMinute: 60, what: 'Areas, run dates, slot types, industries and the rate card' },
  { method: 'POST', path: '/request/estimate', auth: 'public', perMinute: 60, what: 'Price an estimate from the rate card' },
  { method: 'POST', path: '/request/draft', auth: 'public', perMinute: 10, what: 'Remember an unfinished slot request address' },
  { method: 'POST', path: '/forms/lead', auth: 'public', perMinute: 6, what: 'Send the contact, estimate, slot request or place form' },
  { method: 'POST', path: '/forms/typed', auth: 'public', perMinute: 20, what: 'Keep the contact of a form that is not sent yet, or drop it' },
  // token pages (work signed out; the long link is the key)
  { method: 'GET', path: '/my-request/:token', auth: 'public', perMinute: 30, what: 'One slot request by its link' },
  { method: 'POST', path: '/my-request/:token/pay', auth: 'public', perMinute: 10, what: 'Sign the terms and start paying' },
  { method: 'POST', path: '/my-request/:token/balance', auth: 'public', perMinute: 10, what: 'Pay what is left on a booked slot' },
  { method: 'POST', path: '/my-request/:token/tip', auth: 'public', perMinute: 10, what: 'Leave a tip on a delivered run' },
  { method: 'POST', path: '/my-request/:token/promo', auth: 'public', perMinute: 10, what: 'Add or take off a promo code' },
  { method: 'POST', path: '/my-request/:token/change', auth: 'public', perMinute: 10, what: 'Ask to move, extend or cancel' },
  { method: 'POST', path: '/my-request/:token/problem', auth: 'public', perMinute: 10, what: 'Report a problem on a booked slot' },
  { method: 'POST', path: '/my-request/:token/answer', auth: 'public', perMinute: 10, what: 'Answer a question of our team' },
  { method: 'POST', path: '/my-request/:token/offer', auth: 'public', perMinute: 10, what: 'Accept a new run date, or keep yours' },
  { method: 'POST', path: '/my-request/:token/proof', auth: 'public', perMinute: 10, what: 'Approve the proof or ask for changes' },
  { method: 'GET', path: '/my-request/:token/receipt', auth: 'public', perMinute: 20, what: 'Receipt or invoice (PDF) by the request link' },
  { method: 'GET', path: '/my-request/:token/delivery', auth: 'public', perMinute: 30, what: 'Delivery proof: doors, neighbourhoods, dates, dots and the photos staff picked (or none yet)' },
  { method: 'GET', path: '/my-request/:token/delivery/report', auth: 'public', perMinute: 10, what: 'The delivery report (PDF)' },
  { method: 'GET', path: '/my-request/:token/delivery/photo/:photo', auth: 'public', perMinute: 120, what: 'One delivery photo staff picked (?s=1 the small copy)' },
  { method: 'GET', path: '/pay/:token', auth: 'public', perMinute: 30, what: 'The card page of a pay link' },
  { method: 'POST', path: '/pay/:token/settle', auth: 'public', perMinute: 20, what: 'Read the payment again after the card form and book' },
  { method: 'POST', path: '/pay/:token/transfer', auth: 'public', perMinute: 5, what: 'Say that an e-Transfer was sent (Finance checks it)' },
  { method: 'GET', path: '/review/:token', auth: 'public', perMinute: 30, what: 'The delivery review page of a slot' },
  { method: 'POST', path: '/review/:token', auth: 'public', perMinute: 10, what: 'Send the delivery review' },
  { method: 'GET', path: '/notifications/:token', auth: 'public', perMinute: 30, what: 'Email choices by the link at the foot of an email' },
  { method: 'POST', path: '/notifications/:token', auth: 'public', perMinute: 10, what: 'Save the choices by that link' },
  { method: 'POST', path: '/unsubscribe', auth: 'public', perMinute: 10, what: 'Stop tips and offers by email (signed link values)' }
] as const;
