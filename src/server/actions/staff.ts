'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { runAct, runRefund, type ActState } from '../staff-act';
import { lineCall } from '../staff-call';
import { callTap } from '@almash/kit/leads';
import { addLeadEmail, type LeadEmailResult } from '@almash/kit/email';
import { currentStaff, door } from '../staff';
import { answerBatch, writeEmail } from '../staff-email';
import { Refusal } from '../db';
import { NO_PREVIEW, quotePreview, type QuotePreview } from '../quote-preview';

// Every staff write goes through one action and then through the door (the list and the rules: src/server/staff-act.ts,
// shared with the native app). The database decides who may do what and says no in plain words.
export type { ActState };

export async function act(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return runAct(staff, String(form.get('_action') ?? ''), form);
}

export type PreviewState = ({ ok: true } & QuotePreview) | { ok: false; message: string };
/** The quote email as it would go out with what is typed now. Nothing is sent or saved. */
export async function previewQuote(form: FormData): Promise<PreviewState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  const s = (k: string, max: number) => String(form.get(k) ?? '').slice(0, max);
  try {
    const r = await quotePreview(staff, { id: s('id', 36), amount: s('amount', 20), note: s('note', 1000) });
    return r ? { ok: true, ...r } : { ok: false, message: NO_PREVIEW };
  } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not load. Try again in a moment.' }; }
}

/** What came of a call, in one tap (kit leads/call). */
export async function callResult(form: FormData): Promise<void> {
  const p = callTap(form), staff = p && await currentStaff();
  if (!p) return;
  const r = staff ? await runAct(staff, 'lead_outcome', { has: (k) => k in p, get: (k) => p[k] }) : { ok: false };
  const back = /^\/staff\/(bookings|advertisers)\/[0-9a-f-]{36}(\?tab=money)?$/.exec(String(form.get('back') ?? ''))?.[0];
  redirect(back && r.ok ? back : `/staff/leads${r.ok ? '' : '?call=no'}#lead-${p.id}`);
}

/** Call on the shared line (r44 port, kit 0.1.4): the call is placed in the Almash hub's browser phone from the shared
 *  number, never the staff member's own. The number is read on the server (Sales: only a lead they own). */
export async function callOnLine(_prev: { message: string }, form: FormData): Promise<{ message: string }> {
  const staff = await currentStaff();
  if (!staff) return { message: 'Your session has ended. Sign in again.' };
  const r = await lineCall(staff, String(form.get('kind') ?? ''), String(form.get('id') ?? ''));
  if (!r.ok) return { message: r.message };
  redirect(r.url);
}


/** Refunds: Finance or an Admin asks (within the Finance limit it goes at once); above the limit an Admin who did not
 *  ask approves. The database decides who may and how much; then the processor is asked and its answer recorded. */
export async function refundAct(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return runRefund(staff, form);
}

/** Email a lead from the site (kit lead-email): the email is made here, never in the browser. */
export async function emailLead(id: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return writeEmail(staff, { id, ...v });
}
/** The same from a slot request: the email stands in the notes of the request too (0201). */
export async function emailFromBooking(id: string, booking: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const staff = await currentStaff();
  return staff ? writeEmail(staff, { id, booking, ...v }) : { ok: false, message: 'Your session ended. Sign in again.' };
}

/** One answer to the people ticked on Unanswered. */
export async function answerMany(v: { subject: string; body: string; keys: string[] }): Promise<LeadEmailResult> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  const r = await answerBatch(staff, { subject: String(v.subject ?? ''), body: String(v.body ?? ''), keys: Array.isArray(v.keys) ? v.keys.slice(0, 300).map(String) : [] });
  if (r.ok) revalidatePath('/staff', 'layout');
  return r;
}

/** The email address of a lead who left none, as they said it on the phone. */
export async function addLeadAddress(id: string, email: string): Promise<LeadEmailResult> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return addLeadEmail({ id, email, save: (p) => door(staff, 'staff_do', 'lead_email_add', p), refusal: (e) => (e instanceof Refusal ? e.message : null) });
}
