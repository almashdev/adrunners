import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { privateAuthUrl } from '@/integrations/auth';

// REQ-112: which routes of the sign-in service (/auth/v1) the public can reach. AdRunners asks it from the server, on the
// private network; the browser itself visits two routes, both for "Continue with Google".
const read = (p: string) => readFileSync(p, 'utf8');
const caddy = read('infra/site.caddy').replace(/^\s*#.*$/gm, '');
const OPEN = ['/auth/v1/health', '/auth/v1/authorize', '/auth/v1/callback'];
const files = (d: string): string[] => readdirSync(d).flatMap((f) => {
  if (f === 'node_modules') return [];
  const p = `${d}/${f}`;
  return statSync(p).isDirectory() ? files(p) : /\.(tsx?|mjs|js)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
});

describe('the public routes of the sign-in service', () => {
  it('are the ones named, by GET, and every other one is a 404', () => {
    expect(caddy).not.toMatch(/handle(_path)? \/auth/);
    expect(caddy.match(/\/auth[^\s'",)]*/g)).toEqual([...OPEN, '/auth/v1']);
    expect(caddy).toMatch(/@auth_open \{\s*method GET\s*path [^\n]*\n\s*\}\s*handle @auth_open \{\s*uri strip_prefix \/auth\/v1\s*reverse_proxy __SLUG__-auth:9999\s*\}/);
    expect(caddy.match(/-auth:9999/g)).toHaveLength(1);
    expect(caddy).toMatch(/handle \{\s*respond 404\s*\}/);
  });

  it('cover what the browser is sent to, and nothing else in the code calls the service', () => {
    const adapter = read('src/integrations/auth/gotrue.ts');
    // an address handed to the browser is built from the base; every other path goes through call(), on the server
    for (const [, path] of adapter.matchAll(/\$\{base\}(\/[a-z_]+)/g)) expect(OPEN).toContain(`/auth/v1${path}`);
    expect(adapter).toMatch(/\$\{c\.publicUrl\}\/authorize\?/);
    expect(read('src/integrations/auth/index.ts')).toMatch(/import 'server-only'/);
    const uses = [...files('src'), ...files('apps')].filter((p) => /\/auth\/v1\b|@supabase\/|\bgoTrue\(/.test(read(p)));
    expect(uses.sort()).toEqual(['src/integrations/auth/gotrue.ts', 'src/integrations/auth/index.ts']);
  });
  it('the server asks on the private network, whatever AUTH_URL says: the service key goes to no public host', () => {
    for (const own of ['http://adrunners-auth:9999', 'http://127.0.0.1:9999', 'http://localhost:9999']) expect(privateAuthUrl(own)).toBe(own);
    for (const other of ['https://api.adrunners.ca/auth/v1', 'http://203.0.113.9:9999', 'https://localhost.example.test', 'no address']) expect(privateAuthUrl(other)).toBe('http://adrunners-auth:9999');
  });
});
