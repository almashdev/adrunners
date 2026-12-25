import 'server-only';
import { airwallexAdapter, airwallexApi, airwallexPayoutsApi, cardRefusedAlert, cardSetupFromEnv, runAirwallexPayouts, type AirwallexAdapter, type AirwallexPayoutsApi, type CardSetup, type PaymentsDb, type Refund } from '@almash/kit/payments';
import { decryptField, fieldKeysFromEnv } from '@almash/kit/security';
import type { FnName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// Payments through the kit's card processor seam (REQ-064: one joint Airwallex account; Stripe is not used):
// PAYMENTS_PROVIDER is airwallex, off or fake, and production defaults to airwallex. Airwallex is on only with
// AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY (the webhook also needs AIRWALLEX_WEBHOOK_SECRET); with one missing cards are
// off and the pay page shows Interac e-Transfer instead. The fake provider
// is for tests and local work and is off in production. Chosen once per server process; the fake provider's memory must
// be one for every route, so it lives on globalThis.
/** Airwallex refused to open a payment, or the card form did not open for the payer: the Admins and Finance hear of it at once,
 *  one To do for each payment (0083, kit sql/card-refused.sql.tmpl). */
export const cardRefused = cardRefusedAlert(() => payDb);
const g = globalThis as unknown as { __adrPayments?: CardSetup };
export function payments(): CardSetup {
  g.__adrPayments ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: env.raw('PAYMENTS_PROVIDER'),
    AIRWALLEX_CLIENT_ID: env.raw('AIRWALLEX_CLIENT_ID'), AIRWALLEX_API_KEY: env.raw('AIRWALLEX_API_KEY'), AIRWALLEX_WEBHOOK_SECRET: env.raw('AIRWALLEX_WEBHOOK_SECRET'), AIRWALLEX_ENV: env.raw('AIRWALLEX_ENV'),
    ALMASH_ENV: env.isProduction ? 'production' : env.appEnv },
  (c) => airwallexAdapter(airwallexApi({ clientId: c.clientId, apiKey: c.apiKey, env: c.env }), { env: c.env, descriptor: 'ADRUNNERS', brand: 'AdRunners', customerPrefix: 'AR', onRefused: cardRefused }));
  return g.__adrPayments;
}
/** Cards can be taken now (a real or test processor, not off). */
export const paymentsReady = (): boolean => { try { return payments().provider !== 'off'; } catch { return false; } };
/** The Airwallex adapter, only when Airwallex is the card processor (its confirm and webhook routes). */
export const airwallexOnly = (): AirwallexAdapter | null => { try { const p = payments(); return p.provider === 'airwallex' ? (p.adapter as AirwallexAdapter) : null; } catch { return null; } };
/** What became of a refund we never got an answer about: found at Airwallex, certainly not there, or not known. */
export async function refundSent(intentId: string | null | undefined, askId: string | undefined, cents: number): Promise<Refund | 'none' | 'unknown'> {
  const a = airwallexOnly();
  if (!a || !intentId || !askId) return 'none';
  try {
    const all = await a.api.refunds({ payment_intent_id: intentId, page_size: 100 });
    const mine = all.items.find((x) => x.metadata?.refund_ask_id === askId);
    if (mine) {
      const st = String(mine.status).toUpperCase();
      return { id: mine.id, status: st === 'ACCEPTED' || st === 'SETTLED' ? 'succeeded' : st === 'FAILED' ? 'failed' : 'pending', amountCents: Math.round(Number(mine.amount) * 100), failureReason: st === 'FAILED' ? mine.failure_details?.message ?? null : null };
    }
    return all.has_more || all.items.some((x) => !x.metadata?.refund_ask_id && Math.round(Number(x.amount) * 100) === cents) ? 'unknown' : 'none';
  } catch { return 'unknown'; }
}
/** The kit's flows reach the database through the one checked call (src/server/db.ts). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };

/** Distributor payouts through Airwallex (REQ-088, kit sql/airwallex-payout.sql.tmpl, migration 0063), only with the Airwallex
 *  keys: a prepared distributor payout an Admin approved for a verified bank account is sent, then recorded as paid and the
 *  distributor emailed. With no key the switch goes off and the payout stays a hand payment (its Admin To-do). */
const gp = globalThis as unknown as { __arPayouts?: AirwallexPayoutsApi | null };
export async function sendAirwallexPayouts(sendMail: (list: unknown) => Promise<boolean>): Promise<void> {
  if (gp.__arPayouts === undefined) {
    const id = env.raw('AIRWALLEX_CLIENT_ID'), key = env.raw('AIRWALLEX_API_KEY');
    gp.__arPayouts = id && key ? airwallexPayoutsApi({ clientId: id, apiKey: key, env: env.raw('AIRWALLEX_ENV') === 'demo' ? 'demo' : 'prod' }) : null;
  }
  if (!gp.__arPayouts) { await rpc('payout_awx_no_key'); return; }
  await runAirwallexPayouts(gp.__arPayouts, payDb, { decrypt: (stored) => decryptField(stored, fieldKeysFromEnv(process.env)) });
  const settled = await rpc<{ mail: unknown }>('distributor_payouts_awx_settle');
  await sendMail(settled.mail).catch((e) => console.error('distributor payout mail', e instanceof Error ? e.message : e));
}
