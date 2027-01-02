import { staffInbox } from '@/server/inbox'
import { crossSite, json, readJson } from '@/server/request'
import { currentStaff } from '@/server/staff'

// The inbox of the staff portal (0179; kit inbox): the signed-in staff member only; the database decides what they see and may do.
export const dynamic = 'force-dynamic'
const H = { 'cache-control': 'private, no-store' }
export async function POST(req: Request) {
  const st = await currentStaff()
  if (!st) return json({ ok: false, error: 'Sign in again.' }, 401, H)
  if (crossSite(req)) return json({ ok: false, error: 'origin' }, 403, H)
  const body = await readJson(req, 90_000)
  if (!body) return json({ ok: false, error: 'body' }, 400, H)
  return json(await staffInbox(st, body), 200, H)
}
