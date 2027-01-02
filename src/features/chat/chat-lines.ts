// What the live chat says first on a public page, up to four lines in a visit (platform REQ-145). Each line stands on its own and promises no
// price, no date and no result. Pages with nothing to ask about, and pages where somebody signs in, books, signs or pays, stay silent.
const QUIET = /^\/(account|auth|call|campaign|cancellation|careers|design|gift-cards|invoice|my-partner|my-request|my-statement|notifications|p|pay|print-job|privacy|request|reset-password|review|run-news|sign|sign-in|sign-up|terms|unsubscribe|waitlist)(\/|$)/
const ALL = ['Ask anything about a flyer run here. Common questions get an answer right away.', 'Tell us your business and the area you want to reach, and we help you pick a slot.', 'Leave your email in the chat and the answer reaches you there too.']
const LINES: [RegExp, string[]][] = [
  [/^\/(pricing|bundles)(\/|$)/, ['Ask what is included in a slot, and what changes its price.']],
  [/^\/(areas|in|schedule)(\/|$)/, ['Tell us the streets you want to reach, and we say which area fits.', 'Ask how a run works from the print to the doors.']],
  [/^\/(for|advertise|services)(\/|$)/, ['Ask what works on a flyer for your kind of business.']],
  [/^\/(deliver|partners)(\/|$)/, ['Ask how working with us goes, and what comes after you sign up.']],
  [/^\/(faq|how-it-works|guide|blog|notes|compare|distribution)(\/|$)/, ['If your question is not on this page, write it here.']],
  [/^\/(about)?$/, ['New here? Ask how flyers get from the printer to the doors of your area.']],
  [/^\/reviews(\/|$)/, ['Ask what other businesses in your trade put on their flyer.']],
  [/^\/contact(\/|$)/, ['You can write to us here instead of the form.']],
]
export const chatLines = (path: string): readonly string[] | null => (QUIET.test(path) ? null : [...(LINES.find(([re]) => re.test(path))?.[1] ?? []), ...ALL].slice(0, 4))
