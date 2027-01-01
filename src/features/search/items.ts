import type { Item } from '@almash/kit/search'

// What the on-site search offers a visitor: the public pages, the sign-in doors and every area. Pure (items.test.ts).
export const GROUPS: Record<string, string> = { pages: 'Pages', areas: 'Areas', portals: 'Sign in' }

const PAGES: Item[] = [
  { t: 'Home and campaign calculator', s: 'Choose an area, a slot and a quantity', h: '/', g: 'pages', w: 'quote price estimate calculator door hangers flyers' },
  { t: 'Areas we deliver to', s: 'Every area, with its households and open run dates', h: '/areas', g: 'pages', w: 'neighbourhood city postal code map' },
  { t: 'Pricing', s: 'What a slot costs and what changes the price', h: '/pricing', g: 'pages', w: 'cost rates fee' },
  { t: 'Bundles', s: 'Several areas or runs at a lower price', h: '/bundles', g: 'pages', w: 'discount multi area campaign' },
  { t: 'How it works', s: 'From your idea to the front door', h: '/how-it-works', g: 'pages', w: 'steps process print delivery proof' },
  { t: 'Guide', s: 'Tips for a door hanger or flyer that gets calls', h: '/guide', g: 'pages', w: 'help design artwork' },
  { t: 'Request a slot', s: 'Send a slot request and get a quote', h: '/request', g: 'pages', w: 'book order campaign door hanger flyer delivery only cheapest lowest price pick for me' },
  { t: 'Questions and answers', s: 'Payment, artwork, proofs and delivery', h: '/faq', g: 'pages', w: 'faq help support' },
  { t: 'About AdRunners', s: 'Who delivers your ads', h: '/about', g: 'pages' },
  { t: 'Contact', s: 'Send us a message', h: '/contact', g: 'pages', w: 'phone email whatsapp' },
  { t: 'Referral program', s: 'Earn a fee for each business you send', h: '/partners', g: 'pages', w: 'refer partner commission' },
  { t: 'Campaigns by industry', s: 'What works for your trade', h: '/campaign', g: 'pages', w: 'dentist plumber restaurant realtor landscaping industry' },
  { t: 'Sizes and papers', s: 'Door hangers and flyers by size, paper and quantity', h: '/advertise', g: 'pages', w: '4x9 5.5x8.5 stock 16pt 18pt' },
  { t: 'Printing, delivery or both', s: 'Each service on its own, or in one order', h: '/services', g: 'pages', w: 'print only delivery only distribution flyer printing' },
  { t: 'Compare ad channels', s: 'Flyers, door hangers, mail and digital ads side by side', h: '/compare', g: 'pages', w: 'versus vs direct mail google' },
  { t: 'Distribution by area', s: 'Door hanger and flyer delivery, service by service', h: '/distribution', g: 'pages', w: 'delivery drop' },
  { t: 'Blog', s: 'Advice on local advertising', h: '/blog', g: 'pages', w: 'articles news' },
  { t: 'Deliver with us', s: 'What the work is, what it pays and how to apply', h: '/deliver', g: 'pages', w: 'jobs work distributor earn flyers walking' },
  { t: 'Careers', s: 'Open roles', h: '/careers', g: 'pages', w: 'jobs work hiring' },
  { t: 'Privacy policy', s: 'What we collect and why', h: '/privacy', g: 'pages' },
  { t: 'Cancellation and refund policy', s: 'When you can cancel a slot and what you get back', h: '/cancellation', g: 'pages' },
  { t: 'Terms of use', s: 'How quotes, slots and payment work', h: '/terms', g: 'pages' },
  { t: 'Advertiser sign in', s: 'Your requests, proofs, payments and documents', h: '/sign-in', g: 'portals', w: 'login account advertiser' },
  { t: 'Create an account', s: 'Keep your requests and artwork in one place', h: '/sign-up', g: 'portals', w: 'register' }
]

export function searchItems(areas: Array<{ slug: string; name: string }>): Item[] {
  return [...PAGES, ...areas.map((a): Item => ({ t: a.name, s: `Door hanger and flyer delivery in ${a.name}`, h: `/areas/${a.slug}`, g: 'areas' }))]
}
