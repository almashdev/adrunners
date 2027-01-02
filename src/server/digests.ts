import 'server-only';
import { isoDay } from '@almash/kit/time';
import { buildEmail } from '@/emails/catalogue';
import { emailSite, setting } from '@/lib/site-types';
import { rpc } from './db';
import { siteData } from './site';

// Staff digests: one morning email per staff member with what waits for their role, last week in numbers on
// Monday for each role, and an end-of-day summary for Admins. The database decides the lines (none: no email that day) and the email goes through the outbox once a day.
interface Due { staff_id: string; email: string; name: string | null; role: string; lines: Array<{ label: string; count: number | string }> }
const ROLE: Record<string, string> = { admin: 'Admins', sales: 'Sales', ops: 'Operations', finance: 'Finance' };

const CODE = { morning: 'staff_digest_morning', weekly: 'staff_digest_weekly', eod: 'staff_digest_eod_admin' } as const;

export async function sendDigests(kind: keyof typeof CODE, now: Date): Promise<{ sent: number }> {
  const due = await rpc<Due[]>('digest_due', { p_kind: kind });
  if (!due.length) return { sent: 0 };
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  const day = isoDay(now), code = CODE[kind];
  let sent = 0;
  for (const d of due) {
    if (!d.lines?.length) continue;
    // the staff member's own choice (Settings > Email choices): the digest is theirs to switch off
    if (!(await rpc<boolean>('notify_allows', { p_audience: 'staff', p_code: code, p_to: d.email, p_channel: 'email' }))) continue;
    const mail = buildEmail(code, { name: d.name ?? '', role: ROLE[d.role] ?? d.role, lines: d.lines.map((l) => `${l.label}|${l.count}`).join('\n'), url: `${origin}/staff` },
      emailSite(site));
    await rpc('email_queue', { p_to: d.email, p_code: code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `${code}:${d.staff_id}:${day}` });
    sent += 1;
  }
  return { sent };
}
