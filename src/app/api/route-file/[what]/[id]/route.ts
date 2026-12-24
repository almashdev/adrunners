import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { staffRouteFile } from '@/server/routes';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A route's photo or map for Operations and Admins (the door decides).
export async function GET(req: Request, { params }: { params: Promise<{ what: string; id: string }> }) {
  const c = (req.headers.get('cookie') ?? '').split(/;\s*/).find((x) => x.startsWith(`${cookieName(SLUG)}=`));
  const { staff } = await readSession(c?.slice(cookieName(SLUG).length + 1));
  if (!staff) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const { what, id } = await params;
  return staffRouteFile(staff, what, id, new URL(req.url).searchParams.has('s'));
}
