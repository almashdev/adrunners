import { describe, expect, it } from 'vitest';
import { MOBILE_ROUTES, bearerToken, matchRoute, readChoices, readFix, readPush, readSignIn } from '@/features/mobile/contract';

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
    expect(MOBILE_ROUTES.filter((r) => r.auth === 'public').map((r) => r.path)).toEqual(expect.arrayContaining(['/auth/sign-in', '/meta']));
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
  it('has the R48b routes, all for a signed-in member', () => {
    for (const [m, p] of [['GET', '/choices'], ['POST', '/choices'], ['GET', '/terms'], ['POST', '/terms/accept'], ['GET', '/checks'], ['POST', '/checks/fix'], ['GET', '/rewards']] as const) expect(matchRoute(m, p)?.route.auth).toBe('member');
  });
  it('the choices body keeps only known switches, the pace and the quiet hours', () => {
    expect(readChoices({ t_quotes_email: true, t_proofs_push: false, cadence: 'daily', quiet_on: true, quiet_from: '21:00', quiet_until: '08:00' })).toEqual({ t_quotes_email: 'on', cadence: 'daily', quiet_on: 'on', quiet_from: '21:00', quiet_until: '08:00' });
    expect(readChoices({ cadence: 'hourly' })).toBeNull();
    expect(readChoices({ admin: true })).toBeNull();
    expect(readChoices({ quiet_from: '25:00' })).toBeNull();
    expect(readChoices({ t_quotes_fax: true })).toBeNull();
  });
  it('a detail to fix names an advertiser check and caps its value', () => {
    expect(readFix({ code: 'advertiser_phone', value: ` ${'9'.repeat(300)} ` })?.value).toHaveLength(200);
    expect(readFix({ code: 'advertiser_name', what: 'later' })?.what).toBe('later');
    expect(readFix({ code: 'staff_name' })).toBeNull();
    expect(readFix({})).toBeNull();
  });
});

describe('native app routes for areas (REQ-094)', () => {
  it('reads named params and refuses a path piece with a slash or dot-dot', async () => {
    const { readPagePath } = await import('@/features/mobile/view');
    expect(readPagePath('/areas/mississauga')).toBe('/areas/mississauga');
    expect(readPagePath('/pricing/')).toBe('/pricing');
    expect(readPagePath('/a/../b')).toBeNull();
    expect(readPagePath('https://x.test')).toBeNull();
    expect(readPagePath('//x')).toBeNull();
    expect(matchRoute('GET', '/staff/../me')).toBeNull();
    expect(matchRoute('GET', '/v/')?.params).toEqual({ rest: '' });
    expect(matchRoute('GET', '/v')?.params).toEqual({ rest: '' }); // the app asks for the home page as /v (no redirect)
    expect(matchRoute('GET', '/v/areas/mississauga')?.params).toEqual({ rest: 'areas/mississauga' });
  });
});
