import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });

describe('public keys are read at run time', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it('a key set after the module loaded is seen on the next call', async () => {
    const { publicEnv } = await import('@/lib/public-env');
    vi.stubEnv('TURNSTILE_SITE_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    expect(publicEnv().turnstileSiteKey).toBe('');
    vi.stubEnv('TURNSTILE_SITE_KEY', '0x4AAAAAAA_test_key');
    expect(publicEnv().turnstileSiteKey).toBe('0x4AAAAAAA_test_key');
    vi.stubEnv('STRIPE_PUBLISHABLE_KEY', 'pk_test_example');
    expect(publicEnv().stripePublishableKey).toBe('pk_test_example');
  });
  it('the older NEXT_PUBLIC_ name still works, the plain name wins', async () => {
    const { publicEnv } = await import('@/lib/public-env');
    vi.stubEnv('TURNSTILE_SITE_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'old');
    expect(publicEnv().turnstileSiteKey).toBe('old');
    vi.stubEnv('TURNSTILE_SITE_KEY', 'new');
    expect(publicEnv().turnstileSiteKey).toBe('new');
  });
  it('no source file reads a NEXT_PUBLIC_ value directly (the bundler would freeze it at build time)', () => {
    const bad = files('src').filter((f) => !f.endsWith('public-env.ts') && /process\.env\.NEXT_PUBLIC_/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
