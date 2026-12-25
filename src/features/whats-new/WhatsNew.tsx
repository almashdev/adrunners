import { pickRelease } from '@almash/kit/whatsnew'
import { WhatsNew as Popup } from '@almash/kit/whatsnew/widget'
import '@almash/kit/whatsnew/whatsnew.css'
import { door, requireStaff } from '@/server/staff'
import { markReleasesSeen } from '@/server/actions/whats-new'
import { TOOL } from '@/features/staff/tool'
import { STAFF_NOTES } from './notes'

// The "What's new" link in the staff header; the pop-up opens by itself once after a release this person has not seen.
export async function WhatsNew() {
  const staff = await requireStaff()
  const r = await door<{ seen: string[] }>(staff, 'staff_read', 'release_seen').catch(() => null)
  const pick = r ? pickRelease(STAFF_NOTES, r.seen) : null
  if (!pick) return null
  const shown = [pick.latest, ...(pick.latest.older ?? [])].map((n) => n.release)
  return <Popup {...pick.latest} autoOpen={pick.autoOpen} onSeen={markReleasesSeen.bind(null, shown)} className={TOOL} />
}
