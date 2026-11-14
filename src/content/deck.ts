import type { Deck } from '@almash/kit/learn'

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: 'AdRunners',
  title: 'AdRunners: investor deck',
  asOf: '2026-11-14',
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
      'An online request, a clear estimate, and one place to send artwork and follow the run.'
    ] },
    { kind: 'points', title: 'The product', points: [
      'Public site with areas, pricing, a price calculator and a slot request form that shows open runs.',
      'Advertiser account: every request, its status and run date, and artwork upload.',
      'Staff portal: slot requests, leads, runs, artwork, To-dos, the shared phone line, visitors, search pages and settings.'
    ] },
    { kind: 'points', title: 'How it makes money', points: [
      'Advertisers pay for printing (per piece, from the rate card) and for distribution (per door).',
      'Bundles of runs get a discount; a campaign landing page with a QR code is an add-on.',
      'Margins per run: to confirm.'
    ] },
    { kind: 'figures', title: 'Pricing settings today', figures: [
      { label: 'Distribution, per door', value: '8 cents', source: 'db/migrations/0007_settings_flows.sql (dist_base_cents_per_door)' },
      { label: 'Bundle discount', value: '10%', source: 'db/migrations/0007_settings_flows.sql (bundle_discount_pct)' },
      { label: 'Advertiser slots per run', value: '8 (placeholder, to confirm)', source: 'db/migrations/0007_settings_flows.sql (run_capacity); docs/handoff/START_HERE.md' }
    ], note: 'All three are Admin settings and can change without a release.' },
    { kind: 'text', title: 'The market', body: 'Local service businesses in Ontario, starting with the Greater Toronto Area, that sell to the households around them: trades, home services, food, health and more. Number of businesses and households per area: to confirm from named sources (the site shows a household figure only with its source).' },
    { kind: 'points', title: 'Traction', points: [
      'Release 1: the new site on the shared platform, slot requests with open runs, leads, runs, To-dos that close themselves and the staff portal.',
      'Release 1.1: calls from leads and bookings through the shared line; Sales see their own leads and the open pool.',
      'Advertisers, runs delivered and revenue: to confirm.'
    ], note: 'Sources: docs/releases/r1.md and r1-1.md.' },
    { kind: 'points', title: 'Team and operations', points: [
      'Staff roles: Admin, Sales, Operations and Finance, each with its own academy path.',
      'Operations moves each run from planned to printing, out for delivery and done.',
      'Two-step sign-in for every staff member and an audit log of every change in settings.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'R2: quotes, bundles, payments and the advertiser portal. R2a: iOS and Android apps.',
      'R3: distributors and runs. R4: invoices, statements, payouts and partners.',
      'R5: growth: AI, marketing and sales depth. R6: hiring, training and pay.'
    ], note: 'Source: docs/handoff/BUILD_PLAN.md, Releases at a glance.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm with the owner. Funds would go to opening more areas, filling every run and the releases above.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
}
