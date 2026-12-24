import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { json } from '@/server/request';
import { door, readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The staff search box: a booking number, a business, a person or an area. The database decides what the person may see.
export async function GET(req: Request) {
  const value = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1);
  const { staff } = await readSession(value);
  if (!staff) return json({ ok: false }, 401);
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 60);
  if ((await rpc<boolean>('rate_check', { p_key: `jump:${staff.id}`, p_max: 120, p_window: '1 minute' }).catch(() => false)) !== true) return json({ ok: false, hits: [] }, 429);
  return json({ ok: true, hits: await door(staff, 'staff_read', 'jump', { q }) });
}
