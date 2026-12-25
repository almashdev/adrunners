import { json } from '@/server/request';
import { door } from '@/server/staff';
import { staffOf } from '@/server/staff-request';

export const dynamic = 'force-dynamic';
/** Advertisers, distributors and print partners this role may send a document to, by name, business or email. */
export async function GET(req: Request) {
  const staff = await staffOf(req);
  if (!staff) return json({ people: [] }, 401);
  return json({ people: await door(staff, 'staff_read', 'sign_people', { q: (new URL(req.url).searchParams.get('q') ?? '').slice(0, 60) }).catch(() => []) });
}
