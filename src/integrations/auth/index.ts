import 'server-only';
import { env } from '@/lib/env';
import { goTrue } from './gotrue';
import type { AuthAdapter } from './types';

export * from './types';

// Which auth adapter runs: the real one when AUTH_URL and AUTH_SERVICE_KEY are set; the fake when AUTH_PROVIDER=fake
// outside production; otherwise none, and the sign-in pages say sign-in is not open yet.
let adapter: Promise<AuthAdapter | null> | null = null;
export function auth(): Promise<AuthAdapter | null> {
  adapter ??= (async () => {
    const url = env.raw('AUTH_URL'), key = env.raw('AUTH_SERVICE_KEY');
    if (url && key) return goTrue({ url, serviceKey: key, google: env.raw('AUTH_GOOGLE') === 'on' });
    if (!env.isProduction && env.raw('AUTH_PROVIDER') === 'fake') return new (await import('./fake')).FakeAuth();
    return null;
  })();
  return adapter;
}
