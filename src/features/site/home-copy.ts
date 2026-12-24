// REQ-094: the words of the home page sections, once. The website components and the native app's page builder
// (src/server/mobile/pages/site.ts) both import this file, so the two never drift.
export const HERO_STATS = [
  { display: '50K+', label: 'Doors hit per campaign' },
  { display: '1:1', label: 'Exclusivity per industry' },
  { display: 'GTA', label: 'Coverage across the region' },
  { display: '2-in-1', label: 'Print + distribute in one' },
]
export const HERO_BADGE = 'Now booking GTA campaigns'
export const HERO_TITLE = { before: 'Door Hanger Campaigns That ', accent: 'Generate', after: ' Local Customers' }
export const HERO_LEAD = 'High-quality printing and reliable neighbourhood distribution, done for you. We put your business in front of real households in the areas you want to grow.'
export const HERO_CTA_PRIMARY = 'Start a Campaign'
export const HERO_CTA_SECOND = 'See How It Works'
export const STREET_TAG = '50K+ doors per campaign'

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
  { number: '01', icon: '🗺️', title: 'Choose Your Campaign', body: 'Pick target neighbourhoods and campaign size. We lock your industry slot so no competitor appears in the same drop.' },
  { number: '02', icon: '🎨', title: 'We Print Your Door Hangers', body: 'Full-colour printing on heavy stock. You supply the design or we can help. Fast turnaround, no middleman vendor.' },
  { number: '03', icon: '🚶', title: 'We Distribute Them', body: "Our team walks targeted streets and places your hanger on every qualifying door. You don't lift a finger." },
  { number: '04', icon: '📞', title: 'You Get More Leads', body: 'Your phone rings. Physical advertising reaches households that digital ads miss entirely.' },
]

export const WHY_HEADER = { tag: 'Why AdRunners', title: 'The simplest path to local leads.' }
export const WHY_FEATURES = [
  { icon: '🖨️', title: 'Print + Distribution in One', body: 'No coordinating between vendors. We run both, keeping your campaign tight and accountable.' },
  { icon: '📍', title: 'Targeted Neighbourhood Reach', body: 'Your campaign hits the streets where your customers actually live. Not blanket drops.' },
  { icon: '👁️', title: 'Physical Advertising Gets Seen', body: "Door hangers don't get blocked, muted, or scrolled past. They land directly in hand at the front door." },
  { icon: '⚡', title: 'Fast Turnaround', body: 'We control every step, so we move fast.' },
]
export const EXCLUSIVITY = {
  title: '🔒 Industry Exclusivity: ',
  accent: 'Your Competitive Edge',
  body: "Only one business per industry is allowed in any shared campaign drop. If you're a plumber, no other plumber runs with you in that zone.",
  points: [
    { icon: '✓', text: 'Zero head-to-head competition. Your category, your campaign, your customers.' },
    { icon: '🏆', text: 'Spots fill fast. Once your industry is claimed in an area, no one else can join that drop.' },
  ],
  cta: 'Lock In Your Spot',
}

export const AREAS_HEADER = { tag: 'Coverage', title: 'Serving the GTA and Surrounding Areas' }
export const AREAS_SUB = 'Active distribution zones'
export const AREAS_MORE = { icon: '➕', name: 'More Areas', sub: 'Expanding regularly, ask us' }
export const AREAS_NOTE = "Don't see your area? We're expanding. Reach out and we'll let you know when your neighbourhood is available."

export const CALC_HEADER = { tag: 'Pricing Calculator', title: 'Get an Instant Estimate', lead: "Configure your campaign below and get a ballpark price. When you're ready, submit it directly as an inquiry." }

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
  primary: 'Contact AdRunners',
  second: 'Get an Estimate',
}

export const FOOTER_LINKS = [
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/#why-adrunners', label: 'Why AdRunners' },
  { href: '/#areas', label: 'Areas' },
  { href: '/#calculator', label: 'Calculator' },
  { href: '/request', label: 'Request a Slot' },
  { href: '/contact', label: 'Contact' },
  { href: '/blog', label: 'Blog' },
  { href: '/areas', label: 'All Areas' },
  { href: '/pricing', label: 'Pricing Guide' },
  { href: '/bundles', label: 'Bundles' },
  { href: '/about', label: 'About' },
  { href: '/faq', label: 'FAQ' },
  { href: '/guide', label: 'Advertiser Guide' },
  { href: '/sign-in', label: 'Your Account' },
  { href: '/careers', label: 'Careers' },
  { href: '/deliver', label: 'Deliver with us' },
  { href: '/partners', label: 'Referral Program' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/notes', label: 'Notes' },
  { href: '/cancellation', label: 'Cancellation policy' },
]
