'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { addressKey, encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { Refusal, rpc } from '../db';

// A distributor's bank account for payouts (REQ-088), from the private statement link: the account number is encrypted
// here before it reaches the database; only the last four digits are ever shown again. An Admin verifies it before
// Airwallex pays it; until then payouts are sent by hand.
const TOKEN = /^[0-9a-f]{64}$/;
export async function distributorBankSave(form: FormData): Promise<void> {
  const token = String(form.get('token') ?? '');
  if (!TOKEN.test(token)) redirect('/');
  const back = (q: string) => redirect(`/my-statement/${token}?${q}#bank`);
  const key = await addressKey(clientIp(await headers()), env.visitorSalt);
  if (!key || (await rpc<boolean>('rate_check', { p_key: `distributor_bank:${key}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) === false) {
    back(`error=${encodeURIComponent('Too many tries. Try again in an hour.')}`);
  }
  const digits = String(form.get('account_no') ?? '').replace(/\D/g, '');
  let enc = '';
  if (digits.length >= 7 && digits.length <= 12) {
    try { enc = await encryptField(digits, fieldKeysFromEnv(process.env)); } catch { back(`error=${encodeURIComponent('Bank details cannot be saved right now. Try again later.')}`); }
  }
  try {
    await rpc('distributor_bank_save', { p_token: token, p: { account_holder: String(form.get('holder') ?? '').slice(0, 120), institution_no: String(form.get('institution_no') ?? '').slice(0, 3),
      transit_no: String(form.get('transit_no') ?? '').slice(0, 5), account_no: enc, account_last4: enc ? last4(digits) : '' } });
  } catch (e) {
    back(`error=${encodeURIComponent(e instanceof Refusal ? e.message : 'Something went wrong on our side. Try again in a moment.')}`);
  }
  back('bank=saved');
}
