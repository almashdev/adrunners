import 'server-only';
import { settlePayLink, type PaymentsAdapter } from '@almash/kit/payments';
import { payDb } from '@/integrations/payments';
import { rpc } from './db';

/** A webhook's payment on one of our links. A link that closed while the card form was open (the price changed, or time ran
    out) is not captured: the authorization is let go. Money already taken is always recorded. */
export async function settleFromWebhook(adapter: PaymentsAdapter, link: string, intentId: string): Promise<void> {
  const status = await rpc<string | null>('payreq_status', { p_id: link });
  if (status === 'canceled' || status === 'expired') {
    const i = await adapter.retrieveIntent(intentId);
    if (i.status === 'requires_capture') { await adapter.cancelIntent(intentId, `void:${intentId}`); return; }
  }
  await settlePayLink(adapter, payDb, { id: link, kind: 'charge', intent_id: intentId });
}
