'use server';

import { rpc } from '../db';
import { currentStaff } from '../staff';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The signed-in person looked at these alerts, or at this page (0109). Returns how many became read; a failure reads as none. */
export async function alertsSeen(ids: string[], path: string): Promise<number> {
  const staff = await currentStaff();
  if (!staff) return 0;
  return rpc<number>('alert_seen', { p_staff: staff.id, p_ids: ids.filter((i) => UUID.test(i)).slice(0, 200), p_path: String(path).slice(0, 400) }).catch(() => 0);
}
