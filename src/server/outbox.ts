import 'server-only';
import { FakeSender, resendSender, runOutbox, sesConfig, sesSender, type MailSender, type Outcome, type OutboxRow } from '@almash/kit/email';
import { env } from '@/lib/env';
import { rpc } from './db';

// The minute tick sends what is due (kit runOutbox, kit 0.1.2): email is routed by category. Transactional and staff
// mail goes through Amazon SES; marketing goes through Resend only (and waits when no Resend key is set); daily caps,
// the suppression list, retries with backoff. An unsubscribed address still gets transactional mail.
// EMAIL_PROVIDER=log (never in production) marks mail as sent without sending, for the local stack and the smoke test.

interface Due { rows: OutboxRow[]; suppressed: string[]; unsubscribed: string[]; sent_today: Record<string, number>; from: string; daily_cap: number }

export async function sendDue(now = Date.now()): Promise<{ sent: number; held: number; failed: number }> {
  const due = await rpc<Due>('outbox_due', { p_limit: 50 });
  if (!due.rows.length) return { sent: 0, held: 0, failed: 0 };
  const ses = sesConfig(env.raw);
  const log = !env.isProduction && env.raw('EMAIL_PROVIDER') === 'log';
  const fake = log ? new FakeSender() : undefined;
  const primary: MailSender | undefined = fake ?? (ses ? sesSender(ses) : undefined);
  const used = Number(due.sent_today.ses ?? 0);
  const outcomes: Outcome[] = await runOutbox(due.rows, due.from, { ses: primary, resend: fake ?? (env.resendKey ? resendSender(env.resendKey) : undefined) }, {
    now, suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed), sesUsedToday: used, sesDailyCap: due.daily_cap, sesEnabled: !!primary,
    resendUsedToday: Number(due.sent_today.resend ?? 0), resendDailyCap: 100, quiet: { from: 21, until: 8, offsetMinutes: -300 }
  });
  await rpc('outbox_result', { p: outcomes.filter((o) => o.status !== 'held').map((o) => ({
    id: o.id, status: o.status, ...(o.status === 'sent' ? { provider: o.provider, message_id: o.messageId } : {}),
    ...(o.status === 'retry' ? { error: o.error, retry_at: o.retryAt } : {}), ...(o.status === 'failed' ? { error: o.error } : {})
  })) });
  return { sent: outcomes.filter((o) => o.status === 'sent').length, held: outcomes.filter((o) => o.status === 'held').length, failed: outcomes.filter((o) => o.status === 'failed' || o.status === 'retry').length };
}
