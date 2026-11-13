import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { json } from '@/server/request';
import { door, readSession, sessionCookie } from '@/server/staff';

export const dynamic = 'force-dynamic';
// Live updates by polling (kit live): the versions of every topic. A screen refetches only when its topics moved.
// This is also where the session cookie moves on after a hub check.
export async function GET(req: Request) {
  const value = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1);
  const { staff, refreshed } = await readSession(value);
  if (!staff) return json({ ok: false }, 401);
  const versions = await door<Record<string, number>>(staff, 'staff_read', 'versions');
  return json({ ok: true, versions }, 200, refreshed ? { 'set-cookie': sessionCookie(refreshed) } : {});
}
