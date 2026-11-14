import 'server-only';
import { createLearn, type LearnRpc } from '@almash/kit/learn';
import { redirect } from 'next/navigation';
import { rpc } from '@/server/db';
import { requireStaff } from '@/server/staff';

// Guides, academy and investor deck (kit learn, docs/kit/guides-academy-deck.md in the platform repo). Every call is a
// function of schema app from the learn migration; the staff id always comes from the signed-in session.
const learnRpc: LearnRpc = rpc as unknown as LearnRpc;
export const learn = createLearn(learnRpc);
export const LEARN = { guide: '/staff/guide', academy: '/staff/academy', setup: '/staff/academy-setup', deck: '/staff/deck' } as const;

/** The academy setup and the investor deck: Admin only (others go back to the portal's first page). */
export async function requireLearnAdmin(next: string) {
  const staff = await requireStaff(next);
  if (staff.role !== 'admin') redirect('/staff');
  return staff;
}
