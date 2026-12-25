import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import type { Owner } from './results';
import { readSession } from './staff';

/** Who is asking to change a booking's code or page: the holder of the private link, or a signed-in staff member. */
export async function ownerOf(req: Request, token: unknown, booking: unknown): Promise<Owner | null> {
  if (typeof token === 'string' && /^[0-9a-f]{64}$/.test(token)) return { token };
  if (typeof booking !== 'string' || !/^[0-9a-f-]{36}$/.test(booking)) return null;
  const name = `${cookieName(SLUG)}=`;
  const { staff } = await readSession((req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(name))?.slice(name.length));
  return staff ? { staff, booking } : null;
}
