import type { Deck } from '@almash/kit/learn'

// The investor deck's slides (kit learn). Every figure is an Admin setting or comes from this repository (named beside
// it here); a value the repository does not hold is written as "to confirm". Never a number, review or price that
// cannot be traced.
export const deck: Deck = {
  business: 'AdRunners',
  title: 'AdRunners: investor deck',
  asOf: '2026-12-25',
  slides: [
    { kind: 'title', title: 'AdRunners', subtitle: 'Door hanger and flyer slots on shared monthly runs, for local businesses.' },
    { kind: 'points', title: 'The problem', points: [
      'A local business that wants to reach the houses around it has to find a designer, a printer and a distribution crew on its own.',
      'Small print orders cost a lot per piece, and delivering a few hundred doors costs as much as delivering thousands.',
      'Most businesses never learn whether a flyer worked.'
    ] },
    { kind: 'points', title: 'Our answer', points: [
      'One shared run per area per month: several advertisers share the printing and the delivery.',
      'One business per industry on each run, so an advertiser never shares a run with a competitor.',
      'One place to ask for a slot, design the piece, pay, follow the run and see what it brought in.'
    ] },
    { kind: 'points', title: 'The product', points: [
      'A public site with areas, prices, a price calculator, a door hanger designer and a request form that shows every open run.',
      'An advertiser account on the web and in the phone app: quotes, payment, proofs, delivery photos, scans and enquiries.',
      'A private page for each distributor and each printer, and a staff portal for sales, operations and finance.'
    ] },
    { kind: 'points', title: 'How it makes money', points: [
      'Advertisers pay for printing (per piece, from the rate card) and for distribution (per door).',
      'Runs booked together, repeat advertisers and early booking cost less; a booking close to its run costs more.',
      'Salespeople can have a page of their own, free or on a paid monthly plan.',
      'Margin per run: to confirm with the first runs.'
    ] },
    // sources: app.setting dist_base_cents_per_door, bundle_discount_pct, run_capacity (db/migrations/0007_settings_flows.sql)
    { kind: 'figures', title: 'Prices at launch', figures: [
      { label: 'Distribution, per door', value: '8 cents', source: 'Admin settings, before the area factor' },
      { label: 'Printing and distribution together', value: '10% less', source: 'Admin settings' },
      { label: 'Advertiser slots on a run', value: '8', source: 'Admin settings, planned' }
    ], note: 'An Admin can change each of these at any time.' },
    { kind: 'text', title: 'The market', body: 'Local service businesses in Ontario, starting with the Greater Toronto Area, that sell to the households around them: trades, home services, food, health and more. The number of businesses and households in each area is to confirm from named sources.' },
    { kind: 'points', title: 'Where we are', points: [
      'Built and tested: the website, the staff portal, the pages for distributors and printers, and the phone app.',
      'Next: the web address, card payments and the app stores.',
      'Advertisers, delivered runs and revenue: to confirm. The first figures come with the first runs.'
    ] },
    { kind: 'points', title: 'Team and operations', points: [
      'Four staff roles: Admin, Sales, Operations and Finance, each with its own training path.',
      'Every route is checked against its photos and doors by a second person before it is paid.',
      'Every staff member signs in with two steps, and every change of a price or a payment is on record.'
    ] },
    { kind: 'points', title: 'What comes next', points: [
      'Open the first five areas: Mississauga, Oakville, Etobicoke, Brampton and Burlington.',
      'Fill the first runs, then publish real results: scans, enquiries and calls for each piece.',
      'Add areas where the first runs fill.'
    ] },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm. Funds go to opening more areas and filling every run.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
}
