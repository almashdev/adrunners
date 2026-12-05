import 'server-only';
import { airwallexAdapter, airwallexApi, cardSetupFromEnv, dbHelcimStore, helcimAdapter, type AirwallexAdapter, type CardSetup, type HelcimAdapter, type PaymentsDb } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// Payments through the kit's card processor seam (REQ-064: one joint Airwallex account; Stripe is not used):
// PAYMENTS_PROVIDER is airwallex, helcim, off or fake, and production defaults to airwallex. Airwallex is on only with
// AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY (the webhook also needs AIRWALLEX_WEBHOOK_SECRET); with one missing cards are
// off and the pay page shows Interac e-Transfer instead. Helcim stays selectable until the Airwallex keys are live. The fake provider
// is for tests and local work and is off in production. Chosen once per server process; the fake provider's memory must
// be one for every route, so it lives on globalThis.
const g = globalThis as unknown as { __adrPayments?: CardSetup };
export function payments(): CardSetup {
  g.__adrPayments ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: env.raw('PAYMENTS_PROVIDER'),
    AIRWALLEX_CLIENT_ID: env.raw('AIRWALLEX_CLIENT_ID'), AIRWALLEX_API_KEY: env.raw('AIRWALLEX_API_KEY'), AIRWALLEX_WEBHOOK_SECRET: env.raw('AIRWALLEX_WEBHOOK_SECRET'), AIRWALLEX_ENV: env.raw('AIRWALLEX_ENV'),
    HELCIM_API_TOKEN: env.raw('HELCIM_API_TOKEN'), HELCIM_VERIFIER_TOKEN: env.raw('HELCIM_VERIFIER_TOKEN'), HELCIM_TERMINAL_ID: env.raw('HELCIM_TERMINAL_ID'),
    ALMASH_ENV: env.isProduction ? 'production' : env.appEnv },
  (token, terminalId) => helcimAdapter(token, dbHelcimStore(payDb), { terminalId, customerPrefix: 'AR' }), undefined,
  (c) => airwallexAdapter(airwallexApi({ clientId: c.clientId, apiKey: c.apiKey, env: c.env }), { env: c.env, descriptor: 'ADRUNNERS', brand: 'AdRunners', customerPrefix: 'AR' }));
  return g.__adrPayments;
}
/** Cards can be taken now (a real or test processor, not off). */
export const paymentsReady = (): boolean => { try { return payments().provider !== 'off'; } catch { return false; } };
/** The Helcim adapter, only when Helcim is the card processor (its confirm and webhook routes). */
export const helcimOnly = (): HelcimAdapter | null => { try { const p = payments(); return p.provider === 'helcim' ? (p.adapter as HelcimAdapter) : null; } catch { return null; } };
/** The Airwallex adapter, only when Airwallex is the card processor (its confirm and webhook routes). */
export const airwallexOnly = (): AirwallexAdapter | null => { try { const p = payments(); return p.provider === 'airwallex' ? (p.adapter as AirwallexAdapter) : null; } catch { return null; } };
/** The kit's flows reach the database through the one checked call (src/server/db.ts). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };
