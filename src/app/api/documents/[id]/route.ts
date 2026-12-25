import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { ACCOUNT_COOKIE, accountFrom } from '@/server/account';
import { documentResponse } from '@/server/documents';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

// One stored document (a signed copy of the advertising terms), for the advertiser it belongs to or for staff.
// Anyone else gets the same 404 as a missing file.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { staff } = await readSession(cookie(req, cookieName(SLUG)));
  const authId = staff ? null : await accountFrom(cookie(req, ACCOUNT_COOKIE));
  if (!staff && !authId) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return documentResponse(staff ? { staffId: staff.id } : { authId: authId! }, id);
}
