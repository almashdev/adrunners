import { clearCookieHeader, cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { crossSite } from '@/server/request';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  if (crossSite(req)) return new Response('Refused.', { status: 403 });
  const value = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1);
  const { staff } = await readSession(value);
  if (staff) await rpc('session_revoke', { p_sid: staff.session.sid, p_reason: 'signed out' });
  return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': clearCookieHeader(SLUG), 'cache-control': 'no-store' } });
}
