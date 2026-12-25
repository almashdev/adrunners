'use server'

import { door, requireStaff } from '@/server/staff'

// The pop-up calls this for each note it showed, newest first, once the person closes it. The first call saves them all, so a
// person who opens another page at once does not get the rest again. The database checks each name; a refusal changes nothing.
export async function markReleasesSeen(shown: string[], release: string): Promise<void> {
  if (release !== shown[0]) return
  const staff = await requireStaff()
  await Promise.all(shown.slice(0, 50).map((r) => door(staff, 'staff_do', 'release_seen_mark', { release: r })))
}
