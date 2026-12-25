import { airwallexRecordCalls, airwallexWebhook, paymentEventCalls, settlePayLink } from '@almash/kit/payments';
import { planPaid } from '@almash/kit/plans/run';
import type { FnName } from '@/lib/db/types';
import { airwallexOnly, payDb, payments } from '@/integrations/payments';
import { rpc } from '@/server/db';
import { readText, WEBHOOK_MAX } from '@/server/request';

// Airwallex's webhook. The kit checks the signature on the raw body (fails closed) and reads the payment from Airwallex;
// the event then runs through the same database calls as every processor, claimed first and marked done only once
// applied (a failure is released and answered 500 so Airwallex retries). A paid link books its slot here too, so an
// advertiser who closed the card window is still booked. A refund or dispute event is read again from Airwallex and
// recorded once (refund_event, dispute_event), so a refund made in the Airwallex dashboard and every dispute show up
// too. The Airwallex account is shared: a payment this site does not know is ignored by the database.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly(), secret = payments().webhookSecret;
  if (!a || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await readText(req, WEBHOOK_MAX);
  if (raw === null) return Response.json({ error: 'too large' }, { status: 413 });
  const w = await airwallexWebhook(a, raw, { timestamp: req.headers.get('x-timestamp'), signature: req.headers.get('x-signature') }, secret).catch(() => null);
  if (!w) return Response.json({ error: 'not applied, retry' }, { status: 500 });
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  const other = !w.event && w.other && /^(refund|payment_dispute)\./.test(w.other.name) ? w.other : null;
  if (!w.event && !other) return Response.json({ ok: true, ignored: w.ignored ?? w.other?.name });
  const claim = await rpc<'apply' | 'done' | 'busy'>('payment_event_claim', { p_id: w.eventId, p_type: w.event?.type ?? other!.name });
  if (claim === 'done') return Response.json({ ok: true, repeat: true });
  if (claim === 'busy') return Response.json({ error: 'in progress' }, { status: 409 });
  try {
    if (other) for (const c of await airwallexRecordCalls(a.api, other)) await rpc(c.fn as FnName, c.args);
    else if (w.event) {
      for (const c of paymentEventCalls(w.event)) await rpc(c.fn as FnName, c.args);
      const o = w.event.data.object as { id: string; metadata?: Record<string, string> };
      const link = o.metadata?.payment_request_id;
      if (link && /^[0-9a-f-]{36}$/.test(link) && ['payment_intent.amount_capturable_updated', 'payment_intent.succeeded'].includes(w.event.type)) {
        await settlePayLink(a, payDb, { id: link, kind: 'charge', intent_id: o.id });
        await planPaid(payDb, o.metadata?.reference ?? '');
      }
    }
  } catch {
    await rpc('payment_event_release', { p_id: w.eventId }).catch(() => undefined);
    return Response.json({ error: 'not applied, retry' }, { status: 500 });
  }
  await rpc('payment_event_done', { p_id: w.eventId });
  return Response.json({ ok: true });
}
