import { staffAction } from '@almash/kit/chat';
import { staffDb } from '@/server/chat';
import { crossSite, json, readJson } from '@/server/request';
import { currentStaff } from '@/server/staff';

// Live chat, the staff inbox's side (0052; kit chat): the signed-in staff member only; the database decides what they may do.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
export async function POST(req: Request) {
  const st = await currentStaff();
  if (!st) return json({ ok: false, error: 'Sign in again.' }, 401, H);
  if (crossSite(req)) return json({ ok: false, error: 'origin' }, 403, H);
  const body = await readJson(req, 8000);
  if (!body) return json({ ok: false, error: 'body' }, 400, H);
  return json(await staffAction(staffDb, st.id, body), 200, H);
}
