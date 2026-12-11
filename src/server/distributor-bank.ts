import 'server-only';
import { addressKey, encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { Refusal, rpc } from './db';

// A distributor's bank account for payouts (REQ-088), from the private statement link: the account number is encrypted
// here before it reaches the database; only the last four digits are ever shown again. An Admin verifies it before
// Airwallex pays it; until then payouts are sent by hand. One function for the website form and the native app.
export const DISTRIBUTOR_TOKEN = /^[0-9a-f]{64}$/;
export interface BankFields { holder: string; institution_no: string; transit_no: string; account_no: string }
export type BankResult = { ok: true } | { ok: false; error: string };

export async function saveDistributorBank(token: string, f: BankFields, headers: { get(name: string): string | null }): Promise<BankResult> {
  const key = await addressKey(clientIp(headers), env.visitorSalt);
  if (!key || (await rpc<boolean>('rate_check', { p_key: `distributor_bank:${key}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) === false) return { ok: false, error: 'Too many tries. Try again in an hour.' };
  const digits = f.account_no.replace(/\D/g, '');
  let enc = '';
  if (digits.length >= 7 && digits.length <= 12) {
    try { enc = await encryptField(digits, fieldKeysFromEnv(process.env)); } catch { return { ok: false, error: 'Bank details cannot be saved right now. Try again later.' }; }
  }
  try {
    await rpc('distributor_bank_save', { p_token: token, p: { account_holder: f.holder.slice(0, 120), institution_no: f.institution_no.slice(0, 3),
      transit_no: f.transit_no.slice(0, 5), account_no: enc, account_last4: enc ? last4(digits) : '' } });
  } catch (e) {
    return { ok: false, error: e instanceof Refusal ? e.message : 'Something went wrong on our side. Try again in a moment.' };
  }
  return { ok: true };
}
