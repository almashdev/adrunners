import { beginSignIn } from '@almash/kit/sso';
import { appFlowCookieName, B64U43 } from '@/features/mobile/routes-staff';
import { env, SLUG } from '@/lib/env';

export const dynamic = 'force-dynamic';
// Step 1 of staff sign-in: a state and nonce in a short cookie, then off to the Almash hub. From the native app
// (?app=1&challenge=<PKCE S256>) a second short cookie ties this flow to the app, so the callback hands the app a one-time code.
// ?fresh=1 is the money step-up: the hub asks for the second step again and the callback refuses an older one.
export async function GET(req: Request) {
  if (!env.hubPublicUrl) return new Response('Staff sign-in is not set up yet.', { status: 503 });
  const q = new URL(req.url).searchParams;
  const app = q.get('app') === '1';
  const challenge = q.get('challenge') ?? '';
  if (app && !B64U43.test(challenge)) return new Response('Start the sign-in from the app again.', { status: 400, headers: { 'cache-control': 'no-store' } });
  const flow = beginSignIn({ slug: SLUG, hubPublicUrl: env.hubPublicUrl, next: q.get('next'), fresh: q.get('fresh') === '1' });
  const h = new Headers({ location: flow.url, 'cache-control': 'no-store' });
  h.append('set-cookie', flow.cookie);
  // a web sign-in clears any app marker left in this browser, so it never turns into an app sign-in
  h.append('set-cookie', app ? `${appFlowCookieName(SLUG)}=${flow.state}.${challenge}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax` : `${appFlowCookieName(SLUG)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 302, headers: h });
}
