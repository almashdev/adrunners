'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { buildEmail } from '@/emails/catalogue';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { setting } from '@/lib/site-types';
import { currentAccount } from '../account';
import { queueTermsEmails } from '../choices';
import { Refusal, rpc } from '../db';
import { siteData } from '../site';
import { currentStaff, door } from '../staff';

// R48b: what a person does on their own record (email choices, "we updated our terms", details to fix, birthday and
// postal code) and the Admin's terms and reminders. The database checks every rule and its refusal is said in plain words.
export interface ChoiceState { ok: boolean; message: string }
const fields = (f: FormData, max = 500): Record<string, string> => {
  const p: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === 'string' && !k.startsWith('$ACTION') && k.length <= 60) p[k] = v.slice(0, max);
  return p;
};
const SIGN_IN: ChoiceState = { ok: false, message: 'Please sign in again.' };
const fail = (e: unknown): ChoiceState => ({ ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' });

async function limited(scope: string, max: number): Promise<boolean> {
  const key = await addressKey(clientIp(await headers()), env.visitorSalt);
  return !key || (await rpc<boolean>('rate_check', { p_key: `${scope}:${key}`, p_max: max, p_window: '15 minutes' }).catch(() => false)) === false;
}

/** Email choices: by the private link at the foot of an email, as the signed-in advertiser, or as staff. */
export async function saveChoices(_p: ChoiceState, form: FormData): Promise<ChoiceState> {
  const as = String(form.get('_as') ?? ''), p = fields(form);
  try {
    if (as === 'token') {
      const t = String(form.get('_token') ?? '');
      if (!/^[0-9a-f]{64}$/.test(t) || (await limited('notify', 20))) return { ok: false, message: 'This link is not valid any more.' };
      if ((await rpc('notify_by_token', { p_token: t, p })) === null) return { ok: false, message: 'This link is not valid any more.' };
      return { ok: true, message: 'Saved.' };
    }
    if (as === 'staff') {
      const s = await currentStaff();
      if (!s) return SIGN_IN;
      await door(s, 'staff_do', 'notify_save', p);
      return { ok: true, message: 'Saved.' };
    }
    const a = await currentAccount();
    if (!a) return SIGN_IN;
    await rpc('advertiser_notify', { p_auth: a.authId, p });
    revalidatePath('/account', 'layout');
    return { ok: true, message: 'Saved.' };
  } catch (e) { return fail(e); }
}

/** "I agree" on the updated terms pop-up, for whoever is looking at it. */
export async function acceptTerms(_p: ChoiceState, form: FormData): Promise<ChoiceState> {
  const audience = String(form.get('audience') ?? ''), version = Number(form.get('version') ?? 0);
  if (!Number.isInteger(version) || version < 1) return { ok: false, message: 'Those terms were not found.' };
  try {
    if (audience === 'staff') {
      const s = await currentStaff();
      if (!s) return SIGN_IN;
      await door(s, 'staff_do', 'terms_accept', { version });
      revalidatePath('/staff', 'layout');
      return { ok: true, message: 'Thank you.' };
    }
    const a = await currentAccount();
    if (!a) return SIGN_IN;
    await rpc('advertiser_terms', { p_auth: a.authId, p_accept: { version } });
    revalidatePath('/account', 'layout');
    return { ok: true, message: 'Thank you.' };
  } catch (e) { return fail(e); }
}

/** A data check fixed in place, or a warning set aside for 30 days. */
export async function fixDetail(_p: ChoiceState, form: FormData): Promise<ChoiceState> {
  const a = await currentAccount();
  if (!a) return SIGN_IN;
  try {
    await rpc('advertiser_data_fix', { p_auth: a.authId, p: fields(form, 200) });
    revalidatePath('/account', 'layout');
    return { ok: true, message: form.get('what') === 'later' ? 'We will remind you in 30 days.' : 'Saved. Thank you.' };
  } catch (e) { return fail(e); }
}

/** Business postal code and birthday (for the birthday credit), both optional. */
export async function saveExtras(_p: ChoiceState, form: FormData): Promise<ChoiceState> {
  const a = await currentAccount();
  if (!a) return SIGN_IN;
  try {
    await rpc('account_extras', { p_auth: a.authId, p: fields(form, 20) });
    revalidatePath('/account', 'layout');
    return { ok: true, message: 'Saved.' };
  } catch (e) { return fail(e); }
}

/** Admin: publish new terms for advertisers or staff. Each person is emailed once and sees the pop-up. */
export async function publishTerms(_p: ChoiceState, form: FormData): Promise<ChoiceState> {
  const s = await currentStaff();
  if (!s) return SIGN_IN;
  const audience = String(form.get('audience') ?? '') === 'staff' ? 'staff' : 'advertiser', summary = String(form.get('summary') ?? '').slice(0, 600);
  try {
    const r = await door<{ version: number; summary: string; emails: string[] }>(s, 'admin_do', 'terms_publish', { audience, summary });
    await queueTermsEmails(audience, r.version, r.summary, r.emails);
    revalidatePath('/staff/terms');
    return { ok: true, message: `Published. ${r.emails.length} ${r.emails.length === 1 ? 'person is' : 'people are'} being emailed.` };
  } catch (e) { return fail(e); }
}

/** Staff: remind an advertiser of the details to fix (the database allows it and returns what to write). */
export async function remindDetails(_p: ChoiceState, form: FormData): Promise<ChoiceState> {
  const s = await currentStaff();
  if (!s) return SIGN_IN;
  try {
    const r = await door<{ to: string; name: string; items: string[]; day: string }>(s, 'staff_do', 'data_check_remind', { id: String(form.get('id') ?? '') });
    const site = await siteData();
    const origin = setting(site, 'site_origin');
    const mail = buildEmail('advertiser_data_check', { name: r.name, items: r.items.join('\n'), url: `${origin}/account` }, { origin, supportEmail: setting(site, 'support_email'), phone: setting(site, 'phone') || undefined });
    const id = await rpc<string | null>('email_queue', { p_to: r.to, p_code: 'advertiser_data_check', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `datacheck:${createHash('sha256').update(r.to).digest('hex').slice(0, 16)}:${r.day}` });
    return id ? { ok: true, message: 'Reminder sent.' } : { ok: false, message: 'A reminder went out today already.' };
  } catch (e) { return fail(e); }
}
