// What AdRunners' grid pages say (REQ-071). The sizes, papers, quantity breaks and drop counts are the ones of the rate
// card (db/migrations/0008_catalogue.sql); prices are never written here, because staff change them without a deploy:
// the estimate on the request page is the one price. A place AdRunners does not deliver to yet is "coming soon".
import type { Brand, CompareGroup, Dim, Family, Item, UseCase } from './engine.ts';
import { placeIndex, type Place } from './places.ts';
import { CAMPAIGN, SERVICE_PAGES } from './campaign.ts';

const item = (slug: string, name: string, text: string, blurb: string, facts: Array<[string, string]>, tips: string[], aliases?: string[]): Item => ({ slug, name, text, blurb, facts, tips, aliases });
/** "Any" is said only where it is the last choice: before another one it adds nothing. */
const any = (slug: string, name: string, text: string): Item => item(slug, name, text, '', [], []);
const said = (s: Item[]): Item[] => s.map((it, i) => (it.slug.startsWith('any-') && i < s.length - 1 ? { ...it, text: '', name: '' } : it));

export const PRODUCTS: Item[] = [
  item('flyers', 'Flyers', 'flyers', 'A flyer is a single printed sheet that tells households about a business, an offer or an event.', [['Format', 'One printed sheet'], ['Delivered by', 'Hand to the door or mail slot']], ['Put the offer and the phone number first.', 'Print both sides only if the back adds something.'], ['leaflets', 'handbills']),
  item('door-hangers', 'Door hangers', 'door hangers', 'A door hanger is a printed card with a slot or hole that hangs on a door handle, so the household sees it on the way in.', [['Format', 'A die-cut card'], ['Delivered by', 'Hung on the door handle']], ['Keep the message short, as the card is read at the door.', 'Leave the slot area clear of text.'], ['door-knob-hangers', 'doorknob-hangers', 'door-hanger-ads']),
  item('bundles', 'Print and delivery bundles', 'print and delivery bundles', 'A bundle books the printing and the delivery together, and the bundle discount comes off the total.', [['Includes', 'Printing and delivery'], ['Booked', 'In one order']], ['Book both together to take the bundle discount.', 'Choose the delivery area before the quantity.'], ['print-and-delivery', 'printing-and-distribution'])
];
export const SIZES: Item[] = [
  any('any-size', 'Any size', 'any-size'),
  item('4x7', '4 x 7 in', '4 x 7 in', 'The 4 x 7 inch size is the smallest on the rate card, a slim card that fits a door handle or a mail slot.', [['Size', '4 by 7 inches']], ['Use a slim layout with one clear message.']),
  item('4x9', '4 x 9 in', '4 x 9 in', 'The 4 x 9 inch size is a tall card, a common choice for door hangers.', [['Size', '4 by 9 inches']], ['A tall card gives room for a headline, an offer and contact details.']),
  item('4x11', '4 x 11 in', '4 x 11 in', 'The 4 x 11 inch size is the tallest card on the rate card and gives the most room for a list or a coupon.', [['Size', '4 by 11 inches']], ['Use the length for a coupon or a short list.']),
  item('5-5x8-5', '5.5 x 8.5 in', '5.5 x 8.5 in', 'The 5.5 x 8.5 inch size is half a letter sheet, the usual flyer size.', [['Size', '5.5 by 8.5 inches']], ['The extra width suits a map or a menu.'])
];
export const PAPERS: Item[] = [
  any('any-paper', 'Any paper', 'on any paper'),
  item('standard-paper', 'Standard paper', 'on standard paper', 'Standard paper is the base stock on the rate card, with no paper surcharge.', [['Paper', 'Standard']], ['Standard stock suits a short run or a quick offer.']),
  item('heavy-stock-16pt', 'Heavy stock (16pt)', 'on heavy 16pt stock', 'Heavy stock is a 16 point card, about 0.016 inch thick, so it feels sturdier in the hand.', [['Paper', 'Heavy stock, 16pt']], ['A heavier card holds up better on a door in the weather.'], ['16pt', '16-point']),
  item('premium-18pt', 'Premium (18pt)', 'on premium 18pt stock', 'Premium stock is an 18 point card, about 0.018 inch thick, the thickest paper on the rate card.', [['Paper', 'Premium, 18pt']], ['Choose it when the card should feel like a keepsake.'], ['18pt', '18-point'])
];
const band = (slug: string, from: number, to: string, tip: string): Item => item(slug, `${from.toLocaleString('en-CA')} pieces`, `${from.toLocaleString('en-CA')} pieces`, `A run of ${from.toLocaleString('en-CA')}${to}. Printing is priced per piece, and each quantity break lowers the per-piece print rate.`, [['Quantity', `${from.toLocaleString('en-CA')}${to}`]], [tip]);
export const QUANTITIES: Item[] = [
  any('any-quantity', 'Any quantity', 'any quantity'),
  band('500', 500, ' to 999 pieces', 'The estimate starts at 500 pieces.'),
  band('1000', 1000, ' to 2,499 pieces', 'Step up to the next break only if you can use the pieces.'),
  band('2500', 2500, ' to 4,999 pieces', 'A run this size covers several neighbourhoods.'),
  band('5000', 5000, ' to 9,999 pieces', 'Plan the delivery area and the dates before you order.'),
  band('10000', 10000, ' to 24,999 pieces', 'Large runs are best split across delivery dates.'),
  band('25000', 25000, ' pieces, the largest run', 'The estimate allows up to 25,000 pieces; ask a person about more.')
];
const ADVERTISE: Family = {
  slug: 'advertise', name: 'Ad printing and delivery', dims: [{ id: 'product', label: 'Product', items: PRODUCTS }, { id: 'size', label: 'Size', items: SIZES }, { id: 'paper', label: 'Paper', items: PAPERS }, { id: 'quantity', label: 'Quantity', items: QUANTITIES }] as Dim[],
  phrase: (sel) => { const s = said(sel); return [s[1]?.text, s[0]!.text, s[2]?.text, s[3] ? `(${s[3].text})` : ''].filter(Boolean).join(' '); },
  short: (sel) => { const s = said(sel), paper = s[2]?.name.replace(/^.*\((\d+pt)\)$/, '$1').replace('Standard paper', 'Standard'); return `${[s[1]?.name.replace(/ x /, 'x').replace(/ in$/, ''), s[0]!.slug === 'bundles' ? 'Bundles' : s[0]!.name].filter(Boolean).join(' ')}${[paper, s[3]?.name.replace(/ (?:pieces|quantity)$/, '')].filter(Boolean).map((x) => `, ${x}`).join('')}`; }, cta: { label: 'Get an estimate', href: '/request' }
};
export const FREQUENCIES: Item[] = [
  item('one-time', 'One-time drop', 'with a one-time drop', 'A one-time drop delivers your pieces once, on one run.', [['Drops', '1']], ['Good for an opening, a sale or an event with a date.'], ['one-off']),
  item('monthly', 'Monthly, 4 drops', 'with monthly drops', 'A monthly schedule delivers four drops over the month, so households see you again.', [['Drops', '4 a month']], ['Repeat drops build recall better than one drop.']),
  item('bi-weekly', 'Bi-weekly, 8 drops', 'with bi-weekly drops', 'A bi-weekly schedule delivers eight drops, twice as often as monthly.', [['Drops', '8']], ['Keep the offer fresh from drop to drop.'], ['twice-monthly'])
];
const SCHEDULE: Family = {
  slug: 'schedule', name: 'Delivery schedules', dims: [{ id: 'product', label: 'Product', items: PRODUCTS.slice(0, 2) }, { id: 'frequency', label: 'Schedule', items: FREQUENCIES }] as Dim[],
  phrase: (s) => `${s[0]!.text} ${s[1] ? s[1].text : 'on a delivery schedule'}`, short: (s) => `${s[0]!.name}, ${s[1] ? s[1].name.replace(/, .*$/, '') : 'Scheduled'}`, cta: { label: 'Get an estimate', href: '/request' }
};
export const USE_CASES: UseCase[] = [
  { slug: 'restaurants', name: 'Restaurants', audience: 'restaurants', blurb: 'Restaurants use door hangers and flyers to put a menu and an offer in front of the homes around them.', tips: ['Put the offer and the order number on the front.', 'Deliver near the dinner hour of the week you want to fill.'] },
  { slug: 'real-estate', name: 'Real estate', audience: 'real estate agents', blurb: 'Agents deliver to the streets they want to list on, to meet owners before a sale.', tips: ['Name the street or the neighbourhood on the card.', 'Repeat drops keep the name in front of owners.'] },
  { slug: 'movers', name: 'Movers', audience: 'moving companies', blurb: 'Moving companies reach households in the weeks before a move, when people look for help.', tips: ['Lead with the service area and a phone number.', 'Deliver ahead of the busy season.'] },
  { slug: 'gyms', name: 'Gyms', audience: 'gyms and studios', blurb: 'Gyms and studios invite the households within walking distance to a trial or a first class.', tips: ['Offer a first visit and say how long the walk is.', 'Time the drop for the weeks people set goals.'] },
  { slug: 'contractors', name: 'Contractors', audience: 'contractors', blurb: 'Contractors deliver near finished jobs, where neighbours already see the work.', tips: ['Show one clear job and the trade you do.', 'Add a licence or insurance line if you hold one.'] },
  { slug: 'clinics', name: 'Clinics', audience: 'clinics', blurb: 'Clinics let nearby households know about a new location, a service or an opening.', tips: ['State the services and the booking number.', 'Check your college rules on advertising before you print.'] },
  { slug: 'events', name: 'Events', audience: 'events', blurb: 'Event organisers invite the households near a venue to a date they can plan for.', tips: ['Print the date, the time and the place large.', 'Deliver two weeks ahead of the event.'] },
  { slug: 'political', name: 'Politics', audience: 'political campaigns', blurb: 'Campaigns reach the households of a riding or ward with a message about a candidate or a vote.', tips: ['Check the election rules for printed material before you print.', 'Name the street or the ward you are covering.'] }
];
export const COMPARE: CompareGroup[] = [
  { slug: 'ad-channels', name: 'Ad channels', subject: 'ad channel', items: [
    item('flyers', 'Flyers', 'flyers', 'Flyers are printed sheets delivered to homes.', [['Reaches', 'Households at the door or the mail slot'], ['Format', 'Printed sheet'], ['Placed by', 'Hand delivery']], []),
    item('door-hangers', 'Door hangers', 'door hangers', 'Door hangers are cards hung on the door handle.', [['Reaches', 'Households at the door'], ['Format', 'Die-cut card'], ['Placed by', 'Hand delivery']], []),
    item('direct-mail', 'Direct mail', 'direct mail', 'Direct mail is printed matter sent through the postal system to a list of addresses.', [['Reaches', 'Mailboxes'], ['Format', 'Mailed piece'], ['Placed by', 'The postal service']], []),
    item('digital-ads', 'Digital ads', 'digital ads', 'Digital ads are shown on screens, in search or in apps, to an audience chosen online.', [['Reaches', 'People online'], ['Format', 'Screen'], ['Placed by', 'An ad platform']], [])
  ] },
  { slug: 'post-or-door', name: 'Post or door', subject: 'way to deliver', items: [
    { ...item('door-hanger-delivery', 'Door hanger delivery', 'door hanger delivery', 'With AdRunners, a printed card is hung on each door handle by hand, on a planned run in one area. Doors with a no flyers, no junk mail or no soliciting sign are skipped.', [['Placed by', 'A distributor, by hand'], ['Where it goes', 'On the door handle'], ['Area', 'One area on a planned run date'], ['Address list', 'Not needed'], ['A household that says no', 'A door with a no flyers or no junk mail sign is skipped']], []), short: 'Door hangers' },
    { ...item('neighbourhood-mail', 'Neighbourhood Mail', 'Canada Post Neighbourhood Mail', 'Neighbourhood Mail is the unaddressed direct mail service of Canada Post: letter carriers deliver the pieces to households in the area you select. AdRunners does not sell it and is not part of Canada Post.', [['Placed by', 'Canada Post letter carriers'], ['Where it goes', 'To households, with the mail'], ['Area', 'Picked on the Canada Post map, by neighbourhood, city, province or postal code'], ['Address list', 'Not needed'], ['A household that says no', 'A note on the mailbox stops unaddressed advertising mail']], []), short: 'Canada Post',
      sources: [{ href: 'https://www.canadapost-postescanada.ca/cpc/en/commercial/direct-mail/neighbourhood-mail.page', label: 'Canada Post: Neighbourhood Mail' }, { href: 'https://www.canadapost-postescanada.ca/cpc/en/personal/consumers-choice.page', label: 'Canada Post: how to stop advertising mail' }] }
  ] },
  { slug: 'delivery-methods', name: 'Delivery methods', subject: 'delivery method', items: [
    item('door-hanging', 'Door hanging', 'door hanging', 'Door hanging places a card on each door handle by hand.', [['Placed', 'On the door handle'], ['Seen by', 'The person who opens the door']], []),
    item('mail-slot', 'Mail slot drop', 'mail slot drops', 'A mail slot drop puts a flyer through the slot of the door by hand.', [['Placed', 'Through the mail slot'], ['Seen by', 'The person who collects the mail']], []),
    item('lobby-drop', 'Lobby drop', 'lobby drops', 'A lobby drop leaves pieces in the lobby or the mail area of a building.', [['Placed', 'In the lobby or mail area'], ['Seen by', 'Residents who pass through']], [])
  ] }
];
const GTA = new Set(['toronto', 'etobicoke', 'brampton', 'mississauga', 'caledon', 'ajax', 'pickering', 'oshawa', 'whitby', 'clarington', 'scugog', 'uxbridge', 'brock', 'burlington', 'halton hills', 'milton', 'oakville', 'aurora', 'east gwillimbury', 'georgina', 'king', 'markham', 'newmarket', 'richmond hill', 'vaughan', 'whitchurch-stouffville', 'stouffville',
  // the towns and places inside those municipalities that the place data lists as cities of their own
  'acton', 'ballantrae', 'beaverton', 'blackstock', 'bolton', 'bowmanville', 'brooklin', 'caesarea', 'caledon east', 'concord', 'georgetown', 'goodwood', 'greenbank', 'keswick', 'king city', 'mount albert', 'port perry', 'thornhill', 'willowdale', 'zephyr']);
const inGta = (p: Place): boolean => p.country === 'CA' && p.admin1 === '08' && (p.feature === 'city' || p.feature === 'neighbourhood') && GTA.has(p.name.toLowerCase());
/** The city a neighbourhood is by: the nearest one in the place data. */
const cityOf = (p: Place): Place | undefined => placeIndex().nearby(p, 80).find((n) => n.place.feature === 'city')?.place;
export const serve = (p: Place): { served: boolean; line: string } => {
  if (inGta(p)) return { served: true, line: `AdRunners delivers in the Greater Toronto Area, which includes ${p.name}. The areas page shows where the next runs go out, and a request for another part is read by a person.` };
  const city = p.feature === 'neighbourhood' ? cityOf(p) : undefined;
  if (city && inGta(city)) return { served: true, line: `AdRunners delivers in the Greater Toronto Area, and ${p.name} is in it, by ${city.name}. The areas page shows where the next runs go out, and a request for another part is read by a person.` };
  return { served: false, line: `AdRunners delivers across the Greater Toronto Area today. ${p.name} is coming soon, and a request for a run there is read by a person.` };
};
export const ADRUNNERS: Brand = { name: 'AdRunners', families: [ADVERTISE, SCHEDULE, SERVICE_PAGES, CAMPAIGN], useCases: USE_CASES, compare: COMPARE, serve, about: 'AdRunners prints door hangers and flyers and delivers them to households across the Greater Toronto Area.', cta: { label: 'Get an estimate', href: '/request' } };
