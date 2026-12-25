import { describe, expect, it } from 'vitest';
import { eventCalls, recordsOf } from '@/server/airwallex-events';

const api = {
  refunds: async () => ({ items: [{ id: 'rf_1', amount: 12.5, status: 'ACCEPTED', payment_intent_id: 'int_1' }, { id: 'rf_2', amount: 3, status: 'FAILED', payment_intent_id: 'int_1', failure_details: { message: 'Bank said no' } }], has_more: false }),
  disputes: async () => ({ items: [{ id: 'dp_1', amount: 40, status: 'WON', reason: { type: 'FRAUD' }, due_at: '2026-12-20T00:00:00Z', payment_intent_id: 'int_1' }], has_more: false })
} as never;

describe('Airwallex refund and dispute events', () => {
  it('only refund and dispute events are recorded', () => {
    expect(recordsOf('refund.accepted')).toBe(true);
    expect(recordsOf('payment_dispute.created')).toBe(true);
    expect(recordsOf('payment_attempt.settled')).toBe(false);
  });
  it('a refund is read again and recorded in cents', async () => {
    expect(await eventCalls(api, { name: 'refund.accepted', object: { id: 'rf_1', payment_intent_id: 'int_1' } })).toEqual([{ fn: 'refund_event', args: { p: { refund_id: 'rf_1', status: 'succeeded', amount: 1250, intent_id: 'int_1', charge_id: null, ask_id: null, failure_reason: null } } }]);
    const f = await eventCalls(api, { name: 'refund.failed', object: { id: 'rf_2', payment_intent_id: null } });
    expect(f[0]!.args.p).toMatchObject({ status: 'failed', failure_reason: 'Bank said no' });
  });
  it('a dispute is read again and recorded', async () => {
    const [c] = await eventCalls(api, { name: 'payment_dispute.updated', object: { id: 'dp_1', payment_intent_id: 'int_1' } });
    expect(c).toEqual({ fn: 'dispute_event', args: { p: { dispute_id: 'dp_1', status: 'won', amount: 4000, reason: 'FRAUD', intent_id: 'int_1', charge_id: null, evidence_due_at: '2026-12-20T00:00:00Z' } } });
  });
  it('an object Airwallex does not know throws, so the webhook is retried', async () => {
    await expect(eventCalls(api, { name: 'refund.accepted', object: { id: 'nope', payment_intent_id: 'int_1' } })).rejects.toThrow(/not found/);
  });
});
