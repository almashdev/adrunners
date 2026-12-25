import { sesEvents, verifySns } from '@almash/kit/email';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { json, readText, WEBHOOK_MAX } from '@/server/request';

export const dynamic = 'force-dynamic';
// Bounces and complaints from Amazon SES by SNS. The signature is checked on the raw body first; anything that does
// not verify, or comes from another topic, is refused.
export async function POST(req: Request) {
  const raw = await readText(req, WEBHOOK_MAX);
  if (!env.snsTopicArn || !raw || raw.length > 200_000) return json({ ok: false }, 403);
  const v = await verifySns(raw, { topicArn: env.snsTopicArn });
  if (!v.ok) return json({ ok: false }, 403);
  if (v.message.Type === 'SubscriptionConfirmation' && v.message.SubscribeURL) { await fetch(v.message.SubscribeURL, { signal: AbortSignal.timeout(5000) }); return json({ ok: true }); }
  for (const e of sesEvents(v.message.Message)) await rpc('email_suppress', { p_address: e.email, p_reason: e.kind });
  return json({ ok: true });
}
