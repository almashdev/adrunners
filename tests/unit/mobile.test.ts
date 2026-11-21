import { describe, expect, it } from 'vitest';
import { MOBILE_ROUTES, bearerToken, matchRoute, readPush, readSignIn } from '@/features/mobile/contract';

describe('native app API contract', () => {
  it('matches a route and its id, and nothing else', () => {
    expect(matchRoute('GET', '/meta')?.route.path).toBe('/meta');
    expect(matchRoute('GET', '/bookings/AR-10001')?.id).toBe('AR-10001');
    expect(matchRoute('POST', '/bookings/AR-10001')).toBeNull();
    expect(matchRoute('GET', '/bookings/../me')).toBeNull();
    expect(matchRoute('GET', `/bookings/${'a'.repeat(41)}`)).toBeNull();
    expect(matchRoute('GET', '/a/b/c/d/e')).toBeNull();
  });
  it('every route has a limit and the sign-in is the tightest public one', () => {
    for (const r of MOBILE_ROUTES) expect(r.perMinute).toBeGreaterThan(0);
    expect(MOBILE_ROUTES.find((r) => r.path === '/auth/sign-in')?.perMinute).toBeLessThanOrEqual(10);
    expect(MOBILE_ROUTES.filter((r) => r.auth === 'public').map((r) => r.path).sort()).toEqual(['/auth/sign-in', '/meta']);
  });
  it('a bearer token is exactly 43 base64url characters', () => {
    const t = 'A'.repeat(43);
    expect(bearerToken(`Bearer ${t}`)).toBe(t);
    expect(bearerToken(`Bearer ${t}x`)).toBeNull();
    expect(bearerToken(`bearer ${t}`)).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
  it('the sign-in body is folded and capped before anything reads it', () => {
    const ok = readSignIn({ email: ' ＡＤＡ@Example.test ', password: 'pw', device: "Ada's <phone>", platform: 'android' });
    expect(ok.ok && ok.v.email).toBe('ada@example.test');
    expect(ok.ok && ok.v.device).toBe("Ada's phone");
    expect(readSignIn({ email: 'a@example.test', password: 'x'.repeat(201) }).ok).toBe(false);
    expect(readSignIn({}).ok).toBe(false);
  });
  it('a phone alert token is read only when it looks like one', () => {
    expect(readPush({ token: 'x'.repeat(30), platform: 'ios', device: 'Phone' })?.platform).toBe('ios');
    expect(readPush({ token: 'short' })).toBeNull();
    expect(readPush({ token: 'a b '.repeat(10) })).toBeNull();
  });
});
