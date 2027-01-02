'use server'

import { door, requireStaff } from '@/server/staff'
import { STAFF_NOTES } from '@/features/whats-new/notes'

// The pop-up calls this once, with every note it showed, when the person closes it. The database checks each name; a refusal
// changes nothing.
export async function markReleasesSeen(shown: string | string[]): Promise<void> {
  const staff = await requireStaff()
  await Promise.all([shown].flat().slice(0, STAFF_NOTES.length).map((release) => door(staff, 'staff_do', 'release_seen_mark', { release })))
}
