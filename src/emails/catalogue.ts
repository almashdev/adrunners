import { renderEmail, type Block, type Rendered } from './theme';

// The email catalogue: one entry per moment, each with its trigger, who gets it and its category.
// Codes follow the platform's shared catalogue naming, with AdRunners nouns (advertiser_*, staff_*, account_*).
export interface Site { origin: string; supportEmail: string; phone?: string }
export type Category = 'transactional' | 'marketing' | 'staff';
export interface Built extends Rendered { subject: string; category: Category }
type Vars = Record<string, string | undefined>;
interface Entry { trigger: string; to: 'advertiser' | 'staff' | 'account'; category: Category; sample: Vars; build(v: Vars, site: Site): { subject: string; preheader: string; heading: string; blocks: Block[] } }

const req = (v: Vars, k: string): string => v[k] ?? '';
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
export function buildEmail(code: EmailCode, vars: Vars, site: Site): Built {
  const e: Entry = CATALOGUE[code];
  const b = e.build(vars, site);
  return { subject: b.subject, category: e.category, ...renderEmail({ preheader: b.preheader, heading: b.heading, blocks: b.blocks, site, staff: e.category === 'staff' }) };
}
