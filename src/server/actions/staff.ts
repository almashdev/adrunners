'use server';

import { requestHubCall } from '@almash/kit/comms';
import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { Refusal } from '../db';
import { runAct, runRefund, type ActState } from '../staff-act';
import { currentStaff, door } from '../staff';

// Every staff write goes through one action and then through the door (the list and the rules: src/server/staff-act.ts,
// shared with the native app). The database decides who may do what and says no in plain words.
export type { ActState };

export async function act(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return runAct(staff, String(form.get('_action') ?? ''), form);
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


/** Refunds: Finance or an Admin asks (within the Finance limit it goes at once); above the limit an Admin who did not
 *  ask approves. The database decides who may and how much; then the processor is asked and its answer recorded. */
export async function refundAct(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return runRefund(staff, form);
}
