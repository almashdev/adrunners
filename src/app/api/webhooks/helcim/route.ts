import { helcimWebhook, paymentEventCalls, settlePayLink } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { helcimOnly, payDb, payments } from '@/integrations/payments';
import { rpc } from '@/server/db';

// Helcim's webhook (a cardTransaction event). The kit checks the signature on the raw body (fails closed), reads the
// transaction from Helcim and ties it to its payment; the event then runs through the same database calls as Stripe's
// webhook, claimed first and marked done only once applied (a failure is released and answered 500 so Helcim retries).
// A paid link books its slot here too, so an advertiser who closed the card window is still booked.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly(), secret = payments().webhookSecret;
  if (!h || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const w = await helcimWebhook(h, await req.text(), { id: req.headers.get('webhook-id'), timestamp: req.headers.get('webhook-timestamp'), signature: req.headers.get('webhook-signature') }, secret);
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  if (!w.event) return Response.json({ ok: true, ignored: w.ignored });
  const claim = await rpc<'apply' | 'done' | 'busy'>('payment_event_claim', { p_id: w.eventId, p_type: w.event.type });
  if (claim === 'done') return Response.json({ ok: true, repeat: true });
  if (claim === 'busy') return Response.json({ error: 'in progress' }, { status: 409 });
  try {
    for (const c of paymentEventCalls(w.event)) await rpc(c.fn as FnName, c.args);
    const o = w.event.data.object as { id: string; metadata?: Record<string, string> };
    const link = o.metadata?.payment_request_id;
    if (link && /^[0-9a-f-]{36}$/.test(link) && ['payment_intent.amount_capturable_updated', 'payment_intent.succeeded'].includes(w.event.type)) {
      await settlePayLink(h, payDb, { id: link, kind: 'charge', intent_id: o.id });
    }
  } catch {
    await rpc('payment_event_release', { p_id: w.eventId }).catch(() => undefined);
    return Response.json({ error: 'not applied, retry' }, { status: 500 });
  }
  await rpc('payment_event_done', { p_id: w.eventId });
  return Response.json({ ok: true });
}
