/** Settings in the words an Admin uses: dollars and percents, one line per step, never cents, hundredths of a percent or JSON.
 *  The app keeps the same file (apps/adrunners-native/src/screens/staff/ops/setting-words.ts); a test compares the two. */
import { amountText } from '@almash/kit/native-app/typing';
type Way = 'money' | 'percent' | 'percents' | 'tiers' | 'late' | 'prizes' | 'plan' | 'lines';
const WAY: Record<string, Way> = {
  referral_flat_cents: 'money', refund_finance_limit_cents: 'money', tip_min_cents: 'money', gift_min_cents: 'money', gift_max_cents: 'money', tip_max_cents: 'money', ledger_card_fee_cents: 'money', birthday_credit_cents: 'money', distributor_rate_per_1000_cents: 'money',
  referral_percent_bp: 'percent', cancel_after_proof_refund_bp: 'percent', ledger_card_fee_bps: 'percent', ledger_print_share_bp: 'percent', tax_rate_bp: 'percent', tip_sales_share_bp: 'percent', discount_cap_bp: 'percent', route_doors_over_bp: 'percent',
  tip_percents_bp: 'percents', bundle_tiers: 'tiers', reward_tiers: 'tiers', late_booking_tiers: 'late', game_prizes: 'prizes', social: 'plan', scan_blocked_hosts: 'lines'
};
const LABEL: Record<string, string> = {
  referral_flat_cents: 'Referral partner fee per delivered and paid slot (new partners start with it)',
  referral_percent_bp: 'Referral partner share, when an Admin picks a percentage',
  cancel_after_proof_refund_bp: 'Refund on a cancellation after the proof is approved: the distribution part of what was paid',
  ledger_card_fee_bps: 'Accounting: card processing fee booked on each card payment, as a percent',
  ledger_card_fee_cents: 'Accounting: fixed card processing fee booked on each card payment',
  ledger_print_share_bp: 'Accounting: the part of a slot price booked as printing revenue (the rest is distribution)',
  refund_finance_limit_cents: 'Refunds above this amount wait for an Admin approval',
  tax_rate_bp: 'Sales tax (HST) on slot bookings',
  gift_cards_on: 'Gift cards are on sale on the website and in the app. Off, nobody sees them, and a card that was sold still works',
  gift_min_cents: 'Smallest gift card',
  gift_max_cents: 'Largest gift card',
  tip_max_cents: 'Largest tip',
  tip_min_cents: 'Smallest tip',
  tip_percents_bp: 'Tip choices, of the slot price before HST',
  tip_sales_share_bp: 'Share of a tip for the salesperson (the distributors get the rest)',
  bundle_tiers: 'Bundle saving by the number of slots in one campaign',
  price_drop_max_pct: 'Largest price cut staff give alone, in percent. More than this below the estimate or the price of a slot needs an Admin',
  discount_cap_bp: 'Most a quote can be lowered by the bundle saving and a promo code together',
  late_booking_tiers: 'Late booking: extra by the number of days left before the run',
  reward_tiers: 'Repeat advertiser saving by paid slots in the last 12 months (30% at most)',
  birthday_credit_cents: 'Rewards: the birthday credit ($0 for none)',
  distributor_rate_per_1000_cents: 'Distributor pay per 1,000 doors delivered (new distributors start with it)',
  route_doors_over_bp: 'How far the doors on a finished route may pass the plan',
  game_prizes: 'Prizes of the discount game',
  social: 'Content calendar: posts a week on each channel. Every post waits for a staff approval',
  scan_blocked_hosts: 'Web addresses a QR code may not lead to, with everything under them. Short links hide where they go'
};
const HINT: Partial<Record<Way, string>> = {
  percents: 'With a comma between them.',
  tiers: 'One step on each line: slots or more = saving.',
  late: 'One step on each line: days or fewer = extra.',
  prizes: 'One prize on each line: words = value, chance. A higher chance is drawn more often.',
  plan: 'One on each line. The plan day is the day of the month the next plan is written.',
  lines: 'One address on each line.'
};
const LONG: readonly Way[] = ['tiers', 'late', 'prizes', 'plan', 'lines'];

const pct = (bp: number): string => `${bp / 100}%`;
const usd = (c: number): string => `$${c % 100 === 0 ? c / 100 : (c / 100).toFixed(2)}`;
function toBp(s: string): number | null {
  const m = /^(\d{1,3}(?:\.\d{1,2})?)\s*%?$/.exec(s.trim());
  return m ? Math.round(Number(m[1]) * 100) : null;
}
function toCents(s: string): number | null {
  const t = amountText(s);
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
const rows = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean);
/** "words = value", split at the last sign, so the words may hold one. */
function pair(s: string): [string, string] | null {
  const i = s.lastIndexOf('=');
  return i > 0 ? [s.slice(0, i).trim(), s.slice(i + 1).trim()] : null;
}
const whole = (s: string, digits: number): number | null => (/^\d+$/.test(s) && s.length <= digits ? Number(s) : null);

export const hasWords = (key: string): boolean => Object.hasOwn(WAY, key);
export const settingLabel = (key: string, label: string): string => (Object.hasOwn(LABEL, key) ? LABEL[key]! : label);
export const settingHint = (key: string): string | null => (hasWords(key) ? (HINT[WAY[key]!] ?? null) : null);
export const manyLines = (key: string): boolean => hasWords(key) && LONG.includes(WAY[key]!);

interface Prize { label: string; weight: number; percent_bp?: number; amount_cents?: number }
interface Plan { enabled: boolean; per_week: Record<string, number>; plan_day: number }

/** The saved value as the text in its field. */
export function settingWords(key: string, v: unknown): string {
  switch (WAY[key]) {
    case 'money': return usd(Number(v));
    case 'percent': return pct(Number(v));
    case 'percents': return (v as number[]).map(pct).join(', ');
    case 'tiers':
    case 'late': return (v as Array<[number, number]>).map(([n, bp]) => `${n} = ${pct(bp)}`).join('\n');
    case 'prizes': return (v as Prize[]).map((p) => `${p.label} = ${p.percent_bp !== undefined ? pct(p.percent_bp) : usd(p.amount_cents ?? 0)}, ${p.weight}`).join('\n');
    case 'plan': {
      const p = v as Plan;
      return [`on = ${p.enabled ? 'yes' : 'no'}`, ...Object.entries(p.per_week).map(([c, n]) => `${c} = ${n}`), `plan day = ${p.plan_day}`].join('\n');
    }
    case 'lines': return (v as string[]).join('\n');
    default: return String(v ?? '');
  }
}

function readPrize(line: string): Prize | null {
  const p = pair(line), i = p ? p[1].lastIndexOf(',') : -1;
  if (!p || i < 1) return null;
  const amount = p[1].slice(0, i).trim(), weight = whole(p[1].slice(i + 1).trim(), 4);
  if (!weight) return null;
  if (amount.startsWith('$')) { const c = toCents(amount); return c ? { label: p[0], weight, amount_cents: c } : null; }
  const b = toBp(amount);
  return b ? { label: p[0], weight, percent_bp: b } : null;
}

function readPlan(list: string[]): { value: unknown } | { error: string } {
  const per: Record<string, number> = {};
  let on = '', day = 0;
  for (const l of list) {
    const p = pair(l);
    if (!p) return { error: 'Write one on each line, such as instagram = 3.' };
    const k = p[0].toLowerCase(), n = whole(p[1], 2);
    if (k === 'on') on = p[1].toLowerCase();
    else if (k === 'plan day') day = n ?? 0;
    else if (n === null) return { error: `${p[0]} needs a number of posts a week.` };
    else per[k] = n;
  }
  if (on !== 'yes' && on !== 'no') return { error: 'Keep the line "on = yes" or "on = no".' };
  if (day < 1 || day > 28) return { error: 'The plan day is a day of the month from 1 to 28.' };
  return { value: { enabled: on === 'yes', per_week: per, plan_day: day } };
}

/** The text of a field back to the value the setting holds, or what is wrong with it in one sentence. */
export function readWords(key: string, raw: string): { value: unknown } | { error: string } {
  const list = rows(raw);
  switch (WAY[key]) {
    case 'money': { const c = toCents(raw); return c === null ? { error: 'Write an amount in dollars, such as $25 or $25.50.' } : { value: c }; }
    case 'percent': { const b = toBp(raw); return b === null ? { error: 'Write a percent, such as 13% or 2.9%.' } : { value: b }; }
    case 'percents': { const b = raw.split(',').map(toBp); return b.some((x) => !x) ? { error: 'Write percents with a comma between them, such as 10%, 15%, 20%.' } : { value: b }; }
    case 'tiers':
    case 'late': {
      const out = list.map((l) => { const p = pair(l), n = p ? whole(p[0], 4) : null, b = p ? toBp(p[1]) : null; return n === null || b === null ? null : [n, b]; });
      return out.length === 0 || out.includes(null) ? { error: 'Write one step on each line, such as 3 = 10%.' } : { value: out };
    }
    case 'prizes': {
      const out = list.map(readPrize);
      return out.length === 0 || out.includes(null) ? { error: 'Write one prize on each line, such as 10% off your first run = 10%, 35.' } : { value: out };
    }
    case 'plan': return readPlan(list);
    case 'lines': {
      const bad = list.length === 0 || list.some((x) => !/^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(x));
      return bad ? { error: 'Write one web address on each line, such as example.com.' } : { value: list.map((x) => x.toLowerCase()) };
    }
    default: return { error: 'That setting is not edited here.' };
  }
}

/** An action name ends in what was done (todo_close): the word for it, before the thing it was done to. */
const DID: Record<string, string> = {
  act: 'Worked on', add: 'Added', approve: 'Approved', ask: 'Asked for', block: 'Blocked or unblocked', book: 'Booked', cancel: 'Cancelled', clear: 'Took down', close: 'Closed', connect: 'Connected',
  copy: 'Copied', decide: 'Decided on', delete: 'Deleted', disconnect: 'Disconnected', hold: 'Held back', image: 'Changed the picture of', link: 'Made a link for', manual: 'Recorded', merge: 'Merged',
  move: 'Moved', new: 'Started', note: 'Wrote a note on', paid: 'Marked as paid:', prepare: 'Prepared', publish: 'Published', quote: 'Quoted', read: 'Read', release: 'Released', remind: 'Sent a reminder about',
  remove: 'Removed', resolve: 'Closed', retry: 'Tried again:', review: 'Checked', save: 'Saved', send: 'Sent', sent: 'Marked as sent:', set: 'Changed', skip: 'Skipped', status: 'Changed the status of',
  take: 'Took', takedown: 'Took down', verify: 'Confirmed',
}
/** Things the code names in its own way. */
const THING: Record<string, string> = {
  advertiser: 'an advertiser', artwork: 'artwork', bank_lines: 'bank lines', change: 'an asked change', data_check: 'a detail to fix', etransfer: 'an e-Transfer', fee_evidence: 'the evidence of a fee',
  gsc: 'Search Console', landing: 'a campaign page', lens_settings: 'the page recording settings', page: 'a sales page', payment: 'a payment by hand', phone: 'a call', place: 'a neighbourhood', print_line: 'a line of a print order', promo: 'a promo code',
  release_seen: "What's new", sign_doc: 'a document to sign', social: 'a post', supplier: 'a print partner', supplier_bill: "a print partner's bill", terms: 'the terms', text: 'a text', thread: 'a conversation', todo: 'a To do', tracking: 'the scan counts', waitlist: 'somebody from a waitlist',
}
/** Names that do not read as "did a thing". */
const SAID: Record<string, string> = {
  promo_event_save: 'Planned or changed a sale or event email', promo_event_act: 'Approved or cancelled a sale or event email', phone_show: "Showed a customer's phone number",
  invoice_act: 'Sent, reminded, voided or copied an invoice', invoice_void: 'Voided an invoice', gift_act: 'Sent a gift card again or closed its order', gift_card_cancel: 'Closed a gift card order', side_payment: 'Recorded a payment on an invoice or a gift card', side_take_back: 'Took back a payment on an invoice or a gift card', side_refund_ask: 'Asked for a refund of an invoice or a gift card',
  inbox: 'Worked in the inbox', bank_receipt_settle: 'Settled an e-Transfer from the bank', bank_receipt_switch: 'Changed how e-Transfers are recorded', bank_receipt_record: 'Recorded an e-Transfer from the bank', bank_receipt_ignore: 'Closed an e-Transfer from the bank', payment_take_back: 'Took a payment back', payment_amount: 'Changed the amount of a payment', payment_move: 'Moved a payment to another slot', payment_fix: 'Put a payment right', etransfer_not_found: 'Told an advertiser that an e-Transfer did not work', lead_email_add: 'Added the email address of a lead', test_mark: 'Marked a request as a test, or as real again', lead_deliver: 'Answered somebody who wants to deliver',
  booking_info_ask: 'Asked an advertiser for more information', booking_decline: 'Declined a request or withdrew a quote', change_offer: 'Proposed a new run date', change_offer_withdraw: 'Took back a proposed run date', distributor_rate_keep: 'Took back a planned rate of a distributor',
  advertiser_person: 'Chose who writes to an advertiser', lead_no_call: 'Kept that a lead asked us not to call', incident_step: 'Moved a problem on', files_past_remove: 'Deleted order files past their date', program_terms_save: 'Saved the draft of the program terms', program_terms_publish: 'Published the program terms for distributors', booking_step_fix: 'Put a booking step right', distributor_doc_act: 'Answered a document of a distributor', distributor_doc_kind_save: 'Changed the documents we ask distributors for', outreach_add: 'Added people to the outreach list', outreach_act: 'Changed somebody on the outreach list', booking_price: 'Changed the price of a booked slot', booking_tell: 'Emailed a change to the advertiser', bug_report: 'Reported a problem', data_check_answer: 'Answered a detail to fix', data_check_remind_undo: 'Took back a reminder', distributor_bank_verify: "Confirmed a distributor's bank details", distributor_link: 'Made a private link for a distributor', distributor_first: 'Changed the first choice for routes', distributor_step_nudge: 'Reminded a distributor of their next step', sourcing_item_save: 'Saved something to compare prices for', sourcing_supplier_save: 'Saved a supplier', sourcing_quote_save: 'Saved a supplier price', sourcing_quote_confirm: 'Confirmed a supplier price', sourcing_quote_aside: 'Set a supplier price aside', lead_email: 'Emailed a lead', ledger_entry: 'Added a line in Accounting', ledger_period: 'Closed or opened a month in Accounting', notify_save: 'Changed their alert choices', lead_outcome: 'Said how a call with a lead went', lead_request: 'Made a slot request from a lead',
  page_domain: 'Changed the address of a sales page', page_plan: 'Changed the plan of a sales page', page_settings: 'Changed the settings of sales pages', payout_switch: 'Switched payouts on or off', payout_airwallex_checked: 'Checked a payout at Airwallex', plan_grant: 'Gave a page plan', plan_grant_end: 'Ended a given page plan',
  expense_add: 'Recorded an expense', expense_void: 'Took an expense back', expense_receipt_set: 'Added a receipt', expense_plan_end: 'Ended a subscription', expense_paid_back: 'Recorded an expense as paid back',
  statement_approve: 'Approved a monthly statement', payout_run_act: 'Changed the payout run', payout_run_approve: 'Approved a payout run',
  release_seen_mark: "Read What's new", referral_booking_credit: 'Credited a booking to a referral partner', route_photo_share: 'Showed or hid a route photo', run_photo_add: 'Added a delivery photo to a run', run_photo_remove: 'Removed a delivery photo from a run', run_photo_share: 'Showed or hid a delivery photo of a run', scan_link: 'Opened a counted code', staff_active: "Changed a staff member's access", terms_accept: 'Accepted the staff terms', tip_no_distributor: 'Set a tip that has no distributor', tip_staff_paid: 'Marked as paid: a tip',
  sign_in: 'Signed in', staff_app_sign_in: 'Signed in to the app', staff_app_sign_out: 'Signed out of the app', staff_app_sign_in_refused: 'Was refused in the app', view_as_advertiser: 'Looked at the site as an advertiser', web_push: 'Changed alerts on this browser',
}

/** One audit line in plain words: what was done, without ids or the name of the door it went through. */
export function auditWords(action: string, subject: string | null): string {
  const spaced = (s: string): string => s.replace(/[._]/g, ' ').trim();
  const isId = subject !== null && (/^[0-9a-f-]{36}$/i.test(subject) || /^\d+$/.test(subject));
  const byDoor = action.endsWith('_do') && !!subject && !isId, name = (byDoor ? subject : action).replace(/\./g, '_');
  const cut = name.lastIndexOf('_'), did = DID[name.slice(cut + 1)], key = name.slice(0, cut), noun = spaced(key);
  const words = SAID[name] ?? (cut > 0 && did ? `${did} ${THING[key] ?? `${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`}` : spaced(name));
  const about = !byDoor && subject && !isId && !SAID[name] ? `, ${spaced(subject)}` : '';
  return words.charAt(0).toUpperCase() + words.slice(1) + about;
}

/** Who did it: an investor signs in by a link, and the log keeps only an id for them. */
export const auditWho = (by: string): string => (by.startsWith('investor:') ? 'An investor' : by);
