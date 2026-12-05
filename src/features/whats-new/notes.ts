import type { ReleaseNote } from '@almash/kit/whatsnew'

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the id is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2026-12-05', date: '2026-12-05', summary: 'The staff portal has new desks and a faster way around.',
    items: [
      'Press / or Ctrl+K to search any page, from the site or the portal.',
      'Unanswered shows every lead, text, missed call and chat still waiting for a reply.',
      'Reviews and Incidents: ratings after a delivery, and problems on a run with who settled them.',
      'Live chat has its own inbox for Admin and Sales.',
      'Distributors and Referral partners: drops confirmed by a second person, statements, and payouts prepared as an Admin To do.',
      'Reconciliation matches pasted bank lines to payments, refunds and payouts.',
      'Report a bug is at the foot of every page; your reports are under Logs.'
    ] }
]
