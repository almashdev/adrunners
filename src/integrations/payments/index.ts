import 'server-only';
import { paymentsFromEnv, type PaymentsDb, type PaymentsSetup } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// Payments through the kit: Stripe in production (a live key and a webhook secret, or the first use fails and nothing
// is charged), the fake provider for tests and local work. Chosen once per server process; the fake provider's memory
// must be one for every route, so it lives on globalThis.
const g = globalThis as unknown as { __adrPayments?: PaymentsSetup };
export function payments(): PaymentsSetup {
  g.__adrPayments ??= paymentsFromEnv({ PAYMENTS_PROVIDER: env.raw('PAYMENTS_PROVIDER'), STRIPE_SECRET_KEY: env.raw('STRIPE_SECRET_KEY'), STRIPE_WEBHOOK_SECRET: env.raw('STRIPE_WEBHOOK_SECRET'),
    ALMASH_ENV: env.isProduction ? 'production' : env.appEnv });
  return g.__adrPayments;
}
export const paymentsReady = (): boolean => { try { payments(); return true; } catch { return false; } };
/** The kit's flows reach the database through the one checked call (src/server/db.ts). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };
