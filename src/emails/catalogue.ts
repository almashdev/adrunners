import { isProblemKind, PROBLEMS } from '@/features/pay/problem-words';
import { markTogether } from '@almash/kit/email';
import { stop } from '@almash/kit/time';
import { CONTACT_US } from '../lib/site-types';
import { renderEmail, type Block, type Rendered } from './theme';

// The email catalogue: one entry per moment, each with its trigger, who gets it and its category.
// Codes follow the platform's shared catalogue naming, with AdRunners nouns (advertiser_*, staff_*, account_*).
export interface Site { origin: string; supportEmail: string; phone?: string; mailAddress?: string; prefsUrl?: string; /** marketing emails only */ unsubscribeUrl?: string }
export type Category = 'transactional' | 'marketing' | 'staff';
export interface Built extends Rendered { subject: string; category: Category }
type Vars = Record<string, string | undefined>;
interface Entry { /** the line at the foot when the usual one for these readers does not fit */ why?: string; trigger: string; to: 'advertiser' | 'staff' | 'account' | 'partner' | 'distributor' | 'supplier' | 'signer' | 'payer' | 'gift'; category: Category; sample: Vars; build(v: Vars, site: Site): { subject: string; preheader: string; heading: string; blocks: Block[] } }

const req = (v: Vars, k: string): string => v[k] ?? '';
const first = (v: Vars): string => req(v, 'name').split(' ')[0] || 'there';
const nothing = (v: Vars): string => (v.was_paid === 'yes' ? 'We hold no payment for it, so there is nothing to refund.' : 'Nothing was charged.');
/** What every route email shows (0086). Never who the ads are for. */
const routeRows = (v: Vars): Block => rows([['Route', v.route], ['Neighbourhood', v.hood], ['Area', v.area], ['Doors', v.doors], ['When', v.due]]);
const rows = (pairs: Array<[string, string | undefined]>): Block => ({ rows: pairs.filter((p): p is [string, string] => !!p[1]) });

// The one line at the foot that says why this person gets the email.
const WHY: Record<Entry['to'], string> = {
  advertiser: 'You get this because you asked AdRunners for a slot, a price or help.', account: 'You get this because this address has an AdRunners account.',
  staff: 'You get this as part of the AdRunners team.', partner: 'You get this because your business signed up as a referral partner.', distributor: 'You get this because you deliver for AdRunners.', supplier: 'You get this because you print for AdRunners.', signer: 'You get this because AdRunners asked you to sign a document.',
  payer: 'You get this because this address is on an invoice or a gift card from AdRunners.', gift: 'You get this because someone gave you an AdRunners gift card.'
};
const WHY_CODE = 'You get this because you have a discount code from AdRunners. Turn these emails off in your email choices.';
const WHY_CALL = 'You get this because you asked AdRunners for help or for work.';
const WHY_OFFERS = 'You get this because AdRunners may send you tips and offers by email. One click below stops them.';
const WHY_PLAN = 'You get this because you have a page with AdRunners.';
const PLAN_SAMPLE: Vars = { name: 'Sam Sample', plan: 'Pro', number: 'PLAN-1001', amount: '$15.00', tax: '$1.73', until: 'January 24, 2027', url: 'https://adrunners.ca/staff/my-page#plan' };
const DOC_SAMPLE: Vars = { name: 'Sam Sample', number: 'DOC-1001', title: 'Distributor agreement 2027', due_on: 'January 12, 2027', url: 'https://adrunners.ca/sign/sample' };
const short = (t: string | undefined): string => (t && t.length > 45 ? `${t.slice(0, 44).trimEnd()}...` : t ?? '');
/** The receipt of one month of a page plan (0088). The price has its HST inside. */
const planReceipt = (v: Vars): Block => rows([['Receipt', v.number], ['Plan', v.plan ? `${v.plan}, one month` : undefined], ['Paid', v.amount], ['HST inside the price', v.tax], ['Paid until', v.until]]);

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
    sample: { name: 'Sam Sample', reply_promise: 'We reply within 1 business day.', call_url: 'https://adrunners.ca/call/sample' },
    build: (v) => ({ subject: 'We got your message', preheader: `Thanks for writing to AdRunners. ${req(v, 'reply_promise')}`, heading: `Thanks, ${req(v, 'name').split(' ')[0] || 'there'}. We got your message.`,
      blocks: [{ p: `A person on our team will reply to you. ${req(v, 'reply_promise')}` }, { p: 'If it is urgent, reply to this email and it reaches us directly.' }, ...(v.call_url ? [{ p: 'Would you rather talk? Pick a time that suits you, and we call you.' }, { button: { label: 'Pick a time for a call', url: v.call_url } }] : [])] })
  },
  // calls people book themselves (0197): the readers are advertisers and people who want to deliver, so the words fit both
  call_link: {
    trigger: 'Sales or Operations send a lead the link to pick a time for a call', to: 'account', category: 'transactional', why: WHY_CALL,
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/call/sample' },
    build: (v) => ({ subject: 'When can we call you?', preheader: 'Pick a day and a time. It takes a minute.', heading: `Hi ${first(v)}, when can we call you?`,
      blocks: [{ p: v.deliver ? 'You told us you want to deliver for AdRunners. A short call is the fastest way to talk about it.' : 'You asked us about advertising. A short call is the fastest way to talk about your area, your flyer and the price.' }, { p: 'Pick a day and a time that suit you, and we call you then.' },
        { button: { label: 'Pick a time', url: req(v, 'url') } }, { note: 'The call is free and books nothing. You can change or cancel it on the same page.' }] })
  },
  call_booked: {
    trigger: 'A call is booked or moved from a private link. Carries the calendar entry', to: 'account', category: 'transactional', why: WHY_CALL,
    sample: { name: 'Sam Sample', when: 'Monday, January 11 at 10:15 a.m.', phone_end: '43', url: 'https://adrunners.ca/call/sample' },
    build: (v) => ({ subject: `We call you on ${req(v, 'when')}`, preheader: 'It is in the calendar file with this email.', heading: 'Your call is booked',
      blocks: [rows([['When', v.when], ['We call', v.phone_end ? `The number that ends in ${v.phone_end}` : undefined]]), { p: 'The time is Toronto time. Open the file with this email to put it in your calendar.' },
        { button: { label: 'Change or cancel the call', url: req(v, 'url') } }] })
  },
  call_reminder: {
    trigger: 'A day before a booked call, once. None when the call was booked less than a day before', to: 'account', category: 'transactional', why: WHY_CALL,
    sample: { name: 'Sam Sample', when: 'Monday, January 11 at 10:15 a.m.', phone_end: '43', url: 'https://adrunners.ca/call/sample' },
    build: (v) => ({ subject: `Reminder: we call you on ${req(v, 'when')}`, preheader: 'Keep your phone near you.', heading: 'We call you soon',
      blocks: [rows([['When', v.when], ['We call', v.phone_end ? `The number that ends in ${v.phone_end}` : undefined]]), { p: 'Does the time still suit you? If not, pick another one on your page.' }, { button: { label: 'Change or cancel the call', url: req(v, 'url') } }] })
  },
  call_cancelled: {
    trigger: 'A booked call is cancelled, by them or by staff. Takes it out of the calendar', to: 'account', category: 'transactional', why: WHY_CALL,
    sample: { name: 'Sam Sample', when: 'Monday, January 11 at 10:15 a.m.', by_us: 'yes', reason: 'The person who calls you is away that day.', url: 'https://adrunners.ca/call/sample' },
    build: (v) => ({ subject: `Cancelled: the call on ${req(v, 'when')}`, preheader: 'You can pick another time.', heading: v.by_us ? 'We had to cancel our call' : 'Your call is cancelled',
      blocks: [{ p: v.by_us ? `We are sorry: we cannot call you on ${stop(v.when)}` : `We do not call you on ${stop(v.when)}` }, ...(v.reason ? [{ p: `Why: ${v.reason}` }] : []), { p: 'Pick another time whenever it suits you.' }, { button: { label: 'Pick another time', url: req(v, 'url') } }] })
  },
  staff_call_booked: {
    trigger: 'The same moment, to the owner of the lead or the team address. Carries the calendar entry', to: 'staff', category: 'staff',
    sample: { who: 'Sam', when: 'Monday, January 11 at 10:15 a.m.', url: 'https://adrunners.ca/staff/phone' },
    build: (v) => ({ subject: `Call ${req(v, 'who')} on ${req(v, 'when')}`, preheader: 'It is in the calendar file with this email.', heading: 'A call is booked',
      blocks: [{ p: `${req(v, 'who')} picked ${req(v, 'when')} for a call ${v.deliver ? 'about delivering for us' : 'about a slot'}. Call from the shared line at that time.` }, { button: { label: 'Open the call', url: req(v, 'url') } }] })
  },
  staff_call_cancelled: {
    trigger: 'The same moment, to the owner of the lead or the team address. Takes it out of the calendar', to: 'staff', category: 'staff',
    sample: { who: 'Sam', when: 'Monday, January 11 at 10:15 a.m.', url: 'https://adrunners.ca/staff/phone' },
    build: (v) => ({ subject: `Cancelled: the call with ${req(v, 'who')} on ${req(v, 'when')}`, preheader: 'Nothing to do at that time.', heading: 'A call is cancelled',
      blocks: [{ p: `The call with ${req(v, 'who')} on ${req(v, 'when')} does not happen.` }, { button: { label: 'See the calls', url: req(v, 'url') } }] })
  },
  advertiser_chat_reply: {
    trigger: 'Staff answer a live chat after the visitor left the page', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', message: 'Yes, the March run still has two open slots.' },
    build: (v) => ({ subject: 'A reply to your chat with AdRunners', preheader: 'We answered the message you left in the chat.', heading: 'We replied to your chat',
      blocks: [{ p: `${v.name ? `Hi ${v.name.split(' ')[0]}, you` : 'You'} left the chat before we could answer. Here is our reply:` }, { p: req(v, 'message') }, { p: 'Reply to this email, or open the site in the same browser to keep talking in the chat.' }] })
  },
  advertiser_answer: {
    trigger: 'An agent of the team answers a slot request or an enquiry', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', message: 'Your slot is booked and we still need your artwork.\n\nA PNG, JPEG or PDF works.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: v.number ? `About your request ${v.number}` : 'A reply from AdRunners', preheader: v.number ? `A message about your AdRunners request ${v.number}.` : 'We answered the message you sent us.', heading: v.number ? 'About your request' : 'We answered your message',
      blocks: [{ p: `Hi ${first(v)},` }, ...req(v, 'message').split(/\n\s*\n/).map((p) => ({ p: p.trim() })).filter((b) => b.p),
        { button: { label: v.number ? 'See your request' : 'Send a slot request', url: req(v, 'url') } }, { note: 'Reply to this email if you have a question. It reaches our team.' }] })
  },
  advertiser_continue_request: {
    trigger: 'A slot request form was started with an email and left unfinished for 30 minutes (one reminder per address every 14 days)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/request?area=oakville', area: 'Oakville' },
    build: (v) => ({ subject: 'Finish your AdRunners slot request', preheader: 'Your request is saved up to the point you stopped. One tap to carry on.', heading: 'Pick up where you left off',
      blocks: [{ p: `Hi ${first(v)}, you started a slot request${v.area ? ` for ${v.area}` : ''} and did not send it.` }, { p: 'Sending a request is free and books nothing. It takes about two minutes.' },
        { button: { label: 'Finish your request', url: req(v, 'url') } }, { note: 'If this was not you, ignore this email. We send this reminder once and keep your address for 30 days at most.' }] })
  },
  advertiser_account_created: {
    trigger: 'An advertiser account is made ', to: 'account', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/account' },
    build: (v) => ({ subject: 'Your AdRunners account is ready', preheader: 'Sign in to see your requests, runs and artwork.', heading: `Welcome, ${req(v, 'name').split(' ')[0] || 'there'}`,
      blocks: [{ p: 'Your AdRunners account is ready. Sign in to see your requests, your runs and your artwork in one place.' }, { button: { label: 'Open your account', url: req(v, 'url') } }] })
  },
  account_confirm_email: {
    why: 'You get this because someone signed up with this address.',
    trigger: 'An advertiser signs up with an email address (one email per sign-up)', to: 'account', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/auth/confirm?t=sample&k=signup&next=/account/password', minutes: '60' },
    build: (v) => ({ subject: 'Confirm your email for AdRunners', preheader: 'One tap confirms your address and opens your account.', heading: `Almost there, ${req(v, 'name').split(' ')[0] || 'there'}`,
      blocks: [{ p: `Confirm your email address, then choose your password. The link works for ${req(v, 'minutes')} minutes and only once.` }, { button: { label: 'Confirm my email', url: req(v, 'url') } }, { note: 'If you did not sign up, you can ignore this email. No account is opened without this step.' }] })
  },
  account_password_reset: {
    why: 'You get this because someone asked for a new password for this address.',
    trigger: 'A password reset is asked for ', to: 'account', category: 'transactional',
    sample: { url: 'https://adrunners.ca/update-password?t=sample', minutes: '60' },
    build: (v) => ({ subject: 'Reset your AdRunners password', preheader: 'Use this link to choose a new password.', heading: 'Choose a new password',
      blocks: [{ p: `Use the button to choose a new password. The link works for ${req(v, 'minutes')} minutes and only once.` }, { button: { label: 'Choose a new password', url: req(v, 'url') } }, { note: 'If you did not ask for this, you can ignore this email. Your password stays the same.' }] })
  },
  account_sign_in_link: {
    why: 'You get this because someone asked to sign in with this address.',
    trigger: 'A sign-in link is asked for ', to: 'account', category: 'transactional',
    sample: { url: 'https://adrunners.ca/continue?t=sample', minutes: '15' },
    build: (v) => ({ subject: 'Your AdRunners sign-in link', preheader: 'One tap signs you in.', heading: 'Sign in to AdRunners',
      blocks: [{ p: `This link signs you in. It works for ${req(v, 'minutes')} minutes and only once.` }, { button: { label: 'Sign in', url: req(v, 'url') } }, { note: 'If you did not ask for this, you can ignore this email.' }] })
  },
  account_security_notice: {
    trigger: 'A password changes, or somebody signs in from a device the account never used. Two accounts that were joined: to both addresses, and it names both', to: 'account', category: 'transactional',
    sample: { what: 'Your password was changed', when: 'November 13, 2026 at 2:10 PM' },
    build: (v, s) => ({ subject: 'A change to your AdRunners account', preheader: req(v, 'what'), heading: 'Your account was changed',
      blocks: [rows([['What', v.what], ['When', v.when], ['Sign-ins of this account', v.sign_ins]]), { p: `If this was you, there is nothing to do. If it was not, ${v.url ? 'open your account and press Sign out everywhere. Then choose a new password, and ' : ''}write to ${s.supportEmail || CONTACT_US} right away.` },
        ...(v.url ? [{ button: { label: 'Open your account', url: v.url } }] : [])] })
  },
  account_joined: {
    trigger: 'Staff join two accounts of one advertiser (0189). It goes to each address that signs in, never to one that was only typed on a form', to: 'account', category: 'transactional',
    sample: { name: 'Sam Sample', both: 'yes', url: 'https://adrunners.ca/account' },
    build: (v, s) => ({ subject: 'Your AdRunners requests are in one account', preheader: 'Everything is in one place now.', heading: 'We joined your two accounts',
      blocks: [{ p: `Hi ${first(v)}, you had two accounts with us. All your slots, receipts and files are in one account now.` },
        { p: v.both === 'yes' ? 'You can sign in the way you did before, with either one. Both open the same account.' : 'You sign in the same way as before.' },
        { button: { label: 'Open your account', url: req(v, 'url') } }, { note: `Is something in there not yours? Write to ${s.supportEmail || CONTACT_US} and we look at once.` }] })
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
  staff_page_message: {
    trigger: 'Someone sends the form of a sales person\'s page', to: 'staff', category: 'staff',
    sample: { url: 'https://adrunners.ca/staff/leads' },
    build: (v) => ({ subject: 'New message from your page', preheader: 'Reply the same hour.', heading: 'Someone wrote to you',
      blocks: [{ p: 'A visitor sent the form on your page. The lead is yours: the message and the details are in the portal.' }, { button: { label: 'Open the lead', url: req(v, 'url') } }] })
  },
  staff_plan_started: {
    trigger: 'A sales person pays the first month of a page plan', to: 'staff', category: 'staff', why: WHY_PLAN, sample: PLAN_SAMPLE,
    build: (v) => ({ subject: `${req(v, 'plan')} is on. Receipt ${req(v, 'number')}`, preheader: `Paid until ${req(v, 'until')}.`, heading: `Your ${req(v, 'plan')} plan is on`,
      blocks: [{ p: `Hi ${first(v)}, thank you. You can now use your own web address on your page.` }, planReceipt(v), { p: `It renews on ${req(v, 'until')} from the same card. You can stop it at any time.` }, { button: { label: 'Open your plan', url: req(v, 'url') } }] })
  },
  staff_plan_renewed: {
    trigger: 'A page plan renews from the card on file, or an overdue month is paid', to: 'staff', category: 'staff', why: WHY_PLAN, sample: PLAN_SAMPLE,
    build: (v) => ({ subject: `${req(v, 'plan')} renewed. Receipt ${req(v, 'number')}`, preheader: `Paid until ${req(v, 'until')}.`, heading: `Your ${req(v, 'plan')} plan is renewed`,
      blocks: [{ p: `Hi ${first(v)}, here is the receipt for this month.` }, planReceipt(v), { button: { label: 'Open your plan', url: req(v, 'url') } }] })
  },
  staff_plan_payment_failed: {
    trigger: 'The card on file refuses a page plan\'s renewal', to: 'staff', category: 'staff', why: WHY_PLAN, sample: { ...PLAN_SAMPLE, error: 'The card was declined.', grace: 'January 31, 2027' },
    build: (v) => ({ subject: `Your ${req(v, 'plan')} payment did not go through`, preheader: `${req(v, 'plan')} stays on until ${req(v, 'grace')}.`, heading: 'Your payment did not go through',
      blocks: [{ p: `Hi ${first(v)}, we could not take ${req(v, 'amount')} for your ${req(v, 'plan')} plan. ${req(v, 'error')}` }, { p: `Your plan stays on until ${req(v, 'grace')}. Pay with another card before then to keep it.` }, { button: { label: 'Pay with another card', url: req(v, 'url') } }] })
  },
  staff_plan_last_days: {
    trigger: 'The days of grace of an unpaid page plan are almost over', to: 'staff', category: 'staff', why: WHY_PLAN, sample: { ...PLAN_SAMPLE, grace: 'January 31, 2027' },
    build: (v) => ({ subject: `Your ${req(v, 'plan')} plan ends on ${req(v, 'grace')}`, preheader: 'Pay with another card to keep it.', heading: `${req(v, 'plan')} ends on ${req(v, 'grace')}`,
      blocks: [{ p: `Hi ${first(v)}, ${req(v, 'amount')} is still open. Pay with another card by ${req(v, 'grace')} to keep your own web address.` }, { p: 'After that, your page stays up on its free address.' }, { button: { label: 'Pay with another card', url: req(v, 'url') } }] })
  },
  staff_plan_canceling: {
    trigger: 'A sales person stops a page plan, or leaves Sales', to: 'staff', category: 'staff', why: WHY_PLAN, sample: PLAN_SAMPLE,
    build: (v) => ({ subject: `Your ${req(v, 'plan')} plan ends on ${req(v, 'until')}`, preheader: 'Nothing more is charged.', heading: `${req(v, 'plan')} stays on until ${req(v, 'until')}`,
      blocks: [{ p: `Hi ${first(v)}, your ${req(v, 'plan')} plan is set to stop. You paid until ${req(v, 'until')}, and nothing more is charged.` }, { p: 'Changed your mind? You can keep the plan until that day.' }, { button: { label: 'Open your plan', url: req(v, 'url') } }] })
  },
  staff_plan_resumed: {
    trigger: 'A sales person keeps a page plan that was set to stop', to: 'staff', category: 'staff', why: WHY_PLAN, sample: PLAN_SAMPLE,
    build: (v) => ({ subject: `Your ${req(v, 'plan')} plan stays on`, preheader: `It renews on ${req(v, 'until')}.`, heading: `Your ${req(v, 'plan')} plan stays on`,
      blocks: [{ p: `Hi ${first(v)}, your ${req(v, 'plan')} plan renews on ${req(v, 'until')}, as before.` }, { button: { label: 'Open your plan', url: req(v, 'url') } }] })
  },
  staff_plan_granted: {
    trigger: 'An Admin includes a page plan for a sales person', to: 'staff', category: 'staff', why: WHY_PLAN, sample: { name: 'Sam Sample', plan: 'Pro', until: 'June 30, 2027', url: 'https://adrunners.ca/staff/my-page#plan' },
    build: (v) => ({ subject: `${req(v, 'plan')} is included for you`, preheader: 'There is nothing to pay.', heading: `${req(v, 'plan')} is on, at no charge`,
      blocks: [{ p: `Hi ${first(v)}, the ${req(v, 'plan')} plan is included for your page${v.until ? ` until ${v.until}` : ''}. There is nothing to pay.` }, { p: 'You can now use your own web address and show as many areas and runs as you like.' }, { button: { label: 'Open your plan', url: req(v, 'url') } }] })
  },
  staff_plan_ended: {
    trigger: 'A page plan ends', to: 'staff', category: 'staff', why: WHY_PLAN, sample: { name: 'Sam Sample', plan: 'Pro', url: 'https://adrunners.ca/staff/my-page#plan' },
    build: (v) => ({ subject: 'Your page is on the free plan', preheader: 'Your page stays up on its free address.', heading: 'Your page is on the free plan',
      blocks: [{ p: `Hi ${first(v)}, your ${req(v, 'plan')} plan has ended. Your page stays up on its free address.` }, { button: { label: 'See the plans', url: req(v, 'url') } }] })
  },
  advertiser_quote_ready: {
    trigger: 'Staff send the price of a slot request, or its next version when the price or the run changes', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', quote: '$400.00', tax: '$52.00', total: '$452.00', expires: 'November 29, 2026', note: 'Includes printing of 2,500 door hangers.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: v.old_total ? `Your quote for ${req(v, 'number')} changed to ${req(v, 'total')}` : `Your quote for ${req(v, 'number')} is ready`, preheader: `${req(v, 'total')} for your slot on the ${req(v, 'area')} run. Pay online to book it.`, heading: v.old_total ? `${first(v)}, your quote changed` : `${first(v)}, your quote is ready`,
      blocks: [{ p: v.old_total ? `This is the new price for your slot. It takes the place of the quote of ${v.old_total}. Pay it online and your slot is booked on the run right away.` : 'Here is the price for your slot. Pay it online and your slot is booked on the run right away.' },
        rows([['Request', v.number], ['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Price', v.quote], ['HST', v.tax], ['Total', v.total], ['Before', v.old_total], ['Pay by', v.expires]]),
        ...(v.note ? [{ p: req(v, 'note') }] : []),
        { button: { label: 'See the quote and pay', url: req(v, 'url') } },
        { note: 'A run takes one business per industry. Your slot is held for you once it is paid.' }]
    })
  },
  advertiser_quote_reminder: {
    trigger: 'A quote is close to its pay-by date and is not paid (daily job, once per quote)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', total: '$452.00', expires: 'November 29, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your quote ${req(v, 'number')} is ${v.expires ? `open until ${v.expires}` : 'still open'}`, preheader: 'Pay online to keep your place on the run.', heading: 'Your quote is still open',
      blocks: [{ p: `Your slot on the ${req(v, 'area')} run of ${req(v, 'run_date')} is not booked yet. Pay ${req(v, 'total')}${v.expires ? ` by ${v.expires}` : ''} to book it.` },
        { button: { label: 'Pay and book my slot', url: req(v, 'url') } }, { note: 'Want a change first? Reply to this email and we update the quote.' }] })
  },
  advertiser_quote_unfinished: {
    trigger: 'A quote is not paid an hour after they started to pay, or a set number of hours after it was sent (once per quote, by day)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', total: '$452.00', expires: 'November 29, 2026', begun: 'yes', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: v.begun === 'yes' ? `Finish booking your slot ${req(v, 'number')}` : `Your slot ${req(v, 'number')} is not booked yet`, preheader: 'One link, and you are where you left off.', heading: `${first(v)}, one step is left`,
      blocks: [{ p: v.begun === 'yes' ? 'You started to pay for your slot and did not finish. The link below opens where you left off.' : 'Your quote is ready and your slot is not booked yet. Sign and pay on one page, and your place on the run is yours.' },
        rows([['Request', v.number], ['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Total', v.total], ['Pay by', v.expires]]),
        { button: { label: 'Finish and book my slot', url: req(v, 'url') } }, { note: 'Something holding you back? Reply to this email and a person helps you.' }] })
  },
  advertiser_request_needs_info: {
    trigger: 'Staff ask an advertiser for more information on an open request', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', note: 'Which side of Oakville should we cover, north or south of Dundas?', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `One question about your request ${req(v, 'number')}`, preheader: 'Your answer lets us go on.', heading: `${first(v)}, we have a question`,
      blocks: [{ p: `Before we can go on with request ${req(v, 'number')}, we need to know:` }, { p: req(v, 'note') }, { button: { label: 'Answer on your request', url: req(v, 'url') } }, { note: 'You can also reply to this email.' }] })
  },
  advertiser_request_declined: {
    trigger: 'Staff decline a slot request, with the reason', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', reason: 'We do not deliver in that area yet.', url: 'https://adrunners.ca/request' },
    build: (v) => ({ subject: `About your request ${req(v, 'number')}`, preheader: v.was_paid === 'yes' ? 'We cannot take it on this time.' : 'We cannot take it on this time. Nothing was charged.', heading: 'We cannot take this request',
      blocks: [{ p: `Hi ${first(v)}, thank you for asking us. We cannot take request ${req(v, 'number')} this time.` }, ...(v.reason ? [{ p: req(v, 'reason') }] : []), { p: `${nothing(v)} Another area or another run date may work: see what is open.` },
        { button: { label: 'See areas and run dates', url: req(v, 'url') } }] })
  },
  advertiser_quote_withdrawn: {
    trigger: 'Staff withdraw a quote that is not paid', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', reason: 'The run is full in your industry.', url: 'https://adrunners.ca/request' },
    build: (v) => ({ subject: `Your quote ${req(v, 'number')} is withdrawn`, preheader: v.was_paid === 'yes' ? 'There is nothing to pay.' : 'Nothing was charged and there is nothing to pay.', heading: 'We withdrew your quote',
      blocks: [{ p: `Hi ${first(v)}, we withdrew our quote for request ${req(v, 'number')}. The pay link is closed. ${v.was_paid === 'yes' ? 'We hold no payment for it, and there is nothing to pay.' : 'Nothing was charged and there is nothing to pay.'}` }, ...(v.reason ? [{ p: req(v, 'reason') }] : []),
        { p: 'Still want a slot? Pick another run date, or reply to this email.' }, { button: { label: 'See areas and run dates', url: req(v, 'url') } }] })
  },
  advertiser_run_soon: {
    trigger: 'A set number of days before the run of a booked slot (daily job, once per run date)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', doors: '2,500', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your ${v.area ? `${v.area} ` : ''}run is on ${req(v, 'run_date')}`, preheader: 'Be ready for calls and visits.', heading: 'Your run is almost here',
      blocks: [{ p: `Hi ${first(v)}, your ads go out soon.` }, rows([['Slot', v.number], ['Area', v.area], ['Run date', v.run_date], ['Your slot', v.slot_type], ['Doors', v.doors]]),
        { p: 'A good moment to check that your phone is answered and your offer is on your website. We email you when the run goes out, and again when it is done.' }, { button: { label: 'See your slot', url: req(v, 'url') } }, { note: 'Rain or snow can move a run by a day or more. We email you the new date.' }] })
  },
  advertiser_change_proposed: {
    trigger: 'Staff propose another run date for a booked slot, with one reminder before it ends', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', old_run_date: 'January 15, 2027', new_run_date: 'January 20, 2027', note: 'The printer needs two more days.', until: 'January 10, 2027', again: 'yes', url: 'https://adrunners.ca/my-request/sample#offer' },
    build: (v) => ({ subject: `${v.again === 'yes' ? 'We still need your answer: a' : 'A'} new run date for ${req(v, 'number')}?`, preheader: `From ${req(v, 'old_run_date')} to ${req(v, 'new_run_date')}. Accept or keep your date.`, heading: v.again === 'yes' ? 'Can your slot move?' : 'We would like to move your slot',
      blocks: [{ p: `Hi ${first(v)}, we ask to move your slot to another run. Nothing changes until you say yes. Your price stays the same.` }, rows([['Slot', v.number], ['Area', v.area], ['Now', v.old_run_date], ['New run date', v.new_run_date], ['Answer by', v.until]]),
        ...(v.note ? [{ p: req(v, 'note') }] : []), { button: { label: 'Accept or keep my date', url: req(v, 'url') } }, { note: 'No answer means your slot stays on its run.' }] })
  },
  advertiser_problem_received: {
    trigger: 'An advertiser reports a problem on a booked slot (0189)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', what: 'Something was damaged', kind: 'damaged', url: 'https://adrunners.ca/my-request/sample#problem' },
    build: (v) => ({ subject: `We have your report on ${req(v, 'number')}`, preheader: 'A person reads it and writes back to you.', heading: 'We have your report',
      blocks: [{ p: `Hi ${first(v)}, thank you for telling us. A person on our team reads it and writes back to you.` }, rows([['Slot', v.number], ['Area', v.area], ['About', v.what]]),
        ...(isProblemKind(v.kind) && ['safety', 'damaged'].includes(v.kind) ? [{ p: PROBLEMS[v.kind].help.replace(/ (Then write here|Write where).*$/, '') }] : []),
        { button: { label: 'See your report', url: req(v, 'url') } }, { note: 'Something to add? Reply to this email.' }] })
  },
  advertiser_problem_settled: {
    trigger: 'Operations or an Admin settle a problem an advertiser reported, with the answer they wrote (0189)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', what: 'Doors we missed', answer: 'We went back to Maple Street on Tuesday. The 40 doors have your door hanger now.', url: 'https://adrunners.ca/my-request/sample#problem' },
    build: (v) => ({ subject: `Your report on ${req(v, 'number')}: our answer`, preheader: req(v, 'what'), heading: 'Our answer to your report',
      blocks: [{ p: `Hi ${first(v)}, you wrote to us about ${req(v, 'number')}: ${req(v, 'what')}.` }, { p: req(v, 'answer') }, { button: { label: 'See your report', url: req(v, 'url') } }, { note: 'Not solved for you? Reply to this email and a person reads it.' }] })
  },
  advertiser_problem_update: {
    trigger: 'Operations or an Admin write an update for the advertiser on an open problem (0217)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', what: 'Doors we missed', answer: 'We checked the photos of Maple Street. A distributor goes back on Tuesday.', url: 'https://adrunners.ca/my-request/sample#problem' },
    build: (v) => ({ subject: `An update on ${req(v, 'number')}: ${req(v, 'what').toLowerCase()}`, preheader: 'Where it stands now.', heading: 'An update on your slot',
      blocks: [{ p: `Hi ${first(v)}, here is where we are with ${req(v, 'number')}: ${req(v, 'what').toLowerCase()}.` }, { p: req(v, 'answer') }, { button: { label: 'See where it stands', url: req(v, 'url') } }, { note: 'We write again when it is settled. Something to add? Reply to this email.' }] })
  },
  advertiser_step_corrected: {
    trigger: 'Operations or an Admin undo the last step of a booking or give it its real day, and choose to tell the advertiser (0220)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', kind: 'undo', what: 'printed', answer: 'artwork approved', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `A correction on your slot ${req(v, 'number')}`, preheader: 'Nothing to do for you.', heading: 'We put your slot right',
      blocks: [{ p: `Hi ${first(v)}, ${v.kind === 'date' ? `we had the wrong day for your slot. It was ${req(v, 'what')} on ${req(v, 'new_run_date')}.` : `your slot showed as ${req(v, 'what')}, and that was our mistake. It is now at: ${req(v, 'answer')}.`}` }, rows([['Slot', v.number], ['Area', v.area]]),
        { p: 'Your price and your booking stay the same, and there is nothing to do for you.' }, { button: { label: 'See your slot', url: req(v, 'url') } }] })
  },
  advertiser_change_proposal_expired: {
    trigger: 'A new run date that staff proposed passed its day without an answer', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', old_run_date: 'January 15, 2027', new_run_date: 'January 20, 2027', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your slot ${req(v, 'number')} keeps its run date`, preheader: `Your run is still on ${req(v, 'old_run_date')}.`, heading: 'Your slot stays as it is',
      blocks: [{ p: `Hi ${first(v)}, we asked to move your slot to ${req(v, 'new_run_date')} and heard no answer. It stays on the run of ${req(v, 'old_run_date')}.` }, { p: 'Would the other date suit you better after all? Ask for it on your request page.' }, { button: { label: 'See your slot', url: req(v, 'url') } }] })
  },
  advertiser_quote_expired: {
    trigger: 'A quote passes its pay-by date unpaid (daily job)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your quote ${req(v, 'number')} has expired`, preheader: 'Ask for a fresh one in one tap.', heading: 'Your quote has expired',
      blocks: [{ p: `The quote for request ${req(v, 'number')} passed its pay-by date, so the slot was not booked. Your request stays open with us.` },
        { p: 'Open your request and press Ask for a fresh quote. We send one for a run with an open slot. You can also reply to this email.' }, { button: { label: 'Ask for a fresh quote', url: req(v, 'url') } }] })
  },
  advertiser_booking_confirmed: {
    trigger: 'An advertiser pays a quote (the pay page or the payment webhook), or a lower quote is covered by what they already paid', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026', slot_type: 'Door hanger', paid: '$452.00', method: 'e-Transfer', artwork_due: 'December 5, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Paid and booked: ${req(v, 'number')}`, preheader: `Your receipt for ${req(v, 'paid')}. Your slot is on the ${req(v, 'area')} run.`, heading: 'You are booked on the run',
      blocks: [{ p: `Thank you, ${first(v)}. Your payment went through and your slot is booked. This email is your receipt.` },
        rows([['Request', v.number], ['Area', v.area], ['Run date', v.run_date], ['Slot', v.slot_type], ['Paid', v.paid], ['How', v.method], [v.own_prints === 'yes' ? 'Pieces due' : 'Artwork due', v.artwork_due]]),
        { p: v.own_prints === 'yes' ? `Next: send us your printed pieces${v.artwork_due ? ' by the date above' : ' as soon as you can'}. Reply to this email and we tell you where to bring them.` : 'Next: upload your print-ready artwork. We send you a proof to approve before anything is printed.' },
        { button: { label: v.own_prints === 'yes' ? 'Open your request' : 'Upload artwork', url: req(v, 'url') } }] })
  },
  advertiser_payment_failed: {
    trigger: 'A card payment for a quote or a balance does not go through (urgent: also a text)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', total: '$452.00', error: 'Your card was declined.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your payment for ${req(v, 'number')} did not go through`, preheader: 'Nothing was charged. Try again with the same or another card.', heading: 'Your payment did not go through',
      blocks: [{ p: `The card payment of ${v.balance ?? req(v, 'total')} for request ${req(v, 'number')} did not go through, so nothing was charged${v.extra === 'yes' ? '. Your slot stays booked.' : ' and the slot is not booked yet.'}` },
        ...(v.error ? [rows([['What the bank said', v.error]])] : []),
        { button: { label: 'Try the payment again', url: req(v, 'url') } }, { note: 'If the card keeps being declined, reply to this email and we find another way to pay.' }] })
  },
  advertiser_refund_issued: {
    trigger: 'Money is given back on a payment: by card, by hand or on a tip', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', refund: '$100.00', card: '4242', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Refund of ${req(v, 'refund')} for ${req(v, 'number')}`, preheader: v.gift === 'yes' ? 'It is back on your gift card.' : v.card ? 'It reaches your card in 5 to 10 business days.' : 'We sent the money back to you.', heading: v.gift === 'yes' ? 'Your refund is on your gift card' : 'Your refund is on its way',
      blocks: [{ p: v.tip === 'yes' ? `We refunded ${req(v, 'refund')} of your tip on request ${req(v, 'number')}.` : `We refunded ${req(v, 'refund')} for request ${req(v, 'number')}.` }, rows([['Refund', v.refund], ['Card ending', v.card], ['How', v.card ? undefined : v.method]]),
        ...(v.url ? [{ button: { label: 'See your request', url: req(v, 'url') } }] : []),
        { note: v.gift === 'yes' ? 'You paid with a gift card, so the money is back on that card and can be used now.' : v.card ? 'Banks take 5 to 10 business days to show a refund on the card statement.' : 'Not there in 2 business days? Reply to this email.' }] })
  },
  advertiser_booking_cancelled_by_us: {
    trigger: 'Staff cancel a slot request or a booked slot', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: '$452.00' },
    build: (v, s) => ({ subject: `Request ${req(v, 'number')} is cancelled`, preheader: v.paid && v.paid !== 'no' ? 'Your payment is coming back to you.' : nothing(v), heading: 'Your request is cancelled',
      blocks: [{ p: `We cancelled request ${req(v, 'number')}.` },
        { p: v.paid && v.paid !== 'no' ? `${v.paid === 'yes' ? 'Your payment' : req(v, 'paid')} comes back to you the way you paid. We email you when it is sent.` : nothing(v) },
        ...(v.was_paid === 'yes' && v.reason ? [{ p: req(v, 'reason') }] : []),
        { p: `Want another run date? Reply to this email or write to ${s.supportEmail || CONTACT_US}.` }] })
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
    build: (v) => ({ subject: v.artwork_due ? `Artwork due ${v.artwork_due} for ${req(v, 'number')}` : `We still need your artwork for ${req(v, 'number')}`, preheader: 'Upload your file so your slot goes out on the run.', heading: 'We need your artwork',
      blocks: [{ p: `Your slot on the ${req(v, 'area')} run${v.run_date ? ` of ${v.run_date}` : ''} is booked, and we do not have your artwork yet. Upload it ${v.artwork_due ? `by ${v.artwork_due}` : v.run_date ? 'today' : 'soon'} so we can send you a proof in time.` },
        { button: { label: 'Upload artwork', url: req(v, 'url') } }, { note: 'Need design help? Reply to this email and tell us about your offer.' }] })
  },
  advertiser_run_started: {
    trigger: 'Operations mark the run as out for delivery', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', run_date: 'December 15, 2026' },
    build: (v) => ({ subject: `Your ads are going out in ${req(v, 'area')}`, preheader: 'Our runners are delivering your slot now.', heading: 'Your run is out',
      blocks: [{ p: `Our runners are out in ${req(v, 'area')} delivering request ${req(v, 'number')}. Get ready for calls and visits.` }, { note: 'Tip: tell your team about your offer so every caller hears the same deal.' }] })
  },
  advertiser_run_done: {
    trigger: 'Staff mark a slot as delivered (with links to the delivery proof, the review page /review/<token>, and the tip form when tips are on)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', review_url: 'https://example.test/review', proof_url: 'https://adrunners.ca/my-request/sample#delivery', tip_url: 'https://adrunners.ca/my-request/sample#tip', url: 'https://adrunners.ca/request' },
    build: (v) => ({ subject: `Delivered: ${req(v, 'number')}`, preheader: 'Your ads reached the doors. Book your next run.', heading: 'Your ads are delivered',
      blocks: [{ p: `Request ${req(v, 'number')} is delivered in ${req(v, 'area')}. Thank you for running with us.` },
        ...(v.proof_url ? [{ p: 'See the doors, the neighbourhoods, the dates and the photos from your run.' } as Block, { button: { label: 'See your delivery proof', url: req(v, 'proof_url') } } as Block] : []),
        ...(v.review_url ? [{ p: 'How did it go? One tap tells us, and helps other local businesses find us.' } as Block, (v.proof_url ? { link: { label: 'Rate your delivery', url: req(v, 'review_url') } } : { button: { label: 'Rate your delivery', url: req(v, 'review_url') } }) as Block] : []),
        ...(v.tip_url ? [{ link: { label: 'Leave a tip for the people who did the work', url: req(v, 'tip_url') } } as Block] : []),
        v.proof_url || v.review_url ? { link: { label: 'Book your next run', url: req(v, 'url') } } : { button: { label: 'Book your next run', url: req(v, 'url') } }] })
  },
  advertiser_payment_review: {
    trigger: 'A card payment comes in on a payment link that had closed: the money is safe and Finance decides', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: '$452.00', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `We have your payment for ${req(v, 'number')}`, preheader: `${req(v, 'paid')} came in after the payment link closed. A person is on it.`, heading: 'We have your payment, and we are checking it',
      blocks: [{ p: `Your ${req(v, 'paid')} for request ${req(v, 'number')} came in after the payment link had closed, so ${v.extra === 'yes' ? 'it is not counted yet' : 'the slot is not booked yet'}.` },
        { p: 'Your money is safe. A person on our team uses it for your slot or sends it back, and writes to you either way. Please do not pay again.' },
        { button: { label: 'Open your request', url: req(v, 'url') } }] })
  },
  advertiser_etransfer_not_found: {
    trigger: 'Finance did not find an e-Transfer, or it did not work, with the reason and what is still owed (urgent: also a text)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: '$452.00', balance: '$452.00', reason: 'The answer to the security question was wrong.', url: 'https://adrunners.ca/my-request/sample#pay' },
    build: (v) => ({ subject: v.reason ? `Your e-Transfer for ${req(v, 'number')} did not work` : `We did not find your e-Transfer for ${req(v, 'number')}`, preheader: v.reason ? 'Here is what went wrong, and how to send it again.' : 'Check it with your bank, then tell us again.', heading: v.reason ? 'Your e-Transfer did not work' : 'We did not find your e-Transfer',
      blocks: [{ p: v.reason ? `Hi ${first(v)}, ${v.paid ? `the e-Transfer of ${v.paid} for request ${req(v, 'number')}` : `your e-Transfer for request ${req(v, 'number')}`} did not reach us.` : `You told us you sent ${req(v, 'paid')} by e-Transfer for request ${req(v, 'number')}. We looked at the bank and it is not there.` },
        ...(v.reason ? [{ p: req(v, 'reason') }] : []), rows([['Request', v.number], ['Still to pay', v.balance]]),
        { p: v.reason ? 'Send it again to the address on your page, with your request number in the message, or pay another way there. Your bank shows if the first one came back to you.' : 'Check in your bank app that it was sent to the address on the payment page, and that it was not returned to you. Then tell us again, or reply to this email with the date and the bank\'s reference.' },
        { button: { label: 'Open your payment page', url: req(v, 'url') } }] })
  },
  advertiser_payment_corrected: {
    trigger: 'Finance puts a payment right that was recorded by hand or from a bank email: taken back, another amount, or moved to another slot', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', kind: 'amount', paid: '$452.00', new_paid: '$400.00', balance: '$52.00', due: 'January 8, 2027', can_pay: 'yes', url: 'https://adrunners.ca/my-request/sample#pay' },
    build: (v) => {
      const what = v.tip === 'yes' ? 'tip' : 'payment'; const n = req(v, 'number'); const paid = req(v, 'paid');
      return { subject: v.kind === 'amount' ? `The payment on ${n} is corrected` : v.to_number ? `Your payment is now on ${v.to_number}` : `The ${what} on ${n} is taken off`,
        preheader: v.balance ? `${v.balance} is left to pay on ${n}.` : `Nothing is left to pay on ${n}.`, heading: v.to_number ? 'We moved your payment' : `We corrected a ${what}`,
        blocks: [{ p: `Hi ${first(v)}, ${v.kind === 'amount' ? `we had recorded ${paid} on ${n}. The right amount is ${req(v, 'new_paid')}.` : v.to_number ? `we moved your payment of ${paid} from ${n} to ${v.to_number}, where it belongs.` : `we had recorded a ${what} of ${paid} on ${n}. That was not right, so we took it off.`} We took no money from you to do this.` },
          rows([['Request', n], ['Left to pay', v.balance ?? 'Nothing'], ['Pay by', v.balance && v.can_pay === 'yes' ? v.due : undefined], ...(v.to_number ? [[`Left to pay on ${v.to_number}`, v.to_balance ?? 'Nothing'] as [string, string]] : [])]),
          ...(v.to_booked === 'yes' ? [{ p: `${v.to_number} is paid and booked.` }] : []),
          { p: v.closed === 'yes' ? `${n} is cancelled, so there is nothing to pay on it.` : !v.balance ? (v.booked === 'yes' ? 'Your slot is paid and booked. There is nothing more to do.' : 'There is nothing more to do.') : v.can_pay !== 'yes' ? 'You do not have to pay yet. We write to you about the next step.' : v.quoted === 'yes' ? 'Your slot is booked as soon as this is paid.' : 'Pay what is left to keep your place on the run.' },
          { p: 'Does this look wrong to you? Reply to this email and we look at it together.' },
          { button: { label: v.can_pay === 'yes' ? 'Pay what is left' : 'Open your request', url: req(v, 'url') } }] };
    }
  },
  advertiser_tip_received: {
    trigger: 'An advertiser leaves a tip after delivery: a thank-you that is also the receipt', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: '$60.00', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Thank you for your ${req(v, 'paid')} tip`, preheader: 'All of it goes to the people who worked on your run.', heading: `Thank you, ${first(v)}`,
      blocks: [{ p: 'Your tip made someone\'s day. All of it goes to the people who worked on your run.' }, rows([['Tip', v.paid], ['Request', v.number]]),
        { button: { label: 'See your request', url: req(v, 'url') } }, { note: 'This email is your receipt. A tip is a gift, so no HST is added.' }] })
  },
  advertiser_landing_live: {
    trigger: 'Staff check a campaign page and it goes live (once)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', url: 'https://adrunners.ca/c/sample', manage_url: 'https://adrunners.ca/my-request/sample#results' },
    build: (v) => ({ subject: 'Your campaign page is live', preheader: 'Open it, check it on your phone and share the link.', heading: 'Your campaign page is live',
      blocks: [{ p: `Hi ${first(v)}, your campaign page for request ${req(v, 'number')} is open to everyone who has the link.` }, { button: { label: 'Open your page', url: req(v, 'url') } },
        { p: `Changes you make from now on show at once. Edit the page and see your scans here: ${req(v, 'manage_url')}` }] })
  },
  advertiser_landing_changes: {
    trigger: 'Staff send a campaign page back with a note', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', note: 'The end date of the offer is missing.', url: 'https://adrunners.ca/my-request/sample#results' },
    build: (v) => ({ subject: 'One change before your campaign page goes live', preheader: 'We checked your page and have a note for you.', heading: 'One change before your page goes live',
      blocks: [{ p: `Hi ${first(v)}, we checked the campaign page of request ${req(v, 'number')}. Please change this and send it again:` }, { p: req(v, 'note') }, { button: { label: 'Edit your page', url: req(v, 'url') } }] })
  },
  advertiser_landing_enquiry: {
    trigger: 'Someone sends the form on an advertiser\'s campaign page (/c/<name>)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', enquirer: 'Jo Example', enquirer_email: 'jo@example.test', enquirer_phone: '905 555 0142', note: 'Can you come on Saturday?', url: 'https://adrunners.ca/my-request/sample#results' },
    build: (v) => ({ subject: `New enquiry from ${req(v, 'enquirer')}`, preheader: 'Someone wrote to you through your campaign page.', heading: 'You have a new enquiry',
      blocks: [{ p: 'Someone wrote to you through your campaign page. Answer them directly: they are waiting for you, not for us.' }, rows([['Name', v.enquirer], ['Email', v.enquirer_email], ['Phone', v.enquirer_phone]]),
        ...(v.note ? [{ p: req(v, 'note') } as Block] : []), { button: { label: 'See all your enquiries', url: req(v, 'url') } }] })
  },
  advertiser_results_first: {
    trigger: 'A set number of days after delivery (Settings, 7 at the start), once, when the QR code or campaign page was in use', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', scans: '42', visitors: '35', enquiries: '4', calls: '6', per_scan: '$9.83', days: '7', url: 'https://adrunners.ca/my-request/sample#results' },
    build: (v) => ({ subject: `Your first results from ${v.area ?? 'your run'}`, preheader: `${req(v, 'scans')} scans in the first ${req(v, 'days')} days.`, heading: `Your first ${req(v, 'days')} days`,
      blocks: [{ p: `Hi ${first(v)}, here is what your door hangers did so far.` }, rows([['Scans', v.scans], ['Visitors', v.visitors], ['Enquiries', v.enquiries], ['Taps on call', v.calls], ['Cost per scan', v.per_scan]]),
        { p: v.scans === '0' ? 'No scans yet. People also call or walk in, so ask new customers how they found you.' : 'Some people call or walk in without scanning, so ask new customers how they found you.' },
        { button: { label: 'See your results', url: req(v, 'url') } }] })
  },
  advertiser_results_second: {
    trigger: 'A set number of days after delivery (Settings, 21 at the start), once, when the QR code or campaign page was in use', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', scans: '61', visitors: '50', enquiries: '7', calls: '9', per_scan: '$6.77', days: '21', url: 'https://adrunners.ca/my-request/sample#results' },
    build: (v) => ({ subject: `Was it worth it? Your results after ${req(v, 'days')} days`, preheader: 'Add the jobs you won and see what each dollar brought back.', heading: `Your results after ${req(v, 'days')} days`,
      blocks: [{ p: `Hi ${first(v)}, most of the calls from a run have come in by now.` }, rows([['Scans', v.scans], ['Visitors', v.visitors], ['Enquiries', v.enquiries], ['Taps on call', v.calls], ['Cost per scan', v.per_scan]]),
        { p: 'Add how many jobs you won and we work out what each dollar brought back. You can book the next run from the same page with your details filled in.' },
        { button: { label: 'Work out your return', url: req(v, 'url') } }] })
  },
  advertiser_waitlist_open: {
    trigger: 'A place opens on a run and this business is next on the waitlist (one email per place held)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', area: 'Oakville', run_date: 'December 15, 2026', industry: 'Plumbing', expires: 'December 1 at 4:00 p.m.', url: 'https://adrunners.ca/waitlist/sample' },
    build: (v) => ({ subject: `A place opened in ${req(v, 'area')}`, preheader: `We hold it for you until ${req(v, 'expires')}.`, heading: 'A place opened for you',
      blocks: [{ p: `Hi ${first(v)}, you asked us to tell you when a place opens. One is available now and we hold it for you.` }, rows([['Area', v.area], ['Run date', v.run_date], ['Industry', v.industry], ['Held until', v.expires]]),
        { button: { label: 'Take this place', url: req(v, 'url') } }, { note: 'After that time it goes to the next business in line. If you do not need it any more, the same page lets you give it back.' }] })
  },
  advertiser_payment_received: {
    trigger: 'Finance records part of a payment made another way (e-Transfer, cheque, cash), or a payment on a booked slot whose price changed', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: '$200.00', balance: '$252.00', method: 'e-Transfer', expires: 'November 29, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `We received ${req(v, 'paid')} for ${req(v, 'number')}`, preheader: !v.balance ? 'Nothing is left to pay.' : `${v.balance} is left to pay${v.extra === 'yes' ? '.' : ' to book your slot.'}`, heading: 'Thank you, your payment is in',
      blocks: [{ p: `We recorded your payment for request ${req(v, 'number')}. This email is your receipt for it.` },
        rows([['Received', v.paid], ['How', v.method], ['Left to pay', v.balance ?? 'Nothing'], ['Pay by', v.extra === 'yes' || !v.balance ? undefined : v.expires]]),
        { p: !v.balance ? 'Your slot is paid. There is nothing more to do.' : v.extra === 'yes' ? 'Pay the rest online by card, or send it the same way as before.' : 'Your slot is booked as soon as the rest is paid. Pay it online by card, or send it the same way as before.' },
        { button: { label: v.balance ? 'Pay the rest' : 'Open your request', url: req(v, 'url') } }] })
  },
  advertiser_balance_overdue: {
    trigger: 'A quote with part paid, or a booked slot with a balance after a change, passes its pay-by date (daily job, once a week; urgent: also a text)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', paid: '$200.00', balance: '$252.00', area: 'Oakville', run_date: 'December 15, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `${req(v, 'balance')} is still owed on ${req(v, 'number')}`, preheader: v.extra === 'yes' ? 'Pay it online in a minute.' : 'Pay it to keep your slot on the run.', heading: v.paid && v.paid !== '$0.00' ? 'Your slot needs the rest of its payment' : 'Your slot needs its payment',
      blocks: [{ p: `${v.paid && v.paid !== '$0.00' ? `Thank you for the ${v.paid} already paid. The rest, ${req(v, 'balance')}, is past its pay-by date.` : `The payment for your slot ${req(v, 'number')}, ${req(v, 'balance')}, is past its pay-by date.`} ${v.extra === 'yes' ? 'Your slot is booked. Please pay what is left.' : `Pay it now to keep your place on the ${req(v, 'area')} run of ${req(v, 'run_date')}.`}` },
        { button: { label: 'Pay it now', url: req(v, 'url') } }, { note: 'Already sent it another way? Reply with the date and we match it to your request.' }] })
  },
  advertiser_price_changed: {
    trigger: 'Staff change the price of a booked slot: once for each change, with what is left to pay or what comes back (REQ-112)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', what: '2,000 more doors', old_total: '$452.00', total: '$508.50', balance: '$56.50', due: 'January 1, 2027', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your price for ${req(v, 'number')} changed${v.balance ? `: ${v.balance} left to pay` : v.credit ? `: ${v.credit} comes back to you` : ''}`, preheader: `${req(v, 'what')}. The new total is ${req(v, 'total')}.`, heading: 'Your price changed',
      blocks: [{ p: `Hi ${first(v)}, we changed the price of your slot ${req(v, 'number')}. Your slot stays booked.` },
        rows([['What changed', v.what], ['Before', v.old_total], ['New total, with HST', v.total], ['Left to pay', v.balance], ['Pay by', v.balance ? v.due : undefined], ['Comes back to you', v.credit]]),
        { p: v.balance ? 'Pay what is left online by card, or by e-Transfer with your slot number as the message.' : v.credit ? 'A person checks the refund first. We email you when it is sent, the way you paid.' : 'There is nothing to pay.' },
        { button: { label: v.balance ? `Pay ${v.balance}` : 'Open your request', url: req(v, 'url') } }, { note: 'Something not right? Reply to this email before you pay.' }] })
  },
  advertiser_terms_signed: {
    trigger: 'The signed copy of the advertising terms is filed (after the advertiser signs and pays)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', url: 'https://adrunners.ca/account' },
    build: (v) => ({ subject: `Your signed advertising terms for ${req(v, 'number')}`, preheader: 'A copy is kept in your account.', heading: 'Your signed terms are filed',
      blocks: [{ p: `You signed the AdRunners advertising terms for request ${req(v, 'number')}. The signed copy, with its certificate, is in your account under Documents.` },
        { button: { label: 'Open my documents', url: req(v, 'url') } }, { note: 'Keep this email for your records. Every signed copy carries a fingerprint we can check on request.' }] })
  },
  advertiser_change_request_received: {
    trigger: 'An advertiser asks to move a slot, add an extra run, cancel, or change something', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', what: 'Move to another run date', new_run_date: 'January 15, 2027', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `We got your request about ${req(v, 'number')}`, preheader: 'A person on our team answers within 1 business day.', heading: 'Your request is with our team',
      blocks: [rows([['Slot', v.number], ['You asked', v.what], ['Run date asked for', v.new_run_date], ['Refund by our terms', v.refund]]),
        { p: 'Nothing changes until we confirm it. We answer within 1 business day, by email and on your request page.' },
        { button: { label: 'Open your request', url: req(v, 'url') } }] })
  },
  advertiser_change_request_approved: {
    trigger: 'Staff approve a change (a new run date or another change)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', what: 'Move to another run date', new_run_date: 'January 15, 2027', answer: 'Your artwork due date moves with it.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Done: your change to ${req(v, 'number')}`, preheader: v.new_run_date ? `Your slot is now on the ${req(v, 'new_run_date')} run.` : 'We made the change you asked for.', heading: 'Your change is confirmed',
      blocks: [rows([['Slot', v.number], ['Change', v.what], ['New run date', v.new_run_date], ['New total, with HST', v.new_total]]), ...(v.answer ? [{ p: req(v, 'answer') }] : []),
        { button: { label: 'See your request', url: req(v, 'url') } }] })
  },
  advertiser_change_run_moved: {
    trigger: 'Staff move a run to another date, or skip it and move its slots to another run', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', area: 'Oakville', old_run_date: 'January 15, 2027', new_run_date: 'January 20, 2027', answer: 'A storm is forecast that week.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `New run date for ${req(v, 'number')}: ${req(v, 'new_run_date')}`, preheader: `Your slot is now on the ${req(v, 'new_run_date')} run.`, heading: 'Your run has a new date',
      blocks: [{ p: `Hi ${first(v)}, we moved the ${v.area ? `${v.area} ` : ''}run your slot is on. Your slot, your industry and your price stay the same.` },
        rows([['Slot', v.number], ['Area', v.area], ['It was', v.old_run_date], ['New run date', v.new_run_date]]), ...(v.answer ? [{ p: req(v, 'answer') }] : []),
        { p: 'The new date does not work for you? Ask for another run on your request page.' }, { button: { label: 'See your request', url: req(v, 'url') } }] })
  },
  advertiser_change_request_declined: {
    trigger: 'Staff cannot make a change an advertiser asked for (with the reason)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', what: 'Move to another run date', answer: 'That run is full in your industry. The next open date is February 15.', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `About your change to ${req(v, 'number')}`, preheader: 'Here is what we can do instead.', heading: 'We could not make that change',
      blocks: [rows([['Slot', v.number], ['You asked', v.what]]), { p: req(v, 'answer') }, { p: 'Your slot stays as it was. Reply to this email and we find what works.' },
        { button: { label: 'Open your request', url: req(v, 'url') } }] })
  },
  advertiser_extension_approved: {
    trigger: 'Staff approve an extra run: a new slot in the campaign with its own quote', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10002', original: 'AR-10001', area: 'Oakville', run_date: 'February 15, 2027', quote: '$380.00', tax: '$49.40', total: '$429.40', expires: 'November 29, 2026', url: 'https://adrunners.ca/my-request/sample' },
    build: (v) => ({ subject: `Your extra run is ready to book: ${req(v, 'number')}`, preheader: `${req(v, 'total')} for the ${req(v, 'area')} run of ${req(v, 'run_date')}.`, heading: 'Your extra run is ready',
      blocks: [{ p: `Good news: the ${req(v, 'area')} run of ${req(v, 'run_date')} has room for you. We set it up as request ${req(v, 'number')}, with the same artwork as ${req(v, 'original')}.` },
        rows([['Price', v.quote], ['HST', v.tax], ['Total', v.total], ['Pay by', v.expires]]), ...(v.answer ? [{ p: req(v, 'answer') }] : []),
        { button: { label: 'Pay and book the extra run', url: req(v, 'url') } }] })
  },
  advertiser_cancellation_confirmed: {
    trigger: 'A slot is cancelled at the advertiser\'s request (at once when nothing was paid, or when staff approve it)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'AR-10001', refund: '$226.00', url: 'https://adrunners.ca/request' },
    build: (v) => ({ subject: `Request ${req(v, 'number')} is cancelled`, preheader: v.refund && v.refund !== '$0.00' ? `${req(v, 'refund')} is coming back to you.` : v.paid ? 'Here is how our cancellation terms apply.' : nothing(v), heading: 'Your cancellation is done',
      blocks: [{ p: `Request ${req(v, 'number')} is cancelled as you asked.` },
        { p: v.refund && v.refund !== '$0.00' ? `By our cancellation terms, ${req(v, 'refund')} is refunded to you. You get a separate email when it is sent.` : v.paid ? 'By our cancellation terms, no refund is due this late before the run.' : v.was_paid === 'yes' ? nothing(v) : 'Nothing was charged, so there is nothing to refund.' },
        ...(v.answer ? [{ p: req(v, 'answer') }] : []),
        { button: { label: 'Plan a new run', url: req(v, 'url') } }] })
  },
  advertiser_game_code: {
    why: WHY_CODE,
    trigger: 'A visitor wins a code in the discount game on the site', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', code: 'WIN-4F2A9C', prize: '10% off your first run', ends: 'November 29, 2026', url: 'https://adrunners.ca/request?promo=WIN-4F2A9C' },
    build: (v) => ({ subject: `Your AdRunners code: ${req(v, 'prize')}`, preheader: `Use ${req(v, 'code')} by ${req(v, 'ends')}.`, heading: 'You won. Here is your code',
      blocks: [rows([['Your code', v.code], ['It gives', v.prize], ['Use it by', v.ends]]),
        { p: 'Add the code to your slot request, or on your quote before you pay. It works once, on your first run with us.' },
        { button: { label: 'Use my code', url: req(v, 'url') } }] })
  },
  advertiser_game_code_reminder: {
    why: WHY_CODE,
    trigger: 'A code won in the game ends in 3 days and is not used (daily job, once, when the player asked for reminders)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', code: 'WIN-4F2A9C', prize: '10% off your first run', ends: 'November 29, 2026', url: 'https://adrunners.ca/request?promo=WIN-4F2A9C' },
    build: (v) => ({ subject: `3 days left on your code ${req(v, 'code')}`, preheader: `${req(v, 'prize')} until ${req(v, 'ends')}.`, heading: 'Your code ends soon',
      blocks: [{ p: `Your code ${req(v, 'code')} gives ${req(v, 'prize')} and ends on ${req(v, 'ends')}. Send a slot request with it and we hold the discount on your quote.` },
        { button: { label: 'Send a slot request', url: req(v, 'url') } }] })
  },
  advertiser_promo_last_day: {
    why: WHY_CODE,
    trigger: 'A code won in the game ends within a day and is not used (daily job, once)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', code: 'WIN-4F2A9C', prize: '10% off your first run', ends: 'November 29, 2026', url: 'https://adrunners.ca/request?promo=WIN-4F2A9C' },
    build: (v) => ({ subject: `Last day for your code ${req(v, 'code')}`, preheader: `${req(v, 'prize')} ends ${req(v, 'ends')}.`, heading: 'Last day for your code',
      blocks: [{ p: `Your code ${req(v, 'code')} for ${req(v, 'prize')} ends on ${req(v, 'ends')}. Add it to a slot request today to keep it.` },
        { button: { label: 'Use my code today', url: req(v, 'url') } }] })
  },
  advertiser_holiday_greeting: {
    why: WHY_OFFERS,
    trigger: 'The day of a holiday, once each, to advertisers who agreed to tips and offers', to: 'advertiser', category: 'marketing',
    sample: { hello: 'Hi Sam,', greeting: 'Happy Thanksgiving', message: 'We are thankful for you. We wish you a full table and a good long weekend.', code: 'THANKSGIVINGGIFT27', saves: '5% off, up to $50', until: 'Mon, Oct 25, 2027', url: 'https://adrunners.ca/request?promo=THANKSGIVINGGIFT27' },
    build: (v) => ({ subject: req(v, 'greeting'), preheader: v.code ? `A small gift from AdRunners: ${req(v, 'saves')} your next slot.` : req(v, 'message'), heading: req(v, 'greeting'),
      blocks: [{ p: req(v, 'hello') }, { p: req(v, 'message') },
        ...(v.code ? [{ p: 'Here is a small gift for your next slot:' }, rows([['Your code', v.code], ['You save', v.saves], ['Use it by', v.until]])] : []),
        // a day of remembrance has the words only: no link to buy
        ...(v.url ? [{ button: { label: v.code ? 'Use my code' : 'Book a slot', url: v.url } }] : []),
        ...(v.code ? [{ note: 'The code works once, on the slot price before HST. It is not added to another saving: the larger one counts.' }] : [])] })
  },
  partner_holiday_greeting: {
    why: 'You get this because you work with AdRunners. One click below stops these greetings.',
    trigger: 'The day of a holiday, once each, to distributors, referral partners and suppliers who work with us now', to: 'partner', category: 'marketing',
    sample: { hello: 'Hi Sam,', greeting: 'Happy Thanksgiving', message: 'We are thankful for you. We wish you a full table and a good long weekend.' },
    // the words of the day only: no code and nothing to buy
    build: (v) => ({ subject: req(v, 'greeting'), preheader: req(v, 'message'), heading: req(v, 'greeting'), blocks: [{ p: req(v, 'hello') }, { p: req(v, 'message') }, { p: 'Thank you for working with us.' }] })
  },
  advertiser_run_news_confirm: {
    why: 'You get this once, because this address was typed on our page about new run dates.',
    trigger: 'Somebody asks on the site or in the app to hear about new run dates; nothing else goes out before they press the button behind it', to: 'advertiser', category: 'transactional',
    sample: { areas: 'Oakville, Milton and new areas', url: 'https://adrunners.ca/run-news/sample' },
    build: (v) => ({ subject: 'Confirm: new run dates by email', preheader: 'One tap, and we tell you about new dates.', heading: 'Is this right?',
      blocks: [{ p: `You asked us to email you when something new opens: ${req(v, 'areas')}.` }, { button: { label: 'Check and confirm', url: req(v, 'url') } },
        { note: 'Did not ask for this? Do nothing. We send no more emails about it.' }] })
  },
  advertiser_run_news: {
    why: 'You get this because you asked us to email you about new run dates and confirmed it.',
    trigger: 'New run dates or new areas open that a person asked for and confirmed: one email for all of them, at most one a day, each run once', to: 'advertiser', category: 'marketing',
    sample: { title: 'New run dates in Oakville and Milton', runs: 'Oakville: January 25, 2027, 20 places open\nMilton: January 27, 2027, 19 places open', areas: 'Burlington', url: 'https://adrunners.ca/request?area=oakville', manage: 'https://adrunners.ca/run-news/sample' },
    build: (v) => ({ subject: req(v, 'title'), preheader: 'One business per industry on each run. First in line gets the place.', heading: req(v, 'title'),
      blocks: [{ p: v.runs ? 'New dates are open. Each run takes one business per industry.' : 'We deliver in more places now.' },
        ...(v.runs ? v.runs.split('\n').map((p) => ({ p })) : []), ...(v.areas ? [{ p: `New on our map: ${v.areas}.` }] : []),
        { button: { label: v.runs ? 'Request a slot' : 'See open dates', url: req(v, 'url') } }, { note: `Other areas, or none of these emails any more: ${req(v, 'manage')}` }] })
  },
  advertiser_promo_event: {
    why: WHY_OFFERS,
    trigger: 'The day of a sale or an event that Sales or an Admin planned and an Admin approved, once each, to advertisers who agreed to tips and offers', to: 'advertiser', category: 'marketing',
    sample: { hello: 'Hi Sam,', subject: 'Spring runs are open', message: 'Spring is the busy season at the door. Book your area while your industry is open.', code: 'SPRINGSALE270401', saves: '10% off, up to $100', until: 'Thu, Apr 15, 2027', url: 'https://adrunners.ca/request?promo=SPRINGSALE270401' },
    build: (v) => ({ subject: req(v, 'subject'), preheader: v.code ? `${req(v, 'saves')} your next slot.` : req(v, 'message').slice(0, 120), heading: req(v, 'subject'),
      blocks: [{ p: req(v, 'hello') }, ...req(v, 'message').split(/\n+/).map((p) => ({ p })),
        ...(v.code ? [rows([['Your code', v.code], ['You save', v.saves], ['Use it by', v.until]])] : []), { button: { label: v.code ? 'Use my code' : 'Book a slot', url: req(v, 'url') } },
        ...(v.code ? [{ note: 'The code works once, on the slot price before HST. It is not added to another saving: the larger one counts.' }] : [])] })
  },
  account_deleted: {
    why: 'You get this once, because this address had an AdRunners account.',
    trigger: 'An advertiser deletes their own account', to: 'account', category: 'transactional',
    sample: { name: 'Sam Sample' },
    build: (v, s) => ({ subject: 'Your AdRunners account is deleted', preheader: 'Your contact details and saved card are erased.', heading: `Goodbye for now, ${first(v)}`,
      blocks: [{ p: 'Your AdRunners account is deleted. We erased your name, email address, phone number and any saved card, and cancelled your open requests.' },
        { p: 'We keep the record of past payments without your name on it, because tax law asks us to. You will get no more emails from us after this one.' },
        { note: `Did not ask for this? Write to ${s.supportEmail || CONTACT_US} right away.` }] })
  },
  staff_quote_paid: {
    trigger: 'An advertiser pays a quote or what was left on a booked slot', to: 'staff', category: 'staff',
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
  staff_problem_reported: {
    trigger: 'An advertiser reports a problem on a booked slot (0189)', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', area: 'Oakville', run_date: 'January 15, 2027', what: 'Doors we missed', url: 'https://adrunners.ca/staff/incidents' },
    build: (v) => ({ subject: `Problem reported on ${req(v, 'number')}: ${req(v, 'what')}`, preheader: 'The advertiser waits for a person.', heading: 'An advertiser reported a problem',
      blocks: [rows([['Booking', v.number], ['Area', v.area], ['Run', v.run_date], ['About', v.what]]), { p: 'Read what they wrote, find out what happened, then settle it with an answer. They read your answer by email.' }, { button: { label: 'Open incidents', url: req(v, 'url') } }] })
  },
  staff_proof_answered: {
    trigger: 'An advertiser approves a proof or asks for a change', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', approved: 'no', note: 'Make the phone number bigger.', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: v.approved === 'yes' ? `Proof approved: ${req(v, 'number')}` : `Proof changes asked: ${req(v, 'number')}`, preheader: v.approved === 'yes' ? 'Ready to print.' : 'Send a new proof.',
      heading: v.approved === 'yes' ? 'The proof is approved' : 'The advertiser asked for changes',
      blocks: [...(v.note ? [rows([['What to change', v.note]])] : []), { button: { label: 'Open the booking', url: req(v, 'url') } }] })
  },
  staff_change_request_received: {
    trigger: 'An advertiser asks to move a slot, add an extra run or change something', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', what: 'Move to another run date', new_run_date: 'January 15, 2027', note: 'Our sale moved a month.', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: `${req(v, 'what')}: ${req(v, 'number')}`, preheader: 'Answer within 1 business day.', heading: 'An advertiser asked for a change',
      blocks: [rows([['Slot', v.number], ['Asked', v.what], ['Run date asked for', v.new_run_date], ['Note', v.note]]), { button: { label: 'Answer it', url: req(v, 'url') } }] })
  },
  staff_cancellation_received: {
    trigger: 'An advertiser asks to cancel a paid slot', to: 'staff', category: 'staff',
    sample: { number: 'AR-10001', refund: '$226.00', note: 'Plans changed.', url: 'https://adrunners.ca/staff/bookings/sample' },
    build: (v) => ({ subject: `Cancellation asked: ${req(v, 'number')}`, preheader: `Refund by tier: ${req(v, 'refund')}.`, heading: 'An advertiser asked to cancel',
      blocks: [rows([['Slot', v.number], ['Refund by our terms', v.refund], ['Note', v.note]]), { p: 'Call first: a move to another run often saves the booking. Approve to cancel; Finance then sends the refund.' },
        { button: { label: 'Answer it', url: req(v, 'url') } }] })
  },
  staff_digest_morning: {
    trigger: 'Every morning at 7:40 for each staff member with something waiting for their role (setting digests_on)', to: 'staff', category: 'staff',
    sample: { name: 'Sol Sales', role: 'Sales', lines: 'Requests with no quote yet|3\nQuotes waiting for payment|5', url: 'https://adrunners.ca/staff' },
    build: (v) => ({ subject: ((n) => `Your AdRunners morning: ${n} ${n === 1 ? 'thing' : 'things'} waiting`)(req(v, 'lines').split('\n').filter(Boolean).length), preheader: 'What waits for you today, in one place.', heading: `Good morning, ${first(v)}`,
      blocks: [{ p: `Here is what waits for ${req(v, 'role')} today.` }, { rows: req(v, 'lines').split('\n').filter(Boolean).map((l) => l.split('|') as [string, string]) },
        { button: { label: 'Open the staff portal', url: req(v, 'url') } }] })
  },
  staff_digest_weekly: {
    trigger: 'Monday at 7:30 for each staff member: last week for their role (setting digests_on)', to: 'staff', category: 'staff',
    sample: { name: 'Sol Sales', role: 'Sales', lines: 'New leads|14\nQuotes sent|9\nSlots paid|5', url: 'https://adrunners.ca/staff' },
    build: (v) => ({ subject: `Last week at AdRunners for ${req(v, 'role')}`, preheader: 'Monday to Sunday, in numbers.', heading: `Last week, ${first(v)}`,
      blocks: [{ p: `This is what ${req(v, 'role')} did from Monday to Sunday, and what still waits.` }, { rows: req(v, 'lines').split('\n').filter(Boolean).map((l) => l.split('|') as [string, string]) },
        { button: { label: 'Open the staff portal', url: req(v, 'url') } }] })
  },
  staff_digest_eod_admin: {
    trigger: 'Weekdays at 5:40 PM for Admins (setting digests_on)', to: 'staff', category: 'staff',
    sample: { name: 'Abe Admin', lines: 'Slot requests today|4\nSlots paid today|2\nMoney taken today|$904.00', url: 'https://adrunners.ca/staff' },
    build: (v) => ({ subject: 'AdRunners today, in numbers', preheader: 'Requests, payments and deliveries since this morning.', heading: 'How today went',
      blocks: [{ rows: req(v, 'lines').split('\n').filter(Boolean).map((l) => l.split('|') as [string, string]) }, { button: { label: 'Open the staff portal', url: req(v, 'url') } }] })
  },
  staff_request_waiting: {
    trigger: 'A slot request has no reply after the set time (minute tick)', to: 'staff', category: 'staff',
    sample: { count: '2', oldest: '3 hours', url: 'https://adrunners.ca/staff/bookings' },
    build: (v) => ({ subject: `${req(v, 'count')} slot request${req(v, 'count') === '1' ? '' : 's'} waiting for a reply`, preheader: `The oldest has waited ${req(v, 'oldest')}.`, heading: 'Slot requests are waiting',
      blocks: [rows([['Waiting', v.count], ['Oldest', v.oldest]]), { button: { label: 'Open slot requests', url: req(v, 'url') } }] })
  },
  staff_ledger_statement: {
    trigger: 'The 1st of the month, for Finance (the ledger sweep on the minute tick)', to: 'staff', category: 'staff',
    sample: { month: 'October 2026', revenue: '$18,400.00', expense: '$1,120.50', net: '$17,279.50', owed: '$0.00', tax: 'Line 103 collected|$2,392.00', url: 'https://adrunners.ca/staff/accounting?view=pl' },
    build: (v) => ({ subject: `AdRunners books for ${req(v, 'month')}`, preheader: `Net income ${req(v, 'net')}.`, heading: `The books for ${req(v, 'month')}`,
      blocks: [{ p: 'Last month from the AdRunners ledger. Check it against the bank and Airwallex statements, then close the month on the Accounting page.' },
        { rows: [['Revenue', req(v, 'revenue')], ['Expenses', req(v, 'expense')], ['Net income', req(v, 'net')], ['Owed to distributors now', req(v, 'owed')],
          ...req(v, 'tax').split('\n').filter(Boolean).map((l) => l.split('|') as [string, string])] },
        { button: { label: 'Open Accounting', url: req(v, 'url') } }] })
  },
  advertiser_terms_updated: {
    trigger: 'An Admin publishes new terms for advertisers (one email each, with the pop-up in the account)', to: 'account', category: 'transactional',
    sample: { summary: 'Fees for late bookings are now shown on your quote before you pay.', url: 'https://adrunners.ca/terms' },
    build: (v) => ({ subject: 'We have updated our terms', preheader: 'One click in your account says you have read them.', heading: 'We have updated our terms',
      blocks: [{ p: req(v, 'summary') }, { button: { label: 'Read the terms', url: req(v, 'url') } }, { note: 'The next time you open your account, one button confirms you have read them.' }] })
  },
  advertiser_birthday_credit: {
    why: 'You get this because you saved your birthday in your AdRunners account. Turn it off in your email choices.',
    trigger: 'An advertiser who gave their birthday has it today (daily job, once a year)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', code: 'BDAY-4F2A9C', credit: '$25.00', ends: 'December 20, 2026', url: 'https://adrunners.ca/account#rewards' },
    build: (v) => ({ subject: `A birthday credit from AdRunners: ${req(v, 'credit')}`, preheader: `Use ${req(v, 'code')} by ${req(v, 'ends')}.`, heading: `Happy birthday, ${first(v)}`,
      blocks: [{ p: `Here is ${req(v, 'credit')} off your next run, from all of us at AdRunners.` }, rows([['Your code', v.code], ['It gives', v.credit], ['Use it by', v.ends]]),
        { button: { label: 'Use my credit', url: req(v, 'url') } }, { note: 'The code works once, on a slot request or on your quote before you pay.' }] })
  },
  advertiser_digest: {
    trigger: 'An advertiser chose a daily or weekly digest: what was held, in one email (minute tick, from 8 AM, weekly on Monday)', to: 'advertiser', category: 'transactional',
    sample: { cadence: 'daily', lines: 'Your proof is ready to check|AR-10001\nDelivered|AR-10001', url: 'https://adrunners.ca/account' },
    build: (v) => ({ subject: `Your AdRunners ${req(v, 'cadence') === 'weekly' ? 'week' : 'day'} in one email`, preheader: 'Everything we held for you, in one place.', heading: req(v, 'cadence') === 'weekly' ? 'Your week with AdRunners' : 'Your day with AdRunners',
      blocks: [{ rows: req(v, 'lines').split('\n').filter(Boolean).map((l) => l.split('|') as [string, string]) }, { button: { label: 'Open your account', url: req(v, 'url') } },
        { note: 'Receipts, security notices and anything urgent still reach you at once. Change how often we write in your email choices.' }] })
  },
  advertiser_data_check: {
    trigger: 'Staff send a reminder naming what to fix on an advertiser account (once a day at most)', to: 'advertiser', category: 'transactional',
    sample: { name: 'Sam Sample', items: 'Add a phone number\nCheck your postal code', url: 'https://adrunners.ca/account' },
    build: (v) => ({ subject: 'A few details to check on your AdRunners account', preheader: 'It takes a minute and keeps your run on track.', heading: `A few details, ${first(v)}`,
      blocks: [{ p: 'These details help us deliver your run and reach you when something needs a quick answer:' }, { list: req(v, 'items').split('\n').filter(Boolean) },
        { button: { label: 'Fix them in your account', url: req(v, 'url') } }] })
  },
  staff_terms_updated: {
    trigger: 'An Admin publishes new staff rules (one email each, with the pop-up in the portal)', to: 'staff', category: 'staff',
    sample: { summary: 'Staff must close their To-dos before the end of the week.', url: 'https://adrunners.ca/terms' },
    build: (v) => ({ subject: 'We have updated the staff rules', preheader: 'One click in the portal confirms you have read them.', heading: 'We have updated the staff rules',
      blocks: [{ p: req(v, 'summary') }, { button: { label: 'Read them', url: req(v, 'url') } }] })
  },
  // The Admin's daily email (0045, kit sql/admin-email-quiet.sql.tmpl): the staff emails held back since the last one,
  // one line per kind with how many more like it.
  admin_digest: {
    trigger: 'From 07:00, when staff emails were held for an Admin since the last summary', to: 'staff', category: 'staff',
    sample: { name: 'Abe Admin', count: '3', lines: 'New lead: Oakville flyers (and 1 more like it)\nA proof was answered', url: 'https://adrunners.ca/staff/settings' },
    build: (v) => {
      const n = Number(req(v, 'count')) || 0, updates = `${n} ${n === 1 ? 'update' : 'updates'}`;
      return { subject: `Your AdRunners daily summary: ${updates}`, preheader: 'Nothing here needed you at once.', heading: `Good morning, ${first(v)}`,
        blocks: [{ p: `${updates} since the last summary. Nothing here needed you at once.` }, { list: req(v, 'lines').split('\n').filter(Boolean) },
          { button: { label: 'Open Settings', url: req(v, 'url') } }, { note: 'Choose which emails come at once under Settings, Emails to you.' }] };
    }
  },
  partner_signup_received: {
    trigger: 'A business sends the sign-up on /partners', to: 'partner', category: 'transactional',
    sample: { name: 'Sam Sample', business: 'Sample Print Shop' },
    build: (v) => ({ subject: 'We got your referral partner sign-up', preheader: 'A person on our team checks every sign-up and writes back.', heading: `Thanks, ${first(v)}. We have your details.`,
      blocks: [{ p: `We got the sign-up for ${req(v, 'business')}. A person on our team checks it and writes back by email.` },
        { p: 'Once we approve your business, you get your own link, your code, a flyer with a QR code for your counter and a private page for your referrals and fees.' },
        { note: 'Signing up is free. Nothing is earned until we approve your business.' }] })
  },
  staff_partner_signup: {
    trigger: 'A business sends the referral partner sign-up', to: 'staff', category: 'staff',
    sample: { business: 'Sample Print Shop', url: 'https://adrunners.ca/staff/referral-partners/sample' },
    build: (v) => ({ subject: 'New referral partner sign-up', preheader: `${req(v, 'business')} wants to send us advertisers.`, heading: 'New referral partner sign-up',
      blocks: [{ p: `${req(v, 'business')} signed up as a referral partner. Check the business, then approve or decline it.` }, { button: { label: 'Open the partner', url: req(v, 'url') } }] })
  },
  partner_approved: {
    trigger: 'An Admin approves a referral partner, or adds one as active', to: 'partner', category: 'transactional',
    sample: { name: 'Sam Sample', business: 'Sample Print Shop', code: 'K7QX2M', rate: '$25.00 per slot', link: 'https://adrunners.ca/r/K7QX2M', url: 'https://adrunners.ca/my-partner/sample' },
    build: (v) => ({ subject: 'You are an AdRunners referral partner', preheader: `Your code is ${req(v, 'code')}. Share your link and earn on every slot.`, heading: `Welcome, ${first(v)}`,
      blocks: [{ p: `${req(v, 'business')} is now an AdRunners referral partner. Send local businesses to us and earn on every slot that runs and is paid in full.` },
        rows([['Your code', v.code], ['Your link', v.link], ['Your fee', v.rate]]),
        { p: 'A business that opens your link, or types your code on the slot request form, is tied to you. Your private page has a printable flyer link and every referral.' },
        { button: { label: 'Open your private page', url: req(v, 'url') } }, { note: 'Keep this email. The page link is yours alone; ask us for a new one if it is shared by mistake.' }] })
  },
  partner_declined: {
    trigger: 'An Admin declines a referral partner sign-up', to: 'partner', category: 'transactional',
    sample: { name: 'Sam Sample', business: 'Sample Print Shop', reason: 'We work only with businesses in our delivery areas for now.' },
    build: (v) => ({ subject: 'About your AdRunners referral partner sign-up', preheader: 'Thank you for your interest.', heading: `Thank you, ${first(v)}`,
      blocks: [{ p: `We cannot add ${req(v, 'business')} to the referral program right now.` }, ...(v.reason ? [{ p: req(v, 'reason') }] : []),
        { p: 'Reply to this email if your situation changes. We are glad to look again.' }] })
  },
  partner_link: {
    trigger: 'An Admin sends a referral partner a new private page link', to: 'partner', category: 'transactional',
    sample: { name: 'Sam Sample', code: 'K7QX2M', url: 'https://adrunners.ca/my-partner/sample' },
    build: (v) => ({ subject: 'Your new AdRunners partner page link', preheader: 'The earlier link no longer opens your page.', heading: 'Your new private page link',
      blocks: [{ p: `Hi ${first(v)}, here is your new link. The earlier link no longer opens your page. Your code ${req(v, 'code')} stays the same.` },
        { button: { label: 'Open your private page', url: req(v, 'url') } }] })
  },
  partner_payout_sent: {
    trigger: 'An Admin records a referral payout as sent', to: 'partner', category: 'transactional',
    sample: { name: 'Sam Sample', business: 'Sample Print Shop', amount: '$75.00', paid_on: 'December 5, 2026', method: 'e-Transfer' },
    build: (v) => ({ subject: `Your AdRunners referral fees: ${req(v, 'amount')} sent`, preheader: `${req(v, 'amount')} sent by ${req(v, 'method')}.`, heading: `${req(v, 'amount')} is on its way`,
      blocks: [{ p: `Hi ${first(v)}, we sent the referral fees for ${req(v, 'business')}.` }, rows([['Amount', v.amount], ['Sent on', v.paid_on], ['How', v.method]]),
        { p: 'Your private page lists every referral and fee. Thank you for sending businesses our way.' }] })
  },
  // Invoices to anyone and gift cards (0198). `what` is invoice or gift.
  payer_invoice: {
    trigger: 'Finance sends an invoice', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'INV-1001', amount: '$113.00', due_on: 'January 16, 2027', items: 'Banner design', url: 'https://adrunners.ca/invoice/sample' },
    build: (v) => ({ subject: `Invoice ${req(v, 'number')} from AdRunners, ${req(v, 'amount')}`, preheader: `Due ${req(v, 'due_on')}. See it, print it or pay it on one page.`, heading: `Your invoice ${req(v, 'number')}`,
      blocks: [{ p: `Hi ${first(v)}, here is your invoice from AdRunners.` }, ...(v.message ? [{ p: req(v, 'message') }] : []), rows([['Invoice', v.number], ['For', v.items], ['Total with HST', v.amount], ['Due', v.due_on]]),
        { button: { label: 'See and pay the invoice', url: req(v, 'url') } }, { note: 'The page is private to you: anyone with the link can see the invoice. Something not right? Reply to this email.' }] })
  },
  payer_invoice_reminder: {
    trigger: 'Finance sends a reminder about an open invoice', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'INV-1001', amount: '$113.00', due_on: 'January 16, 2027', waiting: 'yes', url: 'https://adrunners.ca/invoice/sample' },
    build: (v) => ({ subject: `${v.waiting === 'yes' ? 'Overdue' : 'Reminder'}: invoice ${req(v, 'number')}, ${req(v, 'amount')}`, preheader: `${req(v, 'amount')} is still open. It was due ${req(v, 'due_on')}.`.replace('was due', v.waiting === 'yes' ? 'was due' : 'is due'), heading: `${req(v, 'amount')} is still open`,
      blocks: [{ p: `Hi ${first(v)}, invoice ${req(v, 'number')} ${v.waiting === 'yes' ? 'was' : 'is'} due on ${req(v, 'due_on')} and ${req(v, 'amount')} is still open.` }, { button: { label: 'Pay the invoice', url: req(v, 'url') } }, { note: 'Paid in the last day or two? Thank you, and ignore this email.' }] })
  },
  payer_invoice_void: {
    trigger: 'Finance voids an invoice that was sent', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'INV-1001', amount: '$113.00', reason: 'It was written twice.', url: 'https://adrunners.ca/invoice/sample' },
    build: (v) => ({ subject: `Invoice ${req(v, 'number')} is taken back`, preheader: 'There is nothing to pay on it.', heading: 'You have nothing to pay on this invoice',
      blocks: [{ p: `Hi ${first(v)}, we took back invoice ${req(v, 'number')} of ${req(v, 'amount')}. Please do not pay it.` }, ...(v.reason ? [{ p: `Why: ${req(v, 'reason')}` }] : []), { note: 'Already sent the money? Reply to this email and we send it back.' }] })
  },
  payer_payment_received: {
    trigger: 'Money comes in for an invoice, or a part of the money for a gift card', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'INV-1001', what: 'invoice', amount: '$60.00', balance: '$53.00', method: 'e-Transfer', url: 'https://adrunners.ca/invoice/sample' },
    build: (v) => ({ subject: `Receipt: ${req(v, 'amount')} for ${req(v, 'number')}`, preheader: v.waiting ? 'It is more than was open. We look at it and write to you.' : v.balance ? `${v.balance} is still open.` : 'It is paid in full. Thank you.', heading: v.balance ? 'We have your payment' : 'Paid. Thank you',
      blocks: [{ p: `Hi ${first(v)}, we received ${req(v, 'amount')} for ${v.what === 'gift' ? 'gift card' : 'invoice'} ${req(v, 'number')}.` }, rows([[v.what === 'gift' ? 'Gift card' : 'Invoice', v.number], ['Received', v.amount], ['How', v.method], ['Still open', v.balance]]),
        ...(v.waiting ? [{ p: 'This is more than was open. A person looks at it and sends back what is too much.' }] : []), { button: { label: v.what === 'gift' ? 'See the gift card' : v.balance ? 'See and pay the rest' : 'See the invoice', url: req(v, 'url') } }] })
  },
  payer_refund: {
    trigger: 'Money goes back on an invoice or a gift card', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'GIFT-1001', what: 'gift', amount: '$100.00', message: 'the card ending in 4242', url: 'https://adrunners.ca/gift-cards/sample' },
    build: (v) => ({ subject: `Refund of ${req(v, 'amount')} for ${req(v, 'number')}`, preheader: v.message ? 'It reaches your card in 5 to 10 business days.' : 'We sent the money back to you.', heading: 'Your refund is on its way',
      blocks: [{ p: `Hi ${first(v)}, we sent ${req(v, 'amount')} back to ${v.message ?? 'you'} for ${v.what === 'gift' ? 'gift card' : 'invoice'} ${req(v, 'number')}.` }, { note: v.message ? 'Banks take 5 to 10 business days to show a refund on the card statement.' : 'Not there in 2 business days? Reply to this email.' }] })
  },
  payer_payment_corrected: {
    trigger: 'A payment that was recorded by mistake is taken back from an invoice or a gift card', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'INV-1001', what: 'invoice', amount: '$113.00', reason: 'The payment was for another invoice.', balance: '$113.00', url: 'https://adrunners.ca/invoice/sample' },
    build: (v) => ({ subject: `We corrected a payment on ${req(v, 'number')}`, preheader: v.balance ? `${v.balance} is open on it.` : 'Nothing is open on it.', heading: 'We corrected a payment',
      blocks: [{ p: `Hi ${first(v)}, we had recorded ${req(v, 'amount')} on ${req(v, 'number')} and took it back.` }, { p: `Why: ${req(v, 'reason')}` }, rows([['Number', v.number], ['Open now', v.balance]]), { button: { label: 'See it', url: req(v, 'url') } }, { note: 'Does this look wrong? Reply to this email and a person checks it.' }] })
  },
  payer_etransfer_not_found: {
    trigger: 'Finance looked for an e-Transfer for an invoice or a gift card and it is not there', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'INV-1001', what: 'invoice', amount: '$113.00', reason: 'The bank sent it back to you.', url: 'https://adrunners.ca/invoice/sample' },
    build: (v) => ({ subject: `Your e-Transfer for ${req(v, 'number')} did not reach us`, preheader: 'Please check it with your bank, then send it again.', heading: 'Your e-Transfer did not reach us',
      blocks: [{ p: `Hi ${first(v)}, we looked for your e-Transfer of ${req(v, 'amount')} for ${req(v, 'number')} and it is not in our account.` }, ...(v.reason ? [{ p: `What we saw: ${req(v, 'reason')}` }] : []), { p: 'Check it with your bank first. If the money is still with you, open the page below to pay again.' }, { button: { label: 'Open the page', url: req(v, 'url') } }] })
  },
  gift_bought: {
    trigger: 'The money for a gift card is in', to: 'payer', category: 'transactional',
    sample: { name: 'Sam Sample', number: 'GIFT-1001', amount: '$100.00', method: 'e-Transfer', to_name: 'Alex Sample', from_on: 'January 20, 2027', url: 'https://adrunners.ca/gift-cards/sample' },
    build: (v) => ({ subject: `Receipt for your ${req(v, 'amount')} gift card`, preheader: v.to_name ? `We send it to ${v.to_name}${v.from_on ? ` on ${v.from_on}` : ' now'}.` : 'Your card is ready. Its code is on your page.', heading: 'Your gift card is paid',
      blocks: [{ p: `Hi ${first(v)}, thank you. ${v.to_name ? `We email the card to ${v.to_name}${v.from_on ? ` on ${v.from_on}` : ' now'}.` : 'The code is on your page. Give it to the person it is for.'}` }, rows([['Gift card', v.number], ['Paid', v.amount], ['How', v.method]]), { button: { label: 'See your gift card', url: req(v, 'url') } },
        { note: 'No HST is charged on a gift card. HST is part of the price of the slot it pays for. The card does not expire.' }] })
  },
  gift_delivered: {
    trigger: 'A paid gift card goes to the person it is for, at once or on the chosen day', to: 'gift', category: 'transactional',
    sample: { name: 'Alex Sample', from: 'Sam Sample', amount: '$100.00', message: 'Good luck with the new shop.', code: 'A1B2-C3D4-E5F6-7890', url: 'https://adrunners.ca/gift-cards#balance' },
    build: (v) => ({ subject: `${req(v, 'from')} sent you a ${req(v, 'amount')} AdRunners gift card`, preheader: 'Use it toward a flyer or door hanger slot.', heading: `A ${req(v, 'amount')} gift card for you`,
      blocks: [{ p: `Hi ${first(v)}, ${req(v, 'from')} sent you ${req(v, 'amount')} toward advertising with AdRunners.` }, ...(v.message ? [{ p: `"${req(v, 'message')}"` }] : []), rows([['Your code', v.code], ['Worth', v.amount]]),
        { p: 'Ask for a slot on our site. When you pay for it, choose "Use a gift card" and type the code. What is left stays on the card, and it does not expire.' }, { button: { label: 'See what is on the card', url: req(v, 'url') } }, { note: 'Keep this email. Anyone with the code can use the card.' }] })
  },
  gift_used: {
    trigger: 'A gift card pays for a slot, or for a part of one', to: 'gift', category: 'transactional', why: 'You get this because this address is on an AdRunners gift card.',
    sample: { name: 'Alex Sample', number: 'GIFT-1001', amount: '$56.50', balance: '$43.50', url: 'https://adrunners.ca/gift-cards#balance' },
    build: (v) => ({ subject: `${req(v, 'amount')} of your gift card was used`, preheader: v.balance ? `${v.balance} is left on it.` : 'The card is used up.', heading: v.balance ? `${v.balance} is left on your card` : 'Your gift card is used up',
      blocks: [{ p: `Hi ${first(v)}, ${req(v, 'amount')} of gift card ${req(v, 'number')} paid for a slot with AdRunners.` }, rows([['Used', v.amount], ['Left on the card', v.balance ?? '$0.00']]), { note: 'Was this not you? Reply to this email right away.' }] })
  },
  distributor_statement_link: {
    trigger: 'An Admin sends a distributor the link to their statement', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/my-statement/sample' },
    build: (v) => ({ subject: 'Your AdRunners distributor statement', preheader: 'Every drop, its rate and what was paid, on one page.', heading: `Hi ${first(v)}, here is your statement`,
      blocks: [{ p: 'Your statement lists every drop we confirmed, the doors, the rate, the amount and each payment. It updates as we confirm new drops.' },
        { button: { label: 'Open your statement', url: req(v, 'url') } }, { note: 'The link is yours alone. An earlier link no longer opens the page.' }] })
  },
  distributor_payout_sent: {
    trigger: 'An Admin records a distributor payout as sent', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', amount: '$306.97', paid_on: 'December 5, 2026', method: 'e-Transfer', drops: '3', doors: '4,234', tips: '$12.50', first_drop_on: 'December 1, 2026', last_drop_on: 'December 3, 2026', url: 'https://adrunners.ca/my-statement/sample' },
    build: (v) => ({ subject: `Your AdRunners pay: ${req(v, 'amount')} sent`, preheader: v.drops ? `${req(v, 'amount')} for ${req(v, 'drops')} ${v.drops === '1' ? 'drop' : 'drops'}, sent by ${req(v, 'method')}.` : `${req(v, 'amount')} sent by ${req(v, 'method')}.`, heading: `${req(v, 'amount')} is on its way`,
      blocks: [{ p: `Hi ${first(v)}, we sent your pay.` },
        rows([['Amount', v.amount], ['Tips in it', v.tips], ['Drops', v.drops], ['Doors', v.doors], ['From', v.first_drop_on], ['To', v.last_drop_on], ['Sent on', v.paid_on], ['How', v.method]]),
        { button: { label: 'See your statement', url: req(v, 'url') } }, { note: 'Something does not match your count? Reply to this email with the date and the doors.' }] })
  },
  distributor_statement_ready: {
    trigger: 'Finance or an Admin approve the monthly statement of a distributor', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', month: 'December 2026', earned: '$294.47', tips: '$12.50', paid: '$210.00', open: '$96.97', url: 'https://adrunners.ca/my-statement/sample?month=2026-12#monthly' },
    build: (v) => ({ subject: `Your AdRunners statement for ${req(v, 'month')}`, preheader: 'Every drop, tip and payment of the month, each once.', heading: `Your statement for ${req(v, 'month')}`,
      blocks: [{ p: `Hi ${first(v)}, we checked the month. Here it is in short.` }, rows([['Drops', v.earned], ['Tips', v.tips], ['Paid in the month', v.paid], ['Still to pay', v.open]]),
        { button: { label: 'See the statement', url: req(v, 'url') } }, { note: 'The page has the PDF. Something does not match your count? Reply to this email with the date and the doors.' }] })
  },
  distributor_route_offered: {
    trigger: 'Operations offer a distributor a route', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '600', due: 'December 28, 2026', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `A route for you: ${req(v, 'route')}`, preheader: `${req(v, 'doors')} doors in ${req(v, 'hood')}. Accept or decline.`, heading: `A route for you, ${first(v)}`,
      blocks: [routeRows(v), { button: { label: 'Accept or decline', url: req(v, 'url') } }, { note: 'Open it on the phone you take along: you add the photos there. The link is yours alone.' }] })
  },
  distributor_route_changed: {
    trigger: 'Operations change, cancel or take back a route', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '650', due: 'December 29, 2026', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `Changed: your route ${req(v, 'route')}`, preheader: v.reason ?? 'See what is new before you go.', heading: v.reason ? `Your route ${req(v, 'route')}` : 'Your route changed',
      blocks: [...(v.reason ? [{ p: v.reason } as Block] : [{ p: `Hi ${first(v)}, here is the route as it is now.` } as Block, routeRows(v)]), { button: { label: 'Open your routes', url: req(v, 'url') } }] })
  },
  distributor_route_tomorrow: {
    trigger: 'The day before a route starts', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '600', due: 'December 28, 2026', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `Tomorrow: your route ${req(v, 'route')}`, preheader: `${req(v, 'doors')} doors in ${req(v, 'hood')}.`, heading: 'Your route is tomorrow',
      blocks: [routeRows(v), { p: 'Bring a charged phone, good shoes and your door hangers. Cannot make it? Tell us today on your page.' }, { button: { label: 'Open your routes', url: req(v, 'url') } }] })
  },
  distributor_route_back: {
    trigger: 'Operations send a finished route back with the reason', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '600', due: 'December 28, 2026', reason: 'Two photos are too dark to read. Please take them again.', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `One more thing on your route ${req(v, 'route')}`, preheader: 'Fix it on your page, then finish again.', heading: 'Your route needs one more thing',
      blocks: [{ p: `Hi ${first(v)}, we checked ${req(v, 'route')} in ${req(v, 'hood')}. Before we can confirm it:` }, { p: req(v, 'reason') }, { button: { label: 'Fix it now', url: req(v, 'url') } }, { note: 'The route goes on your pay statement once we confirm it.' }] })
  },
  distributor_route_problem: {
    trigger: 'An advertiser reports missed doors, damage or a safety concern on a run this distributor worked on in the last 30 days; once a day for a route (0189)', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '600', due: 'December 28, 2026', reason: 'Doors we missed', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `A question on your run in ${req(v, 'area')}`, preheader: 'Tell us what you saw. You do not need to go back now.', heading: 'An advertiser reported a problem',
      blocks: [{ p: `Hi ${first(v)}, an advertiser on your run wrote to us. We do not know yet on which route it was, so we ask everyone who worked on it.` }, rows([['About', v.reason], ['Your route', [v.route, v.hood].filter(Boolean).join(', ')]]),
        { p: 'You do not need to go back now. Do you know something about it? Reply to this email. Operations write to you when there is something to do.' }, { button: { label: 'Open your routes', url: req(v, 'url') } }] })
  },
  distributor_problem_update: {
    trigger: 'Operations or an Admin write to the distributor a problem concerns, in words meant for them (0217)', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '600', due: 'December 28, 2026', reason: 'Please go back to Maple Street, numbers 2 to 40, by Tuesday. We pay those doors again.', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `A message about your route ${req(v, 'route')}`, preheader: 'From our Operations team.', heading: 'A message about your route',
      blocks: [{ p: `Hi ${first(v)}, this is about ${req(v, 'route')} in ${req(v, 'hood')}.` }, { p: req(v, 'reason') }, { button: { label: 'Open your routes', url: req(v, 'url') } }, { note: 'A question, or do you see it in another way? Reply to this email.' }] })
  },
  distributor_step: {
    trigger: 'A step of a new distributor waits for them: after 1, 3 and 6 days, or when staff press Remind them of this step', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', action: 'Accept or decline your first route', why: 'Accept it and the route is yours. If you cannot do it, decline it, so someone else can.', time: '1 minute', step: 'accept', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `Your next step: ${req(v, 'action')}`, preheader: `It takes about ${req(v, 'time')}.`, heading: req(v, 'action'),
      blocks: [{ p: `Hi ${first(v)},` }, { p: req(v, 'why') }, { p: `It takes about ${req(v, 'time')}.` }, { button: { label: v.step === 'bank' ? 'See your steps' : 'Open your page', url: req(v, 'url') } }, { note: 'Something not clear? Reply to this email and a person helps you.' }] })
  },
  distributor_application_received: {
    trigger: 'Somebody writes on the contact form that they want to deliver for us', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', url: 'https://adrunners.ca/deliver', call_url: 'https://adrunners.ca/call/sample' },
    build: (v) => ({ subject: 'You want to deliver for AdRunners: we have it', preheader: 'What happens next, and the page to apply.', heading: `Thank you, ${first(v)}`,
      blocks: [{ p: 'We have your message. A person in Operations reads it and answers you by email.' }, { p: 'The page below shows the work, the pay per door and the button to apply. If you have not applied there yet, please do: it is the fastest way in.' },
        { button: { label: 'See the work and apply', url: req(v, 'url') } }, ...(v.call_url ? [{ link: { label: 'Or pick a time and we call you about it', url: v.call_url } }] : [])] })
  },
  distributor_declined: {
    trigger: 'Operations say no to somebody who wants to deliver for us', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', reason: 'We have enough people in your area right now.', url: 'https://adrunners.ca/deliver' },
    build: (v) => ({ subject: 'About delivering for AdRunners', preheader: 'Thank you for your interest.', heading: `Thank you, ${first(v)}`,
      blocks: [{ p: 'We cannot add you as a distributor right now.' }, ...(v.reason ? [{ p: req(v, 'reason') }] : []), { p: 'New areas open during the year. The page below shows when we are looking for people.' }, { button: { label: 'See open roles', url: req(v, 'url') } }] })
  },
  distributor_approved: {
    trigger: 'Staff add a distributor, or accept somebody who wants to deliver', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', new_rate: '$75.00', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: 'Welcome to AdRunners: you are in', preheader: 'Your private page, and what happens next.', heading: `Welcome, ${first(v)}`,
      blocks: [{ p: 'You are now an AdRunners distributor. Your routes, photos and pay are on your private page.' }, rows([['Your rate', v.new_rate ? `${v.new_rate} per 1,000 doors` : undefined]]),
        { p: 'We offer you a route by email. You accept or decline it, walk it, add your photos and press finish. We check it and it goes on your pay statement.' }, { button: { label: 'Open your page', url: req(v, 'url') } }, { note: 'The link is yours alone. Open it on the phone you take along.' }] })
  },
  distributor_first_live: {
    trigger: 'The first route of a distributor is on today (once)', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '600', due: 'December 28, 2026', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `Your first route is on: ${req(v, 'route')}`, preheader: 'Press start, walk it, add your photos, press finish.', heading: `${first(v)}, your first route is on`,
      blocks: [routeRows(v), { list: ['Open your page on your phone and press start.', 'Walkways only. Skip a door with a sign that says no flyers.', 'Take the photos as you go, then type your doors and press finish.'] }, { button: { label: 'Open your route', url: req(v, 'url') } }, { note: 'Something wrong on the way? Write it on your page or reply to this email.' }] })
  },
  distributor_route_approved: {
    trigger: 'Staff confirm a finished route', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', route: 'North side', hood: 'L5B', area: 'Mississauga', doors: '590', amount: '$44.25', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => ({ subject: `Approved: your route ${req(v, 'route')}`, preheader: v.amount ? `${v.amount} is on your statement.` : 'It is on your statement.', heading: 'Your route is approved',
      blocks: [{ p: `Thank you, ${first(v)}. We checked your route and it is on your pay statement.` }, rows([['Route', v.route], ['Neighbourhood', v.hood], ['Doors', v.doors], ['Amount', v.amount]]), { button: { label: 'Open your routes', url: req(v, 'url') } }, { note: 'The count does not match yours? Reply to this email.' }] })
  },
  distributor_week: {
    trigger: 'Monday morning, when a distributor worked last week or has a route this week', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', first_drop_on: 'December 21, 2026', last_drop_on: 'December 27, 2026', drops: '3', doors: '1,800', amount: '$135.00', waiting: '1', next: '2', url: 'https://adrunners.ca/my-statement/sample' },
    build: (v) => ({ subject: 'Your week with AdRunners', preheader: v.drops ? `${req(v, 'doors')} doors confirmed, ${req(v, 'amount')}.` : 'What waits and what comes.', heading: `${first(v)}, here is your week`,
      blocks: [rows([['From', v.first_drop_on], ['To', v.last_drop_on], ['Drops confirmed', v.drops ?? '0'], ['Doors', v.drops ? v.doors : undefined], ['Amount', v.drops ? v.amount : undefined], ['Being checked', v.waiting === '0' ? undefined : v.waiting], ['Routes this week', v.next === '0' ? undefined : v.next]]),
        { button: { label: 'Open your statement', url: req(v, 'url') } }, { note: 'The amount is before tips. It is paid with your next payout.' }] })
  },
  distributor_rate_changed: {
    trigger: 'An Admin sets a new rate for a distributor, plans one, or takes a planned one back', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', old_rate: '$75.00', new_rate: '$70.00', from_on: 'January 20, 2027', url: 'https://adrunners.ca/my-routes/sample' },
    build: (v) => v.stays === 'yes'
      ? { subject: 'Your AdRunners rate stays the same', preheader: `${req(v, 'old_rate')} per 1,000 doors.`, heading: 'Your rate stays the same',
        blocks: [{ p: `Hi ${first(v)}, the new rate we told you about does not come. You keep ${req(v, 'old_rate')} per 1,000 doors.` }, { button: { label: 'Open your page', url: req(v, 'url') } }] }
      : { subject: `Your AdRunners rate from ${req(v, 'from_on')}`, preheader: `${req(v, 'new_rate')} per 1,000 doors.`, heading: 'Your rate is changing',
        blocks: [{ p: `Hi ${first(v)}, here is your new rate. Doors you deliver before that day keep the rate of today.` }, rows([['Now, per 1,000 doors', v.old_rate], ['New, per 1,000 doors', v.new_rate], ['From', v.from_on]]), { button: { label: 'Open your page', url: req(v, 'url') } }, { note: 'A question about it? Reply to this email and a person answers.' }] }
  },
  distributor_terms_updated: {
    trigger: 'An Admin publishes new terms for distributors, days before they start', to: 'distributor', category: 'transactional',
    sample: { summary: 'Photos of a route are kept for 12 months.', starts_on: 'January 20, 2027' },
    build: (v) => ({ subject: 'New terms for AdRunners distributors', preheader: v.starts_on ? `They start on ${v.starts_on}.` : 'Please read what changes.', heading: 'Our terms for distributors change',
      blocks: [{ p: req(v, 'summary') }, rows([['They start on', v.starts_on]]), { note: 'Do you not agree, or is something unclear? Reply to this email before that day, and a person talks it through with you.' }] })
  },
  distributor_document_approved: {
    trigger: 'Operations or an Admin approve a document of a distributor', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', title: 'Insurance', due_on: 'January 20, 2028', url: 'https://adrunners.ca/my-statement/sample#documents' },
    build: (v) => ({ subject: `Approved: your document ${req(v, 'title')}`, preheader: v.due_on ? `It is good until ${v.due_on}.` : 'Nothing more to do.', heading: 'Your document is approved',
      blocks: [{ p: `Thank you, ${first(v)}. We checked your document and it is in order.` }, rows([['Document', v.title], ['Good until', v.due_on]]), ...(v.due_on ? [{ p: 'We write to you before that day, so you can send the new one in time.' }] : []), { button: { label: 'See your documents', url: req(v, 'url') } }] })
  },
  distributor_document_returned: {
    trigger: 'Operations or an Admin send a document of a distributor back with the reason', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', title: 'Insurance', reason: 'The end date is cut off. Please take the picture again.', url: 'https://adrunners.ca/my-statement/sample#documents' },
    build: (v) => ({ subject: `One more thing on your document ${req(v, 'title')}`, preheader: 'Send it again from your page.', heading: 'Your document needs one more thing',
      blocks: [{ p: `Hi ${first(v)}, we looked at your document ${req(v, 'title')}. Before we can approve it:` }, { p: req(v, 'reason') }, { button: { label: 'Send it again', url: req(v, 'url') } }, { note: 'The link is yours alone. Something not clear? Reply to this email.' }] })
  },
  distributor_document_ending: {
    trigger: 'A document of a distributor is close to its end date (once for each document)', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', title: 'Insurance', due_on: 'January 20, 2027', url: 'https://adrunners.ca/my-statement/sample#documents' },
    build: (v) => ({ subject: v.what === 'ended' ? `Your document ${req(v, 'title')} has ended` : `Your document ${req(v, 'title')} ends on ${req(v, 'due_on')}`, preheader: 'Send the new one from your page. It takes about 2 minutes.', heading: v.what === 'ended' ? 'Time for a new document' : 'A document ends soon',
      blocks: [{ p: `Hi ${first(v)}, please send us the new one as soon as you have it.` }, rows([['Document', v.title], [v.what === 'ended' ? 'Ended on' : 'Ends on', v.due_on]]), { button: { label: 'Send the new one', url: req(v, 'url') } }, { note: 'A photo or a PDF is fine. The link is yours alone.' }] })
  },
  recruit_outreach: {
    trigger: 'A message an Admin approved for somebody who could deliver for us or send businesses our way, and one short reminder (setting recruit_mail_on)', to: 'partner', category: 'marketing',
    why: 'You get this because your address is published for business contact. We write once, with one reminder at most. One click below stops it.',
    sample: { subject: 'Paid delivery routes near you', message: 'Hello Sam Sample,\n\nWe are AdRunners. We deliver door hangers and flyers for local businesses in Oakville, and we look for people to walk our routes.\n\nYou see the map, the doors and the days first, and you accept only the routes you want.', kind: 'person', step: '1', url: 'https://adrunners.ca/deliver' },
    build: (v) => ({ subject: v.step === '2' ? `A short reminder: ${req(v, 'subject')}` : req(v, 'subject'), preheader: v.step === '2' ? 'Our only reminder.' : 'A short note from AdRunners.', heading: req(v, 'subject'),
      blocks: [...(v.step === '2' ? [{ p: 'We wrote to you last week. This is our only reminder, and here is the note again.' }] : []), ...req(v, 'message').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).map((p) => ({ p })),
        { button: { label: v.kind === 'partner' ? 'See how it works' : 'See the work and the pay', url: req(v, 'url') } }, { note: 'Reply to this email with a question, or with "stop" and we do not write again.' }] })
  },
  distributor_data_check: {
    trigger: 'Staff send a distributor the details to fix on their record (data checks, once a day at most)', to: 'distributor', category: 'transactional',
    sample: { name: 'Sam Sample', items: 'No phone number for this distributor.\nPaid by e-Transfer, but no e-Transfer email is saved.' },
    build: (v) => ({ subject: 'A few details to check for your AdRunners pay', preheader: 'A quick check so we can reach you and pay you on time.', heading: `A few details, ${first(v)}`,
      blocks: [{ p: 'We found details on your record to check before your next run:' }, { list: req(v, 'items').split('\n').filter(Boolean) },
        { p: 'Reply to this email with the right details, and we update your record.' }] })
  },
  printer_job_sent: {
    trigger: 'Staff send a print order to the printer, or send its link again', to: 'supplier', category: 'transactional',
    sample: { name: 'Pat Press', number: 'PO-1001', due_on: 'January 12, 2027', total: '12,000', files: '4', url: 'https://adrunners.ca/print-job/sample' },
    build: (v) => ({ subject: `Print order ${req(v, 'number')} from AdRunners, due ${req(v, 'due_on')}`, preheader: `${req(v, 'total')} pieces, due ${req(v, 'due_on')}.`, heading: `A print order for you: ${req(v, 'number')}`,
      blocks: [{ p: `Hi ${first(v)}, a new print order is ready for you. The page below has the files, the sizes, the quantities and the delivery address.` },
        rows([['Order', v.number], ['Pieces', v.total], ['Files', v.files], ['Due', v.due_on]]), { p: 'Open it, then send us your price before tax and the day it will be ready. Print once we agree the price.' },
        { button: { label: 'Open the print order', url: req(v, 'url') } }, { note: 'This link is private to your shop. Please do not forward it.' }] })
  },
  printer_job_update: {
    trigger: 'Staff agree the price of a print order, ask for another price, or cancel it', to: 'supplier', category: 'transactional',
    sample: { name: 'Pat Press', number: 'PO-1001', what: 'agreed', amount: '$800.00', due_on: 'January 12, 2027', url: 'https://adrunners.ca/print-job/sample' },
    build: (v, s) => {
      const what = req(v, 'what'), no = req(v, 'number');
      if (what === 'cancelled') return { subject: `Print order ${no} is cancelled`, preheader: 'Please do not print it.', heading: `${no} is cancelled`, blocks: [{ p: `Hi ${first(v)}, please do not print order ${no}.` }, ...(v.answer ? [{ p: req(v, 'answer') }] : []), { p: `Already started? Reply to this email or write to ${s.supportEmail || CONTACT_US} today.` }] };
      if (what === 'changes') return { subject: `Print order ${no}: can you change your price?`, preheader: 'We have a question about your price or date.', heading: 'A question about your price', blocks: [{ p: `Hi ${first(v)}, thank you for your price for ${no}.` }, ...(v.answer ? [{ p: req(v, 'answer') }] : []), { button: { label: 'Send a new price', url: req(v, 'url') } }] };
      return { subject: `Go ahead: print order ${no}`, preheader: `We agree ${req(v, 'amount')} before tax. Please print.`, heading: 'We agree, please print', blocks: [{ p: `Hi ${first(v)}, we agree your price for ${no}. Please go ahead and print.` },
        rows([['Order', v.number], ['Price before tax', v.amount], ['Due', v.due_on]]), { p: 'Mark it as printed and shipped on the same page, with a tracking number or a photo.' }, { button: { label: 'Open the print order', url: req(v, 'url') } }] };
    }
  },
  document_to_sign: {
    trigger: 'Staff send a document to be signed', to: 'signer', category: 'transactional', sample: DOC_SAMPLE,
    build: (v) => ({ subject: `Please sign ${req(v, 'number')}: ${short(v.title)}`, preheader: `Read it, fill in your places and sign by ${req(v, 'due_on')}.`, heading: 'A document for you to sign',
      blocks: [{ p: `Hi ${first(v)}, please read this document, fill in your places and sign it. It works on a phone or a computer.` }, rows([['Document', v.title], ['Number', v.number], ['Sign by', v.due_on]]),
        { button: { label: 'Read and sign', url: req(v, 'url') } }, { note: 'This link is private to you. Please do not forward it. Questions? Reply to this email.' }] })
  },
  document_reminder: {
    trigger: 'Staff remind the signer of a document (once a day at most)', to: 'signer', category: 'transactional', sample: DOC_SAMPLE,
    build: (v) => ({ subject: `Reminder: please sign ${req(v, 'number')}`, preheader: `${short(v.title)} waits for you until ${req(v, 'due_on')}.`, heading: 'Your document is still waiting',
      blocks: [{ p: `Hi ${first(v)}, this document still needs your signature:` }, rows([['Document', v.title], ['Number', v.number], ['Sign by', v.due_on]]), { button: { label: 'Read and sign', url: req(v, 'url') } }, { note: 'This link is private to you. Not the right person? Reply to this email.' }] })
  },
  document_signed: {
    trigger: 'Everyone has signed and the signed PDF is ready: sent to each person who signed', to: 'signer', category: 'transactional', sample: DOC_SAMPLE,
    build: (v) => ({ subject: `Signed: ${req(v, 'number')}, ${short(v.title)}`, preheader: 'Your signed copy is ready to download.', heading: 'Signed, thank you',
      blocks: [{ p: `Hi ${first(v)}, your signed copy is ready. Everyone has signed. The certificate at its end says who signed, when and how.` }, rows([['Document', v.title], ['Number', v.number]]), { button: { label: 'Download the signed PDF', url: req(v, 'url') } },
        { note: 'The link works for 60 days. Save the PDF with your papers.' }] })
  },
  document_withdrawn: {
    trigger: 'Staff withdraw a document that somebody had signed: sent to the people who signed', to: 'signer', category: 'transactional', sample: { ...DOC_SAMPLE, reason: 'The dates changed. A new one follows.' },
    build: (v) => ({ subject: `Withdrawn: ${req(v, 'number')}, ${short(v.title)}`, preheader: 'You signed it, but it does not go ahead.', heading: 'This document does not go ahead',
      blocks: [{ p: `Hi ${first(v)}, you signed this document, and we have withdrawn it before everyone signed. It does not bind you or us.` }, rows([['Document', v.title], ['Number', v.number], ['Why', v.reason]]), { note: 'You do not have to do anything. Questions? Reply to this email.' }] })
  },
  staff_document_signed: {
    trigger: 'Everyone has signed and the signed PDF is ready: sent to the staff member who made it', to: 'staff', category: 'staff', sample: { ...DOC_SAMPLE, url: 'https://adrunners.ca/staff/documents/sample' },
    build: (v) => ({ subject: `Signed: ${req(v, 'number')}, ${short(v.title)}`, preheader: 'The signed PDF is on its page.', heading: 'A document is signed',
      blocks: [{ p: `Hi ${first(v)}, ${req(v, 'title')} (${req(v, 'number')}) is signed. The PDF and its certificate are on its page.` }, { button: { label: 'Open the document', url: req(v, 'url') } }] })
  }
} satisfies Record<string, Entry>;

export type EmailCode = keyof typeof CATALOGUE;

/** The text that goes with an urgent notice (email always; a text only for these). Signed by no business name: the
 *  shared line serves several businesses, and the link says where it leads. */
export const URGENT_TEXT: Partial<Record<EmailCode, (v: Vars) => string>> = {
  advertiser_payment_failed: (v) => `Hi ${first(v)}, your card payment for request ${req(v, 'number')} did not go through, so nothing was charged. Try again here: ${req(v, 'url')}`,
  advertiser_balance_overdue: (v) => `Hi ${first(v)}, ${req(v, 'balance')} is still owed on your slot ${req(v, 'number')}. ${v.extra === 'yes' ? 'Please pay it here' : 'Pay the rest to keep your place on the run'}: ${req(v, 'url')}`,
  advertiser_etransfer_not_found: (v) => v.reason ? `Hi ${first(v)}, your e-Transfer for request ${req(v, 'number')} did not work, so ${v.balance ?? 'it'} is still to pay. What went wrong and how to send it again: ${req(v, 'url')}` : `Hi ${first(v)}, we looked for your e-Transfer of ${req(v, 'paid')} for request ${req(v, 'number')} and did not find it. Check it with your bank, then tell us again: ${req(v, 'url')}`,
  advertiser_artwork_reminder: (v) => `Hi ${first(v)}, your slot ${req(v, 'number')}${v.run_date ? ` on the ${v.run_date} run` : ''} still needs its artwork. Please upload it ${v.artwork_due ? `by ${v.artwork_due}` : v.run_date ? 'today' : 'soon'}: ${req(v, 'url')}`
};
/** The words a notice shows in the advertiser's own pages (in-app). */
export const NOTICE_TITLE: Partial<Record<EmailCode, string>> = {
  advertiser_quote_ready: 'Your quote is ready', advertiser_quote_reminder: 'Your quote is still open', advertiser_quote_expired: 'Your quote expired',
  advertiser_quote_unfinished: 'Finish booking your slot', advertiser_request_needs_info: 'We have a question', advertiser_request_declined: 'Request declined', advertiser_quote_withdrawn: 'Quote withdrawn', advertiser_run_soon: 'Your run is almost here',
  advertiser_problem_received: 'We have your report', advertiser_problem_settled: 'Our answer to your report', advertiser_problem_update: 'An update on a problem', advertiser_step_corrected: 'A step put right', account_joined: 'Your accounts are joined',
  advertiser_change_proposed: 'A new run date to answer', advertiser_change_proposal_expired: 'Your slot keeps its date',
  advertiser_booking_confirmed: 'Paid and booked', advertiser_payment_failed: 'A payment did not go through', advertiser_refund_issued: 'Refund sent',
  advertiser_booking_cancelled_by_us: 'Request cancelled', advertiser_proof_ready: 'Your proof is ready to check', advertiser_artwork_reminder: 'Artwork needed',
  advertiser_run_started: 'Your run is out', advertiser_run_done: 'Delivered',
  advertiser_payment_received: 'Payment received', advertiser_price_changed: 'Your price changed', advertiser_payment_review: 'Payment being checked', advertiser_etransfer_not_found: 'e-Transfer did not work', advertiser_payment_corrected: 'Payment corrected', advertiser_tip_received: 'Thank you for your tip', advertiser_balance_overdue: 'Balance still owed', advertiser_terms_signed: 'Signed terms filed',
  advertiser_change_request_received: 'Your request is with our team', advertiser_change_request_approved: 'Change confirmed', advertiser_change_request_declined: 'Change not possible', advertiser_change_run_moved: 'New run date',
  advertiser_extension_approved: 'Extra run ready to book', advertiser_cancellation_confirmed: 'Cancelled at your request', advertiser_game_code: 'Your discount code',
  advertiser_game_code_reminder: 'Your code ends in 3 days', advertiser_promo_last_day: 'Last day for your code', advertiser_birthday_credit: 'Your birthday credit',
  advertiser_landing_live: 'Your campaign page is live', advertiser_landing_changes: 'Your campaign page needs a change', advertiser_landing_enquiry: 'New enquiry from your page',
  advertiser_results_first: 'Your first results', advertiser_results_second: 'Your results after three weeks'
};
export const isEmailCode = (c: string): c is EmailCode => c in CATALOGUE;
/** Emails that go on their own beside the kinds the kit already keeps apart (sign-in, money, papers, late, safety,
 *  summaries, marketing): the job a printer works from, an invoice, and a gift from somebody. */
export const GO_ALONE: readonly EmailCode[] = ['printer_job_sent', 'payer_invoice', 'gift_delivered'];
/** Emails to one person that are due in the same minute go as one (kit email/combine). */
export function buildEmail(code: EmailCode, vars: Vars, site: Site): Built {
  const e: Entry = CATALOGUE[code];
  const b = e.build(vars, site);
  const r = renderEmail({ preheader: b.preheader, heading: b.heading, blocks: b.blocks, site, why: e.why ?? WHY[e.to], staff: e.category === 'staff', unsubscribeUrl: e.category === 'marketing' ? site.unsubscribeUrl : undefined });
  return { subject: b.subject, category: e.category, text: r.text, html: markTogether(r.html, code, e.category, GO_ALONE) };
}
