import { paymentEventCalls, readWebhook, settlePayLink } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { payDb, payments } from '@/integrations/payments';
import { rpc } from '@/server/db';
import { readText, WEBHOOK_MAX } from '@/server/request';

// The payment provider's webhook. The signature is checked on the raw body and anything else is refused (fails
// closed); an event is applied once, and one that fails part way is answered 500 so the provider retries it. A paid link books its slot here too, so an advertiser who closed the tab is booked.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  let setup;
  try { setup = payments(); } catch { return Response.json({ error: 'not configured' }, { status: 503 }); }
  // owner rule 2026-11-24: no card runs on Stripe; this route takes only the fake processor's test events (local work, the smoke run)
  if (!setup.webhookSecret || setup.provider !== 'fake') return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await readText(req, WEBHOOK_MAX);
  if (raw === null) return Response.json({ error: 'too large' }, { status: 413 });
  const v = readWebhook({ secretKey: '', webhookSecret: setup.webhookSecret }, raw, req.headers.get('stripe-signature'));
  if (!v.ok) return Response.json({ error: 'bad signature' }, { status: 400 });
  const e = v.event;
  // claim the event first and mark it done only after every change is applied; on a failure release it and answer 500
  // so the provider sends it again (each change is keyed by the provider's own id, so applying twice gives one result)
  const claim = await rpc<'apply' | 'done' | 'busy'>('payment_event_claim', { p_id: e.id, p_type: e.type });
  if (claim === 'done') return Response.json({ ok: true, repeat: true });
  if (claim === 'busy') return Response.json({ error: 'in progress' }, { status: 409 });
  try {
    await applyEvent(setup, e);
  } catch {
    await rpc('payment_event_release', { p_id: e.id }).catch(() => undefined);
    return Response.json({ error: 'not applied, retry' }, { status: 500 });
  }
  await rpc('payment_event_done', { p_id: e.id });
  return Response.json({ ok: true });
}

async function applyEvent(setup: ReturnType<typeof payments>, e: { id: string; type: string; data: { object: unknown } }): Promise<void> {
  for (const c of paymentEventCalls(e as never)) await rpc(c.fn as FnName, c.args);
  const o = e.data.object as { object?: string; id?: string; metadata?: Record<string, string> };
  const link = o.object === 'payment_intent' ? o.metadata?.payment_request_id : undefined;
  if (link && /^[0-9a-f-]{36}$/.test(link) && typeof o.id === 'string' && ['payment_intent.amount_capturable_updated', 'payment_intent.succeeded'].includes(e.type)) {
    // a closed link is let go or its money held for Finance by the database (payreq_settle, 0097); a paid link that could not be settled fails the event, so it is retried rather than left unbooked
    await settlePayLink(setup.adapter, payDb, { id: link, kind: 'charge', intent_id: o.id });
  }
}
