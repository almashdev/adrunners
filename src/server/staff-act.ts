import 'server-only';
import { revalidatePath } from 'next/cache';
import { e164 } from '@almash/kit/comms';
import { HUB_UNAVAILABLE_MESSAGE, type MoneyDecision } from '@almash/kit/sso';
import { amountText } from '@almash/kit/native-app/typing';
import { payments, refundSent } from '@/integrations/payments';
import { parseBankLines } from '@/lib/bank-lines';
import { Refusal, rpc } from './db';
import { sendMail } from './mail';
import { dropRemovedFiles } from './files-past';
import { publishProgramTerms } from './program-terms';
import { door, type DoorCall, type DoorStaff } from './staff';
import { readWords } from '@/features/staff/setting-words';
import { sameShape } from '@/server/setting-shape';

// The staff writes, shared by the site's form actions (src/server/actions/staff.ts, recon.ts) and the native app
// (POST /api/m/v1/staff/do, src/server/mobile/staff.ts), so a rule lives in one place.
// Every staff write goes through one action and then through the door. The action names here are the only ones a
// form can ask for; the database decides who may do what and says no in plain words.
export const ACTIONS: Record<string, { call: DoorCall; fields: readonly string[]; numbers?: readonly string[] }> = {
  booking_move: { call: 'staff_do', fields: ['id', 'to', 'rest_owed'] },
  booking_set: { call: 'staff_do', fields: ['id', 'run_id', 'industry_id', 'artwork_status', 'artwork_note', 'estimate_cents', 'assignee_staff_id', 'tell'] },
  booking_note: { call: 'staff_do', fields: ['id', 'note'] },
  booking_quote: { call: 'staff_do', fields: ['id', 'amount', 'note', 'tell'] },
  booking_info_ask: { call: 'staff_do', fields: ['id', 'note'] },
  booking_decline: { call: 'staff_do', fields: ['id', 'reason'] },
  change_offer: { call: 'staff_do', fields: ['id', 'run_id', 'note'] },
  change_offer_withdraw: { call: 'staff_do', fields: ['id'] },
  booking_price: { call: 'staff_do', fields: ['id', 'amount', 'reason', 'tell'] },
  booking_tell: { call: 'staff_do', fields: ['id'] },
  proof_send: { call: 'staff_do', fields: ['id', 'note'] },
  payment_manual: { call: 'staff_do', fields: ['id', 'amount', 'method', 'note', 'anyway'] },
  held_payment_book: { call: 'staff_do', fields: ['id'] },
  tip_manual: { call: 'staff_do', fields: ['id', 'amount', 'method', 'note', 'anyway'] },
  tip_no_distributor: { call: 'staff_do', fields: ['id'] },
  tip_staff_paid: { call: 'admin_do', fields: ['id', 'amount_cents', 'method', 'reference', 'paid_on'] },
  refund_sent: { call: 'admin_do', fields: ['id', 'method', 'reference'] },
  change_decide: { call: 'staff_do', fields: ['id', 'approve', 'answer', 'amount', 'refund'] },
  booking_copy: { call: 'staff_do', fields: ['id', 'area_id', 'run_id', 'slot_type'] },
  promo_save: { call: 'admin_do', fields: ['id', 'active', 'code', 'label', 'percent', 'amount', 'ends', 'max_uses', 'first_run_only'] },
  promo_event_save: { call: 'staff_do', fields: ['id', 'kind', 'name', 'subject', 'message', 'send_on', 'percent', 'most', 'valid_days'] },
  promo_event_act: { call: 'staff_do', fields: ['id', 'what', 'version'] },
  phone_show: { call: 'staff_do', fields: ['kind', 'id'] },
  tracking_set: { call: 'staff_do', fields: ['id', 'url', 'target'] },
  landing_move: { call: 'staff_do', fields: ['id', 'to', 'note'] },
  waitlist_remove: { call: 'staff_do', fields: ['id'] },
  lead_status: { call: 'staff_do', fields: ['id', 'to'] },
  lead_deliver: { call: 'ops_do', fields: ['id', 'what', 'reason'] },
  call_link_send: { call: 'staff_do', fields: ['id'] },
  call_act: { call: 'staff_do', fields: ['id', 'what', 'reason'] },
  call_hours_set: { call: 'staff_do', fields: ['minutes', 'off', ...[1, 2, 3, 4, 5, 6, 7].flatMap((i) => [`d${i}_from`, `d${i}_to`])] },
  lead_take: { call: 'staff_do', fields: ['id'] },
  lead_email_add: { call: 'staff_do', fields: ['id', 'email'] },
  distributor_doc_act: { call: 'ops_do', fields: ['id', 'what', 'ends_on', 'reason'] },
  distributor_doc_kind_save: { call: 'ops_do', fields: ['id', 'name', 'hint', 'needs_end', 'active'] },
  outreach_add: { call: 'ops_do', fields: ['kind', 'source', 'published', 'list', 'note'] },
  outreach_act: { call: 'ops_do', fields: ['id', 'what', 'kind', 'subject', 'body', 'note'] },
  lead_no_call: { call: 'staff_do', fields: ['id', 'on'] },
  lead_outcome: { call: 'staff_do', fields: ['id', 'result', 'again', 'lost_why', 'note'] },
  lead_request: { call: 'staff_do', fields: ['id', 'area'] },
  todo_close: { call: 'staff_do', fields: ['id'] },
  data_check_answer: { call: 'staff_do', fields: ['key', 'subject_id', 'answer', 'reason'] },
  todo_add: { call: 'staff_do', fields: ['title', 'due'] },
  alert_read: { call: 'staff_do', fields: ['id', 'ids'] },
  run_move: { call: 'ops_do', fields: ['id', 'to', 'anyway'] },
  run_add: { call: 'ops_do', fields: ['area_id', 'run_date', 'capacity', 'anyway'] },
  run_date_set: { call: 'ops_do', fields: ['id', 'run_date', 'reason', 'anyway'] },
  run_skip: { call: 'ops_do', fields: ['id', 'to_run', 'reason'] },
  supplier_save: { call: 'ops_do', fields: ['id', 'name', 'contact_name', 'email', 'phone', 'price_notes', 'charges_hst', 'terms_days', 'status'] },
  print_order_new: { call: 'ops_do', fields: ['run_id', 'supplier_id'] },
  print_order_save: { call: 'ops_do', fields: ['id', 'supplier_id', 'paper', 'due_on', 'deliver_to', 'note'] },
  print_line_set: { call: 'ops_do', fields: ['id', 'quantity'] },
  print_order_act: { call: 'ops_do', fields: ['id', 'what', 'note', 'anyway', 'cost_cents'] },
  supplier_bill_paid: { call: 'admin_do', fields: ['id', 'method', 'reference', 'paid_on'] },
  run_set: { call: 'ops_do', fields: ['id', 'capacity', 'notes'] },
  setting_set: { call: 'admin_do', fields: ['key', 'value'] },
  rate_set: { call: 'admin_do', fields: ['kind', 'key', 'value'] },
  area_set: { call: 'admin_do', fields: ['id', 'dist_mult', 'households', 'dwellings_houses', 'data_source', 'active'] },
  page_publish: { call: 'staff_do', fields: ['live'] },
  page_takedown: { call: 'admin_do', fields: ['id', 'on', 'reason'] },
  plan_grant: { call: 'admin_do', fields: ['id', 'until', 'note'] },
  plan_grant_end: { call: 'admin_do', fields: ['id'] },
  page_settings: { call: 'admin_do', fields: ['price', 'items', 'ref_days', 'plans_on', 'pages_on', 'reserved', 'blocked_words'] },
  staff_active: { call: 'admin_do', fields: ['id', 'active'] },
  text_send: { call: 'staff_do', fields: ['thread', 'phone', 'body'] },
  thread_read: { call: 'staff_do', fields: ['id'] },
  phone_note: { call: 'staff_do', fields: ['thread', 'body', 'call'] },
  review_set: { call: 'admin_do', fields: ['id', 'status'] },
  incident_add: { call: 'staff_do', fields: ['kind', 'body', 'number'] },
  files_past_remove: { call: 'admin_do', fields: ['lines', 'sure'] },
  program_terms_save: { call: 'admin_do', fields: ['body'] },
  program_terms_publish: { call: 'admin_do', fields: [] },
  booking_step_fix: { call: 'ops_do', fields: ['id', 'what', 'step', 'on', 'reason', 'tell'] },
  incident_step: { call: 'ops_do', fields: ['id', 'stage', 'note', 'tell_advertiser', 'tell_distributor', 'distributor_id'] },
  incident_resolve: { call: 'staff_do', fields: ['id', 'resolution', 'answer'] },
  gsc_disconnect: { call: 'admin_do', fields: [] },
  advertiser_block: { call: 'admin_do', fields: ['id', 'blocked'] },
  ledger_entry: { call: 'staff_do', fields: ['posted_on', 'memo', 'ref', 'action', 'id', ...[1, 2, 3, 4].flatMap((i) => [`account_${i}`, `debit_${i}`, `credit_${i}`])] },
  ledger_period: { call: 'staff_do', fields: ['month', 'action'] },
  social_act: { call: 'staff_do', fields: ['what', 'id', 'month', 'caption', 'note', 'url'] },
  fee_evidence_act: { call: 'staff_do', fields: ['what', 'id', 'note'] },
  test_mark: { call: 'admin_do', fields: ['kind', 'id', 'on'] },
  lead_merge: { call: 'staff_do', fields: ['id', 'into'] },
  advertiser_merge: { call: 'admin_do', fields: ['from', 'into', 'confirm'] },
  place_set: { call: 'admin_do', fields: ['slug', 'area_id', 'population', 'lat', 'lng', 'facts_source'] },
  referral_partner_save: { call: 'staff_do', fields: ['id', 'kind', 'business_name', 'contact_name', 'email', 'phone', 'city', 'payout_method', 'payout_email', 'rate_kind', 'flat', 'percent', 'staff_note'] },
  referral_partner_decide: { call: 'admin_do', fields: ['id', 'to', 'reason'] },
  referral_partner_link: { call: 'admin_do', fields: ['id'] },
  referral_booking_credit: { call: 'staff_do', fields: ['id', 'number', 'code'] },
  referral_earning_act: { call: 'staff_do', fields: ['id', 'what', 'reason'] },
  referral_payout_prepare: { call: 'staff_do', fields: ['id', 'note'] },
  referral_payout_paid: { call: 'admin_do', fields: ['id', 'method', 'reference', 'paid_on'] },
  referral_payout_cancel: { call: 'staff_do', fields: ['id', 'note'] },
  distributor_save: { call: 'ops_do', fields: ['id', 'name', 'email', 'phone', 'status', 'rate', 'rate_from', 'payout_method', 'payout_email', 'note'] },
  distributor_rate_keep: { call: 'admin_do', fields: ['id'] },
  advertiser_person: { call: 'staff_do', fields: ['id', 'on'] },
  distributor_first: { call: 'admin_do', fields: ['id', 'on'] },
  distributor_step_nudge: { call: 'ops_do', fields: ['id'] },
  distributor_link: { call: 'admin_do', fields: ['id'] },
  distributor_drop_add: { call: 'ops_do', fields: ['distributor_id', 'run_id', 'drop_on', 'doors', 'proof'] },
  distributor_drop_act: { call: 'ops_do', fields: ['id', 'what', 'reason'] },
  route_save: { call: 'ops_do', fields: ['id', 'run_id', 'name', 'hood', 'instructions', 'streets', 'doors_planned', 'due_from', 'due_to', 'distributor_id'] },
  route_cancel: { call: 'ops_do', fields: ['id'] },
  route_review: { call: 'ops_do', fields: ['id', 'what', 'reason'] },
  run_photo_share: { call: 'ops_do', fields: ['id', 'on'] },
  route_photo_share: { call: 'ops_do', fields: ['id', 'on'] },
  distributor_payout_prepare: { call: 'staff_do', fields: ['id', 'note'] },
  statement_approve: { call: 'staff_do', fields: ['id', 'closing_cents'] },   // 0207
  expense_add: { call: 'staff_do', fields: ['supplier', 'account', 'amount', 'tax', 'spent_on', 'paid_by', 'pay_back', 'monthly', 'anyway', 'note'] },   // 0209
  expense_void: { call: 'staff_do', fields: ['id', 'reason'] },
  expense_plan_end: { call: 'staff_do', fields: ['id'] },
  expense_paid_back: { call: 'admin_do', fields: ['id', 'method', 'reference', 'paid_on'] },
  payout_run_act: { call: 'staff_do', fields: ['what', 'kind', 'id'] },   // 0208
  payout_run_approve: { call: 'admin_do', fields: ['amount_cents'] },
  distributor_payout_paid: { call: 'admin_do', fields: ['id', 'method', 'reference', 'paid_on'] },
  distributor_payout_approve: { call: 'admin_do', fields: ['id'] },
  distributor_bank_verify: { call: 'admin_do', fields: ['id'] },
  payout_switch: { call: 'admin_do', fields: ['on'] },
  distributor_payout_cancel: { call: 'staff_do', fields: ['id', 'note', 'checked'] },
  bank_line_act: { call: 'staff_do', fields: ['id', 'what', 'pick', 'note'] },
  etransfer_act: { call: 'staff_do', fields: ['id', 'booking', 'what', 'amount', 'note', 'reason', 'anyway'] },
  // the bank's e-Transfer emails, and a payment put right (0184)
  bank_receipt_settle: { call: 'staff_do', fields: ['id', 'do', 'item', 'note', 'payment', 'anyway'] },
  bank_receipt_switch: { call: 'staff_do', fields: ['on'] },
  payment_fix: { call: 'staff_do', fields: ['payment_id', 'do', 'amount', 'to', 'reason'] },
  // invoices to anyone and gift cards (0196); `ref` is INV-1001 or GIFT-1001
  invoice_save: { call: 'staff_do', fields: ['id', 'bill_to', 'contact_name', 'email', 'address', 'note', 'due_on', 'lines', 'send'] },
  invoice_act: { call: 'staff_do', fields: ['id', 'what', 'reason'] },
  gift_act: { call: 'staff_do', fields: ['id', 'what', 'to_email', 'reason'] },
  side_payment: { call: 'staff_do', fields: ['ref', 'amount', 'method', 'note', 'anyway'] },
  side_take_back: { call: 'staff_do', fields: ['payment_id', 'reason'] }
};

/** Money approved, sent or recorded (almash REQ-097): each of these needs the second sign-in step from the last 15 minutes.
 *  Who may do them is the database's rule (app.door); this only asks the person at the keyboard to prove it is still them. */
export const MONEY_ACTIONS: ReadonlySet<string> = new Set(['refund_ask', 'refund_decide', 'refund_retry', 'refund_sent', 'payment_manual', 'etransfer_act', 'bank_receipt_settle', 'bank_receipt_switch', 'payment_fix', 'held_payment_book', 'tip_manual', 'tip_no_distributor', 'tip_staff_paid',
  'distributor_rate_keep', 'distributor_payout_approve', 'distributor_payout_paid', 'payout_run_approve', 'expense_paid_back', 'distributor_bank_verify', 'payout_switch', 'referral_earning_act', 'referral_payout_paid', 'supplier_bill_paid', 'side_payment', 'side_take_back']);
/** Saving a distributor or a partner is a money action only when it changes where or how much they are paid. */
const PAYEES: Record<string, { read: string; key: string }> = { distributor_save: { read: 'distributor', key: 'distributor' }, referral_partner_save: { read: 'referral_partner', key: 'partner' } };
async function payChanges(staff: DoorStaff, name: string, p: Record<string, unknown>): Promise<boolean> {
  const spec = PAYEES[name];
  if (!spec || !p.id) return false;
  const now = (await door<Record<string, Record<string, unknown>>>(staff, 'staff_read', spec.read, { id: p.id }))[spec.key] ?? {};
  const text = (v: unknown) => String(v ?? '').trim().toLowerCase();
  const cents = (k: string, col: string) => !!text(p[k]) && Math.round(Number(p[k]) * 100) !== Number(now[col]);
  return (!!text(p.payout_method) && text(p.payout_method) !== text(now.payout_method)) || ('payout_email' in p && text(p.payout_email) !== text(now.payout_email))
    || (!!text(p.rate_kind) && text(p.rate_kind) !== text(now.rate_kind)) || cents('rate', 'rate_per_1000_cents') || cents('flat', 'flat_cents') || cents('percent', 'rate_bp');
}

/** `stepUp`: refused only because the second step is older than 15 minutes; the screen offers it with a button. */
export interface ActState { ok: boolean; message: string; stepUp?: true }
export type ActStaff = DoorStaff & { money: MoneyDecision };
export const STEP_UP_MESSAGE = 'Money needs your second sign-in step from the last 15 minutes. Nothing was saved. Confirm it is you, then press the button here again.';
/** The refusal for a money action, or null when it may go on. */
export function moneyStop(d: MoneyDecision): ActState | null {
  if (d.allowed) return null;
  if (d.reason === 'step_up') return { ok: false, message: STEP_UP_MESSAGE, stepUp: true };
  return { ok: false, message: d.reason === 'demo' ? 'The demo sign-in cannot move money.' : HUB_UNAVAILABLE_MESSAGE };
}
/** One value of a form field (FormData or the app's JSON body). */
export type Fields = { has(k: string): boolean; get(k: string): unknown };

/** The fields that hold dollars or a percentage: "$1,250" and "12,50" are read before the database sees them. */
const AMOUNTS = /^(amount|tax|refund|rate|flat|percent|price|most|estimate_cents|(debit|credit)_\d+)$/;
/** A form action by name (`_action`), for a staff member who is signed in. */
export async function runAct(staff: ActStaff, name: string, form: Fields): Promise<ActState> {
  // own keys only: a name such as "constructor" is not an action
  const spec = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : undefined;
  if (!spec) return { ok: false, message: 'That action is not available.' };
  if (name === 'program_terms_publish') return publishProgramTerms(staff);
  const p: Record<string, unknown> = {};
  for (const f of spec.fields) if (form.has(f)) p[f] = AMOUNTS.test(f) ? amountText(String(form.get(f) ?? '').slice(0, 40)) : String(form.get(f) ?? '').slice(0, f === 'lines' ? 12_000 : name === 'program_terms_save' ? 20_001 : 4000);
  // "Tell the customer by email" without its tick: a form sends nothing for an empty box
  if (form.has('tell_shown') && !form.has('tell')) p.tell = 'false';
  const stop = moneyStop(staff.money);
  if (stop) {
    // matching a bank line to a reported e-Transfer records the payment; these settings say where money is sent and who may refund it
    if ((name === 'bank_line_act' && String(p.pick ?? '').startsWith('etransfer:')) || (name === 'setting_set' && ['etransfer_email', 'refund_finance_limit_cents'].includes(String(p.key)))) return stop;
    try { if (MONEY_ACTIONS.has(name) || (await payChanges(staff, name, p))) return stop; }
    catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
  }
  if (name === 'booking_set' && typeof p.estimate_cents === 'string') {
    const dollars = Number(p.estimate_cents);
    if (!Number.isFinite(dollars) || dollars < 0) return { ok: false, message: 'The price must be a number of dollars.' };
    p.estimate_cents = String(Math.round(dollars * 100));
  }
  if (name === 'text_send' && typeof p.phone === 'string') {
    const n = e164(p.phone);
    if (!n) return { ok: false, message: 'That phone number does not look right.' };
    p.phone = n;
  }
  if (name === 'setting_set') {
    // the value keeps the type the setting already has; the database refuses a change of type
    const raw = String(p.value ?? ''), kind = String(form.get('_kind') ?? 'string');
    p.value = kind === 'list' ? raw.split(',').map((x) => Number(x.trim() || NaN)) : kind === 'number' ? Number(raw) : kind === 'boolean' ? raw === 'true' : raw;
    if (kind === 'words') { const r = readWords(String(p.key), raw); if ('error' in r) return { ok: false, message: r.error }; p.value = r.value; }
    if (kind === 'number' && (!raw.trim() || !Number.isFinite(p.value as number))) return { ok: false, message: 'That setting needs a number.' };
    if (kind === 'list' && !(p.value as number[]).every((x) => Number.isInteger(x) && x > 0)) return { ok: false, message: 'Write whole numbers with a comma between them.' };
    if (kind === 'object') {
      // a list or a group of values: it must read as JSON and keep the form it has now
      try { p.value = JSON.parse(raw); } catch { return { ok: false, message: 'That list does not read. Check the brackets, commas and quotes.' }; }
      try {
        const old = (await door<{ settings: Array<{ key: string; value: unknown }> }>(staff, 'admin_read', 'settings')).settings.find((x) => x.key === p.key);
        if (!old || !sameShape(old.value, p.value)) return { ok: false, message: 'Keep the same form as before: the same number of values in each line and the same names.' };
      } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
    }
  }
  try {
    const out = await door<{ mail?: unknown } | null>(staff, spec.call, name, p);
    revalidatePath('/staff', 'layout');
    if (name === 'files_past_remove') await dropRemovedFiles().catch(() => undefined);   // what the storage does not let go of now, the tick tries again
    // a partner or distributor email the write asked for (0055, 0056); the write stands even when queueing fails
    if (out && typeof out === 'object' && 'mail' in out && !(await sendMail(out.mail))) return { ok: true, message: 'Saved. The email did not queue: send a new link from this page.' };
    if (out && typeof out === 'object' && (out as { quiet?: unknown }).quiet === true) return { ok: true, message: 'Saved. No email went out. You can send it later from Quote and payment.' };
    if (out && typeof out === 'object' && typeof (out as { message?: unknown }).message === 'string') return { ok: true, message: (out as { message: string }).message };
    const told = out && typeof out === 'object' && 'told' in out ? Number((out as { told: unknown }).told) : 0;
    return { ok: true, message: told > 0 ? `Saved. ${told === 1 ? '1 advertiser is' : `${told} advertisers are`} told by email.` : 'Saved.' };
  } catch (e) {
    return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' };
  }
}

/** A lost connection, a timeout or a fault on the provider's side: nobody knows what happened to the request. */
export const noAnswer = (e: unknown): boolean => {
  const x = e as { name?: string; status?: number } | null, s = x?.status;
  return typeof s === 'number' ? s >= 500 || s === 408 || s === 409 || s === 429 : ['TypeError', 'AbortError', 'TimeoutError'].includes(x?.name ?? '');
};
interface Ready { ready: boolean; declined?: boolean; by_hand?: boolean; /** back on the gift card it was paid with (0196) */ to_card?: boolean; ask_id?: string; intent_id?: string | null; charge_id?: string | null; amount_cents?: number; number?: string; key?: string }

/** Refunds: Finance or an Admin asks (within the Finance limit it goes at once); above the limit an Admin who did not
 *  ask approves. The database decides who may and how much; then the processor is asked and its answer recorded. */
export async function runRefund(staff: ActStaff, form: Fields): Promise<ActState> {
  const stop = moneyStop(staff.money);
  if (stop) return stop;
  const act = String(form.get('_action') ?? ''), decide = act === 'refund_decide', again = act === 'refund_retry', side = act === 'side_refund_ask';
  const p = again ? { id: String(form.get('id') ?? '') } : decide ? { id: String(form.get('id') ?? ''), approve: form.get('approve') === 'true', amount_cents: String(form.get('amount_cents') ?? '').slice(0, 12) }
    : { ...(side ? { ref: String(form.get('ref') ?? '').slice(0, 40) } : { id: String(form.get('id') ?? '') }), amount: amountText(String(form.get('amount') ?? '').slice(0, 20)), reason: String(form.get('reason') ?? '').slice(0, 500), payment_id: String(form.get('payment_id') ?? '').slice(0, 36), tip_id: String(form.get('tip_id') ?? '').slice(0, 36) };
  let r: Ready;
  try { r = await door<Ready>(staff, decide ? 'admin_do' : 'staff_do', decide ? 'refund_decide' : again ? 'refund_retry' : side ? 'side_refund_ask' : 'refund_ask', p); }
  catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
  revalidatePath('/staff', 'layout');
  if (!r.ready) return { ok: true, message: r.declined ? 'Refund declined.' : r.to_card ? 'The money is back on the gift card.' : r.by_hand ? 'This was paid by hand, so an Admin sends the money back and records it here. The To do is made.' : side ? 'The refund waits for an Admin under Approvals.' : 'Above the Finance limit: the refund waits for an Admin approval.' };
  const refused = async (why: string): Promise<ActState> => {
    await rpc('refund_result', { p: { id: r.ask_id, ok: false, error: why } }).catch(() => undefined);
    return { ok: false, message: 'The payment provider refused the refund. Nothing was refunded.' };
  };
  const unsure = { ok: false, message: 'The payment provider did not answer, so this refund may have gone out. Press Try the refund again: it is never made twice.' };
  let out: Awaited<ReturnType<ReturnType<typeof payments>['adapter']['refund']>>;
  // a second try first looks for the first one at the provider: a used request id can be answered with a refusal
  const sent = again ? await refundSent(r.intent_id, r.ask_id, r.amount_cents ?? 0) : 'none';
  const LOOK = { ok: false, message: 'This refund may have gone out the first time. Look at the payment in Airwallex: this page updates by itself when Airwallex reports the refund.' };
  if (sent === 'unknown') return LOOK;
  try { out = sent !== 'none' ? sent : await payments().adapter.refund({ paymentIntentId: r.intent_id ?? null, chargeId: r.charge_id ?? null, amountCents: r.amount_cents ?? 0, idempotencyKey: r.key ?? `refund:${r.ask_id}`, metadata: { reference: r.number ?? '', refund_ask_id: r.ask_id ?? '' } }); }
  catch (e) {
    // no answer is not a refusal: the money may be on its way, so the ask stays open and is sent again with the same key. On a
    // second try a refusal made here and not by the provider ("greater than the charge") can mean that the first one went out.
    if (noAnswer(e)) return unsure;
    const x = e as { status?: unknown; code?: unknown } | null;
    if (again && (typeof x?.status !== 'number' || x.code === 'duplicate_request')) return LOOK;
    return refused('The payment provider refused it.');
  }
  if (out.status === 'failed' || out.status === 'canceled') return refused(out.failureReason ?? 'The payment provider refused it.');
  // the provider has it: a fault on our side now must not read as a refusal (its webhook records the refund as well)
  try { await rpc('refund_event', { p: { refund_id: out.id, status: out.status, amount: out.amountCents, intent_id: r.intent_id ?? null, charge_id: r.charge_id ?? null, ask_id: r.ask_id ?? null } }); }
  catch { return { ok: true, message: 'Refund sent. This page shows it in a few minutes.' }; }
  revalidatePath('/staff', 'layout');
  return { ok: true, message: out.status === 'succeeded' ? 'Refund sent. They are emailed.' : 'Refund sent. It waits for the bank, and this page updates when it goes through.' };
}

/** Paste bank statement lines (0057): read here, matched by the database. A row that cannot be read stops the paste. */
export async function runBankPaste(staff: ActStaff, text: string): Promise<ActState> {
  const stop = moneyStop(staff.money);   // a line that names a reported e-Transfer records its payment
  if (stop) return stop;
  const { lines, problems } = parseBankLines(text.slice(0, 100_000));
  if (problems.length) return { ok: false, message: `${problems.slice(0, 3).join(' ')} Nothing was added.` };
  if (!lines.length) return { ok: false, message: 'Paste at least one bank line.' };
  try {
    const r = await door<{ added: number; skipped: number; matched: number }>(staff, 'staff_do', 'bank_lines_add', { lines });
    revalidatePath('/staff', 'layout');
    return { ok: true, message: `${r.added} added, ${r.matched} matched at once${r.skipped ? `, ${r.skipped} already pasted before` : ''}.` };
  } catch (e) {
    return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' };
  }
}
