// REQ-094: the words of the inner pages that were written inside the page files, once. The website pages and the native
// app's page builders (src/server/mobile/pages/site.ts) both import this file.
import type { Part } from './legal-copy'

export const ABOUT = {
  title: 'Advertising that reaches the front door',
  lead: 'AdRunners prints door hangers and flyers and delivers them by hand, door to door, in neighbourhoods across the Greater Toronto Area.',
  sections: [
    { h: 'What we do', p: ['Local businesses book a slot on one of our shared runs, or a run of their own. We print the door hangers or flyers, our runners deliver them on the run date, and you get the calls. Book printing, distribution or both as one campaign; booking both takes a bundle discount off.'] as Part[] },
    { h: 'One business per industry', p: ['Each shared run takes one business per industry in an area. If a dentist holds a run, no other dentist is on it. The rule is kept by our booking system itself, so a taken slot cannot be sold twice.'] as Part[] },
    { h: 'Prices you can check', p: ['Printing is priced per piece by size, colour, sides, paper and quantity, and distribution per door by area and how often you run. The ', { href: '/pricing', text: 'pricing guide' }, ' and the calculator use the same rate card we quote from, and a person confirms the final price before anything is booked.'] as Part[] },
    { h: 'Where we deliver', p: ['The ', { href: '/areas', text: 'areas page' }, ' lists every area we deliver to and the run dates still open. We add areas often.'] as Part[] },
    { h: 'Who we are', p: ['AdRunners is part of Almash Corp, a Toronto company. Read ', { href: '/how-it-works', text: 'how a campaign works' }, ', the ', { href: '/faq', text: 'FAQ' }, ' and the ', { href: '/guide', text: 'advertiser guide' }, ', or ', { href: '/contact', text: 'contact us' }, '.'] as Part[] },
  ],
  cta: 'Request a slot on a run',
}

export const HOW_PAGE = {
  tag: 'How it works',
  title: 'From your idea to the front door',
  onlineTitle: 'Book, pay and approve online',
  online: [
    ['Get your quote', 'Send a slot request. We email one clear quote: the price, the HST and the date to pay by.'],
    ['Sign and pay', 'Sign the advertising terms with your name and pay by card on one page. Your slot is booked on the run right away.'],
    ['Send your artwork', 'Upload a PDF or a print-size image from your account. We tell you the exact size if a file is too small.'],
    ['Approve your proof', 'Check the proof we send and approve it, or ask for changes. Nothing is printed until you approve it.'],
  ] as Array<[string, string]>,
  note: ['Booking several months? ', { href: '/bundles', text: 'Bundles save on every slot' }, '. Questions about paying or refunds? Read the ', { href: '/faq', text: 'answers to common questions' }, ' or the ', { href: '/terms#advertising', text: 'advertising terms' }, '.'] as Part[],
}

export const PRICING = {
  tag: 'Pricing', title: 'Door hanger and flyer pricing',
  printTitle: 'Printing, per piece', qtyTitle: 'Quantity breaks', distTitle: 'Distribution, per door', bundlesTitle: 'Sample bundles',
  cta: 'Open the price calculator', ctaSecond: 'Request a slot on a run',
}
export const centsText = (v: number) => `$${v.toFixed(3).replace(/0$/, '')}`
/** 0.125 is 12.5%: never rounded, so a page does not promise more than the price gives. */
export const shareText = (x: number) => `${Number((x * 100).toFixed(2))}%`
export const pctText = (m: number) => (m === 1 ? 'Base price' : m < 1 ? `${shareText(1 - m)} less` : `${shareText(m - 1)} more`)

type Tier = [number, number]
export const bpText = (bp: number) => `${bp / 100} percent`
/** The bundle and repeat steps, late-booking steps and cap. The database gives the steps as a quote uses them (app.saving_steps, 0208: held at
 *  the cap), so a page only writes them down and never works a saving out itself. */
export function bundleFacts(settings: Record<string, string | number | boolean>) {
  const list = (v: unknown) => ((Array.isArray(v) ? v : []) as Tier[]).slice().sort((a, b) => a[0] - b[0])
  return { tiers: list(settings.bundle_tiers), late: list(settings.late_booking_tiers), lateOn: settings.late_booking_on !== false, cap: Number(settings.discount_cap_bp ?? 3000), repeat: settings.reward_on !== false ? list(settings.reward_tiers) : [] }
}
export const BUNDLES = {
  tag: 'Bundles', title: 'Book more runs, pay less for each',
  lead: 'One door hanger gets noticed. The same offer at the same door, month after month, gets the call. Bundles make that cheaper.',
  saveTitle: 'Your saving by campaign size', saveHead: ['Slots in the campaign', 'Saving on each slot'],
  waysTitle: 'Three ways to bundle',
  ways: [['More months.', 'Choose 2, 3, 6 or 12 months on the request form. We place one slot on the first open run of each month in your area.'], ['More areas.', 'Reach the next neighbourhood with the same piece. Ask us and we add the area to your campaign.'], ['Flyers with door hangers.', 'Run both formats on one plan and both count toward the saving.']] as Array<[string, string]>,
  repeatTitle: 'Come back and save', codesTitle: 'Promo codes', lateTitle: 'Book early, pay less', questionsTitle: 'Questions about bundles',
  cta: 'Plan a multi-month campaign', ctaSecond: 'See the full rate card',
}
export const bundleNote = (cap: number) => `The saving shows on every quote in the campaign, before HST. With a promo code or the repeat advertiser saving, all savings together take at most ${bpText(cap)} off a slot. Paid slots keep the price they were paid at.`
export const bundleCodes = (cap: number) => `Have a code? Type it on the request form, or add it to your quote before you pay. A code comes off the slot price after the bundle saving, and the two together take at most ${bpText(cap)} off a slot. Each code has an end date, and some are for a first run only.`
/** The repeat advertiser saving (0080): the steps on the bundles page, where an advertiser stands, and what staff read. */
export const bundleRepeat = (steps: Tier[], cap: number) => `Paid slots in the last 12 months lower every new quote. ${steps.map(([n, bp]) => `${n} paid slots: ${bpText(bp)} off`).join('. ')}. It comes off by itself after the bundle saving, and all savings together take at most ${bpText(cap)} off a slot. With a promo code, the larger of the two counts.`
type Reward = { runs: number; bp: number; next_runs: number | null; next_bp: number | null }
const slots = (n: number) => `${n} paid slot${n === 1 ? '' : 's'}`
export const rewardLines = (r: Reward) => [
  r.bp ? `You save ${bpText(r.bp)} on every new quote. It comes off by itself.` : 'Your saving starts with your paid slots. It comes off new quotes by itself.',
  `${slots(r.runs)} in the last 12 months.${r.next_runs && r.next_bp ? ` ${r.next_runs - r.runs} more and you save ${bpText(r.next_bp)}.` : ''}`]
export const rewardStaff = (r: Reward) => `Repeat advertiser: ${slots(r.runs)} in 12 months, so ${bpText(r.bp)} comes off this quote by itself. Type your full price.`
export const codeKept = (code: string, repeat = true) => `Your ${repeat ? 'repeat advertiser' : 'bundle'} saving takes off as much as the code ${code} or more, so the code is not used here.`
export const bundleLate = (f: ReturnType<typeof bundleFacts>) => (f.lateOn && f.late.length
  ? `Runs close to their date need rushed printing and routes. ${f.late.map(([d, bp]) => `${d} days or less before the run: plus ${bpText(bp)}`).join('. ')}. Book a few weeks ahead and there is no extra.`
  : 'There is no extra for booking close to the run date right now. Booking ahead still gives you the best choice of dates.')
export const bundleQuestions = (f: ReturnType<typeof bundleFacts>) => [
  ...(f.tiers.length ? [{ question: 'How does the bundle saving work?', answer: `Slots booked together in one campaign cost less each. ${f.tiers.map(([n, bp]) => `${n} or more slots save ${bpText(bp)}`).join(', ')} on each slot, before HST. All savings on a slot together stop at ${bpText(f.cap)}.` }] : []),
  { question: 'What counts as one campaign?', answer: 'More months in the same area, more areas on the same plan, or flyers together with door hangers. Pick the months on the request form, or ask us to add an area or a slot type to your campaign.' },
  { question: 'Can I add a promo code to a bundle?', answer: `Yes. One code per slot, taken off the price after the bundle saving. The bundle saving and a code together take at most ${bpText(f.cap)} off a slot.` },
  { question: 'Why does a run close to its date cost more?', answer: f.lateOn && f.late.length ? `Printing and routes are rushed. ${f.late.map(([d, bp]) => `A run ${d} days away or less adds ${bpText(bp)}`).join('; ')}. The extra is shown on your quote.` : 'Right now there is no extra for booking close to the run date.' },
]

export const PARTNERS = {
  tag: 'Referral program', title: 'Earn by sending local businesses our way',
  howTitle: 'How it works', joinTitle: 'Join the program', joinLead: 'It takes a minute. We reply by email.', faqTitle: 'Questions',
  cta: 'See the slot request form',
  footNote: ['Fees are paid to businesses, never to the advertiser. Already a partner and lost your link? ', { href: '/contact', text: 'Contact us' }, ' and we send a new one.'] as Part[],
}
export const partnerLead = (rate: string) => `Print shops, marketing agencies, business associations and local businesses: send advertisers to AdRunners and earn ${rate} on every slot that runs and is paid in full.`
export const partnerSteps = (rate: string): Array<[string, string]> => [
  ['Sign up below.', 'A person on our team checks your details and approves your business.'],
  ['Get your link, code and flyer.', 'A short link and QR code that are yours, and a one-page flyer to print for your counter.'],
  ['Share it.', 'Hand it to a business that wants more local customers. They send a slot request with your code, free and without commitment.'],
  [`Earn ${rate} a slot.`, 'Once the slot has run and is paid in full, we approve your fee and pay you by hand.'],
]
export const partnerFaq = (rate: string, days: number) => [
  { question: 'What does it cost to join?', answer: 'Nothing. We check and approve each business before it can earn.' },
  { question: 'How much do we earn?', answer: `${rate} for each slot that came through your link or code, once the slot has run and is paid in full. Some partners agree a share of the slot price instead; your rate is on your private page.` },
  { question: 'When are we paid?', answer: 'Once a slot has run and is paid in full, the fee waits for our approval. We then pay it by e-Transfer, cheque or bank transfer, as agreed when we approve you. A person sends every payment; nothing is paid automatically.' },
  { question: 'What earns nothing?', answer: 'A slot that is cancelled or refunded, and your own slots. If a fee is paid and the slot is later refunded, the fee comes off your next payment.' },
  { question: 'How is a slot tied to us?', answer: `Through your link or QR code (remembered for ${days} days in the advertiser's browser), or your code typed on the slot request form. A slot is tied to one partner only.` },
  { question: 'What can we see?', answer: "A private page, with a link only you hold: each referral by the business's first word and the month, and what is waiting, approved and paid." },
]

export const FAQ_PAGE = { tag: 'FAQ', title: 'Questions and answers', cta: 'Request a slot on a run', ctaSecond: 'See door hanger and flyer pricing' }
export const CAREERS = {
  tag: 'Careers', title: 'Work with AdRunners', lead: 'We print and deliver local advertising across the Greater Toronto Area. These are the roles open right now.',
  none: 'No AdRunners roles are open right now.', failed: 'The list of open roles could not be loaded just now.',
  noneBody: 'Roles across the Almash group are listed on the central careers page.', allCta: 'See all Almash careers',
}
export const DELIVER = {
  tag: 'Deliver with us', title: 'Get paid to walk your neighbourhood',
  lead: 'Hang door hangers and flyers on a route near you. You see the doors and the pay before you say yes.',
  calcTitle: 'What could you earn?', calcNote: 'An example at our standard rate, not a promise. Your own rate is agreed before you start, and you are paid for the doors we confirm.',
  workTitle: 'What the work is', needTitle: 'What you need', faqTitle: 'Questions', apply: 'Apply to deliver', closed: 'No delivery roles are open right now. The central careers page lists every role.', closedCta: 'See all careers',
  work: [
    ['Say yes to a route', 'We email you a route with its streets, its doors and its days. Accept it, or give it back with a reason.'],
    ['Walk it', 'Hang one piece on each door handle. Skip every door with a no flyers or no junk mail sign.'],
    ['Take photos as you go', 'Your phone page counts them for you and keeps them safe when the signal drops.'],
    ['Finish and get paid', 'Type your door count. We check the route, then it goes on your pay statement.'],
  ] as Array<[string, string]>,
  need: ['A phone with a camera and an email address', 'Good shoes and a bag for the door hangers', 'Care with people\'s homes: walkways only, gates closed behind you', 'An honest count: every route is checked against its photos'],
  careersLink: 'Want to deliver door hangers? See what it pays',
}
export const deliverFaq = (rate: string) => [
  { question: 'How much does it pay?', answer: `Our standard rate is ${rate} for 1,000 doors. Your own rate is agreed before you start and shown on your private page.` },
  { question: 'When am I paid?', answer: 'After each route a person checks your photos and your count, and the doors go on your pay statement. We then pay you by e-Transfer, cheque or bank transfer.' },
  { question: 'Can I say no to a route?', answer: 'Yes. You see the area, the doors, the days and the pay first. Tell us why you cannot do it and it goes to someone else.' },
  { question: 'What about doors with a no flyers sign?', answer: 'Skip them, always. The same goes for no junk mail and no soliciting signs. Do not count those doors.' },
  { question: 'Do you follow where I am?', answer: 'No. Your phone notes the place when you start a route and when you take a photo, and only if you allow it. Nothing is noted in between.' },
  { question: 'Do I need an app?', answer: 'No. Your route opens in the browser on your phone from the link in your email.' },
]
export const CONTACT_PAGE = { tag: 'Contact', title: 'Contact AdRunners' }
