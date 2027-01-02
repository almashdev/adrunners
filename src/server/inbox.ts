import 'server-only'
import { inboxAction } from '@almash/kit/inbox'
import { staffDb } from './chat'
import { Refusal } from './db'
import { investorDeps } from './investor'
import { door } from './staff'

// The staff inbox (0179; kit inbox), one way in for the site's page and the phone app. The database decides what this person sees and may do.
export async function staffInbox(st: Parameters<typeof door>[0], body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const from = body.action === 'email' ? (await door<{ name: string }>(st, 'staff_read', 'whoami')).name : ''
  return inboxAction({
    by: st.id, chat: staffDb, refusal: (e) => (e instanceof Refusal ? e.message : null),
    read: (p) => door(st, 'staff_read', 'inbox', p), act: (p) => door(st, 'staff_do', 'inbox', p),
    email: { brand: investorDeps().brand, from, send: (p) => door(st, 'staff_do', 'lead_email', p) }
  }, body)
}
