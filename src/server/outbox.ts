import 'server-only';
import { FakeSender, runOutbox, sesConfig, sesSender, type MailSender, type Outcome, type OutboxRow } from '@almash/kit/email';
import { env } from '@/lib/env';
import { torontoOffset } from '@/lib/toronto';
import { ownAddress } from '@/lib/site-types';
import type { MailFile } from './calendar';
import { rpc } from './db';
import { siteData } from './site';

// The minute tick sends what is due (kit runOutbox, kit 0.3.0): every category goes through Amazon SES; daily caps,
// the suppression list, quiet hours for marketing, retries with backoff. An unsubscribed address still gets transactional mail.
// EMAIL_PROVIDER=log (never in production) marks mail as sent without sending, for the local stack and the smoke test.

type Row = OutboxRow & { files?: MailFile[] | null };
interface Due { rows: Row[]; suppressed: string[]; unsubscribed: string[]; sent_today: Record<string, number>; from: string; daily_cap: number }

export async function sendDue(now = Date.now()): Promise<{ sent: number; held: number; failed: number }> {
  // an email that names a day, or holds a link that works for an hour, is dropped once it is out of date (0156)
  await rpc('outbox_expire');
  // no web address of our own yet (0112): the links and the sender's address in every email would be a stranger's, so all of it waits
  if (!ownAddress(await siteData())) return { sent: 0, held: 0, failed: 0 };
  const due = await rpc<Due>('outbox_due', { p_limit: 50 });
  if (!due.rows.length) return { sent: 0, held: 0, failed: 0 };
  const ses = sesConfig(env.raw);
  const log = !env.isProduction && env.raw('EMAIL_PROVIDER') === 'log';
  const fake = log ? new FakeSender() : undefined;
  const primary: MailSender | undefined = fake ?? (ses ? sesSender(ses) : undefined);
  const used = Number(due.sent_today.ses ?? 0);
  const state = {
    now, suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed), sesUsedToday: used, sesDailyCap: due.daily_cap, sesEnabled: !!primary,
    quiet: { from: 21, until: 8, offsetMinutes: torontoOffset(new Date(now)) }
  };
  const outcomes: Outcome[] = await runOutbox(due.rows.filter((r) => !r.files), due.from, { ses: primary }, state);
  // an email with a file goes alone: the kit's outbox joins emails of one minute and knows no attachments (0195)
  for (const r of due.rows) if (r.files) outcomes.push(...await runOutbox([r], due.from, { ses: primary && withFiles(primary, r.files) }, { ...state, sesUsedToday: used + outcomes.filter((o) => o.status === 'sent').length }));
  await rpc('outbox_result', { p: outcomes.filter((o) => o.status !== 'held').map((o) => ({
    id: o.id, status: o.status, ...(o.status === 'sent' ? { provider: o.provider, message_id: o.messageId } : {}),
    ...(o.status === 'retry' ? { error: o.error, retry_at: o.retryAt } : {}), ...(o.status === 'failed' ? { error: o.error } : {})
  })) });
  const why = outboxTrouble(outcomes, used, due.daily_cap);
  if (why) throw new Error(why);
  return { sent: outcomes.filter((o) => o.status === 'sent').length, held: outcomes.filter((o) => o.status === 'held').length, failed: outcomes.filter((o) => o.status === 'failed' || o.status === 'retry').length };
}

/** The same sender, with the files of one email on it. */
export const withFiles = (s: MailSender, attachments: MailFile[]): MailSender => ({ send: (m) => s.send({ ...m, attachments }) });

/** Why this minute's mail did not go out, or null. The job fails with it, so the Admins hear of the first refusal and not of a full
 *  outbox an hour later. One refused email on a day that others went out is that address, not the sender. */
export function outboxTrouble(outcomes: readonly Outcome[], sentToday: number, cap: number): string | null {
  if (outcomes.some((o) => o.status === 'sent')) return null;
  const waits = outcomes.filter((o) => o.status === 'held' && o.reason === 'no_provider').length;
  if (waits) return sentToday >= cap ? `The daily limit of ${cap} emails is reached: ${waits} wait until tomorrow` : `No email sender is connected: ${waits} emails wait`;
  const refused = outcomes.flatMap((o) => (o.status === 'retry' || o.status === 'failed' ? [o.error] : []));
  return refused.length > 1 || (refused.length === 1 && sentToday === 0) ? `No email went out: ${refused[0]}` : null;
}
