import { describe, expect, it } from 'vitest';
import { cardSetupFromEnv } from '@almash/kit/payments';
import { airwallexAdapter, airwallexApi } from '@almash/kit/payments';

// REQ-064: Airwallex is chosen by the kit's seam, off without its two keys, sandbox outside production.
const make = (c: { clientId: string; apiKey: string; env: 'prod' | 'demo' }) => airwallexAdapter(airwallexApi(c), { env: c.env, descriptor: 'ADRUNNERS', brand: 'AdRunners', customerPrefix: 'AR' });
describe('airwallex card setup', () => {
  it('is off in production until both keys are set, and says why', () => {
    const s = cardSetupFromEnv({ ALMASH_ENV: 'production' }, undefined, undefined, make);
    expect(s.provider).toBe('off');
    expect(s.reason).toMatch(/AIRWALLEX_CLIENT_ID/);
  });
  it('is on in production with both keys, live mode', () => {
    const s = cardSetupFromEnv({ ALMASH_ENV: 'production', AIRWALLEX_CLIENT_ID: 'id', AIRWALLEX_API_KEY: 'key', AIRWALLEX_WEBHOOK_SECRET: 'whsec' }, undefined, undefined, make);
    expect(s.provider).toBe('airwallex');
    expect(s.mode).toBe('live');
    expect(s.webhookSecret).toBe('whsec');
  });
  it('uses the sandbox outside production', () => {
    const s = cardSetupFromEnv({ PAYMENTS_PROVIDER: 'airwallex', AIRWALLEX_CLIENT_ID: 'id', AIRWALLEX_API_KEY: 'key' }, undefined, undefined, make);
    expect(s.mode).toBe('test');
  });
});
