import { renderEmail, type Block, type Rendered } from './theme';

// The email catalogue: one entry per moment, each with its trigger, who gets it and its category.
// Codes follow the platform's shared catalogue naming, with AdRunners nouns (advertiser_*, staff_*, account_*).
export interface Site { origin: string; supportEmail: string; phone?: string }
export type Category = 'transactional' | 'marketing' | 'staff';
export interface Built extends Rendered { subject: string; category: Category }
type Vars = Record<string, string | undefined>;
interface Entry { trigger: string; to: 'advertiser' | 'staff' | 'account'; category: Category; sample: Vars; build(v: Vars, site: Site): { subject: string; preheader: string; heading: string; blocks: Block[] } }

const req = (v: Vars, k: string): string => v[k] ?? '';
const first = (v: Vars): string => req(v, 'name').split(' ')[0] || 'there';
const rows = (pairs: Array<[string, string | undefined]>): Block => ({ rows: pairs.filter((p): p is [string, string] => !!p[1]) });

export const CATALOGUE = {
  advertiser_request_received: {
    trigger: 'A slot request or an estimate is sent from the site', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', estimate: '$413', url: 'https://adrunners.ca/my-request/sample', reply_promise: 'We reply within 1 business day.' },
    build: (v) => ({
      subject: `We got your request ${req(v, 'number')}`, preheader: `Your AdRunners request ${req(v, 'number')} is in. ${req(v, 'reply_promise')}`,
      heading: `Thanks, ${req(v, 'name').split(' ')[0] || 'there'}. Your request is in.`,
      blocks: [{ p: `We have your request and a person on our team is on it. ${req(v, 'reply_promise')}` },
        rows([['Request', v.number], ['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Estimate', v.estimate]]),
        { button: { label: 'See your request', url: req(v, 'url') } },
        { note: 'Estimates are approximate. We confirm the final price with you before anything is booked.' }]
    })
  },
  advertiser_enquiry_received: {
    trigger: 'The contact form is sent', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', reply_promise: 'We reply within 1 business day.' },
    build: (v) => ({ subject: 'We got your message', preheader: `Thanks for writing to AdRunners. ${req(v, 'reply_promise')}`, heading: `Thanks, ${req(v, 'name').split(' ')[0] || 'there'}. We got your message.`,
      blocks: [{ p: `A person on our team will reply to you. ${req(v, 'reply_promise')}` }, { p: 'If it is urgent, reply to this email and it reaches us directly.' }] })
  },
  advertiser_continue_request: {
    trigger: 'An advertiser asks for a link back to a request ', to: 'advertiser', category: 'transactional',
    sample: { url: 'https://adrunners.ca/my-request/sample', number: 'AR-10001' },
    build: (v) => ({ subject: `Your link to request ${req(v, 'number')}`, preheader: 'Open your AdRunners request with one tap.', heading: 'Pick up where you left off',
      blocks: [{ p: `Here is the link to your request ${req(v, 'number')}.` }, { button: { label: 'Open your request', url: req(v, 'url') } }, { note: 'This link is for you. Do not forward it.' }] })
  },
  advertiser_account_created: {
    trigger: 'An advertiser account is made ', to: 'account', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/account' },
    build: (v) => ({ subject: 'Your AdRunners account is ready', preheader: 'Sign in to see your requests, runs and artwork.', heading: `Welcome, ${req(v, 'name').split(' ')[0] || 'there'}`,
      blocks: [{ p: 'Your AdRunners account is ready. Sign in to see your requests, your runs and your artwork in one place.' }, { button: { label: 'Open your account', url: req(v, 'url') } }] })
  },
  account_confirm_email: {
    trigger: 'An advertiser signs up with an email address and a password (one email per sign-up)', to: 'account', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/auth/confirm?t=sample&k=signup', minutes: '60' },
    build: (v) => ({ subject: 'Confirm your email for AdRunners', preheader: 'One tap confirms your address and opens your account.', heading: `Almost there, ${req(v, 'name').split(' ')[0] || 'there'}`,
      blocks: [{ p: `Confirm your email address to open your AdRunners account. The link works for ${req(v, 'minutes')} minutes and only once.` }, { button: { label: 'Confirm my email', url: req(v, 'url') } }, { note: 'If you did not sign up, you can ignore this email. No account is opened without this step.' }] })
  },
  account_password_reset: {
    trigger: 'A password reset is asked for ', to: 'account', category: 'transactional',
    sample: { url: 'https://adrunners.ca/update-password?t=sample', minutes: '60' },
    build: (v) => ({ subject: 'Reset your AdRunners password', preheader: 'Use this link to choose a new password.', heading: 'Choose a new password',
      blocks: [{ p: `Use the button to choose a new password. The link works for ${req(v, 'minutes')} minutes and only once.` }, { button: { label: 'Choose a new password', url: req(v, 'url') } }, { note: 'If you did not ask for this, you can ignore this email. Your password stays the same.' }] })
  },
  account_sign_in_link: {
    trigger: 'A sign-in link is asked for ', to: 'account', category: 'transactional',
    sample: { url: 'https://adrunners.ca/continue?t=sample', minutes: '15' },
    build: (v) => ({ subject: 'Your AdRunners sign-in link', preheader: 'One tap signs you in.', heading: 'Sign in to AdRunners',
      blocks: [{ p: `This link signs you in. It works for ${req(v, 'minutes')} minutes and only once.` }, { button: { label: 'Sign in', url: req(v, 'url') } }, { note: 'If you did not ask for this, you can ignore this email.' }] })
  },
  account_security_notice: {
    trigger: 'A password or sign-in detail changes ', to: 'account', category: 'transactional',
    sample: { what: 'Your password was changed', when: 'November 13, 2026 at 2:10 PM' },
    build: (v, s) => ({ subject: 'A change to your AdRunners account', preheader: req(v, 'what'), heading: 'Your account was changed',
      blocks: [rows([['What', v.what], ['When', v.when]]), { p: `If this was you, there is nothing to do. If it was not, write to ${s.supportEmail} right away.` }] })
  },
  staff_slot_request_new: {
    trigger: 'A slot request or an estimate is sent from the site', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', industry: 'Dental', estimate: '$413', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: `New slot request ${req(v, 'number')}${v.area ? `: ${v.area}` : ''}`, preheader: 'Reply the same hour.', heading: `New slot request ${req(v, 'number')}`,
      blocks: [rows([['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Industry', v.industry], ['Estimate', v.estimate]]), { button: { label: 'Open the request', url: req(v, 'url') } }, { note: 'Contact details are in the portal, not in this email.' }] })
  },
  staff_lead_new: {
    trigger: 'The contact form is sent', to: 'staff', category: 'staff',
    sample: { url: 'https://adrunners.ca/staff/leads' },
    build: (v) => ({ subject: 'New enquiry from the website', preheader: 'Reply the same hour.', heading: 'New enquiry from the website',
      blocks: [{ p: 'Someone sent the contact form. Their message and details are in the portal.' }, { button: { label: 'Open leads', url: req(v, 'url') } }] })
  },
  advertiser_quote_ready: {
    trigger: 'Staff send the price of a slot request (R2)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', quote: '$400.00', tax: '$52.00', total: '$452.00', expires: 'November 29, 2026', note: 'Includes printing of 2,500 door hangers.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your quote for ${req(v, 'number')} is ready`, preheader: `${req(v, 'total')} for your slot on the ${req(v, 'area')} run. Pay online to book it.`, heading: `${first(v)}, your quote is ready`,
      blocks: [{ p: 'Here is the price for your slot. Pay it online and your slot is booked on the run right away.' },
        rows([['Request', v.number], ['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Price', v.quote], ['HST', v.tax], ['Total', v.total], ['Pay by', v.expires]]),
        ...(v.note ? [{ p: req(v, 'note') }] : []),
        { button: { label: 'See the quote and pay', url: req(v, 'url') } },
        { note: 'A run takes one business per industry. Your slot is held for you once it is paid.' }]
    })
  },
  advertiser_quote_reminder: {
    trigger: 'A quote is close to its pay-by date and is not paid (daily job, once per quote)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', total: '$452.00', expires: 'November 29, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your quote ${req(v, 'number')} is open until ${req(v, 'expires')}`, preheader: 'Pay online to keep your place on the run.', heading: 'Your quote is still open',
      blocks: [{ p: `Your slot on the ${req(v, 'area')} run of ${req(v, 'run_date')} is not booked yet. Pay ${req(v, 'total')} by ${req(v, 'expires')} to book it.` },
        { button: { label: 'Pay and book my slot', url: req(v, 'url') } }, { note: 'Want a change first? Reply to this email and we update the quote.' }] })
  },
  advertiser_quote_expired: {
    trigger: 'A quote passes its pay-by date unpaid (daily job)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your quote ${req(v, 'number')} has expired`, preheader: 'Reply and we send a fresh quote for the next open run.', heading: 'Your quote has expired',
      blocks: [{ p: `The quote for request ${req(v, 'number')} passed its pay-by date, so the slot was not booked. Your request stays open with us.` },
        { p: 'Reply to this email, or write to us, and we send a fresh quote for the next run with an open slot.' }, { button: { label: 'Open your request', url: req(v, 'url') } }] })
  },
  advertiser_booking_confirmed: {
    trigger: 'An advertiser pays a quote (the pay page or the payment webhook)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', paid: '$452.00', artwork_due: 'December 5, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Paid and booked: ${req(v, 'number')}`, preheader: `Your receipt for ${req(v, 'paid')}. Your slot is on the ${req(v, 'area')} run.`, heading: 'You are booked on the run',
      blocks: [{ p: `Thank you, ${first(v)}. Your payment went through and your slot is booked. This email is your receipt.` },
        rows([['Request', v.number], ['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Paid', v.paid], ['Artwork due', v.artwork_due]]),
        { p: 'Next: upload your print-ready artwork. We send you a proof to approve before anything is printed.' },
        { button: { label: 'Upload artwork', url: req(v, 'url') } }] })
  },
  advertiser_payment_failed: {
    trigger: 'A card payment for a quote does not go through (urgent: also a text)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', total: '$452.00', error: 'Your card was declined.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your payment for ${req(v, 'number')} did not go through`, preheader: 'Nothing was charged. Try again with the same or another card.', heading: 'Your payment did not go through',
      blocks: [{ p: `The card payment of ${req(v, 'total')} for request ${req(v, 'number')} did not go through, so nothing was charged and the slot is not booked yet.` },
        ...(v.error ? [rows([['What the bank said', v.error]])] : []),
        { button: { label: 'Try the payment again', url: req(v, 'url') } }, { note: 'If the card keeps being declined, reply to this email and we find another way to pay.' }] })
  },
  advertiser_refund_issued: {
    trigger: 'Money is given back on a card payment (refund recorded)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', refund: '$100.00', card: '4242' },
    build: (v) => ({ subject: `Refund of ${req(v, 'refund')} for ${req(v, 'number')}`, preheader: 'It reaches your card in 5 to 10 business days.', heading: 'Your refund is on its way',
      blocks: [{ p: `We refunded ${req(v, 'refund')} for request ${req(v, 'number')}.` }, rows([['Refund', v.refund], ['Card ending', v.card]]),
        { note: 'Banks take 5 to 10 business days to show a refund on the card statement.' }] })
  },
  advertiser_booking_cancelled_by_us: {
    trigger: 'Staff cancel a slot request or a booked slot', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: 'yes' },
    build: (v, s) => ({ subject: `Request ${req(v, 'number')} is cancelled`, preheader: 'Here is what happens next.', heading: 'Your request is cancelled',
      blocks: [{ p: `Request ${req(v, 'number')} is cancelled.` },
        { p: v.paid === 'yes' ? 'Your payment is refunded to your card. You get a separate email when the refund is sent.' : 'Nothing was charged.' },
        { p: `Questions, or want another run date? Write to ${s.supportEmail}.` }] })
  },
  advertiser_proof_ready: {
    trigger: 'Staff send the proof of the artwork for approval', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', note: 'We set your logo on the front and the offer on the back.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your proof for ${req(v, 'number')} is ready`, preheader: 'Approve it, or tell us what to change.', heading: 'Your proof is ready to check',
      blocks: [{ p: 'Your print proof is ready. Check every word, number and phone number: what you approve is what is printed.' }, ...(v.note ? [{ p: req(v, 'note') }] : []),
        { button: { label: 'Check and approve the proof', url: req(v, 'url') } }, { note: 'Something to change? Use the same page to tell us, and we send a new proof.' }] })
  },
  advertiser_artwork_reminder: {
    trigger: 'A booked slot has no artwork and its due date is near (daily job, once; urgent: also a text)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', artwork_due: 'December 5, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Artwork due ${req(v, 'artwork_due')} for ${req(v, 'number')}`, preheader: 'Upload your file so your slot goes out on the run.', heading: 'We need your artwork',
      blocks: [{ p: `Your slot on the ${req(v, 'area')} run of ${req(v, 'run_date')} is booked, and we do not have your artwork yet. Upload it by ${req(v, 'artwork_due')} so we can send you a proof in time.` },
        { button: { label: 'Upload artwork', url: req(v, 'url') } }, { note: 'Need design help? Reply to this email and tell us about your offer.' }] })
  },
  advertiser_run_started: {
    trigger: 'Operations mark the run as out for delivery', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026' },
    build: (v) => ({ subject: `Your ads are going out in ${req(v, 'area')}`, preheader: 'Our runners are delivering your slot now.', heading: 'Your run is out',
      blocks: [{ p: `Our runners are out in ${req(v, 'area')} delivering request ${req(v, 'number')}. Get ready for calls and visits.` }, { note: 'Tip: tell your team about your offer so every caller hears the same deal.' }] })
  },
  advertiser_run_done: {
    trigger: 'Staff mark a slot as delivered (with the review ask when a review link is set)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', review_url: 'https://example.test/review', url: 'https://adrunners.ca/request' },
    build: (v) => ({ subject: `Delivered: ${req(v, 'number')}`, preheader: 'Your ads reached the doors. Book your next run.', heading: 'Your ads are delivered',
      blocks: [{ p: `Request ${req(v, 'number')} is delivered in ${req(v, 'area')}. Thank you for running with us.` },
        ...(v.review_url ? [{ p: 'How did it go? A short review helps other local businesses find us.' } as Block, { button: { label: 'Leave a review', url: req(v, 'review_url') } } as Block] : []),
        { button: { label: 'Book your next run', url: req(v, 'url') } }] })
  },
  staff_quote_paid: {
    trigger: 'An advertiser pays a quote', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', paid: '$452.00', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: `Paid: ${req(v, 'number')} (${req(v, 'paid')})`, preheader: 'The slot is booked. Watch for the artwork.', heading: `Slot ${req(v, 'number')} is paid`,
      blocks: [rows([['Area', v.area], ['Run date', v.run_date], ['Paid', v.paid]]), { button: { label: 'Open the booking', url: req(v, 'url') } }] })
  },
  staff_payment_failed: {
    trigger: 'A card payment for a quote does not go through', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', total: '$452.00', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: `Card did not go through: ${req(v, 'number')}`, preheader: 'The advertiser was told and can try again.', heading: 'A card payment did not go through',
      blocks: [{ p: `The payment of ${req(v, 'total')} for ${req(v, 'number')} did not go through. The advertiser has a link to try again. A call helps if it fails twice.` }, { button: { label: 'Open the booking', url: req(v, 'url') } }] })
  },
  staff_approval_needed: {
    trigger: 'A refund above the Finance limit is asked for', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', refund: '$600.00', reason: 'Run moved by us, advertiser asked to cancel.', url: 'https://adrunners.ca/staff/approvals' },
    build: (v) => ({ subject: `Refund to approve: ${req(v, 'number')} (${req(v, 'refund')})`, preheader: 'An Admin other than the person who asked approves it.', heading: 'A refund waits for an Admin',
      blocks: [rows([['Booking', v.number], ['Refund', v.refund], ['Why', v.reason]]), { button: { label: 'Open approvals', url: req(v, 'url') } }] })
  },
  staff_proof_answered: {
    trigger: 'An advertiser approves a proof or asks for a change', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', approved: 'no', note: 'Make the phone number bigger.', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: v.approved === 'yes' ? `Proof approved: ${req(v, 'number')}` : `Proof changes asked: ${req(v, 'number')}`, preheader: v.approved === 'yes' ? 'Ready to print.' : 'Send a new proof.',
      heading: v.approved === 'yes' ? 'The proof is approved' : 'The advertiser asked for changes',
      blocks: [...(v.note ? [rows([['What to change', v.note]])] : []), { button: { label: 'Open the booking', url: req(v, 'url') } }] })
  },
  staff_request_waiting: {
    trigger: 'A slot request has no reply after the set time (minute tick)', to: 'staff', category: 'staff',
    sample: { count: '2', oldest: '3 hours', url: 'https://adrunners.ca/staff/bookings' },
    build: (v) => ({ subject: `${req(v, 'count')} slot request${req(v, 'count') === '1' ? '' : 's'} waiting for a reply`, preheader: `The oldest has waited ${req(v, 'oldest')}.`, heading: 'Slot requests are waiting',
      blocks: [rows([['Waiting', v.count], ['Oldest', v.oldest]]), { button: { label: 'Open slot requests', url: req(v, 'url') } }] })
  },
  staff_site_alert: {
    trigger: 'The site check fails', to: 'staff', category: 'staff',
    sample: { what: 'The database did not answer', when: 'November 13, 2026 at 2:10 PM' },
    build: (v) => ({ subject: 'AdRunners site check failed', preheader: req(v, 'what'), heading: 'The site check failed', blocks: [rows([['What', v.what], ['When', v.when]]), { p: 'The outage runbook is docs/runbook-outage.md.' }] })
  },
  staff_site_recovered: {
    trigger: 'The site check passes again', to: 'staff', category: 'staff',
    sample: { when: 'November 13, 2026 at 2:25 PM', minutes: '15' },
    build: (v) => ({ subject: 'AdRunners site is back', preheader: `Down for about ${req(v, 'minutes')} minutes.`, heading: 'The site is back', blocks: [rows([['Back at', v.when], ['Down for', `${req(v, 'minutes')} minutes`]])] })
  },
  staff_job_failed: {
    trigger: 'A scheduled job fails three runs in a row', to: 'staff', category: 'staff',
    sample: { job: 'outbox', when: 'November 13, 2026 at 2:10 PM' },
    build: (v) => ({ subject: `Scheduled job failed: ${req(v, 'job')}`, preheader: 'It will be tried again on the next run.', heading: 'A scheduled job failed', blocks: [rows([['Job', v.job], ['When', v.when]]), { p: 'It runs again on its next turn. If it keeps failing, check the logs for that job name.' }] })
  }
} satisfies Record<string, Entry>;

export type EmailCode = keyof typeof CATALOGUE;

/** The text that goes with an urgent notice (email always; a text only for these). Signed by no business name: the
 *  shared line serves several businesses, and the link says where it leads. */
export const URGENT_TEXT: Partial<Record<EmailCode, (v: Vars) => string>> = {
  advertiser_payment_failed: (v) => `Hi ${first(v)}, your card payment for request ${req(v, 'number')} did not go through, so nothing was charged. Try again here: ${req(v, 'url')}`,
  advertiser_artwork_reminder: (v) => `Hi ${first(v)}, your slot ${req(v, 'number')} on the ${req(v, 'run_date')} run still needs its artwork. Please upload it by ${req(v, 'artwork_due')}: ${req(v, 'url')}`
};
/** The words a notice shows in the advertiser's own pages (in-app). */
export const NOTICE_TITLE: Partial<Record<EmailCode, string>> = {
  advertiser_quote_ready: 'Your quote is ready', advertiser_quote_reminder: 'Your quote is still open', advertiser_quote_expired: 'Your quote expired',
  advertiser_booking_confirmed: 'Paid and booked', advertiser_payment_failed: 'A payment did not go through', advertiser_refund_issued: 'Refund sent',
  advertiser_booking_cancelled_by_us: 'Request cancelled', advertiser_proof_ready: 'Your proof is ready to check', advertiser_artwork_reminder: 'Artwork needed',
  advertiser_run_started: 'Your run is out', advertiser_run_done: 'Delivered'
};
export const isEmailCode = (c: string): c is EmailCode => c in CATALOGUE;
export function buildEmail(code: EmailCode, vars: Vars, site: Site): Built {
  const e: Entry = CATALOGUE[code];
  const b = e.build(vars, site);
  return { subject: b.subject, category: e.category, ...renderEmail({ preheader: b.preheader, heading: b.heading, blocks: b.blocks, site, staff: e.category === 'staff' }) };
}
