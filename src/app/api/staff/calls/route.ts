import { CALLER_POLL_MS, greeting } from '@almash/kit/comms';
import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { json } from '@/server/request';
import { door, readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The caller pop-up polls this: calls ringing now or just ended, each with what AdRunners knows about the number.
export async function GET(req: Request) {
  const value = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1);
  const { staff } = await readSession(value);
  if (!staff) return json({ ok: false }, 401);
  const d = await door<{ me: string | null; calls: Array<{ person: { name: string | null } }> }>(staff, 'staff_read', 'calls');
  // the greeting is the staff member's own name and no business name (kit comms: one line serves several businesses)
  return json({ ok: true, data: { ...d, poll_ms: CALLER_POLL_MS, calls: d.calls.map((c) => ({ ...c, say: greeting(d.me ?? 'the team', c.person.name?.split(' ')[0] ?? null) })) } });
}
