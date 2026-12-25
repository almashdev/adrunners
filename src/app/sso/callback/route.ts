import { exchangeCode, newSession, readFlowCookie, seal, verifyAssertion } from '@almash/kit/sso';
import { setting } from '@/lib/site-types';
import { siteData } from '@/server/site';
import { appFlowCookieName, readAppFlowCookie, staffSsoReturn } from '@/features/mobile/routes-staff';
import { env, SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { newStaffCode } from '@/server/mobile/staff-auth';
import { constantTimeEqual } from '@/server/request';
import { HUB_ROLE_MAP, hubKeys, hubPost, sessionCookie } from '@/server/staff';

export const dynamic = 'force-dynamic';
const flowCookie = `__Host-${SLUG}_sso`;
const appCookie = appFlowCookieName(SLUG);
const clear = (name: string) => `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
const cookieValue = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
function back(location: string): Response {
  const h = new Headers({ location, 'cache-control': 'no-store' });
  h.append('set-cookie', clear(flowCookie)); h.append('set-cookie', clear(appCookie));
  return new Response(null, { status: 302, headers: h });
}

// Steps 5 to 8: check the state, trade the code for the hub's assertion on the internal address, verify it
// (signature, audience, age, nonce, used once, second factor, known role), then start this app's own session. A sign-in
// the native app started (its cookie carries this state) gets a one-time code for the app instead of a cookie session.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const challenge = readAppFlowCookie(cookieValue(req, appCookie), url.searchParams.get('state'), constantTimeEqual);
  const origin = setting(await siteData(), 'site_origin');
  const refuse = (why: string) => back(challenge ? staffSsoReturn(origin, { error: why }) : `/sso/denied?why=${why}`);
  const flow = readFlowCookie(cookieValue(req, flowCookie), url.searchParams.get('state'));
  if (!flow || !env.sessionSecret) return refuse('state');
  const assertion = await exchangeCode(async (path, body) => { const r = await hubPost(path, body); if (!r) throw new Error('hub'); return r; }, url.searchParams.get('code') ?? '');
  if (!assertion) return refuse('hub');
  const v = await verifyAssertion(assertion, { slug: SLUG, nonce: flow.nonce, roles: Object.keys(HUB_ROLE_MAP), keys: hubKeys(), issuer: env.hubIssuer, minSfa: flow.minSfa,
    jti: { remember: (jti, exp) => rpc<boolean>('sso_jti_remember', { p_jti: jti, p_expires: exp.toISOString() }) } });
  if (!v.ok) return refuse(v.reason === 'no_second_factor' ? 'second_step' : v.reason === 'stale_second_factor' ? 'fresh' : v.reason === 'unknown_role' ? 'role' : 'token');
  const role = HUB_ROLE_MAP[v.claims.role]!;
  const active = await rpc<boolean>('staff_upsert', { p_id: v.claims.sub, p_email: v.claims.email, p_name: v.claims.name || 'Staff', p_role: role, p_owner: v.claims.owner });
  if (!active) return refuse('suspended');
  if (challenge) {
    const code = await newStaffCode({ challenge, staffId: v.claims.sub, sid: v.claims.sid, role, functions: v.claims.functions, aal: v.claims.aal, sfa: v.claims.sfa, mv: v.claims.mv }).catch(() => null);
    return code ? back(staffSsoReturn(origin, { code })) : refuse('suspended');
  }
  const value = await seal(newSession({ sid: v.claims.sid, sub: v.claims.sub, role, functions: v.claims.functions, aal: v.claims.aal, sfa: v.claims.sfa, mv: v.claims.mv }), env.sessionSecret);
  const h = new Headers({ location: flow.next, 'cache-control': 'no-store' });
  h.append('set-cookie', sessionCookie(value));
  h.append('set-cookie', clear(flowCookie));
  h.append('set-cookie', clear(appCookie));
  return new Response(null, { status: 302, headers: h });
}
