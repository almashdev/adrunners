import type { ReleaseNote } from '@almash/kit/whatsnew'

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the id is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2026-12-24-agents', date: '2026-12-24', summary: 'Each staff role has an agent. All of them are off until an Admin switches them on.',
    items: [
      'Agents is a new page in the menu. Ask the agent of your role, and read its answer there.',
      'An agent answers people who wait over 10 minutes and hands refunds, complaints and decisions to a person as a To do.',
      'You can answer in a chat an agent answered. From then on the chat is yours.'
    ] },
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'Repeat advertisers save on new quotes by themselves.',
    items: [
      'Three paid slots in 12 months take 5 percent off each new quote, six take 8 percent. Admin changes the steps in Settings.',
      'Type your full price in a quote. The saving, or a larger promo code, comes off by itself.',
      'Send a new quote now fills in the full price, so a discount is never taken off twice.'
    ] },
  { release: 'p2026-12-19', date: '2026-12-19', summary: 'The price calculator shows the next volume price, and the chat answers at once.',
    items: [
      'The calculator tells an advertiser how many more pieces reach the next volume price, with an Add button.',
      'A chat question about a problem or a payment gets a fixed answer at once, and a person still replies.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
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
