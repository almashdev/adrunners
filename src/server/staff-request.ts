import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { readSession, type Staff } from './staff';

/** The staff member behind an API request, from their session cookie. Null when nobody is signed in. */
export async function staffOf(req: Request): Promise<Staff | null> {
  const name = `${cookieName(SLUG)}=`;
  return (await readSession((req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(name))?.slice(name.length))).staff;
}
