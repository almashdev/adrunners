import type { AirwallexApi } from '@almash/kit/payments';

// Refund and dispute events from Airwallex carry only the event name and the object id, so the object is read again
// from Airwallex before anything is recorded (the same database calls the other processors use: refund_event and
// dispute_event). Each is claimed once by the webhook route. A missing object throws, so Airwallex retries.
export interface Call { fn: 'refund_event' | 'dispute_event'; args: { p: Record<string, unknown> } }
type Other = { name: string; object: Record<string, unknown> };
const cents = (n: unknown): number => Math.round(Number(n ?? 0) * 100);
const WINDOW_DAYS = 14;
const since = () => new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();

export const recordsOf = (name: string): boolean => /^(refund|payment_dispute)\./.test(name);

export async function eventCalls(api: Pick<AirwallexApi, 'refunds' | 'disputes'>, o: Other): Promise<Call[]> {
  const id = typeof o.object.id === 'string' ? o.object.id : '';
  const intent = typeof o.object.payment_intent_id === 'string' ? o.object.payment_intent_id : undefined;
  if (!id) throw new Error('the event names no object');
  if (o.name.startsWith('refund.')) {
    const page = await api.refunds(intent ? { payment_intent_id: intent, page_size: 100 } : { from_created_at: since(), to_created_at: new Date().toISOString(), page_size: 100 });
    const r = page.items.find((x) => x.id === id);
    if (!r) throw new Error('refund not found at Airwallex');
    const s = String(r.status).toUpperCase();
    const status = s === 'ACCEPTED' || s === 'SETTLED' ? 'succeeded' : s === 'FAILED' ? 'failed' : 'pending';
    return [{ fn: 'refund_event', args: { p: { refund_id: r.id, status, amount: cents(r.amount), intent_id: r.payment_intent_id ?? intent ?? null, charge_id: null, ask_id: r.metadata?.refund_ask_id ?? null, failure_reason: status === 'failed' ? r.failure_details?.message ?? 'Airwallex could not refund it' : null } } }];
  }
  const page = await api.disputes(intent ? { payment_intent_id: intent, size: 100 } : { from_created_at: since(), to_created_at: new Date().toISOString(), size: 100 });
  const d = page.items.find((x) => x.id === id);
  if (!d) throw new Error('dispute not found at Airwallex');
  const s = String(d.status ?? d.stage ?? 'unknown').toLowerCase();
  const status = s === 'won' ? 'won' : s === 'lost' || s === 'accepted' ? 'lost' : s;
  return [{ fn: 'dispute_event', args: { p: { dispute_id: d.id, status, amount: d.amount === undefined ? null : cents(d.amount), reason: d.reason?.type ?? null, intent_id: d.payment_intent_id ?? intent ?? null, charge_id: null, evidence_due_at: d.due_at ?? null } } }];
}
