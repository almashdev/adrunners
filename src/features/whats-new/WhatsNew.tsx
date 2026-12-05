import { pickRelease } from '@almash/kit/whatsnew'
import { WhatsNew as Popup } from '@almash/kit/whatsnew/widget'
import '@almash/kit/whatsnew/whatsnew.css'
import { door, requireStaff } from '@/server/staff'
import { markReleaseSeen } from '@/server/actions/whats-new'
import { STAFF_NOTES } from './notes'

// The "What's new" link in the staff header; the pop-up opens by itself once after a release this person has not seen.
export async function WhatsNew() {
  const staff = await requireStaff()
  const r = await door<{ seen: string[] }>(staff, 'staff_read', 'release_seen').catch(() => null)
  const pick = r ? pickRelease(STAFF_NOTES, r.seen) : null
  if (!pick) return null
  return <Popup {...pick.latest} autoOpen={pick.autoOpen} onSeen={markReleaseSeen} className="min-h-[36px] rounded-lg border border-white/25 px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white" />
}
