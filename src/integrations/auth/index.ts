import 'server-only';
import { SITE_DOMAIN } from '@/lib/domain';
import { env, SLUG } from '@/lib/env';
import { goTrue } from './gotrue';
import type { AuthAdapter } from './types';

export * from './types';

/** Where the server asks the sign-in service: always on the private network. The service key goes with every question, so an address
 *  on the public internet (Caddy answers it 404, and our old domain is a stranger's) is never used: the service's own name is. */
export function privateAuthUrl(url: string): string {
  try { if (/^(127\.0\.0\.1|localhost|[a-z0-9-]+)$/.test(new URL(url).hostname)) return url; } catch { /* not an address */ }
  return `http://${SLUG}-auth:9999`;
}

// Which auth adapter runs: the real one when AUTH_URL and AUTH_SERVICE_KEY are set; the fake when AUTH_PROVIDER=fake
// outside production; otherwise none, and the sign-in pages say sign-in is not open yet.
let adapter: Promise<AuthAdapter | null> | null = null;
export function auth(): Promise<AuthAdapter | null> {
  adapter ??= (async () => {
    const url = env.raw('AUTH_URL'), key = env.raw('AUTH_SERVICE_KEY');
    if (url && key) return goTrue({ url: privateAuthUrl(url), publicUrl: `https://api.${SITE_DOMAIN}/auth/v1`, serviceKey: key, google: env.raw('AUTH_GOOGLE') === 'on' });
    if (!env.isProduction && env.raw('AUTH_PROVIDER') === 'fake') return new (await import('./fake')).FakeAuth();
    return null;
  })();
  return adapter;
}
