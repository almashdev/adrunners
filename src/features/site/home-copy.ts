// REQ-094: the words of the home page sections, once. The website components and the native app's page builder
// (src/server/mobile/pages/site.ts) both import this file, so the two never drift. An icon is a key of the site's icon
// set (icons.tsx), never a picture character.
export const HERO_STATS = [
  { display: 'Proof', label: 'You approve it before we print' },
  { display: '1:1', label: 'Exclusivity per industry' },
  { display: 'GTA', label: 'Coverage across the region' },
  { display: '2-in-1', label: 'Print + distribute in one' },
]
export const HERO_BADGE = 'Now booking GTA campaigns'
export const HERO_TITLE = { before: 'Door Hanger and Flyer Campaigns That ', accent: 'Generate', after: ' Local Customers' }
export const HERO_LEAD = 'High-quality printing and reliable neighbourhood distribution, done for you. We put your business in front of real households in the areas you want to grow, and no competitor of yours rides along.'
export const HERO_CTA_PRIMARY = 'Request a Slot'
export const HERO_CTA_SECOND = 'See How It Works'
export const STREET_TAG = 'One business per industry on each run'
/** The quick start box in the hero. */
export const QUICK = { title: 'See your next run and price', area: 'Your area', industry: 'Your industry', any: 'Choose one', cta: 'Request this slot',
  qty: 2500, note: 'Free to ask. Nothing is booked or charged until you approve a quote.' }
/** The estimate under the quick start box, in the words both the site and the app use. */
export const quickLine = (qty: number) => `${qty.toLocaleString('en-CA')} full-colour door hangers, printed and delivered`

export const VALUE_ITEMS = [
  'We Handle Printing',
  'We Handle Distribution',
  'Full-Colour, High Quality',
  'Targeted Neighbourhoods',
  'Industry Exclusivity',
  'Done-For-You Execution',
]

export const HOW_HEADER = { tag: 'Process', title: 'Simple. Done for you. Start to finish.' }
export const HOW_STEPS = [
  { number: '01', icon: 'map', title: 'Choose Your Campaign', body: 'Pick target neighbourhoods and campaign size. We lock your industry slot so no competitor appears in the same drop.' },
  { number: '02', icon: 'print', title: 'We Print Your Door Hangers', body: 'Full-colour printing on heavy stock. You supply the design or we can help. Fast turnaround, no middleman vendor.' },
  { number: '03', icon: 'walk', title: 'We Distribute Them', body: "Our team walks targeted streets and places your hanger on every qualifying door. You don't lift a finger." },
  { number: '04', icon: 'phone', title: 'You Get More Leads', body: 'Your phone rings. Physical advertising reaches households that digital ads miss entirely.' },
]

/** What an advertiser can check once the run is out: the pages for each are linked, never promised without one. */
export const PROOF_HEADER = { tag: 'Proof', title: 'You see it happen', lead: 'Handing out paper is easy to claim and hard to check. So we show you.' }
export const PROOF = [
  { icon: 'camera', title: 'Photos from the street', body: 'Your request page shows the photos and map points our distributor sends in from your run.' },
  { icon: 'scan', title: 'Scans you can count', body: 'Put a QR code on your piece and watch the number of scans on your request page.' },
  { icon: 'stamp', title: 'Nothing prints unseen', body: 'You check a proof on screen and approve it, or ask for changes, before a single sheet is printed.' },
]
export const MORE_WAYS = [
  { icon: 'design', title: 'No artwork yet?', body: 'Lay out your own door hanger in the browser and send it with your request.', cta: 'Open the designer', href: '/design' },
  { icon: 'clock', title: 'Run full or industry taken?', body: 'Join the waitlist on the request form. If a slot opens, you hear from us.', cta: 'Pick a run', href: '/request' },
  { icon: 'walk', title: 'Want to walk routes?', body: 'We work with distributors across the GTA. See how it works and apply.', cta: 'Deliver with us', href: '/deliver' },
]

export const WHY_HEADER = { tag: 'Why AdRunners', title: 'The simplest path to local leads.' }
export const WHY_FEATURES = [
  { icon: 'layers', title: 'Print + Distribution in One', body: 'No coordinating between vendors. We run both, keeping your campaign tight and accountable.' },
  { icon: 'target', title: 'Targeted Neighbourhood Reach', body: 'Your campaign hits the streets where your customers actually live. Not blanket drops.' },
  { icon: 'eye', title: 'Physical Advertising Gets Seen', body: "Door hangers don't get blocked, muted, or scrolled past. They land directly in hand at the front door." },
  { icon: 'timer', title: 'Fast Turnaround', body: 'We control every step, so we move fast.' },
]
export const EXCLUSIVITY = {
  title: 'Industry Exclusivity: ',
  accent: 'Your Competitive Edge',
  body: "Only one business per industry is allowed in any shared campaign drop. If you're a plumber, no other plumber runs with you in that zone.",
  points: [
    { icon: 'check', text: 'Zero head-to-head competition. Your category, your campaign, your customers.' },
    { icon: 'trophy', text: 'Spots fill fast. Once your industry is claimed in an area, no one else can join that drop.' },
  ],
  cta: 'Lock In Your Spot',
}

export const AREAS_HEADER = { tag: 'Open runs', title: 'Serving the GTA and Surrounding Areas', lead: 'Each area has a shared run a month. These are the next dates and the slots still open on them.' }
export const AREAS_MORE = { icon: 'plus', name: 'More Areas', sub: 'Expanding regularly, ask us' }
export const AREAS_NOTE = "Don't see your area? We're expanding. Reach out and we'll let you know when your neighbourhood is available."

export const CALC_HEADER = { tag: 'Pricing Calculator', title: 'Get an Instant Estimate', lead: "Configure your campaign below and get a ballpark price. When you're ready, submit it directly as an inquiry." }

export const SLOT_BOARD = { title: 'Try it: claim your spot', lead: 'Tap your industry. This is one shared run.', yours: 'You', available: 'Open', closed: (name: string) => `${name} is now closed to every other business on this run.`, start: 'Eight slots, eight different industries.' }

export const SIZES = { tag: 'Print sizes', title: 'What lands on the door, to scale', lead: 'Every size on our rate card, drawn beside a bank card so you can judge it by hand.', card: 'Bank card', from: 'per piece, one side', cta: 'See every printing price' }

/** How each way to reach a street compares. Words only: the one price here is ours, from the rate card. */
export const COMPARE = {
  tag: 'Compare', title: 'An honest look at your options', lead: 'Each of these works for somebody. Here is what you pay for and what you get.',
  head: ['', 'Shared run with us', 'Mail', 'Online ads', 'Doing it yourself'],
  rows: [
    ['You pay for', 'Pieces printed and doors reached', 'Pieces printed and postage', 'Clicks or views', 'Printing, plus your own hours'],
    ['Where it lands', 'On the door handle', 'In the mailbox with the rest', 'On a screen, between other things', 'On the door handle'],
    ['Competitors beside you', 'None in your industry on the run', 'Whoever else mailed that day', 'Whoever else bids for the same people', 'None, that day'],
    ['You can check it', 'Proof, photos and QR scans', 'Delivery dates', 'Clicks and views', 'You were there'],
    ['Good for', 'Being known on chosen streets', 'Reaching exact addresses', 'People already searching', 'A few streets near your shop'],
  ],
  even: { title: 'When does it pay for itself?', lead: 'Type what one new customer is worth to you.', label: 'One new customer is worth', start: 250 },
}
/** Break-even, plain arithmetic on the visitor's own number. */
export function breakEven(total: number, worth: number, doors: number): { customers: number; oneIn: number } | null {
  if (!(worth > 0) || !(total > 0) || !(doors > 0)) return null
  const customers = Math.ceil(total / worth)
  return { customers, oneIn: Math.max(1, Math.floor(doors / customers)) }
}

export const HOME_FAQ = { tag: 'Questions', title: 'Asked before every first run', cta: 'All questions and answers', pick: ['What is industry exclusivity?', 'How is the price worked out?', 'Do I need my own artwork?', 'What if the run I want is full?', 'Can I cancel a paid slot?', 'How do I pay for my slot?'] }

export const WEB_SUPPORT = {
  tag: 'Add-On',
  title: 'Campaign Websites & Landing Pages',
  lead: 'Your door hanger campaign drives traffic somewhere. Make sure that somewhere converts.',
  points: ['Single-page campaign landing pages', 'Contact forms and call tracking', 'Mobile-optimized for hanger QR scans', 'Fast setup, no long contracts'],
  cta: 'Ask About This Add-On',
  side: ['Your door hangers send people somewhere.', 'A dedicated landing page with a clear offer and contact form turns those visits into actual leads.', 'This is a secondary service. Our main focus is print and distribution, but if you need the page to go with it, we can help.'],
}

export const CONTACT_COPY = {
  tag: 'Get In Touch',
  title: 'Ready to Run a Campaign?',
  lead: "Tell us about your business and the neighbourhoods you want to reach. We'll follow up with availability, campaign options, and pricing.",
  expectTitle: 'What to expect:',
  expect: ["We'll reply within 1 business day", "We'll confirm area availability and pricing", 'No commitment required to get a quote'],
  area: 'Greater Toronto Area',
}

export const FINAL_CTA = {
  tag: 'Ready to grow?',
  title: 'Get in the Next Door Hanger Campaign',
  lead: 'Reach the right neighbourhoods with a done-for-you print and distribution campaign. Slots are limited per area.',
  primary: 'Request a Slot',
  second: 'Get an Estimate',
}

/** Everything AdRunners sells, once: the bar above the footer of every page, and the app's menu (REQ-012). */
export const OFFERS: Array<{ href: string; label: string }> = [
  { href: '/distribution/door-hangers', label: 'Door hanger delivery' }, { href: '/distribution/flyer-distribution', label: 'Flyer delivery' },
  { href: '/services/print-only', label: 'Printing only' }, { href: '/services/distribution-only', label: 'Delivery only' },
  { href: '/services/print-and-distribution', label: 'Printing and delivery' }, { href: '/bundles', label: 'Multi-month bundles' },
  { href: '/schedule', label: 'Repeat schedules' }, { href: '/#web-support', label: 'Campaign web pages' },
]
/** The footer: columns on the website, rows in the app. Every public page is reachable from here and from OFFERS. */
export const FOOTER_GROUPS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  { title: 'Advertise', links: [
    { href: '/request', label: 'Request a Slot' }, { href: '/areas', label: 'All Areas' }, { href: '/pricing', label: 'Pricing Guide' }, { href: '/#calculator', label: 'Calculator' },
    { href: '/design', label: 'Design a Door Hanger' }, { href: '/distribution', label: 'Distribution by Area' }, { href: '/services', label: 'All Services' } ] },
  { title: 'Learn', links: [
    { href: '/how-it-works', label: 'How It Works' }, { href: '/#why-adrunners', label: 'Why AdRunners' }, { href: '/guide', label: 'Advertiser Guide' }, { href: '/faq', label: 'FAQ' }, { href: '/blog', label: 'Blog' }, { href: '/notes', label: 'Notes' } ] },
  { title: 'Explore', links: [
    { href: '/#areas', label: 'Areas' }, { href: '/campaign', label: 'Campaigns by Industry' }, { href: '/advertise', label: 'Sizes and Papers' }, { href: '/compare', label: 'Compare Ad Channels' }, { href: '/for', label: 'By Advertiser' }, { href: '/in', label: 'By Place' } ] },
  { title: 'Company', links: [
    { href: '/about', label: 'About' }, { href: '/contact', label: 'Contact' }, { href: '/partners', label: 'Referral Program' }, { href: '/deliver', label: 'Deliver With Us' }, { href: '/careers', label: 'Careers' }, { href: '/sign-in', label: 'Your Account' } ] },
  { title: 'Legal', links: [{ href: '/privacy', label: 'Privacy' }, { href: '/terms', label: 'Terms' }, { href: '/cancellation', label: 'Cancellation policy' }] },
]
/** Gift cards are listed only while they are on sale (setting gift_cards_on, 0198), reviews only when one is published (0216). */
export const footerGroups = (gifts: boolean, reviews = false) => FOOTER_GROUPS.map((g) => (gifts && g.title === 'Advertise' ? { ...g, links: [...g.links, { href: '/gift-cards', label: 'Gift Cards' }] } : reviews && g.title === 'Learn' ? { ...g, links: [...g.links, { href: '/reviews', label: 'Reviews' }] } : g))
export const REVIEWS = { tag: 'Reviews', title: 'What advertisers say', cta: 'Read every review', lead: 'Written by businesses after their delivery. We leave names out.' }
/** The average counts every review we got, also the ones that are not shown. */
export const reviewLine = (r: { average: number; count: number }) => `${r.average} out of 5 from ${r.count} ${r.count === 1 ? 'review' : 'reviews'}`
export const FOOTER_LINKS = [...FOOTER_GROUPS.flatMap((g) => g.links), ...OFFERS]
