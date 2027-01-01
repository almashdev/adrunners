import 'server-only';
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { buildEmail } from '@/emails/catalogue';
import { NOTICE_TITLE } from '@/emails/catalogue';
import { emailSite, setting } from '@/lib/site-types';
import { longDate, prefsLink } from './capture';
import { Refusal, rpc } from './db';
import { sendMail } from './mail';
import { siteData } from './site';
import { door, type DoorStaff } from './staff';

// R48b jobs on the minute tick: the digest of an advertiser who chose one, and the terms emails of a new version.
interface Digest { who: string; to: string; cadence: 'daily' | 'weekly'; day: string; items: Array<{ code: string; number: string | null }> }

/** One email per advertiser on a digest, from 8 in the morning Toronto time (weekly: Monday). The database closes what it held. */
export async function sendNotifyDigests(now = new Date()): Promise<{ digests: number }> {
  const due = await rpc<Digest[]>('notify_digest_take', { p_now: now.toISOString() });
  if (!due.length) return { digests: 0 };
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  for (const d of due) {
    const lines = d.items.map((i) => `${(NOTICE_TITLE as Record<string, string>)[i.code] ?? 'An update'}|${i.number ?? ''}`).join('\n');
    const token = await rpc<string | null>('notify_token', { p_audience: 'advertiser', p_email: d.to });
    const mail = buildEmail('advertiser_digest', { cadence: d.cadence, lines, url: `${origin}/account` },
      emailSite(site, token ? `${origin}/notifications/${token}` : undefined));
    await rpc('email_queue', { p_to: d.to, p_code: 'advertiser_digest', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `digest:${d.who}:${d.day}` });
  }
  return { digests: due.length };
}

/** Who a version of the terms is for. */
export type TermsFor = 'advertiser' | 'staff' | 'distributor';
export const termsFor = (v: unknown): TermsFor => (v === 'staff' || v === 'distributor' ? v : 'advertiser');

/** The emails of newly published terms, one each (the pop-up shows in the account or the portal). */
export async function queueTermsEmails(audience: TermsFor, version: number, summary: string, emails: string[], startsOn?: string | null): Promise<void> {
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  const code = audience === 'staff' ? 'staff_terms_updated' : audience === 'distributor' ? 'distributor_terms_updated' : 'advertiser_terms_updated';
  for (const to of emails) {
    const mail = buildEmail(code, { summary, url: `${origin}/terms`, starts_on: startsOn ? longDate(startsOn) : undefined }, emailSite(site, await prefsLink(code, to, origin)));
    await rpc('email_queue', { p_to: to, p_code: code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `terms:${audience}:${version}:${to}` });
  }
}

export interface ChoiceResult { ok: boolean; message: string }
const fail = (e: unknown): ChoiceResult => ({ ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' });

/** Admin: publish new terms. Shared by the site's form (actions/choices.ts) and the native app (mobile/staff-ops.ts). */
export async function publishTermsAs(s: DoorStaff, audience: TermsFor, summary: string): Promise<ChoiceResult> {
  try {
    const r = await door<{ version: number; summary: string; starts_on: string | null; emails: string[] }>(s, 'admin_do', 'terms_publish', { audience, summary: summary.slice(0, 600) });
    await queueTermsEmails(audience, r.version, r.summary, r.emails, r.starts_on);
    revalidatePath('/staff/terms');
    return { ok: true, message: `Published. ${r.emails.length} ${r.emails.length === 1 ? 'person is' : 'people are'} being emailed.` };
  } catch (e) { return fail(e); }
}

/** Staff: remind an advertiser of the details to fix (the database allows it and returns what to write). */
export async function remindDetailsAs(s: DoorStaff, id: string, subject: 'advertiser' | 'distributor' = 'advertiser'): Promise<ChoiceResult> {
  try {
    if (subject === 'distributor') {
      // a distributor has no account: the database returns the email to queue (distributor_data_check)
      const d = await door<{ mail: unknown }>(s, 'staff_do', 'data_check_remind', { id, subject });
      revalidatePath('/staff/data-checks');
      if (await sendMail(d.mail).catch(() => false)) return { ok: true, message: 'Reminder sent.' };
      await undoReminder(s, id, subject);
      return { ok: false, message: 'The reminder did not queue. Try again in a moment.' };
    }
    const r = await door<{ to: string; name: string; items: string[]; day: string }>(s, 'staff_do', 'data_check_remind', { id });
    let queued: string | null;
    try {
      const site = await siteData();
      const origin = setting(site, 'site_origin');
      const mail = buildEmail('advertiser_data_check', { name: r.name, items: r.items.join('\n'), url: `${origin}/account` }, emailSite(site, await prefsLink('advertiser_data_check', r.to, origin)));
      queued = await rpc<string | null>('email_queue', { p_to: r.to, p_code: 'advertiser_data_check', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `datacheck:${createHash('sha256').update(r.to).digest('hex').slice(0, 16)}:${r.day}` });
    } catch {
      await undoReminder(s, id, subject);
      return { ok: false, message: 'The reminder did not queue. Try again in a moment.' };
    }
    return queued ? { ok: true, message: 'Reminder sent.' } : { ok: false, message: 'A reminder went out today already.' };
  } catch (e) { return fail(e); }
}

/** The email did not queue: clear the reminder the database just recorded, so staff can try again at once (0073). */
async function undoReminder(s: DoorStaff, id: string, subject: 'advertiser' | 'distributor'): Promise<void> {
  await door(s, 'staff_do', 'data_check_remind_undo', { id, subject }).catch(() => undefined);
}
