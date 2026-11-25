import 'server-only';
import { cardSetupFromEnv, dbHelcimStore, helcimAdapter, type CardSetup, type HelcimAdapter, type PaymentsDb } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// Payments through the kit's card processor seam: PAYMENTS_PROVIDER is helcim, stripe, off or fake. A processor is on
// only with every key it needs (Helcim: HELCIM_API_TOKEN and HELCIM_VERIFIER_TOKEN; Stripe: the secret key and the
// webhook secret); with one missing cards are off and the pay page shows Interac e-Transfer instead. The fake provider
// is for tests and local work and is off in production. Chosen once per server process; the fake provider's memory must
// be one for every route, so it lives on globalThis.
const g = globalThis as unknown as { __adrPayments?: CardSetup };
export function payments(): CardSetup {
  g.__adrPayments ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: env.raw('PAYMENTS_PROVIDER'), STRIPE_SECRET_KEY: env.raw('STRIPE_SECRET_KEY'), STRIPE_WEBHOOK_SECRET: env.raw('STRIPE_WEBHOOK_SECRET'),
    HELCIM_API_TOKEN: env.raw('HELCIM_API_TOKEN'), HELCIM_VERIFIER_TOKEN: env.raw('HELCIM_VERIFIER_TOKEN'), HELCIM_TERMINAL_ID: env.raw('HELCIM_TERMINAL_ID'),
    ALMASH_ENV: env.isProduction ? 'production' : env.appEnv },
  (token, terminalId) => helcimAdapter(token, dbHelcimStore(payDb), { terminalId, customerPrefix: 'AR' }));
  return g.__adrPayments;
}
/** Cards can be taken now (a real or test processor, not off). */
export const paymentsReady = (): boolean => { try { return payments().provider !== 'off'; } catch { return false; } };
/** The Helcim adapter, only when Helcim is the card processor (its confirm and webhook routes). */
export const helcimOnly = (): HelcimAdapter | null => { try { const p = payments(); return p.provider === 'helcim' ? (p.adapter as HelcimAdapter) : null; } catch { return null; } };
/** The kit's flows reach the database through the one checked call (src/server/db.ts). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };
