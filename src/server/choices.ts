import 'server-only';
import { buildEmail } from '@/emails/catalogue';
import { NOTICE_TITLE } from '@/emails/catalogue';
import { setting } from '@/lib/site-types';
import { rpc } from './db';
import { siteData } from './site';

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
      { origin, supportEmail: setting(site, 'support_email'), phone: setting(site, 'phone') || undefined, prefsUrl: token ? `${origin}/notifications/${token}` : undefined });
    await rpc('email_queue', { p_to: d.to, p_code: 'advertiser_digest', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `digest:${d.who}:${d.day}` });
  }
  return { digests: due.length };
}

/** The emails of newly published terms, one each (the pop-up shows in the account or the portal). */
export async function queueTermsEmails(audience: 'advertiser' | 'staff', version: number, summary: string, emails: string[]): Promise<void> {
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  const code = audience === 'staff' ? 'staff_terms_updated' : 'advertiser_terms_updated';
  const mail = buildEmail(code, { summary, url: `${origin}/terms` }, { origin, supportEmail: setting(site, 'support_email'), phone: setting(site, 'phone') || undefined });
  for (const to of emails) await rpc('email_queue', { p_to: to, p_code: code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `terms:${audience}:${version}:${to}` });
}
