'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DISTRIBUTOR_TOKEN, saveDistributorBank } from '../distributor-bank';

// A distributor's bank account for payouts (REQ-088), from the private statement link. The rules live in
// src/server/distributor-bank.ts, shared with the native app.
export async function distributorBankSave(form: FormData): Promise<void> {
  const token = String(form.get('token') ?? '');
  if (!DISTRIBUTOR_TOKEN.test(token)) redirect('/');
  const r = await saveDistributorBank(token, { holder: String(form.get('holder') ?? ''), institution_no: String(form.get('institution_no') ?? ''), transit_no: String(form.get('transit_no') ?? ''), account_no: String(form.get('account_no') ?? '') }, await headers());
  redirect(`/my-statement/${token}?${r.ok ? 'bank=saved' : `error=${encodeURIComponent(r.error)}`}#bank`);
}
