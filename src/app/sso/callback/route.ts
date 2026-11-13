import { exchangeCode, newSession, readFlowCookie, seal, verifyAssertion } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { HUB_ROLE_MAP, hubKeys, hubPost, sessionCookie } from '@/server/staff';

export const dynamic = 'force-dynamic';
const flowCookie = `__Host-${SLUG}_sso`;
const refuse = (why: string) => new Response(null, { status: 302, headers: { location: `/sso/denied?why=${why}`, 'set-cookie': `${flowCookie}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });

// Steps 5 to 8: check the state, trade the code for the hub's assertion on the internal address, verify it
// (signature, audience, age, nonce, used once, second factor, known role), then start this app's own session.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const cookie = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${flowCookie}=`))?.slice(flowCookie.length + 1);
  const flow = readFlowCookie(cookie, url.searchParams.get('state'));
  if (!flow || !env.sessionSecret) return refuse('state');
  const assertion = await exchangeCode(async (path, body) => { const r = await hubPost(path, body); if (!r) throw new Error('hub'); return r; }, url.searchParams.get('code') ?? '');
  if (!assertion) return refuse('hub');
  const v = await verifyAssertion(assertion, { slug: SLUG, nonce: flow.nonce, roles: Object.keys(HUB_ROLE_MAP), keys: hubKeys(), issuer: env.hubIssuer,
    jti: { remember: (jti, exp) => rpc<boolean>('sso_jti_remember', { p_jti: jti, p_expires: exp.toISOString() }) } });
  if (!v.ok) return refuse(v.reason === 'no_second_factor' ? 'second_step' : v.reason === 'unknown_role' ? 'role' : 'token');
  const role = HUB_ROLE_MAP[v.claims.role]!;
  const active = await rpc<boolean>('staff_upsert', { p_id: v.claims.sub, p_email: v.claims.email, p_name: v.claims.name || 'Staff', p_role: role, p_owner: v.claims.owner });
  if (!active) return refuse('suspended');
  const value = await seal(newSession({ sid: v.claims.sid, sub: v.claims.sub, role, functions: v.claims.functions, aal: v.claims.aal, sfa: v.claims.sfa, mv: v.claims.mv }), env.sessionSecret);
  const h = new Headers({ location: flow.next, 'cache-control': 'no-store' });
  h.append('set-cookie', sessionCookie(value));
  h.append('set-cookie', `${flowCookie}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 302, headers: h });
}
