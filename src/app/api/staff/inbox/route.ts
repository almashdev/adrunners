import { inboxAction } from '@almash/kit/inbox'
import { staffDb } from '@/server/chat'
import { Refusal } from '@/server/db'
import { investorDeps } from '@/server/investor'
import { crossSite, json, readJson } from '@/server/request'
import { currentStaff, door } from '@/server/staff'

// The inbox of the staff portal (0179; kit inbox): the signed-in staff member only; the database decides what they see and may do.
export const dynamic = 'force-dynamic'
const H = { 'cache-control': 'private, no-store' }
export async function POST(req: Request) {
  const st = await currentStaff()
  if (!st) return json({ ok: false, error: 'Sign in again.' }, 401, H)
  if (crossSite(req)) return json({ ok: false, error: 'origin' }, 403, H)
  const body = await readJson(req, 90_000)
  if (!body) return json({ ok: false, error: 'body' }, 400, H)
  const from = body.action === 'email' ? (await door<{ name: string }>(st, 'staff_read', 'whoami')).name : ''
  return json(await inboxAction({
    by: st.id, chat: staffDb, refusal: (e) => (e instanceof Refusal ? e.message : null),
    read: (p) => door(st, 'staff_read', 'inbox', p), act: (p) => door(st, 'staff_do', 'inbox', p),
    email: { brand: investorDeps().brand, from, send: (p) => door(st, 'staff_do', 'lead_email', p) }
  }, body), 200, H)
}
