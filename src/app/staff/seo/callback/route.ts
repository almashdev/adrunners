import { cookieName } from '@almash/kit/sso';
import { gscExchange } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { SLUG } from '@/lib/env';
import { ORIGIN } from '@/lib/seo';
import { rpc } from '@/server/db';
import { constantTimeEqual } from '@/server/request';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
const STATE = `${SLUG}_gsc_state`;
const back = (why: string) => new Response(null, { status: 303, headers: { location: `/staff/seo?gsc=${why}`, 'cache-control': 'no-store', 'set-cookie': `${STATE}=; Path=/staff/seo; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });

// Google sends the Admin back here with a one-time code. The refresh token goes straight to the database vault
// (app.gsc_connect checks the person is an Admin); it is never logged and never reaches the browser.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const cookie = (name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const { staff } = await readSession(cookie(cookieName(SLUG)));
  const state = cookie(STATE), code = url.searchParams.get('code');
  if (!staff || staff.role !== 'admin' || !state || !code || !constantTimeEqual(state, url.searchParams.get('state') ?? '')) return back('failed');
  try {
    const got = await gscExchange(gscConfig(ORIGIN), code);
    if (!got.scopeOk) return back('scope');
    if (!got.refreshToken) return back('failed');
    await rpc('gsc_connect', { p_token: got.refreshToken, p_email: got.email ?? '', p_staff: staff.id });
    return back('ok');
  } catch (e) {
    return back((e as { code?: string }).code === '55000' ? 'vault' : 'failed');
  }
}
