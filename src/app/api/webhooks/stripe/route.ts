import { paymentEventCalls, readWebhook, settlePayLink } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { payDb, payments } from '@/integrations/payments';
import { rpc } from '@/server/db';

// The payment provider's webhook. The signature is checked on the raw body and anything else is refused (fails
// closed); an event is applied once. A paid link books its slot here too, so an advertiser who closed the tab is booked.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  let setup;
  try { setup = payments(); } catch { return Response.json({ error: 'not configured' }, { status: 503 }); }
  if (!setup.webhookSecret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const v = readWebhook({ secretKey: '', webhookSecret: setup.webhookSecret }, raw, req.headers.get('stripe-signature'));
  if (!v.ok) return Response.json({ error: 'bad signature' }, { status: 400 });
  const e = v.event;
  if (!(await rpc<boolean>('payment_event_once', { p_id: e.id, p_type: e.type }))) return Response.json({ ok: true, repeat: true });
  for (const c of paymentEventCalls(e as never)) await rpc(c.fn as FnName, c.args);
  const o = e.data.object as { object?: string; id?: string; metadata?: Record<string, string> };
  const link = o.object === 'payment_intent' ? o.metadata?.payment_request_id : undefined;
  if (link && /^[0-9a-f-]{36}$/.test(link) && typeof o.id === 'string' && ['payment_intent.amount_capturable_updated', 'payment_intent.succeeded'].includes(e.type)) {
    await settlePayLink(setup.adapter, payDb, { id: link, kind: 'charge', intent_id: o.id }).catch(() => undefined);
  }
  return Response.json({ ok: true });
}
