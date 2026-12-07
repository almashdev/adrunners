'use server';

import { revalidatePath } from 'next/cache';
import { e164, requestHubCall } from '@almash/kit/comms';
import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { payments } from '@/integrations/payments';
import { Refusal, rpc } from '../db';
import { sendMail } from '../mail';
import { currentStaff, door, type DoorCall } from '../staff';

// Every staff write goes through one action and then through the door. The action names here are the only ones a
// form can ask for; the database decides who may do what and says no in plain words.
const ACTIONS: Record<string, { call: DoorCall; fields: readonly string[]; numbers?: readonly string[] }> = {
  booking_move: { call: 'staff_do', fields: ['id', 'to'] },
  booking_set: { call: 'staff_do', fields: ['id', 'run_id', 'industry_id', 'artwork_status', 'artwork_note', 'estimate_cents'] },
  booking_note: { call: 'staff_do', fields: ['id', 'note'] },
  booking_quote: { call: 'staff_do', fields: ['id', 'amount', 'note'] },
  proof_send: { call: 'staff_do', fields: ['id', 'note'] },
  payment_manual: { call: 'staff_do', fields: ['id', 'amount', 'method', 'note'] },
  change_decide: { call: 'staff_do', fields: ['id', 'approve', 'answer', 'amount', 'refund'] },
  booking_copy: { call: 'staff_do', fields: ['id', 'area_id', 'run_id', 'slot_type'] },
  promo_save: { call: 'admin_do', fields: ['id', 'active', 'code', 'label', 'percent', 'amount', 'ends', 'max_uses', 'first_run_only'] },
  lead_status: { call: 'staff_do', fields: ['id', 'to'] },
  lead_take: { call: 'staff_do', fields: ['id'] },
  todo_close: { call: 'staff_do', fields: ['id'] },
  todo_add: { call: 'staff_do', fields: ['title', 'due'] },
  alert_read: { call: 'staff_do', fields: ['id'] },
  run_move: { call: 'ops_do', fields: ['id', 'to'] },
  run_set: { call: 'ops_do', fields: ['id', 'capacity', 'notes'] },
  setting_set: { call: 'admin_do', fields: ['key', 'value'] },
  rate_set: { call: 'admin_do', fields: ['kind', 'key', 'value'] },
  area_set: { call: 'admin_do', fields: ['id', 'dist_mult', 'households', 'dwellings_houses', 'data_source', 'active'] },
  staff_active: { call: 'admin_do', fields: ['id', 'active'] },
  text_send: { call: 'staff_do', fields: ['thread', 'phone', 'body'] },
  thread_read: { call: 'staff_do', fields: ['id'] },
  phone_note: { call: 'staff_do', fields: ['thread', 'body', 'call'] },
  bug_report: { call: 'staff_do', fields: ['page', 'body'] },
  review_set: { call: 'admin_do', fields: ['id', 'status'] },
  incident_add: { call: 'staff_do', fields: ['kind', 'body', 'number'] },
  incident_resolve: { call: 'staff_do', fields: ['id', 'resolution'] },
  bug_close: { call: 'admin_do', fields: ['id', 'to'] },
  gsc_disconnect: { call: 'admin_do', fields: [] },
  advertiser_block: { call: 'admin_do', fields: ['id', 'blocked'] },
  ledger_entry: { call: 'staff_do', fields: ['posted_on', 'memo', 'ref', 'action', 'id', ...[1, 2, 3, 4].flatMap((i) => [`account_${i}`, `debit_${i}`, `credit_${i}`])] },
  ledger_period: { call: 'staff_do', fields: ['month', 'action'] },
  social_act: { call: 'staff_do', fields: ['what', 'id', 'month', 'caption', 'note'] },
  fee_evidence_act: { call: 'staff_do', fields: ['what', 'id', 'note'] },
  lead_merge: { call: 'staff_do', fields: ['id', 'into'] },
  advertiser_merge: { call: 'admin_do', fields: ['from', 'into'] },
  place_set: { call: 'admin_do', fields: ['slug', 'area_id', 'population', 'lat', 'lng', 'facts_source'] },
  referral_partner_save: { call: 'staff_do', fields: ['id', 'kind', 'business_name', 'contact_name', 'email', 'phone', 'city', 'payout_method', 'payout_email', 'rate_kind', 'flat', 'percent', 'staff_note'] },
  referral_partner_decide: { call: 'admin_do', fields: ['id', 'to', 'reason'] },
  referral_partner_link: { call: 'admin_do', fields: ['id'] },
  referral_booking_credit: { call: 'staff_do', fields: ['id', 'number', 'code'] },
  referral_earning_act: { call: 'staff_do', fields: ['id', 'what', 'reason'] },
  referral_payout_prepare: { call: 'staff_do', fields: ['id', 'note'] },
  referral_payout_paid: { call: 'admin_do', fields: ['id', 'method', 'reference', 'paid_on'] },
  referral_payout_cancel: { call: 'staff_do', fields: ['id', 'note'] },
  distributor_save: { call: 'ops_do', fields: ['id', 'name', 'email', 'phone', 'status', 'rate', 'payout_method', 'payout_email', 'note'] },
  distributor_link: { call: 'admin_do', fields: ['id'] },
  distributor_drop_add: { call: 'ops_do', fields: ['distributor_id', 'run_id', 'drop_on', 'doors', 'proof'] },
  distributor_drop_act: { call: 'ops_do', fields: ['id', 'what', 'reason'] },
  distributor_payout_prepare: { call: 'staff_do', fields: ['id', 'note'] },
  distributor_payout_paid: { call: 'admin_do', fields: ['id', 'method', 'reference', 'paid_on'] },
  distributor_payout_approve: { call: 'admin_do', fields: ['id'] },
  distributor_bank_verify: { call: 'admin_do', fields: ['id'] },
  payout_switch: { call: 'admin_do', fields: ['on'] },
  distributor_payout_cancel: { call: 'staff_do', fields: ['id', 'note'] },
  bank_line_act: { call: 'staff_do', fields: ['id', 'what', 'pick', 'note'] }
};

export interface ActState { ok: boolean; message: string }

export async function act(_prev: ActState, form: FormData): Promise<ActState> {
  const name = String(form.get('_action') ?? '');
  const spec = ACTIONS[name];
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  if (!spec) return { ok: false, message: 'That action is not available.' };
  const p: Record<string, unknown> = {};
  for (const f of spec.fields) if (form.has(f)) p[f] = String(form.get(f) ?? '').slice(0, 4000);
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
    p.value = kind === 'number' ? Number(raw) : kind === 'boolean' ? raw === 'true' : raw;
    if (kind === 'number' && !Number.isFinite(p.value as number)) return { ok: false, message: 'That setting needs a number.' };
  }
  try {
    const out = await door<{ mail?: unknown } | null>(staff, spec.call, name, p);
    revalidatePath('/staff', 'layout');
    // a partner or distributor email the write asked for (0055, 0056); the write stands even when queueing fails
    if (out && typeof out === 'object' && 'mail' in out && !(await sendMail(out.mail))) return { ok: true, message: 'Saved. The email did not queue: send a new link from this page.' };
    return { ok: true, message: 'Saved.' };
  } catch (e) {
    return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' };
  }
}

/** Call on the shared line (r44 port, kit 0.1.4): the call is placed in the Almash hub's browser phone from the shared
 *  number, never the staff member's own. The number is read on the server (Sales: only a lead they own). */
export async function callOnLine(_prev: { message: string }, form: FormData): Promise<{ message: string }> {
  const staff = await currentStaff();
  if (!staff) return { message: 'Your session has ended. Sign in again.' };
  const kind = String(form.get('kind') ?? ''), id = String(form.get('id') ?? '');
  if (!['lead', 'booking'].includes(kind) || !/^[0-9a-f-]{36}$/.test(id)) return { message: 'Nothing to call.' };
  let t: { phone: string; name: string | null; about: { kind: string; id: string } };
  try { t = await door(staff, 'staff_read', 'call_target', { kind, id }) as typeof t; }
  catch (e) { return { message: e instanceof Refusal ? e.message : 'That did not work. Try again.' }; }
  const k = env.bizKey;
  const r = await requestHubCall(env.hubInternalUrl && k.id && k.secret ? { base: env.hubInternalUrl, keyId: k.id, secret: k.secret } : null, { to: t.phone, staffId: staff.id, about: t.about, name: t.name });
  if (!r.ok) return { message: r.message };
  redirect(r.url);
}

interface Ready { ready: boolean; declined?: boolean; ask_id?: string; intent_id?: string | null; charge_id?: string | null; amount_cents?: number; number?: string; key?: string }

/** Refunds: Finance or an Admin asks (within the Finance limit it goes at once); above the limit an Admin who did not
 *  ask approves. The database decides who may and how much; then the processor is asked and its answer recorded. */
export async function refundAct(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  const decide = form.get('_action') === 'refund_decide';
  const p = decide ? { id: String(form.get('id') ?? ''), approve: form.get('approve') === 'true' }
    : { id: String(form.get('id') ?? ''), amount: String(form.get('amount') ?? '').slice(0, 20), reason: String(form.get('reason') ?? '').slice(0, 500) };
  let r: Ready;
  try { r = await door<Ready>(staff, decide ? 'admin_do' : 'staff_do', decide ? 'refund_decide' : 'refund_ask', p); }
  catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
  revalidatePath('/staff', 'layout');
  if (!r.ready) return { ok: true, message: r.declined ? 'Refund declined.' : 'Above the Finance limit: the refund waits for an Admin approval.' };
  try {
    const out = await payments().adapter.refund({ paymentIntentId: r.intent_id ?? null, chargeId: r.charge_id ?? null, amountCents: r.amount_cents ?? 0, idempotencyKey: r.key ?? `refund:${r.ask_id}`, metadata: { reference: r.number ?? '', refund_ask_id: r.ask_id ?? '' } });
    if (out.status !== 'failed' && out.status !== 'canceled') await rpc('refund_event', { p: { refund_id: out.id, status: out.status, amount: out.amountCents, intent_id: r.intent_id ?? null, charge_id: r.charge_id ?? null } });
    await rpc('refund_result', { p: { id: r.ask_id, ok: out.status !== 'failed' && out.status !== 'canceled', error: out.failureReason } });
    revalidatePath('/staff', 'layout');
    return out.status === 'failed' || out.status === 'canceled' ? { ok: false, message: 'The payment provider refused the refund. Nothing was refunded.' } : { ok: true, message: 'Refund sent. The advertiser is emailed.' };
  } catch {
    await rpc('refund_result', { p: { id: r.ask_id, ok: false, error: 'The payment provider did not answer.' } }).catch(() => undefined);
    return { ok: false, message: 'The payment provider did not answer, so nothing was refunded. Ask again in a moment.' };
  }
}
