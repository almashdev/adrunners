import { beginSignIn } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';

export const dynamic = 'force-dynamic';
// Step 1 of staff sign-in: a state and nonce in a short cookie, then off to the Almash hub.
export async function GET(req: Request) {
  if (!env.hubPublicUrl) return new Response('Staff sign-in is not set up yet.', { status: 503 });
  const flow = beginSignIn({ slug: SLUG, hubPublicUrl: env.hubPublicUrl, next: new URL(req.url).searchParams.get('next') });
  return new Response(null, { status: 302, headers: { location: flow.url, 'set-cookie': flow.cookie, 'cache-control': 'no-store' } });
}
